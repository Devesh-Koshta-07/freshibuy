import mongoose from "mongoose";

import { cacheGet, cacheSet } from "@/lib/cache";
import { buildSearchDocumentPayload, syncSearchDocumentsBatch, type SearchableGrocerySource } from "@/lib/search/searchIndex";
import { searchElasticsearch } from "@/lib/search/elasticsearch";
import {
  buildSearchVocabulary,
  createCharacterNgrams,
  createEdgeNgrams,
  damerauLevenshtein,
  normalizeSearchText,
  overlapRatio,
  similarityFromDistance,
  tokenizeSearchText,
  uniqueStrings,
} from "@/lib/search/text";
import Grocery from "@/models/grocery.model";
import SearchDocument from "@/models/searchDocument.model";

export type SearchProduct = {
  _id: string;
  name: string;
  slug?: string;
  category: string;
  price: string;
  originalPrice?: number;
  unit: string;
  image: string;
  brand?: string;
  rating?: number;
  reviewCount?: number;
  discountPercent?: number;
  stock?: number;
};

export type SearchResponsePayload = {
  products: SearchProduct[];
  aiRecommendations: SearchProduct[];
  totalCount: number;
  page: number;
  totalPages: number;
  filters: {
    categories: string[];
    brands: string[];
  };
  didYouMean?: string | null;
  searchMeta: {
    engine: "local-index" | "elasticsearch";
    personalized: boolean;
    typoToleranceApplied: boolean;
  };
};

type SearchOptions = {
  q?: string | null;
  category?: string | null;
  brand?: string | null;
  minPrice?: number | null;
  maxPrice?: number | null;
  sort?: string | null;
  page?: number;
  limit?: number;
  userId?: string | null;
};

type SearchCandidate = ReturnType<typeof buildSearchDocumentPayload> & {
  baseSearchScore?: number;
};

type RecommendationPrior = {
  scoreById: Map<string, number>;
  orderedIds: string[];
};

const ML_SERVICE_URL = process.env.ML_SERVICE_URL || "http://localhost:8000";
const RESULT_FETCH_MULTIPLIER = 5;
const SEARCH_CACHE_TTL_MS = 90_000;
const SEARCH_SOURCE_FIELDS =
  "name slug category price unit image brand rating reviewCount discountPercent stock isActive tags createdAt updatedAt";

const globalSearchIndexState = globalThis as typeof globalThis & {
  __freshibySearchIndexPromise?: Promise<void>;
  __freshibySearchIndexCheckedAt?: number;
};

const normalizeOptional = (value?: string | null) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : "";
};

const recommendationCacheKey = (userId: string) => `search:recommendation-prior:${userId}`;

const fetchRecommendationPrior = async (userId?: string | null): Promise<RecommendationPrior> => {
  if (!userId) {
    return { scoreById: new Map(), orderedIds: [] };
  }

  const cacheKey = recommendationCacheKey(userId);
  const cached = await cacheGet<{ orderedIds: string[]; scored: Array<[string, number]> }>(cacheKey);
  if (cached) {
    return {
      scoreById: new Map(cached.scored),
      orderedIds: cached.orderedIds,
    };
  }

  try {
    const response = await fetch(`${ML_SERVICE_URL}/recommend`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        user_id: userId,
        context: "homepage",
        limit: 40,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      throw new Error(`Recommendation service returned ${response.status}`);
    }

    const payload = (await response.json()) as {
      recommendations?: Array<{ product_id?: string; score?: number; final_score?: number }>;
    };

    const recommendations = Array.isArray(payload.recommendations) ? payload.recommendations : [];
    const maxScore = recommendations.reduce((highest, item) => {
      const value = item.final_score ?? item.score ?? 0;
      return value > highest ? value : highest;
    }, 0);

    const scoreById = new Map<string, number>();
    const orderedIds: string[] = [];

    for (const recommendation of recommendations) {
      const id = recommendation.product_id;
      if (!id || !mongoose.Types.ObjectId.isValid(id)) continue;

      const rawScore = recommendation.final_score ?? recommendation.score ?? 0;
      const normalizedScore = maxScore > 0 ? rawScore / maxScore : 0;
      scoreById.set(id, normalizedScore);
      orderedIds.push(id);
    }

    await cacheSet(
      cacheKey,
      { orderedIds, scored: Array.from(scoreById.entries()) },
      5 * 60_000,
    );

    return { scoreById, orderedIds };
  } catch (error) {
    console.warn("[search] recommendation prior unavailable", error);
    return { scoreById: new Map(), orderedIds: [] };
  }
};

const ensureSearchIndexFresh = async () => {
  const now = Date.now();
  const lastCheckedAt = globalSearchIndexState.__freshibySearchIndexCheckedAt || 0;
  if (now - lastCheckedAt < 120_000) return;

  if (!globalSearchIndexState.__freshibySearchIndexPromise) {
    globalSearchIndexState.__freshibySearchIndexPromise = (async () => {
      const [groceryCount, indexedCount, latestGrocery, latestIndexed] = await Promise.all([
        Grocery.countDocuments({}),
        SearchDocument.countDocuments({}),
        Grocery.findOne({}).sort({ updatedAt: -1 }).select("updatedAt").lean<{ updatedAt?: Date } | null>(),
        SearchDocument.findOne({}).sort({ sourceUpdatedAt: -1 }).select("sourceUpdatedAt").lean<{ sourceUpdatedAt?: Date } | null>(),
      ]);

      const groceryUpdatedAt = latestGrocery?.updatedAt?.getTime() || 0;
      const indexedUpdatedAt = latestIndexed?.sourceUpdatedAt?.getTime() || 0;
      const needsRefresh = groceryCount !== indexedCount || groceryUpdatedAt > indexedUpdatedAt;

      if (!needsRefresh) return;

      const groceries = (await Grocery.find({})
        .select(SEARCH_SOURCE_FIELDS)
        .lean()) as SearchableGrocerySource[];

      await syncSearchDocumentsBatch(groceries);

      const liveIds = groceries.map((grocery) => new mongoose.Types.ObjectId(String(grocery._id)));
      await SearchDocument.deleteMany({ groceryId: { $nin: liveIds } });
    })()
      .catch((error) => {
        console.warn("[search] failed to refresh search index", error);
      })
      .finally(() => {
        globalSearchIndexState.__freshibySearchIndexCheckedAt = Date.now();
        globalSearchIndexState.__freshibySearchIndexPromise = undefined;
      });
  }

  await globalSearchIndexState.__freshibySearchIndexPromise;
};

const buildCandidateFilter = ({
  query,
  correctedQuery,
  category,
  brand,
  minPrice,
  maxPrice,
}: {
  query: string;
  correctedQuery?: string | null;
  category?: string;
  brand?: string;
  minPrice?: number | null;
  maxPrice?: number | null;
}) => {
  const searchPhrases = uniqueStrings([query, correctedQuery || ""]);
  const tokens = uniqueStrings(searchPhrases.flatMap((value) => tokenizeSearchText(value)));
  const prefixes = uniqueStrings(tokens.flatMap((token) => createEdgeNgrams(token)));
  const trigrams = uniqueStrings(searchPhrases.flatMap((value) => createCharacterNgrams(value)));

  const filter: Record<string, unknown> = {
    isActive: true,
  };

  if (category) filter.category = category;
  if (brand) filter.brand = brand;

  if (typeof minPrice === "number" || typeof maxPrice === "number") {
    filter.priceNumber = {
      ...(typeof minPrice === "number" ? { $gte: minPrice } : {}),
      ...(typeof maxPrice === "number" ? { $lte: maxPrice } : {}),
    };
  }

  if (!searchPhrases.length) return filter;

  const should: Record<string, unknown>[] = [];
  if (tokens.length) should.push({ tokens: { $in: tokens } });
  if (prefixes.length) should.push({ prefixes: { $in: prefixes } });
  if (trigrams.length) should.push({ trigrams: { $in: trigrams } });

  for (const phrase of searchPhrases) {
    const firstToken = tokenizeSearchText(phrase)[0];
    if (firstToken) {
      should.push({ normalizedName: { $regex: `^${firstToken}` } });
    }
  }

  if (should.length) {
    filter.$or = should;
  }

  return filter;
};

const chooseCorrection = (queryTokens: string[], candidates: SearchCandidate[]) => {
  if (!queryTokens.length || !candidates.length) return null;

  const vocabulary = buildSearchVocabulary(
    candidates.flatMap((candidate) => [
      candidate.name,
      candidate.brand || "",
      candidate.category,
      ...(candidate.tags || []),
    ]),
  );

  const correctedTokens = queryTokens.map((queryToken) => {
    if (queryToken.length < 3 || vocabulary.has(queryToken)) return queryToken;

    let bestToken = queryToken;
    let bestScore = 0;

    for (const vocabularyToken of vocabulary) {
      if (Math.abs(vocabularyToken.length - queryToken.length) > 2) continue;
      if (vocabularyToken[0] !== queryToken[0]) continue;

      const distance = damerauLevenshtein(queryToken, vocabularyToken);
      const maxDistance = queryToken.length >= 6 ? 3 : 2;
      if (distance > maxDistance) continue;

      const score =
        similarityFromDistance(queryToken, vocabularyToken) * 0.7 +
        overlapRatio(createCharacterNgrams(queryToken), createCharacterNgrams(vocabularyToken)) * 0.3;

      if (score > bestScore) {
        bestScore = score;
        bestToken = vocabularyToken;
      }
    }

    return bestScore >= 0.48 ? bestToken : queryToken;
  });

  const correctedQuery = correctedTokens.join(" ").trim();
  if (!correctedQuery || correctedQuery === queryTokens.join(" ")) return null;
  return correctedQuery;
};

const scoreCandidate = ({
  candidate,
  query,
  correctedQuery,
  recommendationPrior,
}: {
  candidate: SearchCandidate;
  query: string;
  correctedQuery?: string | null;
  recommendationPrior: Map<string, number>;
}) => {
  const queryTokens = tokenizeSearchText(query);
  const correctedTokens = correctedQuery ? tokenizeSearchText(correctedQuery) : [];
  const candidateTokens = candidate.tokens || [];
  const queryPrefixes = uniqueStrings(queryTokens.flatMap((token) => createEdgeNgrams(token)));
  const queryTrigrams = uniqueStrings(createCharacterNgrams(query));
  const correctedTrigrams = correctedQuery ? uniqueStrings(createCharacterNgrams(correctedQuery)) : [];
  const normalizedQuery = normalizeSearchText(query);
  const normalizedCorrectedQuery = correctedQuery ? normalizeSearchText(correctedQuery) : "";
  const candidateId = String(candidate.groceryId);
  const aiPrior = recommendationPrior.get(candidateId) || 0;

  let score = candidate.baseSearchScore || 0;

  if (normalizedQuery) {
    if (candidate.normalizedName === normalizedQuery) score += 240;
    else if (candidate.normalizedName.startsWith(normalizedQuery)) score += 125;
    else if (candidate.normalizedName.includes(normalizedQuery)) score += 85;

    if (candidate.normalizedBrand === normalizedQuery) score += 55;
    if (candidate.normalizedCategory === normalizedQuery) score += 45;

    score += overlapRatio(queryTokens, candidateTokens) * 120;
    score += overlapRatio(queryPrefixes, candidate.prefixes || []) * 75;
    score += overlapRatio(queryTrigrams, candidate.trigrams || []) * 95;
  }

  if (normalizedCorrectedQuery) {
    if (candidate.normalizedName === normalizedCorrectedQuery) score += 150;
    else if (candidate.normalizedName.startsWith(normalizedCorrectedQuery)) score += 70;

    score += overlapRatio(correctedTokens, candidateTokens) * 70;
    score += overlapRatio(correctedTrigrams, candidate.trigrams || []) * 45;
  }

  for (const queryToken of queryTokens) {
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const candidateToken of candidateTokens) {
      const distance = damerauLevenshtein(queryToken, candidateToken);
      if (distance < bestDistance) bestDistance = distance;
      if (bestDistance === 0) break;
    }

    if (!Number.isFinite(bestDistance)) continue;
    if (bestDistance === 0) score += 24;
    else if (bestDistance === 1) score += 18;
    else if (bestDistance === 2) score += 10;
    else if (bestDistance === 3) score += 4;
  }

  score += Math.min(candidate.popularityScore, 180) * 0.42;
  score += aiPrior * 48;
  score += Math.min(candidate.discountPercent, 80) * 0.6;
  score += Math.min(candidate.rating, 5) * 10;
  score += Math.log10((candidate.reviewCount || 0) + 1) * 10;

  if ((candidate.stock || 0) > 0) score += 18;
  else score -= 90;

  return {
    ...candidate,
    aiPrior,
    searchScore: score,
  };
};

const sortRankedCandidates = (
  candidates: Array<SearchCandidate & { aiPrior: number; searchScore: number }>,
  sortMode: string,
) => {
  const ranked = [...candidates];

  const createdAtValue = (candidate: SearchCandidate) =>
    candidate.sourceCreatedAt instanceof Date ? candidate.sourceCreatedAt.getTime() : 0;

  ranked.sort((left, right) => {
    if (sortMode === "price_asc") {
      return left.priceNumber - right.priceNumber || right.searchScore - left.searchScore;
    }

    if (sortMode === "price_desc") {
      return right.priceNumber - left.priceNumber || right.searchScore - left.searchScore;
    }

    if (sortMode === "rating") {
      return right.rating - left.rating || right.searchScore - left.searchScore;
    }

    if (sortMode === "newest") {
      return createdAtValue(right) - createdAtValue(left) || right.searchScore - left.searchScore;
    }

    return right.searchScore - left.searchScore;
  });

  return ranked;
};

const toSearchProduct = (product: Record<string, unknown>): SearchProduct => ({
  _id: String(product._id),
  name: String(product.name || ""),
  slug: typeof product.slug === "string" ? product.slug : undefined,
  category: String(product.category || ""),
  price: String(product.price || "0"),
  originalPrice: typeof product.originalPrice === "number" ? product.originalPrice : undefined,
  unit: String(product.unit || ""),
  image: String(product.image || ""),
  brand: typeof product.brand === "string" ? product.brand : undefined,
  rating: typeof product.rating === "number" ? product.rating : undefined,
  reviewCount: typeof product.reviewCount === "number" ? product.reviewCount : undefined,
  discountPercent: typeof product.discountPercent === "number" ? product.discountPercent : undefined,
  stock: typeof product.stock === "number" ? product.stock : undefined,
});

const fetchFilters = async () => {
  const [categories, brands] = await Promise.all([
    Grocery.distinct("category", { isActive: { $ne: false } }),
    Grocery.distinct("brand", { isActive: { $ne: false }, brand: { $nin: [null, ""] } }),
  ]);

  return {
    categories: categories.filter(Boolean).sort(),
    brands: brands.filter(Boolean).sort(),
  };
};

const fetchProductsByIds = async (ids: string[]) => {
  if (!ids.length) return [] as SearchProduct[];

  const products = (await Grocery.find({
    _id: { $in: ids },
    isActive: { $ne: false },
  })
    .select("name slug category price originalPrice unit image brand rating reviewCount discountPercent stock")
    .lean()) as Array<Record<string, unknown>>;

  const productMap = new Map(products.map((product) => [String(product._id), toSearchProduct(product)]));
  return ids.map((id) => productMap.get(id)).filter((value): value is SearchProduct => Boolean(value));
};

export const runSearch = async ({
  q,
  category,
  brand,
  minPrice,
  maxPrice,
  sort,
  page = 1,
  limit = 24,
  userId,
}: SearchOptions): Promise<SearchResponsePayload> => {
  await ensureSearchIndexFresh();

  const searchQuery = normalizeOptional(q);
  const normalizedCategory = normalizeOptional(category);
  const normalizedBrand = normalizeOptional(brand);
  const sortMode = normalizeOptional(sort) || "relevance";
  const safePage = Math.max(1, page);
  const safeLimit = Math.max(1, Math.min(48, limit));
  const safeMinPrice = typeof minPrice === "number" && Number.isFinite(minPrice) ? minPrice : null;
  const safeMaxPrice = typeof maxPrice === "number" && Number.isFinite(maxPrice) ? maxPrice : null;

  const [filters, recommendationPrior] = await Promise.all([
    fetchFilters(),
    fetchRecommendationPrior(userId),
  ]);

  if (!searchQuery) {
    const baseFilter: Record<string, unknown> = { isActive: { $ne: false } };
    if (normalizedCategory) baseFilter.category = normalizedCategory;
    if (normalizedBrand) baseFilter.brand = normalizedBrand;

    if (safeMinPrice !== null || safeMaxPrice !== null) {
      baseFilter.$expr = {
        $and: [
          ...(safeMinPrice !== null ? [{ $gte: [{ $toDouble: "$price" }, safeMinPrice] }] : []),
          ...(safeMaxPrice !== null ? [{ $lte: [{ $toDouble: "$price" }, safeMaxPrice] }] : []),
        ],
      };
    }

    const sortOption: Record<string, 1 | -1> =
      sortMode === "price_asc"
        ? { price: 1 }
        : sortMode === "price_desc"
          ? { price: -1 }
          : sortMode === "rating"
            ? { rating: -1, reviewCount: -1 }
            : { createdAt: -1 };

    const [products, totalCount] = await Promise.all([
      Grocery.find(baseFilter)
        .sort(sortOption)
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit)
        .select("name slug category price originalPrice unit image brand rating reviewCount discountPercent stock")
        .lean(),
      Grocery.countDocuments(baseFilter),
    ]);

    const aiRecommendations = await fetchProductsByIds(recommendationPrior.orderedIds.slice(0, 8));

    return {
      products: (products as Array<Record<string, unknown>>).map(toSearchProduct),
      aiRecommendations,
      totalCount,
      page: safePage,
      totalPages: Math.max(1, Math.ceil(totalCount / safeLimit)),
      filters,
      didYouMean: null,
      searchMeta: {
        engine: "local-index",
        personalized: aiRecommendations.length > 0,
        typoToleranceApplied: false,
      },
    };
  }

  const elasticResult = await searchElasticsearch({
    query: searchQuery,
    category: normalizedCategory || undefined,
    brand: normalizedBrand || undefined,
    minPrice: safeMinPrice,
    maxPrice: safeMaxPrice,
    limit: safeLimit,
  });

  const localCandidates = elasticResult
    ? elasticResult.hits.map((hit) => ({
        ...buildSearchDocumentPayload({
          _id: hit.groceryId,
          slug: hit.slug,
          name: hit.name,
          category: hit.category,
          brand: hit.brand,
          price: hit.price,
          unit: hit.unit,
          image: hit.image,
          stock: hit.stock,
          rating: hit.rating,
          reviewCount: hit.reviewCount,
          discountPercent: hit.discountPercent,
          tags: hit.tags,
          isActive: hit.isActive,
          createdAt: hit.sourceCreatedAt || undefined,
          updatedAt: hit.sourceUpdatedAt || undefined,
        }),
        baseSearchScore: hit.searchScore,
      }))
    : ((await SearchDocument.find(
        buildCandidateFilter({
          query: searchQuery,
          category: normalizedCategory || undefined,
          brand: normalizedBrand || undefined,
          minPrice: safeMinPrice,
          maxPrice: safeMaxPrice,
        }),
      )
        .sort({ popularityScore: -1 })
        .limit(Math.max(safeLimit * RESULT_FETCH_MULTIPLIER, 140))
        .lean()) as SearchCandidate[]);

  const correctedQuery = chooseCorrection(tokenizeSearchText(searchQuery), localCandidates);

  let candidates = localCandidates;
  if (!elasticResult && correctedQuery) {
    const correctedCandidates = (await SearchDocument.find(
      buildCandidateFilter({
        query: searchQuery,
        correctedQuery,
        category: normalizedCategory || undefined,
        brand: normalizedBrand || undefined,
        minPrice: safeMinPrice,
        maxPrice: safeMaxPrice,
      }),
    )
      .sort({ popularityScore: -1 })
      .limit(Math.max(safeLimit * RESULT_FETCH_MULTIPLIER, 180))
      .lean()) as SearchCandidate[];

    const candidateMap = new Map<string, SearchCandidate>();
    for (const candidate of [...localCandidates, ...correctedCandidates]) {
      candidateMap.set(String(candidate.groceryId), candidate);
    }
    candidates = Array.from(candidateMap.values());
  }

  const rankedCandidates = sortRankedCandidates(
    candidates.map((candidate) =>
      scoreCandidate({
        candidate,
        query: searchQuery,
        correctedQuery,
        recommendationPrior: recommendationPrior.scoreById,
      }),
    ),
    sortMode,
  );

  const totalCount = rankedCandidates.length;
  const pagedCandidates = rankedCandidates.slice((safePage - 1) * safeLimit, safePage * safeLimit);
  const products = await fetchProductsByIds(pagedCandidates.map((candidate) => String(candidate.groceryId)));

  const aiRecommendations = await fetchProductsByIds(
    uniqueStrings(
      rankedCandidates
        .filter((candidate) => candidate.aiPrior > 0)
        .sort((left, right) => right.aiPrior - left.aiPrior || right.searchScore - left.searchScore)
        .slice(0, 8)
        .map((candidate) => String(candidate.groceryId)),
    ),
  );

  return {
    products,
    aiRecommendations,
    totalCount,
    page: safePage,
    totalPages: Math.max(1, Math.ceil(totalCount / safeLimit)),
    filters,
    didYouMean:
      correctedQuery && correctedQuery !== normalizeSearchText(searchQuery) ? correctedQuery : null,
    searchMeta: {
      engine: elasticResult ? "elasticsearch" : "local-index",
      personalized: recommendationPrior.scoreById.size > 0,
      typoToleranceApplied: Boolean(correctedQuery),
    },
  };
};

export const getSearchResponse = async (options: SearchOptions) => {
  const safeOptions = {
    q: normalizeOptional(options.q),
    category: normalizeOptional(options.category),
    brand: normalizeOptional(options.brand),
    minPrice: typeof options.minPrice === "number" ? options.minPrice : null,
    maxPrice: typeof options.maxPrice === "number" ? options.maxPrice : null,
    sort: normalizeOptional(options.sort) || "relevance",
    page: Math.max(1, options.page || 1),
    limit: Math.max(1, Math.min(48, options.limit || 24)),
    userId: options.userId || null,
  };

  const cacheKey = [
    "search:results",
    safeOptions.userId || "anon",
    safeOptions.q || "all",
    safeOptions.category || "any-category",
    safeOptions.brand || "any-brand",
    safeOptions.minPrice ?? "no-min",
    safeOptions.maxPrice ?? "no-max",
    safeOptions.sort,
    safeOptions.page,
    safeOptions.limit,
  ].join(":");

  const cached = await cacheGet<SearchResponsePayload>(cacheKey);
  if (cached) return cached;

  const response = await runSearch(safeOptions);
  await cacheSet(cacheKey, response, SEARCH_CACHE_TTL_MS);
  return response;
};

export const getSearchSuggestions = async ({
  q,
  limit = 8,
}: {
  q: string;
  limit?: number;
}) => {
  await ensureSearchIndexFresh();

  const searchQuery = normalizeOptional(q);
  if (!searchQuery) {
    return {
      suggestions: [] as SearchProduct[],
      didYouMean: null as string | null,
    };
  }

  const safeLimit = Math.max(1, Math.min(12, limit));
  const elasticResult = await searchElasticsearch({
    query: searchQuery,
    limit: safeLimit,
  });

  let candidates = elasticResult
    ? elasticResult.hits.map((hit) => ({
        ...buildSearchDocumentPayload({
          _id: hit.groceryId,
          slug: hit.slug,
          name: hit.name,
          category: hit.category,
          brand: hit.brand,
          price: hit.price,
          unit: hit.unit,
          image: hit.image,
          stock: hit.stock,
          rating: hit.rating,
          reviewCount: hit.reviewCount,
          discountPercent: hit.discountPercent,
          tags: hit.tags,
          isActive: hit.isActive,
          createdAt: hit.sourceCreatedAt || undefined,
          updatedAt: hit.sourceUpdatedAt || undefined,
        }),
        baseSearchScore: hit.searchScore,
      }))
    : ((await SearchDocument.find(
        buildCandidateFilter({
          query: searchQuery,
        }),
      )
        .sort({ popularityScore: -1 })
        .limit(Math.max(safeLimit * RESULT_FETCH_MULTIPLIER, 40))
        .lean()) as SearchCandidate[]);

  const correctedQuery = chooseCorrection(tokenizeSearchText(searchQuery), candidates);

  if (!elasticResult && correctedQuery) {
    const correctedCandidates = (await SearchDocument.find(
      buildCandidateFilter({
        query: searchQuery,
        correctedQuery,
      }),
    )
      .sort({ popularityScore: -1 })
      .limit(Math.max(safeLimit * RESULT_FETCH_MULTIPLIER, 50))
      .lean()) as SearchCandidate[];

    const candidateMap = new Map<string, SearchCandidate>();
    for (const candidate of [...candidates, ...correctedCandidates]) {
      candidateMap.set(String(candidate.groceryId), candidate);
    }
    candidates = Array.from(candidateMap.values());
  }

  const ranked = sortRankedCandidates(
    candidates.map((candidate) =>
      scoreCandidate({
        candidate,
        query: searchQuery,
        correctedQuery,
        recommendationPrior: new Map(),
      }),
    ),
    "relevance",
  );

  const suggestions = await fetchProductsByIds(
    ranked.slice(0, safeLimit).map((candidate) => String(candidate.groceryId)),
  );

  return {
    suggestions,
    didYouMean:
      correctedQuery && correctedQuery !== normalizeSearchText(searchQuery) ? correctedQuery : null,
  };
};
