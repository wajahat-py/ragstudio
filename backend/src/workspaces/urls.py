from django.urls import path

from .views import (
    AcceptInvitationView,
    InvitationDetailView,
    InvitationListView,
    MemberDetailView,
    MemberListView,
    PublicInvitationView,
    TransferOwnershipView,
    WorkspaceDetailView,
    WorkspaceListView,
)

urlpatterns = [
    path('', WorkspaceListView.as_view(), name='workspace-list'),
    path('<int:ws_id>/', WorkspaceDetailView.as_view(), name='workspace-detail'),
    path('<int:ws_id>/members/', MemberListView.as_view(), name='workspace-member-list'),
    path('<int:ws_id>/members/<int:membership_id>/', MemberDetailView.as_view(), name='workspace-member-detail'),
    path('<int:ws_id>/transfer-ownership/', TransferOwnershipView.as_view(), name='workspace-transfer-ownership'),
    path('<int:ws_id>/invitations/', InvitationListView.as_view(), name='workspace-invitation-list'),
    path('<int:ws_id>/invitations/<int:invitation_id>/', InvitationDetailView.as_view(), name='workspace-invitation-detail'),
]

invitation_urlpatterns = [
    path('<str:token>/', PublicInvitationView.as_view(), name='invitation-detail'),
    path('<str:token>/accept/', AcceptInvitationView.as_view(), name='invitation-accept'),
]
