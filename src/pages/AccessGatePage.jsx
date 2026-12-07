import { useState } from 'react';
import { Database, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/Button';
import { ErrorAlert } from '../components/ui/StateViews';

export function AccessGatePage() {
  const { user, dbReady, hasAnyOwner, authError, bootstrapOwner, signOut, refreshIdentity } =
    useAuth();
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState('');

  const handleBootstrap = async () => {
    setErrMsg('');
    setBusy(true);
    try {
      await bootstrapOwner();
    } catch (err) {
      setErrMsg(err?.message || 'Could not claim initial owner access.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-aura-cream px-4 py-10">
      <div className="w-full max-w-lg rounded-2xl border border-aura-border bg-aura-warm-white p-8 shadow-card">
        {!dbReady ? (
          <>
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-aura-blush text-aura-burgundy">
              <Database className="h-6 w-6" />
            </div>
            <h1 className="font-serif text-2xl font-semibold text-aura-charcoal">
              Database Setup Required
            </h1>
            <p className="mt-2 text-sm text-aura-muted">
              Your Supabase connection succeeded, but the AURA database tables and functions are not
              installed yet.
            </p>
            <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm text-aura-charcoal">
              <li>Open your Supabase Dashboard → <strong>SQL Editor</strong>.</li>
              <li>Open <code>database_setup.sql</code> from your project root and run the entire script.</li>
              <li>Run the Section 30 verification queries at the end of the script.</li>
              <li>Return here and click <strong>Re-check Database</strong>.</li>
            </ol>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button onClick={refreshIdentity}>Re-check Database</Button>
              <Button variant="secondary" onClick={signOut}>
                Sign Out
              </Button>
            </div>
          </>
        ) : hasAnyOwner === false ? (
          <>
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-aura-gold-soft text-aura-gold">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <h1 className="font-serif text-2xl font-semibold text-aura-charcoal">
              First-Owner Bootstrap
            </h1>
            <p className="mt-2 text-sm text-aura-muted">
              Signed in as <strong>{user?.email}</strong>. No active Owner account has been assigned
              yet in <code>admin_user_roles</code>. You can claim one-time initial Owner access now.
            </p>
            {(errMsg || authError) ? (
              <div className="mt-4">
                <ErrorAlert message={errMsg || authError} />
              </div>
            ) : null}
            <div className="mt-6 flex flex-wrap gap-3">
              <Button onClick={handleBootstrap} loading={busy}>
                Claim Initial Owner Access
              </Button>
              <Button variant="secondary" onClick={signOut} disabled={busy}>
                Sign Out
              </Button>
            </div>
          </>
        ) : (
          <>
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#FAEAEA] text-aura-error">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <h1 className="font-serif text-2xl font-semibold text-aura-charcoal">
              Admin Access Denied
            </h1>
            <p className="mt-2 text-sm text-aura-muted">
              The account <strong>{user?.email}</strong> does not have an active admin role
              assignment. Ask the store Owner to assign your role in Staff & Role Permissions.
            </p>
            {authError ? (
              <div className="mt-4">
                <ErrorAlert message={authError} />
              </div>
            ) : null}
            <div className="mt-6 flex flex-wrap gap-3">
              <Button variant="secondary" onClick={refreshIdentity}>
                Check Again
              </Button>
              <Button onClick={signOut}>Sign Out</Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
