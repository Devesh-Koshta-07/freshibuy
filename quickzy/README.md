This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

---

## FRESHIBY Local Seller Marketplace

Adds an “independent seller requests” flow without introducing new roles (existing roles only: `admin`, `deliveryboy`, `user`).

### User flow

- Users submit product listing requests from `GET /user/seller`.
- Requests are sent to a selected store owner (admin).
- Users can track status + counter-offers and view earnings once sales happen.

### Store owner (admin) flow

- Store owners review requests at `GET /admin/seller-requests`.
- Actions: approve, reject, counter-offer commission.
- Approving creates a store grocery item with `seller` linked and commission stored.

### Platform moderation (optional allowlist)

- Global moderation panel: `GET /admin/moderation/seller-requests`.
- Actions: flag / block requests, suspend / verify sellers, adjust platform commission.
- Access is gated via env allowlist (because there is no separate “platform admin” role).

### Revenue split & earnings

For each independent-seller order item, FRESHIBY records a `SellerEarning` entry (idempotent per order+grocery):

- `storeShare` = `itemTotal * storeCommissionPercent / 100`
- `platformFee` = `itemTotal * platformCommissionPercent / 100`
- `sellerShare` = `itemTotal - storeShare - platformFee`

Earnings are created when:

- Online orders are paid (Stripe webhook), or
- COD orders are marked delivered and paid by the store owner.

### Environment variables

Optional (recommended for multi-store deployments):

- `PLATFORM_ADMIN_EMAILS` = comma-separated emails allowed to access moderation
- `PLATFORM_ADMIN_IDS` = comma-separated user IDs allowed to access moderation

Optional (email alerts):

- `RESEND_API_KEY`
- `MARKETPLACE_EMAIL_FROM`

### Delivery routing

Freshiby now supports provider-based road routing for assignment ranking and rider ETAs.

If `DELIVERY_ROUTING_PROVIDER` is omitted, Freshiby will auto-pick Google Routes, then Mapbox, then OSRM, and finally fall back to the built-in heuristic.

- `DELIVERY_ROUTING_PROVIDER` = `heuristic`, `auto`, `osrm`, `mapbox`, or `google`
- `DELIVERY_ROUTING_TIMEOUT_MS` = request timeout in milliseconds for external routing calls

Provider-specific configuration:

- `OSRM_BASE_URL` = your OSRM server base URL
- `MAPBOX_ACCESS_TOKEN` = Mapbox token for Directions + Matrix APIs
- `MAPBOX_ROUTING_PROFILE` = defaults to `mapbox/driving-traffic`
- `GOOGLE_ROUTES_API_KEY` = API key for Google Routes
- `GOOGLE_ROUTES_ROUTING_PREFERENCE` = `TRAFFIC_AWARE_OPTIMAL`, `TRAFFIC_AWARE`, or `TRAFFIC_UNAWARE`

Recommended setup:

- Use `DELIVERY_ROUTING_PROVIDER=google` for Google Routes
- Use `DELIVERY_ROUTING_PROVIDER=mapbox` for Mapbox
- Use `DELIVERY_ROUTING_PROVIDER=osrm` for self-hosted OSRM
- Use `DELIVERY_ROUTING_PROVIDER=auto` if you want Freshiby to prefer Google, then Mapbox, then OSRM, and finally fall back to the built-in heuristic
