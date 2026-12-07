/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
import { Competition, ViewMode, AdminProfile } from './types/competition';
import { SAMPLE_COMPETITIONS } from './data/competitions';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { DashboardView } from './views/DashboardView';
import { CompetitionsListView } from './views/CompetitionsListView';
import { CompetitionDetailsView } from './views/CompetitionDetailsView';
import { CalendarView } from './views/CalendarView';
import { AdminLoginView } from './views/AdminLoginView';
import { AdminDashboardView } from './views/AdminDashboardView';
import { fetchCompetitionsFromApi } from './services/competitionsService';
import { fetchPublicInterestStatuses } from './services/interestService';
import { getSupabaseClient, verifyAdminProfile } from './lib/supabase';
import { Database, AlertTriangle, RefreshCw, CheckCircle2, Sparkles, Shield, Lock, ArrowLeft } from 'lucide-react';

function readCompetitionIdFromUrl(): string | null {
  try {
    const val = new URLSearchParams(window.location.search).get('competition');
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

function updateUrlCompetitionParam(competitionId: string | null, replace = false) {
  try {
    const url = new URL(window.location.href);
    const current = url.searchParams.get('competition');
    if (competitionId) {
      if (current === competitionId) return;
      url.searchParams.set('competition', competitionId);
    } else {
      if (!current) return;
      url.searchParams.delete('competition');
    }
    if (replace) {
      window.history.replaceState({}, '', url.toString());
    } else {
      window.history.pushState({}, '', url.toString());
    }
  } catch {}
}

export default function App() {
  const initialRequestedId = readCompetitionIdFromUrl();
  const [currentView, setCurrentView] = useState<ViewMode>(
    initialRequestedId ? 'details' : 'dashboard'
  );
  const [selectedCompetition, setSelectedCompetition] = useState<Competition | null>(null);
  const [requestedCompetitionId, setRequestedCompetitionId] = useState<string | null>(
    initialRequestedId
  );
  const [unavailableCompetitionId, setUnavailableCompetitionId] = useState<string | null>(null);
  
  // Public data states
  const [liveCompetitions, setLiveCompetitions] = useState<Competition[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isSupabaseConnected, setIsSupabaseConnected] = useState<boolean>(false);
  const [showSamplePreview, setShowSamplePreview] = useState<boolean>(false);

  // Administrator authentication & session states
  const [adminProfile, setAdminProfile] = useState<AdminProfile | null>(null);

  // Load public competitions data from backend Supabase proxy
  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await fetchCompetitionsFromApi();
      setIsSupabaseConnected(result.connected);

      if (result.error && !result.connected) {
        setError(result.error);
        setLiveCompetitions([]);
      } else {
        const publishedOnly = result.competitions.filter((c) => c.isPublished !== false);
        setLiveCompetitions(publishedOnly);

        const urlId = readCompetitionIdFromUrl();
        if (urlId) {
          const match = publishedOnly.find((c) => c.id === urlId);
          if (match) {
            setSelectedCompetition(match);
            setUnavailableCompetitionId(null);
            setCurrentView('details');
          } else {
            setSelectedCompetition(null);
            setUnavailableCompetitionId(urlId);
            setCurrentView('details');
          }
        } else {
          setUnavailableCompetitionId(null);
          setSelectedCompetition((prev) => {
            if (prev) {
              const refreshed = publishedOnly.find((c) => c.id === prev.id);
              if (refreshed) return refreshed;
            }
            return publishedOnly.length > 0 ? publishedOnly[0] : SAMPLE_COMPETITIONS[0];
          });
        }
      }
    } catch (err: any) {
      setError(err.message || 'Failed to fetch competitions');
      setIsSupabaseConnected(false);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Keep public EOI Open / Closed indicators synced when revisiting discovery views
  useEffect(() => {
    if (
      (currentView !== 'dashboard' && currentView !== 'competitions') ||
      liveCompetitions.length === 0
    ) {
      return;
    }

    let cancelled = false;
    fetchPublicInterestStatuses().then((res) => {
      if (cancelled || !res.configured) return;
      setLiveCompetitions((prev) => {
        let changed = false;
        const next = prev.map((comp) => {
          const updatedOpen = res.statuses[comp.id] === true;
          const updatedClosesAt =
            res.deadlines && Object.prototype.hasOwnProperty.call(res.deadlines, comp.id)
              ? res.deadlines[comp.id] ?? null
              : comp.eoiClosesAt ?? null;
          if (
            Boolean(comp.eoiOpen) !== updatedOpen ||
            (comp.eoiClosesAt ?? null) !== updatedClosesAt
          ) {
            changed = true;
            return {
              ...comp,
              eoiOpen: updatedOpen,
              eoiClosesAt: updatedClosesAt,
            };
          }
          return comp;
        });
        return changed ? next : prev;
      });
    });

    return () => {
      cancelled = true;
    };
  }, [currentView, liveCompetitions.length]);

  // Synchronize direct URL navigation via browser Back/Forward buttons
  useEffect(() => {
    const handlePopState = () => {
      const urlId = readCompetitionIdFromUrl();
      setRequestedCompetitionId(urlId);
      if (urlId) {
        const sourceList =
          liveCompetitions.length > 0
            ? liveCompetitions
            : showSamplePreview
            ? SAMPLE_COMPETITIONS
            : [];
        const match = sourceList.find((c) => c.id === urlId) || null;
        if (match) {
          setSelectedCompetition(match);
          setUnavailableCompetitionId(null);
        } else {
          setSelectedCompetition(null);
          setUnavailableCompetitionId(urlId);
        }
        setCurrentView('details');
      } else {
        setUnavailableCompetitionId(null);
        setCurrentView((prev) => (prev === 'details' ? 'competitions' : prev));
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [liveCompetitions, showSamplePreview]);

  // Session persistence and role verification on mount
  useEffect(() => {
    let isMounted = true;

    const initAuthSession = async () => {
      const client = await getSupabaseClient();
      if (!client) return;

      try {
        const { data: { session } } = await client.auth.getSession();
        if (session?.user) {
          // Strict verification in public.admin_users
          const verification = await verifyAdminProfile(client, session.user.id);
          if (isMounted) {
            if (verification.verified && verification.profile) {
              setAdminProfile(verification.profile);
            } else {
              // Sign out if not in admin roster
              await client.auth.signOut();
              setAdminProfile(null);
            }
          }
        }

        // Listen for Supabase Auth state changes
        const { data: { subscription } } = client.auth.onAuthStateChange(async (event, session) => {
          if (event === 'SIGNED_OUT' || !session?.user) {
            if (isMounted) {
              setAdminProfile(null);
              setCurrentView((prev) => (prev === 'admin-dashboard' ? 'admin-login' : prev));
            }
          } else if (session?.user && (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED')) {
            const verification = await verifyAdminProfile(client, session.user.id);
            if (isMounted) {
              if (verification.verified && verification.profile) {
                setAdminProfile(verification.profile);
              } else {
                await client.auth.signOut();
                setAdminProfile(null);
              }
            }
          }
        });

        return () => {
          subscription.unsubscribe();
        };
      } catch (err) {
        console.error('Error verifying auth session:', err);
      }
    };

    initAuthSession();

    return () => {
      isMounted = false;
    };
  }, []);

  const handleNavigate = (view: ViewMode) => {
    if (view !== 'details') {
      updateUrlCompetitionParam(null);
      setRequestedCompetitionId(null);
      setUnavailableCompetitionId(null);
    }
    setCurrentView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectCompetition = (comp: Competition) => {
    setSelectedCompetition(comp);
    setRequestedCompetitionId(comp.id);
    setUnavailableCompetitionId(null);
    updateUrlCompetitionParam(comp.id);
    setCurrentView('details');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLoginSuccess = (profile: AdminProfile) => {
    updateUrlCompetitionParam(null, true);
    setRequestedCompetitionId(null);
    setUnavailableCompetitionId(null);
    setAdminProfile(profile);
    setCurrentView('admin-dashboard');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLogout = async () => {
    const client = await getSupabaseClient();
    if (client) {
      await client.auth.signOut();
    }
    updateUrlCompetitionParam(null, true);
    setRequestedCompetitionId(null);
    setUnavailableCompetitionId(null);
    setAdminProfile(null);
    setCurrentView('dashboard');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Active dataset: if live records exist, use them. Otherwise, if user enabled sample preview, use sample.
  const activeCompetitions = liveCompetitions.length > 0 
    ? liveCompetitions 
    : (showSamplePreview ? SAMPLE_COMPETITIONS : []);

  // Determine whether to show public navigation status bar
  const isPublicView = currentView !== 'admin-login' && currentView !== 'admin-dashboard';

  return (
    <div className="min-h-screen flex flex-col bg-brand-bg dark:bg-[#071124] text-slate-900 dark:text-slate-100 font-sans antialiased selection:bg-brand-primary dark:selection:bg-blue-600 selection:text-white transition-colors duration-200">
      {/* Institutional Top Navbar */}
      <Navbar
        currentView={currentView}
        onNavigate={handleNavigate}
        totalCompetitionsCount={activeCompetitions.length}
      />

      {/* Supabase Status Banner (Only on public view pages) */}
      {isPublicView && (
        <div className="bg-brand-surface/90 dark:bg-[#0C1933]/95 border-b border-brand-light/40 dark:border-slate-800 px-4 py-2 text-xs">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Database className="w-3.5 h-3.5 text-brand-primary dark:text-blue-400" />
              <span className="font-semibold text-slate-700 dark:text-slate-200">Supabase Integration:</span>
              {isLoading ? (
                <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                  <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse"></span>
                  <span>Connecting to public.public_competitions...</span>
                </span>
              ) : isSupabaseConnected ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Connected</span>
                  <span className="text-slate-400 dark:text-slate-500">•</span>
                  <span className="text-slate-600 dark:text-slate-300">
                    {liveCompetitions.length === 1 
                      ? '1 live competition loaded' 
                      : `${liveCompetitions.length} live competitions loaded`}
                  </span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400 font-medium">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>Connection pending</span>
                </span>
              )}
            </div>

            <div className="flex items-center gap-3">
              {liveCompetitions.length === 0 && !isLoading && isSupabaseConnected && (
                <button
                  onClick={() => setShowSamplePreview(!showSamplePreview)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white dark:bg-[#122242] border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 text-slate-700 dark:text-slate-200 hover:text-brand-primary dark:hover:text-blue-300 font-semibold text-[11px] transition-colors shadow-2xs"
                >
                  <Sparkles className="w-3 h-3 text-amber-500" />
                  <span>{showSamplePreview ? 'Hide Sample Preview' : 'Preview with Sample Roster'}</span>
                </button>
              )}
              {adminProfile && (
                <button
                  onClick={() => handleNavigate('admin-dashboard')}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-brand-primary dark:bg-blue-700 text-white text-[11px] font-bold hover:bg-brand-secondary dark:hover:bg-blue-600 transition-colors"
                >
                  <Shield className="w-3 h-3 text-brand-gold" />
                  <span>Admin Portal</span>
                </button>
              )}
              <button
                onClick={loadData}
                disabled={isLoading}
                title="Refresh from Supabase"
                className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 hover:text-brand-primary dark:hover:text-blue-300 font-medium transition-colors"
              >
                <RefreshCw className={`w-3 h-3 ${isLoading ? 'animate-spin text-brand-primary dark:text-blue-400' : ''}`} />
                <span className="hidden sm:inline">Refresh</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {/* ========================================================= */}
        {/* Protected Admin Routes                                    */}
        {/* ========================================================= */}
        
        {/* Admin Login Route */}
        {currentView === 'admin-login' && (
          adminProfile ? (
            <AdminDashboardView
              adminProfile={adminProfile}
              onLogout={handleLogout}
              onNavigate={handleNavigate}
              onCompetitionsUpdated={loadData}
            />
          ) : (
            <AdminLoginView
              onLoginSuccess={handleLoginSuccess}
              onNavigate={handleNavigate}
            />
          )
        )}

        {/* Protected Admin Dashboard Route (Route Guard enforced) */}
        {currentView === 'admin-dashboard' && (
          adminProfile ? (
            <AdminDashboardView
              adminProfile={adminProfile}
              onLogout={handleLogout}
              onNavigate={handleNavigate}
              onCompetitionsUpdated={loadData}
            />
          ) : (
            <AdminLoginView
              onLoginSuccess={handleLoginSuccess}
              onNavigate={handleNavigate}
            />
          )
        )}

        {/* ========================================================= */}
        {/* Public Website Routes (Unchanged)                         */}
        {/* ========================================================= */}

        {isPublicView && (
          <>
            {/* Loading State */}
            {isLoading && (
              <div className="py-16 text-center space-y-4 animate-fadeIn">
                <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/60 border border-blue-100 dark:border-blue-800/70 flex items-center justify-center mx-auto text-brand-primary dark:text-blue-300 shadow-xs">
                  <RefreshCw className="w-6 h-6 animate-spin text-brand-primary dark:text-blue-400" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">Connecting to Supabase</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                    Retrieving published legal and academic competitions from <code className="font-mono text-slate-700 dark:text-slate-200">public.public_competitions</code>...
                  </p>
                </div>
              </div>
            )}

            {/* Error State */}
            {!isLoading && error && !isSupabaseConnected && (
              <div className="bg-white dark:bg-[#0E1B36] rounded-2xl border border-rose-200 dark:border-rose-800/70 p-6 sm:p-8 shadow-xs text-center space-y-4 animate-fadeIn">
                <div className="w-12 h-12 rounded-full bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800/70 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div className="space-y-1 max-w-md mx-auto">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Unable to Connect to Supabase</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    The application could not reach the Supabase view. Please verify that your Supabase credentials are set and the schema has been executed.
                  </p>
                  <p className="text-xs font-mono bg-slate-100 dark:bg-[#081226] text-slate-700 dark:text-slate-300 p-2.5 rounded-lg text-left mt-2 break-words border border-slate-200/70 dark:border-slate-700/70">
                    {error}
                  </p>
                </div>
                <div className="flex items-center justify-center gap-3 pt-2">
                  <button
                    onClick={loadData}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-brand-primary dark:bg-blue-700 text-white text-xs font-bold rounded-lg hover:bg-brand-secondary dark:hover:bg-blue-600 transition-colors shadow-2xs cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Retry Connection</span>
                  </button>
                  <button
                    onClick={() => {
                      setShowSamplePreview(true);
                      setError(null);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                  >
                    <span>Continue in Offline Mode</span>
                  </button>
                </div>
              </div>
            )}

            {/* Direct URL Unavailable State (Unpublished or Nonexistent Competition) */}
            {!isLoading &&
              currentView === 'details' &&
              (unavailableCompetitionId || requestedCompetitionId) &&
              !selectedCompetition && (
                <div className="bg-white dark:bg-[#0E1B36] rounded-2xl border border-slate-200 dark:border-slate-700/80 p-8 sm:p-12 shadow-xs text-center space-y-5 animate-fadeIn max-w-2xl mx-auto">
                  <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center mx-auto">
                    <Lock className="w-7 h-7" />
                  </div>
                  <div className="space-y-2 max-w-md mx-auto">
                    <h2 className="text-xl font-extrabold text-brand-primary dark:text-white">
                      Competition Unavailable
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      This competition record could not be found or is not currently published for public viewing.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                    <button
                      onClick={() => handleNavigate('competitions')}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-primary dark:bg-blue-700 hover:bg-brand-secondary dark:hover:bg-blue-600 text-white font-bold text-xs shadow-xs transition-colors cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4 text-brand-gold" />
                      <span>Browse Published Competitions</span>
                    </button>
                    <button
                      onClick={() => handleNavigate('dashboard')}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs transition-colors cursor-pointer"
                    >
                      <span>Return to Dashboard</span>
                    </button>
                  </div>
                </div>
              )}

            {/* Empty State (Supabase Connected but 0 published records in view, and sample preview not toggled) */}
            {!isLoading &&
              !error &&
              liveCompetitions.length === 0 &&
              !showSamplePreview &&
              !(currentView === 'details' && (unavailableCompetitionId || requestedCompetitionId) && !selectedCompetition) && (
              <div className="bg-white dark:bg-[#0E1B36] rounded-2xl border border-slate-200 dark:border-slate-700/80 p-8 sm:p-12 shadow-xs text-center space-y-5 animate-fadeIn">
                <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/70 text-emerald-700 dark:text-emerald-400 flex items-center justify-center mx-auto shadow-2xs">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <div className="space-y-2 max-w-md mx-auto">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-900 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 text-xs font-bold">
                    <span>Supabase Connected Successfully</span>
                  </div>
                  <h2 className="text-xl font-bold text-brand-primary dark:text-white">
                    No Published Competitions Available
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    The connection to your Supabase project was verified with HTTP 200, and <code className="font-mono text-slate-800 dark:text-slate-200">public.public_competitions</code> is ready.
                    Published competitions will appear here once released by the Competitions Board.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    onClick={() => setShowSamplePreview(true)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-primary dark:bg-blue-700 hover:bg-brand-secondary dark:hover:bg-blue-600 text-white font-bold text-xs shadow-xs transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-brand-gold" />
                    <span>Preview with Sample Competitions</span>
                  </button>
                  <button
                    onClick={loadData}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Check for New Records</span>
                  </button>
                </div>
              </div>
            )}

            {/* Render Public Views when activeCompetitions has data */}
            {!isLoading &&
              activeCompetitions.length > 0 &&
              !(currentView === 'details' && (unavailableCompetitionId || requestedCompetitionId) && !selectedCompetition) && (
              <>
                {showSamplePreview && liveCompetitions.length === 0 && (
                  <div className="mb-6 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 text-amber-900 dark:text-amber-200 text-xs flex flex-wrap items-center justify-between gap-3 animate-fadeIn">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                      <span>
                        <strong>Sample Preview Active:</strong> Demonstrating UI layouts with sample moot competitions. Your live Supabase database is connected (0 published records currently in <code className="font-mono font-bold">public.public_competitions</code>).
                      </span>
                    </div>
                    <button
                      onClick={() => setShowSamplePreview(false)}
                      className="font-bold underline text-amber-900 dark:text-amber-200 hover:text-amber-800 dark:hover:text-amber-100 text-xs shrink-0 cursor-pointer"
                    >
                      Return to Empty Database State
                    </button>
                  </div>
                )}

                {currentView === 'dashboard' && (
                  <DashboardView
                    competitions={activeCompetitions}
                    onNavigate={handleNavigate}
                    onSelectCompetition={handleSelectCompetition}
                  />
                )}

                {currentView === 'competitions' && (
                  <CompetitionsListView
                    competitions={activeCompetitions}
                    onSelectCompetition={handleSelectCompetition}
                    onNavigate={handleNavigate}
                  />
                )}

                {currentView === 'details' && selectedCompetition && (
                  <CompetitionDetailsView
                    competition={selectedCompetition}
                    onBack={() => handleNavigate('competitions')}
                    onNavigate={handleNavigate}
                  />
                )}

                {currentView === 'calendar' && (
                  <CalendarView
                    competitions={activeCompetitions}
                    onSelectCompetition={handleSelectCompetition}
                    onNavigate={handleNavigate}
                  />
                )}
              </>
            )}
          </>
        )}
      </main>

      {/* University Institutional Footer */}
      <Footer onNavigate={handleNavigate} />
    </div>
  );
}
