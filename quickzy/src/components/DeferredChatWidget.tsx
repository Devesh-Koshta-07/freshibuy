'use client'

import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'

const ChatWidget = dynamic(() => import('./ChatWidget'), {
  ssr: false,
})

export default function DeferredChatWidget() {
  const [shouldRender, setShouldRender] = useState(false)

  useEffect(() => {
    const start = () => setShouldRender(true)

    if (typeof window === 'undefined') {
      return
    }

    if (typeof window.requestIdleCallback === 'function') {
      const idleId = window.requestIdleCallback(start, { timeout: 1500 })
      return () => window.cancelIdleCallback(idleId)
    }

    const timeoutId = globalThis.setTimeout(start, 1200)
    return () => globalThis.clearTimeout(timeoutId)
  }, [])

  if (!shouldRender) {
    return null
  }

  return <ChatWidget />
}
