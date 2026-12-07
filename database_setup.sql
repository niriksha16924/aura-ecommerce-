-- ============================================================================
-- AURA E-Commerce — Consolidated Supabase PostgreSQL Setup Script (Phase 1)
-- File: database_setup.sql
-- ============================================================================
-- 1. PURPOSE, PREREQUISITES, WARNINGS & MANUAL EXECUTION NOTE
-- ----------------------------------------------------------------------------
-- Purpose:
--   Creates the AURA Phase 1 database schema, constraints, indexes, triggers,
--   transaction-safe inventory & audit RPCs, Row Level Security (RLS) policies,
--   Storage bucket/policies, minimal seed configuration, first-owner bootstrap,
--   and read-only verification queries.
--
-- Manual Execution Only:
--   Run this script manually inside your Supabase Dashboard -> SQL Editor.
--   IMPORTANT: Back up any existing database before running schema changes.
--   Do not skip statements or run partial fragments if an error occurs.
--
-- Rerun / Idempotency Behavior:
--   Designed for a fresh Supabase PostgreSQL project and safe to inspect/rerun
--   using IF NOT EXISTS / CREATE OR REPLACE / ON CONFLICT DO NOTHING where
--   possible without destructive DROP ... CASCADE statements.
--
-- Money Convention:
--   All monetary values are stored in integer minor units (INR paise, bigint).
--   Example: Rs. 1,499.00 = 149900 paise.
--
-- Pending Business Configurations (Intentionally Unconfigured):
--   - GST registration status defaults to 'pending'; no GSTIN or tax rates seeded.
--   - Shipping fee and courier provider default to NULL / inactive.
--   - No fake products, categories, suppliers, customers, orders, or coupons.
-- ============================================================================


-- ============================================================================
-- 2. REQUIRED EXTENSIONS
-- ============================================================================
CREATE EXTENSION IF NOT EXISTS pgcrypto;


-- ============================================================================
-- 3. ENUMS / LOOKUP TYPES
-- ============================================================================
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'product_type_enum') THEN
    CREATE TYPE public.product_type_enum AS ENUM ('physical', 'digital');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'product_status_enum') THEN
    CREATE TYPE public.product_status_enum AS ENUM ('draft', 'active', 'archived');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'inventory_movement_type_enum') THEN
    CREATE TYPE public.inventory_movement_type_enum AS ENUM (
      'initial', 'restock', 'adjustment', 'damage', 'return_restock', 'order_deduction'
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'discount_type_enum') THEN
    CREATE TYPE public.discount_type_enum AS ENUM ('percentage', 'fixed');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'banner_status_enum') THEN
    CREATE TYPE public.banner_status_enum AS ENUM ('draft', 'active', 'archived');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'order_status_enum') THEN
    CREATE TYPE public.order_status_enum AS ENUM (
      'pending', 'confirmed', 'processing', 'shipped', 'delivered',
      'cancelled', 'return_requested', 'returned'
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payment_status_enum') THEN
    CREATE TYPE public.payment_status_enum AS ENUM (
      'pending', 'authorized', 'paid', 'failed', 'refunded', 'partially_refunded', 'cod_pending'
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'fulfillment_status_enum') THEN
    CREATE TYPE public.fulfillment_status_enum AS ENUM (
      'unfulfilled', 'partially_fulfilled', 'fulfilled', 'returned', 'not_applicable'
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'tax_registration_status_enum') THEN
    CREATE TYPE public.tax_registration_status_enum AS ENUM ('pending', 'registered', 'exempt');
  END IF;
END $$;


-- ============================================================================
-- 4. TIMESTAMP HELPER FUNCTION
-- ============================================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;


-- ============================================================================
-- 5. PROFILES AND ADMIN ROLES / PERMISSIONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  full_name text,
  phone text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.admin_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (code ~ '^[a-z0-9_]+$'),
  name text NOT NULL,
  description text,
  is_system boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.admin_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  module text NOT NULL,
  description text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.admin_role_permissions (
  role_id uuid NOT NULL REFERENCES public.admin_roles(id) ON DELETE CASCADE,
  permission_id uuid NOT NULL REFERENCES public.admin_permissions(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE IF NOT EXISTS public.admin_user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role_id uuid NOT NULL REFERENCES public.admin_roles(id) ON DELETE RESTRICT,
  assigned_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_active boolean NOT NULL DEFAULT true,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role_id)
);

-- Automatically create a non-privileged profile row when an Auth user is created.
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    NULLIF(trim(COALESCE(NEW.raw_user_meta_data ->> 'full_name', '')), '')
  )
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        updated_at = now();
  RETURN NEW;
END;
$$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'on_auth_user_created'
  ) THEN
    CREATE TRIGGER on_auth_user_created
      AFTER INSERT ON auth.users
      FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();
  END IF;
END $$;


-- ============================================================================
-- 6. STORE SETTINGS / BRAND & SHIPPING CONFIGURATION
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.store_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  singleton_key text NOT NULL UNIQUE DEFAULT 'default' CHECK (singleton_key = 'default'),
  store_name text NOT NULL DEFAULT 'AURA',
  tagline text NOT NULL DEFAULT 'Own the room quietly.',
  business_description text,
  logo_path text,
  business_city text NOT NULL DEFAULT 'Udupi',
  business_state text NOT NULL DEFAULT 'Karnataka',
  business_country text NOT NULL DEFAULT 'India',
  business_address text,
  support_email text,
  support_phone text,
  support_hours text,
  currency_code text NOT NULL DEFAULT 'INR' CHECK (char_length(currency_code) = 3),
  locale text NOT NULL DEFAULT 'en-IN',
  tax_registration_status public.tax_registration_status_enum NOT NULL DEFAULT 'pending',
  gstin text,
  gst_registered_at date,
  tax_notes text DEFAULT 'GST registration is planned and not yet confirmed.',
  shipping_policy_note text,
  return_policy_note text,
  privacy_policy_note text,
  terms_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.shipping_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  singleton_key text NOT NULL UNIQUE DEFAULT 'default' CHECK (singleton_key = 'default'),
  delivery_model text NOT NULL DEFAULT 'third_party_courier',
  pricing_model text NOT NULL DEFAULT 'fixed_fee',
  courier_provider text,
  fixed_fee_paise bigint CHECK (fixed_fee_paise IS NULL OR fixed_fee_paise >= 0),
  free_shipping_threshold_paise bigint CHECK (free_shipping_threshold_paise IS NULL OR free_shipping_threshold_paise >= 0),
  currency_code text NOT NULL DEFAULT 'INR' CHECK (char_length(currency_code) = 3),
  is_active boolean NOT NULL DEFAULT false,
  notes text DEFAULT 'Fixed shipping charge and courier provider pending owner confirmation.',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);


-- ============================================================================
-- 7. CATEGORIES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id uuid REFERENCES public.categories(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description text,
  image_path text,
  display_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (parent_id IS DISTINCT FROM id)
);


-- ============================================================================
-- 8. SUPPLIERS (PROCUREMENT DIRECTORY)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  contact_person text,
  phone text,
  email text,
  address text,
  gstin text,
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);


-- ============================================================================
-- 9. PRODUCTS AND ATTRIBUTES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  supplier_id uuid REFERENCES public.suppliers(id) ON DELETE SET NULL,
  tax_category_id uuid,
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  sku text NOT NULL UNIQUE CHECK (char_length(trim(sku)) > 0),
  product_type public.product_type_enum NOT NULL DEFAULT 'physical',
  status public.product_status_enum NOT NULL DEFAULT 'draft',
  short_description text,
  description text,
  mrp_paise bigint NOT NULL CHECK (mrp_paise >= 0),
  selling_price_paise bigint NOT NULL CHECK (selling_price_paise >= 0 AND selling_price_paise <= mrp_paise),
  cost_price_paise bigint CHECK (cost_price_paise IS NULL OR cost_price_paise >= 0),
  currency_code text NOT NULL DEFAULT 'INR' CHECK (char_length(currency_code) = 3),
  has_variants boolean NOT NULL DEFAULT false,
  is_featured boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.product_attributes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  attr_key text NOT NULL CHECK (char_length(trim(attr_key)) > 0),
  attr_value text NOT NULL CHECK (char_length(trim(attr_value)) > 0),
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (product_id, attr_key)
);


-- ============================================================================
-- 10. VARIANTS AND OPTION VALUES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.product_option_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (code ~ '^[a-z0-9_]+$'),
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.product_option_values (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  option_type_id uuid NOT NULL REFERENCES public.product_option_types(id) ON DELETE RESTRICT,
  value text NOT NULL CHECK (char_length(trim(value)) > 0),
  normalized_value text NOT NULL CHECK (char_length(trim(normalized_value)) > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (option_type_id, normalized_value)
);

CREATE TABLE IF NOT EXISTS public.product_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  sku text NOT NULL UNIQUE CHECK (char_length(trim(sku)) > 0),
  title text NOT NULL CHECK (char_length(trim(title)) > 0),
  option_signature text NOT NULL CHECK (char_length(trim(option_signature)) > 0),
  mrp_paise bigint NOT NULL CHECK (mrp_paise >= 0),
  selling_price_paise bigint NOT NULL CHECK (selling_price_paise >= 0 AND selling_price_paise <= mrp_paise),
  cost_price_paise bigint CHECK (cost_price_paise IS NULL OR cost_price_paise >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (product_id, option_signature)
);

CREATE TABLE IF NOT EXISTS public.product_variant_option_values (
  variant_id uuid NOT NULL REFERENCES public.product_variants(id) ON DELETE CASCADE,
  option_value_id uuid NOT NULL REFERENCES public.product_option_values(id) ON DELETE RESTRICT,
  PRIMARY KEY (variant_id, option_value_id)
);


-- ============================================================================
-- 11. PRODUCT IMAGE METADATA
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.product_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  variant_id uuid REFERENCES public.product_variants(id) ON DELETE SET NULL,
  storage_path text NOT NULL CHECK (char_length(trim(storage_path)) > 0),
  alt_text text NOT NULL DEFAULT '',
  display_order integer NOT NULL DEFAULT 0,
  is_primary boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);


-- ============================================================================
-- 12. INVENTORY AND INVENTORY MOVEMENTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.inventory (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  variant_id uuid REFERENCES public.product_variants(id) ON DELETE RESTRICT,
  on_hand_qty integer NOT NULL DEFAULT 0 CHECK (on_hand_qty >= 0),
  reserved_qty integer NOT NULL DEFAULT 0 CHECK (reserved_qty >= 0),
  available_qty integer GENERATED ALWAYS AS (GREATEST(on_hand_qty - reserved_qty, 0)) STORED,
  low_stock_threshold integer NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.inventory_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  inventory_id uuid NOT NULL REFERENCES public.inventory(id) ON DELETE RESTRICT,
  movement_type public.inventory_movement_type_enum NOT NULL,
  quantity_delta integer NOT NULL CHECK (quantity_delta <> 0),
  balance_before integer NOT NULL CHECK (balance_before >= 0),
  balance_after integer NOT NULL CHECK (balance_after >= 0),
  reason text NOT NULL CHECK (char_length(trim(reason)) > 0),
  reference_type text,
  reference_id uuid,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);


-- ============================================================================
-- 13. TAX CATEGORIES / RATES / CONFIGURATION (GST PENDING)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.tax_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (code ~ '^[a-z0-9_]+$'),
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  description text,
  hsn_sac_code text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Basis points (bps): e.g. 900 bps = 9.00%. Stored nullable & unconfirmed until GST confirmed.
CREATE TABLE IF NOT EXISTS public.tax_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tax_category_id uuid NOT NULL REFERENCES public.tax_categories(id) ON DELETE RESTRICT,
  jurisdiction text NOT NULL DEFAULT 'IN',
  cgst_bps integer CHECK (cgst_bps IS NULL OR (cgst_bps >= 0 AND cgst_bps <= 5000)),
  sgst_bps integer CHECK (sgst_bps IS NULL OR (sgst_bps >= 0 AND sgst_bps <= 5000)),
  igst_bps integer CHECK (igst_bps IS NULL OR (igst_bps >= 0 AND igst_bps <= 10000)),
  effective_from date NOT NULL,
  effective_to date,
  is_confirmed boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT false,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (effective_to IS NULL OR effective_to >= effective_from)
);


-- ============================================================================
-- 14. COUPONS AND ELIGIBILITY RELATIONSHIPS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (char_length(trim(code)) >= 3),
  description text,
  discount_type public.discount_type_enum NOT NULL,
  discount_value integer NOT NULL CHECK (
    discount_value > 0 AND (discount_type <> 'percentage' OR discount_value <= 100)
  ),
  max_discount_paise bigint CHECK (max_discount_paise IS NULL OR max_discount_paise >= 0),
  min_order_paise bigint NOT NULL DEFAULT 0 CHECK (min_order_paise >= 0),
  starts_at timestamptz,
  ends_at timestamptz,
  usage_limit_total integer CHECK (usage_limit_total IS NULL OR usage_limit_total > 0),
  usage_limit_per_customer integer CHECK (usage_limit_per_customer IS NULL OR usage_limit_per_customer > 0),
  usage_count integer NOT NULL DEFAULT 0 CHECK (usage_count >= 0),
  is_active boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at >= starts_at)
);

CREATE TABLE IF NOT EXISTS public.coupon_product_eligibility (
  coupon_id uuid NOT NULL REFERENCES public.coupons(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  PRIMARY KEY (coupon_id, product_id)
);

CREATE TABLE IF NOT EXISTS public.coupon_category_eligibility (
  coupon_id uuid NOT NULL REFERENCES public.coupons(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  PRIMARY KEY (coupon_id, category_id)
);


-- ============================================================================
-- 15. CUSTOMERS AND ADDRESSES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id uuid UNIQUE REFERENCES public.profiles(id) ON DELETE SET NULL,
  full_name text NOT NULL CHECK (char_length(trim(full_name)) > 0),
  email text,
  phone text,
  is_guest boolean NOT NULL DEFAULT false,
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.customer_addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  label text,
  recipient_name text NOT NULL,
  phone text NOT NULL,
  line1 text NOT NULL,
  line2 text,
  city text NOT NULL,
  state text NOT NULL,
  postal_code text NOT NULL,
  country text NOT NULL DEFAULT 'India',
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);


-- ============================================================================
-- 16. ORDERS AND IMMUTABLE ORDER-ITEM SNAPSHOTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text NOT NULL UNIQUE,
  customer_id uuid REFERENCES public.customers(id) ON DELETE RESTRICT,
  customer_name_snapshot text NOT NULL,
  customer_email_snapshot text,
  customer_phone_snapshot text,
  order_status public.order_status_enum NOT NULL DEFAULT 'pending',
  payment_status public.payment_status_enum NOT NULL DEFAULT 'pending',
  fulfillment_status public.fulfillment_status_enum NOT NULL DEFAULT 'unfulfilled',
  currency_code text NOT NULL DEFAULT 'INR' CHECK (char_length(currency_code) = 3),
  subtotal_paise bigint NOT NULL CHECK (subtotal_paise >= 0),
  discount_paise bigint NOT NULL DEFAULT 0 CHECK (discount_paise >= 0),
  shipping_paise bigint NOT NULL DEFAULT 0 CHECK (shipping_paise >= 0),
  tax_paise bigint NOT NULL DEFAULT 0 CHECK (tax_paise >= 0),
  grand_total_paise bigint NOT NULL CHECK (grand_total_paise >= 0),
  coupon_code_snapshot text,
  billing_address_snapshot jsonb,
  shipping_address_snapshot jsonb,
  admin_notes text,
  placed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  product_id uuid REFERENCES public.products(id) ON DELETE RESTRICT,
  variant_id uuid REFERENCES public.product_variants(id) ON DELETE RESTRICT,
  product_name_snapshot text NOT NULL,
  sku_snapshot text NOT NULL,
  product_type_snapshot public.product_type_enum NOT NULL DEFAULT 'physical',
  variant_options_snapshot jsonb,
  unit_mrp_paise bigint NOT NULL CHECK (unit_mrp_paise >= 0),
  unit_price_paise bigint NOT NULL CHECK (unit_price_paise >= 0),
  quantity integer NOT NULL CHECK (quantity > 0),
  discount_paise bigint NOT NULL DEFAULT 0 CHECK (discount_paise >= 0),
  tax_category_snapshot text,
  cgst_bps_snapshot integer,
  sgst_bps_snapshot integer,
  igst_bps_snapshot integer,
  cgst_paise bigint NOT NULL DEFAULT 0 CHECK (cgst_paise >= 0),
  sgst_paise bigint NOT NULL DEFAULT 0 CHECK (sgst_paise >= 0),
  igst_paise bigint NOT NULL DEFAULT 0 CHECK (igst_paise >= 0),
  line_total_paise bigint NOT NULL CHECK (line_total_paise >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.order_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  from_status public.order_status_enum,
  to_status public.order_status_enum NOT NULL,
  note text,
  changed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);


-- ============================================================================
-- 17. PAYMENT / REFUND / SHIPMENT RECORD FOUNDATIONS (NO GATEWAY INTEGRATION)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  provider text NOT NULL DEFAULT 'razorpay',
  payment_method text,
  provider_order_id text,
  provider_payment_id text,
  amount_paise bigint NOT NULL CHECK (amount_paise >= 0),
  currency_code text NOT NULL DEFAULT 'INR' CHECK (char_length(currency_code) = 3),
  status public.payment_status_enum NOT NULL DEFAULT 'pending',
  recorded_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.refunds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id uuid REFERENCES public.payments(id) ON DELETE RESTRICT,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'processed', 'rejected', 'failed')),
  provider_refund_id text,
  processed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.shipments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  courier_provider text,
  tracking_number text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'packed', 'shipped', 'in_transit', 'delivered', 'failed', 'returned')),
  shipped_at timestamptz,
  delivered_at timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);


-- ============================================================================
-- 18. BANNERS AND HOMEPAGE CONTENT
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.banners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(trim(title)) > 0),
  subtitle text,
  desktop_image_path text,
  mobile_image_path text,
  alt_text text NOT NULL DEFAULT '',
  link_target text,
  display_order integer NOT NULL DEFAULT 0,
  status public.banner_status_enum NOT NULL DEFAULT 'draft',
  starts_at timestamptz,
  ends_at timestamptz,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at >= starts_at)
);


-- ============================================================================
-- 19. ADMIN NOTIFICATIONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.admin_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type text NOT NULL,
  title text NOT NULL,
  message text NOT NULL,
  target_user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  entity_type text,
  entity_id uuid,
  is_read boolean NOT NULL DEFAULT false,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);


-- ============================================================================
-- 20. ACTIVITY LOGS (APPEND-ONLY AUDIT TRAIL)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_email text,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);


-- ============================================================================
-- 21. ADDITIONAL FOREIGN KEYS & CONSTRAINTS
-- ============================================================================
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'fk_products_tax_category'
      AND table_name = 'products'
  ) THEN
    ALTER TABLE public.products
      ADD CONSTRAINT fk_products_tax_category
      FOREIGN KEY (tax_category_id) REFERENCES public.tax_categories(id) ON DELETE SET NULL;
  END IF;
END $$;


-- ============================================================================
-- 22. INDEXES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_admin_user_roles_user ON public.admin_user_roles(user_id) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_categories_parent ON public.categories(parent_id);
CREATE INDEX IF NOT EXISTS idx_categories_order ON public.categories(display_order);
CREATE INDEX IF NOT EXISTS idx_products_category ON public.products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_supplier ON public.products(supplier_id);
CREATE INDEX IF NOT EXISTS idx_products_status ON public.products(status);
CREATE INDEX IF NOT EXISTS idx_products_created ON public.products(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_product_variants_product ON public.product_variants(product_id);
CREATE INDEX IF NOT EXISTS idx_product_images_product ON public.product_images(product_id, display_order);
CREATE UNIQUE INDEX IF NOT EXISTS idx_product_images_one_primary ON public.product_images(product_id) WHERE is_primary = true;
CREATE UNIQUE INDEX IF NOT EXISTS idx_inventory_product_only ON public.inventory(product_id) WHERE variant_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_inventory_variant ON public.inventory(variant_id) WHERE variant_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_inventory_movements_inv ON public.inventory_movements(inventory_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tax_rates_category ON public.tax_rates(tax_category_id);
CREATE INDEX IF NOT EXISTS idx_coupons_active ON public.coupons(is_active, starts_at, ends_at);
CREATE INDEX IF NOT EXISTS idx_customers_created ON public.customers(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_customer ON public.orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders(order_status, payment_status, placed_at DESC);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON public.order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_payments_order ON public.payments(order_id);
CREATE INDEX IF NOT EXISTS idx_refunds_order ON public.refunds(order_id);
CREATE INDEX IF NOT EXISTS idx_shipments_order ON public.shipments(order_id);
CREATE INDEX IF NOT EXISTS idx_banners_status_order ON public.banners(status, display_order);
CREATE INDEX IF NOT EXISTS idx_admin_notifications_target ON public.admin_notifications(target_user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_created ON public.activity_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_entity ON public.activity_logs(entity_type, entity_id);


-- ============================================================================
-- 23. UPDATE AND BUSINESS-RULE TRIGGERS
-- ============================================================================
DO $$ DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'profiles', 'admin_roles', 'admin_user_roles', 'store_settings',
    'shipping_settings', 'categories', 'suppliers', 'products',
    'product_variants', 'inventory', 'tax_categories', 'tax_rates',
    'coupons', 'customers', 'customer_addresses', 'orders',
    'payments', 'refunds', 'shipments', 'banners'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', t, t);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();',
      t, t
    );
  END LOOP;
END $$;

-- Prevent circular category parenting
CREATE OR REPLACE FUNCTION public.check_category_cycle()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  ancestor uuid;
BEGIN
  IF NEW.parent_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF NEW.parent_id = NEW.id THEN
    RAISE EXCEPTION 'Category cannot be its own parent.';
  END IF;
  ancestor := NEW.parent_id;
  WHILE ancestor IS NOT NULL LOOP
    IF ancestor = NEW.id THEN
      RAISE EXCEPTION 'Circular category hierarchy detected.';
    END IF;
    SELECT parent_id INTO ancestor FROM public.categories WHERE id = ancestor;
  END LOOP;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_categories_cycle_check ON public.categories;
CREATE TRIGGER trg_categories_cycle_check
  BEFORE INSERT OR UPDATE OF parent_id ON public.categories
  FOR EACH ROW EXECUTE FUNCTION public.check_category_cycle();

-- Normalize coupon codes to uppercase
CREATE OR REPLACE FUNCTION public.normalize_coupon_code()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.code := upper(trim(NEW.code));
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_coupons_normalize ON public.coupons;
CREATE TRIGGER trg_coupons_normalize
  BEFORE INSERT OR UPDATE OF code ON public.coupons
  FOR EACH ROW EXECUTE FUNCTION public.normalize_coupon_code();

-- Prevent overlapping active tax rates for the same category & jurisdiction
CREATE OR REPLACE FUNCTION public.check_tax_rate_overlap()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.is_active THEN
    IF EXISTS (
      SELECT 1 FROM public.tax_rates r
      WHERE r.tax_category_id = NEW.tax_category_id
        AND r.jurisdiction = NEW.jurisdiction
        AND r.is_active = true
        AND r.id IS DISTINCT FROM NEW.id
        AND daterange(r.effective_from, COALESCE(r.effective_to, 'infinity'::date), '[]')
         && daterange(NEW.effective_from, COALESCE(NEW.effective_to, 'infinity'::date), '[]')
    ) THEN
      RAISE EXCEPTION 'Overlapping active tax rate for category and jurisdiction.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_tax_rates_overlap ON public.tax_rates;
CREATE TRIGGER trg_tax_rates_overlap
  BEFORE INSERT OR UPDATE ON public.tax_rates
  FOR EACH ROW EXECUTE FUNCTION public.check_tax_rate_overlap();

-- Protect the last active owner from role deactivation or deletion
CREATE OR REPLACE FUNCTION public.protect_last_active_owner()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  owner_role_id uuid;
  remaining_count integer;
BEGIN
  SELECT id INTO owner_role_id FROM public.admin_roles WHERE code = 'owner' LIMIT 1;
  IF owner_role_id IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF TG_OP = 'DELETE' AND OLD.role_id = owner_role_id AND OLD.is_active THEN
    SELECT count(*) INTO remaining_count
    FROM public.admin_user_roles aur
    JOIN public.profiles p ON p.id = aur.user_id
    WHERE aur.role_id = owner_role_id AND aur.is_active = true AND p.is_active = true AND aur.id <> OLD.id;
    IF remaining_count = 0 THEN
      RAISE EXCEPTION 'Cannot remove the last active owner.';
    END IF;
  ELSIF TG_OP = 'UPDATE' AND OLD.role_id = owner_role_id AND OLD.is_active AND (NOT NEW.is_active OR NEW.role_id <> owner_role_id) THEN
    SELECT count(*) INTO remaining_count
    FROM public.admin_user_roles aur
    JOIN public.profiles p ON p.id = aur.user_id
    WHERE aur.role_id = owner_role_id AND aur.is_active = true AND p.is_active = true AND aur.id <> OLD.id;
    IF remaining_count = 0 THEN
      RAISE EXCEPTION 'Cannot deactivate or downgrade the last active owner.';
    END IF;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_last_owner ON public.admin_user_roles;
CREATE TRIGGER trg_protect_last_owner
  BEFORE UPDATE OR DELETE ON public.admin_user_roles
  FOR EACH ROW EXECUTE FUNCTION public.protect_last_active_owner();

-- Protect immutable historical financial & address snapshots on orders
CREATE OR REPLACE FUNCTION public.protect_order_snapshots()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.order_number IS DISTINCT FROM OLD.order_number
     OR NEW.subtotal_paise IS DISTINCT FROM OLD.subtotal_paise
     OR NEW.discount_paise IS DISTINCT FROM OLD.discount_paise
     OR NEW.shipping_paise IS DISTINCT FROM OLD.shipping_paise
     OR NEW.tax_paise IS DISTINCT FROM OLD.tax_paise
     OR NEW.grand_total_paise IS DISTINCT FROM OLD.grand_total_paise
     OR NEW.billing_address_snapshot IS DISTINCT FROM OLD.billing_address_snapshot
     OR NEW.shipping_address_snapshot IS DISTINCT FROM OLD.shipping_address_snapshot
     OR NEW.placed_at IS DISTINCT FROM OLD.placed_at THEN
    RAISE EXCEPTION 'Historical order totals and address snapshots are immutable.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_protect_snapshots ON public.orders;
CREATE TRIGGER trg_orders_protect_snapshots
  BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.protect_order_snapshots();


-- ============================================================================
-- 24. PROTECTED DATABASE FUNCTIONS
-- ============================================================================
CREATE OR REPLACE FUNCTION public.is_active_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_user_roles aur
    JOIN public.admin_roles ar ON ar.id = aur.role_id
    JOIN public.profiles p ON p.id = aur.user_id
    WHERE aur.user_id = auth.uid()
      AND aur.is_active = true
      AND ar.is_active = true
      AND p.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.has_admin_permission(p_permission_code text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_user_roles aur
    JOIN public.admin_roles ar ON ar.id = aur.role_id
    JOIN public.profiles p ON p.id = aur.user_id
    LEFT JOIN public.admin_role_permissions arp ON arp.role_id = ar.id
    LEFT JOIN public.admin_permissions ap ON ap.id = arp.permission_id
    WHERE aur.user_id = auth.uid()
      AND aur.is_active = true
      AND ar.is_active = true
      AND p.is_active = true
      AND (ar.code = 'owner' OR ap.code = p_permission_code)
  );
$$;

CREATE OR REPLACE FUNCTION public.has_any_active_owner()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_user_roles aur
    JOIN public.admin_roles ar ON ar.id = aur.role_id
    JOIN public.profiles p ON p.id = aur.user_id
    WHERE ar.code = 'owner'
      AND aur.is_active = true
      AND p.is_active = true
  );
$$;

-- Safe one-time first-owner bootstrap:
-- Only succeeds when the database has ZERO active owners AND the caller is authenticated.
CREATE OR REPLACE FUNCTION public.bootstrap_first_owner()
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid uuid;
  v_email text;
  v_owner_role_id uuid;
  v_existing_owner_count integer;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to bootstrap owner.';
  END IF;

  -- Lock admin_user_roles to prevent race condition during initial setup
  LOCK TABLE public.admin_user_roles IN SHARE ROW EXCLUSIVE MODE;

  SELECT id INTO v_owner_role_id FROM public.admin_roles WHERE code = 'owner' LIMIT 1;
  IF v_owner_role_id IS NULL THEN
    RAISE EXCEPTION 'Owner role is not seeded.';
  END IF;

  SELECT count(*) INTO v_existing_owner_count
  FROM public.admin_user_roles
  WHERE role_id = v_owner_role_id AND is_active = true;

  IF v_existing_owner_count > 0 THEN
    RAISE EXCEPTION 'Owner account is already initialized. Ask an existing owner to assign roles.';
  END IF;

  SELECT email INTO v_email FROM auth.users WHERE id = v_uid;

  INSERT INTO public.profiles (id, email, is_active)
  VALUES (v_uid, COALESCE(v_email, ''), true)
  ON CONFLICT (id) DO UPDATE SET is_active = true, updated_at = now();

  INSERT INTO public.admin_user_roles (user_id, role_id, assigned_by, is_active)
  VALUES (v_uid, v_owner_role_id, v_uid, true)
  ON CONFLICT (user_id, role_id) DO UPDATE SET is_active = true, updated_at = now();

  INSERT INTO public.activity_logs (actor_id, actor_email, action, entity_type, entity_id, metadata)
  VALUES (v_uid, v_email, 'owner.bootstrap', 'admin_user_roles', v_uid::text, jsonb_build_object('role', 'owner'));

  RETURN v_uid;
END;
$$;

-- Transaction-safe stock adjustment function
CREATE OR REPLACE FUNCTION public.adjust_inventory_stock(
  p_product_id uuid,
  p_variant_id uuid,
  p_quantity_delta integer,
  p_movement_type public.inventory_movement_type_enum,
  p_reason text,
  p_low_stock_threshold integer DEFAULT NULL
)
RETURNS public.inventory
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid;
  v_email text;
  v_inv public.inventory;
  v_before integer;
  v_after integer;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL OR NOT public.has_admin_permission('inventory.write') THEN
    RAISE EXCEPTION 'Unauthorized: inventory.write permission required.';
  END IF;

  IF p_quantity_delta = 0 AND p_low_stock_threshold IS NULL THEN
    RAISE EXCEPTION 'Quantity delta cannot be zero unless updating threshold.';
  END IF;
  IF char_length(trim(COALESCE(p_reason, ''))) = 0 THEN
    RAISE EXCEPTION 'A mandatory reason is required for stock adjustments.';
  END IF;

  IF p_variant_id IS NULL THEN
    SELECT * INTO v_inv FROM public.inventory
    WHERE product_id = p_product_id AND variant_id IS NULL
    FOR UPDATE;

    IF NOT FOUND THEN
      INSERT INTO public.inventory (product_id, variant_id, on_hand_qty, low_stock_threshold)
      VALUES (p_product_id, NULL, 0, COALESCE(p_low_stock_threshold, 5))
      RETURNING * INTO v_inv;
    END IF;
  ELSE
    SELECT * INTO v_inv FROM public.inventory
    WHERE variant_id = p_variant_id
    FOR UPDATE;

    IF NOT FOUND THEN
      INSERT INTO public.inventory (product_id, variant_id, on_hand_qty, low_stock_threshold)
      VALUES (p_product_id, p_variant_id, 0, COALESCE(p_low_stock_threshold, 5))
      RETURNING * INTO v_inv;
    END IF;
  END IF;

  v_before := v_inv.on_hand_qty;
  v_after := v_before + p_quantity_delta;

  IF v_after < 0 THEN
    RAISE EXCEPTION 'Stock cannot become negative (current %, delta %).', v_before, p_quantity_delta;
  END IF;
  IF v_after < v_inv.reserved_qty THEN
    RAISE EXCEPTION 'On-hand stock (%) cannot drop below reserved quantity (%).', v_after, v_inv.reserved_qty;
  END IF;

  UPDATE public.inventory
  SET on_hand_qty = v_after,
      low_stock_threshold = COALESCE(p_low_stock_threshold, low_stock_threshold),
      updated_at = now()
  WHERE id = v_inv.id
  RETURNING * INTO v_inv;

  IF p_quantity_delta <> 0 THEN
    INSERT INTO public.inventory_movements (
      inventory_id, movement_type, quantity_delta, balance_before, balance_after, reason, actor_id
    ) VALUES (
      v_inv.id, p_movement_type, p_quantity_delta, v_before, v_after, trim(p_reason), v_uid
    );
  END IF;

  SELECT email INTO v_email FROM public.profiles WHERE id = v_uid;
  INSERT INTO public.activity_logs (actor_id, actor_email, action, entity_type, entity_id, metadata)
  VALUES (
    v_uid,
    v_email,
    'inventory.adjust',
    'inventory',
    v_inv.id::text,
    jsonb_build_object(
      'product_id', p_product_id,
      'variant_id', p_variant_id,
      'delta', p_quantity_delta,
      'before', v_before,
      'after', v_after,
      'type', p_movement_type,
      'reason', trim(p_reason)
    )
  );

  RETURN v_inv;
END;
$$;

-- Safe activity log recording helper
CREATE OR REPLACE FUNCTION public.record_activity_log(
  p_action text,
  p_entity_type text,
  p_entity_id text DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid;
  v_email text;
  v_log_id uuid;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL OR NOT public.is_active_admin() THEN
    RAISE EXCEPTION 'Unauthorized: active admin required.';
  END IF;
  SELECT email INTO v_email FROM public.profiles WHERE id = v_uid;

  INSERT INTO public.activity_logs (actor_id, actor_email, action, entity_type, entity_id, metadata)
  VALUES (v_uid, v_email, p_action, p_entity_type, p_entity_id, COALESCE(p_metadata, '{}'::jsonb))
  RETURNING id INTO v_log_id;

  RETURN v_log_id;
END;
$$;

-- Constrained order status transition RPC
CREATE OR REPLACE FUNCTION public.update_order_status(
  p_order_id uuid,
  p_to_status public.order_status_enum,
  p_note text DEFAULT NULL
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid;
  v_email text;
  v_order public.orders;
  v_from public.order_status_enum;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL OR NOT public.has_admin_permission('orders.write') THEN
    RAISE EXCEPTION 'Unauthorized: orders.write permission required.';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found.';
  END IF;

  v_from := v_order.order_status;
  IF v_from = p_to_status THEN
    RETURN v_order;
  END IF;

  -- Constrain disallowed terminal transitions
  IF v_from = 'cancelled' THEN
    RAISE EXCEPTION 'Cancelled orders cannot transition to %.', p_to_status;
  END IF;
  IF v_from = 'returned' THEN
    RAISE EXCEPTION 'Returned orders cannot transition to %.', p_to_status;
  END IF;
  IF v_from = 'delivered' AND p_to_status IN ('pending', 'confirmed', 'processing', 'cancelled') THEN
    RAISE EXCEPTION 'Delivered orders can only move to return_requested.';
  END IF;

  UPDATE public.orders
  SET order_status = p_to_status,
      updated_at = now()
  WHERE id = p_order_id
  RETURNING * INTO v_order;

  INSERT INTO public.order_status_history (order_id, from_status, to_status, note, changed_by)
  VALUES (p_order_id, v_from, p_to_status, NULLIF(trim(COALESCE(p_note, '')), ''), v_uid);

  SELECT email INTO v_email FROM public.profiles WHERE id = v_uid;
  INSERT INTO public.activity_logs (actor_id, actor_email, action, entity_type, entity_id, metadata)
  VALUES (
    v_uid, v_email, 'order.status_update', 'orders', p_order_id::text,
    jsonb_build_object('from', v_from, 'to', p_to_status, 'note', p_note)
  );

  RETURN v_order;
END;
$$;

REVOKE ALL ON FUNCTION public.is_active_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.has_admin_permission(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.has_any_active_owner() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.bootstrap_first_owner() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.adjust_inventory_stock(uuid, uuid, integer, public.inventory_movement_type_enum, text, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.record_activity_log(text, text, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.update_order_status(uuid, public.order_status_enum, text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.is_active_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_admin_permission(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_any_active_owner() TO authenticated;
GRANT EXECUTE ON FUNCTION public.bootstrap_first_owner() TO authenticated;
GRANT EXECUTE ON FUNCTION public.adjust_inventory_stock(uuid, uuid, integer, public.inventory_movement_type_enum, text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_activity_log(text, text, text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_order_status(uuid, public.order_status_enum, text) TO authenticated;


-- ============================================================================
-- 25. ROW LEVEL SECURITY (RLS) ENABLEMENT
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipping_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_attributes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_option_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_option_values ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variant_option_values ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tax_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tax_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupon_product_eligibility ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupon_category_eligibility ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.banners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;


-- ============================================================================
-- 26. RLS POLICIES
-- ============================================================================
-- Helper macro-style clarity: drop existing named policy before create for idempotency.

-- PROFILES
DROP POLICY IF EXISTS profiles_select_self_or_admin ON public.profiles;
CREATE POLICY profiles_select_self_or_admin ON public.profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.has_admin_permission('roles.read'));

DROP POLICY IF EXISTS profiles_update_self_or_admin ON public.profiles;
CREATE POLICY profiles_update_self_or_admin ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid() OR public.has_admin_permission('roles.write'))
  WITH CHECK (id = auth.uid() OR public.has_admin_permission('roles.write'));

-- ADMIN ROLES & PERMISSIONS
DROP POLICY IF EXISTS admin_roles_select ON public.admin_roles;
CREATE POLICY admin_roles_select ON public.admin_roles
  FOR SELECT TO authenticated
  USING (public.is_active_admin());

DROP POLICY IF EXISTS admin_roles_write ON public.admin_roles;
CREATE POLICY admin_roles_write ON public.admin_roles
  FOR ALL TO authenticated
  USING (public.has_admin_permission('roles.write'))
  WITH CHECK (public.has_admin_permission('roles.write'));

DROP POLICY IF EXISTS admin_permissions_select ON public.admin_permissions;
CREATE POLICY admin_permissions_select ON public.admin_permissions
  FOR SELECT TO authenticated
  USING (public.is_active_admin());

DROP POLICY IF EXISTS admin_role_permissions_select ON public.admin_role_permissions;
CREATE POLICY admin_role_permissions_select ON public.admin_role_permissions
  FOR SELECT TO authenticated
  USING (public.is_active_admin());

DROP POLICY IF EXISTS admin_role_permissions_write ON public.admin_role_permissions;
CREATE POLICY admin_role_permissions_write ON public.admin_role_permissions
  FOR ALL TO authenticated
  USING (public.has_admin_permission('roles.write'))
  WITH CHECK (public.has_admin_permission('roles.write'));

DROP POLICY IF EXISTS admin_user_roles_select ON public.admin_user_roles;
CREATE POLICY admin_user_roles_select ON public.admin_user_roles
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_admin_permission('roles.read'));

DROP POLICY IF EXISTS admin_user_roles_write ON public.admin_user_roles;
CREATE POLICY admin_user_roles_write ON public.admin_user_roles
  FOR ALL TO authenticated
  USING (public.has_admin_permission('roles.write'))
  WITH CHECK (public.has_admin_permission('roles.write'));

-- STORE & SHIPPING SETTINGS
DROP POLICY IF EXISTS store_settings_select ON public.store_settings;
CREATE POLICY store_settings_select ON public.store_settings
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('settings.read'));

DROP POLICY IF EXISTS store_settings_write ON public.store_settings;
CREATE POLICY store_settings_write ON public.store_settings
  FOR ALL TO authenticated
  USING (public.has_admin_permission('settings.write'))
  WITH CHECK (public.has_admin_permission('settings.write'));

DROP POLICY IF EXISTS shipping_settings_select ON public.shipping_settings;
CREATE POLICY shipping_settings_select ON public.shipping_settings
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('settings.read'));

DROP POLICY IF EXISTS shipping_settings_write ON public.shipping_settings;
CREATE POLICY shipping_settings_write ON public.shipping_settings
  FOR ALL TO authenticated
  USING (public.has_admin_permission('settings.write'))
  WITH CHECK (public.has_admin_permission('settings.write'));

-- CATEGORIES & SUPPLIERS
DROP POLICY IF EXISTS categories_select ON public.categories;
CREATE POLICY categories_select ON public.categories
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('categories.read'));

DROP POLICY IF EXISTS categories_write ON public.categories;
CREATE POLICY categories_write ON public.categories
  FOR ALL TO authenticated
  USING (public.has_admin_permission('categories.write'))
  WITH CHECK (public.has_admin_permission('categories.write'));

DROP POLICY IF EXISTS suppliers_select ON public.suppliers;
CREATE POLICY suppliers_select ON public.suppliers
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('suppliers.read'));

DROP POLICY IF EXISTS suppliers_write ON public.suppliers;
CREATE POLICY suppliers_write ON public.suppliers
  FOR ALL TO authenticated
  USING (public.has_admin_permission('suppliers.write'))
  WITH CHECK (public.has_admin_permission('suppliers.write'));

-- PRODUCTS, ATTRIBUTES, VARIANTS, IMAGES
DROP POLICY IF EXISTS products_select ON public.products;
CREATE POLICY products_select ON public.products
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('products.read'));

DROP POLICY IF EXISTS products_write ON public.products;
CREATE POLICY products_write ON public.products
  FOR ALL TO authenticated
  USING (public.has_admin_permission('products.write'))
  WITH CHECK (public.has_admin_permission('products.write'));

DROP POLICY IF EXISTS product_attributes_select ON public.product_attributes;
CREATE POLICY product_attributes_select ON public.product_attributes
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('products.read'));

DROP POLICY IF EXISTS product_attributes_write ON public.product_attributes;
CREATE POLICY product_attributes_write ON public.product_attributes
  FOR ALL TO authenticated
  USING (public.has_admin_permission('products.write'))
  WITH CHECK (public.has_admin_permission('products.write'));

DROP POLICY IF EXISTS product_option_types_select ON public.product_option_types;
CREATE POLICY product_option_types_select ON public.product_option_types
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('products.read'));

DROP POLICY IF EXISTS product_option_types_write ON public.product_option_types;
CREATE POLICY product_option_types_write ON public.product_option_types
  FOR ALL TO authenticated
  USING (public.has_admin_permission('products.write'))
  WITH CHECK (public.has_admin_permission('products.write'));

DROP POLICY IF EXISTS product_option_values_select ON public.product_option_values;
CREATE POLICY product_option_values_select ON public.product_option_values
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('products.read'));

DROP POLICY IF EXISTS product_option_values_write ON public.product_option_values;
CREATE POLICY product_option_values_write ON public.product_option_values
  FOR ALL TO authenticated
  USING (public.has_admin_permission('products.write'))
  WITH CHECK (public.has_admin_permission('products.write'));

DROP POLICY IF EXISTS product_variants_select ON public.product_variants;
CREATE POLICY product_variants_select ON public.product_variants
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('products.read'));

DROP POLICY IF EXISTS product_variants_write ON public.product_variants;
CREATE POLICY product_variants_write ON public.product_variants
  FOR ALL TO authenticated
  USING (public.has_admin_permission('products.write'))
  WITH CHECK (public.has_admin_permission('products.write'));

DROP POLICY IF EXISTS product_variant_option_values_select ON public.product_variant_option_values;
CREATE POLICY product_variant_option_values_select ON public.product_variant_option_values
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('products.read'));

DROP POLICY IF EXISTS product_variant_option_values_write ON public.product_variant_option_values;
CREATE POLICY product_variant_option_values_write ON public.product_variant_option_values
  FOR ALL TO authenticated
  USING (public.has_admin_permission('products.write'))
  WITH CHECK (public.has_admin_permission('products.write'));

DROP POLICY IF EXISTS product_images_select ON public.product_images;
CREATE POLICY product_images_select ON public.product_images
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('products.read'));

DROP POLICY IF EXISTS product_images_write ON public.product_images;
CREATE POLICY product_images_write ON public.product_images
  FOR ALL TO authenticated
  USING (public.has_admin_permission('products.write'))
  WITH CHECK (public.has_admin_permission('products.write'));

-- INVENTORY (Direct client updates denied; use adjust_inventory_stock RPC)
DROP POLICY IF EXISTS inventory_select ON public.inventory;
CREATE POLICY inventory_select ON public.inventory
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('inventory.read'));

DROP POLICY IF EXISTS inventory_movements_select ON public.inventory_movements;
CREATE POLICY inventory_movements_select ON public.inventory_movements
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('inventory.read'));

-- TAX CONFIGURATION
DROP POLICY IF EXISTS tax_categories_select ON public.tax_categories;
CREATE POLICY tax_categories_select ON public.tax_categories
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('tax.read'));

DROP POLICY IF EXISTS tax_categories_write ON public.tax_categories;
CREATE POLICY tax_categories_write ON public.tax_categories
  FOR ALL TO authenticated
  USING (public.has_admin_permission('tax.write'))
  WITH CHECK (public.has_admin_permission('tax.write'));

DROP POLICY IF EXISTS tax_rates_select ON public.tax_rates;
CREATE POLICY tax_rates_select ON public.tax_rates
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('tax.read'));

DROP POLICY IF EXISTS tax_rates_write ON public.tax_rates;
CREATE POLICY tax_rates_write ON public.tax_rates
  FOR ALL TO authenticated
  USING (public.has_admin_permission('tax.write'))
  WITH CHECK (public.has_admin_permission('tax.write'));

-- COUPONS
DROP POLICY IF EXISTS coupons_select ON public.coupons;
CREATE POLICY coupons_select ON public.coupons
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('coupons.read'));

DROP POLICY IF EXISTS coupons_write ON public.coupons;
CREATE POLICY coupons_write ON public.coupons
  FOR ALL TO authenticated
  USING (public.has_admin_permission('coupons.write'))
  WITH CHECK (public.has_admin_permission('coupons.write'));

DROP POLICY IF EXISTS coupon_product_eligibility_select ON public.coupon_product_eligibility;
CREATE POLICY coupon_product_eligibility_select ON public.coupon_product_eligibility
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('coupons.read'));

DROP POLICY IF EXISTS coupon_product_eligibility_write ON public.coupon_product_eligibility;
CREATE POLICY coupon_product_eligibility_write ON public.coupon_product_eligibility
  FOR ALL TO authenticated
  USING (public.has_admin_permission('coupons.write'))
  WITH CHECK (public.has_admin_permission('coupons.write'));

DROP POLICY IF EXISTS coupon_category_eligibility_select ON public.coupon_category_eligibility;
CREATE POLICY coupon_category_eligibility_select ON public.coupon_category_eligibility
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('coupons.read'));

DROP POLICY IF EXISTS coupon_category_eligibility_write ON public.coupon_category_eligibility;
CREATE POLICY coupon_category_eligibility_write ON public.coupon_category_eligibility
  FOR ALL TO authenticated
  USING (public.has_admin_permission('coupons.write'))
  WITH CHECK (public.has_admin_permission('coupons.write'));

-- CUSTOMERS & ADDRESSES
DROP POLICY IF EXISTS customers_select ON public.customers;
CREATE POLICY customers_select ON public.customers
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('customers.read'));

DROP POLICY IF EXISTS customers_write ON public.customers;
CREATE POLICY customers_write ON public.customers
  FOR ALL TO authenticated
  USING (public.has_admin_permission('customers.write'))
  WITH CHECK (public.has_admin_permission('customers.write'));

DROP POLICY IF EXISTS customer_addresses_select ON public.customer_addresses;
CREATE POLICY customer_addresses_select ON public.customer_addresses
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('customers.read'));

DROP POLICY IF EXISTS customer_addresses_write ON public.customer_addresses;
CREATE POLICY customer_addresses_write ON public.customer_addresses
  FOR ALL TO authenticated
  USING (public.has_admin_permission('customers.write'))
  WITH CHECK (public.has_admin_permission('customers.write'));

-- ORDERS, ORDER ITEMS, PAYMENTS, REFUNDS, SHIPMENTS
DROP POLICY IF EXISTS orders_select ON public.orders;
CREATE POLICY orders_select ON public.orders
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('orders.read'));

DROP POLICY IF EXISTS orders_update_notes ON public.orders;
CREATE POLICY orders_update_notes ON public.orders
  FOR UPDATE TO authenticated
  USING (public.has_admin_permission('orders.write'))
  WITH CHECK (public.has_admin_permission('orders.write'));

DROP POLICY IF EXISTS order_items_select ON public.order_items;
CREATE POLICY order_items_select ON public.order_items
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('orders.read'));

DROP POLICY IF EXISTS order_status_history_select ON public.order_status_history;
CREATE POLICY order_status_history_select ON public.order_status_history
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('orders.read'));

DROP POLICY IF EXISTS payments_select ON public.payments;
CREATE POLICY payments_select ON public.payments
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('orders.read'));

DROP POLICY IF EXISTS refunds_select ON public.refunds;
CREATE POLICY refunds_select ON public.refunds
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('orders.read'));

DROP POLICY IF EXISTS shipments_select ON public.shipments;
CREATE POLICY shipments_select ON public.shipments
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('orders.read'));

-- BANNERS
DROP POLICY IF EXISTS banners_select ON public.banners;
CREATE POLICY banners_select ON public.banners
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('banners.read'));

DROP POLICY IF EXISTS banners_write ON public.banners;
CREATE POLICY banners_write ON public.banners
  FOR ALL TO authenticated
  USING (public.has_admin_permission('banners.write'))
  WITH CHECK (public.has_admin_permission('banners.write'));

-- ADMIN NOTIFICATIONS
DROP POLICY IF EXISTS admin_notifications_select ON public.admin_notifications;
CREATE POLICY admin_notifications_select ON public.admin_notifications
  FOR SELECT TO authenticated
  USING (
    public.is_active_admin()
    AND (target_user_id IS NULL OR target_user_id = auth.uid())
  );

DROP POLICY IF EXISTS admin_notifications_update ON public.admin_notifications;
CREATE POLICY admin_notifications_update ON public.admin_notifications
  FOR UPDATE TO authenticated
  USING (
    public.is_active_admin()
    AND (target_user_id IS NULL OR target_user_id = auth.uid())
  )
  WITH CHECK (
    public.is_active_admin()
    AND (target_user_id IS NULL OR target_user_id = auth.uid())
  );

-- ACTIVITY LOGS (Append-only via record_activity_log/triggers; NO UPDATE or DELETE)
DROP POLICY IF EXISTS activity_logs_select ON public.activity_logs;
CREATE POLICY activity_logs_select ON public.activity_logs
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('logs.read'));


-- ============================================================================
-- 27. STORAGE BUCKET AND OBJECT POLICIES
-- ============================================================================
-- Creates a private bucket 'aura-media' for admin-managed product, category,
-- and banner images (signed URLs are generated for authenticated admins).
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'aura-media',
  'aura-media',
  false,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/avif']
)
ON CONFLICT (id) DO UPDATE
  SET file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS aura_media_select ON storage.objects;
CREATE POLICY aura_media_select ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'aura-media'
    AND (public.has_admin_permission('products.read')
      OR public.has_admin_permission('categories.read')
      OR public.has_admin_permission('banners.read'))
  );

DROP POLICY IF EXISTS aura_media_insert ON storage.objects;
CREATE POLICY aura_media_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'aura-media'
    AND (public.has_admin_permission('products.write')
      OR public.has_admin_permission('categories.write')
      OR public.has_admin_permission('banners.write'))
  );

DROP POLICY IF EXISTS aura_media_update ON storage.objects;
CREATE POLICY aura_media_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'aura-media'
    AND (public.has_admin_permission('products.write')
      OR public.has_admin_permission('categories.write')
      OR public.has_admin_permission('banners.write'))
  )
  WITH CHECK (bucket_id = 'aura-media');

DROP POLICY IF EXISTS aura_media_delete ON storage.objects;
CREATE POLICY aura_media_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'aura-media'
    AND (public.has_admin_permission('products.write')
      OR public.has_admin_permission('categories.write')
      OR public.has_admin_permission('banners.write'))
  );


-- ============================================================================
-- 28. MINIMAL SEED DATA (CONFIGURATION ONLY — NO FAKE BUSINESS DATA)
-- ============================================================================
INSERT INTO public.admin_roles (code, name, description, is_system, is_active)
VALUES (
  'owner',
  'Owner',
  'Full administrative access across all AURA modules. Cannot deactivate the last active owner.',
  true,
  true
)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.admin_permissions (code, module, description)
VALUES
  ('dashboard.read',  'dashboard',  'View admin dashboard metrics'),
  ('products.read',   'products',   'View products, variants, and images'),
  ('products.write',  'products',   'Create, edit, and archive products, variants, and images'),
  ('categories.read', 'categories', 'View categories and hierarchy'),
  ('categories.write','categories', 'Create, edit, and deactivate categories'),
  ('suppliers.read',  'suppliers',  'View supplier/procurement directory'),
  ('suppliers.write', 'suppliers',  'Create, edit, and deactivate suppliers'),
  ('inventory.read',  'inventory',  'View stock levels and inventory movements'),
  ('inventory.write', 'inventory',  'Perform transaction-safe stock adjustments'),
  ('orders.read',     'orders',     'View orders, snapshots, payments, and shipments'),
  ('orders.write',    'orders',     'Update order status and admin notes'),
  ('customers.read',  'customers',  'View customer records and addresses'),
  ('customers.write', 'customers',  'Edit customer records and notes'),
  ('coupons.read',    'coupons',    'View coupons and promotion rules'),
  ('coupons.write',   'coupons',    'Create, edit, and toggle coupons'),
  ('tax.read',        'tax',        'View tax categories and tax configuration'),
  ('tax.write',       'tax',        'Manage tax categories and pending tax rates'),
  ('banners.read',    'banners',    'View homepage banners'),
  ('banners.write',   'banners',    'Create, edit, and schedule banners'),
  ('roles.read',      'roles',      'View admin roles, permissions, and staff assignments'),
  ('roles.write',     'roles',      'Create roles and assign/revoke admin permissions'),
  ('settings.read',   'settings',   'View store and shipping settings'),
  ('settings.write',  'settings',   'Update store and shipping settings'),
  ('logs.read',       'logs',       'View read-only admin activity audit logs')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.admin_role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.admin_roles r
CROSS JOIN public.admin_permissions p
WHERE r.code = 'owner'
ON CONFLICT DO NOTHING;

INSERT INTO public.product_option_types (code, name, display_order)
VALUES
  ('size', 'Size', 1),
  ('color', 'Color', 2),
  ('material', 'Material', 3),
  ('style', 'Style', 4)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.store_settings (
  singleton_key, store_name, tagline, business_city, business_state,
  business_country, currency_code, locale, tax_registration_status, tax_notes
)
VALUES (
  'default',
  'AURA',
  'Own the room quietly.',
  'Udupi',
  'Karnataka',
  'India',
  'INR',
  'en-IN',
  'pending',
  'GST registration is planned and not yet confirmed. Do not issue GST invoices until confirmed.'
)
ON CONFLICT (singleton_key) DO NOTHING;

INSERT INTO public.shipping_settings (
  singleton_key, delivery_model, pricing_model, courier_provider,
  fixed_fee_paise, currency_code, is_active, notes
)
VALUES (
  'default',
  'third_party_courier',
  'fixed_fee',
  NULL,
  NULL,
  'INR',
  false,
  'Third-party courier and fixed shipping fee selected; exact provider and fee amount pending owner input.'
)
ON CONFLICT (singleton_key) DO NOTHING;


-- ============================================================================
-- 29. SAFE FIRST-OWNER BOOTSTRAP INSTRUCTIONS
-- ============================================================================
-- Step A: In Supabase Dashboard -> Authentication -> Users -> "Add user",
--         create your first owner Auth account (email + strong password).
-- Step B: Sign into the AURA Admin Panel with that account. Because zero active
--         owners exist yet, the app will show a one-time "Claim Initial Owner
--         Access" button that runs public.bootstrap_first_owner().
-- Step C (Optional SQL alternative): If you prefer assigning the first owner
--         directly in SQL Editor, replace 'owner@example.com' below and run:
--
--   INSERT INTO public.admin_user_roles (user_id, role_id, assigned_by, is_active)
--   SELECT p.id, r.id, p.id, true
--   FROM public.profiles p
--   JOIN public.admin_roles r ON r.code = 'owner'
--   WHERE lower(p.email) = lower('owner@example.com')
--   ON CONFLICT (user_id, role_id) DO UPDATE SET is_active = true;
-- ============================================================================


-- ============================================================================
-- 29B. PHASE 2 ADMIN WORKFLOWS (RETURN / CANCELLATION / PAYMENT / REPORT PERMS)
-- ============================================================================

-- Return & exchange requests (foundation + admin processing)
CREATE TABLE IF NOT EXISTS public.return_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  order_item_id uuid REFERENCES public.order_items(id) ON DELETE RESTRICT,
  customer_id uuid REFERENCES public.customers(id) ON DELETE RESTRICT,
  request_type text NOT NULL DEFAULT 'return'
    CHECK (request_type IN ('return', 'exchange', 'refund_only')),
  reason text NOT NULL CHECK (char_length(trim(reason)) > 0),
  customer_notes text,
  status text NOT NULL DEFAULT 'requested'
    CHECK (status IN (
      'requested', 'under_review', 'approved', 'rejected',
      'pickup_scheduled', 'received', 'refund_initiated', 'completed', 'cancelled'
    )),
  requested_refund_paise bigint CHECK (requested_refund_paise IS NULL OR requested_refund_paise >= 0),
  admin_notes text,
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Order cancellation requests (foundation + admin review)
CREATE TABLE IF NOT EXISTS public.cancellation_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  customer_id uuid REFERENCES public.customers(id) ON DELETE RESTRICT,
  reason text NOT NULL CHECK (char_length(trim(reason)) > 0),
  status text NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested', 'approved', 'rejected', 'completed')),
  admin_notes text,
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_return_requests_order ON public.return_requests(order_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_return_requests_status ON public.return_requests(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cancellation_requests_order ON public.cancellation_requests(order_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cancellation_requests_status ON public.cancellation_requests(status, created_at DESC);

DROP TRIGGER IF EXISTS trg_return_requests_updated_at ON public.return_requests;
CREATE TRIGGER trg_return_requests_updated_at
  BEFORE UPDATE ON public.return_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_cancellation_requests_updated_at ON public.cancellation_requests;
CREATE TRIGGER trg_cancellation_requests_updated_at
  BEFORE UPDATE ON public.cancellation_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.return_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cancellation_requests ENABLE ROW LEVEL SECURITY;

-- Additional Phase 2 permissions
INSERT INTO public.admin_permissions (code, module, description)
VALUES
  ('payments.read',  'payments', 'View payment records and refund foundations'),
  ('payments.write', 'payments', 'Record manual/foundation refund status updates'),
  ('returns.read',   'returns',  'View customer return and cancellation requests'),
  ('returns.write',  'returns',  'Review, approve, reject, and note return/cancellation requests'),
  ('reports.read',   'reports',  'View sales reports and operational analytics')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.admin_role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.admin_roles r
CROSS JOIN public.admin_permissions p
WHERE r.code = 'owner'
  AND p.code IN ('payments.read', 'payments.write', 'returns.read', 'returns.write', 'reports.read')
ON CONFLICT DO NOTHING;

-- RLS Policies for Phase 2 tables and expanded payment/refund administration
DROP POLICY IF EXISTS return_requests_select ON public.return_requests;
CREATE POLICY return_requests_select ON public.return_requests
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('returns.read') OR public.has_admin_permission('orders.read'));

DROP POLICY IF EXISTS return_requests_write ON public.return_requests;
CREATE POLICY return_requests_write ON public.return_requests
  FOR ALL TO authenticated
  USING (public.has_admin_permission('returns.write'))
  WITH CHECK (public.has_admin_permission('returns.write'));

DROP POLICY IF EXISTS cancellation_requests_select ON public.cancellation_requests;
CREATE POLICY cancellation_requests_select ON public.cancellation_requests
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('returns.read') OR public.has_admin_permission('orders.read'));

DROP POLICY IF EXISTS cancellation_requests_write ON public.cancellation_requests;
CREATE POLICY cancellation_requests_write ON public.cancellation_requests
  FOR ALL TO authenticated
  USING (public.has_admin_permission('returns.write'))
  WITH CHECK (public.has_admin_permission('returns.write'));

DROP POLICY IF EXISTS payments_read_perm ON public.payments;
CREATE POLICY payments_read_perm ON public.payments
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('payments.read'));

DROP POLICY IF EXISTS payments_write_perm ON public.payments;
CREATE POLICY payments_write_perm ON public.payments
  FOR ALL TO authenticated
  USING (public.has_admin_permission('payments.write'))
  WITH CHECK (public.has_admin_permission('payments.write'));

DROP POLICY IF EXISTS refunds_read_perm ON public.refunds;
CREATE POLICY refunds_read_perm ON public.refunds
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('payments.read') OR public.has_admin_permission('returns.read'));

DROP POLICY IF EXISTS refunds_write_perm ON public.refunds;
CREATE POLICY refunds_write_perm ON public.refunds
  FOR ALL TO authenticated
  USING (public.has_admin_permission('payments.write'))
  WITH CHECK (public.has_admin_permission('payments.write'));


-- ============================================================================
-- 29C. AURA USER MODEL (PROFILES EXTENSION, STAFF PROFILES & ACCESS CONTEXT)
-- ============================================================================

-- 1) Extend public.profiles with avatar_url, account_type, and case-insensitive unique email index
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS avatar_url text CHECK (avatar_url IS NULL OR avatar_url ~* '^(https?://|/)'),
  ADD COLUMN IF NOT EXISTS account_type text NOT NULL DEFAULT 'customer'
    CHECK (account_type IN ('customer', 'staff'));

CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_email_lower
  ON public.profiles (lower(email))
  WHERE email <> '';

-- 2) Dedicated staff_profiles table for admin/staff metadata & suspension tracking
CREATE TABLE IF NOT EXISTS public.staff_profiles (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  employee_code text UNIQUE,
  department text,
  job_title text,
  notes text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended')),
  deactivated_at timestamptz,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_staff_profiles_status
  ON public.staff_profiles (status);

DROP TRIGGER IF EXISTS trg_staff_profiles_updated_at ON public.staff_profiles;
CREATE TRIGGER trg_staff_profiles_updated_at
  BEFORE UPDATE ON public.staff_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.staff_profiles ENABLE ROW LEVEL SECURITY;

-- Backfill account_type = 'staff' for any existing active admin_user_roles holders
UPDATE public.profiles p
SET account_type = 'staff'
WHERE EXISTS (
  SELECT 1
  FROM public.admin_user_roles aur
  WHERE aur.user_id = p.id
    AND aur.is_active = true
)
AND p.account_type <> 'staff';

-- 3) Normalize Auth-to-Profile sync trigger for new users
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, avatar_url, account_type, is_active)
  VALUES (
    NEW.id,
    lower(COALESCE(NEW.email, '')),
    NULLIF(trim(COALESCE(NEW.raw_user_meta_data ->> 'full_name', '')), ''),
    NULLIF(trim(COALESCE(NEW.raw_user_meta_data ->> 'avatar_url', '')), ''),
    'customer',
    true
  )
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        updated_at = now();
  RETURN NEW;
END;
$$;

-- 4) Update RBAC helper functions to respect optional staff_profiles status
CREATE OR REPLACE FUNCTION public.is_active_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_user_roles aur
    JOIN public.admin_roles ar ON ar.id = aur.role_id
    JOIN public.profiles p ON p.id = aur.user_id
    LEFT JOIN public.staff_profiles sp ON sp.user_id = p.id
    WHERE aur.user_id = auth.uid()
      AND aur.is_active = true
      AND ar.is_active = true
      AND p.is_active = true
      AND (sp.user_id IS NULL OR sp.status = 'active')
  );
$$;

CREATE OR REPLACE FUNCTION public.has_admin_permission(p_permission_code text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_user_roles aur
    JOIN public.admin_roles ar ON ar.id = aur.role_id
    JOIN public.profiles p ON p.id = aur.user_id
    LEFT JOIN public.staff_profiles sp ON sp.user_id = p.id
    LEFT JOIN public.admin_role_permissions arp ON arp.role_id = ar.id
    LEFT JOIN public.admin_permissions ap ON ap.id = arp.permission_id
    WHERE aur.user_id = auth.uid()
      AND aur.is_active = true
      AND ar.is_active = true
      AND p.is_active = true
      AND (sp.user_id IS NULL OR sp.status = 'active')
      AND (ar.code = 'owner' OR ap.code = p_permission_code)
  );
$$;

-- 5) Update bootstrap_first_owner to mark profile as staff & seed Executive staff_profile
CREATE OR REPLACE FUNCTION public.bootstrap_first_owner()
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid uuid;
  v_email text;
  v_owner_role_id uuid;
  v_existing_owner_count integer;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to bootstrap owner.';
  END IF;

  LOCK TABLE public.admin_user_roles IN SHARE ROW EXCLUSIVE MODE;

  SELECT id INTO v_owner_role_id FROM public.admin_roles WHERE code = 'owner' LIMIT 1;
  IF v_owner_role_id IS NULL THEN
    RAISE EXCEPTION 'Owner role is not seeded.';
  END IF;

  SELECT count(*) INTO v_existing_owner_count
  FROM public.admin_user_roles
  WHERE role_id = v_owner_role_id AND is_active = true;

  IF v_existing_owner_count > 0 THEN
    RAISE EXCEPTION 'Owner account is already initialized. Ask an existing owner to assign roles.';
  END IF;

  SELECT lower(COALESCE(email, '')) INTO v_email FROM auth.users WHERE id = v_uid;

  INSERT INTO public.profiles (id, email, account_type, is_active)
  VALUES (v_uid, COALESCE(v_email, ''), 'staff', true)
  ON CONFLICT (id) DO UPDATE
    SET account_type = 'staff',
        is_active = true,
        updated_at = now();

  INSERT INTO public.staff_profiles (user_id, department, job_title, status)
  VALUES (v_uid, 'Executive', 'Store Owner', 'active')
  ON CONFLICT (user_id) DO UPDATE
    SET status = 'active',
        deactivated_at = NULL,
        updated_at = now();

  INSERT INTO public.admin_user_roles (user_id, role_id, assigned_by, is_active)
  VALUES (v_uid, v_owner_role_id, v_uid, true)
  ON CONFLICT (user_id, role_id) DO UPDATE SET is_active = true, updated_at = now();

  INSERT INTO public.activity_logs (actor_id, actor_email, action, entity_type, entity_id, metadata)
  VALUES (v_uid, v_email, 'owner.bootstrap', 'admin_user_roles', v_uid::text, jsonb_build_object('role', 'owner'));

  RETURN v_uid;
END;
$$;

-- 6) Non-recursive self-update guard & unified user context RPC
CREATE OR REPLACE FUNCTION public.can_update_own_profile_safely(
  p_user_id uuid,
  p_account_type text,
  p_is_active boolean
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.id = p_user_id
      AND p.account_type = p_account_type
      AND p.is_active = p_is_active
  );
$$;

CREATE OR REPLACE FUNCTION public.get_my_user_context()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'profile', (
      SELECT jsonb_build_object(
        'id', p.id,
        'email', p.email,
        'full_name', p.full_name,
        'phone', p.phone,
        'avatar_url', p.avatar_url,
        'account_type', p.account_type,
        'is_active', p.is_active,
        'created_at', p.created_at,
        'updated_at', p.updated_at
      )
      FROM public.profiles p
      WHERE p.id = auth.uid()
    ),
    'staff_profile', (
      SELECT jsonb_build_object(
        'user_id', sp.user_id,
        'employee_code', sp.employee_code,
        'department', sp.department,
        'job_title', sp.job_title,
        'status', sp.status,
        'deactivated_at', sp.deactivated_at
      )
      FROM public.staff_profiles sp
      WHERE sp.user_id = auth.uid()
    ),
    'customer_profile', (
      SELECT jsonb_build_object(
        'id', c.id,
        'full_name', c.full_name,
        'email', c.email,
        'phone', c.phone,
        'is_guest', c.is_guest,
        'is_active', c.is_active
      )
      FROM public.customers c
      WHERE c.auth_user_id = auth.uid()
      LIMIT 1
    ),
    'roles', CASE WHEN public.is_active_admin() THEN COALESCE((
      SELECT jsonb_agg(DISTINCT jsonb_build_object('id', ar.id, 'code', ar.code, 'name', ar.name))
      FROM public.admin_user_roles aur
      JOIN public.admin_roles ar ON ar.id = aur.role_id
      WHERE aur.user_id = auth.uid()
        AND aur.is_active = true
        AND ar.is_active = true
    ), '[]'::jsonb) ELSE '[]'::jsonb END,
    'permissions', CASE WHEN public.is_active_admin() THEN COALESCE((
      SELECT jsonb_agg(DISTINCT ap.code)
      FROM public.admin_user_roles aur
      JOIN public.admin_roles ar ON ar.id = aur.role_id
      LEFT JOIN public.admin_role_permissions arp ON arp.role_id = ar.id
      JOIN public.admin_permissions ap ON (ar.code = 'owner' OR ap.id = arp.permission_id)
      WHERE aur.user_id = auth.uid()
        AND aur.is_active = true
        AND ar.is_active = true
    ), '[]'::jsonb) ELSE '[]'::jsonb END,
    'is_active_admin', public.is_active_admin()
  );
$$;

REVOKE ALL ON FUNCTION public.can_update_own_profile_safely(uuid, text, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_my_user_context() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_update_own_profile_safely(uuid, text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_user_context() TO authenticated;

-- 7) Hardened profiles self-update RLS & staff_profiles RLS
DROP POLICY IF EXISTS profiles_update_self_or_admin ON public.profiles;
CREATE POLICY profiles_update_self_or_admin ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid() OR public.has_admin_permission('roles.write'))
  WITH CHECK (
    public.can_update_own_profile_safely(id, account_type, is_active)
    OR public.has_admin_permission('roles.write')
  );

DROP POLICY IF EXISTS staff_profiles_select ON public.staff_profiles;
CREATE POLICY staff_profiles_select ON public.staff_profiles
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_admin_permission('roles.read'));

DROP POLICY IF EXISTS staff_profiles_write ON public.staff_profiles;
CREATE POLICY staff_profiles_write ON public.staff_profiles
  FOR ALL TO authenticated
  USING (public.has_admin_permission('roles.write'))
  WITH CHECK (public.has_admin_permission('roles.write'));


-- ============================================================================
-- 29D. PHASE 3 CUSTOMER STOREFRONT (TABLES, RLS, PUBLIC CATALOG & CHECKOUT RPC)
-- ============================================================================

-- 1) Customer Storefront Tables (8 tables -> 45 total public tables)
CREATE TABLE IF NOT EXISTS public.carts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id uuid UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  guest_token text UNIQUE,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'converted', 'abandoned')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (auth_user_id IS NOT NULL OR guest_token IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS public.cart_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cart_id uuid NOT NULL REFERENCES public.carts(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  variant_id uuid REFERENCES public.product_variants(id) ON DELETE CASCADE,
  quantity integer NOT NULL CHECK (quantity > 0 AND quantity <= 50),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_cart_items_product_only
  ON public.cart_items (cart_id, product_id)
  WHERE variant_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_cart_items_variant
  ON public.cart_items (cart_id, product_id, variant_id)
  WHERE variant_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.wishlists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.wishlist_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wishlist_id uuid NOT NULL REFERENCES public.wishlists(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  variant_id uuid REFERENCES public.product_variants(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (wishlist_id, product_id)
);

CREATE TABLE IF NOT EXISTS public.reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  auth_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  reviewer_name text NOT NULL CHECK (char_length(trim(reviewer_name)) > 0),
  rating integer NOT NULL CHECK (rating >= 1 AND rating <= 5),
  title text,
  body text NOT NULL CHECK (char_length(trim(body)) >= 5),
  is_verified_purchase boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('pending', 'published', 'hidden')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_reviews_one_per_user_product
  ON public.reviews (product_id, auth_user_id)
  WHERE auth_user_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.coupon_redemptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  coupon_id uuid NOT NULL REFERENCES public.coupons(id) ON DELETE RESTRICT,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  customer_id uuid REFERENCES public.customers(id) ON DELETE RESTRICT,
  discount_paise bigint NOT NULL CHECK (discount_paise >= 0),
  redeemed_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.customer_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  title text NOT NULL,
  message text NOT NULL,
  entity_type text,
  entity_id text,
  is_read boolean NOT NULL DEFAULT false,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.support_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  auth_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  email text NOT NULL CHECK (char_length(trim(email)) > 2),
  phone text,
  order_number text,
  subject text NOT NULL CHECK (char_length(trim(subject)) > 0),
  message text NOT NULL CHECK (char_length(trim(message)) >= 5),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_carts_guest_token ON public.carts(guest_token) WHERE guest_token IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_cart_items_cart ON public.cart_items(cart_id);
CREATE INDEX IF NOT EXISTS idx_wishlist_items_wishlist ON public.wishlist_items(wishlist_id);
CREATE INDEX IF NOT EXISTS idx_reviews_product_status ON public.reviews(product_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_coupon ON public.coupon_redemptions(coupon_id, customer_id);
CREATE INDEX IF NOT EXISTS idx_customer_notifications_user ON public.customer_notifications(auth_user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_requests_status ON public.support_requests(status, created_at DESC);

DO $$ DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'carts', 'cart_items', 'wishlists', 'reviews', 'support_requests'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', t, t);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();',
      t, t
    );
  END LOOP;
END $$;

ALTER TABLE public.carts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wishlists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wishlist_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupon_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_requests ENABLE ROW LEVEL SECURITY;

-- 2) Safe Helper Functions for Customer Identity & Public Storefront Data
CREATE OR REPLACE FUNCTION public.current_customer_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT c.id
  FROM public.customers c
  WHERE c.auth_user_id = auth.uid()
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.ensure_my_customer_record(
  p_full_name text DEFAULT NULL,
  p_email text DEFAULT NULL,
  p_phone text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_customer_id uuid;
  v_prof public.profiles%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT id INTO v_customer_id FROM public.customers WHERE auth_user_id = v_uid LIMIT 1;
  IF v_customer_id IS NOT NULL THEN
    RETURN v_customer_id;
  END IF;

  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid;

  INSERT INTO public.customers (auth_user_id, full_name, email, phone, is_guest, is_active)
  VALUES (
    v_uid,
    COALESCE(NULLIF(trim(COALESCE(p_full_name, '')), ''), NULLIF(trim(COALESCE(v_prof.full_name, '')), ''), split_part(COALESCE(v_prof.email, 'AURA Customer'), '@', 1)),
    COALESCE(NULLIF(lower(trim(COALESCE(p_email, ''))), ''), NULLIF(v_prof.email, '')),
    COALESCE(NULLIF(trim(COALESCE(p_phone, '')), ''), NULLIF(v_prof.phone, '')),
    false,
    true
  )
  RETURNING id INTO v_customer_id;

  RETURN v_customer_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_public_storefront_config()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'store', (
      SELECT jsonb_build_object(
        'store_name', s.store_name,
        'tagline', s.tagline,
        'business_description', s.business_description,
        'logo_path', s.logo_path,
        'business_city', s.business_city,
        'business_state', s.business_state,
        'business_country', s.business_country,
        'business_address', s.business_address,
        'support_email', s.support_email,
        'support_phone', s.support_phone,
        'support_hours', s.support_hours,
        'currency_code', s.currency_code,
        'locale', s.locale,
        'tax_registration_status', s.tax_registration_status,
        'gstin', CASE WHEN s.tax_registration_status = 'registered' THEN s.gstin ELSE NULL END,
        'shipping_policy_note', s.shipping_policy_note,
        'return_policy_note', s.return_policy_note,
        'privacy_policy_note', s.privacy_policy_note,
        'terms_note', s.terms_note
      )
      FROM public.store_settings s
      WHERE s.singleton_key = 'default'
      LIMIT 1
    ),
    'shipping', (
      SELECT jsonb_build_object(
        'delivery_model', sh.delivery_model,
        'pricing_model', sh.pricing_model,
        'courier_provider', sh.courier_provider,
        'fixed_fee_paise', sh.fixed_fee_paise,
        'free_shipping_threshold_paise', sh.free_shipping_threshold_paise,
        'currency_code', sh.currency_code,
        'is_active', sh.is_active
      )
      FROM public.shipping_settings sh
      WHERE sh.singleton_key = 'default'
      LIMIT 1
    )
  );
$$;

CREATE OR REPLACE FUNCTION public.get_storefront_catalog()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'categories', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', c.id,
          'parent_id', c.parent_id,
          'name', c.name,
          'slug', c.slug,
          'description', c.description,
          'image_path', c.image_path,
          'display_order', c.display_order
        )
        ORDER BY c.display_order ASC, c.name ASC
      )
      FROM public.categories c
      WHERE c.is_active = true
    ), '[]'::jsonb),
    'banners', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', b.id,
          'title', b.title,
          'subtitle', b.subtitle,
          'desktop_image_path', b.desktop_image_path,
          'mobile_image_path', b.mobile_image_path,
          'alt_text', b.alt_text,
          'link_target', b.link_target,
          'display_order', b.display_order
        )
        ORDER BY b.display_order ASC, b.created_at DESC
      )
      FROM public.banners b
      WHERE b.status = 'active'
        AND (b.starts_at IS NULL OR b.starts_at <= now())
        AND (b.ends_at IS NULL OR b.ends_at >= now())
    ), '[]'::jsonb),
    'products', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', p.id,
          'category_id', p.category_id,
          'tax_category_id', p.tax_category_id,
          'name', p.name,
          'slug', p.slug,
          'sku', p.sku,
          'product_type', p.product_type,
          'short_description', p.short_description,
          'description', p.description,
          'mrp_paise', p.mrp_paise,
          'selling_price_paise', p.selling_price_paise,
          'currency_code', p.currency_code,
          'has_variants', p.has_variants,
          'is_featured', p.is_featured,
          'created_at', p.created_at,
          'attributes', COALESCE((
            SELECT jsonb_agg(
              jsonb_build_object(
                'id', pa.id,
                'attr_key', pa.attr_key,
                'attr_value', pa.attr_value,
                'display_order', pa.display_order
              )
              ORDER BY pa.display_order ASC
            )
            FROM public.product_attributes pa
            WHERE pa.product_id = p.id
          ), '[]'::jsonb),
          'images', COALESCE((
            SELECT jsonb_agg(
              jsonb_build_object(
                'id', pi.id,
                'variant_id', pi.variant_id,
                'storage_path', pi.storage_path,
                'alt_text', pi.alt_text,
                'display_order', pi.display_order,
                'is_primary', pi.is_primary
              )
              ORDER BY pi.is_primary DESC, pi.display_order ASC, pi.created_at ASC
            )
            FROM public.product_images pi
            WHERE pi.product_id = p.id
          ), '[]'::jsonb),
          'variants', COALESCE((
            SELECT jsonb_agg(
              jsonb_build_object(
                'id', pv.id,
                'sku', pv.sku,
                'title', pv.title,
                'option_signature', pv.option_signature,
                'mrp_paise', pv.mrp_paise,
                'selling_price_paise', pv.selling_price_paise,
                'available_qty', COALESCE((
                  SELECT inv.available_qty
                  FROM public.inventory inv
                  WHERE inv.variant_id = pv.id
                  LIMIT 1
                ), 0),
                'low_stock_threshold', COALESCE((
                  SELECT inv.low_stock_threshold
                  FROM public.inventory inv
                  WHERE inv.variant_id = pv.id
                  LIMIT 1
                ), 5),
                'options', COALESCE((
                  SELECT jsonb_agg(
                    jsonb_build_object(
                      'option_type_code', pot.code,
                      'option_type_name', pot.name,
                      'value', pov.value,
                      'normalized_value', pov.normalized_value
                    )
                    ORDER BY pot.display_order ASC
                  )
                  FROM public.product_variant_option_values pvov
                  JOIN public.product_option_values pov ON pov.id = pvov.option_value_id
                  JOIN public.product_option_types pot ON pot.id = pov.option_type_id
                  WHERE pvov.variant_id = pv.id
                ), '[]'::jsonb)
              )
              ORDER BY pv.created_at ASC
            )
            FROM public.product_variants pv
            WHERE pv.product_id = p.id AND pv.is_active = true
          ), '[]'::jsonb),
          'stock', (
            SELECT jsonb_build_object(
              'available_qty', COALESCE(
                CASE WHEN p.has_variants THEN (
                  SELECT COALESCE(SUM(inv.available_qty), 0)
                  FROM public.inventory inv
                  JOIN public.product_variants pv2 ON pv2.id = inv.variant_id
                  WHERE pv2.product_id = p.id AND pv2.is_active = true
                ) ELSE (
                  SELECT inv.available_qty
                  FROM public.inventory inv
                  WHERE inv.product_id = p.id AND inv.variant_id IS NULL
                  LIMIT 1
                ) END,
                0
              ),
              'low_stock_threshold', COALESCE((
                SELECT inv.low_stock_threshold
                FROM public.inventory inv
                WHERE inv.product_id = p.id AND inv.variant_id IS NULL
                LIMIT 1
              ), 5)
            )
          ),
          'rating_summary', (
            SELECT jsonb_build_object(
              'average_rating', COALESCE(ROUND(AVG(r.rating)::numeric, 1), 0),
              'review_count', COUNT(r.id)
            )
            FROM public.reviews r
            WHERE r.product_id = p.id AND r.status = 'published'
          )
        )
        ORDER BY p.is_featured DESC, p.created_at DESC
      )
      FROM public.products p
      JOIN public.categories cat ON cat.id = p.category_id
      WHERE p.status = 'active' AND cat.is_active = true
    ), '[]'::jsonb)
  );
$$;

CREATE OR REPLACE FUNCTION public.get_public_coupons()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', c.id,
      'code', c.code,
      'description', c.description,
      'discount_type', c.discount_type,
      'discount_value', c.discount_value,
      'max_discount_paise', c.max_discount_paise,
      'min_order_paise', c.min_order_paise,
      'starts_at', c.starts_at,
      'ends_at', c.ends_at
    )
    ORDER BY c.created_at DESC
  ), '[]'::jsonb)
  FROM public.coupons c
  WHERE c.is_active = true
    AND (c.starts_at IS NULL OR c.starts_at <= now())
    AND (c.ends_at IS NULL OR c.ends_at >= now())
    AND (c.usage_limit_total IS NULL OR c.usage_count < c.usage_limit_total);
$$;

CREATE OR REPLACE FUNCTION public.get_published_reviews(p_product_id uuid DEFAULT NULL, p_limit integer DEFAULT 20)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(jsonb_agg(row_data), '[]'::jsonb)
  FROM (
    SELECT jsonb_build_object(
      'id', r.id,
      'product_id', r.product_id,
      'product_name', p.name,
      'product_slug', p.slug,
      'reviewer_name', r.reviewer_name,
      'rating', r.rating,
      'title', r.title,
      'body', r.body,
      'is_verified_purchase', r.is_verified_purchase,
      'created_at', r.created_at
    ) AS row_data
    FROM public.reviews r
    JOIN public.products p ON p.id = r.product_id
    WHERE r.status = 'published'
      AND p.status = 'active'
      AND (p_product_id IS NULL OR r.product_id = p_product_id)
    ORDER BY r.created_at DESC
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 20), 1), 100)
  ) sub;
$$;

CREATE OR REPLACE FUNCTION public.get_confirmed_tax_rates()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'tax_category_id', tr.tax_category_id,
      'category_code', tc.code,
      'category_name', tc.name,
      'cgst_bps', tr.cgst_bps,
      'sgst_bps', tr.sgst_bps,
      'igst_bps', tr.igst_bps
    )
  ), '[]'::jsonb)
  FROM public.tax_rates tr
  JOIN public.tax_categories tc ON tc.id = tr.tax_category_id
  WHERE tr.is_active = true
    AND tr.is_confirmed = true
    AND tc.is_active = true
    AND tr.effective_from <= CURRENT_DATE
    AND (tr.effective_to IS NULL OR tr.effective_to >= CURRENT_DATE);
$$;

CREATE OR REPLACE FUNCTION public.validate_coupon_for_checkout(
  p_coupon_code text,
  p_customer_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_coupon public.coupons%ROWTYPE;
  v_customer_uses integer := 0;
  v_prod_ids uuid[];
  v_cat_ids uuid[];
BEGIN
  IF char_length(trim(COALESCE(p_coupon_code, ''))) = 0 THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_coupon
  FROM public.coupons
  WHERE code = upper(trim(p_coupon_code))
  LIMIT 1;

  IF NOT FOUND OR NOT v_coupon.is_active THEN
    RAISE EXCEPTION 'Coupon code is invalid or inactive.';
  END IF;
  IF v_coupon.starts_at IS NOT NULL AND v_coupon.starts_at > now() THEN
    RAISE EXCEPTION 'Coupon code is not active yet.';
  END IF;
  IF v_coupon.ends_at IS NOT NULL AND v_coupon.ends_at < now() THEN
    RAISE EXCEPTION 'Coupon code has expired.';
  END IF;
  IF v_coupon.usage_limit_total IS NOT NULL AND v_coupon.usage_count >= v_coupon.usage_limit_total THEN
    RAISE EXCEPTION 'Coupon usage limit has been reached.';
  END IF;

  IF p_customer_id IS NOT NULL AND v_coupon.usage_limit_per_customer IS NOT NULL THEN
    SELECT count(*) INTO v_customer_uses
    FROM public.coupon_redemptions
    WHERE coupon_id = v_coupon.id AND customer_id = p_customer_id;
    IF v_customer_uses >= v_coupon.usage_limit_per_customer THEN
      RAISE EXCEPTION 'You have already reached the usage limit for this coupon.';
    END IF;
  END IF;

  SELECT array_agg(product_id) INTO v_prod_ids
  FROM public.coupon_product_eligibility WHERE coupon_id = v_coupon.id;

  SELECT array_agg(category_id) INTO v_cat_ids
  FROM public.coupon_category_eligibility WHERE coupon_id = v_coupon.id;

  RETURN jsonb_build_object(
    'id', v_coupon.id,
    'code', v_coupon.code,
    'discount_type', v_coupon.discount_type,
    'discount_value', v_coupon.discount_value,
    'max_discount_paise', v_coupon.max_discount_paise,
    'min_order_paise', v_coupon.min_order_paise,
    'eligible_product_ids', COALESCE(to_jsonb(v_prod_ids), '[]'::jsonb),
    'eligible_category_ids', COALESCE(to_jsonb(v_cat_ids), '[]'::jsonb)
  );
END;
$$;

-- Server/Storefront Cart Management RPC (works securely for both authenticated users and guest_token)
CREATE OR REPLACE FUNCTION public.manage_storefront_cart(
  p_action text,
  p_guest_token text DEFAULT NULL,
  p_product_id uuid DEFAULT NULL,
  p_variant_id uuid DEFAULT NULL,
  p_quantity integer DEFAULT 1,
  p_items jsonb DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_cart_id uuid;
  v_guest_cart_id uuid;
  v_cust_id uuid;
  v_item jsonb;
BEGIN
  IF v_uid IS NULL AND char_length(trim(COALESCE(p_guest_token, ''))) < 8 THEN
    RAISE EXCEPTION 'Valid guest token or authenticated session required.';
  END IF;

  IF v_uid IS NOT NULL THEN
    SELECT id INTO v_cust_id FROM public.customers WHERE auth_user_id = v_uid LIMIT 1;
    SELECT id INTO v_cart_id FROM public.carts WHERE auth_user_id = v_uid AND status = 'active' LIMIT 1;
    IF v_cart_id IS NULL THEN
      INSERT INTO public.carts (auth_user_id, customer_id, status)
      VALUES (v_uid, v_cust_id, 'active')
      RETURNING id INTO v_cart_id;
    END IF;
  ELSE
    SELECT id INTO v_cart_id FROM public.carts WHERE guest_token = trim(p_guest_token) AND status = 'active' LIMIT 1;
    IF v_cart_id IS NULL THEN
      INSERT INTO public.carts (guest_token, status)
      VALUES (trim(p_guest_token), 'active')
      RETURNING id INTO v_cart_id;
    END IF;
  END IF;

  IF p_action = 'upsert' THEN
    IF p_product_id IS NULL OR COALESCE(p_quantity, 0) < 1 OR p_quantity > 50 THEN
      RAISE EXCEPTION 'Valid product_id and quantity (1..50) required.';
    END IF;
    IF p_variant_id IS NULL THEN
      INSERT INTO public.cart_items (cart_id, product_id, variant_id, quantity)
      VALUES (v_cart_id, p_product_id, NULL, p_quantity)
      ON CONFLICT (cart_id, product_id) WHERE variant_id IS NULL
      DO UPDATE SET quantity = LEAST(EXCLUDED.quantity, 50), updated_at = now();
    ELSE
      INSERT INTO public.cart_items (cart_id, product_id, variant_id, quantity)
      VALUES (v_cart_id, p_product_id, p_variant_id, p_quantity)
      ON CONFLICT (cart_id, product_id, variant_id) WHERE variant_id IS NOT NULL
      DO UPDATE SET quantity = LEAST(EXCLUDED.quantity, 50), updated_at = now();
    END IF;
  ELSIF p_action = 'remove' THEN
    DELETE FROM public.cart_items
    WHERE cart_id = v_cart_id
      AND product_id = p_product_id
      AND ((p_variant_id IS NULL AND variant_id IS NULL) OR variant_id = p_variant_id);
  ELSIF p_action = 'clear' THEN
    DELETE FROM public.cart_items WHERE cart_id = v_cart_id;
  ELSIF p_action = 'merge' AND v_uid IS NOT NULL THEN
    IF char_length(trim(COALESCE(p_guest_token, ''))) >= 8 THEN
      SELECT id INTO v_guest_cart_id
      FROM public.carts
      WHERE guest_token = trim(p_guest_token) AND status = 'active'
      LIMIT 1;
      IF v_guest_cart_id IS NOT NULL AND v_guest_cart_id <> v_cart_id THEN
        FOR v_item IN
          SELECT jsonb_build_object('product_id', ci.product_id, 'variant_id', ci.variant_id, 'quantity', ci.quantity)
          FROM public.cart_items ci
          WHERE ci.cart_id = v_guest_cart_id
        LOOP
          IF (v_item ->> 'variant_id') IS NULL THEN
            INSERT INTO public.cart_items (cart_id, product_id, variant_id, quantity)
            VALUES (v_cart_id, (v_item ->> 'product_id')::uuid, NULL, (v_item ->> 'quantity')::integer)
            ON CONFLICT (cart_id, product_id) WHERE variant_id IS NULL
            DO UPDATE SET quantity = LEAST(public.cart_items.quantity + EXCLUDED.quantity, 50), updated_at = now();
          ELSE
            INSERT INTO public.cart_items (cart_id, product_id, variant_id, quantity)
            VALUES (v_cart_id, (v_item ->> 'product_id')::uuid, (v_item ->> 'variant_id')::uuid, (v_item ->> 'quantity')::integer)
            ON CONFLICT (cart_id, product_id, variant_id) WHERE variant_id IS NOT NULL
            DO UPDATE SET quantity = LEAST(public.cart_items.quantity + EXCLUDED.quantity, 50), updated_at = now();
          END IF;
        END LOOP;
        DELETE FROM public.carts WHERE id = v_guest_cart_id;
      END IF;
    END IF;
    IF p_items IS NOT NULL AND jsonb_typeof(p_items) = 'array' THEN
      FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
      LOOP
        IF NULLIF(v_item ->> 'variant_id', '') IS NULL THEN
          INSERT INTO public.cart_items (cart_id, product_id, variant_id, quantity)
          VALUES (v_cart_id, (v_item ->> 'product_id')::uuid, NULL, LEAST(GREATEST((v_item ->> 'quantity')::integer, 1), 50))
          ON CONFLICT (cart_id, product_id) WHERE variant_id IS NULL
          DO UPDATE SET quantity = LEAST(GREATEST(public.cart_items.quantity, EXCLUDED.quantity), 50), updated_at = now();
        ELSE
          INSERT INTO public.cart_items (cart_id, product_id, variant_id, quantity)
          VALUES (v_cart_id, (v_item ->> 'product_id')::uuid, (v_item ->> 'variant_id')::uuid, LEAST(GREATEST((v_item ->> 'quantity')::integer, 1), 50))
          ON CONFLICT (cart_id, product_id, variant_id) WHERE variant_id IS NOT NULL
          DO UPDATE SET quantity = LEAST(GREATEST(public.cart_items.quantity, EXCLUDED.quantity), 50), updated_at = now();
        END IF;
      END LOOP;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'cart_id', v_cart_id,
    'items', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', ci.id,
          'product_id', ci.product_id,
          'variant_id', ci.variant_id,
          'quantity', ci.quantity,
          'product_name', p.name,
          'product_slug', p.slug,
          'sku', COALESCE(pv.sku, p.sku),
          'variant_title', pv.title,
          'mrp_paise', COALESCE(pv.mrp_paise, p.mrp_paise),
          'selling_price_paise', COALESCE(pv.selling_price_paise, p.selling_price_paise),
          'available_qty', COALESCE(
            CASE WHEN ci.variant_id IS NOT NULL THEN (
              SELECT inv.available_qty FROM public.inventory inv WHERE inv.variant_id = ci.variant_id LIMIT 1
            ) ELSE (
              SELECT inv.available_qty FROM public.inventory inv WHERE inv.product_id = ci.product_id AND inv.variant_id IS NULL LIMIT 1
            ) END, 0
          ),
          'image_path', COALESCE(
            (SELECT pi.storage_path FROM public.product_images pi WHERE pi.product_id = p.id AND pi.variant_id = ci.variant_id ORDER BY pi.is_primary DESC, pi.display_order ASC LIMIT 1),
            (SELECT pi.storage_path FROM public.product_images pi WHERE pi.product_id = p.id ORDER BY pi.is_primary DESC, pi.display_order ASC LIMIT 1)
          )
        )
        ORDER BY ci.created_at ASC
      )
      FROM public.cart_items ci
      JOIN public.products p ON p.id = ci.product_id AND p.status = 'active'
      LEFT JOIN public.product_variants pv ON pv.id = ci.variant_id AND pv.is_active = true
      WHERE ci.cart_id = v_cart_id
    ), '[]'::jsonb)
  );
END;
$$;

-- Guest-safe order tracking lookup
CREATE OR REPLACE FUNCTION public.track_storefront_order(
  p_order_number text,
  p_contact text
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_contact text := lower(trim(COALESCE(p_contact, '')));
BEGIN
  IF char_length(trim(COALESCE(p_order_number, ''))) = 0 OR char_length(v_contact) = 0 THEN
    RAISE EXCEPTION 'Order number and email or phone are required.';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE upper(order_number) = upper(trim(p_order_number))
    AND (
      lower(COALESCE(customer_email_snapshot, '')) = v_contact
      OR (
        char_length(regexp_replace(v_contact, '[^0-9]', '', 'g')) >= 7
        AND regexp_replace(COALESCE(customer_phone_snapshot, ''), '[^0-9]', '', 'g')
            = regexp_replace(v_contact, '[^0-9]', '', 'g')
      )
    )
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'id', v_order.id,
    'order_number', v_order.order_number,
    'order_status', v_order.order_status,
    'payment_status', v_order.payment_status,
    'fulfillment_status', v_order.fulfillment_status,
    'currency_code', v_order.currency_code,
    'subtotal_paise', v_order.subtotal_paise,
    'discount_paise', v_order.discount_paise,
    'shipping_paise', v_order.shipping_paise,
    'tax_paise', v_order.tax_paise,
    'grand_total_paise', v_order.grand_total_paise,
    'coupon_code_snapshot', v_order.coupon_code_snapshot,
    'placed_at', v_order.placed_at,
    'items', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', oi.id,
          'product_id', oi.product_id,
          'variant_id', oi.variant_id,
          'product_name_snapshot', oi.product_name_snapshot,
          'sku_snapshot', oi.sku_snapshot,
          'variant_options_snapshot', oi.variant_options_snapshot,
          'unit_price_paise', oi.unit_price_paise,
          'quantity', oi.quantity,
          'line_total_paise', oi.line_total_paise
        )
      )
      FROM public.order_items oi
      WHERE oi.order_id = v_order.id
    ), '[]'::jsonb),
    'status_history', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', h.id,
          'from_status', h.from_status,
          'to_status', h.to_status,
          'note', h.note,
          'created_at', h.created_at
        )
        ORDER BY h.created_at ASC
      )
      FROM public.order_status_history h
      WHERE h.order_id = v_order.id
    ), '[]'::jsonb),
    'shipments', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', s.id,
          'courier_provider', s.courier_provider,
          'tracking_number', s.tracking_number,
          'status', s.status,
          'shipped_at', s.shipped_at,
          'delivered_at', s.delivered_at
        )
      )
      FROM public.shipments s
      WHERE s.order_id = v_order.id
    ), '[]'::jsonb)
  );
END;
$$;

-- Public & authenticated support submission RPC
CREATE OR REPLACE FUNCTION public.submit_support_request(
  p_name text,
  p_email text,
  p_subject text,
  p_message text,
  p_phone text DEFAULT NULL,
  p_order_number text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_cust_id uuid;
  v_id uuid;
BEGIN
  IF v_uid IS NOT NULL THEN
    SELECT id INTO v_cust_id FROM public.customers WHERE auth_user_id = v_uid LIMIT 1;
  END IF;

  INSERT INTO public.support_requests (
    customer_id, auth_user_id, name, email, phone, order_number, subject, message, status
  ) VALUES (
    v_cust_id,
    v_uid,
    trim(p_name),
    lower(trim(p_email)),
    NULLIF(trim(COALESCE(p_phone, '')), ''),
    NULLIF(trim(COALESCE(p_order_number, '')), ''),
    trim(p_subject),
    trim(p_message),
    'open'
  )
  RETURNING id INTO v_id;

  INSERT INTO public.admin_notifications (
    event_type, title, message, entity_type, entity_id
  ) VALUES (
    'support.created',
    'New Customer Support Request',
    format('%s submitted "%s"', trim(p_name), trim(p_subject)),
    'support_requests',
    v_id
  );

  RETURN v_id;
END;
$$;

-- Atomic, transaction-safe checkout order placement RPC (pre-computes tax before inserting order)
CREATE OR REPLACE FUNCTION public.place_customer_order(
  p_items jsonb,
  p_customer_name text,
  p_customer_email text,
  p_customer_phone text,
  p_shipping_address jsonb,
  p_billing_address jsonb DEFAULT NULL,
  p_coupon_code text DEFAULT NULL,
  p_payment_preference text DEFAULT 'payment_pending',
  p_guest_token text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_customer_id uuid;
  v_store public.store_settings%ROWTYPE;
  v_shipping public.shipping_settings%ROWTYPE;
  v_item jsonb;
  v_product public.products%ROWTYPE;
  v_variant public.product_variants%ROWTYPE;
  v_inv public.inventory%ROWTYPE;
  v_qty integer;
  v_unit_mrp bigint;
  v_unit_price bigint;
  v_line_subtotal bigint;
  v_subtotal bigint := 0;
  v_eligible_subtotal bigint := 0;
  v_discount_total bigint := 0;
  v_shipping_paise bigint := 0;
  v_tax_total bigint := 0;
  v_grand_total bigint := 0;
  v_coupon public.coupons%ROWTYPE;
  v_has_coupon boolean := false;
  v_prod_elig_count integer := 0;
  v_cat_elig_count integer := 0;
  v_customer_uses integer := 0;
  v_order_id uuid;
  v_order_number text;
  v_payment_status public.payment_status_enum := 'pending';
  v_ship_state text := lower(trim(COALESCE(p_shipping_address ->> 'state', '')));
  v_store_state text;
  v_is_intrastate boolean;
  v_tax_cat public.tax_categories%ROWTYPE;
  v_tax_rate public.tax_rates%ROWTYPE;
  v_cgst_bps integer;
  v_sgst_bps integer;
  v_igst_bps integer;
  v_cgst_paise bigint := 0;
  v_sgst_paise bigint := 0;
  v_igst_paise bigint := 0;
  v_line_discount bigint := 0;
  v_remaining_discount bigint := 0;
  v_line_taxable bigint := 0;
  v_variant_opts jsonb;
  v_raw_items jsonb := '[]'::jsonb;
  v_final_items jsonb := '[]'::jsonb;
  v_buf_item jsonb;
  v_idx integer := 0;
  v_item_count integer;
BEGIN
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'At least one item is required to place an order.';
  END IF;

  IF char_length(trim(COALESCE(p_customer_name, ''))) = 0
     OR char_length(trim(COALESCE(p_customer_email, ''))) = 0
     OR char_length(trim(COALESCE(p_customer_phone, ''))) = 0 THEN
    RAISE EXCEPTION 'Customer name, email, and phone are required.';
  END IF;

  SELECT * INTO v_store FROM public.store_settings WHERE singleton_key = 'default' LIMIT 1;
  SELECT * INTO v_shipping FROM public.shipping_settings WHERE singleton_key = 'default' LIMIT 1;
  v_store_state := lower(trim(COALESCE(v_store.business_state, 'Karnataka')));
  v_is_intrastate := (v_ship_state <> '' AND v_ship_state = v_store_state);

  IF v_uid IS NOT NULL THEN
    v_customer_id := public.ensure_my_customer_record(p_customer_name, p_customer_email, p_customer_phone);
  ELSE
    INSERT INTO public.customers (auth_user_id, full_name, email, phone, is_guest, is_active)
    VALUES (NULL, trim(p_customer_name), lower(trim(p_customer_email)), trim(p_customer_phone), true, true)
    RETURNING id INTO v_customer_id;
  END IF;

  IF char_length(trim(COALESCE(p_coupon_code, ''))) > 0 THEN
    SELECT * INTO v_coupon
    FROM public.coupons
    WHERE code = upper(trim(p_coupon_code))
    FOR UPDATE;

    IF NOT FOUND OR NOT v_coupon.is_active THEN
      RAISE EXCEPTION 'Coupon code is invalid or inactive.';
    END IF;
    IF v_coupon.starts_at IS NOT NULL AND v_coupon.starts_at > now() THEN
      RAISE EXCEPTION 'Coupon code is not active yet.';
    END IF;
    IF v_coupon.ends_at IS NOT NULL AND v_coupon.ends_at < now() THEN
      RAISE EXCEPTION 'Coupon code has expired.';
    END IF;
    IF v_coupon.usage_limit_total IS NOT NULL AND v_coupon.usage_count >= v_coupon.usage_limit_total THEN
      RAISE EXCEPTION 'Coupon usage limit reached.';
    END IF;
    IF v_coupon.usage_limit_per_customer IS NOT NULL THEN
      SELECT count(*) INTO v_customer_uses
      FROM public.coupon_redemptions
      WHERE coupon_id = v_coupon.id AND customer_id = v_customer_id;
      IF v_customer_uses >= v_coupon.usage_limit_per_customer THEN
        RAISE EXCEPTION 'Coupon per-customer limit reached.';
      END IF;
    END IF;

    SELECT count(*) INTO v_prod_elig_count FROM public.coupon_product_eligibility WHERE coupon_id = v_coupon.id;
    SELECT count(*) INTO v_cat_elig_count FROM public.coupon_category_eligibility WHERE coupon_id = v_coupon.id;
    v_has_coupon := true;
  END IF;

  -- Pass 1: Lock inventory & verify stock/prices
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := COALESCE((v_item ->> 'quantity')::integer, 0);
    IF v_qty <= 0 OR v_qty > 50 THEN
      RAISE EXCEPTION 'Invalid item quantity.';
    END IF;

    SELECT * INTO v_product
    FROM public.products
    WHERE id = (v_item ->> 'product_id')::uuid AND status = 'active';
    IF NOT FOUND THEN
      RAISE EXCEPTION 'One or more selected products are no longer available.';
    END IF;

    IF v_product.has_variants AND NULLIF(v_item ->> 'variant_id', '') IS NULL THEN
      RAISE EXCEPTION 'Please select a variant for %.', v_product.name;
    END IF;

    IF NULLIF(v_item ->> 'variant_id', '') IS NOT NULL THEN
      SELECT * INTO v_variant
      FROM public.product_variants
      WHERE id = (v_item ->> 'variant_id')::uuid
        AND product_id = v_product.id
        AND is_active = true;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Selected variant for % is unavailable.', v_product.name;
      END IF;

      SELECT * INTO v_inv
      FROM public.inventory
      WHERE variant_id = v_variant.id
      FOR UPDATE;

      IF NOT FOUND OR v_inv.available_qty < v_qty THEN
        RAISE EXCEPTION 'Insufficient stock for % (%).', v_product.name, v_variant.title;
      END IF;

      v_unit_mrp := v_variant.mrp_paise;
      v_unit_price := v_variant.selling_price_paise;

      SELECT COALESCE(jsonb_object_agg(pot.code, pov.value), '{}'::jsonb)
      INTO v_variant_opts
      FROM public.product_variant_option_values pvov
      JOIN public.product_option_values pov ON pov.id = pvov.option_value_id
      JOIN public.product_option_types pot ON pot.id = pov.option_type_id
      WHERE pvov.variant_id = v_variant.id;
    ELSE
      SELECT * INTO v_inv
      FROM public.inventory
      WHERE product_id = v_product.id AND variant_id IS NULL
      FOR UPDATE;

      IF NOT FOUND OR v_inv.available_qty < v_qty THEN
        RAISE EXCEPTION 'Insufficient stock for %.', v_product.name;
      END IF;

      v_unit_mrp := v_product.mrp_paise;
      v_unit_price := v_product.selling_price_paise;
      v_variant_opts := NULL;
    END IF;

    v_line_subtotal := v_unit_price * v_qty;
    v_subtotal := v_subtotal + v_line_subtotal;

    IF v_has_coupon THEN
      IF (v_prod_elig_count = 0 AND v_cat_elig_count = 0)
         OR EXISTS (SELECT 1 FROM public.coupon_product_eligibility WHERE coupon_id = v_coupon.id AND product_id = v_product.id)
         OR EXISTS (SELECT 1 FROM public.coupon_category_eligibility WHERE coupon_id = v_coupon.id AND category_id = v_product.category_id) THEN
        v_eligible_subtotal := v_eligible_subtotal + v_line_subtotal;
      END IF;
    END IF;

    v_raw_items := v_raw_items || jsonb_build_object(
      'product_id', v_product.id,
      'tax_category_id', v_product.tax_category_id,
      'variant_id', CASE WHEN NULLIF(v_item ->> 'variant_id', '') IS NOT NULL THEN v_variant.id ELSE NULL END,
      'inventory_id', v_inv.id,
      'inv_on_hand', v_inv.on_hand_qty,
      'product_name', v_product.name,
      'sku', CASE WHEN NULLIF(v_item ->> 'variant_id', '') IS NOT NULL THEN v_variant.sku ELSE v_product.sku END,
      'product_type', v_product.product_type,
      'variant_options', v_variant_opts,
      'unit_mrp_paise', v_unit_mrp,
      'unit_price_paise', v_unit_price,
      'quantity', v_qty,
      'line_subtotal', v_line_subtotal
    );
  END LOOP;

  IF v_has_coupon THEN
    IF v_subtotal < v_coupon.min_order_paise THEN
      RAISE EXCEPTION 'Minimum order amount for coupon % is not met.', v_coupon.code;
    END IF;
    IF v_eligible_subtotal = 0 THEN
      RAISE EXCEPTION 'Coupon % does not apply to the items in your cart.', v_coupon.code;
    END IF;
    IF v_coupon.discount_type = 'percentage' THEN
      v_discount_total := ROUND((v_eligible_subtotal * v_coupon.discount_value) / 100.0);
    ELSE
      v_discount_total := LEAST(v_coupon.discount_value, v_eligible_subtotal);
    END IF;
    IF v_coupon.max_discount_paise IS NOT NULL THEN
      v_discount_total := LEAST(v_discount_total, v_coupon.max_discount_paise);
    END IF;
    v_discount_total := LEAST(v_discount_total, v_subtotal);
  END IF;

  IF v_shipping.is_active AND v_shipping.fixed_fee_paise IS NOT NULL THEN
    IF v_shipping.free_shipping_threshold_paise IS NOT NULL
       AND (v_subtotal - v_discount_total) >= v_shipping.free_shipping_threshold_paise THEN
      v_shipping_paise := 0;
    ELSE
      v_shipping_paise := v_shipping.fixed_fee_paise;
    END IF;
  ELSE
    v_shipping_paise := 0;
  END IF;

  -- Pass 2: Pre-compute per-line discount and confirmed GST before inserting immutable order header
  v_remaining_discount := v_discount_total;
  v_item_count := jsonb_array_length(v_raw_items);

  FOR v_idx IN 0..(v_item_count - 1)
  LOOP
    v_buf_item := v_raw_items -> v_idx;
    v_line_subtotal := (v_buf_item ->> 'line_subtotal')::bigint;

    IF v_discount_total > 0 AND v_subtotal > 0 THEN
      IF v_idx = v_item_count - 1 THEN
        v_line_discount := v_remaining_discount;
      ELSE
        v_line_discount := ROUND((v_line_subtotal::numeric / v_subtotal::numeric) * v_discount_total);
        v_remaining_discount := v_remaining_discount - v_line_discount;
      END IF;
    ELSE
      v_line_discount := 0;
    END IF;

    v_line_taxable := GREATEST(v_line_subtotal - v_line_discount, 0);
    v_cgst_bps := NULL; v_sgst_bps := NULL; v_igst_bps := NULL;
    v_cgst_paise := 0; v_sgst_paise := 0; v_igst_paise := 0;
    v_tax_cat := NULL;

    IF v_store.tax_registration_status = 'registered' AND NULLIF(v_buf_item ->> 'tax_category_id', '') IS NOT NULL THEN
      SELECT * INTO v_tax_cat FROM public.tax_categories WHERE id = (v_buf_item ->> 'tax_category_id')::uuid;
      SELECT * INTO v_tax_rate
      FROM public.tax_rates
      WHERE tax_category_id = (v_buf_item ->> 'tax_category_id')::uuid
        AND is_active = true AND is_confirmed = true
        AND effective_from <= CURRENT_DATE
        AND (effective_to IS NULL OR effective_to >= CURRENT_DATE)
      ORDER BY effective_from DESC
      LIMIT 1;

      IF FOUND THEN
        IF v_is_intrastate THEN
          v_cgst_bps := COALESCE(v_tax_rate.cgst_bps, 0);
          v_sgst_bps := COALESCE(v_tax_rate.sgst_bps, 0);
          v_cgst_paise := ROUND((v_line_taxable * v_cgst_bps) / 10000.0);
          v_sgst_paise := ROUND((v_line_taxable * v_sgst_bps) / 10000.0);
        ELSE
          v_igst_bps := COALESCE(v_tax_rate.igst_bps, COALESCE(v_tax_rate.cgst_bps, 0) + COALESCE(v_tax_rate.sgst_bps, 0));
          v_igst_paise := ROUND((v_line_taxable * v_igst_bps) / 10000.0);
        END IF;
      END IF;
    END IF;

    v_tax_total := v_tax_total + v_cgst_paise + v_sgst_paise + v_igst_paise;

    v_final_items := v_final_items || (v_buf_item || jsonb_build_object(
      'discount_paise', v_line_discount,
      'tax_category_snapshot', v_tax_cat.name,
      'cgst_bps_snapshot', v_cgst_bps,
      'sgst_bps_snapshot', v_sgst_bps,
      'igst_bps_snapshot', v_igst_bps,
      'cgst_paise', v_cgst_paise,
      'sgst_paise', v_sgst_paise,
      'igst_paise', v_igst_paise,
      'line_total_paise', v_line_taxable + v_cgst_paise + v_sgst_paise + v_igst_paise
    ));
  END LOOP;

  v_grand_total := GREATEST(v_subtotal - v_discount_total + v_shipping_paise + v_tax_total, 0);

  IF p_payment_preference = 'cod_pending' THEN
    v_payment_status := 'cod_pending';
  ELSE
    v_payment_status := 'pending';
  END IF;

  v_order_number := 'AUR-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  INSERT INTO public.orders (
    order_number, customer_id, customer_name_snapshot, customer_email_snapshot, customer_phone_snapshot,
    order_status, payment_status, fulfillment_status, currency_code,
    subtotal_paise, discount_paise, shipping_paise, tax_paise, grand_total_paise,
    coupon_code_snapshot, billing_address_snapshot, shipping_address_snapshot
  ) VALUES (
    v_order_number, v_customer_id, trim(p_customer_name), lower(trim(p_customer_email)), trim(p_customer_phone),
    'pending', v_payment_status, 'unfulfilled', COALESCE(v_store.currency_code, 'INR'),
    v_subtotal, v_discount_total, v_shipping_paise, v_tax_total, v_grand_total,
    CASE WHEN v_has_coupon THEN v_coupon.code ELSE NULL END,
    COALESCE(p_billing_address, p_shipping_address),
    p_shipping_address
  )
  RETURNING id INTO v_order_id;

  -- Pass 3: Insert immutable order_items & deduct inventory
  FOR v_idx IN 0..(v_item_count - 1)
  LOOP
    v_buf_item := v_final_items -> v_idx;

    INSERT INTO public.order_items (
      order_id, product_id, variant_id, product_name_snapshot, sku_snapshot,
      product_type_snapshot, variant_options_snapshot, unit_mrp_paise, unit_price_paise,
      quantity, discount_paise, tax_category_snapshot,
      cgst_bps_snapshot, sgst_bps_snapshot, igst_bps_snapshot,
      cgst_paise, sgst_paise, igst_paise, line_total_paise
    ) VALUES (
      v_order_id,
      (v_buf_item ->> 'product_id')::uuid,
      NULLIF(v_buf_item ->> 'variant_id', '')::uuid,
      v_buf_item ->> 'product_name',
      v_buf_item ->> 'sku',
      (v_buf_item ->> 'product_type')::public.product_type_enum,
      v_buf_item -> 'variant_options',
      (v_buf_item ->> 'unit_mrp_paise')::bigint,
      (v_buf_item ->> 'unit_price_paise')::bigint,
      (v_buf_item ->> 'quantity')::integer,
      (v_buf_item ->> 'discount_paise')::bigint,
      NULLIF(v_buf_item ->> 'tax_category_snapshot', ''),
      (v_buf_item ->> 'cgst_bps_snapshot')::integer,
      (v_buf_item ->> 'sgst_bps_snapshot')::integer,
      (v_buf_item ->> 'igst_bps_snapshot')::integer,
      (v_buf_item ->> 'cgst_paise')::bigint,
      (v_buf_item ->> 'sgst_paise')::bigint,
      (v_buf_item ->> 'igst_paise')::bigint,
      (v_buf_item ->> 'line_total_paise')::bigint
    );

    UPDATE public.inventory
    SET on_hand_qty = on_hand_qty - (v_buf_item ->> 'quantity')::integer,
        updated_at = now()
    WHERE id = (v_buf_item ->> 'inventory_id')::uuid;

    INSERT INTO public.inventory_movements (
      inventory_id, movement_type, quantity_delta, balance_before, balance_after,
      reason, reference_type, reference_id, actor_id
    ) VALUES (
      (v_buf_item ->> 'inventory_id')::uuid,
      'order_deduction',
      -(v_buf_item ->> 'quantity')::integer,
      (v_buf_item ->> 'inv_on_hand')::integer,
      (v_buf_item ->> 'inv_on_hand')::integer - (v_buf_item ->> 'quantity')::integer,
      'Customer order ' || v_order_number,
      'order',
      v_order_id,
      v_uid
    );
  END LOOP;

  INSERT INTO public.order_status_history (order_id, from_status, to_status, note, changed_by)
  VALUES (v_order_id, NULL, 'pending', 'Order placed via storefront.', v_uid);

  INSERT INTO public.payments (
    order_id, provider, payment_method, amount_paise, currency_code, status
  ) VALUES (
    v_order_id,
    CASE WHEN v_payment_status = 'cod_pending' THEN 'cod' ELSE 'razorpay' END,
    CASE WHEN v_payment_status = 'cod_pending' THEN 'cod' ELSE 'pending_gateway' END,
    v_grand_total,
    COALESCE(v_store.currency_code, 'INR'),
    v_payment_status
  );

  IF v_has_coupon THEN
    INSERT INTO public.coupon_redemptions (coupon_id, order_id, customer_id, discount_paise)
    VALUES (v_coupon.id, v_order_id, v_customer_id, v_discount_total);

    UPDATE public.coupons
    SET usage_count = usage_count + 1, updated_at = now()
    WHERE id = v_coupon.id;
  END IF;

  INSERT INTO public.admin_notifications (
    event_type, title, message, entity_type, entity_id
  ) VALUES (
    'order.placed',
    'New Customer Order',
    format('Order %s placed by %s (%s paise)', v_order_number, trim(p_customer_name), v_grand_total),
    'orders',
    v_order_id
  );

  IF v_uid IS NOT NULL THEN
    INSERT INTO public.customer_notifications (
      auth_user_id, event_type, title, message, entity_type, entity_id
    ) VALUES (
      v_uid,
      'order.placed',
      format('Order %s Received', v_order_number),
      'Thank you for shopping with AURA. Payment and fulfilment updates will appear here.',
      'orders',
      v_order_number
    );

    DELETE FROM public.cart_items
    WHERE cart_id IN (SELECT id FROM public.carts WHERE auth_user_id = v_uid AND status = 'active');
  ELSIF char_length(trim(COALESCE(p_guest_token, ''))) >= 8 THEN
    DELETE FROM public.cart_items
    WHERE cart_id IN (SELECT id FROM public.carts WHERE guest_token = trim(p_guest_token) AND status = 'active');
  END IF;

  RETURN jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'order_status', 'pending',
    'payment_status', v_payment_status,
    'subtotal_paise', v_subtotal,
    'discount_paise', v_discount_total,
    'shipping_paise', v_shipping_paise,
    'tax_paise', v_tax_total,
    'grand_total_paise', v_grand_total
  );
END;
$$;

-- RPC grants
REVOKE ALL ON FUNCTION public.current_customer_id() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.ensure_my_customer_record(text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_public_storefront_config() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_storefront_catalog() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_public_coupons() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_published_reviews(uuid, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_confirmed_tax_rates() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.validate_coupon_for_checkout(text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.manage_storefront_cart(text, text, uuid, uuid, integer, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.track_storefront_order(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.submit_support_request(text, text, text, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.place_customer_order(jsonb, text, text, text, jsonb, jsonb, text, text, text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.current_customer_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.ensure_my_customer_record(text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_storefront_config() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_storefront_catalog() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_coupons() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_published_reviews(uuid, integer) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_confirmed_tax_rates() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.validate_coupon_for_checkout(text, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.manage_storefront_cart(text, text, uuid, uuid, integer, jsonb) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.track_storefront_order(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_support_request(text, text, text, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.place_customer_order(jsonb, text, text, text, jsonb, jsonb, text, text, text) TO anon, authenticated;

-- 3) RLS Policies for New Customer Storefront Tables
DROP POLICY IF EXISTS carts_self ON public.carts;
CREATE POLICY carts_self ON public.carts
  FOR ALL TO authenticated
  USING (auth_user_id = auth.uid())
  WITH CHECK (auth_user_id = auth.uid());

DROP POLICY IF EXISTS cart_items_self ON public.cart_items;
CREATE POLICY cart_items_self ON public.cart_items
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.carts c
      WHERE c.id = cart_id AND c.auth_user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.carts c
      WHERE c.id = cart_id AND c.auth_user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS wishlists_self ON public.wishlists;
CREATE POLICY wishlists_self ON public.wishlists
  FOR ALL TO authenticated
  USING (auth_user_id = auth.uid())
  WITH CHECK (auth_user_id = auth.uid());

DROP POLICY IF EXISTS wishlist_items_self ON public.wishlist_items;
CREATE POLICY wishlist_items_self ON public.wishlist_items
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.wishlists w
      WHERE w.id = wishlist_id AND w.auth_user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.wishlists w
      WHERE w.id = wishlist_id AND w.auth_user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS reviews_public_select ON public.reviews;
CREATE POLICY reviews_public_select ON public.reviews
  FOR SELECT TO anon, authenticated
  USING (status = 'published' OR auth_user_id = auth.uid() OR public.has_admin_permission('products.read'));

DROP POLICY IF EXISTS reviews_customer_insert ON public.reviews;
CREATE POLICY reviews_customer_insert ON public.reviews
  FOR INSERT TO authenticated
  WITH CHECK (auth_user_id = auth.uid());

DROP POLICY IF EXISTS reviews_customer_update ON public.reviews;
CREATE POLICY reviews_customer_update ON public.reviews
  FOR UPDATE TO authenticated
  USING (auth_user_id = auth.uid() OR public.has_admin_permission('products.write'))
  WITH CHECK (auth_user_id = auth.uid() OR public.has_admin_permission('products.write'));

DROP POLICY IF EXISTS reviews_admin_delete ON public.reviews;
CREATE POLICY reviews_admin_delete ON public.reviews
  FOR DELETE TO authenticated
  USING (auth_user_id = auth.uid() OR public.has_admin_permission('products.write'));

DROP POLICY IF EXISTS coupon_redemptions_select ON public.coupon_redemptions;
CREATE POLICY coupon_redemptions_select ON public.coupon_redemptions
  FOR SELECT TO authenticated
  USING (customer_id = public.current_customer_id() OR public.has_admin_permission('coupons.read'));

DROP POLICY IF EXISTS customer_notifications_self ON public.customer_notifications;
CREATE POLICY customer_notifications_self ON public.customer_notifications
  FOR ALL TO authenticated
  USING (auth_user_id = auth.uid())
  WITH CHECK (auth_user_id = auth.uid());

DROP POLICY IF EXISTS support_requests_select ON public.support_requests;
CREATE POLICY support_requests_select ON public.support_requests
  FOR SELECT TO authenticated
  USING (auth_user_id = auth.uid() OR public.has_admin_permission('customers.read'));

DROP POLICY IF EXISTS support_requests_admin_update ON public.support_requests;
CREATE POLICY support_requests_admin_update ON public.support_requests
  FOR UPDATE TO authenticated
  USING (public.has_admin_permission('customers.write'))
  WITH CHECK (public.has_admin_permission('customers.write'));

-- 4) Customer Self-Scoped RLS Additions on Existing Customer/Order Tables
DROP POLICY IF EXISTS customers_self_select ON public.customers;
CREATE POLICY customers_self_select ON public.customers
  FOR SELECT TO authenticated
  USING (auth_user_id = auth.uid());

DROP POLICY IF EXISTS customers_self_update ON public.customers;
CREATE POLICY customers_self_update ON public.customers
  FOR UPDATE TO authenticated
  USING (auth_user_id = auth.uid())
  WITH CHECK (auth_user_id = auth.uid());

DROP POLICY IF EXISTS customer_addresses_self ON public.customer_addresses;
CREATE POLICY customer_addresses_self ON public.customer_addresses
  FOR ALL TO authenticated
  USING (customer_id = public.current_customer_id())
  WITH CHECK (customer_id = public.current_customer_id());

DROP POLICY IF EXISTS orders_self_select ON public.orders;
CREATE POLICY orders_self_select ON public.orders
  FOR SELECT TO authenticated
  USING (customer_id = public.current_customer_id());

DROP POLICY IF EXISTS order_items_self_select ON public.order_items;
CREATE POLICY order_items_self_select ON public.order_items
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id AND o.customer_id = public.current_customer_id()
    )
  );

DROP POLICY IF EXISTS order_status_history_self_select ON public.order_status_history;
CREATE POLICY order_status_history_self_select ON public.order_status_history
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id AND o.customer_id = public.current_customer_id()
    )
  );

DROP POLICY IF EXISTS payments_self_select ON public.payments;
CREATE POLICY payments_self_select ON public.payments
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id AND o.customer_id = public.current_customer_id()
    )
  );

DROP POLICY IF EXISTS shipments_self_select ON public.shipments;
CREATE POLICY shipments_self_select ON public.shipments
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id AND o.customer_id = public.current_customer_id()
    )
  );

DROP POLICY IF EXISTS return_requests_self_select ON public.return_requests;
CREATE POLICY return_requests_self_select ON public.return_requests
  FOR SELECT TO authenticated
  USING (customer_id = public.current_customer_id());

DROP POLICY IF EXISTS return_requests_self_insert ON public.return_requests;
CREATE POLICY return_requests_self_insert ON public.return_requests
  FOR INSERT TO authenticated
  WITH CHECK (
    customer_id = public.current_customer_id()
    AND EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id AND o.customer_id = public.current_customer_id()
    )
  );

DROP POLICY IF EXISTS cancellation_requests_self_select ON public.cancellation_requests;
CREATE POLICY cancellation_requests_self_select ON public.cancellation_requests
  FOR SELECT TO authenticated
  USING (customer_id = public.current_customer_id());

DROP POLICY IF EXISTS cancellation_requests_self_insert ON public.cancellation_requests;
CREATE POLICY cancellation_requests_self_insert ON public.cancellation_requests
  FOR INSERT TO authenticated
  WITH CHECK (
    customer_id = public.current_customer_id()
    AND EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id AND o.customer_id = public.current_customer_id()
    )
  );

-- 5) Controlled Public Read Policy on aura-media for Active Storefront Assets Only
DROP POLICY IF EXISTS aura_media_public_storefront_select ON storage.objects;
CREATE POLICY aura_media_public_storefront_select ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (
    bucket_id = 'aura-media'
    AND (
      EXISTS (
        SELECT 1
        FROM public.product_images pi
        JOIN public.products p ON p.id = pi.product_id
        WHERE pi.storage_path = name AND p.status = 'active'
      )
      OR EXISTS (
        SELECT 1 FROM public.categories c
        WHERE c.image_path = name AND c.is_active = true
      )
      OR EXISTS (
        SELECT 1 FROM public.banners b
        WHERE (b.desktop_image_path = name OR b.mobile_image_path = name)
          AND b.status = 'active'
          AND (b.starts_at IS NULL OR b.starts_at <= now())
          AND (b.ends_at IS NULL OR b.ends_at >= now())
      )
      OR EXISTS (
        SELECT 1 FROM public.store_settings s
        WHERE s.logo_path = name
      )
    )
  );


-- ============================================================================
-- 30. READ-ONLY VERIFICATION QUERIES
-- ============================================================================
-- Run these queries after executing the script above to verify setup:

-- 1) Verify all 45 application tables exist in public schema
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
ORDER BY table_name;

-- 2) Verify RLS is enabled on every public table
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;

-- 3) Verify seeded owner role & permissions count (expected: 1 role, 29 permissions)
SELECT r.code AS role_code, count(rp.permission_id) AS mapped_permissions
FROM public.admin_roles r
LEFT JOIN public.admin_role_permissions rp ON rp.role_id = r.id
GROUP BY r.code;

-- 4) Verify store_settings & shipping_settings remain honest/unfabricated
SELECT store_name, tagline, business_city, tax_registration_status, gstin
FROM public.store_settings;

SELECT delivery_model, pricing_model, courier_provider, fixed_fee_paise, is_active
FROM public.shipping_settings;

-- 5) Verify no fake products, customers, orders, or coupons were seeded (all counts = 0)
SELECT
  (SELECT count(*) FROM public.products) AS products_count,
  (SELECT count(*) FROM public.categories) AS categories_count,
  (SELECT count(*) FROM public.suppliers) AS suppliers_count,
  (SELECT count(*) FROM public.customers) AS customers_count,
  (SELECT count(*) FROM public.orders) AS orders_count,
  (SELECT count(*) FROM public.coupons) AS coupons_count;

-- 6) Verify storage bucket 'aura-media' exists
SELECT id, name, public, file_size_limit
FROM storage.buckets
WHERE id = 'aura-media';
