export type Pt = [string, number]

const cache = new Map<string, Promise<unknown>>()

export function fetchData<T>(path: string): Promise<T> {
  if (!cache.has(path)) {
    const p = fetch(`${import.meta.env.BASE_URL}data/${path}`).then((r) => {
      if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`)
      return r.json()
    })
    p.catch(() => cache.delete(path))
    cache.set(path, p)
  }
  return cache.get(path) as Promise<T>
}

export type Range = '1Y' | '3Y' | '5Y' | '10Y' | 'MAX'
export const RANGES: Range[] = ['1Y', '3Y', '5Y', '10Y', 'MAX']

export function rangeStart(lastDate: string, range: Range): string {
  if (range === 'MAX') return '0000-00-00'
  const years = parseInt(range)
  const d = new Date(lastDate + 'T00:00:00Z')
  d.setUTCFullYear(d.getUTCFullYear() - years)
  return d.toISOString().slice(0, 10)
}

export function cutRange(data: Pt[], range: Range): Pt[] {
  if (!data.length) return data
  const s = rangeStart(data[data.length - 1][0], range)
  return data.filter((p) => p[0] >= s)
}

export function fmt(v: number | null | undefined, unit = ''): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '–'
  const a = Math.abs(v)
  const nd = a >= 1000 ? 0 : a >= 100 ? 1 : 2
  const s = v.toLocaleString('en-US', { minimumFractionDigits: nd, maximumFractionDigits: nd })
  return unit ? `${s} ${unit}` : s
}

export function fmtDelta(v: number | null | undefined): string {
  if (v === null || v === undefined) return '–'
  const s = fmt(Math.abs(v))
  return `${v >= 0 ? '+' : '-'}${s}`
}

export function pearson(x: number[], y: number[]): number | null {
  const n = x.length
  if (n < 20) return null
  const mx = x.reduce((a, b) => a + b, 0) / n
  const my = y.reduce((a, b) => a + b, 0) / n
  let sxy = 0, sxx = 0, syy = 0
  for (let i = 0; i < n; i++) {
    const dx = x[i] - mx, dy = y[i] - my
    sxy += dx * dy; sxx += dx * dx; syy += dy * dy
  }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : null
}

// ---- data shapes
export interface Card {
  id: string; name_en: string; name_zh: string; unit: string
  latest: number; date: string; delta: number | null; delta_label: string
  percentile_10y: number | null; status: 'normal' | 'watch' | 'alert'
  sparkline: number[]; description_en: string; description_zh: string
  formula_en: string; formula_zh: string
  upstream_ids: string[]; downstream_ids: string[]
}
export interface Stage { id: string; name_en: string; name_zh: string; cards: Card[] }
export interface Regime {
  key: string; label_en: string; label_zh: string; explain_en: string; explain_zh: string
  scores: { growth: number; inflation: number; liquidity: number; financial_conditions: number }
}
export interface CausalMap { stages: Stage[]; edges: string[][]; regime: Regime }
export interface Meta {
  updated: string; asof: string; regime: Regime; alert_count: number
  series: { id: string; name_en: string; name_zh: string; unit: string; stage: string }[]
}
export interface SeriesFile {
  id: string; name_en: string; name_zh: string; unit: string
  description_en: string; description_zh: string; formula_en: string; formula_zh: string
  upstream_ids: string[]; downstream_ids: string[]
  band: { p10?: number; median?: number; p90?: number }
  data: Pt[]
}
export interface TrackItem { id: string; name_en: string; name_zh: string; unit: string; latest: number; date: string; chg_3m: number | null }
export interface Track {
  id: string; name_en: string; name_zh: string
  official: TrackItem[]; market: TrackItem[]
  primary: { official: string; market: string }
  badge: string; comment_en: string; comment_zh: string
}
export interface DualTrack {
  tracks: Track[]
  yield_curve: { tenors: string[]; latest: { date: string; values: (number | null)[] }; '1m_ago': { date: string; values: (number | null)[] }; '1y_ago': { date: string; values: (number | null)[] }; '2y_ago': { date: string; values: (number | null)[] } }
}
export interface Kpi { latest: number; date: string; chg_1w: number | null; chg_1m: number | null }
export interface Liquidity {
  asof: string; tga_latest_date: string; dates: string[]
  walcl: (number | null)[]; tga: (number | null)[]; rrp: (number | null)[]; reserves: (number | null)[]; net: (number | null)[]
  assets: Record<string, (number | null)[]>
  kpis: Record<string, Kpi>
  sankey: { walcl: number; tga: number; rrp: number; net: number; reserves: number; other: number }
  waterfall: Record<string, { from: string; to: string; walcl: number; tga: number; rrp: number; net: number }>
}
export interface Signal {
  severity: 'alert' | 'watch' | 'info'; metric_id: string
  title_en: string; title_zh: string; detail_en: string; detail_zh: string
}
export interface Report {
  id: string; kind: string; title: string; date: string
  regime_en: string | null; regime_zh: string | null; alert_count: number | null; body: string
}
