from rest_framework import serializers

from .models import (
    CHUNKING_STRATEGY_CHOICES,
    MODEL_CHOICES,
    ChatMessage,
    ChatSession,
    EvaluationCase,
    EvaluationCaseResult,
    EvaluationRun,
    EvaluationSet,
    KnowledgeDocument,
    Project,
)

_VALID_MODELS = {c[0] for c in MODEL_CHOICES}
_VALID_CHUNKING = {c[0] for c in CHUNKING_STRATEGY_CHOICES}


# ── Project ───────────────────────────────────────────────────────────────────

class ProjectSerializer(serializers.ModelSerializer):
    created_by_name = serializers.SerializerMethodField()
    document_count = serializers.SerializerMethodField()
    ready_document_count = serializers.SerializerMethodField()
    session_count = serializers.SerializerMethodField()

    class Meta:
        model = Project
        fields = [
            'id', 'name', 'description',
            'system_prompt', 'model', 'temperature', 'similarity_top_k',
            'show_citations',
            'chunking_strategy', 'hybrid_search_enabled', 'reranker_enabled',
            'use_hyde', 'use_multi_query',
            'public_token',
            'document_count', 'ready_document_count', 'session_count',
            'created_by_name', 'created_at', 'updated_at',
        ]
        read_only_fields = [
            'id', 'public_token', 'created_by_name',
            'document_count', 'ready_document_count', 'session_count',
            'created_at', 'updated_at',
        ]

    def get_created_by_name(self, obj):
        if obj.created_by:
            return obj.created_by.full_name or obj.created_by.email
        return None

    def get_document_count(self, obj):
        v = getattr(obj, '_document_count', None)
        return v if v is not None else obj.documents.count()

    def get_ready_document_count(self, obj):
        v = getattr(obj, '_ready_document_count', None)
        return v if v is not None else obj.documents.filter(status=KnowledgeDocument.Status.READY).count()

    def get_session_count(self, obj):
        v = getattr(obj, '_session_count', None)
        return v if v is not None else obj.sessions.count()


class ProjectCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Project
        fields = [
            'name', 'description', 'system_prompt', 'model', 'temperature',
            'similarity_top_k', 'show_citations',
            'chunking_strategy', 'hybrid_search_enabled', 'reranker_enabled',
            'use_hyde', 'use_multi_query',
        ]
        extra_kwargs = {
            'description':           {'required': False, 'allow_blank': True},
            'system_prompt':         {'required': False},
            'model':                 {'required': False},
            'temperature':           {'required': False},
            'similarity_top_k':      {'required': False},
            'show_citations':        {'required': False},
            'chunking_strategy':     {'required': False},
            'hybrid_search_enabled': {'required': False},
            'reranker_enabled':      {'required': False},
            'use_hyde':              {'required': False},
            'use_multi_query':       {'required': False},
        }

    def validate_name(self, value: str) -> str:
        value = value.strip()
        if not value:
            raise serializers.ValidationError('Project name cannot be blank.')
        return value

    def validate_model(self, value: str) -> str:
        if value not in _VALID_MODELS:
            raise serializers.ValidationError(
                f"Invalid model '{value}'. Choose from: {', '.join(sorted(_VALID_MODELS))}."
            )
        return value

    def validate_chunking_strategy(self, value: str) -> str:
        if value not in _VALID_CHUNKING:
            raise serializers.ValidationError(
                f"Invalid chunking_strategy '{value}'. Choose from: {', '.join(sorted(_VALID_CHUNKING))}."
            )
        return value

    def validate_temperature(self, value: float) -> float:
        if not (0.0 <= value <= 2.0):
            raise serializers.ValidationError('Temperature must be between 0.0 and 2.0.')
        return value

    def validate_similarity_top_k(self, value: int) -> int:
        if not (1 <= value <= 20):
            raise serializers.ValidationError('similarity_top_k must be between 1 and 20.')
        return value


# ── KnowledgeDocument ─────────────────────────────────────────────────────────

class KnowledgeDocumentSerializer(serializers.ModelSerializer):
    uploaded_by_name = serializers.SerializerMethodField()

    class Meta:
        model = KnowledgeDocument
        fields = [
            'id', 'original_name', 'file_type', 'file_size',
            'status', 'error_message', 'chunk_count',
            'uploaded_by_name', 'created_at', 'processed_at',
        ]
        read_only_fields = fields

    def get_uploaded_by_name(self, obj):
        if obj.uploaded_by:
            return obj.uploaded_by.full_name or obj.uploaded_by.email
        return None


# ── ChatSession ───────────────────────────────────────────────────────────────

class ChatSessionSerializer(serializers.ModelSerializer):
    message_count = serializers.SerializerMethodField()

    class Meta:
        model = ChatSession
        fields = ['id', 'title', 'message_count', 'created_at', 'updated_at']
        read_only_fields = fields

    def get_message_count(self, obj):
        v = getattr(obj, '_message_count', None)
        return v if v is not None else obj.messages.count()


# ── ChatMessage ───────────────────────────────────────────────────────────────

class ChatMessageSerializer(serializers.ModelSerializer):
    feedback_rating = serializers.SerializerMethodField()

    class Meta:
        model = ChatMessage
        fields = ['id', 'role', 'content', 'sources', 'context_quality', 'feedback_rating', 'created_at']
        read_only_fields = fields

    def get_feedback_rating(self, obj):
        try:
            return obj.feedback.rating
        except Exception:
            return None


# ── Evaluation ────────────────────────────────────────────────────────────────

class EvaluationCaseSerializer(serializers.ModelSerializer):
    class Meta:
        model = EvaluationCase
        fields = ['id', 'question', 'expected_answer', 'expected_sources', 'created_at']
        read_only_fields = ['id', 'created_at']

    def validate_question(self, value: str) -> str:
        value = value.strip()
        if not value:
            raise serializers.ValidationError('Question cannot be blank.')
        return value

    def validate_expected_answer(self, value: str) -> str:
        return (value or '').strip()

    def validate_expected_sources(self, value) -> list:
        if not isinstance(value, list):
            raise serializers.ValidationError('expected_sources must be a list of strings.')
        return [str(s).strip() for s in value if str(s).strip()]


class EvaluationCaseResultSerializer(serializers.ModelSerializer):
    question = serializers.CharField(source='case.question', read_only=True)
    expected_answer = serializers.CharField(source='case.expected_answer', read_only=True)
    expected_sources = serializers.JSONField(source='case.expected_sources', read_only=True)

    class Meta:
        model = EvaluationCaseResult
        fields = [
            'id', 'question', 'expected_answer', 'expected_sources',
            'actual_answer', 'retrieved_sources',
            'retrieval_hit', 'answer_similarity', 'latency_ms',
        ]
        read_only_fields = fields


class EvaluationRunSerializer(serializers.ModelSerializer):
    results = EvaluationCaseResultSerializer(many=True, read_only=True)

    class Meta:
        model = EvaluationRun
        fields = [
            'id', 'status', 'started_at', 'completed_at',
            'total_cases', 'retrieval_score', 'answer_score',
            'error_message', 'results',
        ]
        read_only_fields = fields


class EvaluationRunListSerializer(serializers.ModelSerializer):
    """Lightweight serializer for listing runs (no per-case results)."""
    class Meta:
        model = EvaluationRun
        fields = [
            'id', 'status', 'started_at', 'completed_at',
            'total_cases', 'retrieval_score', 'answer_score', 'error_message',
        ]
        read_only_fields = fields


class EvaluationSetSerializer(serializers.ModelSerializer):
    case_count = serializers.SerializerMethodField()
    last_run = serializers.SerializerMethodField()
    created_by_name = serializers.SerializerMethodField()

    class Meta:
        model = EvaluationSet
        fields = [
            'id', 'name', 'description',
            'case_count', 'last_run', 'created_by_name',
            'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'case_count', 'last_run', 'created_by_name', 'created_at', 'updated_at']

    def get_case_count(self, obj) -> int:
        v = getattr(obj, '_case_count', None)
        return v if v is not None else obj.cases.count()

    def get_last_run(self, obj):
        # Use prefetched data when available (set by view via prefetch_related)
        prefetched = getattr(obj, '_prefetched_objects_cache', {})
        if 'runs' in prefetched:
            completed = [r for r in prefetched['runs'] if r.status == 'completed']
            run = completed[0] if completed else None
        else:
            run = obj.runs.filter(status='completed').first()
        if not run:
            return None
        return {
            'id': run.id,
            'started_at': run.started_at.isoformat(),
            'retrieval_score': run.retrieval_score,
            'answer_score': run.answer_score,
        }

    def get_created_by_name(self, obj):
        if obj.created_by:
            return obj.created_by.full_name or obj.created_by.email
        return None
