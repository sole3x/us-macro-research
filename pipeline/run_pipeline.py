"""US Macro Research data pipeline entrypoint.

Usage:  python pipeline/run_pipeline.py
Requires FRED_API_KEY in the environment or in a local .env file.
"""
from __future__ import annotations

import os
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

import yaml
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from pipeline.fetchers.fred import fetch_fred  # noqa: E402
from pipeline.fetchers.market import fetch_yahoo  # noqa: E402
from pipeline.fetchers.treasury import fetch_tga_daily  # noqa: E402
from pipeline.transforms import digest, dual_track, liquidity, regime, stats  # noqa: E402

OUT = ROOT / "web" / "public" / "data"
HISTORY_START = "2010-01-01"


def load_config():
    with open(ROOT / "pipeline" / "config" / "series.yaml", encoding="utf-8") as f:
        return yaml.safe_load(f)


def fetch_all(cfg_list, api_key):
    fred_jobs = [c for c in cfg_list if c["source"] == "fred"]
    yahoo_jobs = [c for c in cfg_list if c["source"] == "yahoo"]
    raw = {}

    def do(c):
        if c["source"] == "fred":
            return c["id"], fetch_fred(c["symbol"], api_key)
        return c["id"], fetch_yahoo(c["symbol"])

    with ThreadPoolExecutor(max_workers=4) as ex:
        for sid, s in ex.map(do, fred_jobs + yahoo_jobs):
            raw[sid] = s
            print(f"  fetched {sid:<14} {len(s):>6} obs  last={s[-1][0] if s else '-'}")
    return raw


def main():
    load_dotenv(ROOT / ".env")
    api_key = os.environ.get("FRED_API_KEY")
    if not api_key:
        sys.exit("FRED_API_KEY is not set (put it in .env or the environment).")

    conf = load_config()
    cfg_list = conf["series"]
    cfg = {c["id"]: c for c in cfg_list}

    print("Fetching FRED + Yahoo ...")
    raw = fetch_all(cfg_list, api_key)

    data = {}
    for c in cfg_list:
        if c["source"] == "derived":
            continue
        s = [(d, v * c.get("scale", 1.0)) for d, v in raw[c["id"]]]
        s = stats.apply_transform(s, c.get("transform", "level"))
        data[c["id"]] = stats.trim(s, HISTORY_START)

    print("Fetching Treasury daily TGA ...")
    try:
        tga_daily = fetch_tga_daily()
        print(f"  TGA daily: {len(tga_daily)} obs, last={tga_daily[-1][0]}")
    except Exception as e:  # noqa: BLE001
        print(f"  WARNING: Treasury API failed ({e}); falling back to weekly FRED WTREGEN")
        tga_daily = []

    ctx = {"data": data, "cfg": cfg}

    # derived series
    cu, au = dict(data["COPPER"]), data["GOLD"]
    data["COPPER_GOLD_RATIO"] = [(d, cu[d] / v * 1000) for d, v in au if d in cu and v]
    data["SP500_YOY"] = stats.trim(stats.apply_transform(data["SP500"], "yoy_pct"), HISTORY_START)
    dff = dict(data["DFF"])
    data["POLICY_GAP"] = [(d, (v - dff[d]) * 100) for d, v in data["DGS2"] if d in dff]

    liq = liquidity.build(ctx, tga_daily)
    dual = dual_track.build(ctx)
    reg = regime.regime(ctx)
    stage_defs = conf["stages"]
    cmap = regime.causal_map(ctx, stage_defs)
    cmap["regime"] = reg
    signals = digest.scan(ctx, liq)

    asof = liq["asof"]
    all_cards = [c for st in cmap["stages"] for c in st["cards"]]
    digest.ensure_notes_readme(ROOT)
    weekly = digest.write_weekly(ROOT, asof, reg, signals, all_cards, liq)
    reports = digest.compile_reports(ROOT)

    # ---- write outputs
    series_dir = OUT / "series"
    series_dir.mkdir(parents=True, exist_ok=True)
    catalog = []
    for sid, s in data.items():
        c = cfg[sid]
        if c.get("hidden"):
            continue
        digest.dump(series_dir / f"{sid}.json", {
            "id": sid, "name_en": c["name_en"], "name_zh": c["name_zh"], "unit": c["unit"],
            "stage": c.get("stage"), "higher_is": c.get("higher_is"),
            "description_en": c.get("description_en", ""), "description_zh": c.get("description_zh", ""),
            "formula_en": c.get("formula_en", ""), "formula_zh": c.get("formula_zh", ""),
            "upstream_ids": c.get("upstream", []), "downstream_ids": c.get("downstream", []),
            "band": {k: stats.rnd(v, 4) for k, v in stats.band_stats(s).items()},
            "data": [[d, round(v, 4)] for d, v in s],
        })
        catalog.append({"id": sid, "name_en": c["name_en"], "name_zh": c["name_zh"],
                        "unit": c["unit"], "stage": c.get("stage")})

    meta = {
        "updated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "asof": asof, "regime": reg, "alert_count": len(signals),
        "stages": stage_defs, "series": catalog,
    }
    digest.dump(OUT / "meta.json", meta)
    digest.dump(OUT / "causal_map.json", cmap)
    digest.dump(OUT / "dual_track.json", dual)
    digest.dump(OUT / "liquidity.json", liq)
    digest.dump(OUT / "signals.json", signals)
    digest.dump(OUT / "reports.json", reports)

    sk = liq["sankey"]
    print("\n=== Pipeline summary ===")
    print(f" as of           : {asof}")
    print(f" regime          : {reg['label_en']}  {reg['scores']}")
    print(f" Fed assets      : {sk['walcl']:,.0f} $B")
    print(f" TGA (latest {liq['tga_latest_date']}): {sk['tga']:,.0f} $B")
    print(f" RRP             : {sk['rrp']:,.0f} $B")
    print(f" Net liquidity   : {sk['net']:,.0f} $B")
    print(f" signals         : {len(signals)}")
    print(f" weekly report   : {weekly.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
