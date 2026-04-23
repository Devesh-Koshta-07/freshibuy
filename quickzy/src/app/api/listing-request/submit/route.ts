import { auth } from "@/auth"
import connectDB from "@/lib/db"
import { ROLES } from "@/lib/rbac"
import { checkRateLimit } from "@/lib/rateLimit"
import { validate, submitListingSchema } from "@/lib/validators/schemas"
import ProductListingRequest from "@/models/productListingRequest.model"
import { NextRequest, NextResponse } from "next/server"

/**
 * POST /api/listing-request/submit
 * Store Owner submits a product for moderator review.
 *
 * GET /api/listing-request/submit
 * Returns the current store owner's submitted listing requests.
 */
export async function POST(request: NextRequest) {
  try {
    await connectDB()
    const session = await auth()

    if (!session?.user?.id || session.user.role !== ROLES.ADMIN) {
      return NextResponse.json({ message: "Only store owners can submit listings." }, { status: 403 })
    }

    const rl = checkRateLimit(`listing-submit:${session.user.id}`, {
      maxRequests: 10,
      windowMs: 60 * 60 * 1000,
    })
    if (!rl.allowed) {
      return NextResponse.json(
        { message: "Too many submissions. Max 10 per hour.", resetMs: rl.resetMs },
        { status: 429 },
      )
    }

    const body = await request.json()
    const parsed = validate(submitListingSchema, body)
    if (!parsed.success) return parsed.response

    const { productName, description, category, price, quantity, unit, images, fssaiLicense, demandRequestId } =
      parsed.data

    const listing = await ProductListingRequest.create({
      admin: session.user.id,
      demandRequest: demandRequestId || undefined,
      productName,
      description: description || undefined,
      category,
      price,
      requestedQuantity: quantity || undefined,
      unit,
      images: images ?? [],
      fssaiLicense: fssaiLicense || undefined,
      status: "pending",
      submittedAt: new Date(),
    })

    return NextResponse.json(
      { message: "Listing submitted for review.", listing },
      { status: 201 },
    )
  } catch (error) {
    console.error("[listing-request/submit] POST error:", error)
    return NextResponse.json(
      { message: `Error submitting listing: ${error}` },
      { status: 500 },
    )
  }
}

export async function GET(request: NextRequest) {
  try {
    await connectDB()
    const session = await auth()

    if (!session?.user?.id || session.user.role !== ROLES.ADMIN) {
      return NextResponse.json({ message: "Only store owners can view listing requests." }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const status = searchParams.get("status")?.trim()

    const filter: Record<string, unknown> = { admin: session.user.id }
    if (status && ["pending", "approved", "rejected", "revision"].includes(status)) {
      filter.status = status
    }

    const items = await ProductListingRequest.find(filter)
      .sort({ submittedAt: -1 })
      .select(
        "productName category price requestedQuantity unit status images reviewNotes rejectionReason submittedAt reviewedAt demandRequest",
      )
      .lean()

    return NextResponse.json({ items })
  } catch (error) {
    console.error("[listing-request/submit] GET error:", error)
    return NextResponse.json(
      { message: `Error fetching listing submissions: ${error}` },
      { status: 500 },
    )
  }
}
