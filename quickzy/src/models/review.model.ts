import mongoose from 'mongoose'

export interface IReview {
  _id?: mongoose.Types.ObjectId
  grocery: mongoose.Types.ObjectId
  store?: mongoose.Types.ObjectId
  seller?: mongoose.Types.ObjectId
  author: mongoose.Types.ObjectId
  rating: number
  comment?: string
  createdAt?: Date
  updatedAt?: Date
}

const reviewSchema = new mongoose.Schema<IReview>(
  {
    grocery: { type: mongoose.Schema.Types.ObjectId, ref: 'Grocery', required: true, index: true },
    store: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    seller: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, trim: true, maxlength: 600 },
  },
  { timestamps: true },
)

reviewSchema.index({ grocery: 1, author: 1 }, { unique: true })
reviewSchema.index({ seller: 1, createdAt: -1 })

const Review = mongoose.models.Review || mongoose.model<IReview>('Review', reviewSchema)

export default Review

