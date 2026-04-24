import { auth } from "@/auth"
import connectDB from "@/lib/db"
import GroupBuy from "@/models/groupBuy.model"
import { NextRequest, NextResponse } from "next/server"

/**
 * POST /api/demand/group-buy/[id]/join
 * User joins a group buy event with a specified quantity.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await connectDB()
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ message: "Unauthenticated" }, { status: 401 })
    }

    const { id } = await params
    const body = await request.json()
    const quantity = Math.max(1, Math.floor(Number(body.quantity) || 1))

    const groupBuy = await GroupBuy.findById(id)
    if (!groupBuy) {
      return NextResponse.json({ message: "Group buy not found." }, { status: 404 })
    }

    if (groupBuy.status !== "active") {
      return NextResponse.json(
        { message: `Group buy is ${groupBuy.status}, cannot join.` },
        { status: 400 },
      )
    }

    if (new Date(groupBuy.expiresAt).getTime() < Date.now()) {
      groupBuy.status = "expired"
      await groupBuy.save()
      return NextResponse.json({ message: "Group buy has expired." }, { status: 400 })
    }

    // Check if user already joined
    const existing = groupBuy.participants.find(
      (p: any /* eslint-disable-line @typescript-eslint/no-explicit-any */) => p.user.toString() === session.user!.id,
    )
    if (existing) {
      // Update quantity
      existing.quantity = quantity
      groupBuy.currentQuantity = groupBuy.participants.reduce(
        (sum: number, p: any /* eslint-disable-line @typescript-eslint/no-explicit-any */) => sum + p.quantity,
        0,
      )
      await groupBuy.save()
      return NextResponse.json({
        message: "Quantity updated.",
        currentQuantity: groupBuy.currentQuantity,
        targetQuantity: groupBuy.targetQuantity,
      })
    }

    // Add participant
    groupBuy.participants.push({
      user: session.user.id,
      quantity,
      joinedAt: new Date(),
    })
    groupBuy.currentQuantity = groupBuy.participants.reduce(
      (sum: number, p: any /* eslint-disable-line @typescript-eslint/no-explicit-any */) => sum + p.quantity,
      0,
    )

    // Check if target reached → mark as fulfilled
    if (groupBuy.currentQuantity >= groupBuy.targetQuantity) {
      groupBuy.status = "fulfilled"
      groupBuy.fulfilledAt = new Date()
    }

    await groupBuy.save()

    return NextResponse.json({
      message: groupBuy.status === "fulfilled" ? "Group buy target reached!" : "Joined successfully!",
      currentQuantity: groupBuy.currentQuantity,
      targetQuantity: groupBuy.targetQuantity,
      status: groupBuy.status,
    })
  } catch (error) {
    console.error("[group-buy/join] POST error:", error)
    return NextResponse.json({ message: `Error: ${error}` }, { status: 500 })
  }
}
