# DATABASE_SCHEMA.md

> **Status (2026-12-04):** Schema defined in `database_setup.sql` (37 RLS-enabled public tables, 29 permissions) and mirrored in `supabase/migrations/0001_initial_schema.sql` + `0002_phase2_admin_workflows.sql` + `0003_aura_user_model.sql`. **Live verification via `GET /api/v1/health/db` confirms Supabase project is reachable, while the SQL has NOT yet been executed in Supabase Dashboard.**

## 1. Migration & Setup Files
- `database_setup.sql`: Consolidated 30-section script (Sections 1–29 + Section 29B Phase 2 + Section 29C AURA User Model + Section 30 verification queries).
- `supabase/migrations/0001_initial_schema.sql`: Initial 34-table baseline (Sections 1–29).
- `supabase/migrations/0002_phase2_admin_workflows.sql`: Phase 2 additions (`return_requests`, `cancellation_requests`, 5 new admin permissions, expanded `payments`/`refunds` RLS policies).
- `supabase/migrations/0003_aura_user_model.sql`: AURA User Model (`profiles.avatar_url`, `profiles.account_type`, `idx_profiles_email_lower`, `staff_profiles`, non-recursive `can_update_own_profile_safely()` RLS guard, `get_my_user_context()` RPC).

## 2. All Public Tables (37 Total — All RLS Enabled)
- **Identity, Roles & Permissions:** `profiles` (with `avatar_url` & `account_type`), `staff_profiles`, `admin_roles`, `admin_permissions` (29 seeded), `admin_role_permissions`, `admin_user_roles` (`protect_last_active_owner()`).
- **Store & Shipping Config:** `store_settings`, `shipping_settings`.
- **Catalogue, Suppliers & Media:** `categories` (`check_category_cycle()`), `suppliers`, `products`, `product_attributes`, `product_option_types` (`size`, `color`, `material`, `style`), `product_option_values`, `product_variants`, `product_variant_option_values`, `product_images`.
- **Inventory:** `inventory` (`available_qty` generated), `inventory_movements`.
- **Tax & Promotions:** `tax_categories`, `tax_rates` (`check_tax_rate_overlap()`), `coupons` (`normalize_coupon_code()`), `coupon_product_eligibility`, `coupon_category_eligibility`.
- **Customers, Orders, Payments & Returns:** `customers`, `customer_addresses`, `orders` (`protect_order_snapshots()`), `order_items`, `order_status_history`, `payments`, `refunds`, `shipments`, `return_requests` (Phase 2), `cancellation_requests` (Phase 2).
- **Operations:** `banners`, `admin_notifications`, `activity_logs` (append-only).

## 3. Triggers, RPCs & Storage
- **RPCs:** `is_active_admin()`, `has_admin_permission(text)`, `has_any_active_owner()`, `bootstrap_first_owner()`, `can_update_own_profile_safely(uuid, text, boolean)`, `get_my_user_context()`, `adjust_inventory_stock(...)`, `record_activity_log(...)`, `update_order_status(...)`.
- **Storage Bucket:** Private `aura-media` bucket (5 MB limit; JPG/PNG/WebP/AVIF) with admin-permissioned `storage.objects` policies.

## 4. Planned Future Migrations (Phase 3–5)
- **Phase 3 (Customer Website):** `carts`, `cart_items`, `wishlists`, `wishlist_items`, `coupon_redemptions`, `reviews`, `notifications` (customer), `support_requests`, `digital_assets`, `digital_download_access`, plus public storefront catalogue read & storage access policies.
- **Phase 5 (Payments & Invoicing):** `invoices`, webhook idempotency records.
