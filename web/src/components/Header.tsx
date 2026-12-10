import { Moon, Sun } from 'lucide-react'
import { useApp } from '../AppContext'
import { RANGES } from '../lib/data'
import type { Key } from '../i18n/translations'

export const TABS: { id: string; key: Key }[] = [
  { id: 'overview', key: 'tab.overview' },
  { id: 'dual-track', key: 'tab.dual' },
  { id: 'liquidity', key: 'tab.liquidity' },
  { id: 'digest', key: 'tab.digest' },
]

// Set to your repository URL after publishing.
const REPO_URL = 'https://github.com/'

export default function Header({ page }: { page: string }) {
  const { lang, setLang, theme, setTheme, range, setRange, meta, pick, t } = useApp()
  const btn = 'rounded-md border border-line px-2 py-1 text-xs hover:border-accent'
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur">
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
        <div className="flex items-baseline gap-3">
          <a href="#overview" className="text-base font-bold tracking-tight">
            US Macro <span className="text-accent">Research</span>
          </a>
          {meta && (
            <span className="hidden text-xs text-muted md:inline">
              {t('hdr.updated')} {meta.asof} · {t('hdr.regime')}:{' '}
              <span className="font-medium text-fg">{pick(meta.regime, 'label')}</span>
            </span>
          )}
        </div>
        <nav className="flex gap-1">
          {TABS.map((tab) => (
            <a
              key={tab.id}
              href={`#${tab.id}`}
              className={`rounded-md px-3 py-1.5 text-sm ${page === tab.id ? 'bg-accent/15 text-accent' : 'text-muted hover:text-fg'}`}
            >
              {t(tab.key)}
            </a>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <div className="flex overflow-hidden rounded-md border border-line">
            {RANGES.map((r) => (
              <button key={r} onClick={() => setRange(r)}
                className={`px-2 py-1 text-xs ${range === r ? 'bg-accent/20 text-accent' : 'text-muted hover:text-fg'}`}>
                {r}
              </button>
            ))}
          </div>
          <button className={btn} onClick={() => setLang(lang === 'en' ? 'zh' : 'en')}>{lang === 'en' ? '中文' : 'EN'}</button>
          <button className={btn} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label="theme">
            {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
          </button>
          <a className={btn} href={REPO_URL} target="_blank" rel="noreferrer" aria-label="GitHub">GitHub</a>
        </div>
      </div>
    </header>
  )
}
