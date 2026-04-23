import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import connectDB from '@/lib/db'
import { isSuperAdmin } from '@/lib/rbac'
import AdminAuditLog from '@/models/adminAuditLog.model'

const VALID_ROLES = ['superadmin', 'admin', 'moderator', 'deliveryboy', 'user'] as const
const SESSION_TTL_MS = 30 * 60 * 1000 // 30 minutes

/**
 * POST /api/superadmin/toggle-role-view
 * God Mode: allows superadmin to impersonate another role's view.
 * Does NOT change actual auth — just sets a session cookie for UI rendering.
 */
export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id || !isSuperAdmin(session.user.role)) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 403 })
    }

    await connectDB()

    const { targetRole } = (await request.json()) as { targetRole?: string }

    if (!targetRole || !VALID_ROLES.includes(targetRole as (typeof VALID_ROLES)[number])) {
      return NextResponse.json(
        { message: `Invalid role. Valid roles: ${VALID_ROLES.join(', ')}` },
        { status: 400 },
      )
    }

    // Audit log the role impersonation
    await AdminAuditLog.create({
      adminId: session.user.id,
      action: 'god_mode_toggle',
      entity: 'role_view',
      details: {
        targetRole,
        previousRole: 'superadmin',
        ttlMs: SESSION_TTL_MS,
      },
      ip: request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown',
    })

    // Set a cookie for the impersonated role view
    const response = NextResponse.json({
      message: `Now viewing as: ${targetRole}`,
      role: targetRole,
      expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
    })

    if (targetRole === 'superadmin') {
      // Clear impersonation cookie
      response.cookies.delete('freshiby_god_mode')
    } else {
      // Set impersonation cookie with TTL
      response.cookies.set('freshiby_god_mode', targetRole, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: SESSION_TTL_MS / 1000,
        path: '/',
      })
    }

    return response
  } catch (error) {
    console.error('[toggle-role-view] Error:', error)
    return NextResponse.json(
      { message: `Failed to toggle role view: ${error}` },
      { status: 500 },
    )
  }
}
