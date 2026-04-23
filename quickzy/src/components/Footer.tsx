'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Clock, Facebook, Instagram, Mail, MapPin, Phone, Twitter, Youtube } from 'lucide-react'

export default function Footer() {
  const pathname = usePathname()
  const currentYear = new Date().getFullYear()

  if (pathname === '/register' || pathname === '/signin') {
    return null
  }

  return (
    <footer className="relative mt-16 overflow-hidden border-t border-[var(--freshiby-border)] bg-[linear-gradient(180deg,rgba(15,26,15,0.98)_0%,rgba(11,18,11,1)_100%)] text-white">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,transparent,rgba(245,114,10,0.7),transparent)]" />
      <div className="pointer-events-none absolute left-[8%] top-0 h-64 w-64 rounded-full bg-[rgba(245,114,10,0.15)] blur-3xl" />
      <div className="pointer-events-none absolute right-[12%] top-10 h-56 w-56 rounded-full bg-[rgba(34,197,94,0.1)] blur-3xl" />

      <div className="relative mx-auto max-w-7xl px-6 pb-8 pt-14 sm:px-8 lg:px-12">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-3">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[linear-gradient(135deg,#F5720A_0%,#E05E00_100%)] text-sm font-semibold text-white shadow-[0_18px_34px_rgba(245,114,10,0.24)]">
                F
              </span>
              <div>
                <h3 className="freshiby-display text-2xl font-medium tracking-[-0.04em] text-white">
                  Freshiby
                </h3>
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#FBBF24]">
                  Everyday market delivery
                </p>
              </div>
            </div>

            <p className="max-w-xs text-sm leading-relaxed text-[var(--freshiby-text-secondary)]">
              Premium grocery delivery distilled into one calm interface. Farm-fresh produce, pantry staples, and daily essentials delivered in minutes.
            </p>

            <div className="flex items-center gap-3 pt-2">
              {[
                { Icon: Facebook, href: '#' },
                { Icon: Twitter, href: '#' },
                { Icon: Instagram, href: '#' },
                { Icon: Youtube, href: '#' },
              ].map(({ Icon, href }) => (
                <a
                  key={Icon.displayName || Icon.name}
                  href={href}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--freshiby-border)] bg-[rgba(36,51,36,0.82)] text-[var(--freshiby-text-secondary)] shadow-[0_12px_22px_rgba(0,0,0,0.24)] transition-all duration-300 hover:-translate-y-0.5 hover:border-[#F5720A]/35 hover:bg-[#F5720A]/12 hover:text-white"
                >
                  <Icon className="h-4 w-4" />
                </a>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            <h4 className="text-sm font-semibold uppercase tracking-[0.2em] text-[#FBBF24]">Quick Links</h4>
            <nav className="flex flex-col gap-2.5">
              {[
                { label: 'Shop All', href: '/dashboard' },
                { label: 'FreshPulse', href: '/demand' },
                { label: 'My Orders', href: '/user/my-order' },
                { label: 'Request a Product', href: '/demand' },
                { label: 'Track Delivery', href: '/user/my-order' },
                { label: 'Help Center', href: '#' },
              ].map((link) => (
                <Link
                  key={link.label}
                  href={link.href}
                  className="w-fit text-sm text-[var(--freshiby-text-secondary)] transition-colors duration-200 hover:text-white"
                >
                  {link.label}
                </Link>
              ))}
            </nav>
          </div>

          <div className="space-y-4">
            <h4 className="text-sm font-semibold uppercase tracking-[0.2em] text-[#FBBF24]">Categories</h4>
            <nav className="flex flex-col gap-2.5">
              {[
                'Fruits & Vegetables',
                'Dairy & Eggs',
                'Snacks & Cookies',
                'Beverages & Juices',
                'Rice, Flour & Grains',
              ].map((cat) => (
                <span
                  key={cat}
                  className="w-fit cursor-pointer text-sm text-[var(--freshiby-text-secondary)] transition-colors duration-200 hover:text-white"
                >
                  {cat}
                </span>
              ))}
            </nav>
          </div>

          <div className="space-y-4">
            <h4 className="text-sm font-semibold uppercase tracking-[0.2em] text-[#FBBF24]">Contact Us</h4>
            <div className="flex flex-col gap-3">
              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#22C55E]" />
                <p className="text-sm text-[var(--freshiby-text-secondary)]">city-center, Gwalior, India 474003</p>
              </div>
              <div className="flex items-center gap-3">
                <Phone className="h-4 w-4 shrink-0 text-[#22C55E]" />
                <p className="text-sm text-[var(--freshiby-text-secondary)]">+91 6264673623</p>
              </div>
              <div className="flex items-center gap-3">
                <Mail className="h-4 w-4 shrink-0 text-[#22C55E]" />
                <p className="text-sm text-[var(--freshiby-text-secondary)]">support@freshiby.in</p>
              </div>
              <div className="flex items-center gap-3">
                <Clock className="h-4 w-4 shrink-0 text-[#22C55E]" />
                <p className="text-sm text-[var(--freshiby-text-secondary)]">7:00 AM - 11:00 PM IST</p>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-[var(--freshiby-border)] pt-6 sm:flex-row">
          <p className="text-xs text-[var(--freshiby-text-muted)]">© {currentYear} Freshiby. All rights reserved.</p>
          <div className="flex gap-6">
            {['Privacy Policy', 'Terms of Service', 'Refund Policy'].map((item) => (
              <span key={item} className="cursor-pointer text-xs text-[var(--freshiby-text-muted)] transition-colors hover:text-white">
                {item}
              </span>
            ))}
          </div>
        </div>
      </div>
    </footer>
  )
}
