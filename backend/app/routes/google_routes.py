from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import RedirectResponse

from app.services import calendar_sync_service, email_service, google_oauth_service, worker_signal
from app.utils.auth import get_current_user


router = APIRouter(prefix="/integrations/google", tags=["Google Calendar"])


@router.get("/status")
def get_status(current_user: dict = Depends(get_current_user)):
    return google_oauth_service.status(current_user["_id"])


@router.get("/connect")
def connect(current_user: dict = Depends(get_current_user)):
    if not google_oauth_service.is_configured():
        raise HTTPException(
            status_code=503, detail="Google Calendar is not set up on the server yet"
        )

    return {"url": google_oauth_service.authorization_url(current_user["_id"])}


# Google sends the browser here, so there is no login header. The one-time
# state value says which user started the connection.
@router.get("/callback")
def callback(state: str = "", code: str = "", error: str = ""):
    try:
        connected = not error and google_oauth_service.finish_connecting(state, code)
    except Exception:
        connected = False

    if connected:
        worker_signal.wake()

    result = "connected" if connected else "error"

    return RedirectResponse(f"{email_service.app_url()}/settings?calendar={result}")


@router.delete("")
def disconnect(
    remove_events: bool = False,
    current_user: dict = Depends(get_current_user)
):
    removed = calendar_sync_service.disconnect(current_user["_id"], remove_events)

    return {"message": "Google Calendar disconnected", "events_removed": removed}
