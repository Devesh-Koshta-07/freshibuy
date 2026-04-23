import connectDB from "@/lib/db"
import { auth } from "@/auth"
import { isSuperAdmin } from "@/lib/rbac"
import { getCategoryRates, saveCategoryRates, DEFAULT_CATEGORY_RATES, SELLER_TIER_DISCOUNTS, PREORDER_SURCHARGE_PERCENT } from "@/lib/marketplace/commissionEngine"
import AdminAuditLog from "@/models/adminAuditLog.model"
import { notifyMany } from "@/lib/notifier"
import User from "@/models/user.model"
import { NextRequest, NextResponse } from "next/server"

/**
 * GET  /api/superadmin/commission-rates — Get all category commission rates
 * PUT  /api/superadmin/commission-rates — Update category commission rates
 *
 * Only accessible by Super Admin.
 * On update: logs to audit trail and notifies all affected store owners via WhatsApp.
 */

export async function GET() {
  try {
    const session = await auth()
    if (!session?.user?.id || !isSuperAdmin(session.user.role)) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 })
    }

    await connectDB()
    const rates = await getCategoryRates()

    return NextResponse.json({
      rates,
      defaults: DEFAULT_CATEGORY_RATES,
      sellerTierDiscounts: SELLER_TIER_DISCOUNTS,
      preorderSurcharge: PREORDER_SURCHARGE_PERCENT,
    })
  } catch (error) {
    console.error("[superadmin/commission-rates] GET error:", error)
    return NextResponse.json({ message: `Error: ${error}` }, { status: 500 })
  }
}

export async function PUT(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id || !isSuperAdmin(session.user.role)) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 })
    }

    const body = await request.json().catch(() => null) as {
      rates?: Record<string, number>
    } | null

    if (!body?.rates || typeof body.rates !== "object") {
      return NextResponse.json(
        { message: "rates object required" },
        { status: 400 },
      )
    }

    // Validate all values are numbers between 3-30
    for (const [category, rate] of Object.entries(body.rates)) {
      if (typeof rate !== "number" || rate < 3 || rate > 30) {
        return NextResponse.json(
          { message: `Invalid rate for ${category}: must be 3-30%` },
          { status: 400 },
        )
      }
    }

    await connectDB()

    // Get old rates for audit log
    const oldRates = await getCategoryRates()

    // Save new rates
    await saveCategoryRates(body.rates)

    // Log to audit trail
    await AdminAuditLog.create({
      superAdminId: session.user.id,
      action: "update_commission_rates",
      targetType: "SiteSetting",
      targetId: null,
      details: {
        before: oldRates,
        after: body.rates,
      },
      ipAddress: request.headers.get("x-forwarded-for") || "unknown",
    })

    // Notify all active store owners about rate change
    const storeOwners = await User.find({
      role: "admin",
    })
      .select("_id")
      .lean()

    if (storeOwners.length > 0) {
      const changedCategories = Object.entries(body.rates)
        .filter(([cat, rate]) => oldRates[cat] !== rate)
        .map(([cat, rate]) => `${cat}: ${oldRates[cat] || "N/A"}% → ${rate}%`)

      if (changedCategories.length > 0) {
        await notifyMany(
          storeOwners.map((s) => String(s._id)),
          {
            type: "commission_update",
            title: "📊 Commission Rate Update",
            message: `Commission rates updated:\n${changedCategories.join("\n")}\n\nNew rates apply to orders placed from now.`,
            href: "/admin",
            channel: "whatsapp",
          },
        )
      }
    }

    const updatedRates = await getCategoryRates()

    return NextResponse.json({
      message: "Commission rates updated.",
      rates: updatedRates,
      storesNotified: storeOwners.length,
    })
  } catch (error) {
    console.error("[superadmin/commission-rates] PUT error:", error)
    return NextResponse.json({ message: `Error: ${error}` }, { status: 500 })
  }
}
