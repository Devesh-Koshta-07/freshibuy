'use client'
import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore, startTransition } from 'react'
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Search, ShoppingCartIcon, User, Package, LogOut, X, Moon, Sun, PlusCircle, ClipboardCheck, Menu, ShoppingCart, LayoutGrid, Image as LucideImage, Store, Handshake, ShieldAlert, Heart, IndianRupee } from 'lucide-react';
import Image from 'next/image'
import { AnimatePresence } from 'framer-motion';
import { motion } from 'framer-motion';
import { signOut } from 'next-auth/react';
import { createPortal } from 'react-dom';
import SearchBar from '@/components/SearchBar';
import LocationSelector from '@/components/LocationSelector';
import { useSelector } from 'react-redux';
import { REALTIME_EVENTS } from '@/lib/realtimeEvents';
import { getSocket } from '@/lib/socket';
import { getCartLineCount } from '@/redux/cartSlice';
import { RootState } from '@/redux/store';




interface IUser {
  _id?: string;
  name: string;
  email: string;
  password?: string;
  mobile?: string;
  role: "user" | "deliveryboy" | "admin"
  image?: string;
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
  const [searchBarOpen, setSearchBarOpen] = useState(false)
  const [locationDropdownOpen, setLocationDropdownOpen] = useState(false)
  const [scrollProgress, setScrollProgress] = useState(0)
  const [isNavHovered, setIsNavHovered] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [sidebarActivity, setSidebarActivity] = useState<AdminSidebarActivity>({})
  const [activeMenu, setActiveMenu] = useState(() => {
    if (!user || user.role !== "admin") return "add"

    const section = searchParams.get("section")

    if (pathname.startsWith("/admin/manage-orders")) {
      return "orders"
    }
    if (pathname.startsWith("/admin/seller-requests")) {
      return "seller"
    }
    if (pathname.startsWith("/admin/moderation")) {
      return "moderation"
    }
    if (pathname.startsWith("/admin/manage-groceries")) {
      return "view"
    }
    if (pathname.startsWith("/admin/store-profile")) {
      return "store"
    }
    if (pathname.startsWith("/admin/add-grocery")) {
      return "add"
    }
    if (pathname.startsWith("/dashboard")) {
      if (section === "view" || section === "background") {
        return section
      }
      return "add"
    }

    return "add"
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
    if (!user || user.role !== 'admin') return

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
    if (!user || user.role !== 'admin') return null

    if (itemId === 'view') {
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

    if (itemId === 'seller') {
      const count = Number(sidebarActivity.seller?.count ?? 0)
      return count > 0 ? { count, tone: 'primary' as const } : null
    }

    if (itemId === 'moderation') {
      if (!sidebarActivity.moderation?.enabled) return null
      const count = Number(sidebarActivity.moderation?.count ?? 0)
      return count > 0 ? { count, tone: 'danger' as const } : null
    }

    return null
  }, [sidebarActivity, user])

  const handleMenuChange = (id: string) => {
    setActiveMenu(id)
    if (id === 'add') {
      setMenuOpen(false)
      router.push('/admin/add-grocery')
      return
    }
    if (id === 'view') {
      setMenuOpen(false)
      router.push('/admin/manage-groceries')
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
    if (id === 'seller') {
      setMenuOpen(false)
      router.push('/admin/seller-requests')
      return
    }
    if (id === 'moderation') {
      setMenuOpen(false)
      router.push('/admin/moderation/seller-requests')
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
    if (!user || user.role !== 'admin') return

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
    const handleClickOutside = (e: MouseEvent) => {
      if (profileDropDown.current && !profileDropDown.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  const sidebarMenuItems = [
    { id: 'add', label: 'Add Grocery', icon: ShoppingCart },
    { id: 'view', label: 'Manage Groceries', icon: LayoutGrid },
    { id: 'store', label: 'Store Profile', icon: Store },
    { id: 'orders', label: 'Manage Orders', icon: ClipboardCheck },
    { id: 'earnings', label: 'Earnings', icon: IndianRupee },
    { id: 'seller', label: 'Seller Requests', icon: Handshake },
    { id: 'moderation', label: 'Moderation', icon: ShieldAlert },
    { id: 'background', label: 'Register Background', icon: LucideImage },
  ]

  const sideBar = menuOpen ? createPortal(
    <AnimatePresence>
      {/* Dark overlay — click to close */}
      <motion.div
        key="sidebar-overlay"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.25 }}
        className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[998]"
        onClick={() => setMenuOpen(false)}
      />

      {/* Glassmorphism Sidebar */}
      <motion.aside
        key="sidebar-panel"
        initial={{ x: -300, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: -300, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 300, damping: 30 }}
        className="fixed top-0 left-0 h-screen w-[296px] z-[999] flex flex-col px-5 py-4 select-none overflow-hidden
            bg-[linear-gradient(180deg,rgba(8,29,23,0.98)_0%,rgba(8,36,27,0.95)_40%,rgba(4,19,15,0.99)_100%)]
            border-r border-emerald-200/[0.08]
            shadow-[0_16px_70px_-18px_rgba(16,185,129,0.18),0_8px_32px_-8px_rgba(0,0,0,0.56)]
            backdrop-blur-2xl
            sm:w-[296px] max-sm:w-[272px]"
        onClick={(e: React.MouseEvent) => e.stopPropagation()}
      >
        {/* Diagonal gradient glow overlay */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: 'linear-gradient(135deg, rgba(16,185,129,0.12) 0%, rgba(52,211,153,0.06) 40%, transparent 74%)' }}
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: 'radial-gradient(ellipse at 20% 0%, rgba(74,222,128,0.12) 0%, transparent 55%)' }}
        />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-[linear-gradient(180deg,transparent_0%,rgba(0,0,0,0.18)_100%)]" />

        {/* Window Dots */}
        <div className="relative z-10 flex items-center gap-2 mb-5">
          <span className="w-3 h-3 rounded-full bg-[#ff5f57] shadow-[0_0_6px_rgba(255,95,87,0.5)]" />
          <span className="w-3 h-3 rounded-full bg-[#febc2e] shadow-[0_0_6px_rgba(254,188,46,0.5)]" />
          <span className="w-3 h-3 rounded-full bg-[#28c840] shadow-[0_0_6px_rgba(40,200,64,0.5)]" />
          <button
            className="ml-auto flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.06] bg-white/[0.03] text-white/42 transition-colors hover:text-white/82"
            onClick={() => setMenuOpen(false)}
          >
            <X size={18} />
          </button>
        </div>

        {/* Logo */}
        <div className="relative z-10 mb-5 rounded-2xl border border-white/[0.06] bg-[linear-gradient(135deg,rgba(255,255,255,0.05)_0%,rgba(255,255,255,0.01)_100%)] px-4 py-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[19px] font-extrabold tracking-[0.01em] text-white">
                Freshiby <span className="text-emerald-300">Admin</span>
              </div>
              <p className="mt-1 text-[11px] uppercase tracking-[0.18em] text-emerald-50/34">
                Operations Console
              </p>
            </div>
            <div className="h-10 w-10 rounded-2xl border border-emerald-200/10 bg-[radial-gradient(circle_at_30%_30%,rgba(110,231,183,0.34),rgba(16,185,129,0.08)_65%,transparent_100%)] shadow-[0_0_20px_rgba(74,222,128,0.16)]" />
          </div>
        </div>

        {/* Profile Section */}
        <div className="relative z-10 flex items-center gap-3 mb-5 rounded-[22px] border border-white/[0.06] bg-[linear-gradient(135deg,rgba(255,255,255,0.045)_0%,rgba(255,255,255,0.02)_100%)] px-3 py-3">
          <div className="relative flex items-center justify-center w-12 h-12 rounded-full bg-gradient-to-br from-emerald-400 to-lime-300 shadow-[0_0_18px_rgba(74,222,128,0.25)] text-[#062616] text-lg font-bold shrink-0 overflow-hidden">
            {user?.image ? (
              <Image src={user.image} alt={user?.name || 'admin'} fill className="object-cover" />
            ) : (
              <span>{(user?.name?.[0] || 'A').toUpperCase()}</span>
            )}
          </div>
          <div className="flex flex-col">
            <span className="text-white/92 font-semibold text-[14px] leading-tight">{user?.name || 'Admin'}</span>
            <span className="text-emerald-100/42 text-[12px] mt-0.5">Store Management</span>
          </div>
        </div>

        {/* Menu Divider */}
        <div className="relative z-10 flex items-center gap-3 mb-3 px-1">
          <span className="text-[11px] uppercase tracking-[0.18em] text-emerald-50/28 font-semibold">Menu</span>
          <div className="flex-1 h-px bg-gradient-to-r from-emerald-200/10 to-transparent" />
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
                  ? 'border-emerald-300/10 bg-[linear-gradient(135deg,rgba(22,101,52,0.62)_0%,rgba(16,185,129,0.24)_100%)] shadow-[0_18px_40px_-24px_rgba(16,185,129,0.62)]'
                  : 'border-transparent hover:border-white/[0.05] hover:bg-white/[0.04]'
                  }`}
              >
                <div
                  className={`flex items-center justify-center w-10 h-10 rounded-[18px] transition-all duration-300 ease-out ${isActive
                    ? 'bg-gradient-to-br from-emerald-300 to-lime-300 shadow-[0_0_18px_rgba(74,222,128,0.28)]'
                    : 'bg-white/[0.06] group-hover:bg-white/[0.10] group-hover:shadow-[0_0_10px_rgba(74,222,128,0.12)]'
                    }`}
                >
                  <Icon
                    size={18}
                    strokeWidth={1.8}
                    className={`transition-all duration-300 ${isActive
                      ? 'text-[#062616]'
                      : 'text-white/55 group-hover:text-white/82'
                      }`}
                  />
                </div>
                <div className="min-w-0 flex-1 flex items-center gap-2.5">
                  <span
                    className={`truncate text-[13px] font-semibold transition-all duration-300 ${isActive
                      ? 'text-white'
                      : 'text-white/55 group-hover:text-white/82'
                      }`}
                  >
                    {item.label}
                  </span>
                  {badge?.count ? (
                    <span
                      className={`ml-auto inline-flex h-7 min-w-7 items-center justify-center rounded-full px-2.5 text-[11px] font-bold ${
                        badge.tone === 'danger'
                          ? 'bg-red-500/16 text-red-100 ring-1 ring-red-300/14'
                          : badge.tone === 'warning'
                            ? 'bg-amber-400/16 text-amber-100 ring-1 ring-amber-200/14'
                            : 'bg-emerald-400/14 text-emerald-50 ring-1 ring-emerald-200/10'
                      }`}
                    >
                      {badge.count > 99 ? '99+' : badge.count}
                    </span>
                  ) : badge?.dot ? (
                    <span className="ml-auto h-2.5 w-2.5 rounded-full bg-amber-300 shadow-[0_0_10px_rgba(251,191,36,0.4)]" />
                  ) : null}
                </div>
              </button>
            );
          })}
        </nav>

        {/* Bottom Logout */}
        <div className="relative z-10 mt-4 pt-4 pb-1 border-t border-white/[0.06]">
          <button
            onClick={() => {
              setMenuOpen(false)
              signOut({ callbackUrl: "/signin" })
            }}
            className="w-full flex items-center justify-center gap-2 rounded-2xl border border-white/[0.05] bg-white/[0.02] px-3 py-3 text-white/68 transition-all duration-200 hover:text-white hover:bg-red-500/12"
          >
            <LogOut size={16} strokeWidth={1.9} className="text-red-400" />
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
  const navScale = 1 - 0.04 * effectiveProgress
  const navHeight = 72 - 8 * effectiveProgress
  const navY = -2 * effectiveProgress
  const navOpacity = 1
  const contentScale = 1 - 0.08 * effectiveProgress
  // Orange fades out, dark glass fades in
  const orangeAlpha = 0.95 * (1 - effectiveProgress)
  const darkAlpha = 0.85 * effectiveProgress
  const maskEdge = 6 * effectiveProgress
  return (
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
      className='w-full fixed top-0 left-0 border border-white/20 rounded-b-xl shadow-lg shadow-black/30 flex items-center z-[1500] overflow-visible backdrop-blur-xl supports-[backdrop-filter]:backdrop-blur-xl px-4 md:px-8'
      style={{
        background: orangeAlpha > 0.05
          ? `linear-gradient(90deg, rgba(255,102,0,${orangeAlpha}) 0%, rgba(255,138,0,${orangeAlpha}) 55%, rgba(255,76,0,${orangeAlpha}) 100%)${darkAlpha > 0.05 ? `, linear-gradient(90deg, rgba(10,20,16,${darkAlpha}), rgba(12,24,18,${darkAlpha}))` : ''}`
          : `linear-gradient(90deg, rgba(10,20,16,${darkAlpha}), rgba(12,24,18,${darkAlpha}))`,
        WebkitMaskImage: (open || searchBarOpen || locationDropdownOpen)
          ? "none"
          : `linear-gradient(to right, transparent 0%, black ${maskEdge}%, black ${100 - maskEdge}%, transparent 100%)`,
        maskImage: (open || searchBarOpen || locationDropdownOpen)
          ? "none"
          : `linear-gradient(to right, transparent 0%, black ${maskEdge}%, black ${100 - maskEdge}%, transparent 100%)`,
      }}
    >
      <motion.div
        className='w-full flex items-center gap-3 md:gap-5'
        animate={{ scale: contentScale }}
        transition={{ type: "spring", stiffness: 240, damping: 30, mass: 0.7 }}
      >
        <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.98 }}>
          <Link href={user?.role === "admin" ? "/dashboard" : "/dashboard"} className='text-white font-extrabold text-2xl sm:text-3xl tracking-wide transition-transform'>
            FRESHIBY
          </Link>

        </motion.div>

        {/* Location selector — Blinkit style */}
        {(isGuest || user?.role == "user") && (
          <div className="hidden md:block shrink-0 relative z-[1]">
            <LocationSelector onOpenChange={setLocationDropdownOpen} />
          </div>
        )}

        {(isGuest || user?.role == "user") && <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.12, duration: 0.35 }}
          className='hidden md:block flex-1 max-w-xl'
        >
          <SearchBar initialQuery={currentSearchQuery} navigateOnFocus />
        </motion.div>}

          <div className='ml-auto flex items-center relative gap-3 md:gap-6 shrink-0'>

            {(isGuest || user?.role == "user") && <motion.div
              whileHover={{ scale: 1.08 }}
              whileTap={{ scale: 0.95 }}
              className='bg-white rounded-full flex items-center justify-center shadow-md transition md:hidden w-11 h-11'
              onClick={() => { router.push('/search') }}
            >
              <Search className='text-green-600 w-6 h-6' />
            </motion.div>}

            {/* ── Guest: Show Sign In button ── */}
            {isGuest && (
              <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}>
                <Link
                  href="/signin"
                  className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-orange-600 shadow-md transition hover:-translate-y-0.5 hover:bg-orange-50"
                >
                  <User className="h-4 w-4" />
                  Sign In
                </Link>
              </motion.div>
            )}

            {/* Wishlist icon */}
            {!isGuest && user?.role == "user" && <motion.div whileHover={{ scale: 1.08 }} whileTap={{ scale: 0.95 }}>
              <Link href={"/user/wishlist"} className='relative bg-white rounded-full flex items-center justify-center shadow-md transition w-11 h-11'>
                <Heart className='text-red-500 w-6 h-6' />
              </Link>
            </motion.div>}

            {!isGuest && user?.role == "user" && <motion.div whileHover={{ scale: 1.08 }} whileTap={{ scale: 0.95 }}>
              <Link href={"/user/cart"} className='relative bg-white rounded-full flex items-center justify-center shadow-md transition w-11 h-11'>
                <ShoppingCartIcon className='text-green-600 w-6 h-6' />
                {hasMounted && cartItemCount > 0 ? (
                <span className='absolute bg-red-500 text-white flex items-center justify-center rounded-full font-semibold shadow -top-1 -right-1 text-xs min-w-5 h-5 px-1'>
                  {cartItemCount}
                </span>
              ) : null}
            </Link>
          </motion.div>}

          {!isGuest && user?.role == "admin" && <>
            {/* Inline menu buttons — visible on md+ screens */}
            <div className='hidden md:flex items-center gap-1'>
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
                    className={`flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold transition-all duration-200 cursor-pointer
                      ${isActive
                        ? 'bg-white text-orange-600 shadow-md'
                        : 'text-white/90 hover:bg-white/20'
                      }`}
                  >
                    <Icon size={15} strokeWidth={2} />
                    <span className='hidden lg:inline'>{item.label}</span>
                    {badge?.count ? (
                      <span
                        className={`inline-flex min-w-[1.25rem] items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                          isActive
                            ? 'bg-orange-100 text-orange-700'
                            : badge.tone === 'danger'
                              ? 'bg-red-500/15 text-red-100'
                              : badge.tone === 'warning'
                                ? 'bg-amber-400/15 text-amber-100'
                                : 'bg-white/20 text-white'
                        }`}
                      >
                        {badge.count > 99 ? '99+' : badge.count}
                      </span>
                    ) : badge?.dot ? (
                      <span
                        className={`h-2 w-2 rounded-full ${
                          isActive ? 'bg-orange-500' : 'bg-amber-200 shadow-[0_0_8px_rgba(251,191,36,0.55)]'
                        }`}
                      />
                    ) : null}
                  </motion.button>
                )
              })}
            </div>

            {/* Hamburger — only on small screens */}
            <motion.div
              whileHover={{ scale: 1.08 }}
              whileTap={{ scale: 0.95 }}
              className='bg-white rounded-full w-11 h-11 flex items-center justify-center shadow-md cursor-pointer md:hidden'
              onClick={() => setMenuOpen(prev => !prev)}
            >
              <Menu className='text-orange-600 w-6 h-6' />
            </motion.div>
          </>}


          {!isGuest && <div className='relative' ref={profileDropDown}>
            <motion.div
              whileHover={{ scale: 1.08 }}
              whileTap={{ scale: 0.95 }}
              className='relative flex h-11 w-11 items-center justify-center overflow-hidden rounded-full border border-white/35 bg-white shadow-[0_18px_40px_-24px_rgba(0,0,0,0.38)] transition-transform'
              onClick={() => setOpen(prev => !prev)}
            >
              {user?.image ? <Image src={user.image} alt='user' fill className='object-cover rounded-full' /> : <User className='w-6 h-6' />}
            </motion.div>
            <AnimatePresence>
                            {open && (
                <motion.div
                  initial={{ opacity: 0, y: -12, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.24 }}
                  exit={{ opacity: 0, y: -10, scale: 0.96 }}
                  className='absolute right-0 z-[999] mt-4 w-[min(88vw,320px)] overflow-hidden rounded-[28px] border border-white/10 bg-[#0c1627]/96 p-2.5 shadow-[0_42px_90px_-42px_rgba(0,0,0,0.88)] backdrop-blur-2xl'
                >
                  <div className='pointer-events-none absolute -left-10 top-0 h-28 w-28 rounded-full bg-orange-400/18 blur-3xl' />
                  <div className='pointer-events-none absolute bottom-0 right-0 h-28 w-28 rounded-full bg-emerald-400/14 blur-3xl' />

                  <div className='relative z-[1] rounded-[24px] border border-white/8 bg-white/[0.03] p-4'>
                    <div className='flex items-start gap-3'>
                      <div className='relative h-14 w-14 overflow-hidden rounded-[20px] border border-white/10 bg-white/[0.06]'>
                        {user?.image ? <Image src={user.image} alt='user' fill className='object-cover' /> : <User className='m-auto h-6 w-6 text-white/70' />}
                      </div>
                      <div className='min-w-0 flex-1'>
                        <p className='truncate text-lg font-semibold tracking-[-0.03em] text-white'>{user?.name}</p>
                        <p className='mt-1 text-sm text-white/46 capitalize'>{user?.role}</p>
                        <p className='mt-2 text-xs text-white/34'>Orders, selling, and account tools in one place.</p>
                      </div>
                    </div>

                    <div className='my-4 h-px bg-white/8' />

                    <div className='space-y-2'>
                      {user?.role == "user" && <Link href={"/user/account"} className='group flex items-center justify-between gap-3 rounded-[18px] border border-transparent px-3 py-3 text-white/78 transition hover:border-white/10 hover:bg-white/[0.05]' onClick={() => setOpen(false)}>
                        <span className='flex items-center gap-3'>
                          <User className='h-5 w-5 text-orange-200/90' />
                          <span className='font-medium'>My Account</span>
                        </span>
                        <span className='text-xs uppercase tracking-[0.18em] text-white/28 transition group-hover:text-white/46'>Open</span>
                      </Link>}

                      {user?.role == "user" && <Link href={"/user/my-order"} className='group flex items-center justify-between gap-3 rounded-[18px] border border-transparent px-3 py-3 text-white/78 transition hover:border-white/10 hover:bg-white/[0.05]' onClick={() => setOpen(false)}>
                        <span className='flex items-center gap-3'>
                          <Package className='h-5 w-5 text-emerald-300/90' />
                          <span className='font-medium'>My Orders</span>
                        </span>
                        <span className='text-xs uppercase tracking-[0.18em] text-white/28 transition group-hover:text-white/46'>Track</span>
                      </Link>}

                      {user?.role == "user" && <Link href={"/user/seller"} className='group flex items-center justify-between gap-3 rounded-[18px] border border-transparent px-3 py-3 text-white/78 transition hover:border-white/10 hover:bg-white/[0.05]' onClick={() => setOpen(false)}>
                        <span className='flex items-center gap-3'>
                          <PlusCircle className='h-5 w-5 text-orange-200/90' />
                          <span className='font-medium'>Seller Dashboard</span>
                        </span>
                        <span className='text-xs uppercase tracking-[0.18em] text-white/28 transition group-hover:text-white/46'>Stats</span>
                      </Link>}
                    </div>

                    <div className='my-4 h-px bg-white/8' />

                    <button
                      className='flex w-full items-center justify-between gap-3 rounded-[18px] border border-transparent px-3 py-3 text-left text-white/78 transition hover:border-white/10 hover:bg-white/[0.05]'
                      onClick={() => {
                        toggleDarkMode()
                        setOpen(false)
                      }}
                    >
                      <span className='flex items-center gap-3'>
                        {isDarkMode ? <Sun className='h-5 w-5 text-amber-300' /> : <Moon className='h-5 w-5 text-sky-300' />}
                        <span className='font-medium'>{isDarkMode ? "Light Mode" : "Dark Mode"}</span>
                      </span>
                      <span className='text-xs uppercase tracking-[0.18em] text-white/28'>Theme</span>
                    </button>

                    <button
                      className='mt-2 flex w-full items-center justify-between gap-3 rounded-[18px] border border-red-400/10 bg-red-400/[0.05] px-3 py-3 text-left text-red-100 transition hover:bg-red-400/[0.10]'
                      onClick={() => {
                        setOpen(false)
                        signOut({ callbackUrl: "/signin" })
                      }}
                    >
                      <span className='flex items-center gap-3'>
                        <LogOut className='h-5 w-5 text-red-300' />
                        <span className='font-medium'>Log Out</span>
                      </span>
                      <span className='text-xs uppercase tracking-[0.18em] text-red-100/50'>Exit</span>
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

          </div>}
        </div>
        <AnimatePresence>
          {(isGuest || user?.role == "user") && searchBarOpen && (
            <motion.div
              initial={{ opacity: 0, y: -10, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.28 }}
              exit={{ opacity: 0, y: -10, scale: 0.95 }}
              className='fixed top-24 left-1/2 z-[1300] w-[min(92vw,560px)] -translate-x-1/2'
            >
              <div className='flex items-start gap-3 rounded-[28px] border border-white/50 bg-white/95 p-3 shadow-2xl backdrop-blur dark:border-gray-700 dark:bg-[#111827]/95'>
                <SearchBar
                  className='flex-1'
                  onClose={() => setSearchBarOpen(false)}
                  autoFocus
                  initialQuery={currentSearchQuery}
                />
                <button
                  type='button'
                  onClick={() => setSearchBarOpen(false)}
                  className='mt-1 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-500 transition hover:bg-gray-200 hover:text-gray-700 dark:bg-white/10 dark:text-gray-300 dark:hover:bg-white/15 dark:hover:text-white'
                >
                  <X className='h-5 w-5' />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        {sideBar}
      </motion.div>
    </motion.div>
  )
}

export default Nav









