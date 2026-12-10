"""Rule-based signals, weekly markdown digest, reports compilation."""
from __future__ import annotations

import json
import re
from datetime import date
from pathlib import Path

from . import stats


def _sig(sev, sid, t_en, t_zh, d_en, d_zh):
    return {"severity": sev, "metric_id": sid, "title_en": t_en, "title_zh": t_zh,
            "detail_en": d_en, "detail_zh": d_zh}


def scan(ctx: dict, liquidity: dict) -> list:
    data, cfg = ctx["data"], ctx["cfg"]
    out = []

    def last(sid):
        s = data.get(sid)
        return s[-1][1] if s else None

    def thr(sid, key, default):
        return (cfg.get(sid, {}).get("alert_thresholds") or {}).get(key, default)

    # percentile extremes on card series
    for sid, c in cfg.items():
        if not c.get("card") or sid not in data:
            continue
        pct = stats.percentile_rank(data[sid])
        if pct is None:
            continue
        v = data[sid][-1][1]
        if pct >= 90:
            sev = "alert" if c.get("higher_is") == "stress" else "watch"
            out.append(_sig(sev, sid, f"{c['name_en']} at 10Y high end", f"{c['name_zh']}处于10年高位区间",
                            f"Latest {v:.2f} {c['unit']} is in the {pct:.0f}th percentile of the past 10 years.",
                            f"最新值 {v:.2f} {c['unit']}，处于近10年 {pct:.0f} 分位。"))
        elif pct <= 10:
            out.append(_sig("watch", sid, f"{c['name_en']} at 10Y low end", f"{c['name_zh']}处于10年低位区间",
                            f"Latest {v:.2f} {c['unit']} is in the {pct:.0f}th percentile of the past 10 years.",
                            f"最新值 {v:.2f} {c['unit']}，处于近10年 {pct:.0f} 分位。"))

    sahm = last("SAHMREALTIME")
    if sahm is not None:
        if sahm >= thr("SAHMREALTIME", "alert", 0.5):
            out.append(_sig("alert", "SAHMREALTIME", "Sahm Rule triggered", "萨姆规则已触发",
                            f"Sahm indicator at {sahm:.2f}pp (>= 0.50).", f"萨姆指标 {sahm:.2f}pp（>= 0.50）。"))
        elif sahm >= thr("SAHMREALTIME", "watch", 0.35):
            out.append(_sig("watch", "SAHMREALTIME", "Sahm Rule approaching trigger", "萨姆规则逼近触发线",
                            f"Sahm indicator at {sahm:.2f}pp (watch >= 0.35).", f"萨姆指标 {sahm:.2f}pp（关注线 0.35）。"))

    for sid, nm_en, nm_zh in (("T10Y2Y", "10Y-2Y", "10Y-2Y"), ("T10Y3M", "10Y-3M", "10Y-3M")):
        v = last(sid)
        if v is not None and v < 0:
            out.append(_sig("watch", sid, f"{nm_en} curve inverted", f"{nm_zh} 曲线倒挂",
                            f"Spread at {v:.2f}%.", f"利差 {v:.2f}%。"))

    hy = last("BAMLH0A0HYM2")
    if hy is not None:
        if hy >= thr("BAMLH0A0HYM2", "alert", 6.0):
            out.append(_sig("alert", "BAMLH0A0HYM2", "High-yield spreads in stress zone", "高收益债利差进入压力区",
                            f"HY OAS at {hy:.2f}%.", f"高收益债 OAS {hy:.2f}%。"))
        elif hy >= thr("BAMLH0A0HYM2", "watch", 4.5):
            out.append(_sig("watch", "BAMLH0A0HYM2", "High-yield spreads widening", "高收益债利差走阔",
                            f"HY OAS at {hy:.2f}% (>= 4.5%).", f"高收益债 OAS {hy:.2f}%（>= 4.5%）。"))

    gap = last("POLICY_GAP")
    if gap is not None:
        lim = thr("POLICY_GAP", "watch", 50)
        if gap > lim:
            out.append(_sig("watch", "POLICY_GAP", "Market pricing hikes ahead of the Fed", "市场定价领先于加息",
                            f"2Y minus fed funds at {gap:.0f}bp.", f"2Y 减联邦基金利率 {gap:.0f}bp。"))
        elif gap < -lim:
            out.append(_sig("info", "POLICY_GAP", "Market pricing cuts ahead of the Fed", "市场抢跑定价降息",
                            f"2Y minus fed funds at {gap:.0f}bp.", f"2Y 减联邦基金利率 {gap:.0f}bp。"))

    wf = (liquidity.get("waterfall") or {}).get("1W")
    if wf and abs(wf["net"]) >= 50:
        word_en, word_zh = ("drained", "抽走") if wf["net"] < 0 else ("added", "注入")
        out.append(_sig("watch", "NET_LIQUIDITY", f"Net liquidity {word_en} ${abs(wf['net']):.0f}B in a week",
                        f"净流动性一周{word_zh} {abs(wf['net']):.0f}B 美元",
                        f"Fed assets {wf['walcl']:+.0f}B, TGA {wf['tga']:+.0f}B, RRP {wf['rrp']:+.0f}B.",
                        f"美联储资产 {wf['walcl']:+.0f}B，TGA {wf['tga']:+.0f}B，RRP {wf['rrp']:+.0f}B。"))

    order = {"alert": 0, "watch": 1, "info": 2}
    out.sort(key=lambda x: order[x["severity"]])
    return out


def write_weekly(root: Path, asof: str, regime: dict, signals: list, cards: list, liquidity: dict) -> Path:
    d = date.fromisoformat(asof)
    iso = d.isocalendar()
    week = f"{iso[0]}-W{iso[1]:02d}"
    path = root / "reports" / "weekly" / f"{week}.md"
    path.parent.mkdir(parents=True, exist_ok=True)

    def sig_lines(lang):
        if not signals:
            return ["- None / 无" if lang == "en" else "- 无"]
        return [f"- **[{s['severity'].upper()}]** {s['title_' + lang]}: {s['detail_' + lang]}" for s in signals]

    rows_en = ["| Indicator | Latest | Date | 10Y pct |", "|---|---|---|---|"]
    rows_zh = ["| 指标 | 最新值 | 日期 | 10年分位 |", "|---|---|---|---|"]
    for c in cards:
        pct = "-" if c["percentile_10y"] is None else f"{c['percentile_10y']:.0f}"
        rows_en.append(f"| {c['name_en']} | {c['latest']} {c['unit']} | {c['date']} | {pct} |")
        rows_zh.append(f"| {c['name_zh']} | {c['latest']} {c['unit']} | {c['date']} | {pct} |")

    wf = (liquidity.get("waterfall") or {}).get("1W", {})
    liq_en = (f"Net liquidity ${liquidity['sankey']['net']:,.0f}B; 1W change {wf.get('net', 0):+.0f}B "
              f"(Fed assets {wf.get('walcl', 0):+.0f}, TGA {wf.get('tga', 0):+.0f}, RRP {wf.get('rrp', 0):+.0f}).")
    liq_zh = (f"净流动性 {liquidity['sankey']['net']:,.0f}B 美元；近一周变动 {wf.get('net', 0):+.0f}B"
              f"（美联储资产 {wf.get('walcl', 0):+.0f}，TGA {wf.get('tga', 0):+.0f}，RRP {wf.get('rrp', 0):+.0f}）。")

    md = f"""---
title: Weekly Macro Digest {week}
date: {asof}
week: {week}
regime_en: {regime['label_en']}
regime_zh: {regime['label_zh']}
alert_count: {len(signals)}
kind: weekly
---

# Weekly Macro Digest {week} / 宏观周报 {week}

_Data as of {asof}. Auto-generated by the pipeline. / 数据截至 {asof}，由数据管道自动生成。_

## English

**Regime:** {regime['label_en']} - {regime['explain_en']}

### Signals
{chr(10).join(sig_lines('en'))}

### Liquidity
{liq_en}

### Key readings
{chr(10).join(rows_en)}

## 中文

**宏观状态：** {regime['label_zh']} - {regime['explain_zh']}

### 信号
{chr(10).join(sig_lines('zh'))}

### 流动性
{liq_zh}

### 关键读数
{chr(10).join(rows_zh)}
"""
    footer = "\n_Narrative commentary drafted with Grok. Figures are generated by the rule-based pipeline. / 叙述性解读由 Grok 起草。数据由规则引擎生成。_\n"
    preserved = ""
    if path.exists():
        m = re.search(r"\n(## Grok commentary.*)", path.read_text(encoding="utf-8"), re.S)
        if m:
            preserved = "\n" + m.group(1).strip() + "\n"
    if preserved:
        md += preserved
        if "_Narrative commentary drafted with Grok" not in preserved:
            md += footer
    else:
        md += footer
    path.write_text(md, encoding="utf-8")
    return path


def _parse_md(path: Path) -> dict:
    text = path.read_text(encoding="utf-8")
    meta, body = {}, text
    m = re.match(r"^---\s*\n(.*?)\n---\s*\n(.*)$", text, re.S)
    if m:
        for line in m.group(1).splitlines():
            if ":" in line:
                k, v = line.split(":", 1)
                meta[k.strip()] = v.strip()
        body = m.group(2)
    return {"meta": meta, "body": body}


def compile_reports(root: Path) -> list:
    items = []
    for kind, sub in (("weekly", "weekly"), ("note", "notes")):
        folder = root / "reports" / sub
        if not folder.exists():
            continue
        for p in sorted(folder.glob("*.md")):
            if p.name.lower() == "readme.md":
                continue
            parsed = _parse_md(p)
            m = parsed["meta"]
            items.append({
                "id": f"{sub}/{p.stem}",
                "kind": m.get("kind", kind),
                "title": m.get("title", p.stem),
                "date": m.get("date", date.fromtimestamp(p.stat().st_mtime).isoformat()),
                "regime_en": m.get("regime_en"), "regime_zh": m.get("regime_zh"),
                "alert_count": int(m["alert_count"]) if m.get("alert_count", "").isdigit() else None,
                "body": parsed["body"],
            })
    items.sort(key=lambda x: x["date"], reverse=True)
    return items


NOTES_README = """# Research notes

Drop your own Markdown notes in this folder and they will appear in the **Research Digest** page after the next build.

Optional front matter:

```
---
title: My note title
date: 2026-01-15
---
```

Weekly digests are generated automatically into `reports/weekly/`.
"""


def ensure_notes_readme(root: Path):
    p = root / "reports" / "notes" / "README.md"
    if not p.exists():
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(NOTES_README, encoding="utf-8")


def dump(path: Path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
