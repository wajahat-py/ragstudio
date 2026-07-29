from datetime import timedelta
from pathlib import Path

from decouple import config, Csv
from corsheaders.defaults import default_headers

BASE_DIR = Path(__file__).resolve().parent.parent

SECRET_KEY = config('SECRET_KEY')
DEBUG = config('DEBUG', cast=bool, default=True)
ALLOWED_HOSTS = config('ALLOWED_HOSTS', cast=Csv(), default='localhost,127.0.0.1')

INSTALLED_APPS = [
    'daphne',                          # must be first to override runserver
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    'rest_framework',
    'corsheaders',
    'channels',
    'django_celery_results',
    'users',
    'workspaces',
    'projects',
    'billing',
]

MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'whitenoise.middleware.WhiteNoiseMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'config.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'config.wsgi.application'
ASGI_APPLICATION = 'config.asgi.application'

DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.sqlite3',
        'NAME': config('SQLITE_PATH', default=str(BASE_DIR / 'db.sqlite3')),
    }
}

AUTH_PASSWORD_VALIDATORS = [
    {'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator'},
    {'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator'},
    {'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator'},
    {'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator'},
]

LANGUAGE_CODE = 'en-us'
TIME_ZONE = 'UTC'
USE_I18N = True
USE_TZ = True

STATIC_URL = 'static/'
STATIC_ROOT = config('STATIC_ROOT', default=str(BASE_DIR / 'staticfiles'))
STATICFILES_STORAGE = 'whitenoise.storage.CompressedManifestStaticFilesStorage'

if not DEBUG:
    SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_HSTS_SECONDS = 31536000
    SECURE_HSTS_INCLUDE_SUBDOMAINS = True
    SECURE_HSTS_PRELOAD = True

MEDIA_URL = '/media/'
MEDIA_ROOT = config('MEDIA_ROOT', default=str(BASE_DIR / 'media'))

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

AUTH_USER_MODEL = 'users.User'

CORS_ALLOWED_ORIGINS = config(
    'CORS_ALLOWED_ORIGINS',
    default='http://localhost:3000,http://127.0.0.1:3000',
    cast=Csv(),
)
CORS_ALLOW_CREDENTIALS = True
CORS_ALLOW_HEADERS = list(default_headers) + ['x-workspace-id']

# Disable CSRF for API requests (rely on JWT auth instead)
CSRF_TRUSTED_ORIGINS = config(
    'CSRF_TRUSTED_ORIGINS',
    default='http://localhost:3000,http://127.0.0.1:3000',
    cast=Csv(),
)

# Only apply corsheaders to the authenticated API — widget endpoints manage
# their own permissive CORS headers so they can be embedded on any website.
# Updated regex to properly exclude widget and SSE endpoints
CORS_URLS_REGEX = r'^/api/(?!widget/|sse/).*$'

REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': (
        'rest_framework_simplejwt.authentication.JWTAuthentication',
    )
}

SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(days=1),
    'REFRESH_TOKEN_LIFETIME': timedelta(days=30),
}

# Google OAuth (Sign-In)
GOOGLE_CLIENT_ID_AUTH = config('GOOGLE_CLIENT_ID_AUTH', default='')
GOOGLE_CLIENT_SECRET_AUTH = config('GOOGLE_CLIENT_SECRET_AUTH', default='')

# OpenAI — RAG pipeline
OPENAI_API_KEY = config('OPENAI_API_KEY', default='')

# ── Group 1: RAG quality settings ────────────────────────────────────────────
# Cross-encoder model for re-ranking retrieved chunks.
# Uses sentence-transformers CrossEncoder; set to '' to disable globally.
RERANKER_MODEL = config('RERANKER_MODEL', default='BAAI/bge-reranker-base')

# k constant for Reciprocal Rank Fusion (BM25 + dense merge).  Higher = less
# steep ranking curve.  60 is the standard default.
RAG_BM25_K = config('RAG_BM25_K', cast=int, default=60)

# LlamaParse — cloud document processing platform
LLAMA_CLOUD_API_KEY = config('LLAMA_CLOUD_API_KEY', default='')

# ChromaDB — local persistent vector store
CHROMA_DB_PATH = config('CHROMA_DB_PATH', default=str(BASE_DIR / 'chroma_db'))

# Knowledge base upload limits
KNOWLEDGE_MAX_FILE_SIZE = 50 * 1024 * 1024  # 50 MB
KNOWLEDGE_ALLOWED_EXTENSIONS = {'pdf', 'docx', 'doc', 'txt', 'md', 'png', 'jpg', 'jpeg', 'gif', 'webp'}

# ── Django Channels ──────────────────────────────────────────────────────────
CHANNEL_LAYERS = {
    'default': {
        'BACKEND': 'channels_redis.core.RedisChannelLayer',
        'CONFIG': {
            'hosts': [config('REDIS_URL', default='redis://localhost:6379/1')],
        },
    },
}

# ── Celery ───────────────────────────────────────────────────────────────────
CELERY_BROKER_URL = config('CELERY_BROKER_URL', default='redis://localhost:6379/0')
CELERY_RESULT_BACKEND = 'django-db'          # uses django_celery_results
CELERY_CACHE_BACKEND = 'default'
CELERY_ACCEPT_CONTENT = ['json']
CELERY_TASK_SERIALIZER = 'json'
CELERY_RESULT_SERIALIZER = 'json'
CELERY_TIMEZONE = 'UTC'
# Keep results for 24 h then let django-celery-results clean them up
CELERY_RESULT_EXPIRES = 86400

# ── Resend — transactional email ──────────────────────────────────────────────
RESEND_API_KEY = config('RESEND_API_KEY', default='')
RESEND_FROM_EMAIL = config('RESEND_FROM_EMAIL', default='RAG <onboarding@resend.dev>')

# URLs
BACKEND_URL = config('BACKEND_URL', default='http://localhost:8000')
FRONTEND_URL = config('FRONTEND_URL', default='http://localhost:3000')

# Stripe
STRIPE_PUBLISHABLE_KEY = config('DEV_STRIPE_PUBLISHABLE_KEY', default='')
STRIPE_SECRET_KEY = config('DEV_STRIPE_SECRET_KEY', default='')
STRIPE_PRO_PRICE_ID = config('DEV_STRIPE_PRO_PRICE_ID', default='')
STRIPE_WEBHOOK_SECRET = config('STRIPE_WEBHOOK_SECRET', default='')

LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,
    'formatters': {
        'verbose': {'format': '[{levelname}] {name}: {message}', 'style': '{'},
    },
    'handlers': {
        'console': {'class': 'logging.StreamHandler', 'formatter': 'verbose'},
    },
    'root': {'handlers': ['console'], 'level': 'WARNING'},
    'loggers': {
        'django': {'handlers': ['console'], 'level': 'INFO', 'propagate': False},
    },
}
