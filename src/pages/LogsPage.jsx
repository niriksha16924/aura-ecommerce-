import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { formatSupabaseError } from '../lib/audit';
import { formatDateTime } from '../lib/formatters';
import { DataTable } from '../components/ui/DataTable';
import { Badge } from '../components/ui/Badge';
import { ErrorAlert, LoadingState } from '../components/ui/StateViews';

export function LogsPage() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data, error: err } = await supabase
        .from('activity_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(250);
      if (err) throw err;
      setLogs(data || []);
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load audit logs.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const columns = [
    {
      key: 'created_at',
      label: 'Timestamp',
      sortable: true,
      render: (row) => <span className="text-xs">{formatDateTime(row.created_at)}</span>,
    },
    {
      key: 'actor_email',
      label: 'Actor',
      sortable: true,
      render: (row) => <span className="text-xs font-medium">{row.actor_email || 'System'}</span>,
    },
    {
      key: 'action',
      label: 'Action',
      sortable: true,
      render: (row) => <Badge variant="burgundy">{row.action}</Badge>,
    },
    { key: 'entity_type', label: 'Entity', sortable: true },
    {
      key: 'metadata',
      label: 'Details',
      render: (row) => (
        <code className="block max-w-md truncate text-[11px] text-aura-muted">
          {JSON.stringify(row.metadata)}
        </code>
      ),
    },
  ];

  if (loading) return <LoadingState message="Loading immutable audit logs..." />;

  return (
    <div className="space-y-5">
      <p className="text-sm text-aura-muted">
        Read-only audit history of sensitive admin actions. Ordinary administrators cannot edit or
        delete audit entries.
      </p>
      <ErrorAlert message={error} onDismiss={() => setError('')} />
      <DataTable
        columns={columns}
        rows={logs}
        searchPlaceholder="Search logs by actor, action, or entity..."
        searchKeys={['actor_email', 'action', 'entity_type', 'entity_id']}
        emptyTitle="No activity logged yet"
        emptyDescription="Sensitive admin mutations will appear here automatically."
      />
    </div>
  );
}
