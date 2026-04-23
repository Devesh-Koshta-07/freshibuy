import { NextRequest, NextResponse } from 'next/server'
import connectDB from '@/lib/db'
import User from '@/models/user.model'

/**
 * GET /api/store/[storeId]
 * Public store profile — returns store info + products for any visitor.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ storeId: string }> },
) {
  try {
    const { storeId } = await params
    await connectDB()

    const user = await User.findById(storeId)
      .select('name image storeProfile role')
      .lean() as Record<string, unknown> | null

    if (!user || !['admin', 'moderator', 'superadmin'].includes(String(user.role ?? ''))) {
      return NextResponse.json({ message: 'Store not found' }, { status: 404 })
    }

    const profile = (user.storeProfile ?? {}) as Record<string, unknown>

    const store = {
      _id: storeId,
      name: profile.name || user.name || 'Store',
      logo: profile.logo || user.image || null,
      banner: profile.banner || null,
      address: profile.address || null,
      about: profile.about || null,
      phone: profile.phone || null,
      email: profile.email || null,
      businessHours: profile.businessHours || null,
      website: profile.website || null,
      latitude: profile.latitude || null,
      longitude: profile.longitude || null,
    }

    // Fetch store products
    let products: unknown[] = []
    try {
      const Grocery = (await import('@/models/grocery.model')).default
      products = await Grocery.find({ store: storeId, isActive: true })
        .sort({ createdAt: -1 })
        .limit(50)
        .select('name price unit image category stock description')
        .lean()
    } catch {
      // Model may not exist yet
    }

    return NextResponse.json({ store, products })
  } catch (error) {
    console.error('[store/profile] Error:', error)
    return NextResponse.json({ message: 'Failed to load store' }, { status: 500 })
  }
}
