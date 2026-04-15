import { normalizeSearchText } from "@/lib/search/text";

type ElasticSearchDocument = {
  groceryId: string;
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
  popularityScore: number;
  sourceCreatedAt?: Date | null;
  sourceUpdatedAt?: Date | null;
};

type ElasticsearchHit = {
  _id: string;
  _score?: number;
  _source?: ElasticSearchDocument;
};

export type ElasticsearchSearchResult = {
  engine: "elasticsearch";
  hits: Array<ElasticSearchDocument & { groceryId: string; searchScore: number }>;
};

const ELASTICSEARCH_URL = process.env.ELASTICSEARCH_URL?.replace(/\/+$/, "") || "";
const ELASTICSEARCH_INDEX = process.env.ELASTICSEARCH_INDEX || "freshiby-products";
const ELASTICSEARCH_API_KEY = process.env.ELASTICSEARCH_API_KEY || "";
const ELASTICSEARCH_USERNAME = process.env.ELASTICSEARCH_USERNAME || "";
const ELASTICSEARCH_PASSWORD = process.env.ELASTICSEARCH_PASSWORD || "";

const isConfigured = () => Boolean(ELASTICSEARCH_URL && ELASTICSEARCH_INDEX);

const buildHeaders = () => {
  const headers: HeadersInit = {
    "Content-Type": "application/json",
  };

  if (ELASTICSEARCH_API_KEY) {
    headers.Authorization = `ApiKey ${ELASTICSEARCH_API_KEY}`;
  } else if (ELASTICSEARCH_USERNAME && ELASTICSEARCH_PASSWORD) {
    const basic = Buffer.from(`${ELASTICSEARCH_USERNAME}:${ELASTICSEARCH_PASSWORD}`).toString("base64");
    headers.Authorization = `Basic ${basic}`;
  }

  return headers;
};

const elasticRequest = async (path: string, init?: RequestInit) => {
  if (!isConfigured()) return null;

  const response = await fetch(`${ELASTICSEARCH_URL}/${path.replace(/^\/+/, "")}`, {
    ...init,
    headers: {
      ...buildHeaders(),
      ...(init?.headers || {}),
    },
    cache: "no-store",
  });

  return response;
};

export const upsertElasticsearchDocument = async (document: ElasticSearchDocument) => {
  if (!isConfigured()) return;

  try {
    const response = await elasticRequest(`${ELASTICSEARCH_INDEX}/_doc/${document.groceryId}`, {
      method: "PUT",
      body: JSON.stringify({
        ...document,
        nameNormalized: normalizeSearchText(document.name),
        brandNormalized: normalizeSearchText(document.brand || ""),
        categoryNormalized: normalizeSearchText(document.category),
      }),
    });

    if (!response?.ok) {
      throw new Error(`Elasticsearch upsert failed with ${response?.status}`);
    }
  } catch (error) {
    console.warn("[search][elasticsearch] upsert failed", error);
  }
};

export const deleteElasticsearchDocument = async (groceryId: string) => {
  if (!isConfigured()) return;

  try {
    const response = await elasticRequest(`${ELASTICSEARCH_INDEX}/_doc/${groceryId}`, {
      method: "DELETE",
    });

    if (response && !response.ok && response.status !== 404) {
      throw new Error(`Elasticsearch delete failed with ${response.status}`);
    }
  } catch (error) {
    console.warn("[search][elasticsearch] delete failed", error);
  }
};

export const searchElasticsearch = async ({
  query,
  category,
  brand,
  minPrice,
  maxPrice,
  limit,
}: {
  query: string;
  category?: string;
  brand?: string;
  minPrice?: number | null;
  maxPrice?: number | null;
  limit: number;
}): Promise<ElasticsearchSearchResult | null> => {
  if (!isConfigured() || !query.trim()) return null;

  try {
    const filters: Array<Record<string, unknown>> = [{ term: { isActive: true } }];
    if (category) filters.push({ term: { category } });
    if (brand) filters.push({ term: { brand } });
    if (typeof minPrice === "number") filters.push({ range: { priceNumber: { gte: minPrice } } });
    if (typeof maxPrice === "number") filters.push({ range: { priceNumber: { lte: maxPrice } } });

    const response = await elasticRequest(`${ELASTICSEARCH_INDEX}/_search`, {
      method: "POST",
      body: JSON.stringify({
        size: Math.min(150, Math.max(limit * 4, 40)),
        query: {
          bool: {
            filter: filters,
            should: [
              {
                match_phrase: {
                  name: {
                    query,
                    boost: 12,
                  },
                },
              },
              {
                multi_match: {
                  query,
                  fields: ["name^6", "brand^3", "category^2", "tags^2", "searchText"],
                  type: "best_fields",
                  fuzziness: "AUTO",
                  prefix_length: 1,
                  boost: 5,
                },
              },
              {
                match_phrase_prefix: {
                  name: {
                    query,
                    boost: 7,
                  },
                },
              },
              {
                match: {
                  searchText: {
                    query,
                    fuzziness: "AUTO",
                    operator: "or",
                    boost: 3,
                  },
                },
              },
            ],
            minimum_should_match: 1,
          },
        },
      }),
    });

    if (!response?.ok) {
      throw new Error(`Elasticsearch search failed with ${response?.status}`);
    }

    const payload = (await response.json()) as { hits?: { hits?: ElasticsearchHit[] } };
    const hits = (payload.hits?.hits || [])
      .filter((hit): hit is ElasticsearchHit & { _source: ElasticSearchDocument } => Boolean(hit._source))
      .map((hit) => ({
        ...hit._source,
        groceryId: hit._source?.groceryId || hit._id,
        searchScore: hit._score || 0,
      }));

    return {
      engine: "elasticsearch",
      hits,
    };
  } catch (error) {
    console.warn("[search][elasticsearch] query failed, falling back to local search", error);
    return null;
  }
};
