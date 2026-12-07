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
