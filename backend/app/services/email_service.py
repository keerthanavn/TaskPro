"""Sends email (HTML design with a plain-text copy) through SMTP. Settings come from backend/.env."""

import os
import smtplib
from email.message import EmailMessage
from email.utils import formataddr
from pathlib import Path

import httpx

from app import config
from app.services import email_template

TIMEOUT_SECONDS = 20
BREVO_URL = "https://api.brevo.com/v3/smtp/email"
LOGO = Path(__file__).resolve().parents[1] / "assets" / "logo.png"


def is_configured():
    if os.getenv("BREVO_API_KEY"):
        return bool(os.getenv("SMTP_FROM"))

    return all(
        os.getenv(name) for name in ("SMTP_HOST", "SMTP_USER", "SMTP_PASSWORD")
    )


def one_line(text):
    """Names typed by users must not add lines to an email header."""
    return " ".join(str(text).split())


def app_url():
    return config.app_url()


def _password():
    password = os.getenv("SMTP_PASSWORD")

    # Google shows app passwords in groups of four with spaces
    if "gmail" in (os.getenv("SMTP_HOST") or ""):
        password = password.replace(" ", "")

    return password


def _send_with_brevo(to, subject, body, from_name, reply_to):
    """Over HTTPS, for hosts that block the normal email ports."""
    # The API cannot carry the logo inside the email, so it is loaded from the website
    html = email_template.render(subject, body).replace(
        "cid:taskpro-logo", f"{app_url()}/apple-touch-icon.png"
    )
    data = {
        "sender": {"name": from_name, "email": os.getenv("SMTP_FROM")},
        "to": [{"email": to}],
        "subject": subject,
        "textContent": body,
        "htmlContent": html,
    }

    if reply_to:
        data["replyTo"] = {"email": reply_to}

    httpx.post(
        BREVO_URL,
        json=data,
        headers={"api-key": os.getenv("BREVO_API_KEY")},
        timeout=TIMEOUT_SECONDS,
    ).raise_for_status()


def send_email(to, subject, body, from_name="TaskPro", reply_to=None):
    if os.getenv("BREVO_API_KEY"):
        _send_with_brevo(to, one_line(subject), body, one_line(from_name), reply_to)
        return

    message = EmailMessage()
    message["From"] = formataddr(
        (one_line(from_name), os.getenv("SMTP_FROM") or os.getenv("SMTP_USER"))
    )
    message["To"] = to
    message["Subject"] = one_line(subject)

    if reply_to:
        message["Reply-To"] = reply_to

    # Mail apps that cannot show the design show the plain text
    message.set_content(body)
    message.add_alternative(
        email_template.render(one_line(subject), body), subtype="html"
    )
    # The logo travels inside the email, so it shows without a public website
    message.get_payload()[1].add_related(
        LOGO.read_bytes(), "image", "png", cid="<taskpro-logo>", filename="logo.png"
    )

    port = int(os.getenv("SMTP_PORT") or 587)
    # Port 465 is encrypted from the start; 587 switches to encryption after
    connect = smtplib.SMTP_SSL if port == 465 else smtplib.SMTP

    with connect(os.getenv("SMTP_HOST"), port, timeout=TIMEOUT_SECONDS) as server:
        if port != 465:
            server.starttls()

        server.login(os.getenv("SMTP_USER"), _password())
        server.send_message(message)


def explain(error):
    """A short reason that is safe to show and contains no secrets."""
    if isinstance(error, smtplib.SMTPAuthenticationError):
        return (
            "The mail server refused the email or password. For Gmail, "
            "SMTP_PASSWORD must be an App password, not your normal password."
        )

    # smtplib's errors are also OSError, so the specific ones come first
    if isinstance(error, (smtplib.SMTPServerDisconnected, smtplib.SMTPConnectError)) or (
        isinstance(error, OSError) and not isinstance(error, smtplib.SMTPException)
    ):
        return (
            "The connection to the mail server was closed or blocked. Check "
            "SMTP_HOST and SMTP_PORT (587 or 465), then your antivirus or network."
        )

    return f"The mail server did not accept the message ({type(error).__name__})."
