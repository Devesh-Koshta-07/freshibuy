-- ============================================
-- Freshiby v2.0 — Supabase Initial Schema
-- Run this in the Supabase SQL Editor
-- ============================================

-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ── 1. Users ──
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  phone TEXT,
  name TEXT,
  mongo_user_id TEXT, -- link to existing MongoDB user _id
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ
);

-- RLS: users can only read/write their own row
ALTER TABLE users ENABLE ROW LEVEL SECURITY;

CREATE POLICY users_select_own ON users
  FOR SELECT USING (id = auth.uid());

CREATE POLICY users_update_own ON users
  FOR UPDATE USING (id = auth.uid());

-- Service role can do everything (for server-side operations)
CREATE POLICY users_service_all ON users
  FOR ALL USING (auth.role() = 'service_role');

-- ── 2. Addresses ──
CREATE TABLE IF NOT EXISTS addresses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  label TEXT DEFAULT 'Home', -- "Home", "Work", "Other"
  line1 TEXT NOT NULL,
  line2 TEXT,
  city TEXT NOT NULL,
  pincode TEXT NOT NULL,
  state TEXT,
  lat DECIMAL(10, 8),
  lng DECIMAL(11, 8),
  is_default BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_addresses_user_id ON addresses(user_id);

ALTER TABLE addresses ENABLE ROW LEVEL SECURITY;

CREATE POLICY addresses_select_own ON addresses
  FOR SELECT USING (user_id = auth.uid());

CREATE POLICY addresses_insert_own ON addresses
  FOR INSERT WITH CHECK (user_id = auth.uid());

CREATE POLICY addresses_update_own ON addresses
  FOR UPDATE USING (user_id = auth.uid());

CREATE POLICY addresses_delete_own ON addresses
  FOR DELETE USING (user_id = auth.uid());

CREATE POLICY addresses_service_all ON addresses
  FOR ALL USING (auth.role() = 'service_role');

-- ── 3. Stores ──
CREATE TABLE IF NOT EXISTS stores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  address TEXT,
  city TEXT,
  pincode TEXT,
  lat DECIMAL(10, 8) NOT NULL,
  lng DECIMAL(11, 8) NOT NULL,
  base_eta_minutes INTEGER DEFAULT 15,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Spatial index for nearest-store queries
-- Using earthdistance extension for distance calculations
CREATE EXTENSION IF NOT EXISTS cube;
CREATE EXTENSION IF NOT EXISTS earthdistance;

CREATE INDEX idx_stores_location ON stores USING gist (
  ll_to_earth(lat, lng)
);

CREATE INDEX idx_stores_active ON stores(is_active) WHERE is_active = true;

-- ── 4. Store Inventory ──
CREATE TABLE IF NOT EXISTS store_inventory (
  store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,  -- MongoDB ObjectId as text
  stock_qty INTEGER DEFAULT 0,
  max_order_qty INTEGER DEFAULT 10,
  last_synced_at TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY (store_id, product_id)
);

CREATE INDEX idx_inventory_product ON store_inventory(product_id);

-- ── 5. Seed a default store (optional) ──
INSERT INTO stores (name, address, city, pincode, lat, lng, base_eta_minutes)
VALUES (
  'Freshiby Central Warehouse',
  'Main Road, Central Hub',
  'Delhi',
  '110001',
  28.6139,
  77.2090,
  10
) ON CONFLICT DO NOTHING;
