import { useMemo } from 'react'
import { useApp } from '../AppContext'
import EChart, { axisStyle, baseOption, PALETTE, useChartTheme } from '../components/EChart'
import { Loading, Panel } from '../components/ui'
import { cutRange, fmt, type DualTrack, type SeriesFile, type Track, type TrackItem } from '../lib/data'
import { useData } from '../lib/useData'
import type { Key } from '../i18n/translations'

const BADGE_COLOR: Record<string, string> = {
  aligned: '#34d399', market_ahead: '#22d3ee', market_behind: '#fbbf24',
  divergence: '#fb7185', stress_divergence: '#fb7185',
}

function Pill({ item, color }: { item: TrackItem; color: string }) {
  const { pick, openMetric } = useApp()
  return (
    <button onClick={() => openMetric(item.id)} className="rounded-md border border-line px-2 py-1 text-left hover:border-accent">
      <div className="text-[10px] text-muted">{pick(item, 'name')}</div>
      <div className="text-sm font-semibold" style={{ color }}>{fmt(item.latest)} <span className="text-[10px] font-normal text-muted">{item.unit}</span></div>
    </button>
  )
}

function TrackCard({ track }: { track: Track }) {
  const { t, pick, range } = useApp()
  const c = useChartTheme()
  const o = useData<SeriesFile>(`series/${track.primary.official}.json`)
  const m = useData<SeriesFile>(`series/${track.primary.market}.json`)

  const option = useMemo(() => {
    if (!o.data || !m.data) return null
    return {
      ...baseOption(c),
      grid: { left: 48, right: 48, top: 30, bottom: 24 },
      xAxis: { type: 'time', ...axisStyle(c) },
      yAxis: [
        { type: 'value', scale: true, ...axisStyle(c), axisLabel: { color: PALETTE[0] } },
        { type: 'value', scale: true, ...axisStyle(c), splitLine: { show: false }, axisLabel: { color: PALETTE[2] } },
      ],
      series: [
        { name: pick(o.data, 'name'), type: 'line', showSymbol: false, data: cutRange(o.data.data, range), lineStyle: { width: 1.8, color: PALETTE[0] }, itemStyle: { color: PALETTE[0] } },
        { name: pick(m.data, 'name'), type: 'line', yAxisIndex: 1, showSymbol: false, data: cutRange(m.data.data, range), lineStyle: { width: 1.4, color: PALETTE[2] }, itemStyle: { color: PALETTE[2] } },
      ],
    }
  }, [o.data, m.data, range, c.dark, pick])

  const color = BADGE_COLOR[track.badge] ?? '#94a3b8'
  return (
    <Panel
      title={pick(track, 'name')}
      right={<span className="rounded-full px-2.5 py-0.5 text-xs font-medium" style={{ background: color + '26', color }}>{t(`badge.${track.badge}` as Key)}</span>}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <div className="mb-1 text-[11px] uppercase tracking-wide" style={{ color: PALETTE[0] }}>{t('dt.official')}</div>
          <div className="flex flex-wrap gap-1.5">{track.official.map((i) => <Pill key={i.id} item={i} color={PALETTE[0]} />)}</div>
        </div>
        <div>
          <div className="mb-1 text-[11px] uppercase tracking-wide" style={{ color: PALETTE[2] }}>{t('dt.market')}</div>
          <div className="flex flex-wrap gap-1.5">{track.market.map((i) => <Pill key={i.id} item={i} color={PALETTE[2]} />)}</div>
        </div>
      </div>
      <p className="mt-3 text-xs text-muted">{pick(track, 'comment')}</p>
      {option ? <EChart option={option} height={240} /> : <Loading error={o.error || m.error} />}
    </Panel>
  )
}

export default function DualTrackPage() {
  const { t, pick, range } = useApp()
  const c = useChartTheme()
  const { data, error } = useData<DualTrack>('dual_track.json')
  const gap = useData<SeriesFile>('series/POLICY_GAP.json')

  const curve = useMemo(() => {
    if (!data) return null
    const yc = data.yield_curve
    const keys = ['latest', '1m_ago', '1y_ago', '2y_ago'] as const
    return {
      ...baseOption(c),
      tooltip: { ...baseOption(c).tooltip, valueFormatter: (v: number) => (v == null ? '–' : v.toFixed(2) + '%') },
      grid: { left: 44, right: 16, top: 34, bottom: 24 },
      xAxis: { type: 'category', data: yc.tenors, ...axisStyle(c) },
      yAxis: { type: 'value', scale: true, ...axisStyle(c), axisLabel: { color: c.text, formatter: '{value}%' } },
      series: keys.map((k, i) => ({
        name: `${t(`curve.${k}` as Key)} (${yc[k].date})`, type: 'line', data: yc[k].values, connectNulls: true,
        symbolSize: 5, lineStyle: { width: i === 0 ? 2.6 : 1.4, type: i === 0 ? 'solid' : 'dashed', color: PALETTE[i] },
        itemStyle: { color: PALETTE[i] },
      })),
    }
  }, [data, c.dark, t])

  const gapOpt = useMemo(() => {
    if (!gap.data) return null
    return {
      ...baseOption(c),
      legend: undefined,
      grid: { left: 48, right: 16, top: 16, bottom: 24 },
      xAxis: { type: 'time', ...axisStyle(c) },
      yAxis: { type: 'value', ...axisStyle(c) },
      series: [{
        type: 'line', showSymbol: false, data: cutRange(gap.data.data, range),
        lineStyle: { width: 1.5, color: PALETTE[1] }, areaStyle: { color: PALETTE[1], opacity: 0.12 },
        markLine: { silent: true, symbol: 'none', lineStyle: { color: c.text, opacity: 0.6 }, data: [{ yAxis: 0 }], label: { show: false } },
      }],
    }
  }, [gap.data, range, c.dark])

  if (!data) return <Loading error={error} />
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-base font-semibold">{t('dt.title')}</h1>
        <p className="text-xs text-muted">{t('dt.sub')}</p>
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        {data.tracks.map((tr) => <TrackCard key={tr.id} track={tr} />)}
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title={t('dt.curve')}>{curve && <EChart option={curve} height={320} />}</Panel>
        <Panel title={t('dt.gap')}>{gapOpt ? <EChart option={gapOpt} height={320} /> : <Loading error={gap.error} />}</Panel>
      </div>
    </div>
  )
}
