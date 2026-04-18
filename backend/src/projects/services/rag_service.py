"""
RAG Service — LlamaIndex + ChromaDB + OpenAI
============================================
Handles document ingestion, vector indexing, and streaming chat retrieval
for per-project knowledge bases.

Architecture:
  • Each project gets its own ChromaDB collection: ``project_<id>``
  • Documents parsed directly via pypdf / python-docx / GPT-4o Vision
  • Configurable chunking strategies: sentence, recursive, sentence_window,
    parent_document
  • Hybrid retrieval: dense cosine similarity + BM25 keyword search,
    merged with Reciprocal Rank Fusion (RRF)
  • Optional cross-encoder re-ranking (BAAI/bge-reranker-base)
  • Optional HyDE (Hypothetical Document Embeddings)
  • Optional multi-query retrieval (3–5 paraphrase variants)

Python 3.14 note:
  llama_cloud (LlamaParse dependency) uses Pydantic v1 which is incompatible
  with Python 3.14. We bypass LlamaParse entirely and use local readers backed
  by pypdf / python-docx for reliable parsing across all Python versions.
"""

from __future__ import annotations

import base64
import logging
import re
import threading
from pathlib import Path
from typing import Iterator

from django.conf import settings

logger = logging.getLogger(__name__)


# ── Thread-safe ChromaDB singleton ───────────────────────────────────────────

_chroma_lock = threading.Lock()
_chroma_client = None


def _get_chroma_client():
    global _chroma_client
    with _chroma_lock:
        if _chroma_client is None:
            import chromadb
            path = str(settings.CHROMA_DB_PATH)
            Path(path).mkdir(parents=True, exist_ok=True)
            _chroma_client = chromadb.PersistentClient(path=path)
        return _chroma_client


def _get_collection(project_id: int):
    client = _get_chroma_client()
    return client.get_or_create_collection(
        name=f"project_{project_id}",
        metadata={"hnsw:space": "cosine"},
    )


def _make_embed_model():
    from llama_index.embeddings.openai import OpenAIEmbedding
    return OpenAIEmbedding(
        model="text-embedding-3-small",
        api_key=settings.OPENAI_API_KEY,
    )


# ── Thread-safe cross-encoder (re-ranker) singleton ──────────────────────────
#
# Design: the model is loaded in a BACKGROUND thread so it never blocks a
# request.  While loading (or if download is needed), _get_reranker() returns
# None and ranking falls back to RRF order.  Once the background thread
# finishes, all subsequent calls return the loaded model.

_reranker_lock  = threading.Lock()
_reranker       = None
_reranker_ready = False   # True once the model is fully loaded
_reranker_failed = False  # True if the load permanently failed


def _load_reranker_background() -> None:
    """Load the cross-encoder model in a background thread (called once at startup)."""
    global _reranker, _reranker_ready, _reranker_failed

    model_name = getattr(settings, 'RERANKER_MODEL', 'BAAI/bge-reranker-base')
    if not model_name:
        with _reranker_lock:
            _reranker_failed = True
        return

    try:
        from sentence_transformers import CrossEncoder
        logger.info("Re-ranker: loading model '%s' in background…", model_name)
        model = CrossEncoder(model_name)
        with _reranker_lock:
            _reranker = model
            _reranker_ready = True
        logger.info("Re-ranker: model '%s' ready.", model_name)
    except Exception as exc:
        logger.warning("Re-ranker: could not load model (%s) — re-ranking disabled.", exc)
        with _reranker_lock:
            _reranker_failed = True


def warmup_reranker() -> None:
    """
    Start loading the re-ranker model in a daemon background thread.
    Called once from ProjectsConfig.ready() so the model is warm by the
    time users start chatting.  Safe to call multiple times (no-op after first).
    """
    global _reranker_ready, _reranker_failed
    if _reranker_ready or _reranker_failed:
        return
    t = threading.Thread(target=_load_reranker_background, daemon=True, name='reranker-warmup')
    t.start()


def _get_reranker():
    """
    Return the CrossEncoder model if it is already loaded, or None.
    NEVER blocks — callers must fall back to RRF order when None is returned.
    """
    if _reranker_ready:
        return _reranker
    return None


# ── Chunking strategies ───────────────────────────────────────────────────────

def _chunk_sentence(llama_docs: list) -> list:
    """Default: SentenceSplitter (1024 tokens, 200 overlap)."""
    from llama_index.core.node_parser import SentenceSplitter
    parser = SentenceSplitter(chunk_size=1024, chunk_overlap=200)
    return parser.get_nodes_from_documents(llama_docs)


def _recursive_character_split(text: str, chunk_size: int = 2000, chunk_overlap: int = 200) -> list[str]:
    """
    Split text using a hierarchy of separators (paragraph → line → sentence →
    word → character).  Returns a flat list of string chunks.
    """
    separators = ['\n\n\n', '\n\n', '\n', '. ', '! ', '? ', '; ', ' ', '']

    def _split(s: str, seps: list[str]) -> list[str]:
        if len(s) <= chunk_size:
            return [s] if s.strip() else []
        if not seps:
            # Hard character split — last resort
            result = []
            start = 0
            while start < len(s):
                result.append(s[start:start + chunk_size])
                start += chunk_size - chunk_overlap
            return result

        sep, remaining = seps[0], seps[1:]
        if sep == '':
            return _split(s, [])

        parts = s.split(sep)
        chunks: list[str] = []
        current = ''

        for part in parts:
            joined = (current + sep + part) if current else part
            if len(joined) <= chunk_size:
                current = joined
            else:
                if current:
                    if len(current) > chunk_size:
                        chunks.extend(_split(current, remaining))
                    else:
                        chunks.append(current)
                # Start new accumulator; try to carry some overlap
                if len(part) > chunk_size:
                    chunks.extend(_split(part, remaining))
                    current = ''
                else:
                    # Carry overlap from the end of the previous current
                    overlap_text = current[-chunk_overlap:] if current else ''
                    current = (overlap_text + sep + part) if overlap_text else part

        if current.strip():
            if len(current) > chunk_size:
                chunks.extend(_split(current, remaining))
            else:
                chunks.append(current)

        return chunks

    return [c for c in _split(text, separators) if c.strip()]


def _chunk_recursive(llama_docs: list) -> list:
    """Recursive character text splitting — respects paragraph/sentence boundaries."""
    from llama_index.core.schema import TextNode

    nodes: list[TextNode] = []
    for doc in llama_docs:
        chunks = _recursive_character_split(doc.text)
        for i, chunk in enumerate(chunks):
            meta = {
                **doc.metadata,
                'node_index': str(i),
            }
            nodes.append(TextNode(text=chunk, metadata=meta))
    return nodes


def _chunk_sentence_window(llama_docs: list) -> list:
    """
    Sentence-window chunking: embed individual sentences but store a ±3
    sentence window in metadata so the LLM sees richer context.
    """
    from llama_index.core.node_parser import SentenceWindowNodeParser

    parser = SentenceWindowNodeParser.from_defaults(
        window_size=3,
        window_metadata_key='window',
        original_text_metadata_key='original_text',
    )
    return parser.get_nodes_from_documents(llama_docs)


def _chunk_parent_document(llama_docs: list) -> list:
    """
    Parent-document retrieval: store small child chunks for precise retrieval
    but embed a reference to the larger parent chunk in metadata.  At query
    time the parent text is returned to the LLM instead of the child chunk.
    """
    from llama_index.core.node_parser import SentenceSplitter
    from llama_index.core import Document as LlamaDoc
    from llama_index.core.schema import TextNode

    parent_parser = SentenceSplitter(chunk_size=1024, chunk_overlap=64)
    child_parser = SentenceSplitter(chunk_size=256, chunk_overlap=32)

    all_children: list[TextNode] = []
    for doc in llama_docs:
        parent_nodes = parent_parser.get_nodes_from_documents([doc])
        for parent_node in parent_nodes:
            parent_text = parent_node.get_content()
            parent_meta = parent_node.metadata.copy()
            parent_doc = LlamaDoc(text=parent_text, metadata=parent_meta)
            child_nodes = child_parser.get_nodes_from_documents([parent_doc])
            for child in child_nodes:
                child.metadata['parent_text'] = parent_text
            all_children.extend(child_nodes)
    return all_children


def _get_nodes_from_documents(llama_docs: list, strategy: str = 'sentence') -> list:
    """Dispatch to the correct chunking strategy and return ready-to-embed nodes."""
    dispatch = {
        'sentence':        _chunk_sentence,
        'recursive':       _chunk_recursive,
        'sentence_window': _chunk_sentence_window,
        'parent_document': _chunk_parent_document,
    }
    fn = dispatch.get(strategy)
    if fn is None:
        logger.warning("Unknown chunking strategy %r — falling back to 'sentence'.", strategy)
        fn = _chunk_sentence
    return fn(llama_docs)


def _get_context_text(text: str, meta: dict, chunking_strategy: str) -> str:
    """
    Select the correct text to pass to the LLM for a retrieved chunk.

    • sentence_window  → use the ±3-sentence window stored in metadata
    • parent_document  → use the parent chunk stored in metadata
    • sentence / recursive → use the chunk text directly
    """
    if chunking_strategy == 'sentence_window':
        return meta.get('window') or text
    if chunking_strategy == 'parent_document':
        return meta.get('parent_text') or text
    return text


# ── Document processing ───────────────────────────────────────────────────────

def process_document_async(doc_id: int) -> None:
    """Enqueue a document for processing via Celery."""
    from projects.tasks import process_document
    process_document.delay(doc_id)


def _notify_doc_status(project_id: int, doc_id: int, status: str, **extra) -> None:
    """
    Push a real-time status update to connected WebSocket clients.
    Best-effort: any failure is logged at DEBUG level and silently ignored so
    that the main processing pipeline is never disrupted.
    """
    try:
        from channels.layers import get_channel_layer
        from asgiref.sync import async_to_sync
        channel_layer = get_channel_layer()
        if channel_layer is None:
            return
        data: dict = {'type': 'document_status', 'doc_id': doc_id, 'status': status}
        data.update(extra)
        async_to_sync(channel_layer.group_send)(
            f'project_{project_id}_docs',
            {'type': 'document.status.update', 'data': data},
        )
    except Exception:
        logger.debug('WS notify skipped for doc id=%s (channels unavailable)', doc_id)


def _process_document_sync(doc_id: int) -> None:
    """
    Full pipeline (called by the Celery task):
      1. Parse file via local readers (pypdf / python-docx / GPT-4o Vision)
      2. Chunk with the project's configured chunking_strategy
      3. Embed with OpenAI text-embedding-3-small
      4. Store nodes in ChromaDB
      5. Update KnowledgeDocument status

    Cancellation: if the document is deleted (or status changed to CANCELLED)
    while processing, the function detects this before committing to ChromaDB
    and exits cleanly.
    """
    from django.db import close_old_connections
    close_old_connections()

    from projects.models import KnowledgeDocument
    from django.utils import timezone

    try:
        doc = KnowledgeDocument.objects.select_related('project').get(pk=doc_id)
    except KnowledgeDocument.DoesNotExist:
        logger.warning("process_document_sync: doc id=%s not found (was it deleted?)", doc_id)
        return

    try:
        doc.status = KnowledgeDocument.Status.PROCESSING
        doc.error_message = ''
        doc.save(update_fields=['status', 'error_message'])
        _notify_doc_status(doc.project_id, doc_id, 'processing')

        # ── Parse ─────────────────────────────────────────────────────────────
        llama_docs = _load_document(doc)
        if not llama_docs:
            raise ValueError("No content could be extracted from the document.")

        # Attach retrieval metadata to every parsed page
        for ld in llama_docs:
            ld.metadata.update({
                'doc_id':     str(doc.id),
                'doc_name':   doc.original_name,
                'project_id': str(doc.project_id),
            })
            ld.excluded_llm_metadata_keys   = ['doc_id', 'project_id']
            ld.excluded_embed_metadata_keys = ['doc_id', 'project_id']

        # ── Chunk (strategy-aware) ─────────────────────────────────────────────
        strategy = doc.project.chunking_strategy
        nodes = _get_nodes_from_documents(llama_docs, strategy)
        if not nodes:
            raise ValueError("Document produced zero chunks after parsing.")

        # ── Embed ─────────────────────────────────────────────────────────────
        texts = [n.get_content() for n in nodes]
        embed_model = _make_embed_model()
        embeddings = embed_model.get_text_embedding_batch(texts, show_progress=False)

        # ── Cancellation check ────────────────────────────────────────────────
        close_old_connections()
        try:
            doc.refresh_from_db(fields=['status'])
        except KnowledgeDocument.DoesNotExist:
            logger.info("Document id=%s was deleted during processing — aborting.", doc_id)
            return

        if doc.status == KnowledgeDocument.Status.CANCELLED:
            logger.info("Document id=%s was cancelled — aborting.", doc_id)
            _notify_doc_status(doc.project_id, doc_id, 'cancelled')
            return

        # ── Store in ChromaDB ─────────────────────────────────────────────────
        collection = _get_collection(doc.project_id)
        try:
            # Idempotent: remove stale chunks from a previous failed run
            collection.delete(where={"doc_id": str(doc.id)})
        except Exception:
            pass  # Empty collection — OK

        ids = [f"doc_{doc.id}_node_{i}" for i in range(len(nodes))]

        metadatas = []
        for i, n in enumerate(nodes):
            m = n.metadata if hasattr(n, 'metadata') else {}
            entry: dict[str, str] = {
                "doc_id":     str(doc.id),
                "doc_name":   doc.original_name,
                "page":       str(m.get("page_label", m.get("page", ""))),
                "node_index": str(i),
            }
            # Strategy-specific extra metadata stored for retrieval-time expansion
            if strategy == 'sentence_window':
                entry["window"] = m.get("window", "")
            elif strategy == 'parent_document':
                entry["parent_text"] = m.get("parent_text", "")
            metadatas.append(entry)

        collection.add(ids=ids, embeddings=embeddings, documents=texts, metadatas=metadatas)

        # ── Finalise ──────────────────────────────────────────────────────────
        close_old_connections()
        doc.status       = KnowledgeDocument.Status.READY
        doc.chunk_count  = len(nodes)
        doc.processed_at = timezone.now()
        doc.error_message = ''
        doc.save(update_fields=['status', 'chunk_count', 'processed_at', 'error_message'])
        _notify_doc_status(doc.project_id, doc_id, 'ready', chunk_count=len(nodes))

        logger.info(
            "Processed '%s' (id=%s) → %d chunks (strategy=%s) in project_%s",
            doc.original_name, doc.id, len(nodes), strategy, doc.project_id,
        )

    except Exception as exc:
        logger.exception("Failed to process document id=%s", doc_id)
        close_old_connections()
        try:
            doc.refresh_from_db(fields=['status'])
            if doc.status != KnowledgeDocument.Status.CANCELLED:
                doc.status = KnowledgeDocument.Status.FAILED
                doc.error_message = str(exc)[:1000]
                doc.save(update_fields=['status', 'error_message'])
                _notify_doc_status(
                    doc.project_id, doc_id, 'failed',
                    error_message=doc.error_message,
                )
        except KnowledgeDocument.DoesNotExist:
            pass
        except Exception:
            logger.exception("Could not save FAILED status for doc id=%s", doc_id)
    finally:
        close_old_connections()


# ── Document loading ──────────────────────────────────────────────────────────

def _load_document(doc) -> list:
    """
    Route a document to the appropriate parser.

    • TXT / MD  → read directly (already plain text)
    • PDF       → pypdf (direct, no LlamaIndex reader dependency)
    • DOCX/DOC  → python-docx
    • Images    → GPT-4o Vision
    """
    from llama_index.core import Document as LlamaDoc

    file_path = Path(doc.file.path)
    ft = doc.file_type.lower()

    if ft in ('txt', 'md', 'markdown'):
        content = file_path.read_text(encoding='utf-8', errors='ignore')
        return [LlamaDoc(text=content or "[Empty file]", metadata={'file_name': doc.original_name})]

    if ft == 'pdf':
        return _load_pdf(doc, file_path)

    if ft in ('docx', 'doc'):
        return _load_docx(doc, file_path)

    if ft in ('png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'):
        return _extract_image_via_vision(doc, file_path)

    raise ValueError(f"Unsupported file type: '{ft}'")


def _load_pdf(doc, file_path: Path) -> list:
    """Parse PDF page-by-page using pypdf."""
    from llama_index.core import Document as LlamaDoc
    import pypdf

    reader = pypdf.PdfReader(str(file_path))
    pages = []
    for i, page in enumerate(reader.pages):
        text = page.extract_text() or ""
        text = text.strip()
        if text:
            pages.append(LlamaDoc(
                text=text,
                metadata={
                    'file_name':  doc.original_name,
                    'page_label': str(i + 1),
                    'page':       str(i + 1),
                },
            ))

    if not pages:
        logger.warning(
            "pypdf extracted no text from '%s' — falling back to GPT-4o Vision.",
            doc.original_name,
        )
        return _extract_image_via_vision(doc, file_path)

    logger.info("pypdf: %d page(s) extracted from '%s'", len(pages), doc.original_name)
    return pages


def _load_docx(doc, file_path: Path) -> list:
    """Parse DOCX/DOC using python-docx."""
    from llama_index.core import Document as LlamaDoc
    import docx as python_docx

    document = python_docx.Document(str(file_path))
    paragraphs = [p.text.strip() for p in document.paragraphs if p.text.strip()]
    for table in document.tables:
        for row in table.rows:
            row_text = " | ".join(cell.text.strip() for cell in row.cells if cell.text.strip())
            if row_text:
                paragraphs.append(row_text)

    text = "\n\n".join(paragraphs)
    if not text.strip():
        text = "[Empty document]"

    logger.info("python-docx: %d paragraph(s) from '%s'", len(paragraphs), doc.original_name)
    return [LlamaDoc(text=text, metadata={'file_name': doc.original_name})]


def _extract_image_via_vision(doc, file_path: Path) -> list:
    """Extract text from an image (or image-only PDF thumbnail) using GPT-4o Vision."""
    from llama_index.core import Document as LlamaDoc
    from openai import OpenAI

    mime_map = {
        'jpg': 'image/jpeg', 'jpeg': 'image/jpeg',
        'png': 'image/png', 'gif': 'image/gif',
        'webp': 'image/webp', 'bmp': 'image/bmp',
        'pdf': 'image/png',
    }
    mime = mime_map.get(doc.file_type.lower(), 'image/jpeg')
    b64 = base64.b64encode(file_path.read_bytes()).decode('utf-8')

    client = OpenAI(api_key=settings.OPENAI_API_KEY)
    resp = client.chat.completions.create(
        model='gpt-4o',
        messages=[{
            'role': 'user',
            'content': [
                {'type': 'image_url', 'image_url': {'url': f'data:{mime};base64,{b64}', 'detail': 'high'}},
                {'type': 'text', 'text': (
                    'Extract and transcribe ALL text visible in this image — '
                    'headings, body text, captions, labels, tables, and any other '
                    'textual content. Format it clearly and completely.'
                )},
            ],
        }],
        max_tokens=4096,
    )
    extracted = resp.choices[0].message.content or f'[Image: {doc.original_name} — no text found]'
    return [LlamaDoc(text=extracted, metadata={'file_name': doc.original_name, 'source_type': 'image_ocr'})]


# ── Query transformation helpers ──────────────────────────────────────────────

_NEEDS_REWRITE = re.compile(
    r'\b(it|its|he|she|his|her|they|their|them|this|that|these|those)\b'
    r'|^(and|but|also|what about|how about|tell me more)\b',
    re.IGNORECASE,
)


def _contextualize_query(query: str, chat_history: list[dict], client) -> str:
    """
    Rewrite a follow-up query into a fully self-contained search query.
    Falls back silently to the original query on any failure.
    """
    if not chat_history:
        return query

    q_stripped = query.strip()
    has_pronoun_or_connector = bool(_NEEDS_REWRITE.search(q_stripped))
    is_long_enough = len(q_stripped) >= 60
    has_named_entity = bool(re.search(r'[A-Z][a-z]+', q_stripped))
    if not has_pronoun_or_connector and is_long_enough and has_named_entity:
        logger.debug('Query rewrite skipped (self-contained): %r', query)
        return query

    recent = chat_history[-6:]
    history_text = '\n'.join(
        f"{'User' if m['role'] == 'user' else 'Assistant'}: {m['content'][:400]}"
        for m in recent
    )

    try:
        resp = client.chat.completions.create(
            model='gpt-4o-mini',
            messages=[
                {
                    'role': 'system',
                    'content': (
                        'You are a search-query rewriter for a retrieval system.\n'
                        'Given a conversation history and a follow-up question, output a single, '
                        'self-contained search query that captures the full intent — as if there '
                        'were no prior conversation.\n\n'
                        'Rules:\n'
                        '• Resolve all pronouns and vague references ("it", "the program", "him", "that")\n'
                        '• Expand with synonyms for key terms\n'
                        '• Include any relevant names, topics, or domain context from the history\n'
                        '• Output ONLY the rewritten query — no preamble, no explanation'
                    ),
                },
                {
                    'role': 'user',
                    'content': f'Conversation history:\n{history_text}\n\nFollow-up question: {query}',
                },
            ],
            temperature=0,
            max_tokens=120,
        )
        rewritten = resp.choices[0].message.content.strip()
        if rewritten:
            logger.debug('Query rewrite: %r → %r', query, rewritten)
            return rewritten
    except Exception:
        logger.debug('Query contextualization failed — using original query')

    return query


def _hyde_embedding(query: str, client, embed_model) -> list[float]:
    """
    Hypothetical Document Embeddings (HyDE):
    Generate a short hypothetical passage that would answer the query,
    embed it, then average with the original query embedding for a
    richer retrieval signal.
    """
    try:
        resp = client.chat.completions.create(
            model='gpt-4o-mini',
            messages=[
                {
                    'role': 'system',
                    'content': (
                        'Write a short, factual passage (2–4 sentences) that directly answers '
                        'the following question. Write as if it were an excerpt from a relevant document.'
                    ),
                },
                {'role': 'user', 'content': query},
            ],
            temperature=0.5,
            max_tokens=200,
        )
        hypothetical = resp.choices[0].message.content.strip()
        if not hypothetical:
            raise ValueError("Empty HyDE response")

        hyde_emb = embed_model.get_text_embedding(hypothetical)
        query_emb = embed_model.get_query_embedding(query)
        # Average the two embeddings
        avg = [(a + b) / 2.0 for a, b in zip(query_emb, hyde_emb)]
        logger.debug("HyDE embedding generated for query: %r", query[:80])
        return avg

    except Exception as exc:
        logger.debug("HyDE failed (%s) — using plain query embedding.", exc)
        return embed_model.get_query_embedding(query)


def _generate_query_variants(query: str, client, n: int = 4) -> list[str]:
    """
    Generate n paraphrase variants of the query using gpt-4o-mini.
    Returns the original query prepended to the variant list.
    """
    try:
        resp = client.chat.completions.create(
            model='gpt-4o-mini',
            messages=[
                {
                    'role': 'system',
                    'content': (
                        f'Generate {n} alternative phrasings of the user\'s question for a '
                        f'document retrieval system. Use different words, angles, and synonyms '
                        f'to maximize retrieval coverage. Output one phrasing per line — '
                        f'no numbering, no extra text.'
                    ),
                },
                {'role': 'user', 'content': query},
            ],
            temperature=0.7,
            max_tokens=300,
        )
        lines = resp.choices[0].message.content.strip().split('\n')
        variants = [ln.strip() for ln in lines if ln.strip()][:n]
        logger.debug("Generated %d query variants for: %r", len(variants), query[:60])
        return [query] + variants
    except Exception as exc:
        logger.debug("Multi-query variant generation failed (%s) — using original query.", exc)
        return [query]


# ── Retrieval helpers ─────────────────────────────────────────────────────────

def _dense_retrieve(collection, query_embedding: list[float], fetch_k: int) -> list[tuple]:
    """
    Dense vector retrieval from ChromaDB.
    Returns list of (id, text, meta, distance) sorted by distance ascending.
    """
    results = collection.query(
        query_embeddings=[query_embedding],
        n_results=fetch_k,
        include=['documents', 'metadatas', 'distances'],
    )
    ids   = results['ids'][0]   if results['ids']   else []
    texts = results['documents'][0] if results['documents'] else []
    metas = results['metadatas'][0]  if results['metadatas']  else []
    dists = results['distances'][0]  if results['distances']  else []
    return list(zip(ids, texts, metas, dists))


def _bm25_retrieve(
    all_ids: list[str],
    all_texts: list[str],
    query_text: str,
    fetch_k: int,
) -> list[str]:
    """
    BM25 (Okapi BM25) keyword retrieval over the full document corpus.
    Returns a list of chunk IDs in descending BM25-score order.
    """
    try:
        from rank_bm25 import BM25Okapi
    except ImportError:
        logger.debug("rank_bm25 not installed — BM25 retrieval skipped.")
        return []

    if not all_texts:
        return []

    tokenized_corpus = [t.lower().split() for t in all_texts]
    bm25 = BM25Okapi(tokenized_corpus)
    tokenized_query = query_text.lower().split()
    scores = bm25.get_scores(tokenized_query)
    ranked_indices = sorted(range(len(scores)), key=lambda i: scores[i], reverse=True)
    return [all_ids[i] for i in ranked_indices[:fetch_k]]


def _rrf_merge(ranked_lists: list[list[str]], k: int = 60) -> list[str]:
    """
    Reciprocal Rank Fusion: merge multiple ranked ID lists into a single
    ranked list.  score(id) = Σ  1 / (k + rank + 1)  across all lists.
    """
    scores: dict[str, float] = {}
    for ranked in ranked_lists:
        for rank, id_ in enumerate(ranked):
            scores[id_] = scores.get(id_, 0.0) + 1.0 / (k + rank + 1)
    return sorted(scores.keys(), key=lambda x: scores[x], reverse=True)


def _rerank_chunks(
    query: str,
    candidates: list[tuple[str, str, dict]],
    top_k: int,
) -> list[tuple[str, str, dict]]:
    """
    Re-rank (id, text, meta) candidates using a cross-encoder.
    Returns the top_k best candidates in score-descending order.
    Falls back silently to the original order if the reranker is unavailable.
    """
    if not candidates:
        return candidates

    reranker = _get_reranker()
    if reranker is None:
        return candidates[:top_k]

    try:
        pairs = [(query, text) for _, text, _ in candidates]
        scores = reranker.predict(pairs)
        ranked = sorted(zip(scores, candidates), key=lambda x: x[0], reverse=True)
        reranked = [item for _, item in ranked]
        logger.debug(
            "Re-ranked %d → top %d (top score=%.4f)",
            len(candidates), top_k, ranked[0][0] if ranked else 0,
        )
        return reranked[:top_k]
    except Exception as exc:
        logger.warning("Re-ranking failed (%s) — using RRF order.", exc)
        return candidates[:top_k]


def _retrieve_for_query(
    collection,
    query_embedding: list[float],
    query_text: str,
    fetch_k: int,
    hybrid_search_enabled: bool,
    bm25_k: int,
    all_ids: list[str],
    all_texts: list[str],
    all_metas: list[dict],
) -> list[tuple[str, str, dict, float]]:
    """
    Run dense + optional BM25 retrieval for a single query embedding.
    Returns list of (id, text, meta, distance).
    """
    total = len(all_ids)
    actual_fetch_k = min(fetch_k, total) if total > 0 else 0
    if actual_fetch_k == 0:
        return []

    # Dense retrieval
    dense_results = _dense_retrieve(collection, query_embedding, actual_fetch_k)
    dense_id_order = [r[0] for r in dense_results]
    id_to_data: dict[str, tuple[str, dict, float]] = {
        r[0]: (r[1], r[2], r[3]) for r in dense_results
    }

    if not hybrid_search_enabled:
        # Pure dense — no RRF needed
        return [(id_, *id_to_data[id_]) for id_ in dense_id_order]

    # BM25 retrieval over full corpus
    bm25_id_order = _bm25_retrieve(all_ids, all_texts, query_text, actual_fetch_k)

    # Ensure BM25-only results have entries in id_to_data
    for id_, text, meta in zip(all_ids, all_texts, all_metas):
        if id_ not in id_to_data:
            id_to_data[id_] = (text, meta, 1.0)  # distance=1.0 means not in dense top-k

    # RRF merge
    merged_ids = _rrf_merge([dense_id_order, bm25_id_order], k=bm25_k)

    return [(id_, *id_to_data[id_]) for id_ in merged_ids if id_ in id_to_data]


# ── Main streaming query function ─────────────────────────────────────────────

def query_project_stream(
    project_id: int,
    query: str,
    chat_history: list[dict],
    project_config: dict,
    debug: bool = False,
) -> Iterator[dict]:
    """
    Full Group-1 RAG query pipeline:

      1. Query contextualization (resolve pronouns / follow-ups)
      2. HyDE embedding  (optional)
      3. Multi-query variant generation  (optional)
      4. Hybrid retrieval  (dense + BM25 + RRF)  per variant
      5. Deduplication by chunk ID across variants
      6. Cross-encoder re-ranking  (optional)
      7. Context assembly (strategy-aware: sentence_window / parent_document)
      8. LLM streaming via OpenAI

    Yields:
      {'type': 'chunk',  'content': '...'}
      {'type': 'done',   'sources': [...]}
      {'type': 'error',  'message': '...'}
    """
    from openai import OpenAI

    try:
        client = OpenAI(api_key=settings.OPENAI_API_KEY)

        # Signal to the frontend that processing has started — lets the UI
        # switch from the "Typing…" placeholder to a live progress indicator
        # while the (potentially slow) retrieval pipeline runs.
        yield {'type': 'thinking', 'stage': 'retrieving'}

        # ── 1. Query contextualization ────────────────────────────────────────
        retrieval_query = _contextualize_query(query, chat_history, client)

        if debug and retrieval_query != query:
            yield {
                'type': 'debug',
                'stage': 'contextualized_query',
                'data': {'original': query, 'rewritten': retrieval_query},
            }

        embed_model = _make_embed_model()
        collection = _get_collection(project_id)
        total = collection.count()

        context_text = ''
        sources: list[dict] = []
        context_quality = 'none'   # 'high' | 'low' | 'none'

        if total > 0:
            top_k = project_config.get('similarity_top_k', 5)
            hybrid_search_enabled = project_config.get('hybrid_search_enabled', True)
            reranker_enabled = project_config.get('reranker_enabled', True)
            use_hyde = project_config.get('use_hyde', False)
            use_multi_query = project_config.get('use_multi_query', False)
            chunking_strategy = project_config.get('chunking_strategy', 'sentence')
            bm25_k = getattr(settings, 'RAG_BM25_K', 60)

            # Fetch a generous candidate pool — cast a wide net so relevant
            # chunks that score just outside the tight threshold are still found.
            # floor of 40 prevents under-fetching on small docs; ceil at 200 to
            # avoid scanning huge corpora for every query.
            fetch_k = min(max(top_k * 8, 40), min(total, 200))
            if hybrid_search_enabled:
                corpus = collection.get(include=["documents", "metadatas"])
                all_ids: list[str] = corpus['ids']
                all_texts: list[str] = corpus['documents']
                all_metas: list[dict] = corpus['metadatas']
            else:
                all_ids, all_texts, all_metas = [], [], []

            # ── 2. HyDE or plain query embedding ─────────────────────────────
            if use_hyde:
                primary_embedding = _hyde_embedding(retrieval_query, client, embed_model)
            else:
                primary_embedding = embed_model.get_query_embedding(retrieval_query)

            # ── 3. Multi-query variant generation ────────────────────────────
            if use_multi_query:
                query_variants = _generate_query_variants(retrieval_query, client, n=4)
            else:
                query_variants = [retrieval_query]

            if debug:
                yield {
                    'type': 'debug',
                    'stage': 'query_variants',
                    'data': {'variants': query_variants},
                }

            # ── 4. Retrieve for each variant, collect all candidates ──────────
            # seen_ids preserves insertion order while deduplicating
            seen_ids: dict[str, tuple[str, dict, float]] = {}

            for variant in query_variants:
                if variant == retrieval_query:
                    embedding = primary_embedding
                else:
                    embedding = embed_model.get_query_embedding(variant)

                retrieved = _retrieve_for_query(
                    collection=collection,
                    query_embedding=embedding,
                    query_text=variant,
                    fetch_k=fetch_k,
                    hybrid_search_enabled=hybrid_search_enabled,
                    bm25_k=bm25_k,
                    all_ids=all_ids,
                    all_texts=all_texts,
                    all_metas=all_metas,
                )
                for id_, text, meta, dist in retrieved:
                    if id_ not in seen_ids:
                        seen_ids[id_] = (text, meta, dist)
                    elif dist < seen_ids[id_][2]:
                        # A later variant found a better (lower-distance) match
                        # for this chunk — keep the best score.
                        seen_ids[id_] = (text, meta, dist)

            if debug:
                # Emit sorted by distance so the inspector shows best matches first
                _debug_sorted = sorted(seen_ids.items(), key=lambda x: x[1][2])
                yield {
                    'type': 'debug',
                    'stage': 'retrieved',
                    'data': {
                        'chunks': [
                            {
                                'doc_name': meta.get('doc_name', 'unknown'),
                                'text': text[:300],
                                'score': round(max(0.0, 1.0 - dist), 3),
                            }
                            for _, (text, meta, dist) in _debug_sorted[:15]
                        ],
                    },
                }

            # ── 5. Candidate selection + context quality assessment ───────────
            #
            # DESIGN: quality thresholds decide what to TELL the LLM about
            # confidence — they must NOT be used to silently exclude chunks that
            # are right below the "high" threshold.  The previous approach only
            # used fallback chunks when zero primary chunks existed; this caused
            # relevant chunks (e.g. a pricing line on a different page) to be
            # dropped whenever any "good" chunk was found.
            #
            # New approach:
            #   1. Sort all candidates by distance (best first).
            #   2. Include EVERY candidate below the generous inclusion cutoff.
            #   3. Derive context_quality purely from the best candidate's
            #      distance — it only affects the system-prompt phrasing, not
            #      which chunks reach the LLM.
            #   4. Let the reranker (or distance order) pick the final top_k.

            _HIGH_QUALITY_DIST = 0.75   # cosine dist < 0.75  → clearly relevant
            _INCLUDE_DIST      = 0.92   # cosine dist < 0.92  → include but flag as lower confidence

            # Sort by distance ascending so best matches are first
            sorted_candidates = sorted(
                seen_ids.items(),
                key=lambda x: x[1][2],
            )

            # Collect every candidate below the generous cutoff
            primary_candidates: list[tuple[str, str, dict]] = [
                (id_, text, meta)
                for id_, (text, meta, dist) in sorted_candidates
                if dist < _INCLUDE_DIST
            ]

            # Determine quality from the single best match
            best_dist = sorted_candidates[0][1][2] if sorted_candidates else 1.0

            if not primary_candidates:
                if sorted_candidates:
                    # Nothing below 0.92 — take the top results as a last resort
                    primary_candidates = [
                        (id_, text, meta)
                        for id_, (text, meta, _) in sorted_candidates[:top_k * 2]
                    ]
                    context_quality = 'low'
                    logger.debug(
                        'All candidates above inclusion threshold; using top-%d as last resort',
                        len(primary_candidates),
                    )
                # else: total > 0 but seen_ids empty — context_quality stays 'none'
            elif best_dist < _HIGH_QUALITY_DIST:
                context_quality = 'high'
            else:
                context_quality = 'low'
                logger.debug(
                    'Best candidate dist=%.3f — context quality: low (%d candidate(s) included)',
                    best_dist, len(primary_candidates),
                )

            # ── 6. Re-ranking ─────────────────────────────────────────────────
            if primary_candidates and reranker_enabled:
                # Re-rank candidates; use re-ranking query = retrieval_query
                # (the contextualised, self-contained form)
                primary_candidates = _rerank_chunks(
                    query=retrieval_query,
                    candidates=primary_candidates,
                    top_k=top_k,
                )
            else:
                primary_candidates = primary_candidates[:top_k]

            if debug:
                n_reranked = len(primary_candidates)
                yield {
                    'type': 'debug',
                    'stage': 'reranked',
                    'data': {
                        'chunks': [
                            {
                                'doc_name': meta.get('doc_name', 'unknown'),
                                'text': text[:300],
                                # Rank-decay score: 1st place ≈ 1.0, each rank decays by ~0.12
                                'score': round(1.0 / (1.0 + i * 0.75), 3),
                            }
                            for i, (_, text, meta) in enumerate(primary_candidates)
                        ],
                        'total_candidates': n_reranked,
                    },
                }

            # ── 7. Build context (strategy-aware text selection) ──────────────
            show_citations = project_config.get('show_citations', True)

            context_parts: list[str] = []
            for _, text, meta in primary_candidates:
                ctx_text = _get_context_text(text, meta, chunking_strategy)
                if show_citations:
                    source_label = f'[Source: {meta.get("doc_name", "unknown")}'
                    if meta.get('page'):
                        source_label += f', Page {meta["page"]}'
                    source_label += ']'
                    context_parts.append(f'{source_label}\n{ctx_text}')
                else:
                    context_parts.append(ctx_text)

            context_text = '\n\n---\n\n'.join(context_parts)

            # Deduplicate sources (one entry per unique doc)
            seen_doc_ids: set[str] = set()
            for _, _, meta in primary_candidates:
                doc_id_str = meta.get('doc_id', '')
                if doc_id_str and doc_id_str not in seen_doc_ids:
                    seen_doc_ids.add(doc_id_str)
                    sources.append({
                        'doc_id':   doc_id_str,
                        'doc_name': meta.get('doc_name', ''),
                    })

        # ── System prompt ─────────────────────────────────────────────────────
        system_prompt = project_config.get('system_prompt', '')
        show_citations = project_config.get('show_citations', True)

        if context_quality in ('high', 'low'):
            cite_instruction = (
                "Cite source documents where appropriate. "
                if show_citations else
                "Do NOT mention, reference, or cite any source documents, filenames, "
                "page numbers, or document names in your answer. "
                "Answer naturally as if the knowledge came from your own understanding. "
            )
            quality_note = (
                "Note: The retrieved context may be only partially relevant — use your "
                "best judgement. If the user used informal shorthand (e.g. 'python program' for a "
                "'software engineering mentorship'), extract the answer from whatever context is "
                "available and acknowledge any uncertainty rather than refusing to answer. "
                if context_quality == 'low' else ''
            )

            system_content = (
                f"{system_prompt}\n\n"
                "── Knowledge Base Context ──\n"
                f"{context_text}\n\n"
                "── Instructions ──\n"
                "Answer the user's question using the context above as your primary source. "
                + cite_instruction
                + quality_note
                + "IMPORTANT — DISAMBIGUATION RULE: When a query uses a vague or informal role "
                "title (e.g. 'head engineer', 'top developer', 'the boss', 'the leader'), you MUST "
                "scan the full context for EVERY person whose title, background, or description "
                "could plausibly match. List ALL such people with their exact titles. Never pick "
                "just one when multiple candidates exist. "
                "Only state facts that are explicitly present in the provided context — do NOT "
                "infer, speculate, or assume details not directly stated. "
                "If specific information is not present in the retrieved context say: "
                "'I don't have that specific information in the retrieved portions of this document. "
                "You may want to ask a more specific question or check the source document directly.' "
                "Do NOT say 'the document does not mention this' as that would imply the information "
                "is absent from the document entirely — it may simply not have been retrieved. "
                "If the context is insufficient, say so clearly and provide what help you can."
            )
        elif total == 0:
            system_content = (
                f"{system_prompt}\n\n"
                "Note: The knowledge base has no documents yet. "
                "Let the user know they need to upload documents first, then answer from general knowledge if possible."
            )
        else:
            # Retrieval found nothing relevant — give the LLM document names so
            # it can make an intelligent suggestion instead of a dead-end reply.
            ready_doc_names: list[str] = project_config.get('ready_doc_names', [])
            if ready_doc_names:
                doc_list = '\n'.join(f'  • {n}' for n in ready_doc_names)
                doc_hint = (
                    f"\n\nDocuments in the knowledge base:\n{doc_list}\n\n"
                    "IMPORTANT: The user's query did not match any content in the knowledge base — "
                    "this is likely a TERMINOLOGY MISMATCH, not a missing document. "
                    "For example, the user might say 'python program' but the document is about "
                    "'software engineering mentorship'. "
                    "You MUST:\n"
                    "1. Acknowledge that you couldn't find a direct match for their exact wording.\n"
                    "2. Point out which document(s) are available by name.\n"
                    "3. Ask a specific clarifying question that helps them rephrase — "
                    "   e.g. 'Are you asking about the [document name]? If so, could you rephrase using "
                    "   the program's actual name?'\n"
                    "4. Do NOT say 'the document does not contain this information' — you haven't "
                    "   read the full document, only failed to retrieve a matching chunk.\n"
                    "Do NOT make up answers. Do NOT pretend to know the content."
                )
            else:
                doc_hint = (
                    "\n\nNo matching content was found. Ask the user to rephrase their question "
                    "using more specific terms from the document, or to verify the right document is uploaded."
                )
            system_content = f"{system_prompt}{doc_hint}"

        messages: list[dict] = [{'role': 'system', 'content': system_content}]
        for msg in chat_history[-6:]:
            messages.append({'role': msg['role'], 'content': msg['content']})
        messages.append({'role': 'user', 'content': query})

        # Signal that retrieval is done and LLM generation is starting
        yield {'type': 'thinking', 'stage': 'generating'}

        stream = client.chat.completions.create(
            model=project_config.get('model', 'gpt-4o-mini'),
            messages=messages,
            temperature=float(project_config.get('temperature', 0.1)),
            max_tokens=2048,
            stream=True,
            stream_options={"include_usage": True},
        )

        input_tokens: int | None = None
        output_tokens: int | None = None

        for chunk in stream:
            # The final chunk (after [DONE]) carries usage when include_usage=True
            if chunk.usage:
                input_tokens  = chunk.usage.prompt_tokens
                output_tokens = chunk.usage.completion_tokens
                continue
            if not chunk.choices:
                continue
            delta = chunk.choices[0].delta
            if delta.content:
                yield {'type': 'chunk', 'content': delta.content}

        yield {
            'type': 'done',
            'sources': sources,
            'context_quality': context_quality,
            'input_tokens': input_tokens,
            'output_tokens': output_tokens,
        }

    except Exception as exc:
        logger.exception("RAG query failed for project_id=%s", project_id)
        yield {'type': 'error', 'message': str(exc)}


# ── Index management ──────────────────────────────────────────────────────────

def delete_document_from_index(project_id: int, doc_id: int) -> None:
    """Remove all chunks for a document from ChromaDB."""
    try:
        collection = _get_collection(project_id)
        collection.delete(where={"doc_id": str(doc_id)})
        logger.info("Removed index chunks for doc id=%s (project=%s)", doc_id, project_id)
    except Exception:
        logger.exception("Failed to delete doc id=%s from index", doc_id)


def delete_project_index(project_id: int) -> None:
    """Drop the entire ChromaDB collection for a project."""
    try:
        client = _get_chroma_client()
        client.delete_collection(f"project_{project_id}")
        logger.info("Deleted ChromaDB collection for project_%s", project_id)
    except Exception:
        logger.exception("Failed to delete project index for project_id=%s", project_id)


# ── Evaluation helpers ────────────────────────────────────────────────────────

def run_eval_query(
    project_id: int,
    question: str,
    project_config: dict,
) -> tuple[str, list[dict]]:
    """
    Run a single RAG query synchronously (no streaming to client).
    Used exclusively by the evaluation Celery task.

    Returns (answer_text, sources).
    """
    answer_parts: list[str] = []
    sources: list[dict] = []

    for event in query_project_stream(project_id, question, [], project_config, debug=False):
        if event['type'] == 'chunk':
            answer_parts.append(event['content'])
        elif event['type'] == 'done':
            sources = event.get('sources', [])

    return ''.join(answer_parts), sources


def compute_answer_similarity(expected: str, actual: str) -> float:
    """
    Cosine similarity between two text embeddings (text-embedding-3-small).
    Returns a score in [0, 1] — higher means more semantically similar.

    OpenAI embeddings are unit-normalised, so cosine sim == dot product.
    We map the raw [-1, 1] range to [0, 1] as a safety measure.
    """
    import numpy as np

    if not expected.strip() or not actual.strip():
        return 0.0

    embed_model = _make_embed_model()
    try:
        e1 = np.array(embed_model.get_text_embedding(expected[:3000]))
        e2 = np.array(embed_model.get_text_embedding(actual[:3000]))
        norm1, norm2 = np.linalg.norm(e1), np.linalg.norm(e2)
        if norm1 == 0 or norm2 == 0:
            return 0.0
        cosine = float(np.dot(e1, e2) / (norm1 * norm2))
        return max(0.0, min(1.0, (cosine + 1.0) / 2.0))
    except Exception as exc:
        logger.warning("compute_answer_similarity failed: %s", exc)
        return 0.0
