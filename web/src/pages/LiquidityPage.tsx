import { useMemo, useState } from 'react'
import { useApp } from '../AppContext'
import EChart, { axisStyle, baseOption, PALETTE, useChartTheme } from '../components/EChart'
import { Loading, Panel } from '../components/ui'
import { fmt, fmtDelta, pearson, rangeStart, type Liquidity } from '../lib/data'
import { useData } from '../lib/useData'
import type { Key } from '../i18n/translations'

const KPIS: { id: string; key: Key; field: keyof Liquidity['sankey'] }[] = [
  { id: 'WALCL', key: 'lq.walcl', field: 'walcl' },
  { id: 'TGA_DAILY', key: 'lq.tga', field: 'tga' },
  { id: 'RRPONTSYD', key: 'lq.rrp', field: 'rrp' },
  { id: 'NET_LIQUIDITY', key: 'lq.net', field: 'net' },
  { id: 'WRESBAL', key: 'lq.res', field: 'reserves' },
]
const ASSETS = ['SP500', 'NDX', 'GOLD', 'BTC'] as const

export default function LiquidityPage() {
  const { t, range, openMetric } = useApp()
  const c = useChartTheme()
  const { data, error } = useData<Liquidity>('liquidity.json')
  const [wfRange, setWfRange] = useState<'1W' | '1M' | '3M'>('1M')
  const [asset, setAsset] = useState<(typeof ASSETS)[number]>('SP500')
  const [lag, setLag] = useState(0)

  const sankey = useMemo(() => {
    if (!data) return null
    const s = data.sankey
    const names = { fed: t('lq.fedtotal'), net: t('lq.net'), tga: 'TGA', rrp: 'RRP', res: t('lq.res'), oth: t('lq.other') }
    const nodeColors: Record<string, string> = { fed: PALETTE[0], net: PALETTE[3], tga: PALETTE[4], rrp: PALETTE[2], res: PALETTE[1], oth: '#64748b' }
    return {
      backgroundColor: 'transparent', animation: false,
      tooltip: { trigger: 'item', backgroundColor: c.tipBg, borderColor: c.grid, textStyle: { color: c.fg, fontSize: 12 }, valueFormatter: (v: number) => `$${fmt(v)}B` },
      series: [{
        type: 'sankey', left: 10, right: 140, top: 10, bottom: 10, nodeGap: 14, nodeWidth: 14,
        emphasis: { focus: 'adjacency' },
        lineStyle: { color: 'gradient', opacity: 0.35, curveness: 0.5 },
        label: { color: c.fg, fontSize: 11, formatter: (p: any) => `${p.name}\n$${fmt(p.value)}B` },
        data: (Object.keys(names) as (keyof typeof names)[]).map((k) => ({ name: names[k], itemStyle: { color: nodeColors[k] } })),
        links: [
          { source: names.fed, target: names.net, value: s.net },
          { source: names.fed, target: names.tga, value: s.tga },
          { source: names.fed, target: names.rrp, value: Math.max(s.rrp, 1) },
          { source: names.net, target: names.res, value: s.reserves },
          { source: names.net, target: names.oth, value: s.other },
        ],
      }],
    }
  }, [data, c.dark, t])

  const waterfall = useMemo(() => {
    const w = data?.waterfall[wfRange]
    if (!w) return null
    const items = [
      { name: t('lq.fed'), v: w.walcl }, { name: 'TGA', v: w.tga }, { name: 'RRP', v: w.rrp },
    ]
    let cum = 0
    const bars = items.map((it, i) => {
      const s = cum; cum += it.v
      return { value: [i, s, cum, it.v], itemStyle: { color: it.v >= 0 ? PALETTE[3] : PALETTE[4] } }
    })
    bars.push({ value: [3, 0, w.net, w.net], itemStyle: { color: PALETTE[0] } })
    const cats = [...items.map((i) => i.name), t('lq.net')]
    return {
      ...baseOption(c), legend: undefined,
      tooltip: { trigger: 'item', backgroundColor: c.tipBg, borderColor: c.grid, textStyle: { color: c.fg, fontSize: 12 },
        formatter: (p: any) => `${cats[p.value[0]]}: ${fmtDelta(p.value[3])} $B` },
      grid: { left: 52, right: 16, top: 24, bottom: 28 },
      xAxis: { type: 'category', data: cats, ...axisStyle(c) },
      yAxis: { type: 'value', ...axisStyle(c), axisLabel: { color: c.text, formatter: '{value}' }, name: '$B', nameTextStyle: { color: c.text } },
      series: [{
        type: 'custom', data: bars,
        renderItem: (_: any, api: any) => {
          const x = api.value(0), p1 = api.coord([x, api.value(1)]), p2 = api.coord([x, api.value(2)])
          const w = api.size([1, 0])[0] * 0.45
          return { type: 'rect', shape: { x: p1[0] - w / 2, y: Math.min(p1[1], p2[1]), width: w, height: Math.max(2, Math.abs(p2[1] - p1[1])) }, style: api.style() }
        },
        label: { show: true, position: 'top', color: c.fg, formatter: (p: any) => fmtDelta(p.value[3]) },
      }],
    }
  }, [data, wfRange, c.dark, t])

  const overlay = useMemo(() => {
    if (!data) return null
    const n = data.dates.length
    const start = rangeStart(data.dates[n - 1], range)
    const a = data.assets[asset]
    const netS: [string, number][] = [], asS: [string, number][] = []
    const xs: number[] = [], ys: number[] = []
    for (let j = 0; j < n; j++) {
      if (data.dates[j] < start) continue
      const src = j - lag
      const nv = src >= 0 && src < n ? data.net[src] : null
      if (nv !== null) netS.push([data.dates[j], nv])
      const av = a?.[j]
      if (av !== null && av !== undefined) asS.push([data.dates[j], av])
      if (nv !== null && av !== null && av !== undefined) { xs.push(nv); ys.push(av) }
    }
    const r = pearson(xs, ys)
    const opt = {
      ...baseOption(c),
      grid: { left: 56, right: 56, top: 34, bottom: 24 },
      xAxis: { type: 'time', ...axisStyle(c) },
      yAxis: [
        { type: 'value', scale: true, ...axisStyle(c), axisLabel: { color: PALETTE[0] } },
        { type: 'value', scale: true, ...axisStyle(c), splitLine: { show: false }, axisLabel: { color: PALETTE[2] } },
      ],
      series: [
        { name: `${t('lq.net')} ($B)`, type: 'line', showSymbol: false, data: netS, lineStyle: { width: 1.8, color: PALETTE[0] }, itemStyle: { color: PALETTE[0] } },
        { name: t(`asset.${asset}` as Key), type: 'line', yAxisIndex: 1, showSymbol: false, data: asS, lineStyle: { width: 1.4, color: PALETTE[2] }, itemStyle: { color: PALETTE[2] } },
      ],
    }
    return { opt, r }
  }, [data, asset, lag, range, c.dark, t])

  if (!data) return <Loading error={error} />
  const tabBtn = (active: boolean) => `px-2.5 py-1 text-xs ${active ? 'bg-accent/20 text-accent' : 'text-muted hover:text-fg'}`

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-base font-semibold">{t('lq.title')}</h1>
        <p className="text-xs text-muted">{t('lq.sub')}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {KPIS.map((k) => {
          const kp = data.kpis[k.id]
          return (
            <button key={k.id} onClick={() => openMetric(k.id)}
              className="rounded-xl border border-line bg-card p-3 text-left hover:border-accent">
              <div className="text-xs text-muted">{t(k.key)}</div>
              <div className="mt-1 text-xl font-semibold">${fmt(kp.latest)}<span className="text-xs font-normal text-muted">B</span></div>
              <div className="mt-1 flex gap-3 text-[11px]">
                <span style={{ color: (kp.chg_1w ?? 0) >= 0 ? '#34d399' : '#fb7185' }}>{t('lq.1w')} {fmtDelta(kp.chg_1w)}</span>
                <span style={{ color: (kp.chg_1m ?? 0) >= 0 ? '#34d399' : '#fb7185' }}>{t('lq.1m')} {fmtDelta(kp.chg_1m)}</span>
              </div>
              <div className="mt-1 text-[10px] text-muted">{kp.date}</div>
            </button>
          )
        })}
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title={t('lq.sankey')}>{sankey && <EChart option={sankey} height={320} />}</Panel>
        <Panel title={t('lq.waterfall')} sub={data.waterfall[wfRange] ? `${data.waterfall[wfRange].from} → ${data.waterfall[wfRange].to}` : ''}
          right={<div className="flex overflow-hidden rounded-md border border-line">
            {(['1W', '1M', '3M'] as const).map((r) => <button key={r} className={tabBtn(wfRange === r)} onClick={() => setWfRange(r)}>{r}</button>)}
          </div>}>
          {waterfall && <EChart option={waterfall} height={320} />}
        </Panel>
      </div>

      <Panel title={t('lq.overlay')}
        right={<div className="flex overflow-hidden rounded-md border border-line">
          {ASSETS.map((a) => <button key={a} className={tabBtn(asset === a)} onClick={() => setAsset(a)}>{t(`asset.${a}` as Key)}</button>)}
        </div>}>
        <div className="mb-2 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
          <label className="flex items-center gap-2">
            <span className="text-muted">{t('lq.lag')}</span>
            <input type="range" min={-30} max={60} value={lag} onChange={(e) => setLag(parseInt(e.target.value))} />
            <span className="w-24 font-medium">{lag} {t('lq.days')}</span>
          </label>
          <span><span className="text-muted">{t('lq.corr')}: </span>
            <span className="text-sm font-semibold text-accent">{overlay?.r == null ? '–' : overlay.r.toFixed(3)}</span></span>
        </div>
        {overlay && <EChart option={overlay.opt} height={360} />}
        <p className="mt-1 text-[11px] text-muted">{t('lq.corr.note')}</p>
      </Panel>
    </div>
  )
}
