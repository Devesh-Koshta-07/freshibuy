'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { MapPin, Mail, Phone, Clock, Facebook, Twitter, Instagram, Youtube } from 'lucide-react'

export default function Footer() {
  const pathname = usePathname()
  const currentYear = new Date().getFullYear()

  // Hide footer on auth pages
  if (pathname === '/register' || pathname === '/signin') {
    return null
  }

  return (
    <footer className="relative overflow-hidden border-t border-white/10 bg-[#0b1110] text-white">
      {/* Ambient glow */}
      <div className="pointer-events-none absolute left-[10%] top-0 h-64 w-64 rounded-full bg-emerald-500/8 blur-3xl" />
      <div className="pointer-events-none absolute right-[15%] top-10 h-48 w-48 rounded-full bg-amber-500/6 blur-3xl" />

      <div className="relative mx-auto max-w-7xl px-6 pb-8 pt-14 sm:px-8 lg:px-12">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">

          {/* Column 1: Brand */}
          <div className="space-y-4">
            <h3 className="text-2xl font-extrabold tracking-wide">
              FRESHIBY
            </h3>
            <p className="max-w-xs text-sm leading-relaxed text-white/50">
              Premium grocery delivery distilled into one calm interface. Farm-fresh produce, pantry staples, and daily essentials — delivered in minutes.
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
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/5 text-white/50 transition-all duration-300 hover:-translate-y-0.5 hover:border-emerald-400/30 hover:bg-emerald-500/10 hover:text-emerald-300"
                >
                  <Icon className="h-4 w-4" />
                </a>
              ))}
            </div>
          </div>

          {/* Column 2: Quick Links */}
          <div className="space-y-4">
            <h4 className="text-sm font-semibold uppercase tracking-[0.2em] text-white/70">Quick Links</h4>
            <nav className="flex flex-col gap-2.5">
              {[
                { label: 'Shop All', href: '/user/cart' },
                { label: 'My Orders', href: '/user/my-order' },
                { label: 'Seller Dashboard', href: '/user/seller' },
                { label: 'Track Delivery', href: '/user/my-order' },
                { label: 'Help Center', href: '#' },
              ].map((link) => (
                <Link
                  key={link.label}
                  href={link.href}
                  className="w-fit text-sm text-white/45 transition-colors duration-200 hover:text-emerald-300"
                >
                  {link.label}
                </Link>
              ))}
            </nav>
          </div>

          {/* Column 3: Categories */}
          <div className="space-y-4">
            <h4 className="text-sm font-semibold uppercase tracking-[0.2em] text-white/70">Categories</h4>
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
                  className="w-fit text-sm text-white/45 transition-colors duration-200 hover:text-emerald-300 cursor-pointer"
                >
                  {cat}
                </span>
              ))}
            </nav>
          </div>

          {/* Column 4: Contact */}
          <div className="space-y-4">
            <h4 className="text-sm font-semibold uppercase tracking-[0.2em] text-white/70">Contact Us</h4>
            <div className="flex flex-col gap-3">
              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400/60" />
                <p className="text-sm text-white/45">123 Market Street, Bangalore, India 560001</p>
              </div>
              <div className="flex items-center gap-3">
                <Phone className="h-4 w-4 shrink-0 text-emerald-400/60" />
                <p className="text-sm text-white/45">+91 6264673623</p>
              </div>
              <div className="flex items-center gap-3">
                <Mail className="h-4 w-4 shrink-0 text-emerald-400/60" />
                <p className="text-sm text-white/45">support@freshiby.in</p>
              </div>
              <div className="flex items-center gap-3">
                <Clock className="h-4 w-4 shrink-0 text-emerald-400/60" />
                <p className="text-sm text-white/45">7:00 AM – 11:00 PM IST</p>
              </div>
            </div>
          </div>

        </div>

        {/* Bottom Bar */}
        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-white/8 pt-6 sm:flex-row">
          <p className="text-xs text-white/30">
            © {currentYear} Freshiby. All rights reserved.
          </p>
          <div className="flex gap-6">
            {['Privacy Policy', 'Terms of Service', 'Refund Policy'].map((item) => (
              <span key={item} className="cursor-pointer text-xs text-white/30 transition-colors hover:text-white/60">
                {item}
              </span>
            ))}
          </div>
        </div>
      </div>
    </footer>
  )
}
