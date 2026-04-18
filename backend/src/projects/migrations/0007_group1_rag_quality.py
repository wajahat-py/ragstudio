"""
Group 1 — Core RAG Quality
===========================
Adds five new per-project settings that control the Group 1 RAG features:
  • chunking_strategy      — selects the document chunking algorithm
  • hybrid_search_enabled  — enables BM25 + dense + RRF retrieval
  • reranker_enabled       — enables cross-encoder re-ranking
  • use_hyde               — enables Hypothetical Document Embeddings
  • use_multi_query        — enables multi-query retrieval with deduplication

All fields default to their recommended production values so existing projects
continue to work unchanged after the migration.
"""

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('projects', '0006_project_public_token'),
    ]

    operations = [
        migrations.AddField(
            model_name='project',
            name='chunking_strategy',
            field=models.CharField(
                choices=[
                    ('sentence', 'Sentence Splitter (default)'),
                    ('recursive', 'Recursive Character Splitting'),
                    ('sentence_window', 'Sentence Window'),
                    ('parent_document', 'Parent Document'),
                ],
                default='sentence',
                help_text='Controls how documents are split into chunks at ingestion time.',
                max_length=20,
            ),
        ),
        migrations.AddField(
            model_name='project',
            name='hybrid_search_enabled',
            field=models.BooleanField(
                default=True,
                help_text='Combine dense vector search with BM25 keyword search, merged via RRF.',
            ),
        ),
        migrations.AddField(
            model_name='project',
            name='reranker_enabled',
            field=models.BooleanField(
                default=True,
                help_text='Re-rank retrieved chunks with a cross-encoder before passing to the LLM.',
            ),
        ),
        migrations.AddField(
            model_name='project',
            name='use_hyde',
            field=models.BooleanField(
                default=False,
                help_text=(
                    'Hypothetical Document Embeddings: embed a generated hypothetical answer '
                    'instead of the raw query.'
                ),
            ),
        ),
        migrations.AddField(
            model_name='project',
            name='use_multi_query',
            field=models.BooleanField(
                default=False,
                help_text=(
                    'Generate 3–5 query variants, retrieve for each, then deduplicate '
                    'before re-ranking.'
                ),
            ),
        ),
    ]
