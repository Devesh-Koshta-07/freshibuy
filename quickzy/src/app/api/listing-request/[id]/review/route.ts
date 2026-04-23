import { auth } from "@/auth"
import connectDB from "@/lib/db"
import { isModeratorOrAbove, isSuperAdmin } from "@/lib/rbac"
import { awardPlatformCredits } from "@/lib/walletRewards"
import AdminAuditLog from "@/models/adminAuditLog.model"
import DemandRequest from "@/models/demandRequest.model"
import DemandUpvote from "@/models/demandUpvote.model"
import Grocery from "@/models/grocery.model"
import PlatformNotification from "@/models/platformNotification.model"
import ProductListingRequest from "@/models/productListingRequest.model"
import mongoose from "mongoose"
import { NextRequest, NextResponse } from "next/server"

/**
 * PUT /api/listing-request/[id]/review
 * Moderator approves/rejects/revisions a product listing.
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params

    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ message: "Invalid listing ID" }, { status: 400 })
    }

    await connectDB()
    const session = await auth()

    if (!session?.user?.id || !isModeratorOrAbove(session.user.role)) {
      return NextResponse.json({ message: "Moderator access required." }, { status: 403 })
    }

    const body = await request.json()
    const { action, reviewNotes, rejectionReason } = body

    if (!action || !["approve", "reject", "revision"].includes(action)) {
      return NextResponse.json(
        { message: "action must be 'approve', 'reject', or 'revision'." },
        { status: 400 },
      )
    }

    const listing = await ProductListingRequest.findById(id)
    if (!listing) {
      return NextResponse.json({ message: "Listing not found" }, { status: 404 })
    }

    if (!isSuperAdmin(session.user.role) && !["pending", "revision"].includes(listing.status)) {
      return NextResponse.json(
        { message: "Only pending or revision listings can be reviewed." },
        { status: 400 },
      )
    }

    if (action === "approve") {
      const grocery = await Grocery.create({
        name: listing.productName,
        category: listing.category,
        price: String(listing.price),
        unit: listing.unit,
        image: listing.images[0] || "",
        imageUrls: listing.images.slice(1),
        description: listing.description,
        store: listing.admin,
        stock: Math.max(0, Number(listing.requestedQuantity ?? 0)),
      })

      listing.status = "approved"
      listing.reviewedBy = new mongoose.Types.ObjectId(session.user.id)
      listing.reviewNotes = reviewNotes?.trim().slice(0, 600) || undefined
      listing.reviewedAt = new Date()
      await listing.save()

      await PlatformNotification.create({
        user: listing.admin,
        type: "listing_approved",
        title: "Product Listing Approved",
        message: `Your product "${listing.productName}" has been approved and is now live. ${listing.requestedQuantity ? `Initial stock was set to ${listing.requestedQuantity}.` : 'Update stock to start selling.'}`,
        href: `/admin/manage-groceries`,
        channel: "dashboard",
        sentAt: new Date(),
      })

      if (listing.demandRequest) {
        const demand = await DemandRequest.findById(listing.demandRequest).select("user productName").lean()

        if (demand) {
          await DemandRequest.updateOne(
            { _id: listing.demandRequest },
            {
              $set: {
                status: "fulfilled",
                fulfilledBy: listing.admin,
                fulfilledProductId: grocery._id,
              },
            },
          )

          await awardPlatformCredits({
            userId: demand.user,
            amount: 25,
            reason: `Demand fulfilled: ${listing.productName}`,
          })

          const supporters = await DemandUpvote.find({
            request: listing.demandRequest,
            value: 1,
            user: { $ne: demand.user },
          })
            .sort({ createdAt: 1 })
            .limit(5)
            .select("user")
            .lean()

          const uniqueSupporters = Array.from(new Set(supporters.map((entry) => String(entry.user))))

          await Promise.all(
            uniqueSupporters.map((supporterId) =>
              awardPlatformCredits({
                userId: supporterId,
                amount: 10,
                reason: `Trending demand listed: ${listing.productName}`,
              }),
            ),
          )

          await PlatformNotification.insertMany(
            [
              {
                user: demand.user,
                type: "demand_fulfilled",
                title: "Your request is now live",
                message: `"${listing.productName}" just went live on FRESHIBY. You earned wallet credits for flagging the demand first.`,
                href: "/demand",
                channel: "dashboard",
                sentAt: new Date(),
              },
              ...uniqueSupporters.map((supporterId) => ({
                user: supporterId,
                type: "demand_reward",
                title: "A request you backed went live",
                message: `"${listing.productName}" was listed after strong community demand. Your vote earned wallet credits.`,
                href: "/demand",
                channel: "dashboard",
                sentAt: new Date(),
              })),
            ],
            { ordered: false },
          ).catch(() => {})
        }
      }

      if (isSuperAdmin(session.user.role)) {
        await AdminAuditLog.create({
          actor: session.user.id,
          action: "listing_force_approve",
          targetType: "ProductListingRequest",
          targetId: listing._id,
          details: { productName: listing.productName, reviewNotes },
          ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
        })
      }

      return NextResponse.json({
        message: "Listing approved. Product created.",
        listing,
        groceryId: grocery._id,
      })
    }

    if (action === "reject") {
      if (!rejectionReason?.trim()) {
        return NextResponse.json(
          { message: "rejectionReason is required when rejecting." },
          { status: 400 },
        )
      }

      listing.status = "rejected"
      listing.reviewedBy = new mongoose.Types.ObjectId(session.user.id)
      listing.rejectionReason = rejectionReason.trim().slice(0, 600)
      listing.reviewNotes = reviewNotes?.trim().slice(0, 600) || undefined
      listing.reviewedAt = new Date()
      await listing.save()

      await PlatformNotification.create({
        user: listing.admin,
        type: "listing_rejected",
        title: "Product Listing Rejected",
        message: `Your product "${listing.productName}" was rejected. Reason: ${rejectionReason.trim().slice(0, 200)}. You can revise and resubmit it.`,
        href: `/admin/listings`,
        channel: "dashboard",
        sentAt: new Date(),
      })

      return NextResponse.json({ message: "Listing rejected.", listing })
    }

    listing.status = "revision"
    listing.reviewedBy = new mongoose.Types.ObjectId(session.user.id)
    listing.reviewNotes = reviewNotes?.trim().slice(0, 600) || "Please revise and resubmit."
    listing.reviewedAt = new Date()
    await listing.save()

    await PlatformNotification.create({
      user: listing.admin,
      type: "listing_revision",
      title: "Product Listing Needs Revision",
      message: `Your product "${listing.productName}" needs changes: ${(reviewNotes || "Please revise and resubmit.").slice(0, 200)}`,
      href: `/admin/listings`,
      channel: "dashboard",
      sentAt: new Date(),
    })

    return NextResponse.json({ message: "Revision requested.", listing })
  } catch (error) {
    console.error("[listing-request/review] PUT error:", error)
    return NextResponse.json(
      { message: `Error reviewing listing: ${error}` },
      { status: 500 },
    )
  }
}
