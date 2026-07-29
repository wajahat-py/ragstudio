import uuid

from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    """
    Custom user model where email is the unique identifier for authentication
    instead of username. Only exists after email has been verified.
    """

    class AuthProvider(models.TextChoices):
        EMAIL = 'email', 'Email'
        GOOGLE = 'google', 'Google'

    email = models.EmailField(unique=True)
    first_name = models.CharField(max_length=150, blank=False)
    last_name = models.CharField(max_length=150, blank=True)
    company_name = models.CharField(max_length=255, blank=True)

    auth_provider = models.CharField(
        max_length=20,
        choices=AuthProvider.choices,
        default=AuthProvider.EMAIL,
    )
    google_id = models.CharField(max_length=255, null=True, blank=True, unique=True)

    # Demo user tracking
    is_demo_user = models.BooleanField(default=False)
    demo_session_id = models.UUIDField(null=True, blank=True, unique=True)

    USERNAME_FIELD = 'email'
    REQUIRED_FIELDS = ['username', 'first_name']

    def __str__(self):
        return self.email

    @property
    def full_name(self):
        return f'{self.first_name} {self.last_name}'.strip()

    @property
    def has_google(self) -> bool:
        return self.google_id is not None

    @property
    def has_password(self) -> bool:
        return self.has_usable_password()


class PasswordResetToken(models.Model):
    """Single-use token for password reset. Expires after 1 hour."""
    user = models.ForeignKey('User', on_delete=models.CASCADE, related_name='password_reset_tokens')
    token = models.UUIDField(default=uuid.uuid4, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f'PasswordResetToken({self.user.email})'


class PendingRegistration(models.Model):
    """
    Holds signup data until the user verifies their email.
    Promoted to a real User on verification, then deleted.
    """
    email = models.EmailField(unique=True)
    first_name = models.CharField(max_length=150)
    last_name = models.CharField(max_length=150, blank=True)
    company_name = models.CharField(max_length=255, blank=True)
    password = models.CharField(max_length=128)  # already hashed
    plan = models.CharField(max_length=20, default='free')
    token = models.UUIDField(default=uuid.uuid4, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)
    last_sent_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f'PendingRegistration({self.email})'


class DemoUserSession(models.Model):
    """
    Tracks demo user sessions for lead capture and analytics.
    Links demo users to contact form submissions and activity data.
    """
    session_id = models.UUIDField(unique=True, default=uuid.uuid4)
    email = models.EmailField(blank=True, null=True)
    name = models.CharField(max_length=150, blank=True)
    company = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    last_activity = models.DateTimeField(auto_now_add=True)
    contact_requested = models.BooleanField(default=False)
    projects_created = models.IntegerField(default=0)
    documents_uploaded = models.IntegerField(default=0)
    queries_run = models.IntegerField(default=0)

    def __str__(self):
        return f'DemoUserSession({self.session_id})'

    def update_activity(self):
        """Update last activity timestamp."""
        from django.utils import timezone
        self.last_activity = timezone.now()
        self.save(update_fields=['last_activity'])
