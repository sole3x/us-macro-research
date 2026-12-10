import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { translate, type Key, type Lang } from './i18n/translations'
import { fetchData, type Meta, type Range } from './lib/data'

type Theme = 'dark' | 'light'

interface Ctx {
  lang: Lang
  setLang: (l: Lang) => void
  theme: Theme
  setTheme: (t: Theme) => void
  range: Range
  setRange: (r: Range) => void
  t: (k: Key) => string
  pick: <T extends Record<string, any>>(o: T, field: string) => string
  meta: Meta | null
  metricId: string | null
  openMetric: (id: string | null) => void
}

const AppCtx = createContext<Ctx>(null as unknown as Ctx)
export const useApp = () => useContext(AppCtx)

function stored<T extends string>(key: string, fallback: T): T {
  try { return (localStorage.getItem(key) as T) || fallback } catch { return fallback }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [lang, setLangS] = useState<Lang>(() => stored('usmr_lang', 'en'))
  const [theme, setThemeS] = useState<Theme>(() => stored('usmr_theme', 'dark'))
  const [range, setRange] = useState<Range>('5Y')
  const [meta, setMeta] = useState<Meta | null>(null)
  const [metricId, openMetric] = useState<string | null>(null)

  useEffect(() => { fetchData<Meta>('meta.json').then(setMeta).catch(() => {}) }, [])
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    document.documentElement.lang = lang
  }, [theme, lang])

  const setLang = useCallback((l: Lang) => { setLangS(l); try { localStorage.setItem('usmr_lang', l) } catch {} }, [])
  const setTheme = useCallback((t: Theme) => { setThemeS(t); try { localStorage.setItem('usmr_theme', t) } catch {} }, [])

  const value = useMemo<Ctx>(() => ({
    lang, setLang, theme, setTheme, range, setRange, meta, metricId, openMetric,
    t: (k) => translate(lang, k),
    pick: (o, field) => (o[`${field}_${lang}`] as string) ?? (o[`${field}_en`] as string) ?? '',
  }), [lang, theme, range, meta, metricId, setLang, setTheme])

  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>
}
