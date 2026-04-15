export const freshibyKeys = {
  all: ["freshiby"] as const,
  homepage: () => [...freshibyKeys.all, "homepage"] as const,
  category: (slug: string, limit: number, cursor: string | null = null) =>
    [...freshibyKeys.all, "category", slug, { limit, cursor: cursor ?? "first" }] as const,
  cartPreview: () => [...freshibyKeys.all, "cart", "preview"] as const,
  cartSync: () => [...freshibyKeys.all, "cart", "sync"] as const,
};
