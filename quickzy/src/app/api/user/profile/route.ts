/**
 * User Profile API (PRD §5.2)
 *
 * GET  /api/user/profile — return current user profile (name, email, phone, image)
 * PUT  /api/user/profile — update name, phone (with Zod validation)
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/auth";
import connectDB from "@/lib/db";
import { DELIVERY_PAYOUT_PREFERENCES } from "@/lib/deliveryFinance";
import { finalizeApiResponse } from "@/lib/performance/api";
import User from "@/models/user.model";

const ROUTE_NAME = "api-user-profile";

// ── Zod schema for PUT body ──

const updateProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Name cannot be empty")
    .max(100, "Name too long")
    .optional(),
  mobile: z
    .string()
    .trim()
    .regex(/^[+]?[0-9\s-]{7,15}$/, "Invalid phone number format")
    .optional(),
  deliveryPayoutPreference: z
    .enum(DELIVERY_PAYOUT_PREFERENCES)
    .optional(),
}).refine((data) => data.name !== undefined || data.mobile !== undefined || data.deliveryPayoutPreference !== undefined, {
  message: "At least one field must be provided",
});

// ── GET handler ──

export async function GET() {
  const startTime = performance.now();

  try {
    const session = await auth();
    const userId = session?.user?.id;

    if (!userId) {
      return finalizeApiResponse(
        NextResponse.json({ message: "Unauthenticated" }, { status: 401 }),
        ROUTE_NAME,
        startTime,
      );
    }

    await connectDB();

    const user = await User.findById(userId)
      .select("name email mobile image role createdAt deliveryPayoutPreference")
      .lean();

    if (!user) {
      return finalizeApiResponse(
        NextResponse.json({ message: "User not found" }, { status: 404 }),
        ROUTE_NAME,
        startTime,
      );
    }

    return finalizeApiResponse(
      NextResponse.json({
        _id: String(user._id),
        name: user.name ?? null,
        email: user.email,
        mobile: user.mobile ?? null,
        image: user.image ?? null,
        role: user.role,
        deliveryPayoutPreference:
          typeof user.deliveryPayoutPreference === "string" ? user.deliveryPayoutPreference : "weekly",
        createdAt: (user as any /* eslint-disable-line @typescript-eslint/no-explicit-any */).createdAt,
      }),
      ROUTE_NAME,
      startTime,
    );
  } catch (error) {
    return finalizeApiResponse(
      NextResponse.json(
        { message: `get profile error: ${error}` },
        { status: 500 },
      ),
      ROUTE_NAME,
      startTime,
    );
  }
}

// ── PUT handler ──

export async function PUT(request: NextRequest) {
  const startTime = performance.now();

  try {
    const session = await auth();
    const userId = session?.user?.id;

    if (!userId) {
      return finalizeApiResponse(
        NextResponse.json({ message: "Unauthenticated" }, { status: 401 }),
        ROUTE_NAME,
        startTime,
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return finalizeApiResponse(
        NextResponse.json({ message: "Invalid request body" }, { status: 400 }),
        ROUTE_NAME,
        startTime,
      );
    }

    const parsed = updateProfileSchema.safeParse(body);
    if (!parsed.success) {
      const firstError = parsed.error.issues[0]?.message ?? "Validation failed";
      return finalizeApiResponse(
        NextResponse.json({ message: firstError, errors: parsed.error.issues }, { status: 400 }),
        ROUTE_NAME,
        startTime,
      );
    }

    const update: Record<string, unknown> = {};
    if (parsed.data.name !== undefined) update.name = parsed.data.name;
    if (parsed.data.mobile !== undefined) update.mobile = parsed.data.mobile;
    if (parsed.data.deliveryPayoutPreference !== undefined) {
      if (session?.user?.role !== "deliveryboy" && session?.user?.role !== "deliveryBoy") {
        return finalizeApiResponse(
          NextResponse.json({ message: "Only delivery partners can update payout preference" }, { status: 403 }),
          ROUTE_NAME,
          startTime,
        );
      }
      update.deliveryPayoutPreference = parsed.data.deliveryPayoutPreference;
    }

    await connectDB();

    const user = await User.findByIdAndUpdate(
      userId,
      { $set: update },
      { new: true, runValidators: true },
    )
      .select("name email mobile image role createdAt deliveryPayoutPreference")
      .lean();

    if (!user) {
      return finalizeApiResponse(
        NextResponse.json({ message: "User not found" }, { status: 404 }),
        ROUTE_NAME,
        startTime,
      );
    }

    return finalizeApiResponse(
      NextResponse.json({
        _id: String(user._id),
        name: user.name ?? null,
        email: user.email,
        mobile: user.mobile ?? null,
        image: user.image ?? null,
        role: user.role,
        deliveryPayoutPreference:
          typeof user.deliveryPayoutPreference === "string" ? user.deliveryPayoutPreference : "weekly",
        createdAt: (user as any /* eslint-disable-line @typescript-eslint/no-explicit-any */).createdAt,
      }),
      ROUTE_NAME,
      startTime,
    );
  } catch (error) {
    return finalizeApiResponse(
      NextResponse.json(
        { message: `update profile error: ${error}` },
        { status: 500 },
      ),
      ROUTE_NAME,
      startTime,
    );
  }
}
