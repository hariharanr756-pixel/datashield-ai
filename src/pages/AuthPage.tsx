import React, { useState } from 'react';
import { ArrowLeft, KeyRound, ShieldCheck, UserPlus } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { Button, FieldInput, Panel } from '../components/ui/primitives';
import { useAuth } from '../context/AuthContext';

interface AuthPageProps {
  onBackToLanding: () => void;
}

export function AuthPage({ onBackToLanding }: AuthPageProps) {
  const { loginWithGoogle, loginLocal, registerLocal, loading, error, clearError } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [organization, setOrganization] = useState('AI Security Research Lab');
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearError();
    try {
      if (mode === 'login') {
        await loginLocal(email, password);
      } else {
        if (password.length < 8) {
          setLocalError('Password must be at least 8 characters long.');
          return;
        }
        await registerLocal({ email, displayName, password, organization });
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Authentication failed.');
    }
  };

  const handleGoogle = async () => {
    setLocalError(null);
    clearError();
    try {
      await loginWithGoogle();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Google Sign-In was cancelled or failed.');
    }
  };

  const activeError = localError || error;

  return (
    <div className="min-h-screen bg-[#050a14] text-slate-100 flex flex-col">
      <header className="border-b border-slate-800/80 px-6 py-4 flex items-center justify-between">
        <BrandLogo />
        <button
          type="button"
          onClick={onBackToLanding}
          className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Website
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md space-y-6">
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-bold text-white tracking-tight">
              {mode === 'login' ? 'Sign in to DATASHIELD AI' : 'Create Research Workspace Account'}
            </h1>
            <p className="text-sm text-slate-400">
              {mode === 'login'
                ? 'Authenticate with Google or your local workspace credentials to manage datasets, experiments, and audit trails.'
                : 'Register a local PostgreSQL-backed research account with scrypt password hashing.'}
            </p>
          </div>

          <Panel className="p-6 space-y-5">
            <Button
              type="button"
              variant="secondary"
              className="w-full"
              onClick={handleGoogle}
              disabled={loading}
            >
              <ShieldCheck className="w-4 h-4 text-cyan-400" />
              Continue with Google Sign-In
            </Button>

            <div className="flex items-center gap-3 text-xs text-slate-500">
              <div className="h-px flex-1 bg-slate-800" />
              <span>or use workspace credentials</span>
              <div className="h-px flex-1 bg-slate-800" />
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 rounded-md bg-[#060c18] border border-slate-800/80">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setLocalError(null);
                  clearError();
                }}
                className={`py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                  mode === 'login'
                    ? 'bg-[#122038] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setLocalError(null);
                  clearError();
                }}
                className={`py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                  mode === 'register'
                    ? 'bg-[#122038] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Register
              </button>
            </div>

            {activeError && (
              <div className="rounded-md border border-red-500/40 bg-red-950/30 px-3.5 py-2.5 text-xs text-red-200">
                {activeError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Full Name
                    </label>
                    <FieldInput
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Dr. Elena Vance"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Organization / Lab
                    </label>
                    <FieldInput
                      type="text"
                      required
                      value={organization}
                      onChange={(e) => setOrganization(e.target.value)}
                      placeholder="AI Security Research Lab"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Email Address
                </label>
                <FieldInput
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="researcher@institution.edu"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Password
                </label>
                <FieldInput
                  type="password"
                  required
                  minLength={mode === 'register' ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter password'}
                />
              </div>

              <Button type="submit" className="w-full" disabled={loading}>
                {mode === 'login' ? (
                  <>
                    <KeyRound className="w-4 h-4" />
                    {loading ? 'Authenticating...' : 'Sign In'}
                  </>
                ) : (
                  <>
                    <UserPlus className="w-4 h-4" />
                    {loading ? 'Creating Account...' : 'Create Account'}
                  </>
                )}
              </Button>
            </form>
          </Panel>

          <p className="text-xs text-slate-500 text-center">
            Sessions use server-verified Bearer tokens held strictly in browser memory. Passwords are salted and hashed with scrypt on the server.
          </p>
        </div>
      </main>
    </div>
  );
}
