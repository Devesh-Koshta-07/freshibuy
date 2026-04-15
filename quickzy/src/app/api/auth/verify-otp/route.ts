import { NextRequest, NextResponse } from "next/server";
import { signAccessToken, signRefreshToken } from "@/lib/jwt";
import { redisGet, redisDel, redisSet } from "@/lib/redis";
import connectDB from "@/lib/db";
import mongoose from "mongoose";
import { getSupabaseAdmin } from "@/lib/supabase";

/**
 * POST /api/auth/verify-otp
 * Body: { email: string, otp: string }
 *
 * Verifies OTP against Redis, issues JWT pair, upserts user in both
 * MongoDB and Supabase, and sets refresh token as httpOnly cookie.
 *
 * @see PRD §6.2
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { email, otp } = body;

    if (!email || !otp) {
      return NextResponse.json(
        { error: "Email and OTP are required" },
        { status: 400 }
      );
    }

    const normalizedEmail = email.trim().toLowerCase();
    const otpKey = `otp:${normalizedEmail}`;

    // ── Verify OTP ──
    const storedOtp = await redisGet(otpKey);

    if (!storedOtp) {
      return NextResponse.json(
        { error: "OTP expired or not found. Please request a new one." },
        { status: 400 }
      );
    }

    if (storedOtp !== otp.toString().trim()) {
      return NextResponse.json(
        { error: "Invalid OTP. Please check and try again." },
        { status: 400 }
      );
    }

    // OTP is valid — delete it so it can't be reused
    await redisDel(otpKey);

    // ── Upsert user in MongoDB ──
    await connectDB();
    const User = mongoose.models.User || mongoose.model("User", new mongoose.Schema({
      email: { type: String, required: true, unique: true },
      name: String,
      phone: String,
      role: { type: String, default: "user" },
      isVerified: { type: Boolean, default: true },
      lastLogin: Date,
      createdAt: { type: Date, default: Date.now },
      updatedAt: { type: Date, default: Date.now },
    }));

    let user = await User.findOne({ email: normalizedEmail });

    if (!user) {
      // New user — create
      user = await User.create({
        email: normalizedEmail,
        role: "user",
        isVerified: true,
        lastLogin: new Date(),
      });
    } else {
      // Existing user — update last login
      user.lastLogin = new Date();
      user.updatedAt = new Date();
      await user.save();
    }

    // ── Upsert user in Supabase ──
    try {
      const supabase = getSupabaseAdmin();
      const { data: existingSbUser } = await supabase
        .from("users")
        .select("id")
        .eq("email", normalizedEmail)
        .single();

      if (!existingSbUser) {
        await supabase.from("users").insert({
          email: normalizedEmail,
          name: user.name || null,
          phone: user.phone || null,
          mongo_user_id: user._id.toString(),
        });
      } else {
        await supabase
          .from("users")
          .update({ updated_at: new Date().toISOString() })
          .eq("email", normalizedEmail);
      }
    } catch (sbError) {
      // Supabase sync failure is non-fatal — MongoDB is source of truth
      console.warn("[VerifyOTP] Supabase sync warning:", sbError);
    }

    // ── Issue JWT pair ──
    const tokenPayload = {
      userId: user._id.toString(),
      email: normalizedEmail,
      name: user.name || undefined,
      role: user.role || "user",
    };

    const accessToken = await signAccessToken(tokenPayload);
    const refreshToken = await signRefreshToken({
      userId: user._id.toString(),
      email: normalizedEmail,
    });

    // Store refresh token in Redis with 7-day TTL
    const sessionKey = `session:${refreshToken}`;
    await redisSet(sessionKey, JSON.stringify({
      userId: user._id.toString(),
      email: normalizedEmail,
      createdAt: new Date().toISOString(),
    }), 7 * 24 * 60 * 60);

    // ── Build response with httpOnly cookie for refresh token ──
    const response = NextResponse.json({
      success: true,
      accessToken,
      user: {
        id: user._id.toString(),
        email: normalizedEmail,
        name: user.name || null,
        role: user.role || "user",
      },
    });

    // Set refresh token as httpOnly cookie
    response.cookies.set("freshiby_refresh_token", refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 7 * 24 * 60 * 60, // 7 days
    });

    return response;
  } catch (error) {
    console.error("[VerifyOTP] Error:", error);
    return NextResponse.json(
      { error: "Failed to verify OTP" },
      { status: 500 }
    );
  }
}
