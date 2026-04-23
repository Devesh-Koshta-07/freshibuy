/**
 * Freshiby — Centralized Zod validation schemas.
 * Used across all Demand Engine, Boost, Credit, Admin, and Super Admin APIs.
 */

import { z } from "zod"

// ────────────────────────────────────────────────────
// Shared helpers
// ────────────────────────────────────────────────────

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid ObjectId")

const safeString = (max: number) =>
  z.string().trim().min(1, "Cannot be empty").max(max, `Max ${max} characters`)

const positiveInt = z.number().int().min(1)

const page = z.coerce.number().int().min(1).default(1)
const limit = z.coerce.number().int().min(1).max(100).default(20)

// ────────────────────────────────────────────────────
// Demand Engine
// ────────────────────────────────────────────────────

export const createDemandRequestSchema = z.object({
  productName: safeString(120),
  category: safeString(60),
  city: safeString(80),
  description: z.string().trim().max(600).optional(),
  urgency: z.enum(["low", "medium", "high"]).default("medium"),
  imageUrl: z.string().url().max(500).optional(),
})

export const demandCommentSchema = z.object({
  text: safeString(500),
  parentId: objectId.optional(),
})

export const demandUpvoteSchema = z.object({
  demandRequestId: objectId,
})

// ────────────────────────────────────────────────────
// Demand Boost
// ────────────────────────────────────────────────────

export const createBoostSchema = z.object({
  demandRequestId: objectId,
  dailyBudget: z.number().min(50, "Min ₹50/day").max(300, "Max ₹300/day").default(50),
  durationDays: z.number().int().min(1, "Min 1 day").max(30, "Max 30 days").default(7),
})

export const boostActionSchema = z.object({
  action: z.enum(["pause", "resume"]),
})

// ────────────────────────────────────────────────────
// Product Listing
// ────────────────────────────────────────────────────

export const submitListingSchema = z.object({
  productName: safeString(150),
  category: safeString(60),
  price: z.number().min(1, "Price must be at least ₹1"),
  quantity: z.number().int().min(1, "Quantity must be at least 1").max(100000).optional(),
  unit: z.enum(["kg", "g", "L", "ml", "pack", "piece", "dozen", "box", "bundle"]),
  description: z.string().trim().max(1000).optional(),
  fssaiLicense: z.string().trim().max(20).optional(),
  images: z.array(z.string().url()).max(4).optional(),
  demandRequestId: objectId.optional(),
})

export const reviewListingSchema = z.object({
  status: z.enum(["approved", "rejected", "revision"]),
  feedback: z.string().trim().max(600).optional(),
})

// ────────────────────────────────────────────────────
// Credit Wallet
// ────────────────────────────────────────────────────

export const creditRedeemSchema = z.object({
  amount: z.number().int().min(1, "Minimum 1 credit"),
  reason: safeString(200).optional(),
})

// ────────────────────────────────────────────────────
// Super Admin
// ────────────────────────────────────────────────────

export const manualSettleSchema = z.object({
  reason: safeString(600),
})

export const updateSettingsSchema = z.record(
  z.string().max(80),
  z.union([z.string().max(500), z.number(), z.boolean()]),
)

export const toggleRoleViewSchema = z.object({
  targetRole: z.enum(["user", "deliveryboy", "admin", "moderator"]),
})

export const walletAdjustSchema = z.object({
  userId: objectId,
  amount: z.number().int(),
  reason: safeString(300),
})

export const storeActionSchema = z.object({
  storeId: objectId,
  action: z.enum(["activate", "suspend", "ban"]),
  reason: z.string().trim().max(600).optional(),
})

// ────────────────────────────────────────────────────
// Pagination (reusable)
// ────────────────────────────────────────────────────

export const paginationSchema = z.object({
  page,
  limit,
})

// ────────────────────────────────────────────────────
// Helper to validate and return typed data or error response
// ────────────────────────────────────────────────────

import { NextResponse } from "next/server"

export function validate<T>(schema: z.ZodSchema<T>, data: unknown):
  | { success: true; data: T }
  | { success: false; response: NextResponse } {
  const result = schema.safeParse(data)
  if (result.success) {
    return { success: true, data: result.data }
  }
  const firstError = result.error.issues[0]?.message ?? "Validation failed"
  return {
    success: false,
    response: NextResponse.json(
      { message: firstError, errors: result.error.issues },
      { status: 400 },
    ),
  }
}
