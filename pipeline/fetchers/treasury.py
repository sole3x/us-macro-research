"""US Treasury Fiscal Data API: daily TGA closing balance."""
from __future__ import annotations

import time

import requests

URL = (
    "https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v1/"
    "accounting/dts/operating_cash_balance"
)
ACCOUNT = "Treasury General Account (TGA) Closing Balance"


def _num(x):
    try:
        return float(x)
    except (TypeError, ValueError):
        return None


def fetch_tga_daily(start: str = "2022-04-01", retries: int = 4) -> list:
    """Returns [(date, $B)]. Post-2022 rows carry the balance in open_today_bal
    while close_today_bal is the string 'null'."""
    out = {}
    page = 1
    while True:
        params = {
            "filter": f"account_type:eq:{ACCOUNT},record_date:gte:{start}",
            "sort": "record_date",
            "page[size]": 10000,
            "page[number]": page,
        }
        data = None
        for attempt in range(retries):
            try:
                r = requests.get(URL, params=params, timeout=60,
                                 headers={"User-Agent": "US-Macro-Research/1.0"})
                r.raise_for_status()
                data = r.json()
                break
            except Exception as e:  # noqa: BLE001
                if attempt == retries - 1:
                    raise RuntimeError(f"Treasury fetch failed: {e}") from e
                time.sleep(1.5 * (attempt + 1))
        for row in data.get("data", []):
            v = _num(row.get("close_today_bal"))
            if v is None:
                v = _num(row.get("open_today_bal"))
            if v is not None:
                out[row["record_date"]] = v / 1000.0  # millions -> billions
        total_pages = data.get("meta", {}).get("total-pages", 1)
        if page >= total_pages:
            break
        page += 1
    return sorted(out.items())
