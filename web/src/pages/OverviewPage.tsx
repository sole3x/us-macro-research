import { ChevronRight, ChevronDown } from 'lucide-react'
import { useApp } from '../AppContext'
import { Loading, MetricCard, Panel } from '../components/ui'
import type { CausalMap } from '../lib/data'
import { useData } from '../lib/useData'
import type { Key } from '../i18n/translations'

const DIMS: { k: 'growth' | 'inflation' | 'liquidity' | 'financial_conditions'; key: Key }[] = [
  { k: 'growth', key: 'ov.growth' },
  { k: 'inflation', key: 'ov.inflation' },
  { k: 'liquidity', key: 'ov.liquidity' },
  { k: 'financial_conditions', key: 'ov.fin' },
]

function ScoreBar({ label, value }: { label: string; value: number }) {
  const w = Math.abs(value) * 50
  const color = value >= 0 ? '#34d399' : '#fb7185'
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs">
        <span className="text-muted">{label}</span>
        <span>{value >= 0 ? '+' : ''}{value.toFixed(2)}</span>
      </div>
      <div className="relative h-1.5 rounded bg-line">
        <div className="absolute left-1/2 top-0 h-1.5 w-px bg-muted" />
        <div className="absolute top-0 h-1.5 rounded"
          style={{ background: color, width: `${w}%`, left: value >= 0 ? '50%' : `${50 - w}%` }} />
      </div>
    </div>
  )
}

export default function OverviewPage() {
  const { t, pick } = useApp()
  const { data, error } = useData<CausalMap>('causal_map.json')
  if (!data) return <Loading error={error} />
  const r = data.regime
  return (
    <div className="space-y-4">
      <Panel>
        <div className="grid gap-4 md:grid-cols-[1.2fr_2fr]">
          <div>
            <div className="text-xs uppercase tracking-wider text-muted">{t('hdr.regime')}</div>
            <div className="mt-1 text-2xl font-bold text-accent">{pick(r, 'label')}</div>
            <p className="mt-1 text-sm text-muted">{pick(r, 'explain')}</p>
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-3 self-center">
            {DIMS.map((d) => <ScoreBar key={d.k} label={t(d.key)} value={r.scores[d.k]} />)}
          </div>
        </div>
      </Panel>

      <div>
        <h1 className="text-base font-semibold">{t('ov.title')}</h1>
        <p className="text-xs text-muted">{t('ov.sub')}</p>
      </div>

      <div className="flex flex-col items-stretch gap-2 lg:flex-row">
        {data.stages.map((st, i) => (
          <div key={st.id} className="flex flex-1 flex-col items-stretch gap-2 lg:flex-row lg:items-start">
            <div className="flex-1 space-y-2">
              <div className="rounded-lg border border-line bg-card px-3 py-2 text-sm font-semibold">
                <span className="mr-2 text-accent">{i + 1}</span>{pick(st, 'name')}
              </div>
              {st.cards.map((c) => <MetricCard key={c.id} card={c} />)}
            </div>
            {i < data.stages.length - 1 && (
              <div className="flex items-center justify-center self-stretch text-muted lg:pt-3 lg:self-start">
                <ChevronRight className="hidden lg:block" size={18} />
                <ChevronDown className="lg:hidden" size={18} />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
