'use client'

import { useEffect, useRef, useState } from 'react'

export default function DeferredSection({
  children,
  minHeight = 280,
  rootMargin = '320px 0px',
  className = '',
}: {
  children: React.ReactNode
  minHeight?: number
  rootMargin?: string
  className?: string
}) {
  const [isVisible, setIsVisible] = useState(false)
  const containerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (isVisible || !containerRef.current || typeof IntersectionObserver === 'undefined') {
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const [entry] = entries
        if (!entry?.isIntersecting) return
        setIsVisible(true)
        observer.disconnect()
      },
      { rootMargin },
    )

    observer.observe(containerRef.current)
    return () => observer.disconnect()
  }, [isVisible, rootMargin])

  return (
    <div ref={containerRef} className={className}>
      {isVisible ? (
        children
      ) : (
        <div
          className="rounded-[2rem] border border-[#dbe5dc] bg-white/70 animate-pulse dark:border-white/10 dark:bg-white/5"
          style={{ minHeight }}
        />
      )}
    </div>
  )
}
