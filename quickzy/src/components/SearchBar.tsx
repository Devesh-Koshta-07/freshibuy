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
  slug?: string
  isStore?: boolean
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

  const removeRecentSearch = (term: string) => {
    const updated = recentSearches.filter((entry) => entry.toLowerCase() !== term.toLowerCase())
    setRecentSearches(updated)

    try {
      localStorage.setItem('freshiby-recent-searches', JSON.stringify(updated))
    } catch {
      /* ignore */
    }
  }

  const clearRecentSearches = () => {
    setRecentSearches([])

    try {
      localStorage.removeItem('freshiby-recent-searches')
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
    if (suggestion.isStore && suggestion.slug) {
      router.push(suggestion.slug)
    } else {
      router.push(`/search?q=${encodeURIComponent(suggestion.name)}`)
    }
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
        className="group flex h-14 items-center rounded-full border border-white/12 bg-[rgba(15,26,15,0.86)] px-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_18px_36px_rgba(0,0,0,0.26)] backdrop-blur-xl transition-all duration-300 focus-within:-translate-y-0.5 focus-within:border-[#22C55E]/50 focus-within:shadow-[0_24px_44px_rgba(0,0,0,0.32)]"
      >
        <Search className="mr-3 h-5 w-5 shrink-0 text-[var(--freshiby-text-soft)] transition-colors group-focus-within:text-[#4ADE80]" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          readOnly={navigateOnFocus}
          onChange={(event) => handleChange(event.target.value)}
          onFocus={() => {
            handleFocusOrClick()
            if (!navigateOnFocus && query.trim()) {
              void fetchSuggestions(query)
            }
          }}
          onClick={navigateOnFocus ? handleFocusOrClick : undefined}
          placeholder="Search for groceries, brands..."
          className={`w-full bg-transparent text-[0.98rem] font-medium text-[var(--freshiby-text)] outline-none placeholder:text-[var(--freshiby-text-soft)] ${
            navigateOnFocus ? 'cursor-pointer' : ''
          }`}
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
            className="ml-2 inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/6 text-[var(--freshiby-text-soft)] transition hover:border-white/18 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </form>

      {typeof document !== 'undefined'
        ? createPortal(
            <AnimatePresence>
              {showDropdown && dropdownStyle && (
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
                      className="flex w-full items-start gap-3 rounded-[22px] border border-[rgba(245,114,10,0.18)] bg-[linear-gradient(135deg,rgba(245,114,10,0.12),rgba(245,114,10,0.04))] px-4 py-3 text-left transition hover:border-[rgba(245,114,10,0.32)] hover:bg-[linear-gradient(135deg,rgba(245,114,10,0.18),rgba(245,114,10,0.08))]"
                    >
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[rgba(245,114,10,0.18)] bg-white/8 text-[var(--freshiby-accent)] shadow-[0_14px_26px_rgba(245,114,10,0.12)]">
                        <Search className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white">Search for &quot;{trimmedQuery}&quot;</div>
                        <div className="mt-1 text-xs text-[var(--freshiby-text-muted)]">Products, brands, and typo-tolerant matches.</div>
                      </div>
                    </button>
                  ) : null}

                  {didYouMean && didYouMean !== trimmedQuery ? (
                    <button
                      onClick={() => handleQuerySearch(didYouMean)}
                      className="flex w-full items-center justify-between gap-3 rounded-[20px] border border-[rgba(34,197,94,0.16)] bg-[rgba(34,197,94,0.1)] px-4 py-3 text-left text-sm text-white transition hover:bg-[rgba(34,197,94,0.14)]"
                    >
                      <span>Did you mean <span className="font-semibold">{didYouMean}</span>?</span>
                      <TrendingUp className="h-4 w-4 shrink-0 text-[#4ADE80]" />
                    </button>
                  ) : null}

                  {trimmedQuery.length === 0 && recentSearches.length > 0 ? (
                    <div className="rounded-[22px] border border-[var(--freshiby-border)] bg-white/6 px-4 py-3">
                      <div className="mb-3 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-[0.7rem] font-semibold uppercase tracking-[0.24em] text-[var(--freshiby-text-soft)]">
                          <Clock className="h-3.5 w-3.5" />
                          Recent searches
                        </div>
                        <button
                          type="button"
                          onClick={() => clearRecentSearches()}
                          className="rounded-full px-2.5 py-1 text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-[var(--freshiby-text-soft)] transition hover:bg-white/8 hover:text-white"
                        >
                          Clear
                        </button>
                      </div>
                      <div className="space-y-1.5">
                        {recentSearches.map((term, index) => (
                          <div
                            key={`${term}-${index}`}
                            className="flex items-center gap-2 rounded-[16px] px-3 py-1.5 transition hover:bg-white/8"
                          >
                            <button
                              type="button"
                              onClick={() => handleRecentClick(term)}
                              className="flex min-w-0 flex-1 items-center gap-3 rounded-[14px] py-1 text-left"
                            >
                              <TrendingUp className="h-4 w-4 shrink-0 text-[var(--freshiby-text-soft)]" />
                              <span className="truncate text-sm text-white">{term}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => removeRecentSearch(term)}
                              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--freshiby-text-soft)] transition hover:bg-white/10 hover:text-white"
                              aria-label={`Remove ${term} from recent searches`}
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {suggestions.length > 0 ? (
                    <div className="rounded-[22px] border border-[var(--freshiby-border)] bg-white/6 py-2">
                      <div className="px-4 pb-2 pt-1 text-[0.7rem] font-semibold uppercase tracking-[0.24em] text-[var(--freshiby-text-soft)]">
                        Suggestions
                      </div>
                      {suggestions.map((item) => (
                        <button
                          key={item.id}
                          onClick={() => handleSuggestionClick(item)}
                          className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-white/8"
                        >
                          <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-[16px] border border-[var(--freshiby-border)] bg-white/10">
                            {item.image ? (
                              <Image src={item.image} alt={item.name} fill className="object-cover p-0" sizes="44px" />
                            ) : (
                              <div className="h-full w-full bg-gradient-to-br from-[#22C55E]/18 to-[#1E3A2A]" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-semibold text-white">{item.name}</div>
                            {item.isStore ? (
                              <div className="mt-1 text-xs text-[#22C55E] font-medium">Store Profile</div>
                            ) : (
                              <div className="mt-1 text-xs text-[var(--freshiby-text-muted)]">
                                Rs. {item.price} / {item.unit} / {item.category}
                              </div>
                            )}
                          </div>
                          <TrendingUp className="h-3.5 w-3.5 shrink-0 text-white/20" />
                        </button>
                      ))}
                    </div>
                  ) : null}

                  {!loading && trimmedQuery.length > 0 && suggestions.length === 0 && filteredRecentSearches.length > 0 ? (
                    <div className="rounded-[22px] border border-[var(--freshiby-border)] bg-white/6 px-4 py-3">
                      <div className="mb-3 flex items-center gap-2 text-[0.7rem] font-semibold uppercase tracking-[0.24em] text-[var(--freshiby-text-soft)]">
                        <Clock className="h-3.5 w-3.5" />
                        Recent matches
                      </div>
                      {filteredRecentSearches.slice(0, 4).map((term, index) => (
                        <button
                          key={`${term}-${index}`}
                          onClick={() => handleRecentClick(term)}
                          className="flex w-full items-center gap-3 rounded-[16px] px-3 py-2.5 text-left transition hover:bg-white/8"
                        >
                          <TrendingUp className="h-4 w-4 text-[var(--freshiby-text-soft)]" />
                          <span className="text-sm text-white">{term}</span>
                        </button>
                      ))}
                    </div>
                  ) : null}

                  {loading ? (
                    <div className="rounded-[22px] border border-[var(--freshiby-border)] bg-white/6 px-4 py-8 text-center text-sm text-[var(--freshiby-text-muted)]">
                      Loading suggestions...
                    </div>
                  ) : null}

                  {!loading && trimmedQuery.length > 0 && suggestions.length === 0 && filteredRecentSearches.length === 0 ? (
                    <div className="rounded-[22px] border border-[var(--freshiby-border)] bg-white/6 px-4 py-8 text-center text-sm text-[var(--freshiby-text-muted)]">
                      No quick suggestions yet. Press enter to search the full catalog.
                    </div>
                  ) : null}
                </div>
                </motion.div>
              )}
            </AnimatePresence>,
            document.body
          )
        : null}
    </div>
  )
}
