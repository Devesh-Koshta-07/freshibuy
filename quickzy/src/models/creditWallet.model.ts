import mongoose from 'mongoose'

export interface ICreditTransaction {
  type: 'credit' | 'debit'
  amount: number
  reason: string
  orderId?: mongoose.Types.ObjectId
  createdAt: Date
  expiresAt?: Date
}

export interface ICreditWallet {
  _id?: mongoose.Types.ObjectId
  user: mongoose.Types.ObjectId
  balance: number
  transactions: ICreditTransaction[]
  createdAt?: Date
  updatedAt?: Date
}

const creditTransactionSchema = new mongoose.Schema<ICreditTransaction>(
  {
    type: { type: String, enum: ['credit', 'debit'], required: true },
    amount: { type: Number, required: true, min: 0 },
    reason: { type: String, required: true, trim: true, maxlength: 200 },
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order' },
    createdAt: { type: Date, default: Date.now },
    expiresAt: { type: Date },
  },
  { _id: true },
)

const creditWalletSchema = new mongoose.Schema<ICreditWallet>(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    balance: { type: Number, default: 0, min: 0 },
    transactions: { type: [creditTransactionSchema], default: [] },
  },
  { timestamps: true },
)

creditWalletSchema.index({ user: 1 }, { unique: true })

const CreditWallet =
  mongoose.models.CreditWallet || mongoose.model<ICreditWallet>('CreditWallet', creditWalletSchema)

export default CreditWallet
