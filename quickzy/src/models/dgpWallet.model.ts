import mongoose from 'mongoose'

export interface IDgpEntry {
  user: mongoose.Types.ObjectId
  categoryPath: string // e.g. 'grocery/oils/cold-pressed'
  quarter: string // e.g. '2025-Q2'
  balance: number // DGP this quarter
  lifetimeBalance: number
  updatedAt: Date
}

const dgpWalletSchema = new mongoose.Schema<IDgpEntry>(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    categoryPath: { type: String, required: true, trim: true, maxlength: 200 },
    quarter: { type: String, required: true },
    balance: { type: Number, default: 0, min: 0 },
    lifetimeBalance: { type: Number, default: 0, min: 0 },
    updatedAt: { type: Date, default: Date.now },
  },
)

dgpWalletSchema.index({ user: 1, categoryPath: 1, quarter: 1 }, { unique: true })

const DgpWallet =
  mongoose.models.DgpWallet || mongoose.model<IDgpEntry>('DgpWallet', dgpWalletSchema)

export default DgpWallet
