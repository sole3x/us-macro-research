import { useMemo, useState } from 'react'
import { marked } from 'marked'
import { useApp } from '../AppContext'
import { Loading, Panel } from '../components/ui'
import type { Report, Signal } from '../lib/data'
import { useData } from '../lib/useData'
import type { Key } from '../i18n/translations'

const SEV_COLOR = { alert: '#fb7185', watch: '#fbbf24', info: '#22d3ee' } as const

export default function DigestPage() {
  const { t, pick, openMetric, lang } = useApp()
  const sig = useData<Signal[]>('signals.json')
  const rep = useData<Report[]>('reports.json')
  const [sel, setSel] = useState<string | null>(null)

  const current = useMemo(() => {
    if (!rep.data?.length) return null
    return rep.data.find((r) => r.id === sel) ?? rep.data[0]
  }, [rep.data, sel])

  const html = useMemo(() => {
    if (!current) return ''
    // Weekly digests carry both languages under "## English" / "## 中文", plus an optional "## Grok commentary" section.
    let body = current.body
    const iGrok = body.indexOf('## Grok commentary')
    const mainPart = iGrok >= 0 ? body.slice(0, iGrok) : body
    const grokPart = iGrok >= 0 ? body.slice(iGrok) : ''

    const iEn = mainPart.indexOf('## English'), iZh = mainPart.indexOf('## 中文')
    if (current.kind === 'weekly' && iEn >= 0 && iZh > iEn) {
      body = lang === 'en'
        ? mainPart.slice(iEn + '## English'.length, iZh).trim()
        : mainPart.slice(iZh + '## 中文'.length).trim()
      if (grokPart) {
        const gEn = grokPart.indexOf('### English'), gZh = grokPart.indexOf('### 中文')
        if (gEn >= 0 && gZh > gEn) {
          const section = lang === 'en'
            ? `\n\n## Grok Commentary\n\n${grokPart.slice(gEn + '### English'.length, gZh).trim()}`
            : `\n\n## Grok 解读\n\n${grokPart.slice(gZh + '### 中文'.length).trim()}`
          body += section
        } else {
          body += `\n\n${grokPart.trim()}`
        }
      }
    }
    return marked.parse(body, { async: false }) as string
  }, [current, lang])

  if (sig.error || rep.error) return <Loading error />
  if (!sig.data || !rep.data) return <Loading />

  return (
    <div className="space-y-4">
      <h1 className="text-base font-semibold">{t('dg.title')}</h1>

      <Panel title={`${t('dg.signals')} (${sig.data.length})`}>
        {sig.data.length === 0 ? <p className="text-sm text-muted">{t('dg.nosignal')}</p> : (
          <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {sig.data.map((s, i) => (
              <button key={i} onClick={() => openMetric(s.metric_id)}
                className="rounded-lg border border-line bg-bg/40 p-3 text-left hover:border-accent"
                style={{ borderLeft: `3px solid ${SEV_COLOR[s.severity]}` }}>
                <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: SEV_COLOR[s.severity] }}>{t(`sev.${s.severity}` as Key)}</div>
                <div className="mt-0.5 text-sm font-medium">{pick(s, 'title')}</div>
                <div className="mt-0.5 text-xs text-muted">{pick(s, 'detail')}</div>
              </button>
            ))}
          </div>
        )}
      </Panel>

      <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
        <Panel title={t('dg.archive')} className="max-h-[70vh] overflow-y-auto">
          <ul className="space-y-1.5">
            {rep.data.map((r) => (
              <li key={r.id}>
                <button onClick={() => setSel(r.id)}
                  className={`w-full rounded-md border px-2.5 py-2 text-left text-sm ${current?.id === r.id ? 'border-accent bg-accent/10' : 'border-line hover:border-accent'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium">{r.title}</span>
                    <span className="shrink-0 rounded bg-line px-1.5 text-[10px] text-muted">{t(`kind.${r.kind === 'weekly' ? 'weekly' : 'note'}` as Key)}</span>
                  </div>
                  <div className="text-[11px] text-muted">{r.date}</div>
                </button>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel>
          {current ? <article className="prose-md text-sm" dangerouslySetInnerHTML={{ __html: html }} /> : <p className="text-sm text-muted">–</p>}
        </Panel>
      </div>
    </div>
  )
}
