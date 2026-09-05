from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from app.core.config import settings
from app.database.connection import Base, engine
from app.api.routes import auth, transactions, instruments, categories, analytics, sms, review, export, statements, family

# Import all models so SQLAlchemy creates tables
from app.models import *  # noqa


def create_app() -> FastAPI:
    app = FastAPI(
        title=settings.APP_NAME,
        version=settings.APP_VERSION,
        description="SmartSpend Web — Personal Finance & Spending Analytics Platform",
        docs_url="/api/docs" if settings.DEBUG else None,
        redoc_url="/api/redoc" if settings.DEBUG else None,
    )

    # CORS
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # Create DB tables
    Base.metadata.create_all(bind=engine)

    # Register routers
    app.include_router(auth.router)
    app.include_router(transactions.router)
    app.include_router(instruments.router)
    app.include_router(categories.router)
    app.include_router(analytics.router)
    app.include_router(sms.router)
    app.include_router(review.imports_router)
    app.include_router(review.review_router)
    app.include_router(export.router)
    app.include_router(statements.router)
    app.include_router(family.router)

    @app.get("/api/health")
    async def health():
        return {"status": "ok", "app": settings.APP_NAME, "version": settings.APP_VERSION}

    return app


app = create_app()
