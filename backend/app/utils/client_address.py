"""The visitor's network address, also when the app runs behind a host's proxy."""

import os


def client_address(request):
    """Set TRUSTED_PROXY_HOPS to the number of proxies in front of the server.

    Each proxy adds the address it saw to the END of X-Forwarded-For, so only
    that many entries from the end can be trusted. Anything before them was
    written by the visitor and could be anything.

    Some hosts put the address in a header of their own instead. Set
    CLIENT_IP_HEADER to its name (CF-Connecting-IP on Render).
    """
    header = os.getenv("CLIENT_IP_HEADER")

    if header and request.headers.get(header):
        return request.headers[header].strip()

    try:
        hops = int(os.getenv("TRUSTED_PROXY_HOPS") or 0)
    except ValueError:
        hops = 0

    if hops > 0:
        seen = [p.strip() for p in request.headers.get("x-forwarded-for", "").split(",") if p.strip()]

        if len(seen) >= hops:
            return seen[-hops]

    return request.client.host if request.client else "unknown"
