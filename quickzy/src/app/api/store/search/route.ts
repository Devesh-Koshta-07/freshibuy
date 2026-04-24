import { NextRequest, NextResponse } from 'next/server'
import connectDB from '@/lib/db'
import User from '@/models/user.model'

/**
 * GET /api/store/search?q=...&city=...
 * Public store search — find stores by name, city, or category.
 */
export async function GET(req: NextRequest) {
  try {
    await connectDB()
    const { searchParams } = new URL(req.url)
    const q = searchParams.get('q') || ''
    const city = searchParams.get('city') || ''
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get('limit') || '20')))

    const filter: Record<string, unknown> = {
      role: { $in: ['admin', 'moderator', 'superadmin'] },
    }

    if (q) {
      filter.$or = [
        { name: { $regex: q, $options: 'i' } },
        { 'storeProfile.name': { $regex: q, $options: 'i' } },
      ]
    }

    if (city) {
      filter['storeProfile.address'] = { $regex: city, $options: 'i' }
    }

    const stores = await User.find(filter)
      .select('name image storeProfile')
      .limit(limit)
      .lean()

    const results = (stores as unknown as Record<string, unknown>[]).map((u) => {
      const profile = (u.storeProfile ?? {}) as Record<string, unknown>
      return {
        _id: u._id,
        name: profile.name || u.name || 'Store',
        logo: profile.logo || u.image || null,
        banner: profile.banner || null,
        address: profile.address || null,
        about: profile.about || null,
        businessHours: profile.businessHours || null,
      }
    })

    return NextResponse.json({ stores: results })
  } catch (error) {
    console.error('[store/search] Error:', error)
    return NextResponse.json({ message: 'Search failed' }, { status: 500 })
  }
}
