import logging

import resend
from django.conf import settings

logger = logging.getLogger(__name__)


def send_invitation_email(invitation) -> None:
    accept_url = f'{settings.FRONTEND_URL}/invite/{invitation.token}'

    if not (settings.RESEND_API_KEY or '').strip():
        logger.warning('RESEND_API_KEY not configured. Invitation email not sent.')
        logger.info('Invitation URL for %s: %s', invitation.email, accept_url)
        return

    resend.api_key = settings.RESEND_API_KEY

    html = f"""
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;
                max-width:480px;margin:0 auto;padding:32px 24px;
                background:#0f172a;color:#e2e8f0;border-radius:12px;">
      <h2 style="font-size:22px;font-weight:700;margin:0 0 8px;color:#ffffff;">
        You've been invited
      </h2>
      <p style="margin:0 0 24px;color:#94a3b8;line-height:1.6;">
        {invitation.invited_by.full_name if invitation.invited_by else 'Someone'} has invited you to join
        <strong style="color:#ffffff;">{invitation.workspace.name}</strong> as a {invitation.role}.
      </p>
      <a href="{accept_url}"
         style="display:inline-block;padding:14px 28px;background:#6366f1;
                color:#ffffff;text-decoration:none;border-radius:8px;
                font-weight:600;font-size:15px;">
        Accept Invitation
      </a>
      <p style="margin:24px 0 0;font-size:13px;color:#64748b;">
        This invitation expires in {invitation._EXPIRY_DAYS} days.
      </p>
    </div>
    """

    params: resend.Emails.SendParams = {
        'from': settings.RESEND_FROM_EMAIL,
        'to': [invitation.email],
        'subject': f"You've been invited to {invitation.workspace.name}",
        'html': html,
    }

    try:
        resend.Emails.send(params)
    except Exception as exc:
        logger.error('Failed to send invitation email to %s: %s', invitation.email, exc)
        raise
