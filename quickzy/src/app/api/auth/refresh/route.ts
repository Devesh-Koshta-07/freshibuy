import { NextRequest, NextResponse } from "next/server";
import { verifyRefreshToken, signAccessToken } from "@/lib/jwt";
import { redisGet } from "@/lib/redis";

/**
 * POST /api/auth/refresh
 * Reads refresh token from httpOnly cookie, validates against Redis,
 * and issues a new access token.
 *
 * @see PRD §6.1
 */
export async function POST(req: NextRequest) {
  try {
    // Read refresh token from httpOnly cookie
    const refreshToken = req.cookies.get("freshiby_refresh_token")?.value;

    if (!refreshToken) {
      return NextResponse.json(
        { error: "No refresh token found" },
        { status: 401 }
      );
    }

    // ── Verify JWT signature + expiry ──
    const payload = await verifyRefreshToken(refreshToken);

    if (!payload) {
      // Clear the invalid cookie
      const response = NextResponse.json(
        { error: "Invalid or expired refresh token" },
        { status: 401 }
      );
      response.cookies.delete("freshiby_refresh_token");
      return response;
    }

    // ── Check session exists in Redis ──
    const sessionKey = `session:${refreshToken}`;
    const session = await redisGet(sessionKey);

    if (!session) {
      // Token was revoked — session no longer in Redis
      const response = NextResponse.json(
        { error: "Session expired or revoked" },
        { status: 401 }
      );
      response.cookies.delete("freshiby_refresh_token");
      return response;
    }

    // ── Issue new access token ──
    const accessToken = await signAccessToken({
      userId: payload.userId,
      email: payload.email,
      name: payload.name,
      role: payload.role,
    });

    return NextResponse.json({
      success: true,
      accessToken,
    });
  } catch (error) {
    console.error("[RefreshToken] Error:", error);
    return NextResponse.json(
      { error: "Failed to refresh token" },
      { status: 500 }
    );
  }
}
