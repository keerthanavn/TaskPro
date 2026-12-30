"""Encrypts Google refresh tokens before they are saved."""

import os


def _fernet():
    from cryptography.fernet import Fernet

    return Fernet(os.environ["TOKEN_ENCRYPTION_KEY"].strip().encode())


def is_ready():
    try:
        _fernet()
        return True
    except Exception:
        return False


def encrypt(text: str) -> str:
    return _fernet().encrypt(text.encode()).decode()


def decrypt(text: str) -> str:
    return _fernet().decrypt(text.encode()).decode()
