import { createClient, SupabaseClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  throw new Error("Please define SUPABASE_URL and SUPABASE_ANON_KEY in .env.local");
}

// ── Public client (respects RLS) ──
type SupabaseCache = {
  public: SupabaseClient | null;
  admin: SupabaseClient | null;
};

const globalWithSupabase = globalThis as typeof globalThis & { _supabase?: SupabaseCache };
const cached: SupabaseCache =
  globalWithSupabase._supabase ?? (globalWithSupabase._supabase = { public: null, admin: null });

/**
 * Public Supabase client — respects Row-Level Security.
 * Use for user-facing reads/writes.
 */
export function getSupabase(): SupabaseClient {
  if (cached.public) return cached.public;

  cached.public = createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!, {
    auth: { persistSession: false },
  });

  return cached.public;
}

/**
 * Admin Supabase client — bypasses RLS.
 * Use for server-side admin operations only.
 */
export function getSupabaseAdmin(): SupabaseClient {
  if (!SUPABASE_SERVICE_KEY) {
    throw new Error("SUPABASE_SERVICE_KEY is required for admin operations");
  }

  if (cached.admin) return cached.admin;

  cached.admin = createClient(SUPABASE_URL!, SUPABASE_SERVICE_KEY, {
    auth: { persistSession: false },
  });

  return cached.admin;
}

// ── Database types (matches Supabase schema) ──

export interface DbUser {
  id: string;
  email: string;
  phone: string | null;
  name: string | null;
  created_at: string;
  updated_at: string | null;
}

export interface DbAddress {
  id: string;
  user_id: string;
  label: string;
  line1: string;
  line2: string | null;
  city: string;
  pincode: string;
  state: string;
  lat: number;
  lng: number;
  is_default: boolean;
  created_at: string;
}

export interface DbStore {
  id: string;
  name: string;
  address: string;
  city: string;
  pincode: string;
  lat: number;
  lng: number;
  base_eta_minutes: number;
  is_active: boolean;
  created_at: string;
}

export interface DbStoreInventory {
  store_id: string;
  product_id: string;
  stock_qty: number;
  max_order_qty: number;
  last_synced_at: string;
}
