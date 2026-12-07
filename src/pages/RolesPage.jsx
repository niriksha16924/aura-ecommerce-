import { useCallback, useEffect, useState } from 'react';
import { Plus, ShieldCheck, UserPlus } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatSupabaseError, logAdminActivity } from '../lib/audit';
import { useAuth } from '../context/AuthContext';
import { Card, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { FormField, inputClassName, selectClassName } from '../components/ui/FormField';
import { ErrorAlert, LoadingState, SuccessBanner } from '../components/ui/StateViews';

export function RolesPage() {
  const { hasPermission, user } = useAuth();
  const canWrite = hasPermission('roles.write');

  const [roles, setRoles] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Create Role Modal
  const [roleModal, setRoleModal] = useState(false);
  const [roleForm, setRoleForm] = useState({ code: '', name: '', description: '', permIds: [] });

  // Assign Role Modal
  const [assignModal, setAssignModal] = useState(false);
  const [assignForm, setAssignForm] = useState({ user_id: '', role_id: '' });

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [rolesRes, permRes, profRes, assignRes] = await Promise.all([
        supabase
          .from('admin_roles')
          .select('*, role_perms:admin_role_permissions(permission_id)')
          .order('created_at'),
        supabase.from('admin_permissions').select('*').order('module').order('code'),
        supabase.from('profiles').select('id, email, full_name, is_active').order('email'),
        supabase
          .from('admin_user_roles')
          .select('*, profile:profiles!admin_user_roles_user_id_fkey(id, email, full_name, is_active), role:admin_roles(id, code, name)')
          .order('assigned_at', { ascending: false }),
      ]);
      if (rolesRes.error) throw rolesRes.error;
      setRoles(rolesRes.data || []);
      setPermissions(permRes.data || []);
      setProfiles(profRes.data || []);
      setAssignments(assignRes.data || []);
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load roles and staff assignments.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateRole = async (e) => {
    e.preventDefault();
    setFormError('');
    const code = roleForm.code.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
    if (!code || !roleForm.name.trim()) {
      setFormError('Role code and display name are required.');
      return;
    }
    setSaving(true);
    try {
      const { data: created, error: rErr } = await supabase
        .from('admin_roles')
        .insert({
          code,
          name: roleForm.name.trim(),
          description: roleForm.description.trim() || null,
          is_system: false,
          is_active: true,
        })
        .select('id')
        .single();
      if (rErr) throw rErr;

      if (roleForm.permIds.length > 0) {
        const { error: pErr } = await supabase
          .from('admin_role_permissions')
          .insert(roleForm.permIds.map((pid) => ({ role_id: created.id, permission_id: pid })));
        if (pErr) throw pErr;
      }

      await logAdminActivity('role.create', 'admin_roles', created.id, {
        code,
        permissions_count: roleForm.permIds.length,
      });
      setSuccess(`Role "${roleForm.name}" created.`);
      setRoleModal(false);
      await loadData();
    } catch (err) {
      setFormError(formatSupabaseError(err, 'Failed to create role.'));
    } finally {
      setSaving(false);
    }
  };

  const handleAssignRole = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!assignForm.user_id || !assignForm.role_id) {
      setFormError('Select both a user account and a role.');
      return;
    }
    setSaving(true);
    try {
      const { error: err } = await supabase.from('admin_user_roles').upsert(
        {
          user_id: assignForm.user_id,
          role_id: assignForm.role_id,
          assigned_by: user?.id || null,
          is_active: true,
        },
        { onConflict: 'user_id,role_id' }
      );
      if (err) throw err;
      await logAdminActivity('role.assign', 'admin_user_roles', assignForm.user_id, {
        role_id: assignForm.role_id,
      });
      setSuccess('Role assigned.');
      setAssignModal(false);
      await loadData();
    } catch (err) {
      setFormError(formatSupabaseError(err, 'Failed to assign role.'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAssignment = async (row) => {
    setError('');
    setSuccess('');
    try {
      const { error: err } = await supabase
        .from('admin_user_roles')
        .update({ is_active: !row.is_active })
        .eq('id', row.id);
      if (err) throw err;
      await logAdminActivity(
        row.is_active ? 'role.deactivate_assignment' : 'role.activate_assignment',
        'admin_user_roles',
        row.id,
        { user_id: row.user_id, role: row.role?.code }
      );
      setSuccess('Role assignment status updated.');
      await loadData();
    } catch (err) {
      setError(formatSupabaseError(err, 'Cannot update assignment (last active owner is protected).'));
    }
  };

  if (loading) return <LoadingState message="Loading roles and permissions..." />;

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-aura-border bg-aura-warm-white p-4 text-xs text-aura-muted">
        <strong className="text-aura-charcoal">Admin-Side Role Configuration Only:</strong> Only the
        minimum <code>owner</code> role and module permissions are seeded by default. Define
        additional operational staff roles once approved by the owner. A separate Staff Portal is
        excluded from Phase 1.
      </div>

      <ErrorAlert message={error} onDismiss={() => setError('')} />
      <SuccessBanner message={success} onDismiss={() => setSuccess('')} />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Admin Roles & Permission Matrix"
            subtitle="Database-enforced permissions via RLS"
            action={
              canWrite ? (
                <Button
                  size="sm"
                  onClick={() => {
                    setRoleForm({ code: '', name: '', description: '', permIds: [] });
                    setFormError('');
                    setRoleModal(true);
                  }}
                >
                  <Plus className="inline h-3.5 w-3.5" /> New Role
                </Button>
              ) : null
            }
          />
          <ul className="divide-y divide-aura-border text-sm">
            {roles.map((r) => (
              <li key={r.id} className="py-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-aura-charcoal">
                      {r.name} <span className="text-xs font-normal text-aura-muted">({r.code})</span>
                    </p>
                    {r.description ? <p className="text-xs text-aura-muted">{r.description}</p> : null}
                  </div>
                  <Badge variant={r.is_system ? 'gold' : 'neutral'}>
                    {r.role_perms?.length || 0} perms
                  </Badge>
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <CardHeader
            title="Admin / Staff Account Assignments"
            subtitle="Users must first exist in Supabase Authentication"
            action={
              canWrite ? (
                <Button
                  size="sm"
                  onClick={() => {
                    setAssignForm({
                      user_id: profiles[0]?.id || '',
                      role_id: roles[0]?.id || '',
                    });
                    setFormError('');
                    setAssignModal(true);
                  }}
                >
                  <UserPlus className="inline h-3.5 w-3.5" /> Assign Role
                </Button>
              ) : null
            }
          />
          {assignments.length === 0 ? (
            <p className="py-6 text-center text-sm text-aura-muted">No role assignments found.</p>
          ) : (
            <ul className="divide-y divide-aura-border text-sm">
              {assignments.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-medium text-aura-charcoal">
                      {a.profile?.full_name || a.profile?.email}
                    </p>
                    <p className="text-xs text-aura-muted">
                      {a.profile?.email} · Role: <strong>{a.role?.name}</strong>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge status={a.is_active ? 'active' : 'inactive'}>
                      {a.is_active ? 'Active' : 'Inactive'}
                    </Badge>
                    {canWrite ? (
                      <Button size="sm" variant="ghost" onClick={() => handleToggleAssignment(a)}>
                        {a.is_active ? 'Deactivate' : 'Activate'}
                      </Button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Create Role Modal */}
      <Modal open={roleModal} onClose={() => setRoleModal(false)} title="Create Admin Role" maxWidth="max-w-2xl">
        <form onSubmit={handleCreateRole} className="space-y-4">
          <ErrorAlert message={formError} />
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Role Name" htmlFor="rl-name" required>
              <input
                id="rl-name"
                value={roleForm.name}
                onChange={(e) => setRoleForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g. Inventory Manager"
                className={inputClassName}
              />
            </FormField>
            <FormField label="Role Code" htmlFor="rl-code" required>
              <input
                id="rl-code"
                value={roleForm.code}
                onChange={(e) => setRoleForm((f) => ({ ...f, code: e.target.value }))}
                placeholder="inventory_manager"
                className={inputClassName}
              />
            </FormField>
          </div>
          <FormField label="Description" htmlFor="rl-desc">
            <input
              id="rl-desc"
              value={roleForm.description}
              onChange={(e) => setRoleForm((f) => ({ ...f, description: e.target.value }))}
              className={inputClassName}
            />
          </FormField>
          <div>
            <p className="mb-2 text-sm font-medium text-aura-charcoal">Granted Permissions</p>
            <div className="grid max-h-60 gap-2 overflow-y-auto rounded-xl border border-aura-border bg-aura-cream/50 p-3 sm:grid-cols-2">
              {permissions.map((p) => {
                const checked = roleForm.permIds.includes(p.id);
                return (
                  <label key={p.id} className="flex items-start gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setRoleForm((f) => ({
                          ...f,
                          permIds: e.target.checked
                            ? [...f.permIds, p.id]
                            : f.permIds.filter((id) => id !== p.id),
                        }))
                      }
                      className="mt-0.5 h-4 w-4 accent-aura-burgundy"
                    />
                    <span>
                      <strong className="block text-aura-charcoal">{p.code}</strong>
                      <span className="text-aura-muted">{p.description}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-3 border-t border-aura-border pt-4">
            <Button variant="secondary" onClick={() => setRoleModal(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              <ShieldCheck className="inline h-4 w-4" /> Create Role
            </Button>
          </div>
        </form>
      </Modal>

      {/* Assign Role Modal */}
      <Modal open={assignModal} onClose={() => setAssignModal(false)} title="Assign Role to Account">
        <form onSubmit={handleAssignRole} className="space-y-4">
          <ErrorAlert message={formError} />
          <FormField label="Authenticated Profile" htmlFor="as-user" required>
            <select
              id="as-user"
              value={assignForm.user_id}
              onChange={(e) => setAssignForm((f) => ({ ...f, user_id: e.target.value }))}
              className={selectClassName}
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.email} {p.full_name ? `(${p.full_name})` : ''}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Role" htmlFor="as-role" required>
            <select
              id="as-role"
              value={assignForm.role_id}
              onChange={(e) => setAssignForm((f) => ({ ...f, role_id: e.target.value }))}
              className={selectClassName}
            >
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.code})
                </option>
              ))}
            </select>
          </FormField>
          <div className="flex justify-end gap-3 border-t border-aura-border pt-4">
            <Button variant="secondary" onClick={() => setAssignModal(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Assign Role
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
