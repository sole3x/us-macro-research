"""Shared helpers. A series is a list of (date_iso, value) tuples sorted by date."""
from __future__ import annotations

import bisect
from datetime import date, datetime, timedelta

Series = list  # list[tuple[str, float]]


def parse(d: str) -> date:
    return datetime.strptime(d, "%Y-%m-%d").date()


def latest(s: Series):
    return s[-1] if s else None


def value_on_or_before(s: Series, target: str, max_gap_days: int | None = None):
    """Return (date, value) of last obs on/before target, or None."""
    if not s:
        return None
    dates = [x[0] for x in s]
    i = bisect.bisect_right(dates, target) - 1
    if i < 0:
        return None
    if max_gap_days is not None and (parse(target) - parse(s[i][0])).days > max_gap_days:
        return None
    return s[i]


def shift_back(d: str, days: int) -> str:
    return (parse(d) - timedelta(days=days)).isoformat()


def apply_transform(s: Series, transform: str) -> Series:
    if transform == "level":
        return list(s)
    out: Series = []
    if transform == "mom_diff":
        for i in range(1, len(s)):
            out.append((s[i][0], s[i][1] - s[i - 1][1]))
        return out
    if transform == "qoq_saar":
        for i in range(1, len(s)):
            prev = s[i - 1][1]
            if prev > 0 and s[i][1] > 0:
                out.append((s[i][0], ((s[i][1] / prev) ** 4 - 1) * 100))
        return out
    if transform == "yoy_pct":
        for d, v in s:
            ref = value_on_or_before(s, shift_back(d, 365), max_gap_days=20)
            if ref and ref[1] not in (0, None):
                out.append((d, (v / ref[1] - 1) * 100))
        return out
    raise ValueError(f"unknown transform {transform}")


def trim(s: Series, start: str) -> Series:
    return [x for x in s if x[0] >= start]


def percentile_rank(s: Series, years: int = 10) -> float | None:
    if not s:
        return None
    last_d, last_v = s[-1]
    start = shift_back(last_d, 365 * years)
    if s[0][0] > shift_back(last_d, 365 * (years - 2)):
        return None  # not enough history (e.g. ICE BofA series are limited to ~3Y on FRED)
    vals = [v for d, v in s if d >= start]
    if len(vals) < 12:
        return None
    below = sum(1 for v in vals if v < last_v)
    equal = sum(1 for v in vals if v == last_v)
    return round((below + 0.5 * equal) / len(vals) * 100, 1)


def quantile(vals: list, q: float):
    v = sorted(vals)
    if not v:
        return None
    k = (len(v) - 1) * q
    f = int(k)
    c = min(f + 1, len(v) - 1)
    return v[f] + (v[c] - v[f]) * (k - f)


def band_stats(s: Series, years: int = 10) -> dict:
    if not s:
        return {}
    start = shift_back(s[-1][0], 365 * years)
    vals = [v for d, v in s if d >= start]
    return {
        "p10": quantile(vals, 0.10),
        "median": quantile(vals, 0.50),
        "p90": quantile(vals, 0.90),
    }


def change_over(s: Series, days: int):
    """Absolute change of latest vs value ~`days` calendar days earlier."""
    if not s:
        return None
    d, v = s[-1]
    ref = value_on_or_before(s, shift_back(d, days))
    if not ref:
        return None
    return v - ref[1]


def weekday_grid(start: str, end: str) -> list:
    d, e = parse(start), parse(end)
    out = []
    while d <= e:
        if d.weekday() < 5:
            out.append(d.isoformat())
        d += timedelta(days=1)
    return out


def ffill_to_grid(s: Series, grid: list) -> list:
    """Forward-fill series to grid dates; None before first observation."""
    out = []
    j = 0
    last = None
    n = len(s)
    for g in grid:
        while j < n and s[j][0] <= g:
            last = s[j][1]
            j += 1
        out.append(last)
    return out


def sparkline(s: Series, n: int = 40) -> list:
    tail = s[-n:] if len(s) > n else s
    return [round(v, 4) for _, v in tail]


def rnd(x, nd=4):
    return None if x is None else round(x, nd)
