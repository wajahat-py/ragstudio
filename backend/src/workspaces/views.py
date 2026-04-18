import logging
import uuid
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from .email import send_invitation_email
from .mixins import WorkspaceScopedMixin, get_or_create_personal_workspace
from .models import Invitation, Membership, Workspace, _unique_slug
from .permissions import (
    can_change_role_to, can_delete_workspace, can_invite,
    can_manage_members, can_transfer_ownership,
)
from .serializers import (
    InvitationSerializer, InviteCreateSerializer,
    MembershipSerializer, PublicInvitationSerializer,
    WorkspaceSerializer, WorkspaceUpdateSerializer,
)

logger = logging.getLogger(__name__)
User = get_user_model()


def _check_seat_limit(workspace: Workspace) -> bool:
    limit = Workspace.SEAT_LIMITS.get(workspace.plan)
    if limit is None:
        return False
    current = workspace.memberships.count()
    pending = Invitation.objects.filter(
        workspace=workspace, accepted_at__isnull=True, expires_at__gt=timezone.now()
    ).count()
    return (current + pending) >= limit


class WorkspaceListView(WorkspaceScopedMixin, APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        memberships = (
            Membership.objects
            .select_related('workspace')
            .filter(user=request.user)
            .order_by('joined_at')
        )
        result = []
        for m in memberships:
            d = WorkspaceSerializer(m.workspace).data
            d['role'] = m.role
            d['is_current'] = m.workspace.id == request.workspace.id
            result.append(d)
        return Response(result)


class WorkspaceDetailView(WorkspaceScopedMixin, APIView):
    permission_classes = [permissions.IsAuthenticated]

    def _get(self, request, ws_id):
        try:
            return Membership.objects.select_related('workspace').get(
                user=request.user, workspace_id=ws_id
            )
        except Membership.DoesNotExist:
            return None

    def get(self, request, ws_id):
        m = self._get(request, ws_id)
        if not m:
            return Response({'detail': 'Not found.'}, status=status.HTTP_404_NOT_FOUND)
        data = WorkspaceSerializer(m.workspace).data
        data['role'] = m.role
        return Response(data)

    def patch(self, request, ws_id):
        m = self._get(request, ws_id)
        if not m:
            return Response({'detail': 'Not found.'}, status=status.HTTP_404_NOT_FOUND)
        if not can_manage_members(m):
            return Response({'detail': 'Only owners and admins can update workspace settings.'}, status=403)
        s = WorkspaceUpdateSerializer(m.workspace, data=request.data, partial=True)
        s.is_valid(raise_exception=True)
        s.save()
        return Response(WorkspaceSerializer(m.workspace).data)

    def delete(self, request, ws_id):
        m = self._get(request, ws_id)
        if not m:
            return Response({'detail': 'Not found.'}, status=status.HTTP_404_NOT_FOUND)
        if not can_delete_workspace(m):
            return Response({'detail': 'Only the owner can delete the workspace.'}, status=403)
        if m.workspace.memberships.count() > 1:
            return Response({'detail': 'Remove all other members before deleting.'}, status=400)
        m.workspace.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class MemberListView(WorkspaceScopedMixin, APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, ws_id):
        if not Membership.objects.filter(user=request.user, workspace_id=ws_id).exists():
            return Response({'detail': 'Not found.'}, status=status.HTTP_404_NOT_FOUND)
        members = (
            Membership.objects
            .select_related('user', 'invited_by')
            .filter(workspace_id=ws_id)
            .order_by('joined_at')
        )
        return Response(MembershipSerializer(members, many=True).data)


class MemberDetailView(WorkspaceScopedMixin, APIView):
    permission_classes = [permissions.IsAuthenticated]

    def _get(self, request, ws_id, mid):
        try:
            my = Membership.objects.get(user=request.user, workspace_id=ws_id)
        except Membership.DoesNotExist:
            return None, None
        try:
            target = Membership.objects.select_related('user', 'workspace').get(id=mid, workspace_id=ws_id)
        except Membership.DoesNotExist:
            return None, None
        return my, target

    def patch(self, request, ws_id, membership_id):
        my, target = self._get(request, ws_id, membership_id)
        if my is None:
            return Response({'detail': 'Not found.'}, status=404)
        if not can_manage_members(my):
            return Response({'detail': 'Insufficient permissions.'}, status=403)
        if target.user_id == request.user.id:
            return Response({'detail': 'Use the transfer-ownership endpoint to change your own role.'}, status=400)

        new_role = request.data.get('role')
        if new_role is not None and not can_change_role_to(my, new_role):
            return Response({'detail': f"You cannot assign the role '{new_role}'."}, status=403)

        if new_role is not None:
            target.role = new_role
            target.save(update_fields=['role'])

        target.refresh_from_db()
        return Response(MembershipSerializer(target).data)

    def delete(self, request, ws_id, membership_id):
        my, target = self._get(request, ws_id, membership_id)
        if my is None:
            return Response({'detail': 'Not found.'}, status=404)

        if target.user_id == request.user.id:
            if target.role == 'owner' and target.workspace.memberships.filter(role='owner').count() == 1:
                return Response({'detail': 'Transfer ownership before leaving.'}, status=400)
            target.delete()
            return Response(status=204)

        if not can_manage_members(my):
            return Response({'detail': 'Insufficient permissions.'}, status=403)
        if target.role == 'owner':
            return Response({'detail': 'Cannot remove the owner.'}, status=400)

        target.delete()
        return Response(status=204)


class TransferOwnershipView(WorkspaceScopedMixin, APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, ws_id):
        try:
            my = Membership.objects.get(user=request.user, workspace_id=ws_id)
        except Membership.DoesNotExist:
            return Response({'detail': 'Not found.'}, status=404)

        if not can_transfer_ownership(my):
            return Response({'detail': 'Only the owner can transfer ownership.'}, status=403)

        new_owner_id = request.data.get('new_owner_membership_id')
        if not new_owner_id:
            return Response({'detail': 'new_owner_membership_id is required.'}, status=400)

        try:
            target = Membership.objects.select_related('user').get(id=new_owner_id, workspace_id=ws_id)
        except Membership.DoesNotExist:
            return Response({'detail': 'Target member not found.'}, status=404)

        if target.user_id == request.user.id:
            return Response({'detail': 'You are already the owner.'}, status=400)

        my.role = Membership.Role.ADMIN
        my.save(update_fields=['role'])
        target.role = Membership.Role.OWNER
        target.save(update_fields=['role'])

        return Response({'detail': f'Ownership transferred to {target.user.email}.'})


class InvitationListView(WorkspaceScopedMixin, APIView):
    permission_classes = [permissions.IsAuthenticated]

    def _my(self, request, ws_id):
        try:
            return Membership.objects.select_related('workspace').get(user=request.user, workspace_id=ws_id)
        except Membership.DoesNotExist:
            return None

    def get(self, request, ws_id):
        my = self._my(request, ws_id)
        if not my:
            return Response({'detail': 'Not found.'}, status=404)
        if not can_manage_members(my):
            return Response({'detail': 'Insufficient permissions.'}, status=403)

        invitations = Invitation.objects.filter(
            workspace_id=ws_id, accepted_at__isnull=True, expires_at__gt=timezone.now()
        ).order_by('-created_at')
        return Response(InvitationSerializer(invitations, many=True).data)

    def post(self, request, ws_id):
        my = self._my(request, ws_id)
        if not my:
            return Response({'detail': 'Not found.'}, status=404)
        if not can_invite(my):
            return Response({'detail': 'Only owners and admins can invite members.'}, status=403)

        if _check_seat_limit(my.workspace):
            limit = Workspace.SEAT_LIMITS.get(my.workspace.plan)
            return Response(
                {'detail': f'Your {my.workspace.plan} plan allows {limit} seat(s). Upgrade to invite more.', 'code': 'seat_limit_exceeded'},
                status=403,
            )

        s = InviteCreateSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        email = s.validated_data['email'].lower()
        role = s.validated_data['role']

        try:
            existing_user = User.objects.get(email=email)
            if Membership.objects.filter(workspace=my.workspace, user=existing_user).exists():
                return Response({'detail': f'{email} is already a member.'}, status=400)
        except User.DoesNotExist:
            pass

        expires_at = timezone.now() + timedelta(days=Invitation._EXPIRY_DAYS)
        invitation, created = Invitation.objects.get_or_create(
            workspace=my.workspace,
            email=email,
            defaults={'role': role, 'invited_by': request.user, 'expires_at': expires_at},
        )
        if not created:
            invitation.role = role
            invitation.token = uuid.uuid4()
            invitation.expires_at = expires_at
            invitation.invited_by = request.user
            invitation.save(update_fields=['role', 'token', 'expires_at', 'invited_by'])

        try:
            send_invitation_email(invitation)
        except Exception:
            pass

        return Response(InvitationSerializer(invitation).data, status=201)


class InvitationDetailView(WorkspaceScopedMixin, APIView):
    permission_classes = [permissions.IsAuthenticated]

    def delete(self, request, ws_id, invitation_id):
        try:
            my = Membership.objects.get(user=request.user, workspace_id=ws_id)
        except Membership.DoesNotExist:
            return Response({'detail': 'Not found.'}, status=404)
        if not can_manage_members(my):
            return Response({'detail': 'Insufficient permissions.'}, status=403)
        try:
            inv = Invitation.objects.get(id=invitation_id, workspace_id=ws_id)
        except Invitation.DoesNotExist:
            return Response({'detail': 'Invitation not found.'}, status=404)
        inv.delete()
        return Response(status=204)


class PublicInvitationView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request, token):
        try:
            inv = Invitation.objects.select_related('workspace', 'invited_by').get(token=token)
        except (Invitation.DoesNotExist, ValueError):
            return Response({'detail': 'Invalid invitation link.'}, status=404)
        return Response(PublicInvitationSerializer(inv).data)


class AcceptInvitationView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, token):
        try:
            inv = Invitation.objects.select_related('workspace').get(token=token)
        except Invitation.DoesNotExist:
            return Response({'detail': 'Invalid invitation link.'}, status=404)

        if inv.is_expired:
            return Response({'detail': 'This invitation has expired.'}, status=400)
        if inv.accepted_at is not None:
            return Response({'detail': 'This invitation has already been used.'}, status=400)
        if request.user.email.lower() != inv.email.lower():
            return Response({'detail': f'This invitation was sent to {inv.email}.'}, status=400)
        if Membership.objects.filter(workspace=inv.workspace, user=request.user).exists():
            return Response({'detail': 'You are already a member of this workspace.'}, status=400)

        Membership.objects.create(
            workspace=inv.workspace,
            user=request.user,
            role=inv.role,
            invited_by=inv.invited_by,
        )
        inv.accepted_at = timezone.now()
        inv.save(update_fields=['accepted_at'])

        return Response({
            'detail': f"You've joined {inv.workspace.name}.",
            'workspace_id': inv.workspace.id,
            'workspace_name': inv.workspace.name,
        })
