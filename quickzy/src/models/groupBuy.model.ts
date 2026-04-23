import mongoose from "mongoose"

/**
 * Group Buy — Triggered when 50+ users demand the same product.
 * Creates a time-limited group purchase event with negotiated bulk pricing.
 * Stores can opt-in to fulfill the group buy at a discounted rate.
 *
 * Lifecycle: pending → active → fulfilled | expired | cancelled
 */

interface IGroupBuyParticipant {
  user: mongoose.Types.ObjectId
  quantity: number
  joinedAt: Date
}

interface IGroupBuyOffer {
  store: mongoose.Types.ObjectId
  pricePerUnit: number
  minQuantity: number
  maxQuantity: number
  offeredAt: Date
}

interface IGroupBuy {
  demandRequest: mongoose.Types.ObjectId
  productName: string
  category: string
  city: string
  targetQuantity: number
  currentQuantity: number
  participants: IGroupBuyParticipant[]
  offers: IGroupBuyOffer[]
  selectedOffer?: mongoose.Types.ObjectId
  originalPrice: number
  groupPrice: number
  discountPercent: number
  status: "pending" | "active" | "fulfilled" | "expired" | "cancelled"
  expiresAt: Date
  fulfilledAt?: Date
  createdBy: mongoose.Types.ObjectId
  autoTriggered: boolean
  createdAt: Date
  updatedAt: Date
}

const groupBuyParticipantSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    quantity: { type: Number, required: true, min: 1, default: 1 },
    joinedAt: { type: Date, default: Date.now },
  },
  { _id: false },
)

const groupBuyOfferSchema = new mongoose.Schema(
  {
    store: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    pricePerUnit: { type: Number, required: true, min: 0 },
    minQuantity: { type: Number, required: true, min: 1 },
    maxQuantity: { type: Number, required: true, min: 1 },
    offeredAt: { type: Date, default: Date.now },
  },
  { _id: true },
)

const groupBuySchema = new mongoose.Schema<IGroupBuy>(
  {
    demandRequest: { type: mongoose.Schema.Types.ObjectId, ref: "DemandRequest", required: true },
    productName: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true },
    targetQuantity: { type: Number, required: true, min: 10 },
    currentQuantity: { type: Number, default: 0, min: 0 },
    participants: [groupBuyParticipantSchema],
    offers: [groupBuyOfferSchema],
    selectedOffer: { type: mongoose.Schema.Types.ObjectId },
    originalPrice: { type: Number, required: true, min: 0 },
    groupPrice: { type: Number, required: true, min: 0 },
    discountPercent: { type: Number, default: 0, min: 0, max: 80 },
    status: {
      type: String,
      enum: ["pending", "active", "fulfilled", "expired", "cancelled"],
      default: "pending",
    },
    expiresAt: { type: Date, required: true },
    fulfilledAt: { type: Date },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    autoTriggered: { type: Boolean, default: false },
  },
  { timestamps: true },
)

groupBuySchema.index({ status: 1, expiresAt: 1 })
groupBuySchema.index({ demandRequest: 1 })
groupBuySchema.index({ city: 1, category: 1, status: 1 })

const GroupBuy =
  mongoose.models.GroupBuy ||
  mongoose.model<IGroupBuy>("GroupBuy", groupBuySchema)

export default GroupBuy
export type { IGroupBuy, IGroupBuyParticipant, IGroupBuyOffer }
