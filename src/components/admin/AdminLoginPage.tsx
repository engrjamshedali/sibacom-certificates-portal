import React, { useEffect, useState } from 'react';
import { ArrowLeft, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiFetch } from '../../lib/api.ts';

interface AdminLoginPageProps {
  onNavigate: (path: string) => void;
}

export function AdminLoginPage({ onNavigate }: AdminLoginPageProps) {
  const { loginWithEmailPassword, claimFirstAdmin, loginWithGoogleSSO } = useAuth();
  const [needsFirstRunSetup, setNeedsFirstRunSetup] = useState(false);
  const [defaultEmail, setDefaultEmail] = useState('');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<{ needsFirstRunSetup: boolean; defaultAdminEmail: string }>(
      '/api/auth/bootstrap-status',
      {},
      false,
    )
      .then((res) => {
        if (!active) return;
        setNeedsFirstRunSetup(res.needsFirstRunSetup);
        setDefaultEmail(res.defaultAdminEmail);
        if (res.needsFirstRunSetup) {
          setEmail(res.defaultAdminEmail);
          setFullName('SiBACom Super Administrator');
        }
      })
      .catch(() => {
        // ignore
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (needsFirstRunSetup) {
        if (password.length < 8) {
          throw new Error('Password must be at least 8 characters');
        }
        if (password !== confirmPassword) {
          throw new Error('Passwords do not match');
        }
        await claimFirstAdmin(email, fullName, password);
      } else {
        await loginWithEmailPassword(email, password);
      }
      onNavigate('/admin');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      await loginWithGoogleSSO();
      onNavigate('/admin');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 px-6">
      <div className="max-w-md w-full mx-auto">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0B2545] mb-6 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Public Portal
        </button>

        <div className="bg-white border border-slate-200 rounded-lg p-8">
          <div className="flex items-center gap-3 pb-6 border-b border-slate-200">
            <img
              src="/src/assets/images/sibacom_crest_emblem_1797449267853.jpg"
              alt="SiBACom Seal"
              referrerPolicy="no-referrer"
              className="w-11 h-11 object-contain border border-slate-200 rounded-md p-1"
            />
            <div>
              <h1 className="font-editorial text-2xl font-bold text-[#0B2545]">
                SiBACom Administration
              </h1>
              <p className="text-xs text-slate-500">
                Sukkur IBA University · Authorized Personnel Only
              </p>
            </div>
          </div>

          {error && (
            <div className="mt-5 p-3.5 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
              {error}
            </div>
          )}

          {checking ? (
            <div className="py-10 text-center text-sm text-slate-500">
              Checking authentication configuration...
            </div>
          ) : (
            <>
              <div className="mt-6">
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleGoogleSignIn}
                  className="w-full px-4 py-2.5 border border-slate-300 bg-white text-slate-800 text-sm font-semibold rounded-md hover:bg-slate-50 transition-colors flex items-center justify-center gap-2.5 disabled:opacity-60 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 text-[#0B2545]" />
                  Sign in with Institutional Google Account
                </button>
              </div>

              <div className="my-6 flex items-center gap-3 text-xs text-slate-400">
                <div className="flex-1 border-t border-slate-200" />
                <span>or</span>
                <div className="flex-1 border-t border-slate-200" />
              </div>

              {needsFirstRunSetup && (
                <div className="mb-4 p-3.5 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-900">
                  <div className="font-semibold flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5" />
                    First-Run Super Admin Credential Setup
                  </div>
                  <p className="mt-1 text-amber-800">
                    Set the initial password for <span className="font-mono-code">{defaultEmail}</span> to enable institutional email &amp; password sign-in.
                  </p>
                </div>
              )}

              <form onSubmit={handlePasswordSubmit} className="space-y-4">
                <div>
                  <label htmlFor="admin-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Administrator Email
                  </label>
                  <input
                    id="admin-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@iba-suk.edu.pk"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                  />
                </div>

                {needsFirstRunSetup && (
                  <div>
                    <label htmlFor="admin-fullname" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Full Name
                    </label>
                    <input
                      id="admin-fullname"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                    />
                  </div>
                )}

                <div>
                  <label htmlFor="admin-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {needsFirstRunSetup ? 'Create Password (min 8 chars)' : 'Password'}
                  </label>
                  <input
                    id="admin-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                  />
                </div>

                {needsFirstRunSetup && (
                  <div>
                    <label htmlFor="admin-confirm-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Confirm Password
                    </label>
                    <input
                      id="admin-confirm-password"
                      type="password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full px-4 py-2.5 bg-[#0B2545] text-white text-sm font-semibold rounded-md hover:bg-[#133866] transition-colors flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  <Lock className="w-4 h-4" />
                  {loading
                    ? 'Authenticating...'
                    : needsFirstRunSetup
                      ? 'Initialize Super Admin & Sign In'
                      : 'Sign In'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
