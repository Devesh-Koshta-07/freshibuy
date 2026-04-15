import mongoose from "mongoose";

import {
    deleteSearchDocumentByGroceryId,
    syncSearchDocumentFromGrocery,
    type SearchableGrocerySource,
} from "@/lib/search/searchIndex";
import { PRODUCT_HIGHLIGHT_OPTIONS } from "@/lib/marketplace/constants";

interface IGrocery {
    _id?: mongoose.Types.ObjectId,
    name: string,
    slug?: string,
    category: string,
    price: string,
    originalPrice?: number,
    unit: string,
    image: string,
    imageUrls?: string[],
    description?: string,
    productHighlights?: string[],
    store?: mongoose.Types.ObjectId,
    seller?: mongoose.Types.ObjectId,
    sellerRequest?: mongoose.Types.ObjectId,
    commissionRate?: number,
    fulfillmentMethod?: "store_fulfilled" | "seller_pickup",
    stock?: number,
    discountPercent?: number,
    rating?: number,
    reviewCount?: number,
    brand?: string,
    tags?: string[],
    isActive?: boolean,
    createdAt?: Date,
    updatedAt?: Date
}

const grocerySchema = new mongoose.Schema<IGrocery>({
    name: {
        type: String,
        required: true
    },
    slug: {
        type: String,
        unique: true,
        sparse: true,
        index: true
    },
    category: {
        type: String,
        enum: [
            "Fruits & Vegetables",
            "Dairy & Eggs",
            "Rice, Flour & Grains",
            "Snacks & Cookies",
            "Spices & Condiments",
            "Beverages & Juices",
            "Personal Care",
            "Household Essentials",
            "Instant & Ready-to-Eat",
            "Baby & Pet Care"
        ],
        required: true
    },
    price: {
        type: String,
        required: true
    },
    originalPrice: {
        type: Number,
        min: 0,
        default: null
    },
    unit: {
        type: String,
        required: true
    },
    image: {
        type: String,
        required: true
    },
    imageUrls: {
        type: [String],
        default: []
    },
    description: {
        type: String,
        trim: true,
        default: ""
    },
    productHighlights: {
        type: [String],
        enum: PRODUCT_HIGHLIGHT_OPTIONS,
        default: []
    },
    store: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
        index: true
    },
    seller: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        index: true
    },
    sellerRequest: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "SellerRequest",
        index: true
    },
    commissionRate: {
        type: Number,
        min: 0,
        max: 90,
        default: 0
    },
    fulfillmentMethod: {
        type: String,
        enum: ["store_fulfilled", "seller_pickup"],
        default: "store_fulfilled"
    },
    stock: {
        type: Number,
        default: 0,
        min: 0
    },
    rating: {
        type: Number,
        default: 4.0,
        min: 0,
        max: 5
    },
    reviewCount: {
        type: Number,
        default: 0,
        min: 0
    },
    discountPercent: {
        type: Number,
        default: 0,
        min: 0,
        max: 90
    },
    brand: {
        type: String,
        trim: true,
        default: "",
        index: true
    },
    tags: {
        type: [String],
        default: []
    },
    isActive: {
        type: Boolean,
        default: true
    }
}, {
    timestamps: true,
    versionKey: false
})

// ── Slug generation ──
const slugify = (text: string): string =>
    text
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");

grocerySchema.pre("save", function () {
    if (!this.slug || this.isModified("name")) {
        const base = slugify(this.name);
        // Append last 6 chars of _id for uniqueness
        const idSuffix = this._id ? String(this._id).slice(-6) : Math.random().toString(36).slice(2, 8);
        this.slug = `${base}-${idSuffix}`;
    }
});

// ── Performance Indexes ──
grocerySchema.index({ category: 1, isActive: 1, _id: -1 })
grocerySchema.index({ store: 1, category: 1 })
grocerySchema.index({ store: 1, isActive: 1, category: 1, _id: -1 })
grocerySchema.index({ isActive: 1, _id: -1 })
grocerySchema.index({ name: 'text', brand: 'text', tags: 'text' })

grocerySchema.post("save", async function (doc) {
    await syncSearchDocumentFromGrocery(doc.toObject() as SearchableGrocerySource);
});

grocerySchema.post("findOneAndUpdate", async function (doc) {
    if (!doc) return;
    await syncSearchDocumentFromGrocery(
        typeof doc.toObject === "function" ? (doc.toObject() as SearchableGrocerySource) : (doc as SearchableGrocerySource)
    );
});

grocerySchema.post("findOneAndDelete", async function (doc) {
    if (!doc?._id) return;
    await deleteSearchDocumentByGroceryId(String(doc._id));
});


const Grocery = mongoose.models.Grocery || mongoose.model("Grocery", grocerySchema);
export default Grocery

