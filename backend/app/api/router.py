"""Collect API routes in one place."""
from fastapi import APIRouter

from app.api.routes import diagrams, health

api_router = APIRouter()
api_router.include_router(health.router, tags=["health"])
api_router.include_router(diagrams.router, tags=["diagrams"])
