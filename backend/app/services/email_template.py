"""Turns the plain text of an email into the TaskPro HTML design.

Names and task titles are typed by users, so every piece is escaped, and only
addresses of TaskPro itself become buttons."""

import re
from datetime import date
from html import escape

from app import config

NAVY, BLUE, TAG, SOFT, LINE = "#0B1B3F", "#1D4ED8", "#D6E2FF", "#475569", "#C9D6F2"
BACKGROUND = "#EEF4FF"
FONT = "font-family:Arial,Helvetica,sans-serif;"
TEXT = f"{FONT}font-size:15px;line-height:24px;color:{SOFT};"
DETAIL = re.compile(r"^(Task|Subtask|Due date|Priority|Status|Team): (.*)$")
LINK = re.compile(r"^(?:Open TaskPro: )?(https?://\S+)$")
REMINDER = re.compile(r"^Reminder: .* is due (today|tomorrow|in \d+ days)$")


def _is_ours(url):
    base = config.app_url()
    return url == base or url.startswith(base + "/")


def _button_label(url):
    path = url[len(config.app_url()):]

    if path.startswith("/reset-password"):
        return "Choose a new password"
    if path.startswith("/teams"):
        return "Open Teams"
    return "Open TaskPro"


def _paragraph(lines):
    words = "<br>".join(escape(line) for line in lines)
    return f'<p style="margin:0 0 16px;{TEXT}">{words}</p>'


def _rows(pairs):
    rows = "".join(
        f'<tr><td style="padding:11px 12px 11px 0;border-bottom:1px solid {LINE};{TEXT}'
        f'vertical-align:top;white-space:nowrap;">{escape(label)}</td>'
        f'<td align="right" style="padding:11px 0;border-bottom:1px solid {LINE};{TEXT}font-weight:bold;'
        f'color:{"#B42318" if value == "High" else NAVY};">{escape(value)}</td></tr>'
        for label, value in pairs
    )
    return (
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" '
        f'style="margin:4px 0 20px;border-top:1px solid {LINE};">{rows}</table>'
    )


def _button(url):
    link = escape(url)
    return (
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 12px;">'
        f'<tr><td align="center" bgcolor="{BLUE}" style="border-radius:8px;">'
        f'<a href="{link}" style="display:block;padding:14px 20px;{FONT}'
        f'font-size:16px;font-weight:bold;color:#FFFFFF;text-decoration:none;">'
        f"{_button_label(url)}</a></td></tr></table>"
        f'<p style="margin:0 0 16px;{FONT}font-size:12px;line-height:18px;color:{SOFT};'
        'word-break:break-all;">If the button does not work, copy this link:<br>'
        f'<a href="{link}" style="color:{BLUE};">{link}</a></p>'
    )


def _parse(body):
    """Splits the text into what comes before the details and button, and after."""
    intro, details, buttons, after, text = [], [], [], [], []

    def flush():
        if text:
            (after if details or buttons else intro).append(_paragraph(text))
            text.clear()

    for line in body.splitlines() + [""]:
        line = line.strip()
        link = LINK.match(line)
        detail = DETAIL.match(line)

        if link and _is_ours(link.group(1)):
            flush()
            buttons.append(_button(link.group(1)))
        elif detail:
            flush()
            details.append(detail.groups())
        elif line:
            text.append(line)
        else:
            flush()

    return intro, details, buttons, after


def _label(subject):
    """The small tag at the top right."""
    reminder = REMINDER.match(subject)

    if reminder:
        return f"DUE {reminder.group(1).upper()}"

    for start, label in (
        ("New task for you:", "NEW TASK"),
        ("New subtask for you:", "NEW SUBTASK"),
        ("Task updated:", "UPDATED"),
        ("Task cancelled:", "CANCELLED"),
        ("Task no longer assigned", "REASSIGNED"),
        ("Reset your TaskPro", "PASSWORD"),
        ("TaskPro test", "TEST"),
    ):
        if subject.startswith(start):
            return label

    return "TEAM INVITE" if " invited you to " in subject else ""


def _big_date(value):
    try:
        day = date.fromisoformat(value)
    except ValueError:
        return ""

    return (
        '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 18px;"><tr>'
        f'<td style="{FONT}font-size:88px;line-height:92px;font-weight:bold;color:{BLUE};">{day.day}</td>'
        f'<td style="padding-left:16px;vertical-align:bottom;padding-bottom:12px;{FONT}font-size:22px;'
        f'line-height:28px;font-weight:bold;color:{NAVY};">{day:%B} {day.year}<br>{day:%A}</td>'
        "</tr></table>"
    )


def render(subject, body):
    intro, details, buttons, after = _parse(body)
    found = dict(details)

    big_date = _big_date(found.get("Due date", ""))
    # The heading is the task itself; other emails use their subject
    name = "Subtask" if "Subtask" in found else "Task"
    title = found.get(name) or subject
    shown = [
        (label, value)
        for label, value in details
        if label != name and not (label == "Due date" and big_date)
    ]

    label = _label(subject)
    pill = (
        f'<span style="display:inline-block;background:{TAG};border-radius:20px;padding:6px 12px;'
        f'{FONT}font-size:12px;font-weight:bold;color:{NAVY};">{label}</span>'
        if label
        else ""
    )
    footer = (
        "You get this email because reminders are on. Change this in TaskPro Settings."
        if label.startswith("DUE")
        else "Sent by TaskPro"
    )

    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
</head>
<body style="margin:0;padding:0;background:{BACKGROUND};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="{BACKGROUND}">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="{BACKGROUND}" style="max-width:560px;text-align:left;">
<tr><td style="padding:8px 20px 28px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td width="40"><img src="cid:taskpro-logo" width="40" height="40" alt="" style="display:block;border:0;"></td>
<td style="padding-left:10px;{FONT}font-size:22px;font-weight:bold;color:{NAVY};">Task<span style="color:{BLUE};">Pro</span></td>
<td align="right">{pill}</td>
</tr></table>
</td></tr>
<tr><td style="padding:0 20px;">
{big_date}<h1 style="margin:0 0 14px;{FONT}font-size:26px;line-height:34px;color:{NAVY};">{escape(title)}</h1>
{"".join(intro)}{_rows(shown) if shown else ""}{"".join(buttons)}{"".join(after)}
</td></tr>
<tr><td style="padding:24px 20px 8px;{FONT}font-size:12px;line-height:18px;color:{SOFT};">{footer}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
"""
