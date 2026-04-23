/**
 * Super Admin TOTP MFA system.
 *
 * Flow:
 * 1. Super Admin calls POST /api/superadmin/mfa/setup to generate a TOTP secret + QR code.
 * 2. Super Admin scans the QR with an authenticator app (Google Auth, Authy, etc.).
 * 3. Super Admin calls POST /api/superadmin/mfa/verify with a 6-digit code to enable MFA.
 * 4. All subsequent Super Admin API calls require the X-MFA-Token header
 *    validated by the requireMFA() middleware.
 * 5. Recovery codes can be used as fallback if the device is lost.
 */

import { generateSecret, generateURI, verifySync } from "otplib"
import * as QRCode from "qrcode"
import crypto from "crypto"
import connectDB from "@/lib/db"
import { checkRateLimit } from "@/lib/rateLimit"
import User from "@/models/user.model"

const APP_NAME = "Freshiby"
const MFA_RATE_LIMIT_MAX = 5
const MFA_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000 // 15 minutes
const RECOVERY_CODE_COUNT = 10

/**
 * Generate a new TOTP secret and QR code URI for a super admin user.
 */
export async function generateMfaSetup(userId: string): Promise<{
  secret: string
  otpauthUrl: string
  qrCodeDataUrl: string
  recoveryCodes: string[]
}> {
  const secret = generateSecret()

  await connectDB()
  const user = await User.findById(userId).select("email").lean()
  const email = (user as any)?.email || "admin@freshiby.com"

  const otpauthUrl = generateURI({ issuer: APP_NAME, label: email, secret })
  const qrCodeDataUrl = await QRCode.toDataURL(otpauthUrl)

  // Generate recovery codes
  const recoveryCodes = generateRecoveryCodes()

  return { secret, otpauthUrl, qrCodeDataUrl, recoveryCodes }
}

/**
 * Generate 10 one-time-use recovery codes.
 */
function generateRecoveryCodes(): string[] {
  const codes: string[] = []
  for (let i = 0; i < RECOVERY_CODE_COUNT; i++) {
    const raw = crypto.randomBytes(5).toString("hex").toUpperCase()
    // Format: XXXXX-XXXXX
    codes.push(`${raw.slice(0, 5)}-${raw.slice(5, 10)}`)
  }
  return codes
}

/**
 * Verify a 6-digit TOTP code against a secret.
 */
export function verifyTotpCode(token: string, secret: string): boolean {
  try {
    const result = verifySync({ token, secret })
    return result.valid
  } catch {
    return false
  }
}

/**
 * Store the MFA secret and recovery codes on the user document
 * after successful first verification.
 */
export async function enableMfa(
  userId: string,
  secret: string,
  recoveryCodes?: string[],
): Promise<boolean> {
  await connectDB()

  // Hash recovery codes before storing
  const hashedCodes = (recoveryCodes || []).map((code) =>
    crypto.createHash("sha256").update(code.replace(/-/g, "").toUpperCase()).digest("hex"),
  )

  const result = await User.updateOne(
    { _id: userId },
    {
      $set: {
        "mfa.secret": secret,
        "mfa.enabled": true,
        "mfa.enabledAt": new Date(),
        "mfa.recoveryCodes": hashedCodes,
      },
    },
  )
  return result.modifiedCount > 0
}

/**
 * Check if MFA is enabled for a user and validate the token.
 * Includes rate limiting (5 attempts / 15 min) and recovery code fallback.
 * Returns { required, valid, rateLimited }.
 */
export async function checkMfa(
  userId: string,
  token?: string | null,
): Promise<{ required: boolean; valid: boolean; rateLimited?: boolean }> {
  await connectDB()
  const user = await User.findById(userId)
    .select("mfa")
    .lean() as any

  const mfa = user?.mfa
  if (!mfa?.enabled || !mfa?.secret) {
    return { required: false, valid: true }
  }

  if (!token) {
    return { required: true, valid: false }
  }

  // Rate limit MFA verification attempts
  const rl = checkRateLimit(`mfa-verify:${userId}`, {
    maxRequests: MFA_RATE_LIMIT_MAX,
    windowMs: MFA_RATE_LIMIT_WINDOW_MS,
  })
  if (!rl.allowed) {
    return { required: true, valid: false, rateLimited: true }
  }

  // Try TOTP code first
  const valid = verifyTotpCode(token, mfa.secret)
  if (valid) {
    return { required: true, valid: true }
  }

  // Try recovery code fallback
  const normalizedToken = token.replace(/-/g, "").toUpperCase()
  const hashedToken = crypto.createHash("sha256").update(normalizedToken).digest("hex")
  const recoveryCodes: string[] = mfa.recoveryCodes || []
  const codeIndex = recoveryCodes.indexOf(hashedToken)

  if (codeIndex !== -1) {
    // Consume recovery code (one-time use)
    await User.updateOne(
      { _id: userId },
      { $pull: { "mfa.recoveryCodes": hashedToken } },
    )
    return { required: true, valid: true }
  }

  return { required: true, valid: false }
}

/**
 * Get remaining recovery code count for a user.
 */
export async function getRecoveryCodeCount(userId: string): Promise<number> {
  await connectDB()
  const user = await User.findById(userId).select("mfa.recoveryCodes").lean() as any
  return (user?.mfa?.recoveryCodes || []).length
}

/**
 * Regenerate recovery codes (invalidates old ones).
 */
export async function regenerateRecoveryCodes(userId: string): Promise<string[]> {
  await connectDB()
  const codes = generateRecoveryCodes()
  const hashedCodes = codes.map((code) =>
    crypto.createHash("sha256").update(code.replace(/-/g, "").toUpperCase()).digest("hex"),
  )

  await User.updateOne(
    { _id: userId },
    { $set: { "mfa.recoveryCodes": hashedCodes } },
  )

  return codes
}

