import { useEffect, useState } from 'react'
import { AppProvider, useApp } from './AppContext'
import Header, { TABS } from './components/Header'
import MetricDrawer from './components/MetricDrawer'
import OverviewPage from './pages/OverviewPage'
import DualTrackPage from './pages/DualTrackPage'
import LiquidityPage from './pages/LiquidityPage'
import DigestPage from './pages/DigestPage'

function useHash(): string {
  const read = () => {
    const h = window.location.hash.replace('#', '')
    return TABS.some((t) => t.id === h) ? h : 'overview'
  }
  const [hash, setHash] = useState(read)
  useEffect(() => {
    const on = () => setHash(read())
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return hash
}

function Shell() {
  const page = useHash()
  const { t, openMetric } = useApp()
  useEffect(() => { openMetric(null) }, [page])
  return (
    <div className="min-h-screen">
      <Header page={page} />
      <main className="mx-auto max-w-[1400px] px-4 py-5">
        {page === 'overview' && <OverviewPage />}
        {page === 'dual-track' && <DualTrackPage />}
        {page === 'liquidity' && <LiquidityPage />}
        {page === 'digest' && <DigestPage />}
      </main>
      <footer className="mx-auto max-w-[1400px] px-4 pb-8 text-center text-xs text-muted">{t('footer')}</footer>
      <MetricDrawer />
    </div>
  )
}

export default function App() {
  return <AppProvider><Shell /></AppProvider>
}
