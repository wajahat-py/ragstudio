"""
Projects API views — RAG chatbot pipeline
=========================================

Endpoint map
────────────
Projects
  GET  /api/projects/                        list
  POST /api/projects/                        create
  GET  /api/projects/<pk>/                   detail
  PATCH /api/projects/<pk>/                  update
  DELETE /api/projects/<pk>/                 delete

Documents
  GET  /api/projects/<pk>/documents/                   list
  POST /api/projects/<pk>/documents/                   upload
  DELETE /api/projects/<pk>/documents/<doc_id>/        delete
  POST /api/projects/<pk>/documents/<doc_id>/reprocess/ reprocess

Chat sessions
  GET  /api/projects/<pk>/sessions/                    list
  POST /api/projects/<pk>/sessions/                    create
  PATCH /api/projects/<pk>/sessions/<sid>/             rename
  DELETE /api/projects/<pk>/sessions/<sid>/            delete
  GET  /api/projects/<pk>/sessions/<sid>/messages/     list messages
  POST /api/projects/<pk>/sessions/<sid>/chat/         streaming chat (SSE)
"""

from __future__ import annotations

import json
import logging
import mimetypes
import os
import time

from django.conf import settings
from django.db.models import Count, Q
from django.http import FileResponse, StreamingHttpResponse
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.parsers import MultiPartParser, FormParser
from rest_framework.response import Response
from rest_framework.views import APIView

from workspaces.mixins import WorkspaceScopedMixin
from workspaces.models import Membership

from .models import (
    ChatMessage, ChatSession, EvaluationCase, EvaluationRun,
    EvaluationSet, KnowledgeDocument, Project,
)
from .serializers import (
    ChatMessageSerializer,
    ChatSessionSerializer,
    EvaluationCaseSerializer,
    EvaluationRunListSerializer,
    EvaluationRunSerializer,
    EvaluationSetSerializer,
    KnowledgeDocumentSerializer,
    ProjectCreateSerializer,
    ProjectSerializer,
)
from .services import rag_service

logger = logging.getLogger(__name__)

# ── Allowed MIME types → canonical extension ──────────────────────────────────
ALLOWED_MIME_TO_EXT: dict[str, str] = {
    'application/pdf':  'pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
    'application/msword': 'doc',
    'text/plain':       'txt',
    'text/markdown':    'md',
    'image/png':        'png',
    'image/jpeg':       'jpg',
    'image/gif':        'gif',
    'image/webp':       'webp',
    'image/bmp':        'bmp',
}

ALLOWED_EXTENSIONS = settings.KNOWLEDGE_ALLOWED_EXTENSIONS
MAX_FILE_SIZE = settings.KNOWLEDGE_MAX_FILE_SIZE  # 50 MB


def _can_edit(membership: Membership) -> bool:
    return membership.role in ('owner', 'admin', 'member')


def _can_delete(membership: Membership) -> bool:
    return membership.role in ('owner', 'admin')


def _get_project(request, pk: int) -> Project | None:
    try:
        return (
            Project.objects
            .select_related('created_by')
            .get(pk=pk, workspace=request.workspace)
        )
    except Project.DoesNotExist:
        return None


# ── Projects ──────────────────────────────────────────────────────────────────

class ProjectListView(WorkspaceScopedMixin, APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        qs = (
            Project.objects
            .filter(workspace=request.workspace)
            .select_related('created_by')
            .annotate(
                _document_count=Count('documents', distinct=True),
                _ready_document_count=Count(
                    'documents',
                    filter=Q(documents__status='ready'),
                    distinct=True,
                ),
                _session_count=Count('sessions', distinct=True),
            )
        )
        return Response(ProjectSerializer(qs, many=True).data)

    def post(self, request):
        if not _can_edit(request.membership):
            return Response({'detail': 'You do not have permission to create projects.'}, status=403)

        ser = ProjectCreateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        project = ser.save(workspace=request.workspace, created_by=request.user)
        return Response(ProjectSerializer(project).data, status=201)


class ProjectDetailView(WorkspaceScopedMixin, APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        project = _get_project(request, pk)
        if not project:
            return Response({'detail': 'Not found.'}, status=404)
        return Response(ProjectSerializer(project).data)

    def patch(self, request, pk):
        project = _get_project(request, pk)
        if not project:
            return Response({'detail': 'Not found.'}, status=404)
        if not _can_edit(request.membership):
            return Response({'detail': 'You do not have permission to edit this project.'}, status=403)

        ser = ProjectCreateSerializer(project, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        project = ser.save()
        return Response(ProjectSerializer(project).data)

    def delete(self, request, pk):
        project = _get_project(request, pk)
        if not project:
            return Response({'detail': 'Not found.'}, status=404)
        if not _can_delete(request.membership):
            return Response({'detail': 'Only owners and admins can delete projects.'}, status=403)

        # Remove the vector index so ChromaDB stays clean
        rag_service.delete_project_index(project.id)
        project.delete()
        return Response(status=204)


class ProjectRotateTokenView(WorkspaceScopedMixin, APIView):
    """POST /api/projects/<pk>/rotate-token/ — generate a new public_token."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        project = _get_project(request, pk)
        if not project:
            return Response({'detail': 'Not found.'}, status=404)
        if not _can_delete(request.membership):
            return Response({'detail': 'Only owners and admins can rotate the public token.'}, status=403)

        import uuid
        project.public_token = uuid.uuid4()
        project.save(update_fields=['public_token'])
        return Response({'public_token': str(project.public_token)})


# ── Knowledge Documents ───────────────────────────────────────────────────────

class DocumentListView(WorkspaceScopedMixin, APIView):
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    def get(self, request, pk):
        project = _get_project(request, pk)
        if not project:
            return Response({'detail': 'Not found.'}, status=404)

        docs = project.documents.select_related('uploaded_by').order_by('-created_at')
        return Response(KnowledgeDocumentSerializer(docs, many=True).data)

    def post(self, request, pk):
        project = _get_project(request, pk)
        if not project:
            return Response({'detail': 'Not found.'}, status=404)
        if not _can_edit(request.membership):
            return Response({'detail': 'You do not have permission to upload documents.'}, status=403)

        uploaded_file = request.FILES.get('file')
        if not uploaded_file:
            return Response({'detail': 'No file provided.'}, status=400)

        # File size check
        if uploaded_file.size > MAX_FILE_SIZE:
            max_mb = MAX_FILE_SIZE // (1024 * 1024)
            return Response({'detail': f'File exceeds the {max_mb} MB size limit.'}, status=400)

        # Determine extension from name (lower-case, no leading dot)
        original_name = uploaded_file.name or 'unknown'
        ext = original_name.rsplit('.', 1)[-1].lower() if '.' in original_name else ''

        if ext not in ALLOWED_EXTENSIONS:
            return Response(
                {'detail': f"File type '.{ext}' is not supported. "
                           f"Allowed: {', '.join(sorted(ALLOWED_EXTENSIONS))}."},
                status=400,
            )

        # Guard against MIME mismatch (content-type sniffing attack)
        content_type = uploaded_file.content_type or ''
        guessed_ext = ALLOWED_MIME_TO_EXT.get(content_type, ext)
        # Allow if either the extension or guessed_ext matches — some browsers send wrong MIME
        if guessed_ext not in ALLOWED_EXTENSIONS and ext not in ALLOWED_EXTENSIONS:
            return Response({'detail': 'Unrecognised content type.'}, status=400)

        doc = KnowledgeDocument.objects.create(
            project=project,
            uploaded_by=request.user,
            file=uploaded_file,
            original_name=original_name,
            file_type=ext,
            file_size=uploaded_file.size,
            status=KnowledgeDocument.Status.PENDING,
        )

        # Kick off background processing
        rag_service.process_document_async(doc.id)

        return Response(KnowledgeDocumentSerializer(doc).data, status=201)


class DocumentDetailView(WorkspaceScopedMixin, APIView):
    permission_classes = [permissions.IsAuthenticated]

    def _get_doc(self, project_id: int, doc_id: int) -> KnowledgeDocument | None:
        """Direct lookup by both IDs — avoids any RelatedManager caching issues."""
        try:
            return KnowledgeDocument.objects.get(pk=doc_id, project_id=project_id)
        except KnowledgeDocument.DoesNotExist:
            return None

    def delete(self, request, pk, doc_id):
        project = _get_project(request, pk)
        if not project:
            return Response({'detail': 'Not found.'}, status=404)
        if not _can_edit(request.membership):
            return Response({'detail': 'You do not have permission to delete documents.'}, status=403)

        doc = self._get_doc(project.id, doc_id)
        if not doc:
            logger.warning(
                "DELETE doc: doc_id=%s not found in project=%s (user=%s)",
                doc_id, project.id, request.user.id,
            )
            return Response({'detail': 'Document not found.'}, status=404)

        # If the processing thread is running, signal cancellation so it aborts
        # cleanly before touching ChromaDB.
        if doc.status in (KnowledgeDocument.Status.PENDING, KnowledgeDocument.Status.PROCESSING):
            doc.status = KnowledgeDocument.Status.CANCELLED
            doc.save(update_fields=['status'])

        # Clean vector index (best-effort; thread may add a few orphan chunks
        # if it races past the cancellation check — they'll be cleaned on next
        # reprocess or project deletion)
        rag_service.delete_document_from_index(project.id, doc.id)

        # Remove file from disk
        try:
            if doc.file:
                file_path = doc.file.path
                if os.path.isfile(file_path):
                    os.remove(file_path)
        except Exception:
            logger.warning("Could not delete file for doc id=%s", doc.id)

        doc.delete()
        return Response(status=204)


class DocumentFileView(WorkspaceScopedMixin, APIView):
    """
    GET /api/projects/<pk>/documents/<doc_id>/file/

    Streams the original uploaded file to the authenticated user.
    Returns the raw bytes with the correct Content-Type so the browser
    can render PDFs, images, and plain-text files inline.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk, doc_id):
        project = _get_project(request, pk)
        if not project:
            return Response({'detail': 'Not found.'}, status=404)

        try:
            doc = KnowledgeDocument.objects.get(pk=doc_id, project_id=project.id)
        except KnowledgeDocument.DoesNotExist:
            return Response({'detail': 'Document not found.'}, status=404)

        if not doc.file:
            return Response({'detail': 'No file attached to this document.'}, status=404)

        try:
            file_path = doc.file.path
            if not os.path.isfile(file_path):
                return Response({'detail': 'File not found on server.'}, status=404)
        except Exception:
            return Response({'detail': 'File not accessible.'}, status=404)

        mime_type, _ = mimetypes.guess_type(doc.original_name)
        if not mime_type:
            # Sensible fallbacks by extension
            fallbacks = {
                'pdf': 'application/pdf',
                'docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                'doc': 'application/msword',
                'txt': 'text/plain',
                'md': 'text/plain',
                'png': 'image/png',
                'jpg': 'image/jpeg',
                'jpeg': 'image/jpeg',
                'gif': 'image/gif',
                'webp': 'image/webp',
            }
            mime_type = fallbacks.get(doc.file_type.lower(), 'application/octet-stream')

        response = FileResponse(
            open(file_path, 'rb'),
            content_type=mime_type,
            as_attachment=False,
        )
        # Encode filename for Content-Disposition (RFC 5987)
        safe_name = doc.original_name.encode('ascii', 'replace').decode('ascii')
        response['Content-Disposition'] = f"inline; filename=\"{safe_name}\""
        response['Content-Length'] = doc.file_size
        # Allow the browser to cache for 5 minutes (avoids re-fetching on re-open)
        response['Cache-Control'] = 'private, max-age=300'
        return response


class DocumentCancelView(WorkspaceScopedMixin, APIView):
    """
    POST /api/projects/<pk>/documents/<doc_id>/cancel/

    Cancels an in-progress or pending document.  If the document is already
    READY or FAILED, this is a no-op (returns the current state).
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk, doc_id):
        project = _get_project(request, pk)
        if not project:
            return Response({'detail': 'Not found.'}, status=404)
        if not _can_edit(request.membership):
            return Response({'detail': 'Permission denied.'}, status=403)

        try:
            doc = KnowledgeDocument.objects.get(pk=doc_id, project_id=project.id)
        except KnowledgeDocument.DoesNotExist:
            return Response({'detail': 'Document not found.'}, status=404)

        if doc.status in (KnowledgeDocument.Status.PENDING, KnowledgeDocument.Status.PROCESSING):
            doc.status = KnowledgeDocument.Status.CANCELLED
            doc.error_message = 'Cancelled by user.'
            doc.save(update_fields=['status', 'error_message'])
            rag_service.delete_document_from_index(project.id, doc.id)

        return Response(KnowledgeDocumentSerializer(doc).data)


class DocumentReprocessView(WorkspaceScopedMixin, APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk, doc_id):
        project = _get_project(request, pk)
        if not project:
            return Response({'detail': 'Not found.'}, status=404)
        if not _can_edit(request.membership):
            return Response({'detail': 'You do not have permission to reprocess documents.'}, status=403)

        try:
            doc = KnowledgeDocument.objects.get(pk=doc_id, project_id=project.id)
        except KnowledgeDocument.DoesNotExist:
            return Response({'detail': 'Document not found.'}, status=404)

        if doc.status == KnowledgeDocument.Status.PROCESSING:
            return Response({'detail': 'Document is already being processed.'}, status=400)

        doc.status = KnowledgeDocument.Status.PENDING
        doc.error_message = ''
        doc.chunk_count = 0
        doc.processed_at = None
        doc.save(update_fields=['status', 'error_message', 'chunk_count', 'processed_at'])

        rag_service.process_document_async(doc.id)
        return Response(KnowledgeDocumentSerializer(doc).data)


# ── Chat Sessions ─────────────────────────────────────────────────────────────

class SessionListView(WorkspaceScopedMixin, APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        project = _get_project(request, pk)
        if not project:
            return Response({'detail': 'Not found.'}, status=404)

        sessions = (
            project.sessions
            .annotate(_message_count=Count('messages', distinct=True))
            .order_by('-updated_at')
        )
        return Response(ChatSessionSerializer(sessions, many=True).data)

    def post(self, request, pk):
        project = _get_project(request, pk)
        if not project:
            return Response({'detail': 'Not found.'}, status=404)
        if not _can_edit(request.membership):
            return Response({'detail': 'You do not have permission to start a chat.'}, status=403)

        session = ChatSession.objects.create(project=project, created_by=request.user)
        return Response(ChatSessionSerializer(session).data, status=201)


class SessionDetailView(WorkspaceScopedMixin, APIView):
    permission_classes = [permissions.IsAuthenticated]

    def _get_session(self, project: Project, sid: int) -> ChatSession | None:
        try:
            return project.sessions.get(pk=sid)
        except ChatSession.DoesNotExist:
            return None

    def patch(self, request, pk, sid):
        project = _get_project(request, pk)
        if not project:
            return Response({'detail': 'Not found.'}, status=404)

        session = self._get_session(project, sid)
        if not session:
            return Response({'detail': 'Session not found.'}, status=404)

        title = request.data.get('title', '').strip()
        if not title:
            return Response({'detail': 'Title cannot be blank.'}, status=400)
        if len(title) > 255:
            return Response({'detail': 'Title is too long (max 255 chars).'}, status=400)

        session.title = title
        session.save(update_fields=['title'])
        return Response(ChatSessionSerializer(session).data)

    def delete(self, request, pk, sid):
        project = _get_project(request, pk)
        if not project:
            return Response({'detail': 'Not found.'}, status=404)
        if not _can_edit(request.membership):
            return Response({'detail': 'You do not have permission to delete this session.'}, status=403)

        session = self._get_session(project, sid)
        if not session:
            return Response({'detail': 'Session not found.'}, status=404)

        session.delete()
        return Response(status=204)


class MessageListView(WorkspaceScopedMixin, APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk, sid):
        project = _get_project(request, pk)
        if not project:
            return Response({'detail': 'Not found.'}, status=404)

        try:
            session = project.sessions.get(pk=sid)
        except ChatSession.DoesNotExist:
            return Response({'detail': 'Session not found.'}, status=404)

        messages = session.messages.select_related('feedback').order_by('created_at')
        return Response(ChatMessageSerializer(messages, many=True).data)


# ── Streaming Chat ─────────────────────────────────────────────────────────────

class ChatView(WorkspaceScopedMixin, APIView):
    """
    POST /api/projects/<pk>/sessions/<sid>/chat/

    Body: { "message": "..." }

    Returns: text/event-stream (SSE)
      data: {"type": "chunk",  "content": "..."}
      data: {"type": "done",   "sources": [...]}
      data: {"type": "error",  "message": "..."}
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk, sid):
        project = _get_project(request, pk)
        if not project:
            return Response({'detail': 'Project not found.'}, status=404)
        if not _can_edit(request.membership):
            return Response({'detail': 'You do not have permission to chat.'}, status=403)

        try:
            session = project.sessions.get(pk=sid)
        except ChatSession.DoesNotExist:
            return Response({'detail': 'Session not found.'}, status=404)

        message_text = (request.data.get('message') or '').strip()
        if not message_text:
            return Response({'detail': 'Message cannot be empty.'}, status=400)

        if len(message_text) > 8000:
            return Response({'detail': 'Message is too long (max 8 000 characters).'}, status=400)

        # Persist user message synchronously
        user_msg = ChatMessage.objects.create(
            session=session,
            role=ChatMessage.Role.USER,
            content=message_text,
        )

        # Auto-title the session on first message
        if session.title == 'New Chat' and session.messages.count() == 1:
            session.title = message_text[:60].rstrip() + ('…' if len(message_text) > 60 else '')
            session.save(update_fields=['title', 'updated_at'])

        # Fetch recent history (exclude the just-created user message)
        history = list(
            ChatMessage.objects
            .filter(session=session)
            .exclude(pk=user_msg.pk)
            .order_by('created_at')
            .values('role', 'content')
        )

        # Fetch names of ready documents so the LLM can reference them when
        # retrieval fails (e.g. user uses different terminology than the doc).
        ready_doc_names: list[str] = list(
            project.documents
            .filter(status=KnowledgeDocument.Status.READY)
            .order_by('original_name')
            .values_list('original_name', flat=True)[:20]
        )

        project_config = {
            'system_prompt':         project.system_prompt,
            'model':                 project.model,
            'temperature':           project.temperature,
            'similarity_top_k':      project.similarity_top_k,
            'show_citations':        project.show_citations,
            'chunking_strategy':     project.chunking_strategy,
            'hybrid_search_enabled': project.hybrid_search_enabled,
            'reranker_enabled':      project.reranker_enabled,
            'use_hyde':              project.use_hyde,
            'use_multi_query':       project.use_multi_query,
            'ready_doc_names':       ready_doc_names,
        }

        # Track start time before the generator so timing captures retrieval too
        start_time = time.monotonic()

        # Closure captures mutable state for the generator
        accumulated: list[str] = []
        final_sources: list[dict] = []
        save_error: list[str] = []
        context_quality_state: list[str] = ['none']
        assistant_msg_id: list[int] = []

        def event_stream():
            try:
                for event in rag_service.query_project_stream(
                    project.id, message_text, history, project_config, debug=True
                ):
                    if event['type'] == 'chunk':
                        accumulated.append(event['content'])
                        yield f"data: {json.dumps({'type': 'chunk', 'content': event['content']})}\n\n"

                    elif event['type'] == 'done':
                        final_sources[:] = event.get('sources', [])
                        context_quality_state[0] = event.get('context_quality', 'none')
                        full_text = ''.join(accumulated)
                        elapsed_ms = int((time.monotonic() - start_time) * 1000)

                        # Persist assistant message (always store sources for auditability)
                        try:
                            assistant_db_msg = ChatMessage.objects.create(
                                session=session,
                                role=ChatMessage.Role.ASSISTANT,
                                content=full_text,
                                sources=final_sources,
                                context_quality=context_quality_state[0],
                            )
                            assistant_msg_id.append(assistant_db_msg.pk)
                            session.updated_at = timezone.now()
                            session.save(update_fields=['updated_at'])

                            # Save query log
                            from .models import QueryLog
                            QueryLog.objects.create(
                                project=project,
                                session=session,
                                query=message_text,
                                context_quality=context_quality_state[0],
                                response_time_ms=elapsed_ms,
                                input_tokens=event.get('input_tokens'),
                                output_tokens=event.get('output_tokens'),
                            )
                        except Exception as db_exc:
                            save_error.append(str(db_exc))
                            logger.exception("Failed to save assistant message for session %s", session.id)

                        # Only surface citations to the client when the setting is on
                        client_sources = final_sources if project_config.get('show_citations', True) else []
                        mid = assistant_msg_id[0] if assistant_msg_id else None
                        yield f"data: {json.dumps({'type': 'done', 'sources': client_sources, 'context_quality': context_quality_state[0], 'message_id': mid})}\n\n"

                    elif event['type'] == 'error':
                        yield f"data: {json.dumps(event)}\n\n"

                    else:
                        # Forward thinking, debug, and any future event types as-is
                        yield f"data: {json.dumps(event)}\n\n"

            except Exception as exc:
                logger.exception("Unexpected error in chat event_stream for session %s", sid)
                yield f"data: {json.dumps({'type': 'error', 'message': str(exc)})}\n\n"

        response = StreamingHttpResponse(event_stream(), content_type='text/event-stream')
        response['Cache-Control'] = 'no-cache'
        response['X-Accel-Buffering'] = 'no'
        response['Access-Control-Allow-Origin'] = '*'
        return response


# ── Message Feedback ──────────────────────────────────────────────────────────

class MessageFeedbackView(WorkspaceScopedMixin, APIView):
    """POST /api/projects/<pk>/sessions/<sid>/messages/<mid>/feedback/"""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk, sid, mid):
        project = _get_project(request, pk)
        if not project:
            return Response({'detail': 'Not found.'}, status=404)
        try:
            session = project.sessions.get(pk=sid)
            message = session.messages.get(pk=mid, role=ChatMessage.Role.ASSISTANT)
        except (ChatSession.DoesNotExist, ChatMessage.DoesNotExist):
            return Response({'detail': 'Message not found.'}, status=404)

        rating = request.data.get('rating')
        if rating not in ('up', 'down'):
            return Response({'detail': "rating must be 'up' or 'down'."}, status=400)

        from .models import MessageFeedback
        feedback, _ = MessageFeedback.objects.update_or_create(
            message=message,
            defaults={'rating': rating},
        )
        return Response({'rating': feedback.rating}, status=200)


# ── Project Analytics ─────────────────────────────────────────────────────────

class ProjectAnalyticsView(WorkspaceScopedMixin, APIView):
    """GET /api/projects/<pk>/analytics/"""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        from django.db.models import Count
        from django.utils import timezone as tz
        from datetime import timedelta
        from .models import QueryLog

        project = _get_project(request, pk)
        if not project:
            return Response({'detail': 'Not found.'}, status=404)

        now = tz.now()
        since_30 = now - timedelta(days=30)
        since_7  = now - timedelta(days=7)

        logs_30 = QueryLog.objects.filter(project=project, created_at__gte=since_30)

        total = logs_30.count()
        quality_breakdown = dict(logs_30.values_list('context_quality').annotate(n=Count('id')).values_list('context_quality', 'n'))
        high = quality_breakdown.get('high', 0)
        low  = quality_breakdown.get('low', 0)
        none_ = quality_breakdown.get('none', 0)

        # Recent failed queries
        failed = list(
            QueryLog.objects
            .filter(project=project, context_quality='none', created_at__gte=since_30)
            .order_by('-created_at')
            .values('query', 'created_at')[:10]
        )

        # Queries per day (last 7 days)
        from django.db.models.functions import TruncDate
        daily = list(
            QueryLog.objects
            .filter(project=project, created_at__gte=since_7)
            .annotate(date=TruncDate('created_at'))
            .values('date')
            .annotate(count=Count('id'))
            .order_by('date')
        )
        daily_data = [{'date': str(d['date']), 'count': d['count']} for d in daily]

        # Average response time
        from django.db.models import Avg, Sum
        avg_rt = logs_30.filter(response_time_ms__isnull=False).aggregate(avg=Avg('response_time_ms'))['avg']

        # Token usage
        token_agg = logs_30.aggregate(
            total_input=Sum('input_tokens'),
            total_output=Sum('output_tokens'),
        )
        total_input_tokens  = token_agg['total_input']  or 0
        total_output_tokens = token_agg['total_output'] or 0
        avg_tokens_per_query = (
            round((total_input_tokens + total_output_tokens) / total)
            if total > 0 else None
        )

        # Total sessions and messages
        total_sessions = project.sessions.count()
        total_messages = ChatMessage.objects.filter(session__project=project).count()

        # Top queries — most frequently asked (last 30d, top 10)
        top_queries_qs = (
            logs_30
            .values('query')
            .annotate(count=Count('id'))
            .order_by('-count')[:10]
        )
        top_queries = [{'query': row['query'], 'count': row['count']} for row in top_queries_qs]

        # Feedback breakdown (all time for this project)
        from .models import MessageFeedback
        fb_qs = (
            MessageFeedback.objects
            .filter(message__session__project=project)
            .values('rating')
            .annotate(count=Count('id'))
        )
        fb_map = {row['rating']: row['count'] for row in fb_qs}
        feedback_stats = {
            'up': fb_map.get('up', 0),
            'down': fb_map.get('down', 0),
        }

        return Response({
            'total_queries_30d': total,
            'context_quality': {'high': high, 'low': low, 'none': none_},
            'failed_queries': failed,
            'daily_queries': daily_data,
            'avg_response_time_ms': round(avg_rt) if avg_rt else None,
            'total_sessions': total_sessions,
            'total_messages': total_messages,
            'total_input_tokens': total_input_tokens,
            'total_output_tokens': total_output_tokens,
            'avg_tokens_per_query': avg_tokens_per_query,
            'top_queries': top_queries,
            'feedback_stats': feedback_stats,
        })


# ── System Prompt Versioning ──────────────────────────────────────────────────

class SystemPromptVersionListView(WorkspaceScopedMixin, APIView):
    """
    GET  /api/projects/<pk>/prompt-versions/  — list versions
    POST /api/projects/<pk>/prompt-versions/  — save current prompt as a version
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        from .models import SystemPromptVersion
        project = _get_project(request, pk)
        if not project:
            return Response({'detail': 'Not found.'}, status=404)
        versions = project.prompt_versions.select_related('created_by').order_by('-created_at')[:20]
        data = [
            {
                'id': v.id,
                'prompt': v.prompt,
                'label': v.label,
                'created_by': v.created_by.full_name if v.created_by else None,
                'created_at': v.created_at.isoformat(),
            }
            for v in versions
        ]
        return Response(data)

    def post(self, request, pk):
        from .models import SystemPromptVersion
        project = _get_project(request, pk)
        if not project:
            return Response({'detail': 'Not found.'}, status=404)
        if not _can_edit(request.membership):
            return Response({'detail': 'Insufficient permissions.'}, status=403)

        label = (request.data.get('label') or '').strip()[:100]
        version = SystemPromptVersion.objects.create(
            project=project,
            prompt=project.system_prompt,
            label=label,
            created_by=request.user,
        )
        return Response({
            'id': version.id,
            'prompt': version.prompt,
            'label': version.label,
            'created_by': request.user.full_name,
            'created_at': version.created_at.isoformat(),
        }, status=201)


class SystemPromptVersionDetailView(WorkspaceScopedMixin, APIView):
    """DELETE /api/projects/<pk>/prompt-versions/<vid>/"""
    permission_classes = [permissions.IsAuthenticated]

    def delete(self, request, pk, vid):
        from .models import SystemPromptVersion
        project = _get_project(request, pk)
        if not project:
            return Response({'detail': 'Not found.'}, status=404)
        if not _can_edit(request.membership):
            return Response({'detail': 'Insufficient permissions.'}, status=403)
        try:
            v = project.prompt_versions.get(pk=vid)
        except SystemPromptVersion.DoesNotExist:
            return Response({'detail': 'Not found.'}, status=404)
        v.delete()
        return Response(status=204)
