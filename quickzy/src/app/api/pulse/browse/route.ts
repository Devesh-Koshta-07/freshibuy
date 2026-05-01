import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { awardDGP } from '@/lib/dgpRewards'

/**
 * POST /api/pulse/browse
 *
 * Records a browse signal and awards +2 DGP.
 * Called by the frontend when a user visits a category page.
 *
 * Body: { category: string }
 */
export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ dgp: 0 }) // silent no-op for unauthenticated
    }

    const body = (await request.json().catch(() => null)) as { category?: string } | null
    if (!body?.category) {
      return NextResponse.json({ dgp: 0 })
    }

    const categoryPath = `grocery/${body.category.toLowerCase().replace(/\s+/g, '-')}`
    const { awarded } = await awardDGP({
      userId: session.user.id,
      categoryPath,
      action: 'browse',
    })

    return NextResponse.json({ dgp: awarded })
  } catch (error) {
    console.error('[pulse/browse] Error:', error)
    return NextResponse.json({ dgp: 0 })
  }
}
