"""
Celery application for the RAG backend.

Broker:  Redis  (redis://localhost:6379/0)
Backend: django-celery-results (stores results in the Django DB)

Start the worker (from backend/src/):
  celery -A config worker -l INFO -P threads

On Windows, the default "prefork" pool is not supported — use -P threads or -P solo.
"""
import os

from celery import Celery

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')

app = Celery('rag')

# Read config from Django settings, all keys prefixed with CELERY_
app.config_from_object('django.conf:settings', namespace='CELERY')

# Auto-discover tasks.py in every INSTALLED_APP
app.autodiscover_tasks()
