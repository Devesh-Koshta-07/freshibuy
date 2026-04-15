export type FreshibyProduct = {
  _id: string;
  name: string;
  category: string;
  categorySlug: string;
  price: number;
  priceLabel: string;
  originalPrice: number;
  originalPriceLabel: string;
  unit: string;
  image: string;
  storeId: string | null;
  storeName: string | null;
  storeLogo: string | null;
  stock: number;
  discountPercent: number;
  rating: number;
  reviewCount: number;
  isIndependentSeller: boolean;
  createdAt: string | null;
  updatedAt: string | null;
};

export type FreshibyCategorySummary = {
  slug: string;
  name: string;
  railLabel: string;
  title: string;
  subtitle: string;
  accent: string;
  accentBg: string;
  itemCount: number;
  previewImage: string | null;
  etaMinutes: number;
  hasOffers: boolean;
};

export type FreshibyHomepageData = {
  generatedAt: string;
  categories: FreshibyCategorySummary[];
  featuredProducts: FreshibyProduct[];
  offers: FreshibyProduct[];
  shelves: {
    bestSellers: FreshibyProduct[];
    newArrivals: FreshibyProduct[];
    valuePicks: FreshibyProduct[];
  };
  spotlight: {
    totalProducts: number;
    categoryCount: number;
    activeStoreCount: number;
    liveOfferCount: number;
    etaMinutes: number;
    averageDiscountPercent: number;
  };
};

export type FreshibyCategoryPage = {
  generatedAt: string;
  category: FreshibyCategorySummary;
  items: FreshibyProduct[];
  featuredProducts: FreshibyProduct[];
  pageInfo: {
    nextCursor: string | null;
    hasMore: boolean;
    limit: number;
    total: number;
  };
};

export type FreshibyCartMutationItem = {
  productId: string;
  quantity: number;
};

export type FreshibyCartIssue = {
  productId: string;
  name: string;
  code: "adjusted" | "removed" | "out_of_stock";
  message: string;
};

export type FreshibyCartLine = {
  productId: string;
  name: string;
  category: string;
  quantity: number;
  unit: string;
  image: string;
  storeId: string | null;
  storeName: string | null;
  stock: number;
  price: number;
  priceLabel: string;
  originalPrice: number;
  originalPriceLabel: string;
  discountPercent: number;
};

export type FreshibyCartSummary = {
  uniqueItems: number;
  totalQuantity: number;
  subtotal: number;
  originalSubtotal: number;
  discount: number;
  deliveryFee: number;
  total: number;
  storeCount: number;
  remainingForFreeDelivery: number;
};

export type FreshibyCartSyncResponse = {
  items: FreshibyCartLine[];
  summary: FreshibyCartSummary;
  issues: FreshibyCartIssue[];
  syncedAt: string;
};
