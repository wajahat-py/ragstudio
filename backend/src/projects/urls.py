from django.urls import path

from .views import (
    ChatView,
    DocumentCancelView,
    DocumentDetailView,
    DocumentFileView,
    DocumentListView,
    DocumentReprocessView,
    MessageFeedbackView,
    MessageListView,
    ProjectAnalyticsView,
    ProjectDetailView,
    ProjectListView,
    ProjectRotateTokenView,
    SessionDetailView,
    SessionListView,
    SystemPromptVersionDetailView,
    SystemPromptVersionListView,
)
from .views_eval import (
    EvaluationCaseDetailView,
    EvaluationCaseListView,
    EvaluationRunDetailView,
    EvaluationRunListView,
    EvaluationSetDetailView,
    EvaluationSetListView,
)

urlpatterns = [
    # ── Projects ───────────────────────────────────────────────────────────────
    path('', ProjectListView.as_view(), name='project-list'),
    path('<int:pk>/', ProjectDetailView.as_view(), name='project-detail'),
    path('<int:pk>/analytics/', ProjectAnalyticsView.as_view(), name='project-analytics'),
    path('<int:pk>/rotate-token/', ProjectRotateTokenView.as_view(), name='project-rotate-token'),

    # ── Knowledge documents ────────────────────────────────────────────────────
    path('<int:pk>/documents/', DocumentListView.as_view(), name='document-list'),
    path('<int:pk>/documents/<int:doc_id>/', DocumentDetailView.as_view(), name='document-detail'),
    path('<int:pk>/documents/<int:doc_id>/file/', DocumentFileView.as_view(), name='document-file'),
    path('<int:pk>/documents/<int:doc_id>/cancel/', DocumentCancelView.as_view(), name='document-cancel'),
    path('<int:pk>/documents/<int:doc_id>/reprocess/', DocumentReprocessView.as_view(), name='document-reprocess'),

    # ── Chat sessions ──────────────────────────────────────────────────────────
    path('<int:pk>/sessions/', SessionListView.as_view(), name='session-list'),
    path('<int:pk>/sessions/<int:sid>/', SessionDetailView.as_view(), name='session-detail'),
    path('<int:pk>/sessions/<int:sid>/messages/', MessageListView.as_view(), name='message-list'),
    path('<int:pk>/sessions/<int:sid>/chat/', ChatView.as_view(), name='chat'),
    path('<int:pk>/sessions/<int:sid>/messages/<int:mid>/feedback/', MessageFeedbackView.as_view(), name='message-feedback'),

    # ── Prompt versioning ─────────────────────────────────────────────────────
    path('<int:pk>/prompt-versions/', SystemPromptVersionListView.as_view(), name='prompt-version-list'),
    path('<int:pk>/prompt-versions/<int:vid>/', SystemPromptVersionDetailView.as_view(), name='prompt-version-detail'),

    # ── Evaluation ────────────────────────────────────────────────────────────
    path('<int:pk>/eval-sets/', EvaluationSetListView.as_view(), name='eval-set-list'),
    path('<int:pk>/eval-sets/<int:sid>/', EvaluationSetDetailView.as_view(), name='eval-set-detail'),
    path('<int:pk>/eval-sets/<int:sid>/cases/', EvaluationCaseListView.as_view(), name='eval-case-list'),
    path('<int:pk>/eval-sets/<int:sid>/cases/<int:cid>/', EvaluationCaseDetailView.as_view(), name='eval-case-detail'),
    path('<int:pk>/eval-sets/<int:sid>/runs/', EvaluationRunListView.as_view(), name='eval-run-list'),
    path('<int:pk>/eval-sets/<int:sid>/runs/<int:rid>/', EvaluationRunDetailView.as_view(), name='eval-run-detail'),
]
