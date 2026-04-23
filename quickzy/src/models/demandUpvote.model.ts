import mongoose from 'mongoose'

export interface IDemandUpvote {
  _id?: mongoose.Types.ObjectId
  request: mongoose.Types.ObjectId
  user: mongoose.Types.ObjectId
  value: 1 | -1
  ipHash?: string
  createdAt?: Date
}

const demandUpvoteSchema = new mongoose.Schema<IDemandUpvote>(
  {
    request: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DemandRequest',
      required: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    value: {
      type: Number,
      enum: [1, -1],
      default: 1,
      required: true,
    },
    ipHash: { type: String, trim: true, maxlength: 128 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
)

// Unique compound — one upvote per user per request
demandUpvoteSchema.index({ request: 1, user: 1 }, { unique: true })

const DemandUpvote =
  mongoose.models.DemandUpvote || mongoose.model<IDemandUpvote>('DemandUpvote', demandUpvoteSchema)

export default DemandUpvote
