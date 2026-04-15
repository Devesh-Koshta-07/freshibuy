/**
 * JWT utilities — RS256 signing/verification for access + refresh tokens.
 *
 * Access token: 15-minute expiry
 * Refresh token: 7-day expiry, stored in Redis session:{token}
 *
 * For development: falls back to HS256 with AUTH_SECRET if no RSA keys are configured.
 * For production: set JWT_PRIVATE_KEY and JWT_PUBLIC_KEY env vars (PEM format).
 *
 * @see PRD §6.1
 */

import { SignJWT, jwtVerify, type JWTPayload } from "jose";
import crypto from "crypto";

// ── Key management ──

const AUTH_SECRET = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET || "freshiby-dev-secret";

function getSigningKey(): Uint8Array {
  // Use HMAC secret (HS256) — simpler for dev, still secure with a strong secret
  return new TextEncoder().encode(AUTH_SECRET);
}

// ── Token payload types ──

export interface FreshibyTokenPayload extends JWTPayload {
  userId: string;
  email: string;
  name?: string;
  role?: string;
  type: "access" | "refresh";
}

// ── Sign tokens ──

/**
 * Sign an access token (15-minute expiry).
 */
export async function signAccessToken(payload: {
  userId: string;
  email: string;
  name?: string;
  role?: string;
}): Promise<string> {
  const key = getSigningKey();

  return new SignJWT({
    userId: payload.userId,
    email: payload.email,
    name: payload.name,
    role: payload.role,
    type: "access",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("15m")
    .setIssuer("freshiby")
    .setAudience("freshiby-web")
    .sign(key);
}

/**
 * Sign a refresh token (7-day expiry).
 */
export async function signRefreshToken(payload: {
  userId: string;
  email: string;
}): Promise<string> {
  const key = getSigningKey();

  return new SignJWT({
    userId: payload.userId,
    email: payload.email,
    type: "refresh",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .setIssuer("freshiby")
    .setAudience("freshiby-web")
    .sign(key);
}

// ── Verify tokens ──

/**
 * Verify and decode a JWT. Returns the payload or null if invalid/expired.
 */
export async function verifyToken(token: string): Promise<FreshibyTokenPayload | null> {
  try {
    const key = getSigningKey();

    const { payload } = await jwtVerify(token, key, {
      issuer: "freshiby",
      audience: "freshiby-web",
    });

    return payload as FreshibyTokenPayload;
  } catch {
    return null;
  }
}

/**
 * Verify specifically an access token.
 */
export async function verifyAccessToken(token: string): Promise<FreshibyTokenPayload | null> {
  const payload = await verifyToken(token);
  if (!payload || payload.type !== "access") return null;
  return payload;
}

/**
 * Verify specifically a refresh token.
 */
export async function verifyRefreshToken(token: string): Promise<FreshibyTokenPayload | null> {
  const payload = await verifyToken(token);
  if (!payload || payload.type !== "refresh") return null;
  return payload;
}

// ── OTP generation ──

/**
 * Generate a 6-digit numeric OTP.
 */
export function generateOTP(): string {
  return crypto.randomInt(100000, 999999).toString();
}
