import React from 'react';
import { MapPin, ArrowUpRight } from 'lucide-react';
import { Competition } from '../types/competition';
import { parseIsoLocalDate } from '../utils/dateFormat';
import {
  formatEoiCountdown,
  formatLagosDeadlineDisplay,
  isEffectiveEoiOpen,
} from '../utils/eoiDeadline';

interface CompetitionCardProps {
  competition: Competition;
  nowMs: number;
  onSelect: (comp: Competition) => void;
  layout?: 'grid' | 'list';
  index?: number;
}

type Tone = 'open' | 'registered' | 'soon' | 'closed';

const TONE_CLASSES: Record<Tone, string> = {
  open: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-400',
  registered: 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-400',
  soon: 'bg-amber-50 text-amber-700 dark:bg-amber-950/70 dark:text-amber-400',
  closed: 'bg-slate-100 text-slate-500 dark:bg-ink-inset dark:text-slate-500',
};

export const StatusPill: React.FC<{ tone: Tone; children: React.ReactNode }> = ({ tone, children }) => (
  <span
    className={`inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-xs font-medium whitespace-nowrap ${TONE_CLASSES[tone]}`}
  >
    {tone === 'open' && (
      <span className="relative flex w-1.5 h-1.5">
        <span className="absolute inset-0 rounded-full bg-current opacity-60 animate-ping" />
        <span className="relative w-1.5 h-1.5 rounded-full bg-current" />
      </span>
    )}
    {children}
  </span>
);

function daysUntil(iso: string | undefined, nowMs: number): number | null {
  const d = parseIsoLocalDate(iso);
  if (!d) return null;
  const now = new Date(nowMs);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.ceil((d.getTime() - today.getTime()) / 86400000);
}

export function describeTimeLeft(comp: Competition, nowMs: number): string | null {
  const eoiOpen = isEffectiveEoiOpen(comp.eoiOpen === true, comp.eoiClosesAt, nowMs);
  if (eoiOpen && comp.eoiClosesAt) {
    const c = formatEoiCountdown(comp.eoiClosesAt, nowMs);
    if (c) return c.replace('EOI closes in ', '') + ' left';
  }
  const days = daysUntil(comp.registrationDeadlineIso, nowMs);
  if (days === null) return null;
  if (days < 0) return null;
  if (days === 0) return 'Closes today';
  return `${days} ${days === 1 ? 'day' : 'days'} left`;
}

export const CompetitionCard: React.FC<CompetitionCardProps> = ({
  competition: comp,
  nowMs,
  onSelect,
  layout = 'grid',
  index = 0,
}) => {
  const eoiOpen =
    comp.isPublished !== false && isEffectiveEoiOpen(comp.eoiOpen === true, comp.eoiClosesAt, nowMs);
  const regDays = daysUntil(comp.registrationDeadlineIso, nowMs);
  const timeLeft = describeTimeLeft(comp, nowMs);
  const closesTitle = comp.eoiClosesAt ? `EOI closes ${formatLagosDeadlineDisplay(comp.eoiClosesAt)}` : undefined;

  let tone: Tone = 'closed';
  let label = 'EOI closed';
  if (eoiOpen) {
    tone = 'open';
    label = 'EOI open';
  } else if (regDays !== null && regDays >= 0 && regDays <= 21) {
    tone = 'soon';
    label = 'Closing soon';
  } else if (regDays !== null && regDays > 21) {
    tone = 'closed';
    label = 'Upcoming';
  }

  const tags = (comp.benefits || []).slice(0, 4);
  const extraTags = (comp.benefits || []).length - tags.length;
  const isList = layout === 'list';

  return (
    <a
      href={`?competition=${encodeURIComponent(comp.id)}`}
      onClick={(e) => {
        e.preventDefault();
        onSelect(comp);
      }}
      style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}
      className={`animate-fadeIn group relative flex rounded-lg border border-slate-200 dark:border-white/[0.09] bg-white dark:bg-ink-raised/60 hover:border-slate-300 dark:hover:border-white/20 hover:bg-white dark:hover:bg-ink-raised transition-[border-color,background-color,transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_32px_-16px_rgba(19,19,21,0.35)] dark:hover:shadow-[0_12px_32px_-16px_rgba(0,0,0,0.8)] ${
        isList ? 'flex-col sm:flex-row sm:items-center gap-4 p-4 sm:p-5' : 'flex-col p-5'
      }`}
    >
      <div className={isList ? 'flex-1 min-w-0' : 'flex-1 flex flex-col'}>
        {/* Organiser row */}
        <div className="flex items-center justify-between gap-3">
          <span className="text-[13px] font-medium text-slate-500 dark:text-slate-400 truncate">
            {comp.category}
            {comp.edition && <span className="text-slate-400 dark:text-slate-600"> · {comp.edition}</span>}
          </span>
          <span className="font-mono text-[11px] font-semibold text-slate-400 dark:text-slate-500 shrink-0 transition-opacity duration-200 sm:group-hover:opacity-0">
            {comp.abbreviation}
          </span>
        </div>

        {/* Status row */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <StatusPill tone={tone}>{label}</StatusPill>
          {comp.registeredStatus && <StatusPill tone="registered">Registered</StatusPill>}
          {timeLeft && (
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular" title={closesTitle}>
              {timeLeft}
            </span>
          )}
        </div>

        {/* Title */}
        <h3 className="mt-3 text-[17px] leading-snug font-semibold text-slate-900 dark:text-slate-100 line-clamp-2 group-hover:text-blue-700 dark:group-hover:text-white transition-colors">
          {comp.name}
        </h3>

        {comp.finalRoundsLocation && (
          <p className="mt-1.5 flex items-center gap-1.5 text-[13px] text-slate-500 dark:text-slate-400">
            <MapPin className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{comp.finalRoundsLocation}</span>
          </p>
        )}

        {tags.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="What you stand to gain">
            {tags.map((t, i) => (
              <li
                key={i}
                className="text-[11px] font-medium px-1.5 py-0.5 rounded-sm bg-slate-100 dark:bg-ink-inset text-slate-600 dark:text-slate-400 max-w-[200px] truncate"
              >
                {t}
              </li>
            ))}
            {extraTags > 0 && (
              <li className="text-[11px] font-medium px-1 py-0.5 text-slate-400 dark:text-slate-500">+{extraTags}</li>
            )}
          </ul>
        )}

        {!isList && <div className="flex-1" />}
      </div>

      {/* Deadline footer (the "prize pool" slot) */}
      <div
        className={
          isList
            ? 'flex sm:flex-col items-start gap-x-6 gap-y-2 sm:w-52 sm:shrink-0 sm:pl-5 sm:border-l border-slate-200 dark:border-white/[0.07]'
            : 'mt-5 pt-4 border-t border-dashed border-slate-200 dark:border-white/[0.09] grid grid-cols-2 gap-3'
        }
      >
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400 dark:text-slate-500">
            Registration
          </p>
          <p className="mt-0.5 font-mono tabular text-sm font-semibold text-slate-900 dark:text-slate-200">
            {comp.registrationDeadline || 'TBD'}
          </p>
        </div>
        <div className={isList ? '' : 'text-right'}>
          <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400 dark:text-slate-500">
            Memorial
          </p>
          <p className="mt-0.5 font-mono tabular text-sm font-semibold text-slate-900 dark:text-slate-200">
            {comp.memorialDeadline || 'TBD'}
          </p>
        </div>
      </div>

      <ArrowUpRight
        aria-hidden="true"
        className="hidden sm:block absolute top-4 right-4 w-4 h-4 text-blue-600 opacity-0 -translate-x-1 translate-y-1 group-hover:opacity-100 group-hover:translate-x-0 group-hover:translate-y-0 transition-all duration-200"
      />
    </a>
  );
};
