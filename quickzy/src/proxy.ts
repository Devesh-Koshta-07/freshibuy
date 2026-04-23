import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { auth } from '@/auth'

import { checkRateLimit, RATE_LIMITS } from '@/lib/rateLimit'
import { normalizeRole } from '@/lib/rbac'

/** Public routes that don't require authentication */
const PUBLIC_ROUTES = ['/', '/signin', '/register', '/vegetables', '/api/auth', '/dashboard']

/**
 * Edge proxy runs before route handlers.
 * Handles authentication, role-based access, rate limiting, and security headers.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  if (pathname.startsWith('/api/')) {
    const forwarded = request.headers.get('x-forwarded-for')
    const ip = forwarded?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown'
    const identifier = `${ip}:${pathname}`

    let config: { maxRequests: number; windowMs: number } = RATE_LIMITS.read
    if (pathname.startsWith('/api/admin/')) {
      config = RATE_LIMITS.admin
    } else if (pathname.startsWith('/api/auth/')) {
      config = RATE_LIMITS.auth
    } else if (request.method === 'POST' || request.method === 'PUT' || request.method === 'DELETE') {
      config = RATE_LIMITS.write
    }

    const result = checkRateLimit(identifier, config)

    if (!result.allowed) {
      return NextResponse.json(
        { message: 'Too many requests. Please slow down.' },
        {
          status: 429,
          headers: {
            'Retry-After': String(Math.ceil(result.resetMs / 1000)),
            'X-RateLimit-Remaining': '0',
          },
        },
      )
    }

    const response = NextResponse.next()
    response.headers.set('X-RateLimit-Remaining', String(result.remaining))
    return addSecurityHeaders(response)
  }

  if (PUBLIC_ROUTES.some((route) => pathname === route || pathname.startsWith(route + '/'))) {
    return addSecurityHeaders(NextResponse.next())
  }

  const session = await auth()

  if (!session?.user) {
    const signInUrl = new URL('/signin', request.url)
    signInUrl.searchParams.set('callbackUrl', request.url)
    return NextResponse.redirect(signInUrl)
  }

  const role = normalizeRole(session.user.role)

  // ── Superadmin can access every route ──
  if (role === 'superadmin') {
    return addSecurityHeaders(NextResponse.next())
  }

  if (pathname.startsWith('/user') && role !== 'user') {
    return NextResponse.redirect(new URL('/unauthorized', request.url))
  }
  if (pathname.startsWith('/delivery') && role !== 'deliveryboy') {
    return NextResponse.redirect(new URL('/unauthorized', request.url))
  }
  if (pathname.startsWith('/admin') && role !== 'admin') {
    return NextResponse.redirect(new URL('/unauthorized', request.url))
  }
  if (pathname.startsWith('/moderator') && role !== 'moderator') {
    return NextResponse.redirect(new URL('/unauthorized', request.url))
  }
  if (pathname.startsWith('/superadmin')) {
    // Only reachable if role !== 'superadmin' (caught above), so block
    return NextResponse.redirect(new URL('/unauthorized', request.url))
  }

  return addSecurityHeaders(NextResponse.next())
}

function addSecurityHeaders(response: NextResponse) {
  response.headers.set('X-Content-Type-Options', 'nosniff')
  response.headers.set('X-Frame-Options', 'DENY')
  response.headers.set('X-XSS-Protection', '1; mode=block')
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)')
  return response
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}
