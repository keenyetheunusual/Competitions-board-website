import React, { useEffect, useState } from 'react';
import { Competition, ViewMode } from '../types/competition';
import { StatusBadge } from '../components/StatusBadge';
import {
  Trophy,
  CheckCircle,
  Clock,
  FileText,
  Calendar,
  ArrowRight,
  MapPin,
  Users,
  ChevronRight,
  AlertTriangle,
  Sparkles,
  Search,
  MessageSquarePlus,
} from 'lucide-react';
import { parseIsoLocalDate } from '../utils/dateFormat';
import {
  formatEoiCountdown,
  formatLagosDeadlineDisplay,
  isEffectiveEoiOpen,
} from '../utils/eoiDeadline';

interface DashboardViewProps {
  competitions: Competition[];
  onNavigate: (view: ViewMode) => void;
  onSelectCompetition: (comp: Competition) => void;
}

interface DeadlineItem {
  id: string;
  competitionId: string;
  competitionName: string;
  abbreviation: string;
  type: 'Registration' | 'Memorial/Brief';
  deadlineText: string;
  deadlineIso: string;
  registeredStatus: boolean;
  daysRemaining: number;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  competitions,
  onNavigate,
  onSelectCompetition,
}) => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  const visibleCompetitions = competitions.filter((c) => c.isPublished !== false);
  const openOpportunities = visibleCompetitions.filter((c) =>
    isEffectiveEoiOpen(c.eoiOpen === true, c.eoiClosesAt, nowMs)
  );

  // Compute stats
  const totalCompetitions = visibleCompetitions.length;
  const registeredCompetitions = visibleCompetitions.filter((c) => c.registeredStatus).length;
  const registeredPercentage = Math.round((registeredCompetitions / totalCompetitions) * 100) || 0;

  // Compute upcoming deadlines relative to current date
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const allDeadlines: DeadlineItem[] = [];

  visibleCompetitions.forEach((c) => {
    const regDate = parseIsoLocalDate(c.registrationDeadlineIso);
    if (regDate) {
      const regDiffDays = Math.ceil((regDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      allDeadlines.push({
        id: `${c.id}-reg`,
        competitionId: c.id,
        competitionName: c.name,
        abbreviation: c.abbreviation,
        type: 'Registration',
        deadlineText: c.registrationDeadline,
        deadlineIso: c.registrationDeadlineIso,
        registeredStatus: c.registeredStatus,
        daysRemaining: regDiffDays,
      });
    }

    const memDate = parseIsoLocalDate(c.memorialDeadlineIso);
    if (memDate) {
      const memDiffDays = Math.ceil((memDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      allDeadlines.push({
        id: `${c.id}-mem`,
        competitionId: c.id,
        competitionName: c.name,
        abbreviation: c.abbreviation,
        type: 'Memorial/Brief',
        deadlineText: c.memorialDeadline,
        deadlineIso: c.memorialDeadlineIso,
        registeredStatus: c.registeredStatus,
        daysRemaining: memDiffDays,
      });
    }
  });

  // Filter only upcoming or future deadlines, sorted by closest date
  const upcomingDeadlines = allDeadlines
    .filter((d) => d.daysRemaining >= 0)
    .sort((a, b) => a.daysRemaining - b.daysRemaining);

  const upcomingRegistrations = upcomingDeadlines.filter((d) => d.type === 'Registration');
  const upcomingMemorials = upcomingDeadlines.filter((d) => d.type === 'Memorial/Brief');
  const upcomingRegistrationCount = upcomingRegistrations.length;
  const upcomingMemorialCount = upcomingMemorials.length;
  const nearestReg = upcomingRegistrations[0];
  const nearestMem = upcomingMemorials[0];

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Welcome & University Banner */}
      <div className="bg-gradient-to-r from-brand-primary via-brand-hero-mid to-brand-hero-end rounded-2xl p-6 sm:p-8 text-white shadow-md relative overflow-hidden border border-brand-deep/40">
        <div className="absolute top-0 right-0 -mt-10 -mr-10 w-72 h-72 bg-white/5 rounded-full blur-2xl pointer-events-none"></div>
        <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-xs text-brand-gold text-xs font-semibold tracking-wide border border-brand-gold/30">
              <Sparkles className="w-3.5 h-3.5 text-brand-gold" />
              <span>Competitions Information Portal</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
              Team Uniuyo Competitions Hub
            </h1>
            <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
              Welcome to the official Competitions Hub for the Faculty of Law, University of Uyo. Explore upcoming national and international moot, arbitration and academic competitions. Access case problems and rules, track deadlines, and follow our student advocacy programmes.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => onNavigate('competitions')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-gold hover:bg-brand-gold-hover text-brand-primary font-bold text-sm shadow-sm transition-all duration-150 cursor-pointer"
            >
              <span>Explore Competitions</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => onNavigate('calendar')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/20 text-white font-semibold text-sm border border-white/20 transition-all duration-150 cursor-pointer"
            >
              <Calendar className="w-4 h-4 text-brand-gold" />
              <span>Competitions Calendar</span>
            </button>
          </div>
        </div>
      </div>

      {/* 4 Required Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* Metric 1: Total Competitions */}
        <div className="bg-white dark:bg-[#0E1B36] rounded-xl border border-slate-200/90 dark:border-slate-700/80 p-5 shadow-xs hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Competitions
            </p>
            <div className="w-10 h-10 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-brand-primary dark:text-blue-400 flex items-center justify-center border border-blue-100 dark:border-blue-800/70">
              <Trophy className="w-5 h-5 text-brand-primary dark:text-blue-400" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-brand-primary dark:text-white">{totalCompetitions}</span>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">on official roster</span>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
            <span className="text-slate-500 dark:text-slate-400">International & National</span>
            <button
              onClick={() => onNavigate('competitions')}
              className="font-semibold text-brand-primary dark:text-blue-400 hover:underline cursor-pointer"
            >
              Explore &rarr;
            </button>
          </div>
        </div>

        {/* Metric 2: Competitions Registered For */}
        <div className="bg-white dark:bg-[#0E1B36] rounded-xl border border-slate-200/90 dark:border-slate-700/80 p-5 shadow-xs hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Competitions Registered For
            </p>
            <div className="w-10 h-10 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center border border-emerald-100 dark:border-emerald-800/70">
              <CheckCircle className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-emerald-700 dark:text-emerald-400">{registeredCompetitions}</span>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/60">
              {registeredPercentage}% Confirmed
            </span>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
            <span className="text-slate-500 dark:text-slate-400">{totalCompetitions - registeredCompetitions} pending registration</span>
            <span className="font-semibold text-emerald-700 dark:text-emerald-400">Team Uniuyo Active</span>
          </div>
        </div>

        {/* Metric 3: Upcoming Registration Deadlines */}
        <div className="bg-white dark:bg-[#0E1B36] rounded-xl border border-slate-200/90 dark:border-slate-700/80 p-5 shadow-xs hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Upcoming Reg. Deadlines
            </p>
            <div className="w-10 h-10 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center border border-amber-100 dark:border-amber-800/70">
              <Clock className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-amber-700 dark:text-amber-400">{upcomingRegistrationCount}</span>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">pending closures</span>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 gap-2">
            <span className="text-slate-500 dark:text-slate-400">Nearest:</span>
            <span className="font-semibold text-amber-700 dark:text-amber-300 truncate">
              {nearestReg ? `${nearestReg.deadlineText} (${nearestReg.abbreviation})` : 'None scheduled'}
            </span>
          </div>
        </div>

        {/* Metric 4: Upcoming Memorial/Brief Deadlines */}
        <div className="bg-white dark:bg-[#0E1B36] rounded-xl border border-slate-200/90 dark:border-slate-700/80 p-5 shadow-xs hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Upcoming Memorial Deadlines
            </p>
            <div className="w-10 h-10 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 flex items-center justify-center border border-indigo-100 dark:border-indigo-800/70">
              <FileText className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-indigo-700 dark:text-indigo-400">{upcomingMemorialCount}</span>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">brief submissions</span>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 gap-2">
            <span className="text-slate-500 dark:text-slate-400">Nearest:</span>
            <span className="font-semibold text-indigo-700 dark:text-indigo-300 truncate">
              {nearestMem ? `${nearestMem.deadlineText} (${nearestMem.abbreviation})` : 'None scheduled'}
            </span>
          </div>
        </div>
      </div>

      {/* Open Opportunities Section */}
      <section
        aria-labelledby="open-opportunities-heading"
        className="bg-white dark:bg-[#0E1B36] rounded-2xl border border-slate-200 dark:border-slate-700/80 p-6 shadow-xs"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <MessageSquarePlus className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
              <h2
                id="open-opportunities-heading"
                className="text-lg font-bold text-brand-primary dark:text-white"
              >
                Open Opportunities
              </h2>
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70">
                {openOpportunities.length} Open
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Published competitions currently accepting student Expressions of Interest
            </p>
          </div>

          <button
            onClick={() => onNavigate('competitions')}
            className="text-xs font-bold text-brand-primary dark:text-blue-400 hover:text-brand-secondary dark:hover:text-blue-300 inline-flex items-center gap-1 hover:underline self-start sm:self-auto cursor-pointer"
          >
            <span>Browse All Competitions</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {openOpportunities.length === 0 ? (
          <div className="py-8 text-center">
            <p className="text-sm text-slate-600 dark:text-slate-300 font-medium">
              There are currently no open opportunities. Check back soon.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mt-4">
            {openOpportunities.map((comp) => {
              const countdownText = comp.eoiClosesAt
                ? formatEoiCountdown(comp.eoiClosesAt, nowMs)
                : null;
              const lagosDeadlineTitle = comp.eoiClosesAt
                ? formatLagosDeadlineDisplay(comp.eoiClosesAt)
                : undefined;

              return (
                <a
                  key={comp.id}
                  href={`?competition=${encodeURIComponent(comp.id)}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onSelectCompetition(comp);
                  }}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-brand-surface/70 dark:bg-[#132342] hover:bg-white dark:hover:bg-[#172B52] hover:border-brand-primary/50 dark:hover:border-blue-500/70 hover:shadow-md transition-all flex flex-col justify-between gap-3 group"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-white dark:bg-[#0B1730] text-brand-primary dark:text-blue-300 border border-slate-200 dark:border-slate-700">
                        {comp.abbreviation}
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
                        <span>EOI Open</span>
                      </span>
                    </div>

                    <h3 className="text-sm font-bold text-slate-900 dark:text-white group-hover:text-brand-primary dark:group-hover:text-blue-300 transition-colors line-clamp-2 leading-snug">
                      {comp.name}
                    </h3>
                  </div>

                  <div className="pt-2.5 border-t border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between gap-2 text-xs">
                    {countdownText ? (
                      <div
                        className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-semibold truncate"
                        title={lagosDeadlineTitle ? `Closes ${lagosDeadlineTitle}` : undefined}
                      >
                        <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                        <span className="truncate">{countdownText}</span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-semibold truncate">
                        <Clock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span className="truncate">EOI open</span>
                      </div>
                    )}

                    <span className="font-bold text-brand-primary dark:text-blue-400 group-hover:underline inline-flex items-center gap-0.5 shrink-0">
                      <span>Apply</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </a>
              );
            })}
          </div>
        )}
      </section>

      {/* Main Content Grid: Upcoming Deadlines List & Registered Competitions Quick View */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Required: List of Upcoming Deadlines (2 cols on large screen) */}
        <div className="lg:col-span-2 bg-white dark:bg-[#0E1B36] rounded-2xl border border-slate-200 dark:border-slate-700/80 p-6 shadow-xs">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <div className="flex items-center gap-2">
                <Clock className="w-5 h-5 text-brand-primary dark:text-blue-400" />
                <h2 className="text-lg font-bold text-brand-primary dark:text-white">List of Upcoming Deadlines</h2>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Chronological timeline of institutional registrations and legal brief submissions
              </p>
            </div>
            <button
              onClick={() => onNavigate('calendar')}
              className="text-xs font-bold text-brand-primary dark:text-blue-400 hover:text-brand-secondary dark:hover:text-blue-300 inline-flex items-center gap-1 hover:underline cursor-pointer"
            >
              <span>View Full Calendar</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 mt-3">
            {upcomingDeadlines.slice(0, 7).map((item) => {
              const matchedComp = visibleCompetitions.find((c) => c.id === item.competitionId);

              // Countdown badge style
              let urgencyColor = 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';
              if (item.daysRemaining <= 7) {
                urgencyColor = 'bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800/70 font-bold';
              } else if (item.daysRemaining <= 21) {
                urgencyColor = 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/70 font-bold';
              } else {
                urgencyColor = 'bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800/70';
              }

              return (
                <div
                  key={item.id}
                  onClick={() => matchedComp && onSelectCompetition(matchedComp)}
                  className="py-3.5 px-3 hover:bg-slate-50/90 dark:hover:bg-[#152546] rounded-xl transition-all duration-150 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 cursor-pointer group"
                >
                  <div className="flex items-start gap-3.5">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border ${
                        item.type === 'Registration'
                          ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800/70'
                          : 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 border-indigo-200 dark:border-indigo-800/70'
                      }`}
                    >
                      {item.type === 'Registration' ? (
                        <Calendar className="w-4.5 h-4.5" />
                      ) : (
                        <FileText className="w-4.5 h-4.5" />
                      )}
                    </div>

                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-slate-900 dark:text-white group-hover:text-brand-primary dark:group-hover:text-blue-300 transition-colors">
                          {item.competitionName}
                        </span>
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-[#152546] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                          {item.abbreviation}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-1 flex-wrap">
                        <span
                          className={`font-semibold px-2 py-0.5 rounded text-[11px] ${
                            item.type === 'Registration'
                              ? 'bg-amber-100/70 dark:bg-amber-950/70 text-amber-900 dark:text-amber-300'
                              : 'bg-indigo-100/70 dark:bg-indigo-950/70 text-indigo-900 dark:text-indigo-300'
                          }`}
                        >
                          {item.type} Deadline
                        </span>
                        <span>•</span>
                        <span className="font-medium text-slate-700 dark:text-slate-300">{item.deadlineText}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                    <span
                      className={`text-xs px-2.5 py-1 rounded-full border inline-flex items-center gap-1 ${urgencyColor}`}
                    >
                      {item.daysRemaining === 0 ? (
                        'Due Today'
                      ) : (
                        <>
                          <span>In {item.daysRemaining} days</span>
                        </>
                      )}
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-brand-primary dark:group-hover:text-blue-300 group-hover:translate-x-0.5 transition-all" />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 text-center">
            <button
              onClick={() => onNavigate('competitions')}
              className="text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-brand-primary dark:hover:text-blue-300 transition-colors cursor-pointer"
            >
              Viewing {Math.min(7, upcomingDeadlines.length)} of {upcomingDeadlines.length} tracked deadlines
            </button>
          </div>
        </div>

        {/* Right Sidebar: Registered Competitions Quick View & Board Directives */}
        <div className="space-y-6">
          {/* Registered Competitions Roster Card */}
          <div className="bg-white dark:bg-[#0E1B36] rounded-2xl border border-slate-200 dark:border-slate-700/80 p-6 shadow-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 mb-4">
              <div className="flex items-center gap-2">
                <CheckCircle className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                <h3 className="font-bold text-slate-900 dark:text-white text-base">Active Registrations</h3>
              </div>
              <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800/70">
                {registeredCompetitions} of {totalCompetitions}
              </span>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Competitions where University of Uyo has formalized registration and assigned delegate rosters.
            </p>

            <div className="space-y-3">
              {visibleCompetitions
                .filter((c) => c.registeredStatus)
                .map((comp) => (
                  <div
                    key={comp.id}
                    onClick={() => onSelectCompetition(comp)}
                    className="p-3 rounded-xl border border-slate-100 dark:border-slate-700/80 bg-slate-50/70 dark:bg-[#132342] hover:bg-slate-100 dark:hover:bg-[#182C54] hover:border-slate-300 dark:hover:border-slate-600 transition-all cursor-pointer group"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-brand-primary dark:group-hover:text-blue-300 transition-colors">
                          {comp.abbreviation}
                        </h4>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-1 mt-0.5 font-medium">
                          {comp.name}
                        </p>
                      </div>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 shrink-0">
                        Active
                      </span>
                    </div>

                    <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-200/50 dark:border-slate-700/70">
                      <span className="text-slate-600 dark:text-slate-300 font-medium truncate max-w-[170px]">
                        Rounds: {comp.finalRoundsLocation.split(',')[0]}
                      </span>
                      <span className="text-brand-primary dark:text-blue-400 font-semibold group-hover:underline">
                        Details &rarr;
                      </span>
                    </div>
                  </div>
                ))}
            </div>

            <button
              onClick={() => onNavigate('competitions')}
              className="mt-4 w-full py-2 px-3 text-xs font-semibold text-center rounded-lg bg-slate-100 dark:bg-[#152546] hover:bg-slate-200 dark:hover:bg-[#1B3058] text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
            >
              Browse Unregistered Opportunities ({totalCompetitions - registeredCompetitions})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
