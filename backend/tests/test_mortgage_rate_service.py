import unittest
from unittest.mock import patch

import httpx

from services import mortgage_rate_service as service

FREDDIE_CSV = (
    "date,pmms30,pmms30p,pmms15,pmms15p,pmms51,pmms51p,pmms51m,pmms51spread\n"
    "4/2/1971,7.33,,,,,,,\n"
    "12/11/2026,6.21,0.6,5.47,0.6,,,,\n"
    "12/18/2026,6.18,0.6,5.44,0.6,,,,\n"
)
FRED_CSV = (
    "observation_date,MORTGAGE30US,MORTGAGE15US\n"
    "2026-12-11,6.21,5.47\n"
    "2026-12-18,6.18,.\n"
)


class MortgageRateTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        service._cache, service._cache_at = None, 0.0

    def test_parse_freddie_csv(self):
        self.assertEqual(service.parse_latest(FREDDIE_CSV), {"as_of": "2026-12-18", "rate_30": 6.18, "rate_15": 5.44})

    def test_parse_fred_csv_with_missing_value(self):
        self.assertEqual(service.parse_latest(FRED_CSV), {"as_of": "2026-12-18", "rate_30": 6.18, "rate_15": None})

    def test_parse_garbage(self):
        self.assertIsNone(service.parse_latest("<html>blocked</html>"))
        self.assertIsNone(service.parse_latest(""))

    async def _run(self, handler):
        client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
        with patch.object(service.httpx, "AsyncClient", return_value=client):
            return await service.get_current_rates()

    async def test_falls_back_to_fred_and_caches(self):
        calls = []
        def handler(request):
            calls.append(request.url.host)
            if request.url.host == "www.freddiemac.com":
                return httpx.Response(403, text="nope")
            return httpx.Response(200, text=FRED_CSV)
        data = await self._run(handler)
        self.assertEqual(data["rate_30"], 6.18)
        self.assertEqual(data["source"], "Freddie Mac PMMS via FRED")
        self.assertEqual(calls, ["www.freddiemac.com", "fred.stlouisfed.org"])
        self.assertIs(await service.get_current_rates(), data)  # cached, no new requests
        self.assertEqual(len(calls), 2)

    async def test_returns_none_when_all_sources_fail(self):
        self.assertIsNone(await self._run(lambda r: httpx.Response(500)))
