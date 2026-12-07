import { z } from 'zod';
import { NotFoundError } from '../lib/errors.js';

export const ACCOUNT_TYPES = ['customer', 'staff'];
export const STAFF_STATUSES = ['active', 'inactive', 'suspended'];

export const auraRoleSchema = z.object({
  id: z.string().min(1),
  code: z.string().min(1),
  name: z.string().min(1),
});

export const auraStaffProfileSchema = z.object({
  user_id: z.string().min(1),
  employee_code: z.string().nullable().optional(),
  department: z.string().nullable().optional(),
  job_title: z.string().nullable().optional(),
  status: z.enum(STAFF_STATUSES).default('active'),
  deactivated_at: z.string().nullable().optional(),
});

export const auraCustomerProfileSchema = z.object({
  id: z.string().min(1),
  full_name: z.string().min(1),
  email: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  is_guest: z.boolean().default(false),
  is_active: z.boolean().default(true),
});

export const auraUserProfileSchema = z.object({
  id: z.string().min(1),
  email: z.string().default(''),
  full_name: z.string().nullable().default(null),
  phone: z.string().nullable().default(null),
  avatar_url: z.string().nullable().default(null),
  account_type: z.enum(ACCOUNT_TYPES).default('customer'),
  is_active: z.boolean().default(true),
  created_at: z.string().nullable().optional(),
  updated_at: z.string().nullable().optional(),
});

export const updateMyProfileSchema = z
  .object({
    full_name: z.string().trim().min(1).max(120).optional(),
    phone: z
      .string()
      .trim()
      .regex(/^[+0-9\s()-]{7,20}$/, 'Enter a valid phone number.')
      .nullable()
      .optional(),
    avatar_url: z
      .string()
      .trim()
      .refine(
        (val) => /^https?:\/\//i.test(val) || val.startsWith('/'),
        'Avatar URL must start with http://, https://, or /.'
      )
      .nullable()
      .optional(),
  })
  .refine(
    (data) =>
      data.full_name !== undefined || data.phone !== undefined || data.avatar_url !== undefined,
    { message: 'At least one profile field (full_name, phone, or avatar_url) must be provided.' }
  );

export const auraUserModelSchema = z.object({
  id: z.string().min(1),
  email: z.string(),
  full_name: z.string().nullable(),
  phone: z.string().nullable(),
  avatar_url: z.string().nullable(),
  account_type: z.enum(ACCOUNT_TYPES),
  is_active: z.boolean(),
  is_staff: z.boolean(),
  is_owner: z.boolean(),
  roles: z.array(auraRoleSchema),
  permissions: z.array(z.string()),
  staff_profile: auraStaffProfileSchema.nullable(),
  customer_profile: auraCustomerProfileSchema.nullable(),
  profile: auraUserProfileSchema.nullable(),
});

export function normalizeEmail(email) {
  return String(email || '')
    .trim()
    .toLowerCase();
}

function normalizeActiveRoles(roleRows = []) {
  const seen = new Set();
  const roles = [];

  for (const row of roleRows || []) {
    if (row?.role && row.role.is_active !== false && row.is_active !== false) {
      if (!seen.has(row.role.id)) {
        seen.add(row.role.id);
        roles.push({
          id: row.role.id,
          code: row.role.code,
          name: row.role.name,
        });
      }
      continue;
    }

    if (row?.id && row?.code && row?.name && !seen.has(row.id)) {
      seen.add(row.id);
      roles.push({
        id: row.id,
        code: row.code,
        name: row.name,
      });
    }
  }

  return roles;
}

/**
 * Normalizes Supabase Auth user, profile, staff/customer facets, and RBAC roles
 * into the canonical AURA User Model.
 */
export function buildAuraUserModel({
  authUser,
  profile = null,
  roleRows = [],
  roles: explicitRoles = null,
  permissions = [],
  staffProfile = null,
  customerProfile = null,
} = {}) {
  if (!authUser?.id) {
    throw new Error('authUser with id is required to build an AURA user model.');
  }

  const roles = explicitRoles ? normalizeActiveRoles(explicitRoles) : normalizeActiveRoles(roleRows);
  const email = normalizeEmail(profile?.email || authUser.email || '');
  const accountType =
    profile?.account_type === 'staff' || roles.length > 0 ? 'staff' : 'customer';
  const isActive = profile?.is_active !== false;
  const staffActive = !staffProfile || staffProfile.status === 'active';
  const isStaff = accountType === 'staff' && roles.length > 0 && isActive && staffActive;
  const isOwner = isStaff && roles.some((role) => role.code === 'owner');

  const normalizedProfile = profile
    ? {
        id: profile.id || authUser.id,
        email,
        full_name: profile.full_name ?? null,
        phone: profile.phone ?? null,
        avatar_url: profile.avatar_url ?? null,
        account_type: accountType,
        is_active: isActive,
        created_at: profile.created_at ?? null,
        updated_at: profile.updated_at ?? null,
      }
    : null;

  return {
    id: authUser.id,
    email,
    full_name: normalizedProfile?.full_name ?? null,
    phone: normalizedProfile?.phone ?? null,
    avatar_url: normalizedProfile?.avatar_url ?? null,
    account_type: accountType,
    is_active: isActive,
    is_staff: isStaff,
    is_owner: isOwner,
    roles,
    permissions: Array.from(new Set((permissions || []).filter(Boolean))),
    staff_profile: staffProfile
      ? {
          user_id: staffProfile.user_id,
          employee_code: staffProfile.employee_code ?? null,
          department: staffProfile.department ?? null,
          job_title: staffProfile.job_title ?? null,
          status: staffProfile.status || 'active',
          deactivated_at: staffProfile.deactivated_at ?? null,
        }
      : null,
    customer_profile: customerProfile
      ? {
          id: customerProfile.id,
          full_name: customerProfile.full_name,
          email: customerProfile.email ?? null,
          phone: customerProfile.phone ?? null,
          is_guest: Boolean(customerProfile.is_guest),
          is_active: customerProfile.is_active !== false,
        }
      : null,
    profile: normalizedProfile,
  };
}

/**
 * Fetches the authenticated user's unified AURA User Model using the RLS-scoped
 * Supabase client (`get_my_user_context` RPC with `.from()` fallback).
 */
export async function getAuraUserContext(supabase, authUser) {
  if (typeof supabase.rpc === 'function') {
    const { data, error } = await supabase.rpc('get_my_user_context');
    if (!error && data) {
      return buildAuraUserModel({
        authUser,
        profile: data.profile || null,
        roles: data.roles || [],
        permissions: data.permissions || [],
        staffProfile: data.staff_profile || null,
        customerProfile: data.customer_profile || null,
      });
    }
    if (error && error.code !== 'PGRST202') {
      throw error;
    }
  }

  const [{ data: profile, error: profErr }, { data: roleRows, error: roleErr }] =
    await Promise.all([
      supabase
        .from('profiles')
        .select('id, email, full_name, phone, avatar_url, account_type, is_active, created_at, updated_at')
        .eq('id', authUser.id)
        .maybeSingle(),
      supabase
        .from('admin_user_roles')
        .select('is_active, role:admin_roles(id, code, name, is_active)')
        .eq('user_id', authUser.id)
        .eq('is_active', true),
    ]);

  if (profErr) throw profErr;
  if (roleErr) throw roleErr;

  return buildAuraUserModel({
    authUser,
    profile: profile || null,
    roleRows: roleRows || [],
  });
}

/**
 * Updates safe self-editable fields (`full_name`, `phone`, `avatar_url`) on the
 * authenticated user's profile via RLS and returns the refreshed AURA User Model.
 */
export async function updateMyAuraProfile(supabase, authUser, payload) {
  const parsed = updateMyProfileSchema.parse(payload);
  const patch = {};

  if (parsed.full_name !== undefined) patch.full_name = parsed.full_name;
  if (parsed.phone !== undefined) patch.phone = parsed.phone;
  if (parsed.avatar_url !== undefined) patch.avatar_url = parsed.avatar_url;

  const { data: updated, error } = await supabase
    .from('profiles')
    .update(patch)
    .eq('id', authUser.id)
    .select('id, email, full_name, phone, avatar_url, account_type, is_active, created_at, updated_at')
    .maybeSingle();

  if (error) throw error;
  if (!updated) throw new NotFoundError('User profile not found.');

  return getAuraUserContext(supabase, authUser);
}
