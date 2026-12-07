import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { formatSupabaseError } from '../lib/audit';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [roles, setRoles] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [hasAnyOwner, setHasAnyOwner] = useState(null);
  const [dbReady, setDbReady] = useState(true);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState('');

  const loadAdminIdentity = useCallback(async (activeSession) => {
    if (!supabase || !activeSession?.user) {
      setProfile(null);
      setRoles([]);
      setPermissions([]);
      setHasAnyOwner(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setAuthError('');

    try {
      const userId = activeSession.user.id;

      // 1. Check whether DB schema exists & whether any owner exists yet
      const { data: ownerExists, error: ownerCheckErr } = await supabase.rpc('has_any_active_owner');
      if (ownerCheckErr) {
        const msg = ownerCheckErr.message || '';
        if (msg.includes('Could not find the function') || msg.includes('does not exist')) {
          setDbReady(false);
          setLoading(false);
          return;
        }
        throw ownerCheckErr;
      }

      setDbReady(true);
      setHasAnyOwner(Boolean(ownerExists));

      // 2. Fetch profile
      const { data: prof, error: profErr } = await supabase
        .from('profiles')
        .select('id, email, full_name, phone, is_active')
        .eq('id', userId)
        .maybeSingle();
      if (profErr) throw profErr;
      setProfile(prof || { id: userId, email: activeSession.user.email, is_active: true });

      // 3. Fetch active role assignments + mapped permissions
      const { data: assignments, error: roleErr } = await supabase
        .from('admin_user_roles')
        .select(`
          id,
          is_active,
          role:admin_roles (
            id,
            code,
            name,
            is_active,
            admin_role_permissions (
              permission:admin_permissions (
                code
              )
            )
          )
        `)
        .eq('user_id', userId)
        .eq('is_active', true);

      if (roleErr) throw roleErr;

      const activeRoles = [];
      const permSet = new Set();

      for (const row of assignments || []) {
        if (row.role && row.role.is_active) {
          activeRoles.push({ id: row.role.id, code: row.role.code, name: row.role.name });
          for (const rp of row.role.admin_role_permissions || []) {
            if (rp.permission?.code) {
              permSet.add(rp.permission.code);
            }
          }
        }
      }

      setRoles(activeRoles);
      setPermissions(Array.from(permSet));
    } catch (err) {
      setAuthError(formatSupabaseError(err, 'Failed to verify admin permissions.'));
      setRoles([]);
      setPermissions([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return undefined;
    }

    let mounted = true;

    supabase.auth.getSession().then(({ data, error }) => {
      if (!mounted) return;
      if (error) {
        setAuthError(error.message);
        setLoading(false);
        return;
      }
      setSession(data.session);
      loadAdminIdentity(data.session);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      loadAdminIdentity(nextSession);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadAdminIdentity]);

  const signIn = useCallback(async (email, password) => {
    if (!supabase) throw new Error('Supabase is not configured.');
    setAuthError('');
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) throw error;
    return data;
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    setRoles([]);
    setPermissions([]);
  }, []);

  const bootstrapOwner = useCallback(async () => {
    if (!supabase) throw new Error('Supabase is not configured.');
    const { error } = await supabase.rpc('bootstrap_first_owner');
    if (error) throw error;
    await loadAdminIdentity(session);
  }, [loadAdminIdentity, session]);

  const isOwner = useMemo(() => roles.some((r) => r.code === 'owner'), [roles]);
  const isAuthorizedAdmin = useMemo(
    () => Boolean(session && profile?.is_active !== false && roles.length > 0),
    [session, profile, roles]
  );

  const hasPermission = useCallback(
    (code) => {
      if (!isAuthorizedAdmin) return false;
      if (isOwner) return true;
      return permissions.includes(code);
    },
    [isAuthorizedAdmin, isOwner, permissions]
  );

  const value = useMemo(
    () => ({
      session,
      user: session?.user || null,
      profile,
      roles,
      permissions,
      isOwner,
      isAuthorizedAdmin,
      hasAnyOwner,
      dbReady,
      loading,
      authError,
      signIn,
      signOut,
      bootstrapOwner,
      refreshIdentity: () => loadAdminIdentity(session),
      hasPermission,
    }),
    [
      session,
      profile,
      roles,
      permissions,
      isOwner,
      isAuthorizedAdmin,
      hasAnyOwner,
      dbReady,
      loading,
      authError,
      signIn,
      signOut,
      bootstrapOwner,
      loadAdminIdentity,
      hasPermission,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
