import mongoose from 'mongoose'

export interface IProductListingRequest {
  _id?: mongoose.Types.ObjectId
  admin: mongoose.Types.ObjectId
  demandRequest?: mongoose.Types.ObjectId
  productName: string
  description?: string
  category: string
  price: number
  requestedQuantity?: number
  unit: string
  images: string[]
  fssaiLicense?: string
  complianceDocs: string[]
  status: 'pending' | 'approved' | 'rejected' | 'revision'
  reviewedBy?: mongoose.Types.ObjectId
  reviewNotes?: string
  rejectionReason?: string
  submittedAt: Date
  reviewedAt?: Date
  createdAt?: Date
  updatedAt?: Date
}

const productListingRequestSchema = new mongoose.Schema<IProductListingRequest>(
  {
    admin: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    demandRequest: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DemandRequest',
      index: true,
    },
    productName: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 1000 },
    category: { type: String, required: true, trim: true, maxlength: 60 },
    price: { type: Number, required: true, min: 0 },
    requestedQuantity: { type: Number, min: 1, max: 100000 },
    unit: { type: String, required: true, trim: true, maxlength: 30 },
    images: {
      type: [String],
      default: [],
      validate: {
        validator: (v: string[]) => v.length <= 10,
        message: 'Maximum 10 images allowed',
      },
    },
    fssaiLicense: { type: String, trim: true, maxlength: 30 },
    complianceDocs: { type: [String], default: [] },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'revision'],
      default: 'pending',
    },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reviewNotes: { type: String, trim: true, maxlength: 600 },
    rejectionReason: { type: String, trim: true, maxlength: 600 },
    submittedAt: { type: Date, default: Date.now },
    reviewedAt: { type: Date },
  },
  { timestamps: true },
)

productListingRequestSchema.index({ status: 1, submittedAt: 1 })

const ProductListingRequest =
  mongoose.models.ProductListingRequest ||
  mongoose.model<IProductListingRequest>('ProductListingRequest', productListingRequestSchema)

export default ProductListingRequest
