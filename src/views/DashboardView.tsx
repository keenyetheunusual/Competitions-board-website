import React, { useEffect, useState } from 'react';
import { Competition, ViewMode } from '../types/competition';
import { ArrowRight, ChevronRight } from 'lucide-react';
import { parseIsoLocalDate } from '../utils/dateFormat';
import { isEffectiveEoiOpen } from '../utils/eoiDeadline';
import { CompetitionCard } from '../components/CompetitionCard';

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

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const DashboardView: React.FC<DashboardViewProps> = ({
  competitions,
  onNavigate,
  onSelectCompetition,
}) => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  const visibleCompetitions = competitions.filter((c) => c.isPublished !== false);
  const openOpportunities = visibleCompetitions.filter((c) =>
    isEffectiveEoiOpen(c.eoiOpen === true, c.eoiClosesAt, nowMs)
  );

  const totalCompetitions = visibleCompetitions.length;
  const registeredCompetitions = visibleCompetitions.filter((c) => c.registeredStatus).length;

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const allDeadlines: DeadlineItem[] = [];

  visibleCompetitions.forEach((c) => {
    const regDate = parseIsoLocalDate(c.registrationDeadlineIso);
    if (regDate) {
      allDeadlines.push({
        id: `${c.id}-reg`,
        competitionId: c.id,
        competitionName: c.name,
        abbreviation: c.abbreviation,
        type: 'Registration',
        deadlineText: c.registrationDeadline,
        deadlineIso: c.registrationDeadlineIso,
        registeredStatus: c.registeredStatus,
        daysRemaining: Math.ceil((regDate.getTime() - today.getTime()) / 86400000),
      });
    }
    const memDate = parseIsoLocalDate(c.memorialDeadlineIso);
    if (memDate) {
      allDeadlines.push({
        id: `${c.id}-mem`,
        competitionId: c.id,
        competitionName: c.name,
        abbreviation: c.abbreviation,
        type: 'Memorial/Brief',
        deadlineText: c.memorialDeadline,
        deadlineIso: c.memorialDeadlineIso,
        registeredStatus: c.registeredStatus,
        daysRemaining: Math.ceil((memDate.getTime() - today.getTime()) / 86400000),
      });
    }
  });

  const upcomingDeadlines = allDeadlines
    .filter((d) => d.daysRemaining >= 0)
    .sort((a, b) => a.daysRemaining - b.daysRemaining);
  const upcomingRegistrationCount = upcomingDeadlines.filter((d) => d.type === 'Registration').length;
  const upcomingMemorialCount = upcomingDeadlines.filter((d) => d.type === 'Memorial/Brief').length;
  const nextDeadline = upcomingDeadlines[0];

  const stats = [
    { label: 'Competitions listed', value: totalCompetitions, hint: 'International and national' },
    { label: 'Registered for', value: registeredCompetitions, hint: `${totalCompetitions - registeredCompetitions} not yet registered` },
    { label: 'Registrations closing', value: upcomingRegistrationCount, hint: 'Upcoming deadlines' },
    { label: 'Memorials due', value: upcomingMemorialCount, hint: 'Brief submissions ahead' },
  ];

  return (
    <div className="space-y-16 sm:space-y-20 animate-fadeIn">
      {/* Hero */}
      <section className="relative -mx-4 sm:-mx-6 lg:-mx-8 -mt-8 sm:-mt-10 px-4 sm:px-6 lg:px-8 pt-12 sm:pt-16 pb-12 sm:pb-14 overflow-hidden border-b border-slate-200 dark:border-white/[0.07]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.5] dark:opacity-100 [background-image:linear-gradient(to_right,rgba(121,121,134,0.12)_1px,transparent_1px),linear-gradient(to_bottom,rgba(121,121,134,0.12)_1px,transparent_1px)] [background-size:56px_56px] [mask-image:radial-gradient(ellipse_70%_80%_at_20%_0%,black,transparent)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_55%_75%_at_12%_0%,rgba(212,167,44,0.13),transparent_70%)] dark:bg-[radial-gradient(ellipse_55%_75%_at_12%_0%,rgba(212,167,44,0.16),transparent_70%)]"
        />

        <div className="relative grid lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] gap-12 lg:gap-16 items-end">
          <div>
            <p className="text-sm font-medium text-blue-700 dark:text-blue-400">
              Faculty of Law · University of Uyo
            </p>
            <h1 className="mt-4 text-4xl sm:text-5xl lg:text-[3.6rem] font-bold leading-[1.02] tracking-[-0.035em] text-slate-900 dark:text-slate-50">
              Every moot, deadline and brief, in one place.
            </h1>
            <p className="mt-5 max-w-[58ch] text-base sm:text-lg leading-relaxed text-slate-600 dark:text-slate-400">
              Rules, case problems and deadlines for every moot and advocacy competition open to Uniuyo law students.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
              <button
                type="button"
                onClick={() => onNavigate('competitions')}
                className="group inline-flex items-center gap-2 h-11 px-5 rounded-md bg-blue-500 hover:bg-blue-400 text-slate-950 font-semibold text-[15px] shadow-[0_8px_24px_-10px_rgba(212,167,44,0.7)] transition-all duration-200 cursor-pointer"
              >
                Browse competitions
                <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="inline-flex items-center gap-1 text-[15px] font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
              >
                Open the calendar
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Stat panel */}
          <dl className="grid grid-cols-2 rounded-lg border border-slate-200 dark:border-white/[0.09] bg-white/70 dark:bg-ink-raised/70 backdrop-blur-sm overflow-hidden">
            {stats.map((s, i) => (
              <div
                key={s.label}
                className={`p-5 ${i % 2 === 0 ? 'border-r' : ''} ${i < 2 ? 'border-b' : ''} border-slate-200 dark:border-white/[0.07]`}
              >
                <dt className="text-[13px] text-slate-500 dark:text-slate-400">{s.label}</dt>
                <dd className="mt-2 font-mono tabular text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                  {s.value}
                </dd>
                <dd className="mt-1 text-xs text-slate-400 dark:text-slate-500">{s.hint}</dd>
              </div>
            ))}
            {nextDeadline && (
              <button
                type="button"
                onClick={() => {
                  const c = visibleCompetitions.find((x) => x.id === nextDeadline.competitionId);
                  if (c) onSelectCompetition(c);
                }}
                className="col-span-2 flex items-center justify-between gap-3 px-5 py-3 border-t border-slate-200 dark:border-white/[0.07] bg-blue-50/60 dark:bg-blue-950/50 text-left hover:bg-blue-50 dark:hover:bg-blue-950/80 transition-colors cursor-pointer"
              >
                <span className="text-xs text-slate-600 dark:text-slate-400 truncate">
                  Next up:{' '}
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {nextDeadline.abbreviation} {nextDeadline.type === 'Registration' ? 'registration' : 'memorial'}
                  </span>
                </span>
                <span className="font-mono tabular text-xs font-semibold text-blue-700 dark:text-blue-400 shrink-0">
                  {nextDeadline.daysRemaining === 0 ? 'today' : `in ${nextDeadline.daysRemaining}d`}
                </span>
              </button>
            )}
          </dl>
        </div>
      </section>

      {/* Open opportunities */}
      <section aria-labelledby="open-opportunities-heading">
        <div className="flex items-end justify-between gap-4 mb-6">
          <div>
            <h2
              id="open-opportunities-heading"
              className="text-2xl font-bold text-slate-900 dark:text-slate-50"
            >
              Open for expressions of interest
              <span className="ml-2 font-mono tabular text-base font-medium text-slate-400 dark:text-slate-500">
                ({openOpportunities.length})
              </span>
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Tell the Board you want to represent Uniuyo before these close.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('competitions')}
            className="hidden sm:inline-flex items-center gap-1 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 transition-colors cursor-pointer shrink-0"
          >
            Browse competitions
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {openOpportunities.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 dark:border-white/[0.12] px-6 py-12 text-center">
            <p className="text-base font-semibold text-slate-800 dark:text-slate-200">Nothing is open right now</p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              New calls for interest go up here as soon as the Board opens them. Meanwhile, you can read up on what's coming.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('competitions')}
              className="mt-5 inline-flex items-center gap-1.5 h-9 px-4 rounded-md bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-semibold hover:bg-slate-800 dark:hover:bg-white transition-colors cursor-pointer"
            >
              Browse competitions
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {openOpportunities.map((comp, i) => (
              <CompetitionCard
                key={comp.id}
                index={i}
                competition={comp}
                nowMs={nowMs}
                onSelect={onSelectCompetition}
              />
            ))}
          </div>
        )}
      </section>

      {/* Deadlines + registrations */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] gap-12 lg:gap-14">
        <section aria-labelledby="deadlines-heading">
          <div className="flex items-end justify-between gap-4 pb-4 border-b border-slate-200 dark:border-white/[0.07]">
            <h2 id="deadlines-heading" className="text-xl font-bold text-slate-900 dark:text-slate-50">
              Upcoming deadlines
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('calendar')}
              className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 transition-colors cursor-pointer"
            >
              Open the calendar
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {upcomingDeadlines.length === 0 ? (
            <p className="py-10 text-sm text-slate-500 dark:text-slate-400">No upcoming deadlines are scheduled.</p>
          ) : (
            <ol className="divide-y divide-slate-200 dark:divide-white/[0.06]">
              {upcomingDeadlines.slice(0, 7).map((item) => {
                const matchedComp = visibleCompetitions.find((c) => c.id === item.competitionId);
                const d = parseIsoLocalDate(item.deadlineIso);
                const urgent = item.daysRemaining <= 7;
                const near = item.daysRemaining <= 21;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => matchedComp && onSelectCompetition(matchedComp)}
                      className="w-full flex items-center gap-4 py-4 text-left group cursor-pointer"
                    >
                      <span className="w-12 shrink-0 text-center">
                        <span className="block text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400 dark:text-slate-500">
                          {d ? MONTHS[d.getMonth()] : '-'}
                        </span>
                        <span className="block font-mono tabular text-xl font-semibold text-slate-900 dark:text-slate-100 leading-tight">
                          {d ? String(d.getDate()).padStart(2, '0') : '--'}
                        </span>
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-[15px] font-medium text-slate-900 dark:text-slate-100 truncate group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors">
                          {item.competitionName}
                        </span>
                        <span className="mt-0.5 flex items-center gap-2 text-[13px] text-slate-500 dark:text-slate-400">
                          {item.type === 'Registration' ? 'Registration closes' : 'Memorial due'}
                          <span className="font-mono text-xs text-slate-400 dark:text-slate-500">{item.abbreviation}</span>
                        </span>
                      </span>
                      <span
                        className={`shrink-0 font-mono tabular text-xs font-semibold px-2 py-1 rounded ${
                          urgent
                            ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400'
                            : near
                            ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {item.daysRemaining === 0 ? 'Today' : `${item.daysRemaining}d`}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
          {upcomingDeadlines.length > 7 && (
            <p className="pt-3 text-xs text-slate-500 dark:text-slate-400">
              Showing 7 of {upcomingDeadlines.length}.{' '}
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Open the calendar
              </button>
            </p>
          )}
        </section>

        <aside aria-labelledby="registrations-heading">
          <div className="flex items-end justify-between gap-4 pb-4 border-b border-slate-200 dark:border-white/[0.07]">
            <h2 id="registrations-heading" className="text-xl font-bold text-slate-900 dark:text-slate-50">
              Uniuyo is registered for
            </h2>
            <span className="font-mono tabular text-sm text-slate-400 dark:text-slate-500">
              {registeredCompetitions}/{totalCompetitions}
            </span>
          </div>

          {registeredCompetitions === 0 ? (
            <p className="py-10 text-sm text-slate-500 dark:text-slate-400">
              No registrations have been confirmed yet.
            </p>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-white/[0.06]">
              {visibleCompetitions
                .filter((c) => c.registeredStatus)
                .map((comp) => (
                  <li key={comp.id}>
                    <button
                      type="button"
                      onClick={() => onSelectCompetition(comp)}
                      className="w-full py-3.5 flex items-center gap-3 text-left group cursor-pointer"
                    >
                      <span className="w-20 shrink-0 truncate font-mono text-xs font-semibold text-blue-700 dark:text-blue-400" title={comp.abbreviation}>
                        {comp.abbreviation}
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-sm font-medium text-slate-900 dark:text-slate-100 truncate group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors">
                          {comp.name}
                        </span>
                        <span className="block text-xs text-slate-500 dark:text-slate-400 truncate">
                          Finals: {comp.finalRoundsLocation.split(',')[0]}
                        </span>
                      </span>
                      <ChevronRight className="w-4 h-4 text-slate-300 dark:text-slate-600 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all" />
                    </button>
                  </li>
                ))}
            </ul>
          )}

          <button
            type="button"
            onClick={() => onNavigate('competitions')}
            className="mt-4 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 transition-colors cursor-pointer"
          >
            Browse competitions
          </button>
        </aside>
      </div>
    </div>
  );
};
