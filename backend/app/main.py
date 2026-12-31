import logging
from contextlib import asynccontextmanager
from app.database import client, ensure_indexes
from fastapi import FastAPI, HTTPException
from app.routes.user_routes import router as user_router
from app.routes.auth_routes import router as auth_router
from app.routes.task_routes import router as task_router
from app.routes.settings_routes import router as settings_router
from app.routes.category_routes import router as category_router
from app.routes.smart_capture_routes import router as smart_capture_router
from app.routes.assistant_routes import router as assistant_router
from app.routes.report_routes import router as report_router
from app.routes.team_routes import router as team_router
from app.routes.subtask_routes import router as subtask_router
from app.routes.google_routes import router as google_router
from app.routes.notification_routes import router as notification_router
from app.routes.collaboration_routes import router as collaboration_router
from app import worker
from app.config import allowed_origins
from fastapi.middleware.cors import CORSMiddleware
from app.routes.admin_routes import router as admin_router, public_router as app_info_router

@asynccontextmanager
async def lifespan(app):
    ensure_indexes()
    stop_worker = worker.start()
    yield
    stop_worker()

app = FastAPI(
    title="TaskPro API",
    description="Task Management Application Backend",
    version="1.0.0",
    lifespan=lifespan
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)



@app.middleware("http")
async def security_headers(request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Content-Security-Policy"] = "frame-ancestors 'none'"
    response.headers["Referrer-Policy"] = "no-referrer"
    # Browsers follow this only when the site is served over HTTPS
    response.headers["Strict-Transport-Security"] = "max-age=31536000"
    return response


app.include_router(user_router)
app.include_router(auth_router)
app.include_router(task_router)
app.include_router(settings_router)
app.include_router(category_router)
app.include_router(smart_capture_router)
app.include_router(assistant_router)
app.include_router(report_router)
app.include_router(team_router)
app.include_router(subtask_router)
app.include_router(google_router)
app.include_router(notification_router)
app.include_router(collaboration_router)
app.include_router(admin_router)
app.include_router(app_info_router)
@app.get("/")
def home():
    return {"message": "Welcome to TaskPro API"}
@app.get("/db-check")
def check_database():
    try:
        client.admin.command("ping")
        return {"message": "MongoDB connected successfully!"}

    except Exception as e:
        # The details stay in the server log, not in the reply
        logging.getLogger(__name__).warning("Database check failed (%s)", type(e).__name__)
        raise HTTPException(status_code=503, detail="Database is not reachable")