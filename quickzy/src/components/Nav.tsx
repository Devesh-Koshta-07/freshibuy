'use client'
import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, startTransition } from 'react'
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Search, ShoppingCartIcon, User, Users, Package, LogOut, X, Moon, Sun, ClipboardCheck, Menu, LayoutGrid, Store, Heart, TrendingUp, FileCheck2, IndianRupee, Crown, Leaf, Sparkles, Wallet, Rocket, Hexagon } from 'lucide-react';
import Image from 'next/image'
import { AnimatePresence } from 'framer-motion';
import { motion } from 'framer-motion';
import { signOut } from 'next-auth/react';
import { createPortal } from 'react-dom';
import SearchBar from '@/components/SearchBar';
import LocationSelector from '@/components/LocationSelector';
import { CATEGORY_META } from '@/lib/dashboard/categoryMeta';
import { useSelector } from 'react-redux';
import { REALTIME_EVENTS } from '@/lib/realtimeEvents';
import { normalizeRole } from '@/lib/rbac';
import { getSocket } from '@/lib/socket';
import { getCartLineCount } from '@/redux/cartSlice';
import { RootState } from '@/redux/store';
import type { Role } from '@/lib/rbac';




interface IUser {
  _id?: string;
  name: string;
  email: string;
  password?: string;
  mobile?: string;
  role: Role
  image?: string | null;
}

type AdminSidebarActivity = {
  view?: { count?: number; lowStockItems?: number; inactiveGroceries?: number }
  store?: { attention?: boolean }
  orders?: { count?: number }
  seller?: { count?: number }
  moderation?: { count?: number; enabled?: boolean }
}

function Nav({
  user,
  onMenuChange,
  cartBadgeCount,
}: {
  user: IUser | null
  onMenuChange?: (menu: string) => void
  cartBadgeCount?: number
}) {
  const isGuest = !user;
  const normalizedRole = user ? normalizeRole(user.role) : null
  const isConsumerRole = isGuest || normalizedRole === 'user'
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const hasMounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  )
  const [open, setOpen] = useState(false)
  const profileDropDown = useRef<HTMLDivElement>(null)
  const profileButtonRef = useRef<HTMLButtonElement>(null)
  const [searchBarOpen, setSearchBarOpen] = useState(false)
  const [locationDropdownOpen, setLocationDropdownOpen] = useState(false)
  const [scrollProgress, setScrollProgress] = useState(0)
  const [isNavHovered, setIsNavHovered] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const trayRef = useRef<HTMLDivElement>(null)
  const trayDragState = useRef({ isDown: false, startX: 0, scrollLeft: 0, dragged: false })

  const handleTrayWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (trayRef.current) {
      e.preventDefault()
      trayRef.current.scrollBy({ left: e.deltaY !== 0 ? e.deltaY : e.deltaX, behavior: 'smooth' })
    }
  }

  const handleTrayMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!trayRef.current) return
    trayDragState.current = {
      isDown: true,
      startX: e.pageX - trayRef.current.offsetLeft,
      scrollLeft: trayRef.current.scrollLeft,
      dragged: false,
    }
    trayRef.current.style.cursor = 'grabbing'
    trayRef.current.style.userSelect = 'none'
  }

  const handleTrayMouseLeave = () => {
    trayDragState.current.isDown = false
    if (trayRef.current) {
      trayRef.current.style.cursor = 'grab'
      trayRef.current.style.userSelect = ''
    }
  }

  const handleTrayMouseUp = () => {
    trayDragState.current.isDown = false
    if (trayRef.current) {
      trayRef.current.style.cursor = 'grab'
      trayRef.current.style.userSelect = ''
    }
  }

  const handleTrayMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!trayDragState.current.isDown || !trayRef.current) return
    e.preventDefault()
    const x = e.pageX - trayRef.current.offsetLeft
    const walk = (x - trayDragState.current.startX) * 1.5
    if (Math.abs(walk) > 3) trayDragState.current.dragged = true
    trayRef.current.scrollLeft = trayDragState.current.scrollLeft - walk
  }

  const handleTrayLinkClick = (e: React.MouseEvent) => {
    if (trayDragState.current.dragged) {
      e.preventDefault()
      trayDragState.current.dragged = false
    }
  }
  const [profileMenuPosition, setProfileMenuPosition] = useState<{
    top: number
    left: number
    width: number
    maxHeight: number
  } | null>(null)
  const [sidebarActivity, setSidebarActivity] = useState<AdminSidebarActivity>({})
  const [activeMenu, setActiveMenu] = useState(() => {
    if (!user || (user.role !== "admin" && user.role !== "superadmin")) return "catalog"

    if (pathname.startsWith("/admin/manage-orders")) {
      return "orders"
    }
    if (pathname.startsWith("/admin/demand-feed")) {
      return "demand"
    }
    if (pathname.startsWith("/admin/listings")) {
      return "listings"
    }
    if (pathname.startsWith("/admin/manage-groceries")) {
      return "catalog"
    }
    if (pathname.startsWith("/admin/store-profile")) {
      return "store"
    }
    if (pathname.startsWith("/admin/add-grocery")) {
      return "listings"
    }

    return "catalog"
  })
  const isDarkMode = useSyncExternalStore(
    (onStoreChange) => {
      if (typeof window === 'undefined') return () => {}

      const handleThemeChange = () => onStoreChange()
      const handleStorage = (event: StorageEvent) => {
        if (event.key && event.key !== 'theme') return
        onStoreChange()
      }

      window.addEventListener('storage', handleStorage)
      window.addEventListener('freshiby-theme-change', handleThemeChange)
      return () => {
        window.removeEventListener('storage', handleStorage)
        window.removeEventListener('freshiby-theme-change', handleThemeChange)
      }
    },
    () => {
      if (typeof window === 'undefined') return false
      return localStorage.getItem("theme") === "dark"
    },
    () => false,
  )
  const {cartData}=useSelector((state:RootState)=>state.cart)
  const cartItemCount =
    typeof cartBadgeCount === 'number' ? Math.max(0, Math.floor(cartBadgeCount)) : getCartLineCount(cartData)
  const currentSearchQuery = searchParams.get('q') ?? ''

  const refreshSidebarActivity = useCallback(async () => {
    if (!user || (user.role !== 'admin' && user.role !== 'superadmin')) return

    try {
      const response = await fetch('/api/admin/sidebar-activity', { cache: 'no-store', credentials: 'include' })
      const payload = (await response.json().catch(() => null)) as { sections?: AdminSidebarActivity } | null
      const sections = payload?.sections
      if (!response.ok || !sections) return
      startTransition(() => {
        setSidebarActivity(sections)
      })
    } catch {
      return
    }
  }, [user])

  const getMenuBadge = useCallback((itemId: string) => {
    if (!user || (user.role !== 'admin' && user.role !== 'superadmin')) return null

    if (itemId === 'catalog') {
      const count = Number(sidebarActivity.view?.count ?? 0)
      return count > 0 ? { count, tone: 'warning' as const } : null
    }

    if (itemId === 'store') {
      return sidebarActivity.store?.attention ? { dot: true, tone: 'warning' as const } : null
    }

    if (itemId === 'orders') {
      const count = Number(sidebarActivity.orders?.count ?? 0)
      return count > 0 ? { count, tone: 'primary' as const } : null
    }

    return null
  }, [sidebarActivity, user])

  const handleMenuChange = (id: string) => {
    setActiveMenu(id)
    if (id === 'catalog') {
      setMenuOpen(false)
      router.push('/admin/manage-groceries')
      return
    }
    if (id === 'listings') {
      setMenuOpen(false)
      router.push('/admin/listings')
      return
    }
    if (id === 'demand') {
      setMenuOpen(false)
      router.push('/admin/demand-feed')
      return
    }
    if (id === 'store') {
      setMenuOpen(false)
      router.push('/admin/store-profile')
      return
    }
    if (id === 'orders') {
      setMenuOpen(false)
      router.push('/admin/manage-orders')
      return
    }
    if (id === 'boosts') {
      setMenuOpen(false)
      router.push('/admin/boosts')
      return
    }
    if (onMenuChange) {
      setMenuOpen(false)
      onMenuChange(id)
      return
    }
    setMenuOpen(false)
    router.push(`/dashboard?section=${encodeURIComponent(id)}`)
  }

  useEffect(() => {
    if (!user || (user.role !== 'admin' && user.role !== 'superadmin')) return

    const bootstrapRefreshTimer = window.setTimeout(() => {
      void refreshSidebarActivity()
    }, 0)

    const socket = getSocket()
    const handleSidebarRefresh = () => {
      void refreshSidebarActivity()
    }

    socket.on(REALTIME_EVENTS.adminSidebarRefresh, handleSidebarRefresh)

    const interval = window.setInterval(() => {
      void refreshSidebarActivity()
    }, 8000)

    return () => {
      socket.off(REALTIME_EVENTS.adminSidebarRefresh, handleSidebarRefresh)
      window.clearInterval(interval)
      window.clearTimeout(bootstrapRefreshTimer)
    }
  }, [refreshSidebarActivity, user])

  useEffect(() => {
    if (!open) return

    const updateProfileMenuPosition = () => {
      const trigger = profileButtonRef.current
      if (!trigger) return

      const rect = trigger.getBoundingClientRect()
      const viewportPadding = 12
      const width = Math.min(340, window.innerWidth - viewportPadding * 2)
      const left = Math.min(
        Math.max(viewportPadding, rect.right - width),
        Math.max(viewportPadding, window.innerWidth - width - viewportPadding),
      )
      const top = rect.bottom + 14
      const maxHeight = Math.max(280, window.innerHeight - top - viewportPadding)

      setProfileMenuPosition({ top, left, width, maxHeight })
    }

    updateProfileMenuPosition()
    window.addEventListener('resize', updateProfileMenuPosition)
    window.addEventListener('scroll', updateProfileMenuPosition, true)

    return () => {
      window.removeEventListener('resize', updateProfileMenuPosition)
      window.removeEventListener('scroll', updateProfileMenuPosition, true)
    }
  }, [open])

  const sidebarMenuItems = [
    { id: 'catalog', label: 'Approved Catalog', icon: LayoutGrid },
    { id: 'listings', label: 'Submit Listings', icon: FileCheck2 },
    { id: 'demand', label: 'Demand Signals', icon: TrendingUp },
    { id: 'boosts', label: 'Boosts', icon: Rocket },
    { id: 'store', label: 'Store Profile', icon: Store },
    { id: 'orders', label: 'Manage Orders', icon: ClipboardCheck },
  ]

  const sideBar = menuOpen ? createPortal(
    <AnimatePresence>
      {/* Dark overlay - click to close */}
      <motion.div
        key="sidebar-overlay"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.25 }}
        className="fixed inset-0 z-[998] bg-black/55 backdrop-blur-sm"
        onClick={() => setMenuOpen(false)}
      />

      {/* Glassmorphism Sidebar */}
      <motion.aside
        key="sidebar-panel"
        initial={{ x: -300, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: -300, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 300, damping: 30 }}
        className="fixed left-0 top-0 z-[999] flex h-screen w-[296px] flex-col overflow-hidden border-r border-white/12 px-5 py-4 select-none
            bg-[linear-gradient(180deg,rgba(245,114,10,0.98)_0%,rgba(224,94,0,0.96)_48%,rgba(245,114,10,0.98)_100%)]
            text-white
            shadow-[0_30px_80px_-28px_rgba(0,0,0,0.46)]
            backdrop-blur-2xl
            sm:w-[296px] max-sm:w-[272px]"
        onClick={(e: React.MouseEvent) => e.stopPropagation()}
      >
        {/* Diagonal gradient glow overlay */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: 'linear-gradient(135deg, rgba(255,255,255,0.18) 0%, rgba(255,255,255,0.04) 40%, transparent 74%)' }}
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: 'radial-gradient(ellipse at 20% 0%, rgba(255,255,255,0.14) 0%, transparent 55%)' }}
        />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-[linear-gradient(180deg,transparent_0%,rgba(0,0,0,0.18)_100%)]" />

        {/* Window Dots */}
        <div className="relative z-10 mb-5 flex items-center gap-2">
          <span className="h-3 w-3 rounded-full bg-white/80" />
          <span className="h-3 w-3 rounded-full bg-[#FBBF24]" />
          <span className="h-3 w-3 rounded-full bg-[#22C55E]" />
          <button
            className="ml-auto flex h-9 w-9 items-center justify-center rounded-full border border-white/14 bg-black/15 text-white/82 transition-colors hover:bg-black/25 hover:text-white"
            onClick={() => setMenuOpen(false)}
          >
            <X size={18} />
          </button>
        </div>

        {/* Logo */}
        <div className="relative z-10 mb-5 rounded-2xl border border-white/14 bg-black/14 px-4 py-3.5 shadow-[0_16px_34px_rgba(0,0,0,0.16)]">
          <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
              <div className="freshiby-display text-[22px] font-semibold tracking-[-0.04em] text-white">
                Freshiby <span className="text-[#FBBF24]">Store Ops</span>
              </div>
              <p className="mt-1 text-[11px] uppercase tracking-[0.18em] text-white/66">
                Approval-First Seller Console
              </p>
            </div>
            <div className="grid h-10 w-10 place-items-center rounded-2xl bg-[rgba(255,255,255,0.16)] text-white shadow-[0_18px_32px_rgba(0,0,0,0.18)]">
              <Leaf className="h-4 w-4" />
            </div>
          </div>
        </div>

        {/* Profile Section */}
        <div className="relative z-10 mb-5 flex items-center gap-3 rounded-[22px] border border-white/14 bg-black/12 px-3 py-3 shadow-[0_16px_30px_rgba(0,0,0,0.14)]">
          <div className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/16 text-lg font-bold text-white shadow-[0_14px_24px_rgba(0,0,0,0.16)]">
            {user?.image ? (
              <Image src={user.image} alt={user?.name || 'admin'} fill className="object-cover" />
            ) : (
              <span>{(user?.name?.[0] || 'A').toUpperCase()}</span>
            )}
          </div>
          <div className="flex flex-col">
            <span className="text-[14px] font-semibold leading-tight text-white">{user?.name || 'Admin'}</span>
            <span className="mt-0.5 text-[12px] text-white/68">Store Management</span>
          </div>
        </div>

        {/* Menu Divider */}
        <div className="relative z-10 flex items-center gap-3 mb-3 px-1">
          <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/68">Menu</span>
          <div className="h-px flex-1 bg-gradient-to-r from-white/28 to-transparent" />
        </div>

        {/* Menu Items */}
        <nav className="relative z-10 flex-1 overflow-y-auto overscroll-contain [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden flex flex-col gap-2 pr-0.5">
          {sidebarMenuItems.map((item) => {
            const isActive = activeMenu === item.id;
            const Icon = item.icon;
            const badge = getMenuBadge(item.id);
            return (
              <button
                key={item.id}
                onClick={() => handleMenuChange(item.id)}
                className={`group flex items-center gap-3 w-full px-4 py-3 rounded-[22px] transition-all duration-300 ease-out cursor-pointer border ${isActive
                    ? 'border-[#4ADE80]/28 bg-[linear-gradient(135deg,rgba(15,26,15,0.96)_0%,rgba(28,43,28,0.94)_100%)] shadow-[0_18px_34px_rgba(0,0,0,0.24)]'
                  : 'border-transparent bg-black/6 hover:border-white/14 hover:bg-black/14'
                  }`}
              >
                <div
                  className={`flex items-center justify-center w-10 h-10 rounded-[18px] transition-all duration-300 ease-out ${isActive
                    ? 'bg-[linear-gradient(135deg,#22C55E_0%,#16A34A_100%)] shadow-[0_0_18px_rgba(34,197,94,0.28)]'
                    : 'bg-white/14 group-hover:bg-white/18'
                    }`}
                >
                  <Icon
                    size={18}
                    strokeWidth={1.8}
                    className={`transition-all duration-300 ${isActive
                      ? 'text-white'
                      : 'text-white/88 group-hover:text-white'
                      }`}
                  />
                </div>
                <div className="min-w-0 flex-1 flex items-center gap-2.5">
                  <span
                    className={`truncate text-[13px] font-semibold transition-all duration-300 ${isActive
                      ? 'text-white'
                      : 'text-white/84 group-hover:text-white'
                      }`}
                  >
                    {item.label}
                  </span>
                  {badge?.count ? (
                    <span
                      className={`ml-auto inline-flex h-7 min-w-7 items-center justify-center rounded-full px-2.5 text-[11px] font-bold ${
                        badge.tone === 'warning'
                            ? 'bg-[#FBBF24]/18 text-white ring-1 ring-white/14'
                            : 'bg-white/14 text-white ring-1 ring-white/14'
                      }`}
                    >
                      {badge.count > 99 ? '99+' : badge.count}
                    </span>
                  ) : badge?.dot ? (
                    <span className="ml-auto h-2.5 w-2.5 rounded-full bg-[#22C55E] shadow-[0_0_10px_rgba(34,197,94,0.35)]" />
                  ) : null}
                </div>
              </button>
            );
          })}
        </nav>

        {/* Bottom Logout */}
        <div className="relative z-10 mt-4 border-t border-white/14 pb-1 pt-4">
          <button
            onClick={() => {
              setMenuOpen(false)
              signOut({ callbackUrl: "/signin" })
            }}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/14 bg-black/12 px-3 py-3 text-white transition-all duration-200 hover:bg-black/22"
          >
            <LogOut size={16} strokeWidth={1.9} className="text-[#F43F5E]" />
            <span className="text-sm font-medium">Log Out</span>
          </button>
        </div>
      </motion.aside>
    </AnimatePresence>,
    document.body
  ) : null

  useEffect(() => {
    let ticking = false
    const handleScroll = () => {
      if (ticking) return
      ticking = true
      requestAnimationFrame(() => {
        const y = window.scrollY
        // Transition starts at 80px, completes at 600px for a smooth orange->dark shift
        const progress = Math.min(Math.max((y - 80) / 520, 0), 1)
        setScrollProgress(progress)
        ticking = false
      })
    }

    handleScroll()
    window.addEventListener("scroll", handleScroll, { passive: true })
    return () => window.removeEventListener("scroll", handleScroll)
  }, [])
  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle("dark", isDarkMode)
  }, [isDarkMode])
  const toggleDarkMode = () => {
    const root = document.documentElement
    root.classList.add("theme-switching")
    const nextTheme = !isDarkMode ? "dark" : "light"
    localStorage.setItem("theme", nextTheme)
    window.dispatchEvent(new Event("freshiby-theme-change"))
    window.setTimeout(() => {
      root.classList.remove("theme-switching")
    }, 620)
  }
  const effectiveProgress = isNavHovered ? 0 : scrollProgress
  const navScale = 1 - 0.03 * effectiveProgress
  const navHeight = 72 - 12 * effectiveProgress
  const navY = -2 * effectiveProgress
  const navOpacity = 1
  const contentScale = 1 - 0.06 * effectiveProgress
  const trayTop = navHeight + navY - 2
  const trayPaddingY = 10 - 4 * effectiveProgress
  const trayCompact = effectiveProgress > 0.55
  const showTrayIcons = effectiveProgress < 0.48 || isNavHovered
  // Orange fades out, dark glass fades in
  const orangeAlpha = 0.95 * (1 - effectiveProgress)
  const darkAlpha = 0.85 * effectiveProgress
  const maskEdge = 6 * effectiveProgress
  const showConsumerTray =
    isConsumerRole &&
    (pathname === '/dashboard' || pathname.startsWith('/dashboard/category/'))

  const consumerTrayItems = useMemo<
    Array<{
      key: string
      label: string
      href: string
      icon: React.ComponentType<{ className?: string }>
      active: boolean
      highlight?: boolean
    }>
  >(
    () => [
      {
        key: 'for-you',
        label: 'For You',
        href: '/dashboard',
        icon: LayoutGrid,
        active: pathname === '/dashboard',
      },
      ...CATEGORY_META.slice(0, 5).map((category) => ({
        key: category.slug,
        label: category.railLabel,
        href: `/dashboard/category/${category.slug}`,
        icon: category.icon,
        active: pathname.startsWith(`/dashboard/category/${category.slug}`),
      })),
      {
        key: 'freshpulse',
        label: 'FreshPulse',
        href: '/demand',
        icon: TrendingUp,
        active: pathname === '/demand',
        highlight: true,
      },
      {
        key: 'pulse',
        label: 'PULSE 3.0',
        href: '/pulse',
        icon: Hexagon,
        active: pathname === '/pulse',
        highlight: true,
      },
      {
        key: 'group-buy',
        label: 'Group Buy',
        href: '/group-buy',
        icon: Users,
        active: pathname === '/group-buy',
      },
      {
        key: 'pro',
        label: 'Pro',
        href: '/pro',
        icon: Crown,
        active: pathname === '/pro',
      },
    ],
    [pathname],
  )

  const hideConsumerTray = menuOpen || open || searchBarOpen || locationDropdownOpen
  const isProfileMenuVisible =
    open && !menuOpen && !searchBarOpen && !locationDropdownOpen && typeof document !== 'undefined'

  const profileMenu = !isGuest && isProfileMenuVisible && profileMenuPosition
    ? createPortal(
        <AnimatePresence>
          <motion.div
            key="profile-menu-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-[1640]"
            onClick={() => setOpen(false)}
          />
          <motion.div
            key="profile-menu-panel"
            initial={{ opacity: 0, y: -12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.24 }}
            exit={{ opacity: 0, y: -10, scale: 0.96 }}
            style={{
              position: 'fixed',
              top: profileMenuPosition.top,
              left: profileMenuPosition.left,
              width: profileMenuPosition.width,
              zIndex: 1650,
            }}
            className="overflow-hidden rounded-[24px] border border-[var(--freshiby-border)] bg-[rgba(15,26,15,0.96)] p-2.5 shadow-[0_28px_70px_-34px_rgba(0,0,0,0.42)] backdrop-blur-2xl"
            onClick={(event: React.MouseEvent) => event.stopPropagation()}
          >
            <div className="pointer-events-none absolute -left-10 top-0 h-28 w-28 rounded-full bg-[rgba(245,114,10,0.2)] blur-3xl" />
            <div className="pointer-events-none absolute bottom-0 right-0 h-28 w-28 rounded-full bg-[rgba(34,197,94,0.12)] blur-3xl" />

            <div
              ref={profileDropDown}
              className="freshiby-luxe-scroll relative z-[1] rounded-[20px] border border-[var(--freshiby-border)] bg-[rgba(28,43,28,0.84)] p-4"
              style={{ maxHeight: profileMenuPosition.maxHeight, overflowY: 'auto' }}
            >
              <div className='flex items-start gap-3'>
                <div className='relative h-14 w-14 overflow-hidden rounded-[20px] border border-[var(--freshiby-border)] bg-[rgba(255,255,255,0.08)]'>
                  {user?.image ? <Image src={user.image} alt='user' fill className='object-cover' /> : <User className='m-auto h-6 w-6 text-white' />}
                </div>
                <div className='min-w-0 flex-1'>
                  <p className='truncate text-lg font-semibold tracking-[-0.03em] text-white'>{user?.name}</p>
                  <p className='mt-1 text-sm capitalize text-[var(--freshiby-text-muted)]'>{user?.role}</p>
                  <p className='mt-2 text-xs text-[var(--freshiby-text-soft)]'>
                    {normalizedRole === 'user'
                      ? 'Rewards, subscriptions, orders, and FreshPulse tools in one place.'
                      : 'Account controls and operations tools in one place.'}
                  </p>
                </div>
              </div>

              <div className='my-4 h-px bg-[var(--freshiby-border)]' />

              <div className='space-y-2'>
                {normalizedRole === "user" && <Link href={"/user/account"} className='group flex items-center justify-between gap-3 rounded-[18px] border border-transparent px-3 py-3 text-white transition hover:border-[var(--freshiby-border)] hover:bg-white/6' onClick={() => setOpen(false)}>
                  <span className='flex items-center gap-3'>
                    <User className='h-5 w-5 text-[#FBBF24]' />
                    <span className='font-medium'>My Account</span>
                  </span>
                  <span className='text-xs uppercase tracking-[0.18em] text-[var(--freshiby-text-soft)] transition group-hover:text-white'>Open</span>
                </Link>}

                {normalizedRole === "user" && <Link href={"/user/my-order"} className='group flex items-center justify-between gap-3 rounded-[18px] border border-transparent px-3 py-3 text-white transition hover:border-[var(--freshiby-border)] hover:bg-white/6' onClick={() => setOpen(false)}>
                  <span className='flex items-center gap-3'>
                    <Package className='h-5 w-5 text-[#4ADE80]' />
                    <span className='font-medium'>My Orders</span>
                  </span>
                  <span className='text-xs uppercase tracking-[0.18em] text-[var(--freshiby-text-soft)] transition group-hover:text-white'>Track</span>
                </Link>}

                {normalizedRole === "user" && <Link href={"/demand"} className='group flex items-center justify-between gap-3 rounded-[18px] border border-transparent px-3 py-3 text-white transition hover:border-[var(--freshiby-border)] hover:bg-white/6' onClick={() => setOpen(false)}>
                  <span className='flex items-center gap-3'>
                    <TrendingUp className='h-5 w-5 text-[#FBBF24]' />
                    <span className='font-medium'>FreshPulse</span>
                  </span>
                  <span className='text-xs uppercase tracking-[0.18em] text-[var(--freshiby-text-soft)] transition group-hover:text-white'>Explore</span>
                </Link>}

                {normalizedRole === "user" && <Link href={"/pulse"} className='group flex items-center justify-between gap-3 rounded-[18px] border border-transparent px-3 py-3 text-white transition hover:border-[var(--freshiby-border)] hover:bg-white/6' onClick={() => setOpen(false)}>
                  <span className='flex items-center gap-3'>
                    <Hexagon className='h-5 w-5 text-[#A78BFA]' />
                    <span className='font-medium'>PULSE Network</span>
                  </span>
                  <span className='text-xs uppercase tracking-[0.18em] text-[var(--freshiby-text-soft)] transition group-hover:text-white'>DGP</span>
                </Link>}

                {normalizedRole === "user" && <Link href={"/for-you"} className='group flex items-center justify-between gap-3 rounded-[18px] border border-transparent px-3 py-3 text-white transition hover:border-[var(--freshiby-border)] hover:bg-white/6' onClick={() => setOpen(false)}>
                  <span className='flex items-center gap-3'>
                    <Sparkles className='h-5 w-5 text-[#A78BFA]' />
                    <span className='font-medium'>For You</span>
                  </span>
                  <span className='text-xs uppercase tracking-[0.18em] text-[var(--freshiby-text-soft)] transition group-hover:text-white'>AI Picks</span>
                </Link>}

                {normalizedRole === "user" && <Link href={"/user/wallet"} className='group flex items-center justify-between gap-3 rounded-[18px] border border-transparent px-3 py-3 text-white transition hover:border-[var(--freshiby-border)] hover:bg-white/6' onClick={() => setOpen(false)}>
                  <span className='flex items-center gap-3'>
                    <Wallet className='h-5 w-5 text-[#4ADE80]' />
                    <span className='font-medium'>Wallet & Credits</span>
                  </span>
                  <span className='text-xs uppercase tracking-[0.18em] text-[var(--freshiby-text-soft)] transition group-hover:text-white'>Balance</span>
                </Link>}

                {normalizedRole === "user" && <Link href={"/pro"} className='group flex items-center justify-between gap-3 rounded-[18px] border border-transparent px-3 py-3 text-white transition hover:border-[var(--freshiby-border)] hover:bg-white/6' onClick={() => setOpen(false)}>
                  <span className='flex items-center gap-3'>
                    <Crown className='h-5 w-5 text-[#FBBF24]' />
                    <span className='font-medium'>Pro Membership</span>
                  </span>
                  <span className='text-xs uppercase tracking-[0.18em] text-[var(--freshiby-text-soft)] transition group-hover:text-white'>Unlock</span>
                </Link>}

                {normalizedRole === "deliveryboy" && <Link href={"/delivery/current-order"} className='group flex items-center justify-between gap-3 rounded-[18px] border border-transparent px-3 py-3 text-[var(--freshiby-primary)] transition hover:border-[var(--freshiby-border)] hover:bg-white/70' onClick={() => setOpen(false)}>
                  <span className='flex items-center gap-3'>
                    <Package className='h-5 w-5 text-[var(--freshiby-primary)]' />
                    <span className='font-medium'>Current Delivery</span>
                  </span>
                  <span className='text-xs uppercase tracking-[0.18em] text-[var(--freshiby-text-soft)] transition group-hover:text-[var(--freshiby-primary)]'>Open</span>
                </Link>}

                {normalizedRole === "deliveryboy" && <Link href={"/delivery/earnings"} className='group flex items-center justify-between gap-3 rounded-[18px] border border-transparent px-3 py-3 text-[var(--freshiby-primary)] transition hover:border-[var(--freshiby-border)] hover:bg-white/70' onClick={() => setOpen(false)}>
                  <span className='flex items-center gap-3'>
                    <IndianRupee className='h-5 w-5 text-[var(--freshiby-accent-deep)]' />
                    <span className='font-medium'>Earnings</span>
                  </span>
                  <span className='text-xs uppercase tracking-[0.18em] text-[var(--freshiby-text-soft)] transition group-hover:text-[var(--freshiby-primary)]'>Ledger</span>
                </Link>}
              </div>

              <div className='my-4 h-px bg-[var(--freshiby-border)]' />

              <button
                className='flex w-full items-center justify-between gap-3 rounded-[18px] border border-transparent px-3 py-3 text-left text-white transition hover:border-[var(--freshiby-border)] hover:bg-white/6'
                onClick={() => {
                  toggleDarkMode()
                  setOpen(false)
                }}
              >
                <span className='flex items-center gap-3'>
                  {isDarkMode ? <Sun className='h-5 w-5 text-[#FBBF24]' /> : <Moon className='h-5 w-5 text-white' />}
                  <span className='font-medium'>{isDarkMode ? "Light Mode" : "Dark Mode"}</span>
                </span>
                <span className='text-xs uppercase tracking-[0.18em] text-[var(--freshiby-text-soft)]'>Theme</span>
              </button>

              <button
                className='mt-2 flex w-full items-center justify-between gap-3 rounded-[18px] border border-white/10 bg-white/6 px-3 py-3 text-left text-white transition hover:bg-white/10'
                onClick={() => {
                  setOpen(false)
                  signOut({ callbackUrl: "/signin" })
                }}
              >
                <span className='flex items-center gap-3'>
                  <LogOut className='h-5 w-5 text-[#F43F5E]' />
                  <span className='font-medium'>Log Out</span>
                </span>
                <span className='text-xs uppercase tracking-[0.18em] text-[#F43F5E]'>Exit</span>
              </button>
            </div>
          </motion.div>,
        </AnimatePresence>,
        document.body,
      )
    : null

  return (
    <>
      <motion.div
        initial={{ opacity: 0, y: -24, scale: 0.98 }}
        animate={{
        y: navY,
        scale: navScale,
        height: navHeight,
        opacity: navOpacity,
      }}
      transition={{ type: "spring", stiffness: 220, damping: 30, mass: 0.7 }}
      onHoverStart={() => setIsNavHovered(true)}
      onHoverEnd={() => setIsNavHovered(false)}
      className={`fixed left-1/2 top-3 z-[1500] flex w-[calc(100%-1rem)] max-w-[96rem] -translate-x-1/2 items-center overflow-visible rounded-[28px] border border-white/10 px-4 md:px-6 transition-opacity duration-200 supports-[backdrop-filter]:backdrop-blur-2xl ${menuOpen ? 'pointer-events-none invisible opacity-0' : 'visible opacity-100'}`}
      style={{
        background: [
          `radial-gradient(circle at 12% 0%, rgba(255,255,255,${0.12 + orangeAlpha * 0.06}), transparent 28%)`,
          `radial-gradient(circle at 100% 0%, rgba(255,255,255,${0.04 + darkAlpha * 0.03}), transparent 24%)`,
          `linear-gradient(135deg, rgba(245,114,10,${0.94 - effectiveProgress * 0.08}), rgba(224,94,0,${0.88 - effectiveProgress * 0.04}))`,
        ].join(', '),
        boxShadow: 'var(--freshiby-nav-shadow)',
        WebkitMaskImage: (open || searchBarOpen || locationDropdownOpen)
          ? "none"
          : `linear-gradient(to right, transparent 0%, black ${maskEdge}%, black ${100 - maskEdge}%, transparent 100%)`,
        maskImage: (open || searchBarOpen || locationDropdownOpen)
          ? "none"
          : `linear-gradient(to right, transparent 0%, black ${maskEdge}%, black ${100 - maskEdge}%, transparent 100%)`,
      }}
    >
      <motion.div
        className='mx-auto flex w-full max-w-[90rem] items-center gap-3 md:gap-5'
        animate={{ scale: contentScale }}
        transition={{ type: "spring", stiffness: 240, damping: 30, mass: 0.7 }}
      >
        <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.98 }}>
          <Link
            href={user?.role === "admin" ? "/dashboard" : "/dashboard"}
            className='group inline-flex items-center gap-3 text-white transition-transform'
          >
            <span className='inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[rgba(255,255,255,0.16)] text-white shadow-[0_18px_34px_rgba(0,0,0,0.18)]'>
              <Leaf className='h-5 w-5' />
            </span>
            <span className='flex flex-col'>
              <span className='freshiby-display text-[1.65rem] font-semibold leading-none tracking-[-0.06em] sm:text-[1.9rem]'>
                Fresh<span className="text-[#FBBF24]">iby</span>
              </span>
              <span className='hidden text-[10px] font-semibold uppercase tracking-[0.22em] text-white/76 sm:block'>
                Fresh groceries in minutes
              </span>
            </span>
          </Link>
        </motion.div>

        {/* Location selector - Blinkit style */}
        {isConsumerRole && (
          <div className="hidden md:block shrink-0 relative z-[1]">
            <LocationSelector onOpenChange={setLocationDropdownOpen} />
          </div>
        )}

        {isConsumerRole && <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.12, duration: 0.35 }}
          className='hidden md:block flex-1 max-w-xl'
        >
          <SearchBar initialQuery={currentSearchQuery} />
        </motion.div>}

          <div className='ml-auto flex items-center relative gap-3 md:gap-6 shrink-0'>

            {isConsumerRole && <motion.div
              whileHover={{ scale: 1.08 }}
              whileTap={{ scale: 0.95 }}
              className='freshiby-icon-button max-md:flex md:!hidden'
              onClick={() => { router.push('/search') }}
            >
              <Search className='h-5 w-5 text-[var(--freshiby-primary)]' />
            </motion.div>}

            {/* Guest: show sign-in button */}
            {isGuest && (
              <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}>
                <Link
                  href="/signin"
                  className="freshiby-button-primary rounded-full px-5 text-sm"
                >
                  <User className="h-4 w-4" />
                  Sign In
                </Link>
              </motion.div>
            )}

            {/* Wishlist icon */}
            {!isGuest && normalizedRole === "user" && <motion.div whileHover={{ scale: 1.08 }} whileTap={{ scale: 0.95 }}>
              <Link href={"/user/wishlist"} className='freshiby-icon-button relative'>
                <Heart className='h-5 w-5 text-[var(--freshiby-error)]' />
              </Link>
            </motion.div>}

            {!isGuest && normalizedRole === "user" && <motion.div whileHover={{ scale: 1.08 }} whileTap={{ scale: 0.95 }}>
              <Link href={"/user/cart"} className='freshiby-icon-button relative'>
                <ShoppingCartIcon className='h-5 w-5 text-white' />
                {hasMounted && cartItemCount > 0 ? (
                <span className='freshiby-cart-badge absolute -right-1 -top-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#22C55E] px-1 text-[11px] font-semibold text-white shadow-[0_10px_20px_rgba(34,197,94,0.28)]'>
                  {cartItemCount}
                </span>
              ) : null}
            </Link>
          </motion.div>}

          {!isGuest && (user?.role == "admin" || user?.role == "superadmin") && <>
            {/* Inline menu buttons - visible on xl+ screens */}
            <div className='hidden xl:flex items-center gap-1'>
              {sidebarMenuItems.map((item) => {
                const isActive = activeMenu === item.id
                const Icon = item.icon
                const badge = getMenuBadge(item.id)
                return (
                  <motion.button
                    key={item.id}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => handleMenuChange(item.id)}
                    className={`flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold transition-all duration-200 cursor-pointer
                      ${isActive
                        ? 'bg-[#22C55E] text-white shadow-[0_18px_32px_rgba(34,197,94,0.24)]'
                        : 'border border-white/12 bg-black/12 text-white/88 hover:bg-black/22'
                      }`}
                  >
                    <Icon size={15} strokeWidth={2} />
                    <span className='hidden lg:inline'>{item.label}</span>
                    {badge?.count ? (
                      <span
                        className={`inline-flex min-w-[1.25rem] items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                          isActive
                            ? 'bg-white/18 text-white'
                            : badge.tone === 'warning'
                                ? 'bg-white/16 text-white'
                                : 'bg-white/14 text-white'
                        }`}
                      >
                        {badge.count > 99 ? '99+' : badge.count}
                      </span>
                    ) : badge?.dot ? (
                      <span
                        className={`h-2 w-2 rounded-full ${
                          isActive ? 'bg-white' : 'bg-[#22C55E] shadow-[0_0_10px_rgba(34,197,94,0.42)]'
                        }`}
                      />
                    ) : null}
                  </motion.button>
                )
              })}
            </div>

            {/* Hamburger - only on compact screens */}
            <motion.div
              whileHover={{ scale: 1.08 }}
              whileTap={{ scale: 0.95 }}
              className='freshiby-icon-button cursor-pointer xl:hidden'
              onClick={() => setMenuOpen(prev => !prev)}
            >
              <Menu className='h-5 w-5 text-[var(--freshiby-primary)]' />
            </motion.div>
          </>}


          {!isGuest && <div className='relative'>
            <motion.button
              type='button'
              ref={profileButtonRef}
              whileHover={{ scale: 1.08 }}
              whileTap={{ scale: 0.95 }}
              className='relative flex h-11 w-11 items-center justify-center overflow-hidden rounded-[14px] border border-white/12 bg-black/12 shadow-[0_18px_34px_rgba(0,0,0,0.14)] transition-transform'
              onClick={() => setOpen(prev => !prev)}
            >
              {user?.image ? <Image src={user.image} alt='user' fill className='object-cover' /> : <User className='h-5 w-5 text-white' />}
            </motion.button>
          </div>}
        </div>
        <AnimatePresence>
          {isConsumerRole && searchBarOpen && (
            <motion.div
              initial={{ opacity: 0, y: -10, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.28 }}
              exit={{ opacity: 0, y: -10, scale: 0.95 }}
              className='fixed top-24 left-1/2 z-[1300] w-[min(92vw,560px)] -translate-x-1/2'
            >
              <div className='flex items-start gap-3 rounded-[24px] border border-[var(--freshiby-border)] bg-[rgba(15,26,15,0.96)] p-3 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.42)] backdrop-blur'>
                <SearchBar
                  className='flex-1'
                  onClose={() => setSearchBarOpen(false)}
                  autoFocus
                  initialQuery={currentSearchQuery}
                />
                <button
                  type='button'
                  onClick={() => setSearchBarOpen(false)}
                  className='freshiby-icon-button mt-1 shrink-0 rounded-full'
                >
                  <X className='h-5 w-5' />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        {sideBar}
        {profileMenu}
      </motion.div>
    </motion.div>
      {showConsumerTray ? (
        <motion.div
          initial={{ opacity: 0, y: -12, scale: 0.98 }}
          animate={{
            opacity: hideConsumerTray ? 0 : 1,
            y: hideConsumerTray ? -10 : 0,
            top: trayTop,
          }}
          transition={{ type: 'spring', stiffness: 220, damping: 28, mass: 0.7 }}
          className="fixed left-4 right-4 z-[1490] md:left-8 md:right-8"
          style={{ pointerEvents: hideConsumerTray ? 'none' : 'auto' }}
          onHoverStart={() => setIsNavHovered(true)}
          onHoverEnd={() => setIsNavHovered(false)}
        >
          <div className="absolute left-10 right-10 top-[-10px] h-[14px] rounded-b-[18px] border border-t-0 border-[var(--freshiby-border)] bg-[linear-gradient(180deg,rgba(36,51,36,0.96),rgba(28,43,28,0.88))] shadow-[0_14px_24px_-18px_rgba(0,0,0,0.24)] backdrop-blur-2xl" />
          <motion.div
            animate={{ paddingTop: trayPaddingY, paddingBottom: trayPaddingY }}
            className="group/tray relative overflow-hidden rounded-b-[26px] border border-t-0 border-[var(--freshiby-border)] bg-[linear-gradient(180deg,rgba(36,51,36,0.98),rgba(15,26,15,0.94))] shadow-[0_24px_50px_-32px_rgba(0,0,0,0.32)] backdrop-blur-2xl supports-[backdrop-filter]:backdrop-blur-2xl"
          >
            <div
              ref={trayRef}
              onWheel={handleTrayWheel}
              onMouseDown={handleTrayMouseDown}
              onMouseLeave={handleTrayMouseLeave}
              onMouseUp={handleTrayMouseUp}
              onMouseMove={handleTrayMouseMove}
              className="flex min-w-max items-center gap-1.5 overflow-x-auto px-2 cursor-grab select-none [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {consumerTrayItems.map((item) => {
                const Icon = item.icon
                return (
                  <Link
                    key={item.key}
                    href={item.href}
                    onClick={handleTrayLinkClick}
                    className={`group inline-flex items-center rounded-[18px] px-3 text-sm font-semibold transition ${
                      item.highlight
                        ? item.active
                          ? 'bg-[linear-gradient(135deg,#F5720A_0%,#E05E00_100%)] text-white shadow-[0_18px_34px_rgba(245,114,10,0.22)]'
                          : 'border border-[var(--freshiby-border)] bg-white/6 text-white hover:bg-white/10'
                        : item.active
                          ? 'bg-[#22C55E] text-white shadow-[0_18px_30px_rgba(34,197,94,0.22)]'
                          : 'text-white/82 hover:bg-white/8 hover:text-white'
                    }`}
                    style={{
                      gap: showTrayIcons ? 8 : 0,
                      paddingTop: trayCompact ? 10 : 12,
                      paddingBottom: trayCompact ? 10 : 12,
                    }}
                  >
                    <span className={`grid place-items-center overflow-hidden rounded-full transition-all duration-200 ${
                      item.highlight
                        ? item.active
                          ? 'bg-white/22'
                          : 'bg-white/10'
                        : item.active
                          ? 'bg-white/12'
                          : 'bg-white/10'
                    } ${showTrayIcons ? 'h-8 w-8 opacity-100' : 'h-0 w-0 opacity-0'}`}>
                      <Icon className={`h-4 w-4 ${item.highlight && !item.active ? 'text-[#FBBF24]' : ''}`} />
                    </span>
                    <span className={`whitespace-nowrap transition-all duration-200 ${trayCompact && !isNavHovered ? 'text-[13px]' : ''}`}>
                      {item.label}
                    </span>
                  </Link>
                )
              })}
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </>
  )
}

export default function SuspenseNav(props: React.ComponentProps<typeof Nav>) {
  return (
    <React.Suspense fallback={null}>
      <Nav {...props} />
    </React.Suspense>
  )
}









