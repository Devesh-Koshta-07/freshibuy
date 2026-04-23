import mongoose from 'mongoose'

export interface IEscrowLedger {
  _id?: mongoose.Types.ObjectId
  order: mongoose.Types.ObjectId
  paymentGatewayId: string
  user: mongoose.Types.ObjectId
  store: mongoose.Types.ObjectId

  // ── Money breakdown ──
  grossAmount: number
  deliveryFee: number
  commissionPercent: number
  commissionAmount: number
  netPayout: number // Amount store receives after commission
  partnerEarning: number // Delivery partner's 70% of delivery fee
  platformDeliveryShare: number // Platform's 30% of delivery fee

  // ── Settlement state ──
  status: 'captured' | 'hold' | 'settled' | 'failed' | 'refunded' | 'disputed'
  holdUntil: Date // T+2 from delivery confirmation
  settlementAttempts: number
  lastAttemptAt?: Date
  settledAt?: Date
  transferId?: string // Stripe Transfer ID on settlement

  // ── Refund tracking ──
  refundAmount?: number
  refundReason?: string
  refundedAt?: Date
  storeDebitedForRefund?: boolean

  // ── Commission breakdown (for Super Admin ledger) ──
  commissionBreakdown?: string // e.g. "Base: 10% | Tier (gold): -2% = 8%"

  // ── Stripe Connect ──
  stripeConnectedAccountId?: string
  stripePaymentIntentId?: string

  createdAt?: Date
  updatedAt?: Date
}

const escrowLedgerSchema = new mongoose.Schema<IEscrowLedger>(
  {
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      required: true,
      unique: true,
    },
    paymentGatewayId: { type: String, required: true, trim: true, maxlength: 255 },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    store: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    // Money
    grossAmount: { type: Number, required: true, min: 0 },
    deliveryFee: { type: Number, default: 0, min: 0 },
    commissionPercent: { type: Number, required: true, min: 0, max: 100 },
    commissionAmount: { type: Number, required: true, min: 0 },
    netPayout: { type: Number, required: true, min: 0 },
    partnerEarning: { type: Number, default: 0, min: 0 },
    platformDeliveryShare: { type: Number, default: 0, min: 0 },

    // Settlement
    status: {
      type: String,
      enum: ['captured', 'hold', 'settled', 'failed', 'refunded', 'disputed'],
      default: 'captured',
    },
    holdUntil: { type: Date },
    settlementAttempts: { type: Number, default: 0, min: 0 },
    lastAttemptAt: { type: Date },
    settledAt: { type: Date },
    transferId: { type: String, trim: true, maxlength: 255 },

    // Refunds
    refundAmount: { type: Number, min: 0 },
    refundReason: { type: String, trim: true, maxlength: 500 },
    refundedAt: { type: Date },
    storeDebitedForRefund: { type: Boolean, default: false },

    // Audit
    commissionBreakdown: { type: String, trim: true, maxlength: 500 },

    // Stripe Connect
    stripeConnectedAccountId: { type: String, trim: true, maxlength: 255 },
    stripePaymentIntentId: { type: String, trim: true, maxlength: 255 },
  },
  { timestamps: true },
)

escrowLedgerSchema.index({ store: 1, status: 1 })
escrowLedgerSchema.index({ status: 1, holdUntil: 1 })
escrowLedgerSchema.index({ status: 1, lastAttemptAt: 1 })
escrowLedgerSchema.index({ user: 1, createdAt: -1 })

const EscrowLedger =
  mongoose.models.EscrowLedger || mongoose.model<IEscrowLedger>('EscrowLedger', escrowLedgerSchema)

export default EscrowLedger
