import uuid

from django.conf import settings
from django.db import models

DEFAULT_SYSTEM_PROMPT = (
    "You are a helpful assistant with access to the provided knowledge base. "
    "Answer questions accurately and concisely based on the available documents. "
    "When referencing specific information, mention the source document name. "
    "If the knowledge base doesn't contain enough information to fully answer the question, "
    "say so clearly while providing what help you can."
)

MODEL_CHOICES = [
    ('gpt-4o-mini', 'GPT-4o Mini (fast & affordable)'),
    ('gpt-4o', 'GPT-4o (most capable)'),
    ('gpt-4-turbo', 'GPT-4 Turbo'),
]

CHUNKING_STRATEGY_CHOICES = [
    ('sentence', 'Sentence Splitter (default)'),
    ('recursive', 'Recursive Character Splitting'),
    ('sentence_window', 'Sentence Window'),
    ('parent_document', 'Parent Document'),
]


class Project(models.Model):
    workspace = models.ForeignKey(
        'workspaces.Workspace',
        on_delete=models.CASCADE,
        related_name='projects',
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name='created_projects',
    )
    name = models.CharField(max_length=255)
    description = models.TextField(blank=True)

    # RAG configuration
    system_prompt = models.TextField(default=DEFAULT_SYSTEM_PROMPT)
    model = models.CharField(max_length=50, choices=MODEL_CHOICES, default='gpt-4o-mini')
    temperature = models.FloatField(default=0.1)
    similarity_top_k = models.IntegerField(default=6)
    show_citations = models.BooleanField(default=True)

    # ── Group 1: RAG quality settings ────────────────────────────────────────
    chunking_strategy = models.CharField(
        max_length=20,
        choices=CHUNKING_STRATEGY_CHOICES,
        default='sentence',
        help_text='Controls how documents are split into chunks at ingestion time.',
    )
    hybrid_search_enabled = models.BooleanField(
        default=True,
        help_text='Combine dense vector search with BM25 keyword search, merged via RRF.',
    )
    reranker_enabled = models.BooleanField(
        default=False,
        help_text='Re-rank retrieved chunks with a cross-encoder before passing to the LLM.',
    )
    use_hyde = models.BooleanField(
        default=False,
        help_text='Hypothetical Document Embeddings: embed a generated hypothetical answer instead of the raw query.',
    )
    use_multi_query = models.BooleanField(
        default=False,
        help_text='Generate 3–5 query variants, retrieve for each, then deduplicate before re-ranking.',
    )

    # Public embed token (used by the embeddable widget, no auth required)
    public_token = models.UUIDField(default=uuid.uuid4, unique=True, editable=False, db_index=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self) -> str:
        return self.name

    @property
    def document_count(self) -> int:
        return self.documents.count()

    @property
    def ready_document_count(self) -> int:
        return self.documents.filter(status=KnowledgeDocument.Status.READY).count()


class KnowledgeDocument(models.Model):
    class Status(models.TextChoices):
        PENDING = 'pending', 'Pending'
        PROCESSING = 'processing', 'Processing'
        READY = 'ready', 'Ready'
        FAILED = 'failed', 'Failed'
        CANCELLED = 'cancelled', 'Cancelled'

    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name='documents')
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name='uploaded_documents',
    )

    file = models.FileField(upload_to='documents/%Y/%m/%d/')
    original_name = models.CharField(max_length=255)
    file_type = models.CharField(max_length=20)   # pdf, docx, txt, png, jpg …
    file_size = models.BigIntegerField()           # bytes

    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING,
        db_index=True,
    )
    error_message = models.TextField(blank=True)
    chunk_count = models.IntegerField(default=0)

    created_at = models.DateTimeField(auto_now_add=True)
    processed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self) -> str:
        return self.original_name


class ChatSession(models.Model):
    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name='sessions')
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name='chat_sessions',
    )
    title = models.CharField(max_length=255, default='New Chat')

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-updated_at']

    def __str__(self) -> str:
        return self.title


class ChatMessage(models.Model):
    class Role(models.TextChoices):
        USER = 'user', 'User'
        ASSISTANT = 'assistant', 'Assistant'

    session = models.ForeignKey(ChatSession, on_delete=models.CASCADE, related_name='messages')
    role = models.CharField(max_length=20, choices=Role.choices)
    content = models.TextField()
    # [{'doc_id': '42', 'doc_name': 'Report.pdf'}]
    sources = models.JSONField(default=list)
    # 'high' | 'low' | 'none' — set for assistant messages only; null for user messages
    context_quality = models.CharField(max_length=10, null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['created_at']

    def __str__(self) -> str:
        return f'{self.role}: {self.content[:60]}'


class MessageFeedback(models.Model):
    class Rating(models.TextChoices):
        UP = 'up', 'Thumbs Up'
        DOWN = 'down', 'Thumbs Down'
    message = models.OneToOneField(ChatMessage, on_delete=models.CASCADE, related_name='feedback')
    rating = models.CharField(max_length=10, choices=Rating.choices)
    created_at = models.DateTimeField(auto_now_add=True)
    class Meta:
        ordering = ['-created_at']


class QueryLog(models.Model):
    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name='query_logs')
    session = models.ForeignKey(ChatSession, on_delete=models.SET_NULL, null=True, blank=True, related_name='query_logs')
    query = models.TextField()
    context_quality = models.CharField(max_length=10, default='none')  # 'high' | 'low' | 'none'
    response_time_ms = models.IntegerField(null=True, blank=True)
    input_tokens = models.IntegerField(null=True, blank=True)
    output_tokens = models.IntegerField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    class Meta:
        ordering = ['-created_at']


class SystemPromptVersion(models.Model):
    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name='prompt_versions')
    prompt = models.TextField()
    label = models.CharField(max_length=100, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    class Meta:
        ordering = ['-created_at']


# ── Evaluation System ─────────────────────────────────────────────────────────

class EvaluationSet(models.Model):
    """A named collection of ground-truth Q/A pairs used to evaluate RAG quality."""
    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name='eval_sets')
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL, null=True, blank=True,
    )
    name = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self) -> str:
        return self.name


class EvaluationCase(models.Model):
    """A single ground-truth Q/A pair within an EvaluationSet."""
    evaluation_set = models.ForeignKey(EvaluationSet, on_delete=models.CASCADE, related_name='cases')
    question = models.TextField()
    expected_answer = models.TextField(blank=True)
    # Optional: list of partial document-name strings that should appear in retrieved sources.
    # e.g. ["policy.pdf", "handbook"] — checked as case-insensitive substrings.
    expected_sources = models.JSONField(default=list, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['created_at']

    def __str__(self) -> str:
        return self.question[:80]


class EvaluationRun(models.Model):
    """One full execution of an EvaluationSet — stores aggregate scores."""
    class Status(models.TextChoices):
        PENDING   = 'pending',   'Pending'
        RUNNING   = 'running',   'Running'
        COMPLETED = 'completed', 'Completed'
        FAILED    = 'failed',    'Failed'

    evaluation_set = models.ForeignKey(EvaluationSet, on_delete=models.CASCADE, related_name='runs')
    run_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL, null=True, blank=True,
    )
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    started_at = models.DateTimeField(auto_now_add=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    total_cases = models.IntegerField(default=0)
    # retrieval_score: % of cases where at least one expected source was retrieved (0–1)
    retrieval_score = models.FloatField(null=True, blank=True)
    # answer_score: average cosine similarity between expected and actual answers (0–1)
    answer_score = models.FloatField(null=True, blank=True)
    error_message = models.TextField(blank=True)

    class Meta:
        ordering = ['-started_at']

    def __str__(self) -> str:
        return f"Run #{self.pk} ({self.status})"


class EvaluationCaseResult(models.Model):
    """Per-case result for one EvaluationRun."""
    run = models.ForeignKey(EvaluationRun, on_delete=models.CASCADE, related_name='results')
    case = models.ForeignKey(EvaluationCase, on_delete=models.CASCADE, related_name='results')
    actual_answer = models.TextField()
    retrieved_sources = models.JSONField(default=list)  # [{doc_id, doc_name}]
    retrieval_hit = models.BooleanField()               # True if expected source(s) were retrieved
    answer_similarity = models.FloatField(null=True, blank=True)  # 0–1 cosine sim
    latency_ms = models.IntegerField(null=True, blank=True)

    class Meta:
        ordering = ['case__created_at']
