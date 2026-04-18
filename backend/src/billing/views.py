import logging

import stripe
from django.conf import settings
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from workspaces.mixins import WorkspaceScopedMixin
from workspaces.models import Invitation, Workspace
from workspaces.permissions import can_manage_billing

logger = logging.getLogger(__name__)

stripe.api_key = settings.STRIPE_SECRET_KEY


def _metadata_value(metadata, key: str) -> str:
    if not metadata:
        return ''
    if isinstance(metadata, dict):
        return str(metadata.get(key, '') or '')
    return str(getattr(metadata, key, '') or '')


def _sub_status(sub) -> str:
    if not sub:
        return ''
    return str(getattr(sub, 'status', '') or '')


def _sub_cancel_at_period_end(sub) -> bool:
    if not sub:
        return False
    return bool(getattr(sub, 'cancel_at_period_end', False))


def _sub_period_end(sub):
    if not sub:
        return None
    return getattr(sub, 'current_period_end', None)


def _enforce_seat_limit_on_downgrade(ws: Workspace) -> None:
    """
    After a downgrade to a more restrictive plan, cancel any pending invitations
    that would put the workspace over the new seat limit.  Existing members are
    NOT removed — the owner must manage their team manually.
    """
    limit = Workspace.SEAT_LIMITS.get(ws.plan)
    if limit is None:
        return  # unlimited plan — nothing to enforce

    current_member_count = ws.memberships.count()
    if current_member_count >= limit:
        # Cancel all pending (unaccepted) invitations since there's no room.
        cancelled = Invitation.objects.filter(
            workspace=ws,
            accepted_at__isnull=True,
            expires_at__gt=timezone.now(),
        ).delete()
        if cancelled[0]:
            logger.info(
                '_enforce_seat_limit_on_downgrade: cancelled %d pending invitation(s) '
                'for workspace %s (plan=%s, seats=%d/%d)',
                cancelled[0], ws.id, ws.plan, current_member_count, limit,
            )
        if current_member_count > limit:
            logger.warning(
                '_enforce_seat_limit_on_downgrade: workspace %s has %d members '
                'but plan %s allows only %d — owner must remove excess members manually.',
                ws.id, current_member_count, ws.plan, limit,
            )


def _set_workspace_plan(ws: Workspace, *, plan: str, intended_plan: str | None = None, subscription_id: str | None = None) -> None:
    ws.plan = plan
    if intended_plan is not None:
        ws.intended_plan = intended_plan
    if subscription_id is not None:
        ws.stripe_subscription_id = subscription_id
    ws.save(update_fields=['plan', 'intended_plan', 'stripe_subscription_id'])


def _sync_workspace_from_stripe(ws: Workspace):
    if not settings.STRIPE_SECRET_KEY or not ws.stripe_customer_id:
        return ws, None

    subscription = None
    if ws.stripe_subscription_id:
        try:
            subscription = stripe.Subscription.retrieve(ws.stripe_subscription_id)
        except stripe.error.InvalidRequestError:
            subscription = None

    if subscription is None:
        subs = stripe.Subscription.list(customer=ws.stripe_customer_id, status='all', limit=10)
        data = getattr(subs, 'data', []) or []
        active_like = {'active', 'trialing', 'past_due', 'unpaid', 'incomplete'}
        subscription = next((s for s in data if _sub_status(s) in active_like), data[0] if data else None)

    sub_status = _sub_status(subscription)
    sub_id = getattr(subscription, 'id', '') if subscription else ''
    cancel_at = _sub_cancel_at_period_end(subscription)

    if sub_status in {'active', 'trialing'}:
        _set_workspace_plan(
            ws,
            plan=Workspace.Plan.PRO,
            intended_plan=Workspace.Plan.FREE if cancel_at else Workspace.Plan.PRO,
            subscription_id=sub_id,
        )
    elif sub_status in {'past_due', 'unpaid', 'incomplete'}:
        _set_workspace_plan(ws, plan=Workspace.Plan.FREE, intended_plan=Workspace.Plan.PRO, subscription_id=sub_id)
    else:
        _set_workspace_plan(ws, plan=Workspace.Plan.FREE, intended_plan=Workspace.Plan.FREE, subscription_id='')

    ws.refresh_from_db()
    return ws, subscription


class CreateCheckoutSessionView(WorkspaceScopedMixin, APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        ws = request.workspace
        if not can_manage_billing(request.membership):
            return Response({'detail': 'Only the workspace owner can manage billing.'}, status=403)
        if ws.plan == Workspace.Plan.PRO:
            return Response({'detail': 'Already on the Pro plan.'}, status=400)
        if not settings.STRIPE_SECRET_KEY:
            return Response({'detail': 'Stripe is not configured on the server.'}, status=503)

        try:
            if not ws.stripe_customer_id:
                customer = stripe.Customer.create(
                    email=request.user.email,
                    name=ws.name,
                    metadata={'workspace_id': str(ws.id)},
                )
                ws.stripe_customer_id = customer.id
                ws.save(update_fields=['stripe_customer_id'])

            price_id = self._resolve_price_id(settings.STRIPE_PRO_PRICE_ID)
            session = stripe.checkout.Session.create(
                customer=ws.stripe_customer_id,
                mode='subscription',
                line_items=[{'price': price_id, 'quantity': 1}],
                payment_method_collection='always',
                success_url=f"{settings.FRONTEND_URL}/billing/success?session_id={{CHECKOUT_SESSION_ID}}",
                cancel_url=f'{settings.FRONTEND_URL}/pricing',
                metadata={'workspace_id': str(ws.id)},
            )
        except stripe.error.StripeError as exc:
            return Response({'detail': str(exc.user_message or exc)}, status=502)
        except ValueError as exc:
            return Response({'detail': str(exc)}, status=503)

        return Response({'url': session.url})

    @staticmethod
    def _resolve_price_id(price_id: str) -> str:
        if not price_id:
            raise ValueError('Stripe price is not configured. Set DEV_STRIPE_PRO_PRICE_ID.')
        if not price_id.startswith('prod_'):
            return price_id
        product = stripe.Product.retrieve(price_id)
        default_price = getattr(product, 'default_price', None)
        if not default_price:
            raise ValueError(f'Stripe product {price_id} has no default_price set.')
        return default_price if isinstance(default_price, str) else default_price['id']


class BillingPortalView(WorkspaceScopedMixin, APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        ws = request.workspace
        if not can_manage_billing(request.membership):
            return Response({'detail': 'Only the workspace owner can manage billing.'}, status=403)
        if not ws.stripe_customer_id:
            return Response({'detail': 'No active subscription found.'}, status=400)

        try:
            session = stripe.billing_portal.Session.create(
                customer=ws.stripe_customer_id,
                return_url=f'{settings.FRONTEND_URL}/dashboard',
            )
        except stripe.error.StripeError as exc:
            return Response({'detail': str(exc.user_message or exc)}, status=502)

        return Response({'url': session.url})


class BillingStatusView(WorkspaceScopedMixin, APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        ws = request.workspace
        subscription = None
        try:
            if ws.stripe_customer_id:
                ws, subscription = _sync_workspace_from_stripe(ws)
        except stripe.error.StripeError as exc:
            return Response({'detail': str(exc.user_message or exc)}, status=502)

        return Response({
            'plan': ws.plan,
            'intended_plan': ws.intended_plan,
            'has_customer': bool(ws.stripe_customer_id),
            'has_subscription': bool(ws.stripe_subscription_id),
            'cancel_at_period_end': _sub_cancel_at_period_end(subscription),
            'current_period_end': _sub_period_end(subscription),
        })


class VerifyCheckoutSessionView(WorkspaceScopedMixin, APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        session_id = request.data.get('session_id', '')
        if not session_id:
            return Response({'detail': 'session_id is required.'}, status=400)

        try:
            session = stripe.checkout.Session.retrieve(session_id)
        except stripe.error.StripeError as exc:
            return Response({'detail': str(exc.user_message or exc)}, status=502)

        payment_status = getattr(session, 'payment_status', None)
        if getattr(session, 'status', None) != 'complete' or payment_status not in {'paid', 'no_payment_required'}:
            return Response({'detail': 'Payment not yet confirmed.', 'plan': 'free'})

        ws = request.workspace
        meta_ws_id = _metadata_value(getattr(session, 'metadata', None), 'workspace_id')
        if str(ws.id) != meta_ws_id:
            return Response({'detail': 'Session does not belong to this workspace.'}, status=403)

        ws.plan = Workspace.Plan.PRO
        ws.intended_plan = Workspace.Plan.PRO
        ws.stripe_customer_id = getattr(session, 'customer', None) or ws.stripe_customer_id
        ws.stripe_subscription_id = getattr(session, 'subscription', None) or ws.stripe_subscription_id
        ws.save(update_fields=['plan', 'intended_plan', 'stripe_customer_id', 'stripe_subscription_id'])

        return Response({'plan': 'pro'})


class StripeWebhookView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        import json

        webhook_secret = settings.STRIPE_WEBHOOK_SECRET
        if not webhook_secret:
            logger.error('STRIPE_WEBHOOK_SECRET is not configured — rejecting webhook')
            return Response({'detail': 'Webhook secret not configured.'}, status=503)

        payload = request.body
        sig_header = request.META.get('HTTP_STRIPE_SIGNATURE', '')

        try:
            event = stripe.Webhook.construct_event(payload, sig_header, webhook_secret)
        except ValueError:
            return Response({'detail': 'Invalid payload.'}, status=400)
        except stripe.error.SignatureVerificationError:
            return Response({'detail': 'Invalid signature.'}, status=400)

        event_type = getattr(event, 'type', None) or (event.get('type') if isinstance(event, dict) else None)
        data = getattr(event, 'data', None) or (event.get('data') if isinstance(event, dict) else None)
        data_obj = getattr(data, 'object', None) or (data.get('object') if isinstance(data, dict) else {})

        if event_type == 'checkout.session.completed':
            self._handle_checkout_completed(data_obj)
        elif event_type == 'customer.subscription.updated':
            self._handle_subscription_updated(data_obj)
        elif event_type == 'customer.subscription.deleted':
            self._handle_subscription_deleted(data_obj)

        return Response({'received': True})

    def _handle_checkout_completed(self, session) -> None:
        metadata = getattr(session, 'metadata', None)
        ws_id_str = _metadata_value(metadata, 'workspace_id')
        if not ws_id_str:
            return
        try:
            ws_id = int(ws_id_str)
        except (ValueError, TypeError):
            logger.warning('_handle_checkout_completed: invalid workspace_id %r', ws_id_str)
            return
        try:
            ws = Workspace.objects.get(id=ws_id)
        except Workspace.DoesNotExist:
            return
        ws.plan = Workspace.Plan.PRO
        ws.intended_plan = Workspace.Plan.PRO
        ws.stripe_customer_id = getattr(session, 'customer', None) or ws.stripe_customer_id
        ws.stripe_subscription_id = getattr(session, 'subscription', None) or ws.stripe_subscription_id
        ws.save(update_fields=['plan', 'intended_plan', 'stripe_customer_id', 'stripe_subscription_id'])

    def _handle_subscription_updated(self, subscription) -> None:
        customer_id = getattr(subscription, 'customer', None)
        if not customer_id:
            return
        try:
            ws = Workspace.objects.get(stripe_customer_id=customer_id)
        except Workspace.DoesNotExist:
            return
        sub_status = _sub_status(subscription)
        cancel_at = _sub_cancel_at_period_end(subscription)
        if sub_status in {'active', 'trialing'}:
            ws.plan = Workspace.Plan.PRO
            ws.intended_plan = Workspace.Plan.FREE if cancel_at else Workspace.Plan.PRO
            ws.stripe_subscription_id = getattr(subscription, 'id', None)
            ws.save(update_fields=['plan', 'intended_plan', 'stripe_subscription_id'])
        elif sub_status in {'past_due', 'unpaid', 'incomplete', 'incomplete_expired'}:
            ws.plan = Workspace.Plan.FREE
            ws.intended_plan = Workspace.Plan.PRO
            ws.stripe_subscription_id = getattr(subscription, 'id', None) or ws.stripe_subscription_id
            ws.save(update_fields=['plan', 'intended_plan', 'stripe_subscription_id'])
            _enforce_seat_limit_on_downgrade(ws)
        elif sub_status == 'canceled':
            ws.plan = Workspace.Plan.FREE
            ws.intended_plan = Workspace.Plan.FREE
            ws.stripe_subscription_id = ''
            ws.save(update_fields=['plan', 'intended_plan', 'stripe_subscription_id'])
            _enforce_seat_limit_on_downgrade(ws)

    def _handle_subscription_deleted(self, subscription) -> None:
        customer_id = getattr(subscription, 'customer', None)
        if not customer_id:
            return
        try:
            ws = Workspace.objects.get(stripe_customer_id=customer_id)
        except Workspace.DoesNotExist:
            return
        ws.plan = Workspace.Plan.FREE
        ws.intended_plan = Workspace.Plan.FREE
        ws.stripe_subscription_id = ''
        ws.save(update_fields=['plan', 'intended_plan', 'stripe_subscription_id'])
        _enforce_seat_limit_on_downgrade(ws)
