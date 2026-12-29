"""Current average US mortgage rates from Freddie Mac's weekly survey (PMMS).

Freddie Mac publishes the full history as a public CSV; FRED mirrors the same
series. Both are plain government/GSE files that don't block datacenter IPs
(unlike Zillow), so this works from Railway. Results are cached for 12 hours
because the survey only updates on Thursdays.
"""
from __future__ import annotations

import csv
import io
import time
from datetime import date, datetime

import httpx

FREDDIE_URL = "https://www.freddiemac.com/pmms/docs/PMMS_history.csv"
FRED_URL = "https://fred.stlouisfed.org/graph/fredgraph.csv"
CACHE_SECONDS = 12 * 60 * 60

_cache: dict | None = None
_cache_at = 0.0

# Header names in either source, lowercased.
_DATE_COLS = ("date", "observation_date")
_RATE30_COLS = ("pmms30", "mortgage30us")
_RATE15_COLS = ("pmms15", "mortgage15us")


def _parse_date(raw: str) -> date | None:
    for fmt in ("%m/%d/%Y", "%Y-%m-%d"):
        try:
            return datetime.strptime(raw.strip(), fmt).date()
        except ValueError:
            pass
    return None


def _parse_rate(raw: str | None) -> float | None:
    try:
        value = float((raw or "").strip())
    except ValueError:
        return None
    # Guard against junk rows; real 30-year rates have stayed within 2-19%.
    return value if 0.5 < value < 25 else None


def parse_latest(text: str) -> dict | None:
    """Return the most recent week with a 30-year rate, or None."""
    reader = csv.reader(io.StringIO(text.lstrip("\ufeff")))
    try:
        header = [h.strip().lower() for h in next(reader)]
    except StopIteration:
        return None

    def col(names):
        return next((header.index(n) for n in names if n in header), None)

    di, r30i, r15i = col(_DATE_COLS), col(_RATE30_COLS), col(_RATE15_COLS)
    if di is None or r30i is None:
        return None

    latest = None
    for row in reader:
        if len(row) <= max(di, r30i):
            continue
        week, rate30 = _parse_date(row[di]), _parse_rate(row[r30i])
        if not week or rate30 is None:
            continue
        if latest is None or week > latest["as_of"]:
            rate15 = _parse_rate(row[r15i]) if r15i is not None and len(row) > r15i else None
            latest = {"as_of": week, "rate_30": rate30, "rate_15": rate15}
    if latest is None:
        return None
    return {**latest, "as_of": latest["as_of"].isoformat()}


async def _fetch(client: httpx.AsyncClient, url: str, params: dict | None = None) -> dict | None:
    try:
        r = await client.get(url, params=params)
        r.raise_for_status()
    except httpx.HTTPError:
        return None
    return parse_latest(r.text)


async def get_current_rates() -> dict | None:
    """Latest Freddie Mac averages: {as_of, rate_30, rate_15, source}, or None if unreachable."""
    global _cache, _cache_at
    if _cache and time.monotonic() - _cache_at < CACHE_SECONDS:
        return _cache

    # Keep httpx's default User-Agent: FRED drops connections with unfamiliar custom ones.
    async with httpx.AsyncClient(timeout=15, follow_redirects=True) as client:
        data = await _fetch(client, FREDDIE_URL)
        source = "Freddie Mac PMMS"
        if data is None:
            data = await _fetch(client, FRED_URL, {"id": "MORTGAGE30US,MORTGAGE15US"})
            source = "Freddie Mac PMMS via FRED"

    if data is None:
        return _cache  # serve a stale value rather than nothing
    _cache, _cache_at = {**data, "source": source}, time.monotonic()
    return _cache
