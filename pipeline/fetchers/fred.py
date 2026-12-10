"""FRED observations fetcher."""
from __future__ import annotations

import time

import requests

BASE = "https://api.stlouisfed.org/fred/series/observations"


def fetch_fred(symbol: str, api_key: str, start: str = "2009-01-01", retries: int = 4) -> list:
    params = {
        "series_id": symbol,
        "api_key": api_key,
        "file_type": "json",
        "observation_start": start,
    }
    last_err = None
    for attempt in range(retries):
        try:
            r = requests.get(BASE, params=params, timeout=30)
            if r.status_code == 429 or r.status_code >= 500:
                raise RuntimeError(f"HTTP {r.status_code}")
            r.raise_for_status()
            obs = r.json().get("observations", [])
            out = []
            for o in obs:
                try:
                    out.append((o["date"], float(o["value"])))
                except (ValueError, KeyError):
                    continue  # "." missing values
            return out
        except Exception as e:  # noqa: BLE001
            last_err = e
            time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"FRED fetch failed for {symbol}: {last_err}")
