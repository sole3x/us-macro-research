import { useMemo } from 'react'
import { X } from 'lucide-react'
import { useApp } from '../AppContext'
import EChart, { axisStyle, baseOption, useChartTheme } from './EChart'
import { cutRange, fmt, type SeriesFile } from '../lib/data'
import { useData } from '../lib/useData'
import { Loading } from './ui'

export default function MetricDrawer() {
  const { metricId, openMetric, t, pick, range, meta } = useApp()
  const { data, error } = useData<SeriesFile>(metricId ? `series/${metricId}.json` : null)
  const c = useChartTheme()

  const option = useMemo(() => {
    if (!data) return {}
    const pts = cutRange(data.data, range)
    const lines = [
      ['p10', data.band.p10], ['median', data.band.median], ['p90', data.band.p90],
    ].filter((x) => x[1] !== undefined && x[1] !== null)
    return {
      ...baseOption(c),
      legend: undefined,
      grid: { left: 52, right: 16, top: 16, bottom: 28 },
      xAxis: { type: 'time', ...axisStyle(c) },
      yAxis: { type: 'value', scale: true, ...axisStyle(c) },
      series: [{
        type: 'line', showSymbol: false, data: pts, lineStyle: { width: 1.6, color: '#22d3ee' },
        markLine: {
          silent: true, symbol: 'none',
          lineStyle: { type: 'dashed', color: c.text, opacity: 0.6 },
          label: { color: c.text, position: 'insideEndTop', formatter: (p: any) => p.name },
          data: lines.map(([n, v]) => ({ name: String(n), yAxis: v as number })),
        },
      }],
    }
  }, [data, range, c.dark])

  if (!metricId) return null

  const chip = (id: string) => {
    const m = meta?.series.find((s) => s.id === id)
    return (
      <button key={id} onClick={() => openMetric(id)}
        className="rounded-full border border-line px-2.5 py-1 text-xs hover:border-accent hover:text-accent">
        {m ? pick(m, 'name') : id}
      </button>
    )
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-black/50" onClick={() => openMetric(null)} />
      <aside className="relative h-full w-full max-w-xl overflow-y-auto border-l border-line bg-card p-5 shadow-2xl">
        <button className="absolute right-4 top-4 text-muted hover:text-fg" onClick={() => openMetric(null)} aria-label={t('common.close')}>
          <X size={18} />
        </button>
        {!data ? <Loading error={error} /> : (
          <>
            <h2 className="pr-8 text-lg font-semibold">{pick(data, 'name')}</h2>
            <div className="mt-1 text-2xl font-bold">
              {fmt(data.data[data.data.length - 1]?.[1])} <span className="text-sm font-normal text-muted">{data.unit}</span>
            </div>
            <div className="text-xs text-muted">{data.data[data.data.length - 1]?.[0]}</div>
            <div className="mt-4"><EChart option={option} height={280} /></div>
            <div className="text-[11px] text-muted">{t('common.band')}: {fmt(data.band.p10)} / {fmt(data.band.median)} / {fmt(data.band.p90)}</div>
            {pick(data, 'description') && <p className="mt-4 text-sm leading-relaxed">{pick(data, 'description')}</p>}
            {pick(data, 'formula') && (
              <div className="mt-3 rounded-md border border-line bg-bg/50 p-3 text-xs">
                <span className="text-muted">{t('common.formula')}: </span>{pick(data, 'formula')}
              </div>
            )}
            {data.upstream_ids.length > 0 && (
              <div className="mt-4"><div className="mb-1.5 text-xs text-muted">{t('common.upstream')}</div>
                <div className="flex flex-wrap gap-2">{data.upstream_ids.map(chip)}</div></div>
            )}
            {data.downstream_ids.length > 0 && (
              <div className="mt-4"><div className="mb-1.5 text-xs text-muted">{t('common.downstream')}</div>
                <div className="flex flex-wrap gap-2">{data.downstream_ids.map(chip)}</div></div>
            )}
          </>
        )}
      </aside>
    </div>
  )
}
