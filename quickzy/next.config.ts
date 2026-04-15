import type { NextConfig } from "next";

const isProduction = process.env.NODE_ENV === "production";

const nextConfig: NextConfig = {
  compress: true,
  poweredByHeader: false,

  images: {
    minimumCacheTTL: 2_592_000,
    remotePatterns: [
      { hostname: "lh3.googleusercontent.com" },
      { hostname: "res.cloudinary.com" },
      { hostname: "images.unsplash.com" },
    ],
    formats: ["image/avif", "image/webp"],
  },

  async headers() {
    return [
      ...(isProduction
        ? [
            {
              source: "/_next/static/:path*",
              headers: [
                { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
              ],
            },
            {
              source: "/_next/image/:path*",
              headers: [
                { key: "Cache-Control", value: "public, max-age=2592000, stale-while-revalidate=86400" },
              ],
            },
            {
              source: "/:path*",
              headers: [
                { key: "X-Content-Type-Options", value: "nosniff" },
                { key: "X-Frame-Options", value: "DENY" },
                { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
              ],
            },
          ]
        : []),
      {
        source: "/api/user/groceries",
        headers: [
          { key: "Cache-Control", value: "private, max-age=60, stale-while-revalidate=300" },
        ],
      },
      {
        source: "/api/user/groceries/:path*",
        headers: [
          { key: "Cache-Control", value: "private, max-age=60, stale-while-revalidate=300" },
        ],
      },
      {
        source: "/api/recommendations",
        headers: [
          { key: "Cache-Control", value: "private, max-age=60, stale-while-revalidate=300" },
        ],
      },
      {
        source: "/api/homepage-data",
        headers: [
          { key: "Cache-Control", value: "public, s-maxage=60, stale-while-revalidate=300" },
        ],
      },
      {
        source: "/api/homepageData",
        headers: [
          { key: "Cache-Control", value: "public, s-maxage=600, stale-while-revalidate=1200" },
        ],
      },
      {
        source: "/api/category/:path*",
        headers: [
          { key: "Cache-Control", value: "public, s-maxage=300, stale-while-revalidate=600" },
        ],
      },
      {
        source: "/api/cart",
        headers: [
          { key: "Cache-Control", value: "private, no-store" },
        ],
      },
      {
        source: "/api/user/profile",
        headers: [
          { key: "Cache-Control", value: "private, no-store" },
        ],
      },
    ];
  },
};

export default nextConfig;
