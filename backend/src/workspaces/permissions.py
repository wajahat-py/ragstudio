from __future__ import annotations
from .models import Membership

_RANK = Membership.ROLE_RANK


def can_invite(m: Membership) -> bool:
    return m.role in ('owner', 'admin')


def can_manage_members(m: Membership) -> bool:
    return m.role in ('owner', 'admin')


def can_change_role_to(m: Membership, target_role: str) -> bool:
    if m.role == 'owner':
        return target_role in ('admin', 'member', 'viewer')
    if m.role == 'admin':
        return _RANK.get(target_role, 0) < _RANK['admin']
    return False


def can_manage_billing(m: Membership) -> bool:
    return m.role == 'owner'


def can_delete_workspace(m: Membership) -> bool:
    return m.role == 'owner'


def can_transfer_ownership(m: Membership) -> bool:
    return m.role == 'owner'


def is_payment_required(workspace) -> bool:
    from .models import Workspace
    return workspace.intended_plan == Workspace.Plan.PRO and workspace.plan == Workspace.Plan.FREE
