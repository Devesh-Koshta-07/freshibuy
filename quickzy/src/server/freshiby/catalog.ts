import mongoose from "mongoose";

import {
  FRESHIBY_CATEGORY_SUMMARY_TTL_MS,
  FRESHIBY_CATEGORY_TTL_MS,
  FRESHIBY_DEFAULT_CATEGORY_PAGE_SIZE,
  FRESHIBY_HOME_RECENT_POOL_SIZE,
  FRESHIBY_HOME_SHELF_SIZE,
  FRESHIBY_HOMEPAGE_TTL_MS,
  FRESHIBY_MAX_CATEGORY_PAGE_SIZE,
} from "@/features/freshiby/constants";
import type {
  FreshibyCategoryPage,
  FreshibyCategorySummary,
  FreshibyHomepageData,
  FreshibyProduct,
} from "@/features/freshiby/types";
import { cacheGet, cacheSet } from "@/lib/cache";
import connectDB from "@/lib/db";
import { CATEGORY_META, getCategoryMetaBySlug, toCategorySlug } from "@/lib/dashboard/categoryMeta";
import Grocery from "@/models/grocery.model";
import Order from "@/models/order.model";
import User from "@/models/user.model";

type GroceryLean = {
  _id: mongoose.Types.ObjectId;
  name: string;
  category: string;
  price: string;
  unit: string;
  image: string;
  store?: mongoose.Types.ObjectId;
  seller?: mongoose.Types.ObjectId;
  stock?: number;
  discountPercent?: number;
  rating?: number;
  reviewCount?: number;
  createdAt?: Date;
  updatedAt?: Date;
};

type StoreSummary = {
  name: string;
  logo: string | null;
};

const ACTIVE_GROCERY_QUERY = {
  store: { $exists: true },
  $or: [{ isActive: true }, { isActive: { $exists: false } }],
};

const PRODUCT_SELECT =
  "name category price unit image store seller stock discountPercent rating reviewCount createdAt updatedAt";

const parsePrice = (value: string) => {
  const numeric = Number(value.replace(/[^\d.-]/g, "").trim());
  return Number.isFinite(numeric) ? numeric : 0;
};

const formatPrice = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 0,
  }).format(value);

const etaMinutesForIndex = (index: number) => 12 + (index % 4) * 4;

const toProduct = (doc: GroceryLean, stores: Map<string, StoreSummary>): FreshibyProduct => {
  const storeId = doc.store ? String(doc.store) : null;
  const price = parsePrice(doc.price);
  const discountPercent =
    typeof doc.discountPercent === "number" && Number.isFinite(doc.discountPercent) ? doc.discountPercent : 0;
  const discountedPrice =
    discountPercent > 0 ? Math.max(0, Math.round(price * (1 - discountPercent / 100))) : price;
  const storeInfo = storeId ? stores.get(storeId) : undefined;

  return {
    _id: String(doc._id),
    name: doc.name,
    category: doc.category,
    categorySlug: toCategorySlug(doc.category),
    price: discountedPrice,
    priceLabel: formatPrice(discountedPrice),
    originalPrice: price,
    originalPriceLabel: formatPrice(price),
    unit: doc.unit,
    image: doc.image,
    storeId,
    storeName: storeInfo?.name ?? null,
    storeLogo: storeInfo?.logo ?? null,
    stock: typeof doc.stock === "number" && Number.isFinite(doc.stock) ? doc.stock : 0,
    discountPercent,
    rating: typeof doc.rating === "number" && Number.isFinite(doc.rating) ? doc.rating : 0,
    reviewCount: typeof doc.reviewCount === "number" && Number.isFinite(doc.reviewCount) ? doc.reviewCount : 0,
    isIndependentSeller: Boolean(doc.seller),
    createdAt: doc.createdAt ? doc.createdAt.toISOString() : null,
    updatedAt: doc.updatedAt ? doc.updatedAt.toISOString() : null,
  };
};

const loadStores = async (storeIds: string[]) => {
  if (!storeIds.length) {
    return new Map<string, StoreSummary>();
  }

  const storeDocs = (await User.find({ _id: { $in: storeIds } })
    .select("name image storeProfile")
    .lean()) as unknown as Array<Record<string, unknown>>;

  const storeMap = new Map<string, StoreSummary>();
  for (const store of storeDocs) {
    const id = store._id ? String(store._id) : "";
    if (!id) continue;

    const profile = (store.storeProfile ?? {}) as Record<string, unknown>;
    const fallbackName = typeof store.name === "string" && store.name.trim() ? store.name : "Store";
    const fallbackLogo = typeof store.image === "string" && store.image.trim() ? store.image : null;

    storeMap.set(id, {
      name: typeof profile.name === "string" && profile.name.trim() ? profile.name : fallbackName,
      logo: typeof profile.logo === "string" && profile.logo.trim() ? profile.logo : fallbackLogo,
    });
  }

  return storeMap;
};

const dedupeStoreIds = (docs: GroceryLean[]) =>
  Array.from(new Set(docs.map((doc) => (doc.store ? String(doc.store) : "")).filter(Boolean)));

const getRecentPool = async () => {
  await connectDB();

  const docs = (await Grocery.find(ACTIVE_GROCERY_QUERY)
    .sort({ _id: -1 })
    .limit(FRESHIBY_HOME_RECENT_POOL_SIZE)
    .select(PRODUCT_SELECT)
    .lean()) as GroceryLean[];

  const stores = await loadStores(dedupeStoreIds(docs));
  return docs.map((doc) => toProduct(doc, stores));
};

const getBestSellerProducts = async (fallbackProducts: FreshibyProduct[]) => {
  await connectDB();

  const rankedRows = (await Order.aggregate([
    { $unwind: "$items" },
    {
      $group: {
        _id: "$items.grocery",
        orderedQuantity: { $sum: { $ifNull: ["$items.quantity", 1] } },
      },
    },
    { $sort: { orderedQuantity: -1, _id: -1 } },
    { $limit: FRESHIBY_HOME_SHELF_SIZE },
  ])) as Array<{ _id: mongoose.Types.ObjectId }>;

  if (!rankedRows.length) {
    return fallbackProducts.slice(0, FRESHIBY_HOME_SHELF_SIZE);
  }

  const ids = rankedRows.map((row) => row._id);
  const docs = (await Grocery.find({ _id: { $in: ids } })
    .select(PRODUCT_SELECT)
    .lean()) as GroceryLean[];
  const stores = await loadStores(dedupeStoreIds(docs));
  const mapped = docs.map((doc) => toProduct(doc, stores));
  const byId = new Map(mapped.map((product) => [product._id, product]));

  return rankedRows
    .map((row) => byId.get(String(row._id)))
    .filter(Boolean) as FreshibyProduct[];
};

export const getFreshibyCategorySummaries = async () => {
  const cacheKey = "freshiby:categories:v3";
  const cached = await cacheGet<FreshibyCategorySummary[]>(cacheKey);
  if (cached) {
    return cached;
  }

  await connectDB();

  const categoryRows = (await Grocery.aggregate([
    { $match: ACTIVE_GROCERY_QUERY },
    { $sort: { _id: -1 } },
    {
      $group: {
        _id: "$category",
        itemCount: { $sum: 1 },
        previewImage: { $first: "$image" },
        maxDiscount: { $max: "$discountPercent" },
      },
    },
  ])) as Array<{
    _id: string;
    itemCount: number;
    previewImage?: string;
    maxDiscount?: number;
  }>;

  const categoryByName = new Map(categoryRows.map((row) => [row._id, row]));
  const categories = CATEGORY_META.map((meta, index) => {
    const row = categoryByName.get(meta.name);
    if (!row?.itemCount) {
      return null;
    }

    return {
      slug: meta.slug,
      name: meta.name,
      railLabel: meta.railLabel,
      title: meta.title,
      subtitle: meta.subtitle,
      accent: meta.accent,
      accentBg: meta.accentBg,
      itemCount: row.itemCount,
      previewImage: row.previewImage ?? null,
      etaMinutes: etaMinutesForIndex(index),
      hasOffers: Number(row.maxDiscount ?? 0) > 0,
    } satisfies FreshibyCategorySummary;
  }).filter(Boolean) as FreshibyCategorySummary[];

  await cacheSet(cacheKey, categories, FRESHIBY_CATEGORY_SUMMARY_TTL_MS);
  return categories;
};

export const getFreshibyHomepageData = async () => {
  const cacheKey = "freshiby:homepage:v3";
  const cached = await cacheGet<FreshibyHomepageData>(cacheKey);
  if (cached) {
    return cached;
  }

  const recentProductsPromise = getRecentPool();

  const [categories, recentProducts, bestSellers, storeIds] = await Promise.all([
    getFreshibyCategorySummaries(),
    recentProductsPromise,
    recentProductsPromise.then((products) => getBestSellerProducts(products)),
    (async () => {
      await connectDB();
      return Grocery.distinct("store", ACTIVE_GROCERY_QUERY);
    })(),
  ]);

  const offers = [...recentProducts]
    .filter((product) => product.discountPercent > 0)
    .sort((left, right) => {
      const discountDelta = right.discountPercent - left.discountPercent;
      if (discountDelta !== 0) return discountDelta;
      return right.price - left.price;
    })
    .slice(0, FRESHIBY_HOME_SHELF_SIZE);

  const newArrivals = recentProducts.slice(0, FRESHIBY_HOME_SHELF_SIZE);
  const valuePicks = [...recentProducts]
    .sort((left, right) => left.price - right.price || right.discountPercent - left.discountPercent)
    .slice(0, FRESHIBY_HOME_SHELF_SIZE);

  const featuredProducts = bestSellers.length ? bestSellers : recentProducts.slice(0, FRESHIBY_HOME_SHELF_SIZE);

  const liveOfferCount = offers.length;
  const averageDiscountPercent = liveOfferCount
    ? Math.round(offers.reduce((sum, product) => sum + product.discountPercent, 0) / liveOfferCount)
    : 0;

  const payload: FreshibyHomepageData = {
    generatedAt: new Date().toISOString(),
    categories,
    featuredProducts,
    offers,
    shelves: {
      bestSellers: featuredProducts,
      newArrivals,
      valuePicks,
    },
    spotlight: {
      totalProducts: categories.reduce((sum, category) => sum + category.itemCount, 0),
      categoryCount: categories.length,
      activeStoreCount: storeIds.length,
      liveOfferCount,
      etaMinutes: 18,
      averageDiscountPercent,
    },
  };

  await cacheSet(cacheKey, payload, FRESHIBY_HOMEPAGE_TTL_MS);
  return payload;
};

export const getFreshibyCategoryPage = async ({
  slug,
  limit = FRESHIBY_DEFAULT_CATEGORY_PAGE_SIZE,
  cursor = null,
}: {
  slug: string;
  limit?: number;
  cursor?: string | null;
}) => {
  const categoryMeta = getCategoryMetaBySlug(slug);
  if (!categoryMeta) {
    throw new Error(`Unknown category "${slug}"`);
  }

  const safeLimit = Math.min(FRESHIBY_MAX_CATEGORY_PAGE_SIZE, Math.max(1, Math.floor(limit)));
  const cacheKey = `freshiby:category:v3:${slug}:${cursor ?? "first"}:${safeLimit}`;
  const cached = await cacheGet<FreshibyCategoryPage>(cacheKey);
  if (cached) {
    return cached;
  }

  await connectDB();

  const categorySummaries = await getFreshibyCategorySummaries();
  const categorySummary = categorySummaries.find((category) => category.slug === slug);
  if (!categorySummary) {
    throw new Error(`No products available for category "${slug}"`);
  }

  const cursorFilter =
    cursor && mongoose.Types.ObjectId.isValid(cursor)
      ? { _id: { $lt: new mongoose.Types.ObjectId(cursor) } }
      : {};

  const docs = (await Grocery.find({
    ...ACTIVE_GROCERY_QUERY,
    category: categoryMeta.name,
    ...cursorFilter,
  })
    .sort({ _id: -1 })
    .limit(safeLimit + 1)
    .select(PRODUCT_SELECT)
    .lean()) as GroceryLean[];

  const featuredDocs = (await Grocery.find({
    ...ACTIVE_GROCERY_QUERY,
    category: categoryMeta.name,
  })
    .sort({ discountPercent: -1, reviewCount: -1, _id: -1 })
    .limit(8)
    .select(PRODUCT_SELECT)
    .lean()) as GroceryLean[];

  const docsForMapping = [...docs, ...featuredDocs];
  const stores = await loadStores(dedupeStoreIds(docsForMapping));

  const hasMore = docs.length > safeLimit;
  const pageDocs = hasMore ? docs.slice(0, safeLimit) : docs;
  const items = pageDocs.map((doc) => toProduct(doc, stores));
  const featuredProducts = featuredDocs.map((doc) => toProduct(doc, stores));
  const nextCursor = hasMore ? String(pageDocs[pageDocs.length - 1]?._id ?? "") || null : null;

  const payload: FreshibyCategoryPage = {
    generatedAt: new Date().toISOString(),
    category: categorySummary,
    items,
    featuredProducts: featuredProducts.length ? featuredProducts : items.slice(0, 8),
    pageInfo: {
      nextCursor,
      hasMore,
      limit: safeLimit,
      total: categorySummary.itemCount,
    },
  };

  await cacheSet(cacheKey, payload, FRESHIBY_CATEGORY_TTL_MS);
  return payload;
};
