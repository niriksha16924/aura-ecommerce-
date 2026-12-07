import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { UserCheck } from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/ui/Button';
import { FormField, inputClassName } from '../../components/ui/FormField';
import { ErrorAlert, SuccessBanner } from '../../components/ui/StateViews';

export function CustomerAuthPage({ initialMode = 'login' }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, signIn } = useAuth();

  const [mode, setMode] = useState(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (user) {
      navigate(location.state?.from || '/account', { replace: true });
    }
  }, [user, navigate, location.state]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');

    if (!email.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }

    if (mode === 'register' && !fullName.trim()) {
      setError('Please enter your full name.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'login') {
        await signIn(email, password);
        navigate(location.state?.from || '/account', { replace: true });
      } else {
        if (!supabase) throw new Error('Supabase is not configured.');
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: fullName.trim() },
          },
        });
        if (signUpErr) throw signUpErr;

        if (data?.session) {
          navigate(location.state?.from || '/account', { replace: true });
        } else {
          setNotice(
            'Account created! Please check your email inbox to confirm your address before signing in.'
          );
          setMode('login');
        }
      }
    } catch (err) {
      setError(err?.message || 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-14 sm:px-6">
      <div className="rounded-2xl border border-aura-border bg-aura-warm-white p-8 shadow-card">
        <div className="text-center">
          <UserCheck className="mx-auto h-9 w-9 text-aura-burgundy" aria-hidden="true" />
          <h1 className="mt-3 font-serif text-3xl font-semibold text-aura-charcoal">
            {mode === 'login' ? 'Welcome Back' : 'Create Account'}
          </h1>
          <p className="mt-1 text-sm text-aura-muted">
            {mode === 'login'
              ? 'Sign in to view orders, saved wishlist, and addresses.'
              : 'Join AURA for faster checkout and order tracking.'}
          </p>
        </div>

        <div className="mt-6 grid grid-cols-2 rounded-full border border-aura-border bg-aura-cream p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`rounded-full py-2 transition-colors ${
              mode === 'login' ? 'bg-aura-burgundy text-white' : 'text-aura-charcoal'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
            }}
            className={`rounded-full py-2 transition-colors ${
              mode === 'register' ? 'bg-aura-burgundy text-white' : 'text-aura-charcoal'
            }`}
          >
            Register
          </button>
        </div>

        {!isSupabaseConfigured ? (
          <div className="mt-4">
            <ErrorAlert message="Supabase authentication is not configured in .env." />
          </div>
        ) : null}
        {error ? (
          <div className="mt-4">
            <ErrorAlert message={error} />
          </div>
        ) : null}
        {notice ? (
          <div className="mt-4">
            <SuccessBanner message={notice} />
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
          {mode === 'register' ? (
            <FormField label="Full Name" htmlFor="cust-name" required>
              <input
                id="cust-name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ananya Rao"
                className={inputClassName}
                required
              />
            </FormField>
          ) : null}

          <FormField label="Email Address" htmlFor="cust-email" required>
            <input
              id="cust-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className={inputClassName}
              required
            />
          </FormField>

          <FormField label="Password" htmlFor="cust-password" required>
            <input
              id="cust-password"
              type="password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className={inputClassName}
              required
            />
          </FormField>

          <Button type="submit" loading={busy} disabled={!isSupabaseConfigured} className="w-full">
            {mode === 'login' ? 'Sign In' : 'Create Account'}
          </Button>
        </form>

        <p className="mt-5 text-center text-xs text-aura-muted">
          Prefer to check out without an account?{' '}
          <Link to="/checkout" className="font-semibold text-aura-burgundy hover:underline">
            Continue as guest
          </Link>
        </p>
      </div>
    </div>
  );
}
