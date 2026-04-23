'use client'

import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import type { Role } from '@/lib/rbac'

const GeoUpdater = dynamic(() => import('./GeoUpdater'), {
  ssr: false,
})

export default function DeferredGeoUpdater({
  userId,
  role,
  timeoutMs = 1200,
}: {
  userId: string
  role?: Role
  timeoutMs?: number
}) {
  const [shouldRender, setShouldRender] = useState(false)

  useEffect(() => {
    const start = () => setShouldRender(true)

    if (typeof window === 'undefined') {
      return
    }

    if (typeof window.requestIdleCallback === 'function') {
      const idleId = window.requestIdleCallback(start, { timeout: timeoutMs })
      return () => window.cancelIdleCallback(idleId)
    }

    const timeoutId = window.setTimeout(start, timeoutMs)
    return () => window.clearTimeout(timeoutId)
  }, [timeoutMs])

  if (!shouldRender) {
    return null
  }

  return <GeoUpdater userId={userId} role={role} />
}
