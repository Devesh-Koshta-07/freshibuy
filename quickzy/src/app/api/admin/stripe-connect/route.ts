import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { isAdminOrAbove } from "@/lib/rbac"
import { createConnectedAccount, getConnectedAccountStatus, getExpressDashboardLink } from "@/lib/stripe/connect"
import connectDB from "@/lib/db"
import User from "@/models/user.model"

/**
 * POST /api/admin/stripe-connect
 * Creates or retrieves a Stripe Connect Express account for the store owner.
 * Returns the onboarding URL for the owner to complete KYC/bank details.
 *
 * GET /api/admin/stripe-connect
 * Returns the current Stripe Connect account status.
 */

export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id || !isAdminOrAbove(session.user.role)) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 403 })
    }

    await connectDB()
    const user = await User.findById(session.user.id)
      .select("email name storeProfile")
      .lean() as { email?: string; name?: string; storeProfile?: { name?: string } } | null

    if (!user) {
      return NextResponse.json({ message: "User not found" }, { status: 404 })
    }

    const result = await createConnectedAccount({
      userId: session.user.id,
      email: user.email || "",
      businessName: user.storeProfile?.name || user.name || "Freshiby Store",
      type: "store",
    })

    return NextResponse.json({
      accountId: result.accountId,
      onboardingUrl: result.onboardingUrl,
    })
  } catch (error) {
    console.error("[stripe-connect] Error:", error)
    return NextResponse.json(
      { message: `Stripe Connect error: ${error}` },
      { status: 500 },
    )
  }
}

export async function GET() {
  try {
    const session = await auth()
    if (!session?.user?.id || !isAdminOrAbove(session.user.role)) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 403 })
    }

    await connectDB()
    const user = await User.findById(session.user.id)
      .select("stripeConnectedAccountId stripeConnectStatus")
      .lean() as { stripeConnectedAccountId?: string; stripeConnectStatus?: Record<string, unknown> } | null

    if (!user?.stripeConnectedAccountId) {
      return NextResponse.json({
        connected: false,
        message: "No Stripe Connect account found. Create one via POST.",
      })
    }

    const status = await getConnectedAccountStatus(user.stripeConnectedAccountId)

    let dashboardUrl: string | null = null
    if (status.isActive && status.payoutsEnabled) {
      try {
        dashboardUrl = await getExpressDashboardLink(user.stripeConnectedAccountId)
      } catch {
        // Not critical
      }
    }

    return NextResponse.json({
      connected: true,
      ...status,
      dashboardUrl,
    })
  } catch (error) {
    console.error("[stripe-connect] Status error:", error)
    return NextResponse.json(
      { message: `Status check error: ${error}` },
      { status: 500 },
    )
  }
}
