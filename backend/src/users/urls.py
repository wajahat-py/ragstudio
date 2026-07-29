from django.urls import path

from .views import (
    ContactSalesView,
    DemoLoginView,
    ForgotPasswordView,
    GoogleAuthView,
    LoginView,
    MeView,
    RegisterView,
    ResendVerificationView,
    ResetPasswordView,
    TokenRefreshView,
    VerifyEmailView,
)

urlpatterns = [
    path('demo-login/', DemoLoginView.as_view(), name='auth-demo-login'),
    # Disabled - account creation removed for demo-only access
    # path('register/', RegisterView.as_view(), name='auth-register'),
    # path('login/', LoginView.as_view(), name='auth-login'),
    path('token/refresh/', TokenRefreshView.as_view(), name='auth-token-refresh'),
    path('me/', MeView.as_view(), name='auth-me'),
    # Disabled - email verification removed for demo-only access
    # path('verify-email/', VerifyEmailView.as_view(), name='auth-verify-email'),
    # path('resend-verification/', ResendVerificationView.as_view(), name='auth-resend-verification'),
    # path('forgot-password/', ForgotPasswordView.as_view(), name='auth-forgot-password'),
    # path('reset-password/', ResetPasswordView.as_view(), name='auth-reset-password'),
    # Disabled - OAuth removed for demo-only access
    # path('google/', GoogleAuthView.as_view(), name='auth-google'),
    path('contact-sales/', ContactSalesView.as_view(), name='auth-contact-sales'),
]
