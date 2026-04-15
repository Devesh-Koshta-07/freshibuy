'use client'

import { useEffect } from 'react'

type MetricRecord = {
  name: string
  value: number
  rating: 'good' | 'needs-improvement' | 'poor'
}

const metricStore = new Map<string, MetricRecord>()

const rateMetric = (name: string, value: number): MetricRecord['rating'] => {
  if (name === 'FCP') {
    if (value <= 1800) return 'good'
    if (value <= 3000) return 'needs-improvement'
    return 'poor'
  }

  if (name === 'LCP') {
    if (value <= 2500) return 'good'
    if (value <= 4000) return 'needs-improvement'
    return 'poor'
  }

  if (name === 'TTI') {
    if (value <= 2500) return 'good'
    if (value <= 3800) return 'needs-improvement'
    return 'poor'
  }

  if (name === 'LONG_TASK') {
    if (value <= 200) return 'good'
    if (value <= 500) return 'needs-improvement'
    return 'poor'
  }

  return value <= 2000 ? 'good' : value <= 3500 ? 'needs-improvement' : 'poor'
}

const reportMetric = (name: string, value: number) => {
  const metric: MetricRecord = {
    name,
    value: Math.round(value),
    rating: rateMetric(name, value),
  }

  metricStore.set(name, metric)

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('freshiby:perf-metric', { detail: metric }))
  }

  if (metric.rating !== 'good') {
    // Skip LONG_TASK warnings in dev — they're caused by HMR/compilation, not real perf issues
    if (name === 'LONG_TASK' && process.env.NODE_ENV === 'development') return
    console.warn(`[performance][client] ${metric.name}: ${metric.value}ms (${metric.rating})`)
  }
}

export default function PerformanceVitals() {
  useEffect(() => {
    if (typeof window === 'undefined' || typeof PerformanceObserver === 'undefined') {
      return
    }

    const navigationEntry = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
    if (navigationEntry?.domInteractive) {
      reportMetric('TTI', navigationEntry.domInteractive)
    }

    const observers: PerformanceObserver[] = []

    try {
      const paintObserver = new PerformanceObserver((entryList) => {
        for (const entry of entryList.getEntries()) {
          if (entry.name === 'first-contentful-paint') {
            reportMetric('FCP', entry.startTime)
          }
        }
      })
      paintObserver.observe({ type: 'paint', buffered: true })
      observers.push(paintObserver)
    } catch {
      // unsupported
    }

    try {
      const lcpObserver = new PerformanceObserver((entryList) => {
        const entries = entryList.getEntries()
        const lastEntry = entries[entries.length - 1]
        if (lastEntry) {
          reportMetric('LCP', lastEntry.startTime)
        }
      })
      lcpObserver.observe({ type: 'largest-contentful-paint', buffered: true })
      observers.push(lcpObserver)
    } catch {
      // unsupported
    }

    try {
      const longTaskObserver = new PerformanceObserver((entryList) => {
        for (const entry of entryList.getEntries()) {
          reportMetric('LONG_TASK', entry.duration)
        }
      })
      longTaskObserver.observe({ type: 'longtask', buffered: true })
      observers.push(longTaskObserver)
    } catch {
      // unsupported
    }

    return () => {
      for (const observer of observers) {
        observer.disconnect()
      }
    }
  }, [])

  return null
}
