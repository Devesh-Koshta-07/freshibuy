import mongoose from "mongoose"

/**
 * Demand Boost — Paid placement campaigns created by Store Owners.
 * A store pays ₹50–300/day to prioritize their listing in the demand feed
 * for matching category + location. Only Moderator-verified products can boost.
 */

interface IDemandBoost {
  store: mongoose.Types.ObjectId
  product: mongoose.Types.ObjectId
  demandRequest?: mongoose.Types.ObjectId
  dailyBudget: number
  totalSpent: number
  startDate: Date
  endDate: Date
  impressions: number
  clicks: number
  conversions: number
  status: "active" | "paused" | "expired" | "cancelled"
  category: string
  city: string
  createdAt: Date
  updatedAt: Date
}

const demandBoostSchema = new mongoose.Schema<IDemandBoost>(
  {
    store: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    product: { type: mongoose.Schema.Types.ObjectId, ref: "Grocery", required: true },
    demandRequest: { type: mongoose.Schema.Types.ObjectId, ref: "DemandRequest" },
    dailyBudget: { type: Number, required: true, min: 50, max: 300 },
    totalSpent: { type: Number, default: 0, min: 0 },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    impressions: { type: Number, default: 0, min: 0 },
    clicks: { type: Number, default: 0, min: 0 },
    conversions: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ["active", "paused", "expired", "cancelled"],
      default: "active",
    },
    category: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true },
  },
  { timestamps: true },
)

demandBoostSchema.index({ store: 1, status: 1 })
demandBoostSchema.index({ category: 1, city: 1, status: 1 })
demandBoostSchema.index({ endDate: 1, status: 1 })

const DemandBoost =
  mongoose.models.DemandBoost ||
  mongoose.model<IDemandBoost>("DemandBoost", demandBoostSchema)

export default DemandBoost
