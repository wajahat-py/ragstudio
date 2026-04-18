from django.apps import AppConfig


class ProjectsConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'projects'

    def ready(self):
        """
        Called once when Django has finished loading all apps.
        Start the re-ranker model download in a background thread so it is
        warm by the time the first request arrives.  This is a no-op if the
        model is already cached locally.
        """
        # Guard against running during management commands like migrate/shell
        # where we don't want to trigger model downloads.
        import sys
        if any(cmd in sys.argv for cmd in ('migrate', 'makemigrations', 'shell', 'collectstatic', 'test')):
            return

        try:
            from projects.services.rag_service import warmup_reranker
            warmup_reranker()
        except Exception:
            pass  # Never crash startup due to optional warmup
