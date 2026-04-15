'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { AnimatePresence, motion } from 'framer-motion'
import { Clock, Search, TrendingUp, X } from 'lucide-react'
import { createPortal } from 'react-dom'

interface Suggestion {
  id: string
  name: string
  image: string
  price: string
  unit: string
  category: string
}

export default function SearchBar({
  className = '',
  onClose,
  autoFocus = false,
  initialQuery = '',
  navigateOnFocus = false,
}: {
  className?: string
  onClose?: () => void
  autoFocus?: boolean
  initialQuery?: string
  navigateOnFocus?: boolean
}) {
  const router = useRouter()
  const normalizedInitialQuery = initialQuery.trim()
  const [query, setQuery] = useState(normalizedInitialQuery)
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [didYouMean, setDidYouMean] = useState<string | null>(null)
  const [isOpen, setIsOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [recentSearches, setRecentSearches] = useState<string[]>([])
  const [dropdownStyle, setDropdownStyle] = useState<React.CSSProperties | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    try {
      const saved = localStorage.getItem('freshiby-recent-searches')
      if (saved) setRecentSearches(JSON.parse(saved))
    } catch {
      /* ignore */
    }
  }, [])

  useEffect(() => {
    if (!autoFocus) return

    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus()
    }, 40)

    return () => window.clearTimeout(focusTimer)
  }, [autoFocus])

  useEffect(() => {
    setQuery(normalizedInitialQuery)
    setSuggestions([])
    setDidYouMean(null)
  }, [normalizedInitialQuery])

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node
      const clickedInput = containerRef.current?.contains(target)
      const clickedDropdown = dropdownRef.current?.contains(target)

      if (!clickedInput && !clickedDropdown) {
        setIsOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  useEffect(() => {
    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current)
      }
    }
  }, [])

  const fetchSuggestions = useCallback(async (value: string) => {
    const trimmedValue = value.trim()

    if (trimmedValue.length < 1) {
      setSuggestions([])
      setDidYouMean(null)
      return
    }

    setLoading(true)
    try {
      const response = await fetch(`/api/search/suggest?q=${encodeURIComponent(trimmedValue)}`)
      if (!response.ok) {
        throw new Error(`Suggest request failed with status ${response.status}`)
      }

      const data = await response.json()
      setSuggestions(data.suggestions || [])
      setDidYouMean(typeof data.didYouMean === 'string' ? data.didYouMean : null)
    } catch {
      setSuggestions([])
      setDidYouMean(null)
    } finally {
      setLoading(false)
    }
  }, [])

  const updateDropdownPosition = useCallback(() => {
    const container = containerRef.current
    if (!container) {
      setDropdownStyle(null)
      return
    }

    const rect = container.getBoundingClientRect()
    const viewportPadding = 16
    const width = Math.min(rect.width, window.innerWidth - viewportPadding * 2)
    const left = Math.min(
      Math.max(viewportPadding, rect.left),
      Math.max(viewportPadding, window.innerWidth - width - viewportPadding),
    )

    setDropdownStyle({
      position: 'fixed',
      top: rect.bottom + 12,
      left,
      width,
      zIndex: 1700,
    })
  }, [])

  useEffect(() => {
    if (!isOpen) {
      setDropdownStyle(null)
      return
    }

    updateDropdownPosition()

    const handleViewportChange = () => {
      updateDropdownPosition()
    }

    window.addEventListener('resize', handleViewportChange)
    window.addEventListener('scroll', handleViewportChange, true)

    return () => {
      window.removeEventListener('resize', handleViewportChange)
      window.removeEventListener('scroll', handleViewportChange, true)
    }
  }, [isOpen, updateDropdownPosition])

  const handleFocusOrClick = useCallback(() => {
    if (navigateOnFocus) {
      router.push('/search')
      return
    }
    setIsOpen(true)
  }, [navigateOnFocus, router])

  const handleChange = (value: string) => {
    if (navigateOnFocus) {
      router.push(`/search?q=${encodeURIComponent(value.trim())}`)
      return
    }
    setQuery(value)
    setIsOpen(true)

    if (!value.trim()) {
      setSuggestions([])
      setDidYouMean(null)
    }

    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => fetchSuggestions(value), 200)
  }

  const saveSearch = (term: string) => {
    const updated = [term, ...recentSearches.filter((entry) => entry !== term)].slice(0, 5)
    setRecentSearches(updated)

    try {
      localStorage.setItem('freshiby-recent-searches', JSON.stringify(updated))
    } catch {
      /* ignore */
    }
  }

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    handleQuerySearch(query)
  }

  const handleQuerySearch = (term: string) => {
    const trimmedTerm = term.trim()
    if (!trimmedTerm) return

    saveSearch(trimmedTerm)
    setIsOpen(false)
    router.push(`/search?q=${encodeURIComponent(trimmedTerm)}`)
    onClose?.()
  }

  const handleSuggestionClick = (suggestion: Suggestion) => {
    saveSearch(suggestion.name)
    setIsOpen(false)
    setQuery(suggestion.name)
    router.push(`/search?q=${encodeURIComponent(suggestion.name)}`)
    onClose?.()
  }

  const handleRecentClick = (term: string) => {
    setQuery(term)
    handleQuerySearch(term)
  }

  const trimmedQuery = query.trim()
  const filteredRecentSearches =
    trimmedQuery.length > 0
      ? recentSearches.filter((term) => term.toLowerCase().includes(trimmedQuery.toLowerCase()))
      : recentSearches

  const showDropdown = isOpen && (loading || trimmedQuery.length > 0 || recentSearches.length > 0)

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <form
        onSubmit={handleSubmit}
        className="group flex h-14 items-center rounded-[30px] border border-white/10 bg-[#162132]/94 px-5 shadow-[0_26px_60px_-34px_rgba(3,7,18,0.88),inset_0_1px_0_rgba(255,255,255,0.05)] backdrop-blur-2xl transition-all duration-300 focus-within:-translate-y-0.5 focus-within:border-orange-300/70 focus-within:shadow-[0_30px_70px_-34px_rgba(255,132,0,0.42),0_18px_48px_-34px_rgba(0,0,0,0.85)]"
      >
        <Search className="mr-3 h-6 w-6 shrink-0 text-white/42 transition-colors group-focus-within:text-orange-300" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(event) => handleChange(event.target.value)}
          onFocus={() => {
            handleFocusOrClick()
            if (!navigateOnFocus && query.trim()) {
              void fetchSuggestions(query)
            }
          }}
          onClick={navigateOnFocus ? handleFocusOrClick : undefined}
          placeholder="Search for groceries, brands..."
          className="w-full bg-transparent text-[0.98rem] font-medium text-white/92 outline-none placeholder:text-white/35"
          autoComplete="off"
        />
        {query ? (
          <button
            type="button"
            onClick={() => {
              setQuery('')
              setSuggestions([])
              setDidYouMean(null)
              inputRef.current?.focus()
            }}
            className="ml-2 inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-white/42 transition hover:border-white/18 hover:bg-white/[0.08] hover:text-white/72"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </form>

      <AnimatePresence>
        {showDropdown && dropdownStyle && typeof document !== 'undefined'
          ? createPortal(
              <motion.div
                ref={dropdownRef}
                initial={{ opacity: 0, y: -8, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.98 }}
                transition={{ duration: 0.2 }}
                style={dropdownStyle}
                className="freshiby-luxe-panel-strong freshiby-luxe-scroll max-h-[440px] overflow-y-auto rounded-[28px] border border-white/10 p-3"
              >
                <div className="relative z-[1] space-y-3">
                  {trimmedQuery.length > 0 ? (
                    <button
                      onClick={() => handleQuerySearch(trimmedQuery)}
                      className="flex w-full items-start gap-3 rounded-[22px] border border-orange-300/16 bg-[linear-gradient(135deg,rgba(255,144,0,0.14),rgba(255,144,0,0.06))] px-4 py-3 text-left transition hover:border-orange-300/28 hover:bg-[linear-gradient(135deg,rgba(255,144,0,0.2),rgba(255,144,0,0.08))]"
                    >
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-orange-200/14 bg-white/[0.05] text-orange-200 shadow-[0_18px_30px_-24px_rgba(255,132,0,0.6)]">
                        <Search className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white">Search for \"{trimmedQuery}\"</div>
                        <div className="mt-1 text-xs text-white/55">Products, brands, and typo-tolerant matches.</div>
                      </div>
                    </button>
                  ) : null}

                  {didYouMean && didYouMean !== trimmedQuery ? (
                    <button
                      onClick={() => handleQuerySearch(didYouMean)}
                      className="flex w-full items-center justify-between gap-3 rounded-[20px] border border-emerald-300/14 bg-emerald-400/8 px-4 py-3 text-left text-sm text-emerald-100 transition hover:bg-emerald-400/12"
                    >
                      <span>Did you mean <span className="font-semibold">{didYouMean}</span>?</span>
                      <TrendingUp className="h-4 w-4 shrink-0 text-emerald-200/70" />
                    </button>
                  ) : null}

                  {trimmedQuery.length === 0 && recentSearches.length > 0 ? (
                    <div className="rounded-[22px] border border-white/8 bg-white/[0.04] px-4 py-3">
                      <div className="mb-3 flex items-center gap-2 text-[0.7rem] font-semibold uppercase tracking-[0.24em] text-white/38">
                        <Clock className="h-3.5 w-3.5" />
                        Recent searches
                      </div>
                      <div className="space-y-1.5">
                        {recentSearches.map((term, index) => (
                          <button
                            key={`${term}-${index}`}
                            onClick={() => handleRecentClick(term)}
                            className="flex w-full items-center gap-3 rounded-[16px] px-3 py-2.5 text-left transition hover:bg-white/[0.06]"
                          >
                            <TrendingUp className="h-4 w-4 text-white/28" />
                            <span className="text-sm text-white/78">{term}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {suggestions.length > 0 ? (
                    <div className="rounded-[22px] border border-white/8 bg-white/[0.04] py-2">
                      <div className="px-4 pb-2 pt-1 text-[0.7rem] font-semibold uppercase tracking-[0.24em] text-white/34">
                        Suggestions
                      </div>
                      {suggestions.map((item) => (
                        <button
                          key={item.id}
                          onClick={() => handleSuggestionClick(item)}
                          className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-white/[0.06]"
                        >
                          <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-[16px] border border-white/8 bg-[#0d1320]">
                            <Image src={item.image} alt={item.name} fill className="object-contain p-1.5" sizes="44px" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-semibold text-white/88">{item.name}</div>
                            <div className="mt-1 text-xs text-white/45">
                              Rs. {item.price} / {item.unit} / {item.category}
                            </div>
                          </div>
                          <Search className="h-3.5 w-3.5 shrink-0 text-white/24" />
                        </button>
                      ))}
                    </div>
                  ) : null}

                  {!loading && trimmedQuery.length > 0 && suggestions.length === 0 && filteredRecentSearches.length > 0 ? (
                    <div className="rounded-[22px] border border-white/8 bg-white/[0.04] px-4 py-3">
                      <div className="mb-3 flex items-center gap-2 text-[0.7rem] font-semibold uppercase tracking-[0.24em] text-white/38">
                        <Clock className="h-3.5 w-3.5" />
                        Recent matches
                      </div>
                      {filteredRecentSearches.slice(0, 4).map((term, index) => (
                        <button
                          key={`${term}-${index}`}
                          onClick={() => handleRecentClick(term)}
                          className="flex w-full items-center gap-3 rounded-[16px] px-3 py-2.5 text-left transition hover:bg-white/[0.06]"
                        >
                          <TrendingUp className="h-4 w-4 text-white/28" />
                          <span className="text-sm text-white/78">{term}</span>
                        </button>
                      ))}
                    </div>
                  ) : null}

                  {loading ? (
                    <div className="rounded-[22px] border border-white/8 bg-white/[0.04] px-4 py-8 text-center text-sm text-white/48">
                      Loading suggestions...
                    </div>
                  ) : null}

                  {!loading && trimmedQuery.length > 0 && suggestions.length === 0 && filteredRecentSearches.length === 0 ? (
                    <div className="rounded-[22px] border border-white/8 bg-white/[0.04] px-4 py-8 text-center text-sm text-white/48">
                      No quick suggestions yet. Press enter to search the full catalog.
                    </div>
                  ) : null}
                </div>
              </motion.div>,
              document.body,
            )
          : null}
      </AnimatePresence>
    </div>
  )
}
