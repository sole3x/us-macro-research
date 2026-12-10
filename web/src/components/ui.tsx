import type { ReactNode } from 'react'
import { useApp } from '../AppContext'
import type { Card as CardData } from '../lib/data'
import { fmt, fmtDelta } from '../lib/data'

export function Panel({ title, sub, right, children, className = '' }: {
  title?: ReactNode; sub?: ReactNode; right?: ReactNode; children: ReactNode; className?: string
}) {
  return (
    <section className={`rounded-xl border border-line bg-card p-4 ${className}`}>
      {(title || right) && (
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            {title && <h2 className="text-sm font-semibold tracking-wide">{title}</h2>}
            {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
          </div>
          {right}
        </div>
      )}
      {children}
    </section>
  )
}

export function Loading({ error }: { error?: boolean }) {
  const { t } = useApp()
  return <div className="p-8 text-center text-sm text-muted">{error ? t('common.error') : t('common.loading')}</div>
}

export const STATUS_COLOR = { normal: '#34d399', watch: '#fbbf24', alert: '#fb7185' } as const

export function Spark({ values, color }: { values: number[]; color: string }) {
  if (values.length < 2) return null
  const min = Math.min(...values), max = Math.max(...values)
  const span = max - min || 1
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 100},${28 - ((v - min) / span) * 26 - 1}`).join(' ')
  return (
    <svg viewBox="0 0 100 28" preserveAspectRatio="none" className="h-7 w-full">
      <polyline points={pts} fill="none" stroke={color} strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

export function MetricCard({ card }: { card: CardData }) {
  const { pick, openMetric, t } = useApp()
  const color = STATUS_COLOR[card.status]
  const pct = card.percentile_10y
  const up = (card.delta ?? 0) >= 0
  return (
    <button
      onClick={() => openMetric(card.id)}
      className="w-full cursor-pointer rounded-lg border border-line bg-bg/40 p-3 text-left transition hover:border-accent"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs text-muted">{pick(card, 'name')}</span>
        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />
      </div>
      <div className="mt-1 flex items-baseline gap-1.5">
        <span className="text-xl font-semibold">{fmt(card.latest)}</span>
        <span className="text-xs text-muted">{card.unit}</span>
      </div>
      <div className="text-xs" style={{ color: up ? '#34d399' : '#fb7185' }}>
        {fmtDelta(card.delta)} <span className="text-muted">{t(`delta.${card.delta_label}` as 'delta.1M')}</span>
      </div>
      <Spark values={card.sparkline} color={color} />
      <div className="mt-1 flex items-center gap-2" title={t('common.pct')}>
        <div className="h-1 flex-1 rounded bg-line">
          <div className="h-1 rounded" style={{ width: `${pct ?? 0}%`, background: pct === null ? 'transparent' : color }} />
        </div>
        <span className="w-8 text-right text-[10px] text-muted">{pct === null ? '–' : `P${Math.round(pct)}`}</span>
      </div>
    </button>
  )
}
