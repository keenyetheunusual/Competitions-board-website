import React, { useState } from 'react';
import { getSupabaseClient, verifyAdminProfile } from '../lib/supabase';
import { AdminProfile, ViewMode } from '../types/competition';
import { School, ShieldAlert, Lock, Mail, ArrowLeft, Loader2, AlertCircle } from 'lucide-react';
import { ThemeToggle } from '../components/ThemeToggle';

interface AdminLoginViewProps {
  onLoginSuccess: (profile: AdminProfile) => void;
  onNavigate: (view: ViewMode) => void;
}

export const AdminLoginView: React.FC<AdminLoginViewProps> = ({
  onLoginSuccess,
  onNavigate,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMessage('Please provide both your administrator email and password.');
      return;
    }

    setIsLoading(true);

    try {
      const client = await getSupabaseClient();
      if (!client) {
        setErrorMessage('Unable to connect to Supabase authentication service. Please check connection.');
        setIsLoading(false);
        return;
      }

      // 1. Supabase Authentication
      const { data: authData, error: authError } = await client.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });

      if (authError || !authData.user) {
        setErrorMessage(authError?.message || 'Invalid administrator login credentials.');
        setIsLoading(false);
        return;
      }

      // 2. Strict Administrator Role Verification in public.admin_users
      // Note: Must confirm both user ID and authorized role, never relying solely on auth
      const verification = await verifyAdminProfile(client, authData.user.id);

      if (!verification.verified || !verification.profile) {
        // Immediate signout upon verification failure
        await client.auth.signOut();
        setErrorMessage(
          verification.error ||
            'Access Denied: Your account is authenticated, but is not registered in the Competitions Board administrative roster.'
        );
        setIsLoading(false);
        return;
      }

      // 3. Authorized success
      onLoginSuccess(verification.profile);
    } catch (err: any) {
      setErrorMessage(err.message || 'An unexpected authentication error occurred.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-[75vh] flex items-center justify-center py-10 px-4 sm:px-6">
      <div className="max-w-md w-full space-y-6">
        {/* Back Link + Theme Switcher */}
        <div className="flex items-center justify-between gap-3">
          <button
            onClick={() => onNavigate('dashboard')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-brand-primary dark:hover:text-blue-400 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Return to Public Website</span>
          </button>

          <ThemeToggle variant="header" showLabelsOnMobile />
        </div>

        {/* Card */}
        <div className="bg-white dark:bg-ink-raised rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-sm p-6 sm:p-8 space-y-6">
          {/* Header */}
          <div className="text-center space-y-2">
            <div className="w-12 h-12 rounded-xl bg-brand-primary text-white flex items-center justify-center mx-auto shadow-md border border-brand-gold/50">
              <School className="w-6 h-6 text-brand-gold" />
            </div>
            <div className="space-y-0.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-brand-primary dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 px-2.5 py-0.5 rounded-full border border-blue-200 dark:border-blue-800/70">
                Authorized Personnel Only
              </span>
              <h1 className="text-xl sm:text-2xl font-extrabold text-brand-primary dark:text-white tracking-tight pt-1">
                Board Administration Portal
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Faculty of Law, University of Uyo
              </p>
            </div>
          </div>

          {/* Error Banner */}
          {errorMessage && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 text-rose-800 dark:text-rose-200 text-xs flex items-start gap-2.5 animate-fadeIn">
              <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5 leading-relaxed">
                <span className="font-bold">Access Verification Notice</span>
                <p className="text-rose-700 dark:text-rose-300">{errorMessage}</p>
              </div>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
                Staff / Administrator Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@uniuyo.edu.ng"
                  required
                  autoComplete="email"
                  className="w-full pl-9 pr-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-600 focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-500 focus:border-transparent bg-slate-50/50 dark:bg-ink-sunken hover:bg-white dark:hover:bg-ink-raised dark:text-slate-100 dark:placeholder:text-slate-500 transition-colors"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  required
                  autoComplete="current-password"
                  className="w-full pl-9 pr-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-600 focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-500 focus:border-transparent bg-slate-50/50 dark:bg-ink-sunken hover:bg-white dark:hover:bg-ink-raised dark:text-slate-100 dark:placeholder:text-slate-500 transition-colors"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full mt-2 py-2.5 px-4 rounded-xl bg-brand-primary dark:bg-blue-500 hover:bg-brand-secondary dark:hover:bg-blue-400 text-white dark:text-slate-950 font-bold text-sm shadow-sm transition-all duration-150 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-brand-gold" />
                  <span>Verifying Credentials...</span>
                </>
              ) : (
                <span>Sign In to Admin Portal</span>
              )}
            </button>
          </form>

          {/* Security footnote */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-700/80 flex items-center gap-2 text-[11px] text-slate-400 dark:text-slate-500 justify-center">
            <AlertCircle className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
            <span>Administrative logins are tracked and governed by PostgreSQL RLS.</span>
          </div>
        </div>
      </div>
    </div>
  );
};
