import { useEffect, useState } from 'react';
import { ArrowLeft, Lock, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api.ts';

interface AdminLoginPageProps {
  siteName: string;
  onAuthenticated: (token: string, username: string) => void;
  onBack: () => void;
}

export function AdminLoginPage({ siteName, onAuthenticated, onBack }: AdminLoginPageProps) {
  const [checking, setChecking] = useState(true);
  const [setupRequired, setSetupRequired] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = `Admin Sign In – ${siteName}`;
    let active = true;
    api
      .getAdminStatus(null)
      .then((status) => {
        if (!active) return;
        setSetupRequired(status.setupRequired);
      })
      .catch(() => {
        if (active) setError('Could not connect to authentication service.');
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [siteName]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (setupRequired) {
      if (password.length < 8) {
        setError('Password must be at least 8 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const result = setupRequired
        ? await api.setupAdmin(username.trim(), password)
        : await api.loginAdmin(username.trim(), password);
      onAuthenticated(result.token, result.username);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#05070B] flex flex-col justify-center px-4 py-12">
      <div className="mx-auto w-full max-w-md space-y-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-400 hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to {siteName}</span>
        </button>

        <div className="rounded-2xl border border-slate-800 bg-[#0B0F17] p-8 space-y-6">
          <div className="space-y-2">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600/15 text-blue-400 border border-blue-500/30">
              {setupRequired ? <ShieldCheck className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-white">
              {setupRequired ? 'Set Up Admin Account' : 'Admin Sign In'}
            </h1>
            <p className="text-sm text-slate-400">
              {setupRequired
                ? 'Create the initial administrator credentials to lock and manage Software Hub.'
                : `Sign in to manage ${siteName} listings, categories, uploads, and site settings.`}
            </p>
          </div>

          {checking ? (
            <div className="py-8 space-y-3">
              <div className="h-11 rounded-lg bg-slate-800/70 animate-pulse" />
              <div className="h-11 rounded-lg bg-slate-800/70 animate-pulse" />
              <div className="h-11 rounded-lg bg-blue-900/40 animate-pulse" />
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-500/40 bg-red-950/30 px-3.5 py-2.5 text-sm text-red-200"
                >
                  {error}
                </div>
              )}

              <div>
                <label htmlFor="admin-username" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Username
                </label>
                <input
                  id="admin-username"
                  type="text"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="h-11 w-full rounded-lg border border-slate-700 bg-[#05070B] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div>
                <label htmlFor="admin-password" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Password
                </label>
                <input
                  id="admin-password"
                  type="password"
                  autoComplete={setupRequired ? 'new-password' : 'current-password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-11 w-full rounded-lg border border-slate-700 bg-[#05070B] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              {setupRequired && (
                <div>
                  <label
                    htmlFor="admin-confirm-password"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Confirm Password
                  </label>
                  <input
                    id="admin-confirm-password"
                    type="password"
                    autoComplete="new-password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="h-11 w-full rounded-lg border border-slate-700 bg-[#05070B] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 rounded-lg bg-blue-600 text-sm font-semibold text-white hover:bg-blue-500 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {submitting
                  ? setupRequired
                    ? 'Creating Account...'
                    : 'Signing In...'
                  : setupRequired
                    ? 'Create Admin Account'
                    : 'Sign In to Dashboard'}
              </button>
            </form>
          )}
        </div>

        <p className="text-center text-xs text-slate-500">
          Protected with salted password hashing, session verification, and login rate limiting.
        </p>
      </div>
    </div>
  );
}
