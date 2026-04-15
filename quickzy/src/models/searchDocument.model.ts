import mongoose from "mongoose";

interface ISearchDocument {
  groceryId: mongoose.Types.ObjectId;
  slug?: string;
  name: string;
  category: string;
  brand?: string;
  price: string;
  priceNumber: number;
  unit: string;
  image: string;
  stock: number;
  rating: number;
  reviewCount: number;
  discountPercent: number;
  tags: string[];
  isActive: boolean;
  searchText: string;
  normalizedName: string;
  normalizedCategory: string;
  normalizedBrand: string;
  tokens: string[];
  prefixes: string[];
  trigrams: string[];
  popularityScore: number;
  sourceCreatedAt?: Date | null;
  sourceUpdatedAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
}

const searchDocumentSchema = new mongoose.Schema<ISearchDocument>(
  {
    groceryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Grocery",
      required: true,
      unique: true,
      index: true,
    },
    slug: {
      type: String,
      default: "",
      index: true,
    },
    name: {
      type: String,
      required: true,
    },
    category: {
      type: String,
      required: true,
      index: true,
    },
    brand: {
      type: String,
      default: "",
      index: true,
    },
    price: {
      type: String,
      required: true,
    },
    priceNumber: {
      type: Number,
      default: 0,
      index: true,
    },
    unit: {
      type: String,
      required: true,
    },
    image: {
      type: String,
      required: true,
    },
    stock: {
      type: Number,
      default: 0,
      index: true,
    },
    rating: {
      type: Number,
      default: 0,
      index: true,
    },
    reviewCount: {
      type: Number,
      default: 0,
    },
    discountPercent: {
      type: Number,
      default: 0,
    },
    tags: {
      type: [String],
      default: [],
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    searchText: {
      type: String,
      required: true,
    },
    normalizedName: {
      type: String,
      required: true,
      index: true,
    },
    normalizedCategory: {
      type: String,
      default: "",
      index: true,
    },
    normalizedBrand: {
      type: String,
      default: "",
      index: true,
    },
    tokens: {
      type: [String],
      default: [],
      index: true,
    },
    prefixes: {
      type: [String],
      default: [],
      index: true,
    },
    trigrams: {
      type: [String],
      default: [],
      index: true,
    },
    popularityScore: {
      type: Number,
      default: 0,
    },
    sourceCreatedAt: {
      type: Date,
      default: null,
    },
    sourceUpdatedAt: {
      type: Date,
      default: null,
      index: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

searchDocumentSchema.index({ isActive: 1, normalizedName: 1 });
searchDocumentSchema.index({ isActive: 1, category: 1, brand: 1 });
searchDocumentSchema.index({ isActive: 1, popularityScore: -1 });
searchDocumentSchema.index({ searchText: "text", name: "text", brand: "text", category: "text" });

const SearchDocument =
  mongoose.models.SearchDocument ||
  mongoose.model<ISearchDocument>("SearchDocument", searchDocumentSchema);

export type SearchDocumentRecord = ISearchDocument;
export default SearchDocument;
