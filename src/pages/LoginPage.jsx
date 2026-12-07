import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/Button';
import { FormField, inputClassName } from '../components/ui/FormField';
import { ErrorAlert } from '../components/ui/StateViews';
import { isSupabaseConfigured } from '../lib/supabase';

export function LoginPage() {
  const { signIn, authError } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLocalError('');
    if (!email.trim() || !password) {
      setLocalError('Please enter both your admin email and password.');
      return;
    }
    setSubmitting(true);
    try {
      await signIn(email, password);
    } catch (err) {
      setLocalError(err?.message || 'Sign-in failed. Please check your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-aura-cream px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-aura-border bg-aura-warm-white p-8 shadow-card">
        <div className="mb-6 flex flex-col items-center text-center">
          <img
            src="/aura-logo.png"
            alt="AURA Home Décor"
            className="mb-3 h-20 w-auto object-contain"
          />
          <p className="text-xs font-semibold uppercase tracking-widest text-aura-burgundy">
            Admin & Operations Studio
          </p>
          <h1 className="mt-1 font-serif text-2xl font-semibold text-aura-charcoal">
            Sign in to AURA
          </h1>
          <p className="mt-1 text-sm text-aura-muted">Own the room quietly.</p>
        </div>

        {!isSupabaseConfigured ? (
          <ErrorAlert message="Supabase environment variables are missing. Configure VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env." />
        ) : null}

        {(localError || authError) ? (
          <div className="mb-4">
            <ErrorAlert message={localError || authError} />
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <FormField label="Admin Email" htmlFor="admin-email" required>
            <input
              id="admin-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="owner@aura-decor.in"
              className={inputClassName}
              disabled={submitting || !isSupabaseConfigured}
            />
          </FormField>

          <FormField label="Password" htmlFor="admin-password" required>
            <input
              id="admin-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className={inputClassName}
              disabled={submitting || !isSupabaseConfigured}
            />
          </FormField>

          <Button
            type="submit"
            loading={submitting}
            disabled={!isSupabaseConfigured}
            className="w-full"
          >
            <Lock className="inline h-4 w-4" aria-hidden="true" /> Sign In
          </Button>
        </form>

        <div className="mt-6 rounded-xl border border-aura-border bg-aura-cream/60 p-3.5 text-xs text-aura-muted">
          <p className="font-semibold text-aura-charcoal">Authorized Admin Access Only</p>
          <p className="mt-1">
            There is no public admin sign-up. Accounts must be created in Supabase Authentication and
            assigned an active admin role in the database.
          </p>
          <Link to="/" className="mt-2 inline-block font-semibold text-aura-burgundy hover:underline">
            ← Return to Customer Storefront
          </Link>
        </div>
      </div>
    </div>
  );
}
