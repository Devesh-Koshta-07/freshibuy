'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Check,
  CheckCheck,
  CornerUpRight,
  ImagePlus,
  Loader2,
  MessageCircle,
  Pin,
  Reply,
  Send,
  ShieldCheck,
  Smile,
  Sparkles,
  X,
  Mic,
  Paperclip,
  MoreVertical,
} from 'lucide-react'
import { io, Socket } from 'socket.io-client'

/* ────────────────────────────────────────────────────────── 
   Types
   ────────────────────────────────────────────────────────── */

type DeliveryChatProps = {
  orderId: string
  viewerId: string
  viewerName: string
  viewerImage?: string
  viewerRole?: 'user' | 'deliveryboy' | 'admin' | 'moderator' | 'superadmin'
  customerName?: string
  customerMobile?: string
}

type ChatParticipant = {
  _id: string
  name: string
  image?: string
  mobile?: string
  role?: string
}

type ChatRoom = {
  _id: string
  orderId: string
  userId: string
  deliveryBoyId: string
  unreadCount: number
  participant: ChatParticipant | null
}

type ReplyRef = {
  _id: string
  text: string
  senderName: string
} | null

type ChatMessage = {
  _id: string
  text: string
  gifUrl: string
  time: string
  createdAt: string | null
  seenBy: string[]
  seenAt: Record<string, string>
  isPinned: boolean
  pinnedAt: string | null
  pinnedBy: string
  replyTo: ReplyRef
  sender: ChatParticipant
  optimistic?: boolean
}

/* ────────────────────────────────────────────────────────── 
   Constants
   ────────────────────────────────────────────────────────── */

const CHAT_REFRESH_INTERVAL_MS = 15000
const ROOM_REFRESH_INTERVAL_MS = 15000
const TYPING_DEBOUNCE_MS = 1500
const EMOJI_BANK = ['😀', '😂', '😍', '🙏', '👍', '🔥', '🚚', '📍', '📦', '✅', '⏳', '🎉']

/* ────────────────────────────────────────────────────────── 
   Utilities
   ────────────────────────────────────────────────────────── */

const safeText = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

const normalizeGifUrl = (value: unknown) => {
  if (typeof value !== 'string') return ''
  const trimmed = value.trim()
  if (!trimmed) return ''
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return ''
    return trimmed
  } catch {
    return ''
  }
}

const formatMessageTime = (value?: string | null) => {
  if (!value) return 'Now'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Now'
  return new Intl.DateTimeFormat('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date)
}

const formatSeenAgo = (isoString: string | undefined | null): string => {
  if (!isoString) return ''
  const seenDate = new Date(isoString)
  if (Number.isNaN(seenDate.getTime())) return ''
  const diffMs = Date.now() - seenDate.getTime()
  if (diffMs < 0) return 'Seen just now'
  const diffSec = Math.floor(diffMs / 1000)
  if (diffSec < 60) return 'Seen just now'
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `Seen ${diffMin}m ago`
  const diffHrs = Math.floor(diffMin / 60)
  if (diffHrs < 24) return `Seen ${diffHrs}h ago`
  const diffDays = Math.floor(diffHrs / 24)
  return `Seen ${diffDays}d ago`
}

const getInitials = (value: string) => {
  const parts = value.split(' ').map((p) => p.trim()).filter(Boolean).slice(0, 2)
  if (!parts.length) return 'Q'
  return parts.map((p) => p[0]?.toUpperCase() ?? '').join('')
}

const mergeMessages = (previous: ChatMessage[], incoming: ChatMessage[]) => {
  const byId = new Map<string, ChatMessage>()
  previous.forEach((m) => byId.set(m._id, m))
  incoming.forEach((m) => byId.set(m._id, m))
  return [...byId.values()].sort((a, b) => {
    const at = new Date(a.createdAt ?? a.time).getTime()
    const bt = new Date(b.createdAt ?? b.time).getTime()
    return at - bt
  })
}

/* ────────────────────────────────────────────────────────── 
   Avatar
   ────────────────────────────────────────────────────────── */

function Avatar({ name, image, tone }: { name: string; image?: string; tone: 'viewer' | 'other' }) {
  const initials = getInitials(name)

  if (image) {
    /* eslint-disable-next-line @next/next/no-img-element */
    return (
      <img
        src={image}
        alt={name}
        className="h-8 w-8 rounded-full border border-white/15 object-cover shadow-md"
      />
    )
  }

  return (
    <div
      className={`grid h-8 w-8 place-items-center rounded-full text-[11px] font-bold shadow-md backdrop-blur-md ${
        tone === 'viewer'
          ? 'border border-[#4A90D9]/30 bg-[#4A90D9]/15 text-white'
          : 'border border-white/15 bg-white/10 text-white/90'
      }`}
    >
      {initials}
    </div>
  )
}

/* ────────────────────────────────────────────────────────── 
   Typing Indicator
   ────────────────────────────────────────────────────────── */

function TypingDots() {
  return (
    <div className="flex items-center gap-1">
      <span className="inline-block h-[7px] w-[7px] animate-bounce rounded-full bg-white/60 [animation-delay:0ms]" />
      <span className="inline-block h-[7px] w-[7px] animate-bounce rounded-full bg-white/50 [animation-delay:150ms]" />
      <span className="inline-block h-[7px] w-[7px] animate-bounce rounded-full bg-white/40 [animation-delay:300ms]" />
    </div>
  )
}

/* ────────────────────────────────────────────────────────── 
   Component
   ────────────────────────────────────────────────────────── */

export default function DeliveryChat({
  orderId,
  viewerId,
  viewerName,
  viewerImage,
  viewerRole,
  customerName,
  customerMobile,
}: DeliveryChatProps) {
  const [room, setRoom] = useState<ChatRoom | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const [gifUrlDraft, setGifUrlDraft] = useState('')
  const [isOpen, setIsOpen] = useState(false)
  const [showEmojiPicker, setShowEmojiPicker] = useState(false)
  const [showGifPanel, setShowGifPanel] = useState(false)
  const [loadingRoom, setLoadingRoom] = useState(true)
  const [loadingMessages, setLoadingMessages] = useState(false)
  const [sending, setSending] = useState(false)
  const [pinningMessageId, setPinningMessageId] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [unreadCount, setUnreadCount] = useState(0)
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null)
  const [partnerTyping, setPartnerTyping] = useState(false)
  const [seenTick, setSeenTick] = useState(0) // forces re-render to update "Seen Xm ago"
  const messageEndRef = useRef<HTMLDivElement | null>(null)
  const socketRef = useRef<Socket | null>(null)
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const composerRef = useRef<HTMLTextAreaElement | null>(null)

  const partner = useMemo<ChatParticipant>(
    () => ({
      _id: room?.participant?._id ?? '',
      name: safeText(room?.participant?.name) || safeText(customerName) || 'Freshiby partner',
      image: safeText(room?.participant?.image) || '',
      mobile: safeText(room?.participant?.mobile) || safeText(customerMobile) || '',
      role: safeText(room?.participant?.role) || 'user',
    }),
    [customerMobile, customerName, room?.participant?._id, room?.participant?.image, room?.participant?.mobile, room?.participant?.name, room?.participant?.role],
  )

  const pinnedMessages = useMemo(
    () => messages.filter((m) => m.isPinned).sort((a, b) => new Date(b.pinnedAt ?? b.createdAt ?? b.time).getTime() - new Date(a.pinnedAt ?? a.createdAt ?? a.time).getTime()),
    [messages],
  )

  const latestMessage = messages[messages.length - 1] ?? null
  const gifPreview = normalizeGifUrl(gifUrlDraft)

  /* ───── Socket.IO Connection ───── */
  useEffect(() => {
    const socketUrl = process.env.NEXT_PUBLIC_SOCKET_SERVER || 'http://localhost:5000'
    const socket = io(socketUrl, { transports: ['websocket', 'polling'], withCredentials: true })
    socketRef.current = socket

    socket.on('connect', () => {
      socket.emit('identity', { userId: viewerId, role: viewerRole || 'user' })
    })

    socket.on('chat:message', (data: { roomId: string; message: ChatMessage }) => {
      if (data?.message) {
        setMessages((prev) => mergeMessages(prev, [data.message]))
      }
    })

    socket.on('chat:typing', (data: { roomId: string; userId: string; isTyping: boolean }) => {
      if (data?.userId !== viewerId) {
        setPartnerTyping(data?.isTyping ?? false)
      }
    })

    socket.on('chat:seen', (data: { roomId: string; userId: string; seenAt: string }) => {
      if (data?.userId && data?.seenAt) {
        setMessages((prev) =>
          prev.map((msg) => {
            if (msg.sender._id === viewerId && !msg.seenBy.includes(data.userId)) {
              return {
                ...msg,
                seenBy: [...msg.seenBy, data.userId],
                seenAt: { ...msg.seenAt, [data.userId]: data.seenAt },
              }
            }
            return msg
          }),
        )
      }
    })

    return () => {
      socket.disconnect()
      socketRef.current = null
    }
  }, [viewerId, viewerRole])

  /* ───── Update "Seen Xm ago" every 30s ───── */
  useEffect(() => {
    if (!isOpen) return
    const interval = setInterval(() => setSeenTick((t) => t + 1), 30000)
    return () => clearInterval(interval)
  }, [isOpen])

  /* ───── Emit typing indicator ───── */
  const emitTyping = useCallback(
    (isTyping: boolean) => {
      if (!room?._id || !partner._id) return
      socketRef.current?.emit('chat:typing', {
        roomId: room._id,
        userId: viewerId,
        isTyping,
        targetUserId: partner._id,
      })
    },
    [room?._id, partner._id, viewerId],
  )

  const handleDraftChange = useCallback(
    (value: string) => {
      setDraft(value)
      emitTyping(true)
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current)
      typingTimeoutRef.current = setTimeout(() => emitTyping(false), TYPING_DEBOUNCE_MS)
    },
    [emitTyping],
  )

  /* ───── Initialize Chat ───── */
  const initializeChat = useCallback(async (options?: { background?: boolean }) => {
    const background = options?.background ?? false
    if (!safeText(orderId)) {
      setLoadingRoom(false)
      setRoom(null)
      setMessages([])
      setUnreadCount(0)
      return null
    }
    try {
      if (!background) { setLoadingRoom(true); setErrorMessage(null) }
      const response = await fetch('/api/chatroom/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId }),
      })
      const payload = (await response.json().catch(() => ({}))) as { message?: string; room?: ChatRoom }
      if (!response.ok) throw new Error(typeof payload?.message === 'string' ? payload.message : 'Unable to initialize chat.')
      const nextRoom = payload?.room ?? null
      setRoom(nextRoom)
      setUnreadCount(nextRoom?.unreadCount ?? 0)
      return nextRoom
    } catch (error) {
      if (!background) { setRoom(null); setMessages([]); setErrorMessage(error instanceof Error ? error.message : 'Unable to initialize chat.') }
      return null
    } finally {
      if (!background) setLoadingRoom(false)
    }
  }, [orderId])

  /* ───── Fetch Messages ───── */
  const fetchMessages = useCallback(async (roomId: string, options?: { background?: boolean; markSeen?: boolean }) => {
    const background = options?.background ?? false
    const markSeen = options?.markSeen ?? false
    try {
      if (!background) setLoadingMessages(true)
      const response = await fetch('/api/chatroom/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId, markSeen }),
      })
      const payload = (await response.json().catch(() => ({}))) as { message?: string; messages?: ChatMessage[] }
      if (!response.ok) throw new Error(typeof payload?.message === 'string' ? payload.message : 'Unable to load messages.')
      const incomingMessages = Array.isArray(payload?.messages) ? payload.messages : []
      setMessages((prev) => mergeMessages(background ? prev : [], incomingMessages))
      if (markSeen) setUnreadCount(0)
    } catch (error) {
      if (!background) setErrorMessage(error instanceof Error ? error.message : 'Unable to load messages.')
    } finally {
      if (!background) setLoadingMessages(false)
    }
  }, [])

  useEffect(() => { void initializeChat() }, [initializeChat])

  useEffect(() => {
    if (isOpen || !safeText(orderId)) return
    const interval = window.setInterval(() => void initializeChat({ background: true }), ROOM_REFRESH_INTERVAL_MS)
    return () => window.clearInterval(interval)
  }, [initializeChat, isOpen, orderId])

  useEffect(() => {
    if (!isOpen || !room?._id) return
    const interval = window.setInterval(() => void fetchMessages(room._id, { background: true, markSeen: true }), CHAT_REFRESH_INTERVAL_MS)
    return () => window.clearInterval(interval)
  }, [fetchMessages, isOpen, room?._id])

  useEffect(() => {
    if (!isOpen) return
    messageEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [isOpen, messages, partnerTyping])

  useEffect(() => {
    if (!isOpen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setIsOpen(false); setShowEmojiPicker(false); setShowGifPanel(false); setReplyingTo(null) }
    }
    window.addEventListener('keydown', handleEscape)
    return () => { document.body.style.overflow = previousOverflow; window.removeEventListener('keydown', handleEscape) }
  }, [isOpen])

  const openChat = async () => {
    setErrorMessage(null)
    setIsOpen(true)
    const nextRoom = room ?? (await initializeChat())
    if (nextRoom?._id) {
      await fetchMessages(nextRoom._id, { markSeen: true })
    }
  }

  const closeChat = () => {
    setIsOpen(false)
    setShowEmojiPicker(false)
    setShowGifPanel(false)
    setReplyingTo(null)
    emitTyping(false)
  }

  /* ───── Send Message ───── */
  const handleSend = async () => {
    const trimmedMessage = draft.trim()
    const normalizedGifUrl = normalizeGifUrl(gifUrlDraft)
    if ((!trimmedMessage && !normalizedGifUrl) || !room?._id || sending) return

    const optimisticId = `optimistic-${Date.now()}`
    const createdAt = new Date().toISOString()
    const optimisticMessage: ChatMessage = {
      _id: optimisticId,
      text: trimmedMessage,
      gifUrl: normalizedGifUrl,
      time: createdAt,
      createdAt,
      seenBy: [viewerId],
      seenAt: { [viewerId]: createdAt },
      isPinned: false,
      pinnedAt: null,
      pinnedBy: '',
      replyTo: replyingTo ? { _id: replyingTo._id, text: replyingTo.text, senderName: replyingTo.sender._id === viewerId ? 'You' : partner.name } : null,
      optimistic: true,
      sender: { _id: viewerId, name: viewerName, image: viewerImage, role: viewerRole },
    }

    setErrorMessage(null)
    setDraft('')
    setGifUrlDraft('')
    setShowEmojiPicker(false)
    setShowGifPanel(false)
    setSending(true)
    setMessages((prev) => mergeMessages(prev, [optimisticMessage]))
    const replyToId = replyingTo?._id || null
    setReplyingTo(null)
    emitTyping(false)

    try {
      const response = await fetch('/api/chatroom/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId: room._id, text: trimmedMessage, gifUrl: normalizedGifUrl, replyTo: replyToId }),
      })
      const payload = (await response.json().catch(() => ({}))) as { message?: string | ChatMessage }
      if (!response.ok || !payload?.message || typeof payload.message === 'string') {
        throw new Error(typeof payload?.message === 'string' ? payload.message : 'Unable to send your message right now.')
      }
      const savedMessage = payload.message
      setMessages((prev) => mergeMessages(prev.filter((m) => m._id !== optimisticId), [savedMessage]))
    } catch (error) {
      setMessages((prev) => prev.filter((m) => m._id !== optimisticId))
      setDraft(trimmedMessage)
      setGifUrlDraft(normalizedGifUrl)
      setErrorMessage(error instanceof Error ? error.message : 'Unable to send your message right now.')
    } finally {
      setSending(false)
    }
  }

  /* ───── Toggle Pin ───── */
  const handleTogglePin = async (message: ChatMessage) => {
    if (pinningMessageId || !message._id || message.optimistic) return
    const nextPinned = !message.isPinned
    setPinningMessageId(message._id)
    setMessages((prev) => prev.map((e) => e._id === message._id ? { ...e, isPinned: nextPinned, pinnedAt: nextPinned ? new Date().toISOString() : null, pinnedBy: nextPinned ? viewerId : '' } : e))
    try {
      const response = await fetch(`/api/chatroom/messages/${encodeURIComponent(message._id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pinned: nextPinned }),
      })
      const payload = (await response.json().catch(() => ({}))) as { message?: string | ChatMessage }
      if (!response.ok || !payload?.message || typeof payload.message === 'string') throw new Error(typeof payload?.message === 'string' ? payload.message : 'Unable to update pin state.')
      const updatedMessage = payload.message
      setMessages((prev) => mergeMessages(prev.filter((e) => e._id !== updatedMessage._id), [updatedMessage]))
    } catch (error) {
      setMessages((prev) => prev.map((e) => (e._id === message._id ? message : e)))
      setErrorMessage(error instanceof Error ? error.message : 'Unable to update pin state.')
    } finally {
      setPinningMessageId(null)
    }
  }

  const handleComposerKeyDown: React.KeyboardEventHandler<HTMLTextAreaElement> = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void handleSend() }
  }

  const appendEmoji = (emoji: string) => { setDraft((c) => `${c}${emoji}`); emitTyping(true); if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current); typingTimeoutRef.current = setTimeout(() => emitTyping(false), TYPING_DEBOUNCE_MS) }

  /* ───── Find the last viewer message that partner has seen ───── */
  const lastSeenMessageId = useMemo(() => {
    if (!partner._id) return null
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i]
      if (m.sender._id === viewerId && m.seenBy.includes(partner._id)) return m._id
    }
    return null
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, partner._id, viewerId, seenTick])

  const triggerSummary = latestMessage
    ? latestMessage.gifUrl && !latestMessage.text
      ? 'Shared a GIF'
      : latestMessage.text
    : 'Read receipts, pinned notes, emoji reactions, and GIF support.'

  /* ────────────────────────────────────────────────────────── 
     RENDER
     ────────────────────────────────────────────────────────── */

  return (
    <>
      {/* ═══ Trigger Card ═══ */}
      <section
        className="relative overflow-hidden rounded-3xl p-[2px]"
        style={{
          background: 'linear-gradient(135deg, rgba(74,144,217,0.2), rgba(147,130,220,0.15), rgba(255,255,255,0.05))',
        }}
      >
        <div
          className="relative overflow-hidden rounded-[22px] p-4 sm:p-5"
          style={{
            background: 'linear-gradient(165deg, rgba(30,40,80,0.85) 0%, rgba(20,25,55,0.92) 100%)',
            backdropFilter: 'blur(40px)',
            WebkitBackdropFilter: 'blur(40px)',
          }}
        >
          {/* Ambient glow */}
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(74,144,217,0.12),transparent_40%),radial-gradient(circle_at_bottom_left,rgba(147,130,220,0.08),transparent_35%)]" />

          <button
            type="button"
            onClick={() => void openChat()}
            disabled={loadingRoom}
            className="relative flex w-full items-center justify-between gap-4 rounded-2xl border border-white/[0.06] bg-white/[0.04] p-4 text-left transition-all duration-300 hover:-translate-y-0.5 hover:border-white/[0.1] hover:bg-white/[0.06] hover:shadow-[0_20px_60px_-20px_rgba(74,144,217,0.25)] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0 sm:p-5"
          >
            <div className="flex min-w-0 items-start gap-4">
              <div
                className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-xl shadow-lg"
                style={{
                  background: 'linear-gradient(135deg, rgba(74,144,217,0.2), rgba(99,102,241,0.15))',
                  border: '1px solid rgba(74,144,217,0.2)',
                }}
              >
                {loadingRoom ? <Loader2 className="h-5 w-5 animate-spin text-white/60" /> : <MessageCircle className="h-5 w-5 text-[#4A90D9]" />}
              </div>
              <div className="min-w-0">
                <div className="inline-flex items-center gap-2 rounded-full border border-[#4A90D9]/20 bg-[#4A90D9]/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#7ab5e8]">
                  <Sparkles className="h-3 w-3" />
                  Live order chat
                </div>
                <h2 className="mt-3 truncate text-lg font-extrabold tracking-tight text-white sm:text-xl">
                  Chat with {partner.name}
                </h2>
                <p className="mt-1.5 truncate text-sm font-medium text-white/40">
                  {triggerSummary}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {unreadCount > 0 ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#4A90D9]/25 bg-[#4A90D9]/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#7ab5e8]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#4A90D9] shadow-[0_0_6px_rgba(74,144,217,0.6)]" />
                      {Math.min(unreadCount, 99)} unread
                    </span>
                  ) : null}
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/8 bg-white/[0.04] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/40">
                    <Pin className="h-3 w-3" />
                    {pinnedMessages.length} pinned
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/8 bg-white/[0.04] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/40">
                    <ShieldCheck className="h-3 w-3" />
                    Seen receipts
                  </span>
                </div>
              </div>
            </div>
            <div className="hidden shrink-0 items-center gap-3 sm:flex">
              {partner.mobile ? (
                <div className="text-right">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/30">Contact</p>
                  <p className="mt-1 text-sm font-semibold text-white/70">{partner.mobile}</p>
                </div>
              ) : null}
              <span
                className="inline-flex items-center justify-center rounded-2xl px-5 py-3 text-sm font-semibold text-white shadow-lg"
                style={{
                  background: 'linear-gradient(135deg, #4A90D9, #6366f1)',
                  boxShadow: '0 12px 32px -12px rgba(74,144,217,0.4)',
                }}
              >
                Open chat
              </span>
            </div>
          </button>
        </div>
      </section>

      {/* ═══ Chat Modal ═══ */}
      {isOpen ? (
        <div className="fixed inset-0 z-[120] px-4 py-4 sm:py-6" onClick={closeChat}>
          {/* Backdrop */}
          <div
            className="absolute inset-0"
            style={{
              background: 'linear-gradient(165deg, rgba(15,20,45,0.85) 0%, rgba(10,10,30,0.92) 100%)',
              backdropFilter: 'blur(12px)',
              WebkitBackdropFilter: 'blur(12px)',
            }}
          />

          <div className="relative mx-auto flex min-h-full max-w-3xl items-center justify-center">
            <div
              className="delivery-chat-modal relative flex max-h-[92vh] min-h-[78vh] w-full flex-col overflow-hidden rounded-3xl shadow-[0_40px_100px_-20px_rgba(0,0,0,0.8)]"
              onClick={(e) => e.stopPropagation()}
              style={{
                background: 'linear-gradient(180deg, rgba(22,28,60,0.97) 0%, rgba(15,18,45,0.99) 100%)',
                border: '1px solid rgba(255,255,255,0.06)',
              }}
            >
              {/* Ambient glow */}
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(74,144,217,0.12),transparent_30%),radial-gradient(circle_at_bottom_left,rgba(147,130,220,0.08),transparent_25%)]" />

              {/* ─── Header ─── */}
              <div
                className="relative z-10 shrink-0 px-5 py-4 sm:px-6"
                style={{
                  background: 'rgba(255,255,255,0.03)',
                  borderBottom: '1px solid rgba(255,255,255,0.06)',
                  backdropFilter: 'blur(20px)',
                }}
              >
                <div className="flex items-center justify-between gap-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={partner.name} image={partner.image} tone="other" />
                    <div className="min-w-0">
                      <h3 className="truncate text-[16px] font-extrabold tracking-tight text-white sm:text-[18px]">{partner.name}</h3>
                      <p className="mt-0.5 text-[11px] font-medium text-white/40">
                        {partnerTyping ? (
                          <span className="flex items-center gap-1.5 text-[#4A90D9]">
                            typing
                            <span className="flex gap-[2px]">
                              <span className="inline-block h-[3px] w-[3px] animate-bounce rounded-full bg-[#4A90D9] [animation-delay:0ms]" />
                              <span className="inline-block h-[3px] w-[3px] animate-bounce rounded-full bg-[#4A90D9] [animation-delay:100ms]" />
                              <span className="inline-block h-[3px] w-[3px] animate-bounce rounded-full bg-[#4A90D9] [animation-delay:200ms]" />
                            </span>
                          </span>
                        ) : (
                          partner.mobile || 'Freshiby secure thread'
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button className="flex h-9 w-9 items-center justify-center rounded-xl text-white/40 transition-colors hover:bg-white/[0.06] hover:text-white/70" aria-label="Menu">
                      <MoreVertical className="h-4 w-4" />
                    </button>
                    <button type="button" onClick={closeChat} className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.06] bg-white/[0.04] text-white/60 transition-all hover:border-white/[0.12] hover:bg-white/[0.08] hover:text-white" aria-label="Close chat">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* ─── Error ─── */}
              {errorMessage ? (
                <div className="relative z-10 mx-5 mt-3 rounded-2xl border border-amber-400/15 bg-amber-500/10 px-4 py-2.5 text-[13px] font-semibold text-amber-200 backdrop-blur-md sm:mx-6">
                  {errorMessage}
                </div>
              ) : null}

              {/* ─── Pinned Messages ─── */}
              {pinnedMessages.length ? (
                <div className="relative z-10 mx-5 mt-3 flex gap-3 overflow-x-auto rounded-2xl border border-white/[0.06] bg-white/[0.03] p-3 backdrop-blur-md sm:mx-6">
                  {pinnedMessages.map((m) => (
                    <div
                      key={`pinned-${m._id}`}
                      className="min-w-[200px] rounded-xl border border-[#4A90D9]/15 bg-[#4A90D9]/8 px-3 py-2.5 text-white"
                    >
                      <p className="truncate text-[10px] font-semibold uppercase tracking-[0.18em] text-[#7ab5e8]/70">
                        {m.sender._id === viewerId ? 'Pinned by you' : `Pinned by ${partner.name}`}
                      </p>
                      <p className="mt-1.5 line-clamp-2 text-[12px] font-medium text-white/80">{m.text || 'Pinned GIF'}</p>
                    </div>
                  ))}
                </div>
              ) : null}

              {/* ─── Messages Area ─── */}
              <div className="delivery-chat-scroll relative z-10 flex min-h-0 flex-1 flex-col px-5 pb-4 pt-3 sm:px-6">
                <div className="flex-1 overflow-y-auto px-1 py-3" style={{ scrollbarWidth: 'thin', scrollbarColor: 'rgba(255,255,255,0.06) transparent' }}>
                  {loadingMessages ? (
                    <div className="grid h-full min-h-[280px] place-items-center">
                      <div className="flex items-center gap-3 rounded-full border border-white/[0.06] bg-white/[0.04] px-5 py-3 text-sm font-semibold text-white/50 backdrop-blur-md">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Loading messages
                      </div>
                    </div>
                  ) : messages.length ? (
                    <div className="space-y-[14px]">
                      {messages.map((message, idx) => {
                        const isViewer = message.sender._id === viewerId
                        const seenByPartner = Boolean(partner._id) && message.seenBy.includes(partner._id)
                        const isLastSeenMsg = message._id === lastSeenMessageId
                        const seenAtStr = partner._id ? message.seenAt?.[partner._id] : undefined
                        const ReceiptIcon = seenByPartner ? CheckCheck : Check

                        // Check if same sender as previous
                        const prevMessage = idx > 0 ? messages[idx - 1] : null
                        const isSameSender = prevMessage?.sender._id === message.sender._id
                        const groupSpacing = isSameSender ? '' : 'mt-1'

                        return (
                          <div key={message._id} className={`group flex gap-2 ${isViewer ? 'justify-end' : 'justify-start'} ${groupSpacing}`}>
                            {/* Avatar for incoming — hide if same sender */}
                            {!isViewer ? (
                              isSameSender ? (
                                <div className="w-8 shrink-0" />
                              ) : (
                                <Avatar name={partner.name} image={partner.image} tone="other" />
                              )
                            ) : null}

                            <div className={`flex max-w-[75%] flex-col md:max-w-[60%] ${isViewer ? 'items-end' : 'items-start'}`}>
                              {/* Reply quote */}
                              {message.replyTo ? (
                                <div
                                  className={`mb-1 rounded-xl border px-3 py-1.5 text-[11px] backdrop-blur-md ${
                                    isViewer
                                      ? 'border-[#4A90D9]/15 bg-[#4A90D9]/8 text-[#7ab5e8]/80'
                                      : 'border-white/[0.06] bg-white/[0.03] text-white/50'
                                  }`}
                                >
                                  <span className="font-bold">{message.replyTo.senderName}</span>
                                  <p className="mt-0.5 line-clamp-1 text-[10px] opacity-70">{message.replyTo.text || 'GIF'}</p>
                                </div>
                              ) : null}

                              {/* Bubble */}
                              <div
                                className={`relative overflow-hidden rounded-2xl px-[14px] py-[10px] shadow-lg transition-all ${
                                  isViewer
                                    ? 'rounded-br-[4px] text-white'
                                    : 'rounded-bl-[4px] border border-white/[0.08] text-white/95 backdrop-blur-2xl'
                                }`}
                                style={{
                                  background: isViewer
                                    ? 'linear-gradient(135deg, #4A90D9, #5b7fd9)'
                                    : 'rgba(255,255,255,0.06)',
                                }}
                              >
                                {/* Glass shimmer on incoming */}
                                {!isViewer && (
                                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/[0.04] to-transparent" />
                                )}

                                {/* Header row with actions */}
                                {!isSameSender && (
                                  <div className="mb-1 flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-1.5">
                                      <p className="text-[12px] font-bold">{isViewer ? 'You' : partner.name}</p>
                                      <span className="text-[10px] font-medium text-white/35">{formatMessageTime(message.createdAt ?? message.time)}</span>
                                    </div>
                                  </div>
                                )}

                                {/* Action buttons on hover */}
                                <div className={`absolute right-1 top-1 flex items-center gap-0.5 rounded-lg border border-white/[0.06] bg-black/40 p-0.5 opacity-0 backdrop-blur-md transition-opacity group-hover:opacity-100`}>
                                  <button type="button" onClick={() => { setReplyingTo(message); composerRef.current?.focus() }} className="flex h-6 w-6 items-center justify-center rounded-md text-white/50 transition-colors hover:bg-white/10 hover:text-white" aria-label="Reply"><Reply className="h-3 w-3" /></button>
                                  <button type="button" onClick={() => void handleTogglePin(message)} disabled={pinningMessageId === message._id || message.optimistic} className={`flex h-6 w-6 items-center justify-center rounded-md text-white/50 transition-colors hover:bg-white/10 hover:text-white ${message.isPinned ? 'text-[#4A90D9]' : ''} disabled:cursor-not-allowed disabled:opacity-40`} aria-label={message.isPinned ? 'Unpin' : 'Pin'}>{pinningMessageId === message._id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Pin className="h-3 w-3" />}</button>
                                </div>

                                {/* GIF */}
                                {message.gifUrl ? (
                                  /* eslint-disable-next-line @next/next/no-img-element */
                                  <img src={message.gifUrl} alt={message.text || 'GIF'} className="max-h-[200px] w-full rounded-xl border border-white/[0.06] object-cover" />
                                ) : null}

                                {/* Text */}
                                {message.text ? (
                                  <p className={`relative whitespace-pre-wrap text-[13.5px] leading-relaxed ${message.gifUrl ? 'mt-2' : ''}`}>
                                    {message.text}
                                  </p>
                                ) : null}

                                {/* Inline time for grouped messages */}
                                {isSameSender && (
                                  <span className="mt-0.5 block text-right text-[9px] font-medium text-white/25">
                                    {formatMessageTime(message.createdAt ?? message.time)}
                                  </span>
                                )}
                              </div>

                              {/* ─── Status line ─── */}
                              <div className={`mt-0.5 flex items-center gap-1 px-1 text-[10px] font-medium ${isViewer ? 'justify-end text-white/40' : 'text-white/25'}`}>
                                {isViewer ? (
                                  <>
                                    <ReceiptIcon className={`h-3 w-3 ${seenByPartner ? 'text-blue-400' : ''}`} />
                                    <span>
                                      {seenByPartner
                                        ? isLastSeenMsg
                                          ? formatSeenAgo(seenAtStr)
                                          : 'Seen'
                                        : message.optimistic
                                        ? 'Sending'
                                        : 'Delivered'}
                                    </span>
                                  </>
                                ) : (
                                  <span>{message.isPinned ? 'Pinned' : ''}</span>
                                )}
                              </div>
                            </div>

                            {/* Avatar for outgoing — hide if same sender */}
                            {isViewer ? (
                              isSameSender ? (
                                <div className="w-8 shrink-0" />
                              ) : (
                                <Avatar name={viewerName} image={viewerImage} tone="viewer" />
                              )
                            ) : null}
                          </div>
                        )
                      })}

                      {/* ─── Typing indicator ─── */}
                      {partnerTyping ? (
                        <div className="flex items-end gap-2">
                          <Avatar name={partner.name} image={partner.image} tone="other" />
                          <div className="rounded-2xl rounded-bl-[4px] border border-white/[0.08] bg-white/[0.06] px-4 py-2.5 backdrop-blur-2xl">
                            <TypingDots />
                          </div>
                        </div>
                      ) : null}

                      <div ref={messageEndRef} />
                    </div>
                  ) : (
                    <div className="grid h-full min-h-[320px] place-items-center px-6">
                      <div className="max-w-md text-center">
                        <div
                          className="mx-auto grid h-16 w-16 place-items-center rounded-2xl text-2xl"
                          style={{
                            background: 'linear-gradient(135deg, rgba(74,144,217,0.15), rgba(99,102,241,0.1))',
                            border: '1px solid rgba(74,144,217,0.15)',
                          }}
                        >
                          <MessageCircle className="h-7 w-7 text-[#4A90D9]" />
                        </div>
                        <h3 className="mt-5 text-xl font-extrabold tracking-tight text-white sm:text-2xl">Start the conversation</h3>
                        <p className="mt-3 text-[13px] leading-7 text-white/40">Keep delivery notes in one thread with seen receipts, reply to messages, pinned instructions, and GIFs.</p>
                      </div>
                    </div>
                  )}
                </div>

                {/* ─── Composer ─── */}
                <div
                  className="relative z-10 shrink-0 rounded-2xl border border-white/[0.06] p-3"
                  style={{
                    background: 'rgba(255,255,255,0.03)',
                    backdropFilter: 'blur(20px)',
                  }}
                >
                  {/* Tool buttons */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button type="button" onClick={() => { setShowEmojiPicker((c) => !c); setShowGifPanel(false) }} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10px] font-semibold uppercase tracking-widest transition-all ${showEmojiPicker ? 'border-[#4A90D9]/25 bg-[#4A90D9]/10 text-[#7ab5e8]' : 'border-white/[0.06] bg-white/[0.03] text-white/40 hover:border-white/[0.12] hover:text-white/60'}`}>
                      <Smile className="h-3.5 w-3.5" />Emoji
                    </button>
                    <button type="button" onClick={() => { setShowGifPanel((c) => !c); setShowEmojiPicker(false) }} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10px] font-semibold uppercase tracking-widest transition-all ${showGifPanel ? 'border-[#4A90D9]/25 bg-[#4A90D9]/10 text-[#7ab5e8]' : 'border-white/[0.06] bg-white/[0.03] text-white/40 hover:border-white/[0.12] hover:text-white/60'}`}>
                      <ImagePlus className="h-3.5 w-3.5" />GIF
                    </button>
                    <div className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.04] bg-white/[0.02] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-widest text-white/25">
                      <ShieldCheck className="h-3.5 w-3.5" />Read receipts
                    </div>
                  </div>

                  {/* Emoji picker */}
                  {showEmojiPicker ? (
                    <div className="mt-2 grid grid-cols-6 gap-1 rounded-xl border border-white/[0.06] bg-white/[0.03] p-2 sm:grid-cols-12">
                      {EMOJI_BANK.map((emoji) => (
                        <button key={emoji} type="button" onClick={() => appendEmoji(emoji)} className="rounded-lg border border-white/[0.06] bg-white/[0.03] py-1.5 text-lg transition-all hover:border-[#4A90D9]/20 hover:bg-[#4A90D9]/10 hover:scale-110">{emoji}</button>
                      ))}
                    </div>
                  ) : null}

                  {/* GIF panel */}
                  {showGifPanel ? (
                    <div className="mt-2 rounded-xl border border-white/[0.06] bg-white/[0.03] p-3">
                      <label className="block text-[10px] font-semibold uppercase tracking-widest text-white/35">GIF URL</label>
                      <input value={gifUrlDraft} onChange={(e) => setGifUrlDraft(e.target.value)} placeholder="Paste a GIF link (HTTPS)" className="mt-1.5 w-full rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2.5 text-sm font-medium text-white outline-none transition-all placeholder:text-white/25 focus:border-[#4A90D9]/30 focus:ring-2 focus:ring-[#4A90D9]/15" />
                      {gifPreview ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img src={gifPreview} alt="Preview" className="mt-2 max-h-40 w-full rounded-xl border border-white/[0.06] object-cover" />
                      ) : <p className="mt-2 text-xs text-white/30">Attach a GIF link and it will appear inline.</p>}
                    </div>
                  ) : null}

                  {/* Reply preview */}
                  {replyingTo ? (
                    <div className="mt-2 flex items-center gap-2 rounded-xl border border-[#4A90D9]/15 bg-[#4A90D9]/8 px-3 py-2 backdrop-blur-md">
                      <CornerUpRight className="h-3.5 w-3.5 shrink-0 text-[#7ab5e8]" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[10px] font-bold uppercase tracking-widest text-[#7ab5e8]">{replyingTo.sender._id === viewerId ? 'You' : partner.name}</p>
                        <p className="truncate text-xs text-white/50">{replyingTo.text || 'GIF'}</p>
                      </div>
                      <button type="button" onClick={() => setReplyingTo(null)} className="flex h-6 w-6 items-center justify-center rounded-full bg-white/[0.06] text-white/50 transition-colors hover:bg-white/[0.12] hover:text-white" aria-label="Cancel reply"><X className="h-3 w-3" /></button>
                    </div>
                  ) : null}

                  {/* Text area + send */}
                  <div className="mt-2 flex items-end gap-2">
                    <div
                      className="flex min-h-[44px] flex-1 items-center rounded-2xl px-3"
                      style={{
                        background: 'rgba(255,255,255,0.04)',
                        border: '1px solid rgba(255,255,255,0.06)',
                      }}
                    >
                      <textarea
                        ref={composerRef}
                        value={draft}
                        onChange={(e) => handleDraftChange(e.target.value)}
                        onKeyDown={handleComposerKeyDown}
                        rows={1}
                        placeholder={`Message ${partner.name}...`}
                        className="min-h-[36px] w-full resize-none bg-transparent py-2 text-[13.5px] font-medium text-white outline-none placeholder:text-white/25"
                        style={{ maxHeight: '80px' }}
                      />
                    </div>

                    {gifPreview ? (
                      <div className="inline-flex items-center gap-1.5 rounded-full border border-[#4A90D9]/15 bg-[#4A90D9]/8 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-widest text-[#7ab5e8]">
                        <ImagePlus className="h-3 w-3" />GIF
                        <button type="button" onClick={() => setGifUrlDraft('')} className="ml-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-white/10 text-white/60" aria-label="Remove GIF"><X className="h-2.5 w-2.5" /></button>
                      </div>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => void handleSend()}
                      disabled={(!draft.trim() && !gifPreview) || sending || !room?._id}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white shadow-lg transition-all hover:scale-105 hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:scale-100"
                      style={{
                        background: (!draft.trim() && !gifPreview) || sending
                          ? 'rgba(255,255,255,0.06)'
                          : 'linear-gradient(135deg, #4A90D9, #6366f1)',
                        boxShadow: (!draft.trim() && !gifPreview) || sending
                          ? 'none'
                          : '0 8px 24px -8px rgba(74,144,217,0.4)',
                      }}
                    >
                      {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    </button>
                  </div>

                  <p className="mt-1.5 text-center text-[10px] font-medium text-white/20">Enter to send · Shift+Enter new line</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* ─── Scrollbar Styles ─── */}
      <style jsx global>{`
        .delivery-chat-scroll ::-webkit-scrollbar {
          width: 4px;
        }
        .delivery-chat-scroll ::-webkit-scrollbar-track {
          background: transparent;
        }
        .delivery-chat-scroll ::-webkit-scrollbar-thumb {
          background: rgba(255, 255, 255, 0.06);
          border-radius: 4px;
        }
        .delivery-chat-scroll ::-webkit-scrollbar-thumb:hover {
          background: rgba(255, 255, 255, 0.12);
        }
      `}</style>
    </>
  )
}
