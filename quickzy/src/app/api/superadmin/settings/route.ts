import { auth } from "@/auth"
import connectDB from "@/lib/db"
import { isSuperAdmin } from "@/lib/rbac"
import { checkMfa } from "@/lib/mfa/totp"
import { validate, updateSettingsSchema } from "@/lib/validators/schemas"
import SiteSetting from "@/models/siteSetting.model"
import AdminAuditLog from "@/models/adminAuditLog.model"
import { NextRequest, NextResponse } from "next/server"

/**
 * GET /api/superadmin/settings
 * Get all platform settings.
 *
 * PUT /api/superadmin/settings
 * Update platform settings. Bulk upsert key/value pairs.
 * Body: { settings: { key: value, ... } }
 * All changes are audit-logged.
 */

// Default platform settings — used as fallback
const DEFAULTS: Record<string, string> = {
  "commission.default": "12",
  "commission.fruits_vegetables": "8",
  "commission.dairy": "10",
  "commission.snacks": "15",
  "reward.credit_per_fulfill": "25",
  "reward.credit_cap": "500",
  "demand.threshold_upvotes": "50",
  "demand.engine_enabled": "true",
  "pro.monthly_price": "99",
  "pro.credit_multiplier": "2",
  "boost.min_daily_budget": "50",
  "boost.max_daily_budget": "300",
  "platform.maintenance_mode": "false",
  "platform.tnc_version": "1.0",
  "platform.tnc_effective_date": "2025-01-01",
  "platform.privacy_version": "1.0",
}

export async function GET() {
  try {
    await connectDB()
    const session = await auth()

    if (!session?.user?.id || !isSuperAdmin(session.user.role)) {
      return NextResponse.json({ message: "Super Admin access required." }, { status: 403 })
    }

    const stored = await SiteSetting.find().lean()
    const storedMap = Object.fromEntries(
      stored.map((s: any /* eslint-disable-line @typescript-eslint/no-explicit-any */) => [s.key, s.value]),
    )

    // Merge defaults with stored (stored values take precedence)
    const settings: Record<string, string> = { ...DEFAULTS, ...storedMap }

    return NextResponse.json({ settings })
  } catch (error) {
    console.error("[superadmin/settings] GET error:", error)
    return NextResponse.json(
      { message: `Error fetching settings: ${error}` },
      { status: 500 },
    )
  }
}

export async function PUT(request: NextRequest) {
  try {
    await connectDB()
    const session = await auth()

    if (!session?.user?.id || !isSuperAdmin(session.user.role)) {
      return NextResponse.json({ message: "Super Admin access required." }, { status: 403 })
    }

    // MFA check for settings changes
    const mfaToken = request.headers.get("x-mfa-token")
    const mfa = await checkMfa(session.user.id, mfaToken)
    if (mfa.rateLimited) {
      return NextResponse.json(
        { message: "Too many MFA attempts. Try again in 15 minutes." },
        { status: 429 },
      )
    }
    if (mfa.required && !mfa.valid) {
      return NextResponse.json(
        { message: "MFA verification required. Provide X-MFA-Token header." },
        { status: 403 },
      )
    }

    const body = await request.json()
    const { settings } = body as { settings?: Record<string, string> }

    if (!settings || typeof settings !== "object" || Object.keys(settings).length === 0) {
      return NextResponse.json(
        { message: "settings object with key-value pairs is required." },
        { status: 400 },
      )
    }

    const validKeys = Object.keys(DEFAULTS)
    const updates: Array<{ key: string; oldValue: string | null; newValue: string }> = []

    for (const [key, value] of Object.entries(settings)) {
      if (!validKeys.includes(key)) continue
      const strValue = String(value).trim().slice(0, 500)

      // Get old value for audit
      const existing = await SiteSetting.findOne({ key }).lean() as any /* eslint-disable-line @typescript-eslint/no-explicit-any */
      const oldValue = existing?.value ?? null

      await SiteSetting.findOneAndUpdate(
        { key },
        { $set: { value: strValue } },
        { upsert: true, new: true },
      )

      updates.push({ key, oldValue, newValue: strValue })
    }

    // Audit log
    if (updates.length > 0) {
      await AdminAuditLog.create({
        actor: session.user.id,
        action: "settings_update",
        targetType: "SiteSetting",
        targetId: null,
        details: { updates },
        ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
      })
    }

    return NextResponse.json({
      message: `Updated ${updates.length} setting(s).`,
      updates,
    })
  } catch (error) {
    console.error("[superadmin/settings] PUT error:", error)
    return NextResponse.json(
      { message: `Error updating settings: ${error}` },
      { status: 500 },
    )
  }
}
