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
from fastapi.middleware.cors import CORSMiddleware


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
    allow_origins=[ "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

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