"""Market pricing vs official reality dual-track analysis."""
from __future__ import annotations

from . import stats

TENORS = [("1M", "DGS1MO"), ("3M", "DGS3MO"), ("6M", "DGS6MO"), ("1Y", "DGS1"),
          ("2Y", "DGS2"), ("3Y", "DGS3"), ("5Y", "DGS5"), ("7Y", "DGS7"),
          ("10Y", "DGS10"), ("20Y", "DGS20"), ("30Y", "DGS30")]

TRACKS = [
    {"id": "growth", "name_en": "Growth", "name_zh": "增长",
     "official": ["INDPRO", "RSAFS", "GDPC1"], "market": ["COPPER_GOLD_RATIO", "SP500_YOY"],
     "primary": ("INDPRO", "COPPER_GOLD_RATIO"), "stress": False},
    {"id": "inflation", "name_en": "Inflation", "name_zh": "通胀",
     "official": ["PCEPILFE", "CPIAUCSL"], "market": ["T5YIFR", "T10YIE", "DCOILWTICO"],
     "primary": ("PCEPILFE", "T5YIFR"), "stress": False},
    {"id": "policy", "name_en": "Fed Policy & Rates", "name_zh": "政策与利率",
     "official": ["DFF"], "market": ["DGS2", "POLICY_GAP"],
     "primary": ("DFF", "DGS2"), "stress": False},
    {"id": "labor_credit", "name_en": "Labor & Credit", "name_zh": "就业与信用",
     "official": ["UNRATE", "SAHMREALTIME", "ICSA"], "market": ["BAMLH0A0HYM2", "NFCI", "VIXCLS"],
     "primary": ("UNRATE", "BAMLH0A0HYM2"), "stress": True},
]


def direction(s: list, months: int = 6) -> int:
    """+1/0/-1: 6M change relative to the 10Y p10-p90 range."""
    if not s:
        return 0
    b = stats.band_stats(s)
    rng = (b.get("p90") or 0) - (b.get("p10") or 0)
    if rng <= 0:
        return 0
    chg = stats.change_over(s, 30 * months)
    if chg is None:
        return 0
    z = chg / rng
    return 1 if z > 0.1 else (-1 if z < -0.1 else 0)


COMMENT = {
    "aligned": ("Official data and market pricing are moving in the same direction.",
                "官方数据与市场定价方向一致。"),
    "market_ahead": ("Markets are already moving while official data is still flat: pricing may be leading the data.",
                     "市场已经开始变动而官方数据仍平稳：定价可能领先于数据。"),
    "market_behind": ("Official data is trending but market pricing is flat: markets may be discounting or ignoring it.",
                      "官方数据已现趋势而市场定价未动：市场可能已提前消化或选择忽视。"),
    "divergence": ("Official data and market pricing point in opposite directions: a reality-vs-pricing gap to watch.",
                   "官方数据与市场定价方向相反：值得关注的“现实 vs 定价”劈叉。"),
    "stress_divergence": ("Market stress is rising faster than the real economy shows: markets may be pricing a downturn early.",
                          "市场压力上升快于实体数据显示：市场可能在提前定价衰退。"),
}


def _item(data: dict, cfg: dict, sid: str) -> dict | None:
    s = data.get(sid)
    c = cfg.get(sid)
    if not s or not c:
        return None
    d, v = s[-1]
    return {"id": sid, "name_en": c["name_en"], "name_zh": c["name_zh"], "unit": c["unit"],
            "latest": stats.rnd(v, 3), "date": d, "chg_3m": stats.rnd(stats.change_over(s, 90), 3)}


def build(ctx: dict) -> dict:
    data, cfg = ctx["data"], ctx["cfg"]
    tracks = []
    for t in TRACKS:
        o_id, m_id = t["primary"]
        o_dir, m_dir = direction(data.get(o_id, [])), direction(data.get(m_id, []))
        if o_dir == m_dir:
            badge = "aligned"
        elif o_dir == 0:
            badge = "market_ahead"
        elif m_dir == 0:
            badge = "market_behind"
        else:
            badge = "divergence"
        if t["stress"] and m_dir > o_dir:
            badge = "stress_divergence"
        if t["stress"] and badge == "market_ahead":
            badge = "stress_divergence"
        en, zh = COMMENT[badge]
        tracks.append({
            "id": t["id"], "name_en": t["name_en"], "name_zh": t["name_zh"],
            "official": [i for i in (_item(data, cfg, x) for x in t["official"]) if i],
            "market": [i for i in (_item(data, cfg, x) for x in t["market"]) if i],
            "primary": {"official": o_id, "market": m_id},
            "official_dir": o_dir, "market_dir": m_dir,
            "badge": badge, "comment_en": en, "comment_zh": zh,
        })

    # --- yield curve snapshots
    ref_date = data["DGS10"][-1][0]
    snaps = {}
    for label, days in (("latest", 0), ("1m_ago", 30), ("1y_ago", 365), ("2y_ago", 730)):
        target = stats.shift_back(ref_date, days)
        vals = []
        for _, sid in TENORS:
            r = stats.value_on_or_before(data.get(sid, []), target, max_gap_days=10)
            vals.append(None if r is None else round(r[1], 3))
        snaps[label] = {"date": target, "values": vals}
    return {
        "tracks": tracks,
        "yield_curve": {"tenors": [t for t, _ in TENORS], **snaps},
    }
