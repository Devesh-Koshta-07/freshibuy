import { auth } from "@/auth"
import connectDB from "@/lib/db"
import { isSuperAdmin } from "@/lib/rbac"
import { verifyTotpCode, enableMfa, checkMfa } from "@/lib/mfa/totp"
import { NextRequest, NextResponse } from "next/server"

/**
 * POST /api/superadmin/mfa/verify
 * Verify a 6-digit TOTP code or recovery code.
 * If MFA is not yet enabled, this activates it with the provided secret + recovery codes.
 * If already enabled, this validates the code for session authentication.
 * Body: { code: "123456", secret?: "BASE32SECRET", recoveryCodes?: string[] }
 */
export async function POST(request: NextRequest) {
  try {
    await connectDB()
    const session = await auth()
    if (!session?.user?.id || !isSuperAdmin(session.user.role)) {
      return NextResponse.json({ message: "Super Admin access required." }, { status: 403 })
    }

    const body = await request.json()
    const { code, secret, recoveryCodes } = body as {
      code?: string
      secret?: string
      recoveryCodes?: string[]
    }

    if (!code || typeof code !== "string" || (code.length !== 6 && !code.includes("-"))) {
      return NextResponse.json(
        { message: "A valid 6-digit code or recovery code is required." },
        { status: 400 },
      )
    }

    // Case 1: Enabling MFA for the first time (secret provided from setup step)
    if (secret) {
      const valid = verifyTotpCode(code, secret)
      if (!valid) {
        return NextResponse.json({ message: "Invalid code. Please try again." }, { status: 400 })
      }

      const enabled = await enableMfa(session.user.id, secret, recoveryCodes)
      if (!enabled) {
        return NextResponse.json({ message: "Failed to enable MFA." }, { status: 500 })
      }

      return NextResponse.json({
        message: "MFA enabled successfully! All Super Admin actions now require your authenticator code.",
        mfaEnabled: true,
      })
    }

    // Case 2: Validating MFA code for session (MFA already enabled)
    const result = await checkMfa(session.user.id, code)

    if (!result.required) {
      return NextResponse.json({ message: "MFA is not enabled.", valid: true })
    }

    if (result.rateLimited) {
      return NextResponse.json(
        { message: "Too many failed attempts. Try again in 15 minutes.", valid: false },
        { status: 429 },
      )
    }

    if (!result.valid) {
      return NextResponse.json({ message: "Invalid MFA code.", valid: false }, { status: 401 })
    }

    return NextResponse.json({ message: "MFA verified.", valid: true })
  } catch (error) {
    console.error("[mfa/verify] error:", error)
    return NextResponse.json({ message: `MFA verify error: ${error}` }, { status: 500 })
  }
}

