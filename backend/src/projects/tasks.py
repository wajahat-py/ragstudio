"""
Celery tasks for the projects app.

Task routing:
  process_document  — heavy I/O (parsing + embedding); runs in the Celery worker
  run_evaluation    — runs all eval cases through the RAG pipeline
"""
from __future__ import annotations

import logging

from celery import shared_task

logger = logging.getLogger(__name__)

_EVAL_TIMEOUT_SECONDS = 30 * 60  # 30 minutes hard limit per evaluation run


@shared_task(
    bind=True,
    name='projects.run_evaluation',
    max_retries=0,
    acks_late=True,
    reject_on_worker_lost=True,
    soft_time_limit=_EVAL_TIMEOUT_SECONDS,
    time_limit=_EVAL_TIMEOUT_SECONDS + 60,  # hard kill 1 min after soft
)
def run_evaluation(self, run_id: int) -> None:
    """
    Execute every EvaluationCase in the run's set through the full RAG pipeline
    and compute retrieval + answer similarity scores.

    Scoring:
      • retrieval_score: fraction of cases where at least one expected source
        substring was found in the retrieved doc names (1.0 if no expected sources defined).
      • answer_score:    average cosine similarity between expected and actual answers
        using text-embedding-3-small.
    """
    from celery.exceptions import SoftTimeLimitExceeded
    from django.db import close_old_connections
    from django.utils import timezone

    close_old_connections()

    from .models import EvaluationRun

    try:
        run = (
            EvaluationRun.objects
            .select_related('evaluation_set__project')
            .get(pk=run_id)
        )
    except EvaluationRun.DoesNotExist:
        logger.warning('run_evaluation: EvaluationRun id=%s not found', run_id)
        return

    run.status = EvaluationRun.Status.RUNNING
    run.save(update_fields=['status'])

    project = run.evaluation_set.project
    project_config = {
        'system_prompt':         project.system_prompt,
        'model':                 project.model,
        'temperature':           project.temperature,
        'similarity_top_k':      project.similarity_top_k,
        'show_citations':        False,  # cleaner answers for scoring
        'chunking_strategy':     project.chunking_strategy,
        'hybrid_search_enabled': project.hybrid_search_enabled,
        'reranker_enabled':      project.reranker_enabled,
        'use_hyde':              project.use_hyde,
        'use_multi_query':       project.use_multi_query,
    }

    try:
        _run_evaluation_cases(run, project_config)
    except SoftTimeLimitExceeded:
        logger.error('run_evaluation: run id=%s exceeded time limit, marking FAILED', run_id)
        close_old_connections()
        try:
            run.refresh_from_db()
        except Exception:
            pass
        if run.status not in (EvaluationRun.Status.COMPLETED, EvaluationRun.Status.FAILED):
            run.status = EvaluationRun.Status.FAILED
            run.error_message = f'Evaluation timed out after {_EVAL_TIMEOUT_SECONDS // 60} minutes.'
            run.completed_at = timezone.now()
            run.save(update_fields=['status', 'error_message', 'completed_at'])


def _run_evaluation_cases(run, project_config: dict) -> None:
    """
    Inner helper: iterates through all cases, records results, and marks the run
    COMPLETED.  Extracted from run_evaluation so the caller can catch
    SoftTimeLimitExceeded at the task boundary.
    """
    import time
    from django.db import close_old_connections
    from django.utils import timezone

    from .models import EvaluationCaseResult, EvaluationRun
    from .services.rag_service import compute_answer_similarity, run_eval_query

    project = run.evaluation_set.project

    cases = list(run.evaluation_set.cases.all())
    run.total_cases = len(cases)
    run.save(update_fields=['total_cases'])

    retrieval_hits = 0
    answer_similarities: list[float] = []

    for case in cases:
        close_old_connections()
        t_start = time.monotonic()
        try:
            actual_answer, retrieved_sources = run_eval_query(
                project.id, case.question, project_config
            )
            latency_ms = int((time.monotonic() - t_start) * 1000)

            # Retrieval scoring: did expected source(s) appear?
            if case.expected_sources:
                hit = any(
                    any(
                        expected.lower() in src.get('doc_name', '').lower()
                        for src in retrieved_sources
                    )
                    for expected in case.expected_sources
                )
            else:
                hit = True  # No expectation set → always a hit

            # Answer similarity via embedding cosine similarity
            similarity = compute_answer_similarity(case.expected_answer, actual_answer)

            EvaluationCaseResult.objects.create(
                run=run,
                case=case,
                actual_answer=actual_answer,
                retrieved_sources=retrieved_sources,
                retrieval_hit=hit,
                answer_similarity=round(similarity, 4),
                latency_ms=latency_ms,
            )

            if hit:
                retrieval_hits += 1
            answer_similarities.append(similarity)

        except Exception:
            logger.exception('run_evaluation: case id=%s failed', case.id)
            # Record a failed result rather than aborting the whole run
            EvaluationCaseResult.objects.create(
                run=run,
                case=case,
                actual_answer='[Error — query failed]',
                retrieved_sources=[],
                retrieval_hit=False,
                answer_similarity=0.0,
                latency_ms=None,
            )
            answer_similarities.append(0.0)

    total = len(cases)
    close_old_connections()
    run.retrieval_score = round(retrieval_hits / total, 4) if total else 0.0
    run.answer_score    = round(sum(answer_similarities) / len(answer_similarities), 4) if answer_similarities else 0.0
    run.status          = EvaluationRun.Status.COMPLETED
    run.completed_at    = timezone.now()
    run.save(update_fields=['retrieval_score', 'answer_score', 'status', 'completed_at', 'total_cases'])
    logger.info(
        'run_evaluation: run id=%s completed — retrieval=%.2f answer=%.2f',
        run.pk, run.retrieval_score, run.answer_score,
    )


@shared_task(
    bind=True,
    name='projects.process_document',
    max_retries=0,          # don't auto-retry; let the view handle reprocess
    acks_late=True,         # only ack after the task finishes (safer on crash)
    reject_on_worker_lost=True,
)
def process_document(self, doc_id: int) -> None:
    """
    Full RAG ingestion pipeline for a single KnowledgeDocument.

    Steps:
      1. Parse file  (local readers: pypdf / python-docx / GPT-4o Vision)
      2. Chunk with SentenceSplitter (1024 tok / 200 overlap)
      3. Embed with OpenAI text-embedding-3-small
      4. Store in ChromaDB (per-project collection)
      5. Mark document READY (or FAILED on error)

    Cancellation: checks document status after the expensive parse+embed step.
    If the document was cancelled meanwhile, the task exits without writing to
    ChromaDB or updating the status.
    """
    from .services.rag_service import _process_document_sync
    _process_document_sync(doc_id)
