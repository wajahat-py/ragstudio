import logging
import uuid
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.contrib.auth.hashers import make_password
from django.core.cache import cache
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView

from .email import (
    send_contact_sales_email,
    send_password_reset_email,
    send_verification_email,
)
from .models import DemoUserSession, PasswordResetToken, PendingRegistration
from .serializers import (
    ForgotPasswordSerializer,
    ProfileUpdateSerializer,
    RegisterSerializer,
    ResetPasswordSerializer,
    UserSerializer,
)

logger = logging.getLogger(__name__)
User = get_user_model()

_REFRESH_COOKIE = 'refresh_token'
_COOKIE_MAX_AGE = 30 * 24 * 60 * 60  # 30 days
_RESEND_COOLDOWN = timedelta(seconds=60)
_TOKEN_EXPIRY = timedelta(hours=24)


def _set_refresh_cookie(response, refresh_token: str) -> None:
    from django.conf import settings
    response.set_cookie(
        key=_REFRESH_COOKIE,
        value=refresh_token,
        httponly=True,
        secure=not settings.DEBUG,
        samesite='Lax',
        max_age=_COOKIE_MAX_AGE,
        path='/api/auth/',
    )


def get_tokens_for_user(user):
    refresh = RefreshToken.for_user(user)
    return {'refresh': str(refresh), 'access': str(refresh.access_token)}


def _bootstrap_personal_workspace(user, intended_plan='free') -> None:
    """Create a personal workspace + owner membership for a brand-new user."""
    from workspaces.models import Membership, Workspace, _unique_slug
    if Membership.objects.filter(user=user).exists():
        return
    name = f"{user.first_name or user.email.split('@')[0]}'s Workspace"
    ws = Workspace.objects.create(
        name=name,
        slug=_unique_slug(name),
        intended_plan=intended_plan,
    )
    Membership.objects.create(workspace=ws, user=user, role=Membership.Role.OWNER)
    logger.info("Created personal workspace '%s' for %s", name, user.email)


class GoogleAuthView(APIView):
    """POST /api/auth/google/  — verify Google ID token, return JWT."""

    permission_classes = [permissions.AllowAny]

    def post(self, request):
        from django.conf import settings as django_settings
        from google.oauth2 import id_token as google_id_token
        from google.auth.transport import requests as google_requests

        id_token_str = request.data.get('id_token', '').strip()
        plan = request.data.get('plan') or request.COOKIES.get('intended_plan', 'free')

        if not id_token_str:
            return Response({'detail': 'id_token is required.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            idinfo = google_id_token.verify_oauth2_token(
                id_token_str,
                google_requests.Request(),
                django_settings.GOOGLE_CLIENT_ID_AUTH,
            )
        except ValueError as exc:
            logger.warning('Google token verification failed: %s', exc)
            return Response({'detail': 'Invalid or expired Google token.'}, status=status.HTTP_400_BAD_REQUEST)

        email = idinfo['email'].lower().strip()
        google_id = idinfo['sub']
        name = idinfo.get('name', '')

        try:
            user = User.objects.get(email=email)
        except User.DoesNotExist:
            parts = name.strip().split(' ', 1)
            first_name = parts[0] or email.split('@')[0]
            last_name = parts[1] if len(parts) > 1 else ''
            user = User(
                username=email,
                email=email,
                first_name=first_name,
                last_name=last_name,
                auth_provider=User.AuthProvider.GOOGLE,
                google_id=google_id,
            )
            user.set_unusable_password()
            user.save()
            _bootstrap_personal_workspace(user, intended_plan=plan)
        else:
            if user.google_id is None:
                user.google_id = google_id
                user.save(update_fields=['google_id'])
            elif user.google_id != google_id:
                return Response(
                    {'detail': 'This email is already linked to a different Google account.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        tokens = get_tokens_for_user(user)
        response = Response({
            'access': tokens['access'],
            'refresh': tokens['refresh'],
            'user': UserSerializer(user).data,
        })
        _set_refresh_cookie(response, tokens['refresh'])
        response.delete_cookie('intended_plan')
        return response


class LoginView(TokenObtainPairView):
    """POST /api/auth/login/"""

    def post(self, request, *args, **kwargs):
        email = request.data.get('email', '').lower().strip()

        try:
            user = User.objects.get(email=email)
            if not user.has_usable_password() and user.google_id:
                return Response(
                    {
                        'detail': 'This account uses Google sign-in. Please continue with Google.',
                        'code': 'google_only',
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )
        except User.DoesNotExist:
            pass

        response = super().post(request, *args, **kwargs)
        if response.status_code == 200 and response.data.get('refresh'):
            _set_refresh_cookie(response, response.data['refresh'])
        return response


class TokenRefreshView(APIView):
    """POST /api/auth/token/refresh/"""

    permission_classes = [permissions.AllowAny]

    def post(self, request):
        refresh_token = (
            request.COOKIES.get(_REFRESH_COOKIE) or request.data.get('refresh')
        )
        if not refresh_token:
            return Response({'detail': 'Refresh token not provided.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            token = RefreshToken(refresh_token)
            access = str(token.access_token)
            response = Response({'access': access, 'refresh': refresh_token})
            _set_refresh_cookie(response, refresh_token)
            return response
        except TokenError:
            return Response({'detail': 'Invalid or expired refresh token.'}, status=status.HTTP_401_UNAUTHORIZED)


class RegisterView(APIView):
    """POST /api/auth/register/"""

    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        email = data['email']

        _SUCCESS = Response(
            {'detail': 'Check your inbox to verify your email address.', 'requires_verification': True},
            status=status.HTTP_201_CREATED,
        )

        if User.objects.filter(email=email).exists():
            existing = User.objects.get(email=email)
            if not existing.has_usable_password() and existing.google_id:
                return Response(
                    {'detail': 'This email is registered via Google. Please sign in with Google.', 'code': 'google_account'},
                    status=status.HTTP_200_OK,
                )
            return Response(
                {'detail': 'An account with this email already exists. Please sign in.', 'code': 'email_exists'},
                status=status.HTTP_200_OK,
            )

        parts = data['full_name'].strip().split(' ', 1)
        first_name = parts[0]
        last_name = parts[1] if len(parts) > 1 else ''

        try:
            pending = PendingRegistration.objects.get(email=email)
            if timezone.now() - pending.last_sent_at >= _RESEND_COOLDOWN:
                pending.token = uuid.uuid4()
                pending.last_sent_at = timezone.now()
                pending.plan = data.get('plan', 'free')
                pending.save(update_fields=['token', 'last_sent_at', 'plan'])
                try:
                    send_verification_email(pending)
                except Exception as exc:
                    logger.error('Failed to resend verification email to %s: %s', email, exc)
                    return Response(
                        {'detail': "We couldn't send the verification email. Please try again."},
                        status=status.HTTP_502_BAD_GATEWAY,
                    )
        except PendingRegistration.DoesNotExist:
            pending = PendingRegistration.objects.create(
                email=email,
                first_name=first_name,
                last_name=last_name,
                company_name=data.get('company_name', ''),
                password=make_password(data['password']),
                plan=data.get('plan', 'free'),
            )
            try:
                send_verification_email(pending)
            except Exception as exc:
                logger.error('Failed to send verification email to %s: %s', email, exc)
                pending.delete()
                return Response(
                    {'detail': "We couldn't send the verification email. Please try again."},
                    status=status.HTTP_502_BAD_GATEWAY,
                )

        return _SUCCESS


class VerifyEmailView(APIView):
    """GET /api/auth/verify-email/?token=<uuid>"""

    permission_classes = [permissions.AllowAny]

    def get(self, request):
        raw_token = request.query_params.get('token', '')
        try:
            token = uuid.UUID(raw_token)
        except ValueError:
            return Response({'detail': 'Invalid verification link.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            pending = PendingRegistration.objects.get(token=token)
        except PendingRegistration.DoesNotExist:
            return Response(
                {'detail': 'This verification link is invalid or has already been used.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if timezone.now() - pending.created_at > _TOKEN_EXPIRY:
            return Response(
                {'detail': 'This verification link has expired. Please sign up again.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if User.objects.filter(email=pending.email).exists():
            pending.delete()
            return Response(
                {'detail': 'An account with this email already exists. Please sign in.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = User.objects.create(
            username=pending.email,
            email=pending.email,
            password=pending.password,
            first_name=pending.first_name,
            last_name=pending.last_name,
            company_name=pending.company_name,
        )
        plan = pending.plan
        pending.delete()

        _bootstrap_personal_workspace(user, intended_plan=plan)

        return Response({'detail': 'Email verified. You can now sign in.', 'plan': plan})


class ResendVerificationView(APIView):
    """POST /api/auth/resend-verification/"""

    permission_classes = [permissions.AllowAny]

    def post(self, request):
        email = request.data.get('email', '').lower().strip()
        _GENERIC = Response({'detail': 'If this email is pending verification, a new link has been sent.'})

        try:
            pending = PendingRegistration.objects.get(email=email)
        except PendingRegistration.DoesNotExist:
            return _GENERIC

        if timezone.now() - pending.last_sent_at < _RESEND_COOLDOWN:
            return Response(
                {'detail': 'Please wait a moment before requesting another link.'},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        pending.token = uuid.uuid4()
        pending.last_sent_at = timezone.now()
        pending.save(update_fields=['token', 'last_sent_at'])
        try:
            send_verification_email(pending)
        except Exception as exc:
            logger.error('Failed to resend verification email to %s: %s', email, exc)
            return Response(
                {'detail': "We couldn't send the verification email. Please try again."},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        return Response({'detail': 'Verification email sent. Please check your inbox.'})


class ForgotPasswordView(APIView):
    """POST /api/auth/forgot-password/"""

    permission_classes = [permissions.AllowAny]
    _COOLDOWN = timedelta(seconds=60)
    _RESPONSE = {'detail': 'If an account with that email exists, a reset link has been sent.'}
    _IP_RATE_LIMIT = 5          # max requests per IP per window
    _IP_RATE_WINDOW = 3600      # 1 hour in seconds

    @staticmethod
    def _get_client_ip(request) -> str:
        forwarded = request.META.get('HTTP_X_FORWARDED_FOR', '')
        if forwarded:
            return forwarded.split(',')[0].strip()
        return request.META.get('REMOTE_ADDR', 'unknown')

    def post(self, request):
        ip = self._get_client_ip(request)
        cache_key = f'forgot_pw_ip:{ip}'
        attempts = cache.get(cache_key, 0)
        if attempts >= self._IP_RATE_LIMIT:
            return Response(self._RESPONSE)
        cache.set(cache_key, attempts + 1, timeout=self._IP_RATE_WINDOW)

        serializer = ForgotPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data['email']

        try:
            user = User.objects.get(email=email)
        except User.DoesNotExist:
            return Response(self._RESPONSE)

        latest = PasswordResetToken.objects.filter(user=user).order_by('-created_at').first()
        if latest and timezone.now() - latest.created_at < self._COOLDOWN:
            return Response(self._RESPONSE)

        PasswordResetToken.objects.filter(user=user).delete()
        reset_token = PasswordResetToken.objects.create(user=user)
        send_password_reset_email(user, reset_token.token)

        return Response(self._RESPONSE)


class ResetPasswordView(APIView):
    """POST /api/auth/reset-password/"""

    permission_classes = [permissions.AllowAny]
    _EXPIRY = timedelta(hours=1)

    def post(self, request):
        serializer = ResetPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        token_uuid = serializer.validated_data['token']
        new_password = serializer.validated_data['password']

        try:
            reset_token = PasswordResetToken.objects.select_related('user').get(token=token_uuid)
        except PasswordResetToken.DoesNotExist:
            return Response(
                {'detail': 'This reset link is invalid or has already been used.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if timezone.now() - reset_token.created_at > self._EXPIRY:
            reset_token.delete()
            return Response(
                {'detail': 'This reset link has expired. Please request a new one.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = reset_token.user
        user.set_password(new_password)
        user.save(update_fields=['password'])
        PasswordResetToken.objects.filter(user=user).delete()

        return Response({'detail': 'Password reset successfully. You can now sign in.'})


class DemoLoginView(APIView):
    """POST /api/auth/demo-login/ — create demo user with temporary session"""

    permission_classes = [permissions.AllowAny]

    def post(self, request):
        import random
        session_id = uuid.uuid4()

        # Create a demo user with a random email
        random_num = random.randint(10000, 99999)
        demo_email = f"demo_user_{random_num}@ragstudio.demo"
        demo_name = f"Demo User {random_num}"

        # Create or get demo user
        user, created = User.objects.get_or_create(
            email=demo_email,
            defaults={
                'username': demo_email,
                'first_name': 'Demo',
                'last_name': f'User {random_num}',
                'is_demo_user': True,
                'demo_session_id': session_id,
                'auth_provider': User.AuthProvider.EMAIL,
            }
        )

        # Update session if user existed
        if not created:
            user.demo_session_id = session_id
            user.save(update_fields=['demo_session_id'])

        # Create or update demo session tracking
        demo_session, _ = DemoUserSession.objects.get_or_create(
            session_id=session_id,
            defaults={
                'email': None,
                'name': 'Demo User',
                'company': '',
            }
        )
        demo_session.update_activity()

        # Create workspace for demo user if needed
        _bootstrap_personal_workspace(user, intended_plan='demo')

        # Generate tokens
        tokens = get_tokens_for_user(user)

        response = Response({
            'access': tokens['access'],
            'refresh': tokens['refresh'],
            'user': UserSerializer(user).data,
            'is_demo': True,
            'session_id': str(session_id),
        })
        _set_refresh_cookie(response, tokens['refresh'])

        logger.info('Demo login created: session=%s, user=%s', session_id, demo_email)
        return response


class ContactSalesView(APIView):
    """POST /api/auth/contact-sales/"""

    permission_classes = [permissions.AllowAny]

    def post(self, request):
        name = request.data.get('name', '').strip()
        email = request.data.get('email', '').strip()
        company = request.data.get('company', '').strip()
        message = request.data.get('message', '').strip()
        session_id = request.data.get('session_id', '').strip()

        if not name:
            return Response({'detail': 'Name is required.'}, status=status.HTTP_400_BAD_REQUEST)
        if not email or '@' not in email:
            return Response({'detail': 'A valid email is required.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            send_contact_sales_email(name, email, company, message)

            # Update demo session if provided
            if session_id:
                try:
                    demo_session = DemoUserSession.objects.get(session_id=uuid.UUID(session_id))
                    demo_session.email = email
                    demo_session.name = name
                    demo_session.company = company
                    demo_session.contact_requested = True
                    demo_session.save(update_fields=['email', 'name', 'company', 'contact_requested'])
                    logger.info('Demo session updated with contact info: %s', session_id)
                except (DemoUserSession.DoesNotExist, ValueError):
                    logger.warning('Invalid demo session ID on contact form: %s', session_id)

        except Exception:
            return Response(
                {'detail': 'Could not send your message. Please try again.'},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        return Response({'detail': "Message sent. We'll be in touch soon."})


def _me_response(user, workspace_id: int | None = None) -> dict:
    from workspaces.models import Membership
    from workspaces.serializers import WorkspaceSerializer

    data = UserSerializer(user).data

    memberships = (
        Membership.objects
        .select_related('workspace')
        .filter(user=user)
        .order_by('joined_at')
    )

    primary = None
    if workspace_id is not None:
        primary = memberships.filter(workspace_id=workspace_id).first()
    if primary is None:
        primary = memberships.first()

    if primary:
        ws_data = WorkspaceSerializer(primary.workspace).data
        ws_data['role'] = primary.role
        data['workspace'] = ws_data
        data['membership'] = {'id': primary.id, 'role': primary.role}
    else:
        data['workspace'] = None
        data['membership'] = None

    data['workspaces'] = [
        {
            'id': m.workspace.id,
            'name': m.workspace.name,
            'plan': m.workspace.plan,
            'intended_plan': m.workspace.intended_plan,
            'role': m.role,
        }
        for m in memberships
    ]
    return data


class MeView(APIView):
    """GET /api/auth/me/  — PATCH /api/auth/me/"""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        ws_id = request.META.get('HTTP_X_WORKSPACE_ID')
        try:
            workspace_id = int(ws_id) if ws_id is not None else None
        except (TypeError, ValueError):
            workspace_id = None
        return Response(_me_response(request.user, workspace_id=workspace_id))

    def patch(self, request):
        serializer = ProfileUpdateSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return Response(_me_response(user))
