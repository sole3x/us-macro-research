import { useEffect, useRef } from 'react'
import * as echarts from 'echarts/core'
import { LineChart, BarChart, SankeyChart, CustomChart } from 'echarts/charts'
import {
  GridComponent, TooltipComponent, LegendComponent, MarkLineComponent, MarkAreaComponent, DataZoomComponent,
} from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { useApp } from '../AppContext'

echarts.use([
  LineChart, BarChart, SankeyChart, CustomChart,
  GridComponent, TooltipComponent, LegendComponent, MarkLineComponent, MarkAreaComponent, DataZoomComponent,
  CanvasRenderer,
])

export const PALETTE = ['#22d3ee', '#a78bfa', '#fbbf24', '#34d399', '#fb7185']

export function useChartTheme() {
  const { theme } = useApp()
  const dark = theme === 'dark'
  return {
    dark,
    text: dark ? '#94a3b8' : '#64748b',
    grid: dark ? '#1e293b' : '#e2e8f0',
    fg: dark ? '#e5e7eb' : '#0f172a',
    tipBg: dark ? '#0b1220' : '#ffffff',
  }
}

/** Common axis/tooltip styling. */
export function baseOption(c: ReturnType<typeof useChartTheme>) {
  return {
    backgroundColor: 'transparent',
    textStyle: { color: c.text },
    animation: false,
    tooltip: {
      trigger: 'axis',
      backgroundColor: c.tipBg,
      borderColor: c.grid,
      textStyle: { color: c.fg, fontSize: 12 },
    },
    legend: { textStyle: { color: c.text }, top: 0, icon: 'roundRect' },
  }
}

export function axisStyle(c: ReturnType<typeof useChartTheme>) {
  return {
    axisLine: { lineStyle: { color: c.grid } },
    axisLabel: { color: c.text },
    splitLine: { lineStyle: { color: c.grid, opacity: 0.6 } },
  }
}

export default function EChart({ option, height = 300 }: { option: any; height?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const chart = useRef<echarts.ECharts | null>(null)

  useEffect(() => {
    if (!ref.current) return
    const inst = echarts.init(ref.current)
    chart.current = inst
    const ro = new ResizeObserver(() => inst.resize())
    ro.observe(ref.current)
    return () => { ro.disconnect(); inst.dispose(); chart.current = null }
  }, [])

  useEffect(() => { chart.current?.setOption(option, true) }, [option])

  return <div ref={ref} style={{ height, width: '100%' }} />
}
