"""Yahoo Finance v8 chart API (daily closes)."""
from __future__ import annotations

import time
from datetime import datetime, timezone
from urllib.parse import quote

import requests


def fetch_yahoo(symbol: str, range_: str = "15y", retries: int = 4) -> list:
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{quote(symbol, safe='')}"
    params = {"range": range_, "interval": "1d"}
    last = None
    for attempt in range(retries):
        try:
            r = requests.get(url, params=params, timeout=30,
                             headers={"User-Agent": "Mozilla/5.0"})
            if r.status_code in (429,) or r.status_code >= 500:
                raise RuntimeError(f"HTTP {r.status_code}")
            r.raise_for_status()
            res = r.json()["chart"]["result"][0]
            ts = res["timestamp"]
            closes = res["indicators"]["quote"][0]["close"]
            out = {}
            for t, c in zip(ts, closes):
                if c is None:
                    continue
                d = datetime.fromtimestamp(t, tz=timezone.utc).strftime("%Y-%m-%d")
                out[d] = float(c)
            return sorted(out.items())
        except Exception as e:  # noqa: BLE001
            last = e
            time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"Yahoo fetch failed for {symbol}: {last}")
