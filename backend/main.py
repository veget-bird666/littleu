"""Compatibility entry point: python -m uvicorn main:app --reload.

New code lives in app/. Prefer: python -m uvicorn app.main:app --reload.
"""
from app.main import app

__all__ = ["app"]
