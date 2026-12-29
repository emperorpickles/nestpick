from __future__ import annotations

from fastapi import APIRouter, HTTPException

from services import mortgage_rate_service

router = APIRouter(prefix="/api", tags=["rates"])


@router.get("/mortgage-rates")
async def mortgage_rates():
    rates = await mortgage_rate_service.get_current_rates()
    if not rates:
        raise HTTPException(status_code=503, detail="Mortgage rate source unavailable")
    return rates
