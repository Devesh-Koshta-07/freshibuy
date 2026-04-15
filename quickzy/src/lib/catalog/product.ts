import connectDB from "@/lib/db";
import { getProductByIdCached } from "@/lib/productCache";
import Grocery from "@/models/grocery.model";
import User from "@/models/user.model";

export type ProductDetails = {
  _id: string;
  name: string;
  category: string;
  price: string;
  unit: string;
  images: string[];
  description?: string;
  productHighlights: string[];
  stock: number;
  discountPercent: number;
  rating: number;
  reviewCount: number;
  fulfillmentMethod: string;
  storeId?: string;
  storeInfo?: { name: string; logo?: string; description?: string };
  sellerInfo?: { name: string; image?: string };
  isIndependentSeller: boolean;
  createdAt?: string;
  updatedAt?: string;
};

const loadProductDetails = async (id: string): Promise<ProductDetails | null> => {
  await connectDB();

  const doc = (await Grocery.findOne({ _id: id, isActive: true })
    .select(
      "name category price unit image imageUrls description productHighlights store seller stock discountPercent rating reviewCount fulfillmentMethod createdAt updatedAt",
    )
    .lean()) as Record<string, unknown> | null;

  if (!doc) {
    return null;
  }

  const [storeDoc, sellerDoc] = await Promise.all([
    doc.store
      ? (User.findById(doc.store).select("name image storeProfile").lean() as Promise<Record<string, unknown> | null>)
      : Promise.resolve(null),
    doc.seller
      ? (User.findById(doc.seller).select("name image").lean() as Promise<Record<string, unknown> | null>)
      : Promise.resolve(null),
  ]);

  let storeInfo: ProductDetails["storeInfo"];
  if (storeDoc) {
    const profile = (storeDoc.storeProfile ?? {}) as Record<string, unknown>;
    const fallbackName = typeof storeDoc.name === "string" ? storeDoc.name : "Store";
    const fallbackLogo = typeof storeDoc.image === "string" ? storeDoc.image : undefined;
    storeInfo = {
      name: typeof profile.name === "string" && profile.name.trim() ? profile.name : fallbackName,
      logo: typeof profile.logo === "string" && profile.logo.trim() ? profile.logo : fallbackLogo,
      description: typeof profile.description === "string" ? profile.description : undefined,
    };
  }

  let sellerInfo: ProductDetails["sellerInfo"];
  if (sellerDoc) {
    sellerInfo = {
      name: typeof sellerDoc.name === "string" ? sellerDoc.name : "Seller",
      image: typeof sellerDoc.image === "string" ? sellerDoc.image : undefined,
    };
  }

  const images: string[] = [];
  if (typeof doc.image === "string" && doc.image.trim()) {
    images.push(doc.image);
  }
  const extraImages = Array.isArray(doc.imageUrls) ? doc.imageUrls : [];
  for (const image of extraImages) {
    if (typeof image === "string" && image.trim() && !images.includes(image)) {
      images.push(image);
    }
  }

  return {
    _id: String(doc._id),
    name: String(doc.name ?? ""),
    category: String(doc.category ?? ""),
    price: String(doc.price ?? "0"),
    unit: String(doc.unit ?? ""),
    images,
    description: typeof doc.description === "string" && doc.description.trim() ? doc.description : undefined,
    productHighlights: Array.isArray(doc.productHighlights)
      ? doc.productHighlights.filter((value): value is string => typeof value === "string" && value.trim().length > 0)
      : [],
    stock: typeof doc.stock === "number" && Number.isFinite(doc.stock) ? doc.stock : 0,
    discountPercent:
      typeof doc.discountPercent === "number" && Number.isFinite(doc.discountPercent) ? doc.discountPercent : 0,
    rating: typeof doc.rating === "number" && Number.isFinite(doc.rating) ? doc.rating : 0,
    reviewCount: typeof doc.reviewCount === "number" && Number.isFinite(doc.reviewCount) ? doc.reviewCount : 0,
    fulfillmentMethod: typeof doc.fulfillmentMethod === "string" ? doc.fulfillmentMethod : "store_fulfilled",
    storeId: doc.store ? String(doc.store) : undefined,
    storeInfo,
    sellerInfo,
    isIndependentSeller: Boolean(doc.seller),
    createdAt: doc.createdAt ? new Date(String(doc.createdAt)).toISOString() : undefined,
    updatedAt: doc.updatedAt ? new Date(String(doc.updatedAt)).toISOString() : undefined,
  };
};

export const getProductDetails = async (id: string) => getProductByIdCached(id, () => loadProductDetails(id));
