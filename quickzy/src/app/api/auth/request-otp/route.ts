import { NextRequest, NextResponse } from "next/server";
import { generateOTP } from "@/lib/jwt";
import { redisSet, redisGet, redisIncr, redisExpire } from "@/lib/redis";
import nodemailer from "nodemailer";

/**
 * POST /api/auth/request-otp
 * Body: { email: string }
 *
 * Generates a 6-digit OTP, stores in Redis otp:{email} with 10-min TTL,
 * rate-limited to 3 requests per minute per email.
 * Sends OTP via Nodemailer.
 *
 * @see PRD §6.2
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { email } = body;

    if (!email || typeof email !== "string") {
      return NextResponse.json(
        { error: "Email is required" },
        { status: 400 }
      );
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(normalizedEmail)) {
      return NextResponse.json(
        { error: "Invalid email format" },
        { status: 400 }
      );
    }

    // ── Rate limiting: 3 requests per minute per email ──
    const rateLimitKey = `ratelimit:otp:${normalizedEmail}`;
    const currentCount = await redisIncr(rateLimitKey);

    if (currentCount === 1) {
      // First request — set 60s window
      await redisExpire(rateLimitKey, 60);
    }

    if (currentCount > 3) {
      return NextResponse.json(
        { error: "Too many OTP requests. Please wait 1 minute." },
        { status: 429 }
      );
    }

    // ── Generate and store OTP ──
    const otp = generateOTP();
    const otpKey = `otp:${normalizedEmail}`;

    // Store OTP with 10-minute TTL
    await redisSet(otpKey, otp, 600);

    // ── Send OTP via email ──
    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: process.env.EMAIL,
        pass: process.env.PASS,
      },
    });

    await transporter.sendMail({
      from: `"Freshiby" <${process.env.EMAIL}>`,
      to: normalizedEmail,
      subject: "Your Freshiby Login Code",
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 40px 24px;">
          <div style="text-align: center; margin-bottom: 32px;">
            <h1 style="color: #F97316; font-size: 28px; margin: 0;">🛒 Freshiby</h1>
            <p style="color: #6B7280; font-size: 14px; margin-top: 8px;">Your grocery delivery partner</p>
          </div>
          <div style="background: linear-gradient(135deg, #FFF7ED 0%, #FFEDD5 100%); border-radius: 16px; padding: 32px; text-align: center; border: 1px solid #FED7AA;">
            <p style="color: #374151; font-size: 16px; margin: 0 0 16px;">Your verification code is:</p>
            <div style="background: white; border-radius: 12px; padding: 20px; display: inline-block; box-shadow: 0 2px 8px rgba(0,0,0,0.06);">
              <span style="font-size: 36px; font-weight: 700; letter-spacing: 8px; color: #F97316; font-family: monospace;">${otp}</span>
            </div>
            <p style="color: #6B7280; font-size: 13px; margin-top: 20px;">This code expires in <strong>10 minutes</strong>.</p>
          </div>
          <p style="color: #9CA3AF; font-size: 12px; text-align: center; margin-top: 24px;">
            If you didn't request this code, you can safely ignore this email.
          </p>
        </div>
      `,
    });

    console.log(`[OTP] Sent to ${normalizedEmail}`);

    return NextResponse.json({
      success: true,
      message: "OTP sent to your email",
      expiresIn: 600, // 10 minutes
    });
  } catch (error) {
    console.error("[RequestOTP] Error:", error);
    return NextResponse.json(
      { error: "Failed to send OTP" },
      { status: 500 }
    );
  }
}
