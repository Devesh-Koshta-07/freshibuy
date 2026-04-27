import { NextRequest, NextResponse } from 'next/server'
import connectDB from '@/lib/db'
import User from '@/models/user.model'

/**
 * GET /api/store/search?q=...&city=...&lat=...&lng=...&radiusKm=...
 * Public store search — find stores by name, city, or location radius.
 * Only returns users with role 'admin' (store owners).
 */
export async function GET(req: NextRequest) {
  try {
    await connectDB()
    const { searchParams } = new URL(req.url)
    const q = searchParams.get('q') || ''
    const city = searchParams.get('city') || ''
    const lat = parseFloat(searchParams.get('lat') || '')
    const lng = parseFloat(searchParams.get('lng') || '')
    const radiusKm = parseFloat(searchParams.get('radiusKm') || '0')
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get('limit') || '20')))

    // Only show store owners (admin role) — no users, delivery boys, moderators, or superadmins
    const filter: Record<string, unknown> = {
      role: 'admin',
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

    // Geospatial "near me" query if lat/lng provided
    if (Number.isFinite(lat) && Number.isFinite(lng) && radiusKm > 0) {
      filter.location = {
        $nearSphere: {
          $geometry: {
            type: 'Point',
            coordinates: [lng, lat],
          },
          $maxDistance: radiusKm * 1000, // convert km to meters
        },
      }
    }

    const stores = await User.find(filter)
      .select('name image storeProfile location')
      .limit(limit)
      .lean()

    const results = (stores as unknown as Record<string, unknown>[]).map((u) => {
      const profile = (u.storeProfile ?? {}) as Record<string, unknown>
      const loc = u.location as { coordinates?: number[] } | undefined
      return {
        _id: u._id,
        name: profile.name || u.name || 'Store',
        logo: profile.logo || u.image || null,
        banner: profile.banner || null,
        address: profile.address || null,
        about: profile.about || null,
        businessHours: profile.businessHours || null,
        radiusKm: profile.radiusKm || null,
        latitude: profile.latitude || loc?.coordinates?.[1] || null,
        longitude: profile.longitude || loc?.coordinates?.[0] || null,
      }
    })

    return NextResponse.json({ stores: results })
  } catch (error) {
    console.error('[store/search] Error:', error)
    return NextResponse.json({ message: 'Search failed' }, { status: 500 })
  }
}
