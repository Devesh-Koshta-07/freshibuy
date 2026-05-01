import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import connectDB from '@/lib/db'
import DemandCluster from '@/models/demandCluster.model'
import SupplyBid from '@/models/supplyBid.model'
import SiteSetting from '@/models/siteSetting.model'
import { isAdminOrAbove } from '@/lib/rbac'

/**
 * POST /api/pulse/clusters/[id]/bid
 * Seller submits a bid on an active/broadcast demand cluster.
 *
 * Body: { unitPrice, deliveryHours, qualityCerts? }
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await auth()
    if (!session?.user?.id || !isAdminOrAbove(session.user.role)) {
      return NextResponse.json({ message: 'Sellers only' }, { status: 403 })
    }

    const { id } = await params
    await connectDB()

    const cluster = await DemandCluster.findById(id)
    if (!cluster) {
      return NextResponse.json({ message: 'Cluster not found' }, { status: 404 })
    }
    if (!['active', 'broadcast'].includes(cluster.status)) {
      return NextResponse.json(
        { message: `Cluster is ${cluster.status}, bidding is closed` },
        { status: 400 },
      )
    }

    // Check for existing bid from this seller
    const existingBid = await SupplyBid.findOne({
      cluster: id,
      seller: session.user.id,
      status: 'submitted',
    })
    if (existingBid) {
      return NextResponse.json(
        { message: 'You already have an active bid on this cluster' },
        { status: 409 },
      )
    }

    const body = (await request.json()) as {
      unitPrice?: number
      deliveryHours?: number
      qualityCerts?: string[]
    }

    if (!body.unitPrice || body.unitPrice <= 0) {
      return NextResponse.json({ message: 'unitPrice is required and must be > 0' }, { status: 400 })
    }
    if (!body.deliveryHours || body.deliveryHours < 1) {
      return NextResponse.json({ message: 'deliveryHours is required and must be >= 1' }, { status: 400 })
    }
    if (body.unitPrice > cluster.priceCeiling) {
      return NextResponse.json(
        { message: `Price exceeds ceiling of ₹${cluster.priceCeiling}` },
        { status: 400 },
      )
    }

    // Load bid scoring weights
    const [wPrice, wSpeed, wSrs, depositPct] = await Promise.all([
      SiteSetting.findOne({ key: 'pulse.bid_weight_price' }).lean(),
      SiteSetting.findOne({ key: 'pulse.bid_weight_speed' }).lean(),
      SiteSetting.findOne({ key: 'pulse.bid_weight_srs' }).lean(),
      SiteSetting.findOne({ key: 'pulse.bid_deposit_pct' }).lean(),
    ])

    const weightPrice = Number((wPrice as any)?.value) || 0.5
    const weightSpeed = Number((wSpeed as any)?.value) || 0.3
    const weightSrs = Number((wSrs as any)?.value) || 0.2
    const depositRate = Number((depositPct as any)?.value) || 0.1

    // Calculate bid score (lower is better)
    const priceScore = cluster.priceCeiling > 0 ? body.unitPrice / cluster.priceCeiling : 1
    const speedScore = Math.min(body.deliveryHours / 48, 1) // normalized to 48h max

    // Compute real SRS from seller fulfillment history
    let srsScore = 0.3 // fallback
    try {
      const { computeSRS } = await import('@/lib/sellerReliability')
      srsScore = await computeSRS(session.user.id)
    } catch { /* fallback to default */ }

    const bidScore =
      Math.round(
        (priceScore * weightPrice + speedScore * weightSpeed + srsScore * weightSrs) * 10000,
      ) / 10000

    const depositAmount = Math.round(body.unitPrice * cluster.signalCount * depositRate * 100) / 100

    const bid = await SupplyBid.create({
      cluster: id,
      seller: session.user.id,
      unitPrice: body.unitPrice,
      deliveryHours: body.deliveryHours,
      qualityCerts: body.qualityCerts || [],
      depositAmount,
      bidScore,
      status: 'submitted',
    })

    // Move cluster to broadcast if still active
    if (cluster.status === 'active') {
      cluster.status = 'broadcast'
      cluster.broadcastAt = new Date()
      await cluster.save()
    }

    return NextResponse.json(
      {
        message: 'Bid submitted successfully',
        bid: {
          id: bid._id,
          unitPrice: bid.unitPrice,
          deliveryHours: bid.deliveryHours,
          bidScore: bid.bidScore,
          depositAmount: bid.depositAmount,
          status: bid.status,
        },
      },
      { status: 201 },
    )
  } catch (error) {
    console.error('[pulse/clusters/bid] Error:', error)
    return NextResponse.json({ message: `Bid failed: ${error}` }, { status: 500 })
  }
}

/**
 * GET /api/pulse/clusters/[id]/bid
 * Returns all bids for a cluster (sellers see their own, superadmin sees all).
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
    }

    const { id } = await params
    await connectDB()

    const isSuperAdmin = session.user.role === 'superadmin'
    const filter: Record<string, unknown> = { cluster: id }
    if (!isSuperAdmin) {
      filter.seller = session.user.id
    }

    const bids = await SupplyBid.find(filter)
      .sort({ bidScore: 1 })
      .populate('seller', 'name email storeProfile.storeName')
      .lean()

    return NextResponse.json({
      bids: bids.map((b: any) => ({
        id: b._id,
        seller: isSuperAdmin
          ? { id: b.seller?._id, name: b.seller?.name, store: b.seller?.storeProfile?.storeName }
          : undefined,
        unitPrice: b.unitPrice,
        deliveryHours: b.deliveryHours,
        qualityCerts: b.qualityCerts,
        depositAmount: b.depositAmount,
        bidScore: b.bidScore,
        status: b.status,
        createdAt: b.createdAt,
      })),
      total: bids.length,
    })
  } catch (error) {
    console.error('[pulse/clusters/bid GET] Error:', error)
    return NextResponse.json({ message: `Failed: ${error}` }, { status: 500 })
  }
}
