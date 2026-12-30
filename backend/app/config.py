"""Addresses that differ between your computer and a hosted server."""

import os

from dotenv import load_dotenv

load_dotenv()


def app_url():
    """Where people open TaskPro. Used in emails and redirects."""
    return (os.getenv("APP_URL") or "http://localhost:5173").rstrip("/")


def allowed_origins():
    """Websites that may call this server. CORS_ORIGINS is a comma-separated list."""
    listed = os.getenv("CORS_ORIGINS") or app_url()
    return [item.strip().rstrip("/") for item in listed.split(",") if item.strip()]
