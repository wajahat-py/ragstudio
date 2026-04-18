import logging

import resend
from django.conf import settings

logger = logging.getLogger(__name__)


def _resend_configured() -> bool:
    return bool((settings.RESEND_API_KEY or '').strip())


def _log_dev_email(action: str, recipient: str, url: str) -> None:
    logger.warning('RESEND_API_KEY is not configured. %s email to %s was not sent.', action, recipient)
    logger.info('%s URL for %s: %s', action, recipient, url)


def send_verification_email(pending) -> None:
    verify_url = f'{settings.FRONTEND_URL}/verify-email?token={pending.token}'

    if not _resend_configured():
        _log_dev_email('Verification', pending.email, verify_url)
        return

    resend.api_key = settings.RESEND_API_KEY

    html = f"""
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;
                max-width:480px;margin:0 auto;padding:32px 24px;
                background:#0f172a;color:#e2e8f0;border-radius:12px;">
      <h2 style="font-size:22px;font-weight:700;margin:0 0 8px;color:#ffffff;">
        Verify your email
      </h2>
      <p style="margin:0 0 24px;color:#94a3b8;line-height:1.6;">
        Hi {pending.first_name},<br/>
        Click the button below to verify your email and activate your account.
      </p>
      <a href="{verify_url}"
         style="display:inline-block;padding:14px 28px;background:#6366f1;
                color:#ffffff;text-decoration:none;border-radius:8px;
                font-weight:600;font-size:15px;">
        Verify my email
      </a>
      <p style="margin:24px 0 0;font-size:13px;color:#64748b;line-height:1.5;">
        This link expires in 24 hours.
      </p>
      <p style="margin:12px 0 0;font-size:12px;color:#475569;">
        Or copy this URL:<br/>
        <a href="{verify_url}" style="color:#818cf8;word-break:break-all;">{verify_url}</a>
      </p>
    </div>
    """

    params: resend.Emails.SendParams = {
        'from': settings.RESEND_FROM_EMAIL,
        'to': [pending.email],
        'subject': 'Verify your email',
        'html': html,
    }

    resend.Emails.send(params)
    logger.info('Verification email sent to %s', pending.email)


def send_password_reset_email(user, token) -> None:
    reset_url = f'{settings.FRONTEND_URL}/reset-password?token={token}'

    if not _resend_configured():
        _log_dev_email('Password reset', user.email, reset_url)
        return

    resend.api_key = settings.RESEND_API_KEY

    html = f"""
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;
                max-width:480px;margin:0 auto;padding:32px 24px;
                background:#0f172a;color:#e2e8f0;border-radius:12px;">
      <h2 style="font-size:22px;font-weight:700;margin:0 0 8px;color:#ffffff;">
        Reset your password
      </h2>
      <p style="margin:0 0 24px;color:#94a3b8;line-height:1.6;">
        Hi {user.first_name},<br/>
        Click the button below to choose a new password.
      </p>
      <a href="{reset_url}"
         style="display:inline-block;padding:14px 28px;background:#6366f1;
                color:#ffffff;text-decoration:none;border-radius:8px;
                font-weight:600;font-size:15px;">
        Reset my password
      </a>
      <p style="margin:24px 0 0;font-size:13px;color:#64748b;line-height:1.5;">
        This link expires in <strong style="color:#94a3b8;">1 hour</strong>.
      </p>
      <p style="margin:12px 0 0;font-size:12px;color:#475569;">
        Or copy this URL:<br/>
        <a href="{reset_url}" style="color:#818cf8;word-break:break-all;">{reset_url}</a>
      </p>
    </div>
    """

    params: resend.Emails.SendParams = {
        'from': settings.RESEND_FROM_EMAIL,
        'to': [user.email],
        'subject': 'Reset your password',
        'html': html,
    }

    try:
        resend.Emails.send(params)
        logger.info('Password reset email sent to %s', user.email)
    except Exception as exc:
        logger.error('Failed to send password reset email to %s: %s', user.email, exc)


def send_contact_sales_email(name: str, email: str, company: str, message: str) -> None:
    if not _resend_configured():
        logger.warning('Contact sales email not sent — RESEND_API_KEY not configured.')
        return

    resend.api_key = settings.RESEND_API_KEY

    html = f"""
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;
                max-width:560px;margin:0 auto;padding:32px 24px;
                background:#0f172a;color:#e2e8f0;border-radius:12px;">
      <h2 style="font-size:20px;font-weight:700;margin:0 0 20px;color:#ffffff;">
        New Sales Enquiry
      </h2>
      <table style="width:100%;border-collapse:collapse;">
        <tr><td style="padding:10px 0;border-bottom:1px solid #1e293b;width:110px;font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:#64748b;">Name</td>
            <td style="padding:10px 0;border-bottom:1px solid #1e293b;font-size:14px;color:#e2e8f0;">{name}</td></tr>
        <tr><td style="padding:10px 0;border-bottom:1px solid #1e293b;font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:#64748b;">Email</td>
            <td style="padding:10px 0;border-bottom:1px solid #1e293b;font-size:14px;color:#e2e8f0;"><a href="mailto:{email}" style="color:#818cf8;text-decoration:none;">{email}</a></td></tr>
        <tr><td style="padding:10px 0;border-bottom:1px solid #1e293b;font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:#64748b;">Company</td>
            <td style="padding:10px 0;border-bottom:1px solid #1e293b;font-size:14px;color:#e2e8f0;">{company or '—'}</td></tr>
      </table>
      <div style="margin-top:20px;">
        <p style="font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:#64748b;margin:0 0 8px;">Message</p>
        <p style="font-size:14px;color:#e2e8f0;line-height:1.6;margin:0;white-space:pre-wrap;">{message or '—'}</p>
      </div>
    </div>
    """

    params: resend.Emails.SendParams = {
        'from': settings.RESEND_FROM_EMAIL,
        'to': [settings.RESEND_FROM_EMAIL],
        'reply_to': email,
        'subject': f'Sales enquiry from {name}',
        'html': html,
    }

    try:
        resend.Emails.send(params)
    except Exception as exc:
        logger.error('Failed to send contact sales email: %s', exc)
        raise
