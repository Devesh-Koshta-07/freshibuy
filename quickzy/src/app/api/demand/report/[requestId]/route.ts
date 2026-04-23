import mongoose from 'mongoose'
import { NextRequest, NextResponse } from 'next/server'

import { auth } from '@/auth'
import connectDB from '@/lib/db'
import { hasRole, ROLES, type Role } from '@/lib/rbac'
import DemandRequest from '@/models/demandRequest.model'

const ALLOWED: readonly Role[] = [ROLES.USER, ROLES.ADMIN, ROLES.MODERATOR, ROLES.SUPERADMIN]

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ requestId: string }> },
) {
  try {
    const { requestId } = await params
    if (!requestId || !mongoose.Types.ObjectId.isValid(requestId)) {
      return NextResponse.json({ message: 'Invalid request id' }, { status: 400 })
    }

    await connectDB()
    const session = await auth()
    if (!session?.user?.id || !hasRole(session.user.role, ALLOWED)) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 403 })
    }
    const userId = session.user.id

    const { reason } = (await request.json()) as { reason?: string }
    const trimmedReason = typeof reason === 'string' ? reason.trim().slice(0, 240) : ''
    if (!trimmedReason) {
      return NextResponse.json({ message: 'Report reason is required.' }, { status: 400 })
    }

    const demandRequest = await DemandRequest.findById(requestId).select('reports')
    if (!demandRequest) {
      return NextResponse.json({ message: 'Demand request not found' }, { status: 404 })
    }

    const alreadyReported = (demandRequest.reports ?? []).some(
      (entry: { user: mongoose.Types.ObjectId }) => String(entry.user) === String(userId),
    )
    if (alreadyReported) {
      return NextResponse.json({ message: 'You already reported this request.' }, { status: 409 })
    }

    demandRequest.reports = [
      ...(demandRequest.reports ?? []),
      {
        user: new mongoose.Types.ObjectId(userId),
        reason: trimmedReason,
        createdAt: new Date(),
      },
    ]
    demandRequest.moderatorFlag =
      demandRequest.moderatorFlag || `[USER REPORT] ${demandRequest.reports.length} report(s) pending moderator review.`
    await demandRequest.save()

    return NextResponse.json({ message: 'Report submitted for moderator review.' }, { status: 201 })
  } catch (error) {
    console.error('[demand/report] POST error:', error)
    return NextResponse.json(
      { message: `Error submitting report: ${error}` },
      { status: 500 },
    )
  }
}
