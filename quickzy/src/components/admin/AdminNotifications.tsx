'use client'

import { useCallback, useEffect, useState, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Bell, BellOff, Check, CheckCheck, ExternalLink, Loader2,
  Trash2, TrendingUp, Package, AlertTriangle, CreditCard, ShieldCheck,
  X, Filter
} from 'lucide-react'
import toast from 'react-hot-toast'

type Notification = {
  _id: string
  type: string
  title: string
  message: string
  href?: string
  readAt?: string | null
  sentAt?: string
  createdAt: string
  data?: Record<string, unknown>
}

const typeIcons: Record<string, typeof Bell> = {
  demand_signal: TrendingUp,
  listing_review: Package,
  order_update: CreditCard,
  security: ShieldCheck,
  warning: AlertTriangle,
}

const typeColors: Record<string, string> = {
  demand_signal: 'from-orange-400 to-amber-500',
  listing_review: 'from-violet-400 to-purple-500',
  order_update: 'from-emerald-400 to-green-500',
  security: 'from-red-400 to-rose-500',
  warning: 'from-amber-400 to-yellow-500',
}

const cardClass =
  'rounded-[1.75rem] border border-white/35 bg-white/60 p-6 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5'

function timeAgo(date: string): string {
  const seconds = Math.floor((Date.now() - new Date(date).getTime()) / 1000)
  if (seconds < 60) return 'just now'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`
  return new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}

export default function AdminNotifications() {
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [unreadCount, setUnreadCount] = useState(0)
  const [filter, setFilter] = useState<'all' | 'unread'>('all')
  const [markingAll, setMarkingAll] = useState(false)
  const [expanded, setExpanded] = useState<string | null>(null)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const loadNotifications = useCallback(async () => {
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: '15',
        ...(filter === 'unread' ? { unreadOnly: 'true' } : {}),
      })
      const res = await fetch(`/api/notifications?${params}`, { credentials: 'include' })
      const data = await res.json()
      if (res.ok) {
        setNotifications(data.items || [])
        setTotalPages(data.pages || 1)
        setUnreadCount(data.unreadCount || 0)
      }
    } catch {
      // Silent fail on poll
    } finally {
      setLoading(false)
    }
  }, [page, filter])

  // Initial load & polling every 30s
  useEffect(() => {
    setLoading(true)
    void loadNotifications()
    pollRef.current = setInterval(() => void loadNotifications(), 30_000)
    return () => {
      if (pollRef.current) clearInterval(pollRef.current)
    }
  }, [loadNotifications])

  const markAsRead = async (id: string) => {
    try {
      const res = await fetch('/api/notifications', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ notificationId: id }),
      })
      if (res.ok) {
        setNotifications((prev) =>
          prev.map((n) => (n._id === id ? { ...n, readAt: new Date().toISOString() } : n)),
        )
        setUnreadCount((c) => Math.max(0, c - 1))
      }
    } catch {
      toast.error('Failed to mark as read')
    }
  }

  const markAllRead = async () => {
    setMarkingAll(true)
    try {
      const res = await fetch('/api/notifications', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ markAllRead: true }),
      })
      if (res.ok) {
        setNotifications((prev) =>
          prev.map((n) => ({ ...n, readAt: n.readAt || new Date().toISOString() })),
        )
        setUnreadCount(0)
        toast.success('All notifications marked as read')
      }
    } catch {
      toast.error('Failed to mark all as read')
    } finally {
      setMarkingAll(false)
    }
  }

  const deleteNotification = async (id: string) => {
    // Optimistic removal from list
    setNotifications((prev) => prev.filter((n) => n._id !== id))
    try {
      await fetch('/api/notifications', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ notificationId: id }),
      })
    } catch {
      // Reload to restore
      void loadNotifications()
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-green-600 shadow-[0_8px_24px_-8px_rgba(16,185,129,0.5)]">
            <Bell className="h-5 w-5 text-white" />
          </div>
          <div>
            <h2 className="text-xl font-extrabold tracking-[-0.03em] text-[#052614] dark:text-white">
              Notifications
            </h2>
            <p className="text-xs text-[#6b8176] dark:text-white/40">
              {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Filter toggle */}
          <button
            onClick={() => { setFilter(f => f === 'all' ? 'unread' : 'all'); setPage(1) }}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition ${
              filter === 'unread'
                ? 'border-emerald-300/30 bg-emerald-500/15 text-emerald-700 dark:border-emerald-400/20 dark:text-emerald-300'
                : 'border-white/35 bg-white/60 text-[#335044] hover:bg-white/80 dark:border-white/10 dark:bg-white/5 dark:text-white/60'
            }`}
          >
            <Filter className="h-3.5 w-3.5" />
            {filter === 'unread' ? 'Unread only' : 'All'}
          </button>

          {/* Mark all read */}
          {unreadCount > 0 && (
            <button
              onClick={markAllRead}
              disabled={markingAll}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/35 bg-white/60 px-3.5 py-2 text-xs font-semibold text-[#335044] transition hover:bg-white/80 dark:border-white/10 dark:bg-white/5 dark:text-white/60"
            >
              {markingAll ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCheck className="h-3.5 w-3.5" />
              )}
              Mark all read
            </button>
          )}
        </div>
      </div>

      {/* Notification list */}
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className={`${cardClass} animate-pulse`}>
              <div className="flex items-start gap-3">
                <div className="h-10 w-10 rounded-2xl bg-emerald-200/30 dark:bg-white/10" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-48 rounded bg-emerald-200/30 dark:bg-white/10" />
                  <div className="h-3 w-72 rounded bg-emerald-100/30 dark:bg-white/5" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : notifications.length === 0 ? (
        <div className={`${cardClass} py-16 text-center`}>
          <BellOff className="mx-auto h-12 w-12 text-emerald-300/40 dark:text-white/15" />
          <p className="mt-4 text-lg font-semibold text-[#335044] dark:text-white/50">
            {filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}
          </p>
          <p className="mt-1 text-sm text-[#6b8176] dark:text-white/35">
            {filter === 'unread'
              ? 'Switch to "All" to see your history.'
              : 'Demand signals, order updates, and alerts will appear here.'}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          <AnimatePresence>
            {notifications.map((notif) => {
              const Icon = typeIcons[notif.type] || Bell
              const gradient = typeColors[notif.type] || 'from-emerald-400 to-green-500'
              const isUnread = !notif.readAt
              const isExpanded = expanded === notif._id

              return (
                <motion.div
                  key={notif._id}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: -100 }}
                  transition={{ duration: 0.2 }}
                  onClick={() => {
                    if (isUnread) void markAsRead(notif._id)
                    setExpanded(isExpanded ? null : notif._id)
                  }}
                  className={`group cursor-pointer rounded-[1.5rem] border p-4 transition-all duration-200 hover:-translate-y-0.5 ${
                    isUnread
                      ? 'border-emerald-200/50 bg-emerald-50/50 shadow-[0_8px_30px_-18px_rgba(16,185,129,0.35)] dark:border-emerald-400/15 dark:bg-emerald-500/5'
                      : 'border-white/30 bg-white/40 dark:border-white/5 dark:bg-white/[0.02]'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {/* Icon */}
                    <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${gradient} shadow-sm`}>
                      <Icon className="h-4.5 w-4.5 text-white" />
                    </div>

                    {/* Content */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <p className={`text-sm font-bold tracking-[-0.01em] ${isUnread ? 'text-[#052614] dark:text-white' : 'text-[#335044] dark:text-white/70'}`}>
                              {notif.title}
                            </p>
                            {isUnread && (
                              <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.5)]" />
                            )}
                          </div>
                          <p className={`mt-0.5 text-xs leading-relaxed ${isUnread ? 'text-[#335044] dark:text-white/55' : 'text-[#6b8176] dark:text-white/40'}`}>
                            {notif.message}
                          </p>
                        </div>

                        <span className="shrink-0 text-[11px] font-medium text-[#6b8176] dark:text-white/35">
                          {timeAgo(notif.createdAt)}
                        </span>
                      </div>

                      {/* Expanded actions */}
                      <AnimatePresence>
                        {isExpanded && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            className="mt-3 flex items-center gap-2 overflow-hidden border-t border-black/5 pt-3 dark:border-white/10"
                          >
                            {notif.href && (
                              <a
                                href={notif.href}
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1 rounded-xl bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-300"
                              >
                                <ExternalLink className="h-3 w-3" />
                                View details
                              </a>
                            )}
                            {isUnread && (
                              <button
                                onClick={(e) => { e.stopPropagation(); void markAsRead(notif._id) }}
                                className="inline-flex items-center gap-1 rounded-xl bg-white/60 px-3 py-1.5 text-xs font-semibold text-[#335044] transition hover:bg-white/80 dark:bg-white/5 dark:text-white/60 dark:hover:bg-white/10"
                              >
                                <Check className="h-3 w-3" />
                                Mark read
                              </button>
                            )}
                            <button
                              onClick={(e) => { e.stopPropagation(); void deleteNotification(notif._id) }}
                              className="inline-flex items-center gap-1 rounded-xl bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-600 transition hover:bg-red-500/20 dark:text-red-300"
                            >
                              <Trash2 className="h-3 w-3" />
                              Delete
                            </button>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>
                </motion.div>
              )
            })}
          </AnimatePresence>
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3">
          <button
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="rounded-xl border border-white/30 bg-white/60 px-4 py-2 text-sm font-semibold text-[#335044] transition hover:bg-white/80 disabled:opacity-40 dark:border-white/10 dark:bg-white/5 dark:text-white/60"
          >
            Previous
          </button>
          <span className="text-sm font-semibold text-[#335044] dark:text-white/60">
            Page {page} of {totalPages}
          </span>
          <button
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="rounded-xl border border-white/30 bg-white/60 px-4 py-2 text-sm font-semibold text-[#335044] transition hover:bg-white/80 disabled:opacity-40 dark:border-white/10 dark:bg-white/5 dark:text-white/60"
          >
            Next
          </button>
        </div>
      )}
    </div>
  )
}
