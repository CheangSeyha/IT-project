import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.database import init_db, async_session_maker
from app.services.crawler import get_fetcher
from app.services.crawler.scheduler import scheduler_loop
from app.services.alerts import alert_loop
from app.services.search import get_search, rebuild_on_start
from app.api.v1.api import api_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Initialize DB tables and seed initial data automatically
    await init_db()
    tasks = []
    if settings.CRAWLER_SCHEDULE_ENABLED and not settings.CRAWLER_OFFLINE:
        tasks.append(asyncio.create_task(
            scheduler_loop(async_session_maker, get_fetcher(), settings.CRAWLER_SCHEDULE_CHECK_MINUTES)
        ))
    if settings.ALERTS_ENABLED:
        tasks.append(asyncio.create_task(alert_loop(async_session_maker, settings.ALERT_CHECK_MINUTES)))
    if get_search() is not None:
        # In the background: the API answers at once, keyword search uses the database until it is done.
        tasks.append(asyncio.create_task(rebuild_on_start()))
    yield
    for task in tasks:
        task.cancel()
    if (search := get_search()) is not None:
        await search.close()


app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description="OpportunityHub Backend: Opportunity Aggregation, Normalization, Faceted Search & Personalized Tracking",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)

# Set CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register API routers
app.include_router(api_router, prefix=settings.API_V1_STR)


@app.get("/")
async def root():
    return {
        "message": "Welcome to OpportunityHub API",
        "docs": "/docs",
        "version": settings.VERSION,
    }


@app.get("/health")
async def health_check():
    return {"status": "healthy", "service": "OpportunityHub API"}
