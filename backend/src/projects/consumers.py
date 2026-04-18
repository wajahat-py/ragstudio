"""
WebSocket consumer for real-time document processing status updates.

URL: ws://<host>/ws/projects/<project_id>/documents/?token=<jwt>

Each client joins the group ``project_<project_id>_docs`` and receives
``document_status`` messages whenever the Celery task changes a document's
status (pending → processing → ready / failed / cancelled).
"""

import json
import logging
from urllib.parse import parse_qs

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncWebsocketConsumer

logger = logging.getLogger(__name__)


class DocumentStatusConsumer(AsyncWebsocketConsumer):

    # ── Connection lifecycle ──────────────────────────────────────────────────

    async def connect(self):
        self.project_id = self.scope['url_route']['kwargs']['project_id']
        self.group_name = f'project_{self.project_id}_docs'

        # Authenticate via JWT token in query string
        token = self._extract_token()
        user = await self._authenticate(token)
        if user is None:
            await self.close(code=4001)
            return

        # Verify the user has access to this project
        if not await self._has_project_access(user, int(self.project_id)):
            await self.close(code=4003)
            return

        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()
        logger.debug('WS connected: user=%s project=%s', user.pk, self.project_id)

    async def disconnect(self, close_code):
        if hasattr(self, 'group_name'):
            await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def receive(self, text_data=None, bytes_data=None):
        # Clients are read-only — we don't process incoming messages
        pass

    # ── Group message handlers ────────────────────────────────────────────────

    async def document_status_update(self, event):
        """Forward a status-update event to the connected browser."""
        await self.send(text_data=json.dumps(event['data']))

    # ── Helpers ───────────────────────────────────────────────────────────────

    def _extract_token(self) -> str | None:
        qs = self.scope.get('query_string', b'').decode('utf-8')
        params = parse_qs(qs)
        tokens = params.get('token', [])
        return tokens[0] if tokens else None

    @database_sync_to_async
    def _authenticate(self, token: str | None):
        if not token:
            return None
        try:
            from rest_framework_simplejwt.tokens import AccessToken
            from django.contrib.auth import get_user_model
            User = get_user_model()
            payload = AccessToken(token)
            return User.objects.get(pk=payload['user_id'])
        except Exception as exc:
            logger.debug('WS auth failed: %s', exc)
            return None

    @database_sync_to_async
    def _has_project_access(self, user, project_id: int) -> bool:
        from projects.models import Project
        return Project.objects.filter(
            pk=project_id,
            workspace__memberships__user=user,
        ).exists()
