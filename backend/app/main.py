import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.database import init_db, async_session_maker
from app.services.crawler import get_fetcher
from app.services.crawler.scheduler import scheduler_loop
from app.api.v1.api import api_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Initialize DB tables and seed initial data automatically
    await init_db()
    task = None
    if settings.CRAWLER_SCHEDULE_ENABLED and not settings.CRAWLER_OFFLINE:
        task = asyncio.create_task(
            scheduler_loop(async_session_maker, get_fetcher(), settings.CRAWLER_SCHEDULE_CHECK_MINUTES)
        )
    yield
    if task:
        task.cancel()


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
