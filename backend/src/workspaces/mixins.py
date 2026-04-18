import logging

from rest_framework.exceptions import PermissionDenied

logger = logging.getLogger(__name__)


def get_or_create_personal_workspace(user):
    from .models import Membership, Workspace, _unique_slug

    membership = (
        Membership.objects
        .select_related('workspace')
        .filter(user=user)
        .order_by('joined_at')
        .first()
    )
    if membership:
        return membership.workspace, membership

    name = f"{user.first_name or user.email.split('@')[0]}'s Workspace"
    ws = Workspace.objects.create(name=name, slug=_unique_slug(name))
    membership = Membership.objects.create(workspace=ws, user=user, role=Membership.Role.OWNER)
    logger.info("Auto-created personal workspace '%s' for user %s", name, user.email)
    return ws, membership


class WorkspaceScopedMixin:
    """
    DRF mixin that injects request.workspace and request.membership.
    Reads X-Workspace-Id header for multi-workspace users.
    """

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)

        if not request.user or not request.user.is_authenticated:
            return

        from .models import Membership

        ws_id_header = request.META.get('HTTP_X_WORKSPACE_ID')
        qs = Membership.objects.select_related('workspace').filter(user=request.user)

        if ws_id_header:
            try:
                membership = qs.get(workspace_id=int(ws_id_header))
            except (Membership.DoesNotExist, ValueError, TypeError):
                raise PermissionDenied('You are not a member of the specified workspace.')
        else:
            membership = qs.order_by('joined_at').first()
            if not membership:
                _, membership = get_or_create_personal_workspace(request.user)
                membership = (
                    Membership.objects.select_related('workspace').get(pk=membership.pk)
                )

        request.workspace = membership.workspace
        request.membership = membership

        from .permissions import is_payment_required
        if is_payment_required(request.workspace):
            if request.resolver_match and request.resolver_match.app_name == 'billing':
                return
            raise PermissionDenied(
                'Your workspace requires a Pro subscription. Please complete your payment.'
            )
