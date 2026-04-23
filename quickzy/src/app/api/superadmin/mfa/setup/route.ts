import { auth } from "@/auth"
import connectDB from "@/lib/db"
import { isSuperAdmin } from "@/lib/rbac"
import { generateMfaSetup, verifyTotpCode, enableMfa } from "@/lib/mfa/totp"
import { NextRequest, NextResponse } from "next/server"

/**
 * POST /api/superadmin/mfa/setup
 * Generate a TOTP secret + QR code for the super admin.
 * Returns { secret, qrCodeDataUrl }.
 * The admin scans the QR, then calls /mfa/verify.
 */
export async function POST() {
  try {
    await connectDB()
    const session = await auth()
    if (!session?.user?.id || !isSuperAdmin(session.user.role)) {
      return NextResponse.json({ message: "Super Admin access required." }, { status: 403 })
    }

    const setup = await generateMfaSetup(session.user.id)

    return NextResponse.json({
      secret: setup.secret,
      qrCodeDataUrl: setup.qrCodeDataUrl,
      recoveryCodes: setup.recoveryCodes,
      message: "Scan the QR code with your authenticator app, then verify with a 6-digit code. Save the recovery codes — they won't be shown again.",
    })
  } catch (error) {
    console.error("[mfa/setup] error:", error)
    return NextResponse.json({ message: `MFA setup error: ${error}` }, { status: 500 })
  }
}
