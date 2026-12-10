"""USD liquidity plumbing: Net Liquidity = WALCL - TGA - RRP (all $B)."""
from __future__ import annotations

from . import stats

START_HISTORY = "2010-01-01"
JSON_START = "2018-01-01"


def build(ctx: dict, treasury_daily: list) -> dict:
    data = ctx["data"]
    walcl, wtregen = data["WALCL"], data["WTREGEN"]
    rrp, reserves = data["RRPONTSYD"], data["WRESBAL"]

    # --- unified TGA: weekly FRED before first daily Treasury obs, daily after
    if treasury_daily:
        first = treasury_daily[0][0]
        tga = [x for x in wtregen if x[0] < first] + list(treasury_daily)
    else:
        tga = list(wtregen)
    data["TGA_DAILY"] = tga

    asof = max(walcl[-1][0], tga[-1][0], rrp[-1][0])
    grid = stats.weekday_grid(START_HISTORY, asof)
    g_walcl = stats.ffill_to_grid(walcl, grid)
    g_tga = stats.ffill_to_grid(tga, grid)
    g_rrp = stats.ffill_to_grid(rrp, grid)
    g_res = stats.ffill_to_grid(reserves, grid)

    net = []
    for i, d in enumerate(grid):
        if g_walcl[i] is None or g_tga[i] is None:
            continue
        net.append((d, g_walcl[i] - g_tga[i] - (g_rrp[i] or 0.0)))
    data["NET_LIQUIDITY"] = net

    latest_net = net[-1][1]
    if not (2000 <= latest_net <= 10000):
        raise RuntimeError(
            f"Net liquidity sanity check failed ({latest_net:.0f} $B): likely a unit bug"
        )

    # --- JSON window
    idx0 = next(i for i, d in enumerate(grid) if d >= JSON_START)
    dates = grid[idx0:]

    def cut(arr, nd=1):
        return [None if v is None else round(v, nd) for v in arr[idx0:]]

    net_map = dict(net)
    net_arr = [net_map.get(d) for d in dates]
    assets = {}
    for aid in ("SP500", "NDX", "GOLD", "BTC"):
        s = data.get(aid)
        if s:
            assets[aid] = [None if v is None else round(v, 2)
                           for v in stats.ffill_to_grid(s, dates)]

    # --- waterfall attribution (trading days on the weekday grid)
    last = len(grid) - 1
    waterfall = {}
    for label, n in (("1W", 5), ("1M", 21), ("3M", 63)):
        j = max(0, last - n)
        if None in (g_walcl[j], g_tga[j]):
            continue
        d_walcl = g_walcl[last] - g_walcl[j]
        d_tga = -(g_tga[last] - g_tga[j])
        d_rrp = -((g_rrp[last] or 0) - (g_rrp[j] or 0))
        waterfall[label] = {
            "from": grid[j], "to": grid[last],
            "walcl": round(d_walcl, 1), "tga": round(d_tga, 1), "rrp": round(d_rrp, 1),
            "net": round(d_walcl + d_tga + d_rrp, 1),
        }

    def kpi(arr_series, key_days=(7, 30)):
        d, v = arr_series[-1]
        out = {"latest": round(v, 1), "date": d}
        for lbl, days in (("chg_1w", 7), ("chg_1m", 30)):
            ref = stats.value_on_or_before(arr_series, stats.shift_back(d, days))
            out[lbl] = round(v - ref[1], 1) if ref else None
        return out

    net_latest_series = [(d, v) for d, v in net]
    kpis = {
        "WALCL": kpi(walcl), "TGA_DAILY": kpi(tga), "RRPONTSYD": kpi(rrp),
        "NET_LIQUIDITY": kpi(net_latest_series), "WRESBAL": kpi(reserves),
    }

    walcl_v, tga_v = g_walcl[last], g_tga[last]
    rrp_v, res_v = g_rrp[last] or 0.0, g_res[last] or 0.0
    reserves_part = min(res_v, latest_net)
    sankey = {
        "walcl": round(walcl_v, 1), "tga": round(tga_v, 1), "rrp": round(rrp_v, 1),
        "net": round(latest_net, 1), "reserves": round(reserves_part, 1),
        "other": round(latest_net - reserves_part, 1),
    }

    return {
        "asof": asof,
        "tga_latest_date": tga[-1][0],
        "dates": dates,
        "walcl": cut(g_walcl), "tga": cut(g_tga), "rrp": cut(g_rrp),
        "reserves": cut(g_res), "net": [None if v is None else round(v, 1) for v in net_arr],
        "assets": assets,
        "kpis": kpis, "sankey": sankey, "waterfall": waterfall,
    }
