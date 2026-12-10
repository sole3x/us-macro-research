"""Macro regime diagnosis and 5-stage causal map."""
from __future__ import annotations

from . import stats


def _clip(x, lo=-1.0, hi=1.0):
    return max(lo, min(hi, x))


def _last(data, sid):
    s = data.get(sid)
    return s[-1][1] if s else None


def regime(ctx: dict) -> dict:
    data = ctx["data"]

    # Growth momentum [-1, 1]
    parts = []
    g = _last(data, "GDPC1")
    if g is not None:
        parts.append(_clip((g - 1.5) / 1.5))
    ip = _last(data, "INDPRO")
    if ip is not None:
        parts.append(_clip((ip - 0.5) / 2.0))
    ur = data.get("UNRATE")
    if ur:
        chg = stats.change_over(ur, 180)
        if chg is not None:
            parts.append(_clip(-chg / 0.5))
    growth = sum(parts) / len(parts) if parts else 0.0

    # Inflation trend [-1, 1]  (+1 = hot / re-accelerating)
    parts = []
    pce = data.get("PCEPILFE")
    if pce:
        parts.append(_clip((pce[-1][1] - 2.5) / 1.0))
        chg = stats.change_over(pce, 180)
        if chg is not None:
            parts.append(_clip(chg / 0.5))
    inflation = sum(parts) / len(parts) if parts else 0.0

    # Liquidity impulse [-1, 1]: 3M change in net liquidity
    liq = 0.0
    nl = data.get("NET_LIQUIDITY")
    if nl:
        chg = stats.change_over(nl, 90)
        if chg is not None:
            liq = _clip(chg / 200.0)

    # Financial conditions [-1, 1]  (+1 = easy)
    parts = []
    hy = _last(data, "BAMLH0A0HYM2")
    if hy is not None:
        parts.append(-_clip((hy - 3.5) / 2.0))
    nf = _last(data, "NFCI")
    if nf is not None:
        parts.append(-_clip(nf / 0.5))
    fin = sum(parts) / len(parts) if parts else 0.0

    if growth >= 0 and inflation < 0.2:
        key, en, zh = ("soft_landing", "Soft Landing / Disinflation", "软着陆 / 通胀回落")
        ex_en = "Growth is holding up while inflation pressure is contained."
        ex_zh = "增长保持韧性，通胀压力可控。"
    elif growth >= 0:
        key, en, zh = ("reflation", "Reflation / Overheating", "再通胀 / 过热")
        ex_en = "Growth is firm and inflation pressure is elevated or re-accelerating."
        ex_zh = "增长稳健，通胀压力偏高或重新加速。"
    elif inflation >= 0.2:
        key, en, zh = ("stagflation", "Stagflation Risk", "滞胀风险")
        ex_en = "Growth momentum is weak while inflation pressure remains high."
        ex_zh = "增长动能偏弱，而通胀压力依然较高。"
    else:
        key, en, zh = ("slowdown", "Slowdown / Late Cycle", "放缓 / 周期后段")
        ex_en = "Growth momentum is fading with inflation easing."
        ex_zh = "增长动能减弱，通胀同步回落。"

    def r(x):
        return round(x, 2)

    return {
        "key": key, "label_en": en, "label_zh": zh,
        "explain_en": ex_en, "explain_zh": ex_zh,
        "scores": {"growth": r(growth), "inflation": r(inflation),
                   "liquidity": r(liq), "financial_conditions": r(fin)},
    }


def _status(cfg: dict, pct):
    if pct is None:
        return "normal"
    if pct >= 90 and cfg.get("higher_is") == "stress":
        return "alert"
    if pct >= 90 or pct <= 10:
        return "watch"
    return "normal"


def card(ctx: dict, sid: str) -> dict | None:
    data, cfg = ctx["data"], ctx["cfg"]
    s, c = data.get(sid), cfg.get(sid)
    if not s or not c:
        return None
    d, v = s[-1]
    gaps = [stats.parse(s[i][0]) - stats.parse(s[i - 1][0]) for i in range(max(1, len(s) - 6), len(s))]
    median_gap = sorted(g.days for g in gaps)[len(gaps) // 2] if gaps else 1
    if median_gap > 20 and len(s) > 1:
        delta, dl = v - s[-2][1], "prev"
    else:
        ref = stats.value_on_or_before(s, stats.shift_back(d, 30))
        delta, dl = (v - ref[1] if ref else None), "1M"
    pct = stats.percentile_rank(s)
    return {
        "id": sid, "name_en": c["name_en"], "name_zh": c["name_zh"], "unit": c["unit"],
        "latest": stats.rnd(v, 3), "date": d, "delta": stats.rnd(delta, 3), "delta_label": dl,
        "percentile_10y": pct, "status": _status(c, pct), "higher_is": c.get("higher_is"),
        "sparkline": stats.sparkline(s),
        "description_en": c.get("description_en", ""), "description_zh": c.get("description_zh", ""),
        "formula_en": c.get("formula_en", ""), "formula_zh": c.get("formula_zh", ""),
        "upstream_ids": c.get("upstream", []), "downstream_ids": c.get("downstream", []),
    }


def causal_map(ctx: dict, stage_defs: list) -> dict:
    cfg = ctx["cfg"]
    stages = []
    for st in stage_defs:
        cards = [card(ctx, sid) for sid, c in cfg.items()
                 if c.get("stage") == st["id"] and c.get("card")]
        stages.append({**st, "cards": [c for c in cards if c]})
    edges = [[stage_defs[i]["id"], stage_defs[i + 1]["id"]] for i in range(len(stage_defs) - 1)]
    return {"stages": stages, "edges": edges}
