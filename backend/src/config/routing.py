from django.urls import re_path
from projects.consumers import DocumentStatusConsumer

websocket_urlpatterns = [
    re_path(
        r'^ws/projects/(?P<project_id>\d+)/documents/$',
        DocumentStatusConsumer.as_asgi(),
    ),
]
