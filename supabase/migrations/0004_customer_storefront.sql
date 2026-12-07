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
