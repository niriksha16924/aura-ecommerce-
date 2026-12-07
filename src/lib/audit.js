import { assertSupabase } from './supabase';

export async function logAdminActivity(action, entityType, entityId = null, metadata = {}) {
  try {
    const client = assertSupabase();
    await client.rpc('record_activity_log', {
      p_action: action,
      p_entity_type: entityType,
      p_entity_id: entityId ? String(entityId) : null,
      p_metadata: metadata || {},
    });
  } catch (err) {
    // Audit logging failure should be surfaced in console for diagnostics, never silently faked
    console.warn('Audit log write skipped:', err?.message || err);
  }
}

export function formatSupabaseError(err, fallback = 'An unexpected database error occurred.') {
  if (!err) return fallback;
  const msg = err.message || err.error_description || fallback;
  if (msg.includes('Could not find the table') || msg.includes('does not exist')) {
    return 'Database tables are not initialized yet. Please run database_setup.sql in Supabase SQL Editor.';
  }
  if (msg.includes('row-level security') || msg.includes('Unauthorized')) {
    return 'Access denied: your account does not have the required admin permission.';
  }
  return msg;
}
