# US Macro Research

An open-source, bilingual (EN / 中文) static dashboard for the U.S. macro economy. It goes beyond "FRED line charts" with three ideas:

1. **Causal transmission map + automated research digest** — five stages (Fiscal & Supply → Growth & Inflation → Fed & Policy → USD Liquidity → Credit & Assets), each indicator carries its 10-year percentile, formula and up/downstream links. A rule engine writes a weekly bilingual Markdown digest.
2. **Market pricing vs. official reality** — slow official data next to fast market pricing (growth, inflation, policy, labor & credit), with a transparent divergence badge, the full 1M–30Y Treasury curve and the 2Y–EFFR policy gap.
3. **USD liquidity plumbing** — `Net Liquidity = Fed Total Assets − TGA − RRP`, using the **daily** TGA from the Treasury Fiscal Data API; Sankey, attribution waterfall and a lead/lag overlay against S&P 500 / Nasdaq 100 / Gold / Bitcoin.

> 中文简介：一个面向公开分享的美国宏观研究看板——传导链总览 + 市场定价与官方现实对照 + 美元流动性水管图，数据由 GitHub Actions 每日自动更新，纯静态部署，可挂到 GitHub Pages 或个人网站。

## Architecture

```
FRED API ─┐
Treasury Fiscal Data ─┼─> pipeline/ (Python) ──> web/public/data/*.json ──> web/ (Vite + React + ECharts) ──> static site
Yahoo Finance ─┘            └──> reports/weekly/*.md
```

* `pipeline/` — fetchers, transforms (liquidity, dual-track, regime, digest). Series are registered in `pipeline/config/series.yaml`.
* `web/` — static front end. No backend; hash routing, so it works on any static host.
* `reports/` — auto-generated weekly digests plus your own notes in `reports/notes/`.
* `.github/workflows/` — daily data refresh and GitHub Pages deployment.

## Quick start

```bash
# 1. data pipeline (Python 3.11+)
python -m venv .venv
.venv/Scripts/activate          # Windows; use `source .venv/bin/activate` on macOS/Linux
pip install -r pipeline/requirements.txt
cp .env.example .env            # then put your free FRED key in .env
python pipeline/run_pipeline.py

# 2. web app (Node 20+)
cd web
npm install
npm run dev
```

Get a free FRED API key at <https://fred.stlouisfed.org/docs/api/api_key.html>. Never commit `.env`.

## Deploy

**GitHub Pages**: push to GitHub, add the repository secret `FRED_API_KEY`, and set *Settings → Pages → Source* to *GitHub Actions*. `update-data.yml` refreshes data on weekdays; `deploy-pages.yml` rebuilds the site on every push.

**Personal website**: build with a base path and copy `web/dist/` to your host.

```bash
cd web
VITE_BASE_PATH=/macro/ npm run build   # served at https://yoursite.com/macro/
```

The default base is `./`, so the build also works from any folder or subdomain.

## Data sources

| Source | Used for |
|---|---|
| FRED (St. Louis Fed) | Macro series, Treasury yields, Fed balance sheet, RRP, credit spreads |
| U.S. Treasury Fiscal Data API | Daily Treasury General Account (TGA) balance |
| Yahoo Finance | S&P 500, Nasdaq 100, gold, copper, DXY, Bitcoin |

Notes: ICE BofA series on FRED only cover roughly the last three years, so those indicators have no 10-year percentile. The regime label is a transparent rule-based heuristic, not a forecast. Nothing here is investment advice.

## Built with Grok

The weekly digest's narrative commentary is drafted or polished with Grok. The underlying signals, percentiles and liquidity figures are still produced by the rule-based pipeline from FRED, Treasury Fiscal Data and Yahoo Finance.

> 每周摘要中的叙述性解读由 Grok 起草或润色。信号、分位数和流动性数据仍由规则引擎根据上述数据源计算。

## License

MIT
