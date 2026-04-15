import mongoose from "mongoose";

import { cacheInvalidatePattern } from "@/lib/cache";
import SearchDocument from "@/models/searchDocument.model";
import {
  createCharacterNgrams,
  createEdgeNgrams,
  normalizeSearchText,
  parsePriceNumber,
  tokenizeSearchText,
  uniqueStrings,
} from "@/lib/search/text";
import { deleteElasticsearchDocument, upsertElasticsearchDocument } from "@/lib/search/elasticsearch";

export type SearchableGrocerySource = {
  _id: mongoose.Types.ObjectId | string;
  slug?: string;
  name: string;
  category: string;
  brand?: string;
  price: string;
  unit: string;
  image: string;
  stock?: number;
  rating?: number;
  reviewCount?: number;
  discountPercent?: number;
  tags?: string[];
  isActive?: boolean;
  createdAt?: Date | null;
  updatedAt?: Date | null;
};

export const buildSearchDocumentPayload = (grocery: SearchableGrocerySource) => {
  const tags = Array.isArray(grocery.tags) ? grocery.tags.filter(Boolean) : [];
  const searchableParts = [
    grocery.name,
    grocery.brand || "",
    grocery.category,
    ...tags,
  ].filter(Boolean);
  const searchText = searchableParts.join(" ");
  const tokens = uniqueStrings(searchableParts.flatMap((part) => tokenizeSearchText(part)));
  const prefixes = uniqueStrings(tokens.flatMap((token) => createEdgeNgrams(token)));
  const trigrams = uniqueStrings(searchableParts.flatMap((part) => createCharacterNgrams(part)));
  const rating = typeof grocery.rating === "number" ? grocery.rating : 0;
  const reviewCount = typeof grocery.reviewCount === "number" ? grocery.reviewCount : 0;
  const discountPercent = typeof grocery.discountPercent === "number" ? grocery.discountPercent : 0;
  const stock = typeof grocery.stock === "number" ? grocery.stock : 0;

  const popularityScore =
    rating * 14 +
    Math.log10(reviewCount + 1) * 25 +
    discountPercent * 1.2 +
    Math.min(stock, 50) * 0.35;

  return {
    groceryId: new mongoose.Types.ObjectId(String(grocery._id)),
    slug: grocery.slug || "",
    name: grocery.name,
    category: grocery.category,
    brand: grocery.brand || "",
    price: grocery.price,
    priceNumber: parsePriceNumber(grocery.price),
    unit: grocery.unit,
    image: grocery.image,
    stock,
    rating,
    reviewCount,
    discountPercent,
    tags,
    isActive: grocery.isActive !== false,
    searchText,
    normalizedName: normalizeSearchText(grocery.name),
    normalizedCategory: normalizeSearchText(grocery.category),
    normalizedBrand: normalizeSearchText(grocery.brand || ""),
    tokens,
    prefixes,
    trigrams,
    popularityScore,
    sourceCreatedAt: grocery.createdAt || null,
    sourceUpdatedAt: grocery.updatedAt || null,
  };
};

export const syncSearchDocumentFromGrocery = async (grocery: SearchableGrocerySource) => {
  const payload = buildSearchDocumentPayload(grocery);

  await SearchDocument.updateOne(
    { groceryId: payload.groceryId },
    { $set: payload },
    { upsert: true },
  );

  await Promise.allSettled([
    cacheInvalidatePattern("search:*"),
    upsertElasticsearchDocument({
      ...payload,
      groceryId: String(payload.groceryId),
    }),
  ]);
};

export const syncSearchDocumentsBatch = async (groceries: SearchableGrocerySource[]) => {
  if (!groceries.length) return;

  const payloads = groceries.map((grocery) => buildSearchDocumentPayload(grocery));
  await SearchDocument.bulkWrite(
    payloads.map((payload) => ({
      updateOne: {
        filter: { groceryId: payload.groceryId },
        update: { $set: payload },
        upsert: true,
      },
    })),
    { ordered: false },
  );

  await cacheInvalidatePattern("search:*");
  await Promise.allSettled(
    payloads.map((payload) =>
      upsertElasticsearchDocument({
        ...payload,
        groceryId: String(payload.groceryId),
      }),
    ),
  );
};

export const deleteSearchDocumentByGroceryId = async (groceryId: string | mongoose.Types.ObjectId) => {
  const normalizedId = String(groceryId);

  await Promise.allSettled([
    SearchDocument.deleteOne({ groceryId: normalizedId }),
    cacheInvalidatePattern("search:*"),
    deleteElasticsearchDocument(normalizedId),
  ]);
};
