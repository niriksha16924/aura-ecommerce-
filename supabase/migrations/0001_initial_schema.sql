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
