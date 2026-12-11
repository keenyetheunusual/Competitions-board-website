import React, { useState, useMemo } from 'react';
import { Competition, ViewMode } from '../types/competition';
import {
  formatDateDdmmyyyy,
  parseIsoLocalDate,
  dateToIsoYyyymmdd,
} from '../utils/dateFormat';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  Clock,
  MapPin,
} from 'lucide-react';

interface CalendarViewProps {
  competitions: Competition[];
  onSelectCompetition: (comp: Competition) => void;
  onNavigate: (view: ViewMode) => void;
}

export type CalendarEventType =
  | 'Registration'
  | 'Memorial'
  | 'National Rounds'
  | 'Final Rounds'
  | 'Milestone';

export interface CalendarEvent {
  id: string;
  isoDate: string; // YYYY-MM-DD
  formattedDate: string; // DD/MM/YYYY
  title: string;
  type: CalendarEventType;
  competition: Competition;
  description: string;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAYS_TINY = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const NEUTRAL_CHIP = 'bg-slate-100 dark:bg-ink-inset text-slate-700 dark:text-slate-300 border-transparent';
const ACTIVE_FILTER = 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900';

const EVENT_TYPE_STYLES: Record<
  CalendarEventType,
  { dot: string; badge: string; chip: string; filterActive: string; label: string }
> = {
  Registration: {
    dot: 'bg-blue-500',
    badge: 'text-blue-700 dark:text-blue-400',
    chip: 'bg-blue-50 dark:bg-blue-950 text-blue-800 dark:text-blue-300 border-transparent',
    filterActive: ACTIVE_FILTER,
    label: 'Registration',
  },
  Memorial: {
    dot: 'bg-slate-700 dark:bg-slate-200',
    badge: 'text-slate-700 dark:text-slate-300',
    chip: NEUTRAL_CHIP,
    filterActive: ACTIVE_FILTER,
    label: 'Memorial',
  },
  'National Rounds': {
    dot: 'bg-slate-400 dark:bg-slate-500',
    badge: 'text-slate-500 dark:text-slate-400',
    chip: NEUTRAL_CHIP,
    filterActive: ACTIVE_FILTER,
    label: 'National rounds',
  },
  'Final Rounds': {
    dot: 'bg-emerald-500',
    badge: 'text-emerald-700 dark:text-emerald-400',
    chip: 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border-transparent',
    filterActive: ACTIVE_FILTER,
    label: 'Finals',
  },
  Milestone: {
    dot: 'border border-slate-400 dark:border-slate-500',
    badge: 'text-slate-500 dark:text-slate-400',
    chip: NEUTRAL_CHIP,
    filterActive: ACTIVE_FILTER,
    label: 'Milestones',
  },
};

/**
 * Extracts chronological calendar events strictly from real Competition & Milestone records.
 */
export function buildCalendarEventsFromCompetitions(competitions: Competition[]): CalendarEvent[] {
  const events: CalendarEvent[] = [];

  competitions.forEach((comp) => {
    const abbr = comp.abbreviation || comp.name;

    if (parseIsoLocalDate(comp.registrationDeadlineIso)) {
      events.push({
        id: `${comp.id}-reg-${comp.registrationDeadlineIso}`,
        isoDate: comp.registrationDeadlineIso,
        formattedDate: formatDateDdmmyyyy(comp.registrationDeadlineIso),
        title: `${abbr}: Registration Deadline`,
        type: 'Registration',
        competition: comp,
        description: `Delegate registration closure for ${comp.name}`,
      });
    }

    if (parseIsoLocalDate(comp.memorialDeadlineIso)) {
      events.push({
        id: `${comp.id}-mem-${comp.memorialDeadlineIso}`,
        isoDate: comp.memorialDeadlineIso,
        formattedDate: formatDateDdmmyyyy(comp.memorialDeadlineIso),
        title: `${abbr}: Memorial Submission Deadline`,
        type: 'Memorial',
        competition: comp,
        description: `Written legal briefs submission deadline (${comp.edition})`,
      });
    }

    if (comp.nationalRoundsStartDateIso && parseIsoLocalDate(comp.nationalRoundsStartDateIso)) {
      const sameDay = comp.nationalRoundsEndDateIso === comp.nationalRoundsStartDateIso;
      events.push({
        id: `${comp.id}-nat-start-${comp.nationalRoundsStartDateIso}`,
        isoDate: comp.nationalRoundsStartDateIso,
        formattedDate: formatDateDdmmyyyy(comp.nationalRoundsStartDateIso),
        title: sameDay
          ? `${abbr}: National Rounds`
          : `${abbr}: National Rounds Begin`,
        type: 'National Rounds',
        competition: comp,
        description: `Venue: ${comp.nationalRoundsLocation || 'To be announced'}`,
      });
    }

    if (
      comp.nationalRoundsEndDateIso &&
      comp.nationalRoundsEndDateIso !== comp.nationalRoundsStartDateIso &&
      parseIsoLocalDate(comp.nationalRoundsEndDateIso)
    ) {
      events.push({
        id: `${comp.id}-nat-end-${comp.nationalRoundsEndDateIso}`,
        isoDate: comp.nationalRoundsEndDateIso,
        formattedDate: formatDateDdmmyyyy(comp.nationalRoundsEndDateIso),
        title: `${abbr}: National Rounds Conclude`,
        type: 'National Rounds',
        competition: comp,
        description: `Venue: ${comp.nationalRoundsLocation || 'To be announced'}`,
      });
    }

    if (comp.finalRoundsStartDateIso && parseIsoLocalDate(comp.finalRoundsStartDateIso)) {
      const sameDay = comp.finalRoundsEndDateIso === comp.finalRoundsStartDateIso;
      events.push({
        id: `${comp.id}-fin-start-${comp.finalRoundsStartDateIso}`,
        isoDate: comp.finalRoundsStartDateIso,
        formattedDate: formatDateDdmmyyyy(comp.finalRoundsStartDateIso),
        title: sameDay
          ? `${abbr}: Final Rounds`
          : `${abbr}: Final Rounds Begin`,
        type: 'Final Rounds',
        competition: comp,
        description: `Venue: ${comp.finalRoundsLocation || 'To be announced'}`,
      });
    }

    if (
      comp.finalRoundsEndDateIso &&
      comp.finalRoundsEndDateIso !== comp.finalRoundsStartDateIso &&
      parseIsoLocalDate(comp.finalRoundsEndDateIso)
    ) {
      events.push({
        id: `${comp.id}-fin-end-${comp.finalRoundsEndDateIso}`,
        isoDate: comp.finalRoundsEndDateIso,
        formattedDate: formatDateDdmmyyyy(comp.finalRoundsEndDateIso),
        title: `${abbr}: Final Rounds Conclude`,
        type: 'Final Rounds',
        competition: comp,
        description: `Venue: ${comp.finalRoundsLocation || 'To be announced'}`,
      });
    }

    if (Array.isArray(comp.timeline)) {
      comp.timeline.forEach((m, idx) => {
        if (m.rawDate && parseIsoLocalDate(m.rawDate)) {
          events.push({
            id: `${comp.id}-ms-${m.id || idx}-${m.rawDate}`,
            isoDate: m.rawDate,
            formattedDate: formatDateDdmmyyyy(m.rawDate),
            title: `${abbr}: ${m.phase}`,
            type: 'Milestone',
            competition: comp,
            description: m.description || `Competition milestone (${m.status})`,
          });
        }
      });
    }
  });

  events.sort((a, b) => a.isoDate.localeCompare(b.isoDate));
  return events;
}

/**
 * Returns 35 or 42 Sunday-start grid cells for a given month (0-indexed month).
 */
export function getMonthGridCells(
  year: number,
  month: number
): Array<{ isoDate: string; day: number; inCurrentMonth: boolean }> {
  const firstWeekday = new Date(year, month, 1).getDay(); // 0=Sun..6=Sat
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const prevMonthDays = new Date(year, month, 0).getDate();

  const totalCells = firstWeekday + daysInMonth > 35 ? 42 : 35;
  const cells: Array<{ isoDate: string; day: number; inCurrentMonth: boolean }> = [];

  for (let i = 0; i < totalCells; i++) {
    if (i < firstWeekday) {
      const day = prevMonthDays - (firstWeekday - 1 - i);
      const d = new Date(year, month - 1, day);
      cells.push({
        isoDate: dateToIsoYyyymmdd(d),
        day,
        inCurrentMonth: false,
      });
    } else if (i < firstWeekday + daysInMonth) {
      const day = i - firstWeekday + 1;
      const d = new Date(year, month, day);
      cells.push({
        isoDate: dateToIsoYyyymmdd(d),
        day,
        inCurrentMonth: true,
      });
    } else {
      const day = i - (firstWeekday + daysInMonth) + 1;
      const d = new Date(year, month + 1, day);
      cells.push({
        isoDate: dateToIsoYyyymmdd(d),
        day,
        inCurrentMonth: false,
      });
    }
  }

  return cells;
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  competitions,
  onSelectCompetition,
  onNavigate,
}) => {
  const now = new Date();
  const todayIso = dateToIsoYyyymmdd(now);

  const [filterType, setFilterType] = useState<'all' | CalendarEventType>('all');
  const [viewYear, setViewYear] = useState<number>(now.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(now.getMonth());
  const [selectedIsoDate, setSelectedIsoDate] = useState<string>(todayIso);

  const allEvents = useMemo(
    () => buildCalendarEventsFromCompetitions(competitions),
    [competitions]
  );

  const filteredEvents = useMemo(() => {
    if (filterType === 'all') return allEvents;
    return allEvents.filter((evt) => evt.type === filterType);
  }, [allEvents, filterType]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    filteredEvents.forEach((evt) => {
      const existing = map.get(evt.isoDate) || [];
      existing.push(evt);
      map.set(evt.isoDate, existing);
    });
    return map;
  }, [filteredEvents]);

  const monthPrefix = `${String(viewYear).padStart(4, '0')}-${String(viewMonth + 1).padStart(2, '0')}`;
  const currentMonthEvents = useMemo(
    () => filteredEvents.filter((evt) => evt.isoDate.startsWith(monthPrefix)),
    [filteredEvents, monthPrefix]
  );

  const gridCells = useMemo(
    () => getMonthGridCells(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  const selectedDateEvents = useMemo(
    () => eventsByDate.get(selectedIsoDate) || [],
    [eventsByDate, selectedIsoDate]
  );

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleJumpToday = () => {
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setSelectedIsoDate(todayIso);
  };

  const handleSelectCell = (isoDate: string, inCurrentMonth: boolean) => {
    setSelectedIsoDate(isoDate);
    if (!inCurrentMonth) {
      const parsed = parseIsoLocalDate(isoDate);
      if (parsed) {
        setViewYear(parsed.getFullYear());
        setViewMonth(parsed.getMonth());
      }
    }
  };

  const chip = (active: boolean) =>
    `inline-flex items-center gap-1.5 h-8 px-3 rounded-md text-[13px] font-medium whitespace-nowrap transition-colors duration-200 cursor-pointer ${
      active
        ? ACTIVE_FILTER
        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900 dark:bg-ink-inset dark:text-slate-400 dark:hover:bg-ink-hover dark:hover:text-slate-100'
    }`;

  // Group the schedule by month so the long list has landmarks
  const scheduleGroups: { key: string; label: string; events: CalendarEvent[] }[] = [];
  filteredEvents.forEach((evt) => {
    const d = parseIsoLocalDate(evt.isoDate);
    const key = d ? `${d.getFullYear()}-${d.getMonth()}` : 'tbd';
    const label = d ? `${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}` : 'Date to be confirmed';
    let g = scheduleGroups.find((x) => x.key === key);
    if (!g) {
      g = { key, label, events: [] };
      scheduleGroups.push(g);
    }
    g.events.push(evt);
  });

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Header */}
      <div className="pt-2">
        <h1 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-slate-900 dark:text-slate-50">
          Calendar
        </h1>
        <p className="mt-2 text-[15px] text-slate-500 dark:text-slate-400 max-w-[60ch]">
          Registration deadlines, memorial submissions, oral rounds and milestones, month by month.
        </p>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-2 overflow-x-auto -mx-1 px-1 pb-1">
        <button type="button" onClick={() => setFilterType('all')} className={chip(filterType === 'all')}>
          All <span className="font-mono tabular opacity-60">{allEvents.length}</span>
        </button>
        {(Object.keys(EVENT_TYPE_STYLES) as CalendarEventType[]).map((type) => {
          const style = EVENT_TYPE_STYLES[type];
          const count = allEvents.filter((e) => e.type === type).length;
          return (
            <button key={type} type="button" onClick={() => setFilterType(type)} className={chip(filterType === type)}>
              <span className={`w-2 h-2 rounded-full ${style.dot}`} />
              {style.label} <span className="font-mono tabular opacity-60">{count}</span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-x-12 gap-y-8 items-start">
        {/* Month grid: the one framed element, because the frame is the grid */}
        <div className="rounded-lg border border-slate-200 dark:border-white/[0.09] overflow-hidden">
          <div className="px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-white/[0.07]">
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Previous month"
                onClick={handlePrevMonth}
                className="w-8 h-8 inline-flex items-center justify-center rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-ink-inset transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 min-w-[150px] text-center">
                {MONTH_NAMES[viewMonth]} {viewYear}
              </h2>
              <button
                type="button"
                aria-label="Next month"
                onClick={handleNextMonth}
                className="w-8 h-8 inline-flex items-center justify-center rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-ink-inset transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-[13px] text-slate-500 dark:text-slate-400">
                <span className="font-mono tabular">{currentMonthEvents.length}</span>{' '}
                {currentMonthEvents.length === 1 ? 'event' : 'events'}
              </span>
              <button
                type="button"
                onClick={handleJumpToday}
                className="h-8 px-3 rounded-md bg-slate-100 dark:bg-ink-inset hover:bg-slate-200 dark:hover:bg-ink-hover text-[13px] font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
              >
                Today
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 border-b border-slate-200 dark:border-white/[0.07]">
            {WEEKDAYS_SHORT.map((day, idx) => (
              <div key={day} className="py-2 text-center text-xs font-medium text-slate-400 dark:text-slate-500">
                <span className="hidden sm:inline">{day}</span>
                <span className="sm:hidden">{WEEKDAYS_TINY[idx]}</span>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 [&>*]:border-slate-100 dark:[&>*]:border-white/[0.05] [&>*:not(:nth-child(7n))]:border-r [&>*:nth-child(n+8)]:border-t">
            {gridCells.map((cell) => {
              const dayEvents = eventsByDate.get(cell.isoDate) || [];
              const isToday = cell.isoDate === todayIso;
              const isSelected = cell.isoDate === selectedIsoDate;
              return (
                <button
                  key={cell.isoDate}
                  type="button"
                  onClick={() => handleSelectCell(cell.isoDate, cell.inCurrentMonth)}
                  aria-pressed={isSelected}
                  className={`min-h-[64px] sm:min-h-[88px] p-1.5 sm:p-2 text-left flex flex-col gap-1 transition-colors cursor-pointer focus-visible:outline-offset-[-2px] ${
                    isSelected
                      ? 'bg-blue-50 dark:bg-blue-950/70 shadow-[inset_0_0_0_1.5px_var(--color-blue-500)]'
                      : cell.inCurrentMonth
                      ? 'hover:bg-slate-50 dark:hover:bg-ink-raised'
                      : 'bg-slate-50/60 dark:bg-ink-sunken/60 hover:bg-slate-100 dark:hover:bg-ink-raised'
                  }`}
                >
                  <span
                    className={`inline-flex items-center justify-center w-6 h-6 rounded-full font-mono tabular text-xs ${
                      isToday
                        ? 'bg-blue-500 text-slate-950 font-semibold'
                        : cell.inCurrentMonth
                        ? 'text-slate-700 dark:text-slate-300'
                        : 'text-slate-300 dark:text-slate-600'
                    }`}
                  >
                    {cell.day}
                  </span>
                  {dayEvents.length > 0 && (
                    <>
                      <span className="flex items-center gap-1 flex-wrap sm:hidden">
                        {dayEvents.slice(0, 4).map((evt) => (
                          <span key={evt.id} className={`w-1.5 h-1.5 rounded-full ${EVENT_TYPE_STYLES[evt.type].dot}`} />
                        ))}
                      </span>
                      <span className="hidden sm:flex flex-col gap-0.5 w-full overflow-hidden">
                        {dayEvents.slice(0, 2).map((evt) => (
                          <span
                            key={evt.id}
                            title={evt.title}
                            className={`block truncate text-[10.5px] font-medium px-1.5 py-0.5 rounded-sm ${EVENT_TYPE_STYLES[evt.type].chip}`}
                          >
                            {evt.competition.abbreviation}
                          </span>
                        ))}
                        {dayEvents.length > 2 && (
                          <span className="text-[10.5px] text-slate-500 dark:text-slate-400 pl-1">+{dayEvents.length - 2}</span>
                        )}
                      </span>
                    </>
                  )}
                </button>
              );
            })}
          </div>

          {currentMonthEvents.length === 0 && (
            <p className="px-5 py-3 border-t border-slate-200 dark:border-white/[0.07] text-[13px] text-slate-500 dark:text-slate-400">
              Nothing scheduled in {MONTH_NAMES[viewMonth]}. Use the arrows to check other months.
            </p>
          )}
        </div>

        {/* Selected day, unboxed */}
        <aside className="lg:sticky lg:top-24" aria-live="polite">
          <p className="text-[13px] text-slate-500 dark:text-slate-400">
            {selectedIsoDate === todayIso ? 'Today' : 'Selected day'}
          </p>
          <h2 className="mt-1 font-mono tabular text-2xl font-semibold text-slate-900 dark:text-slate-50">
            {formatDateDdmmyyyy(selectedIsoDate)}
          </h2>

          {selectedDateEvents.length > 0 ? (
            <ul className="mt-5 divide-y divide-slate-200 dark:divide-white/[0.07] border-t border-slate-200 dark:border-white/[0.07]">
              {selectedDateEvents.map((evt) => (
                <li key={evt.id}>
                  <button
                    type="button"
                    onClick={() => onSelectCompetition(evt.competition)}
                    className="w-full text-left py-4 group cursor-pointer"
                  >
                    <span className={`flex items-center gap-1.5 text-xs font-medium ${EVENT_TYPE_STYLES[evt.type].badge}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${EVENT_TYPE_STYLES[evt.type].dot}`} />
                      {EVENT_TYPE_STYLES[evt.type].label}
                    </span>
                    <span className="mt-1.5 block text-[15px] font-medium text-slate-900 dark:text-slate-100 group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors">
                      {evt.competition.name}
                    </span>
                    <span className="mt-0.5 block text-[13px] text-slate-500 dark:text-slate-400">{evt.title}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-[13px] text-slate-500 dark:text-slate-400 max-w-[34ch]">
              Nothing on this day. Pick a date with a marker, or scroll the schedule below.
            </p>
          )}
        </aside>
      </div>

      {/* Schedule, grouped by month */}
      <section aria-labelledby="schedule-heading" className="pt-6">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="schedule-heading" className="text-xl font-bold text-slate-900 dark:text-slate-50">
            Full schedule
          </h2>
          <span className="font-mono tabular text-sm text-slate-400 dark:text-slate-500">{filteredEvents.length}</span>
        </div>

        {filteredEvents.length === 0 ? (
          <p className="mt-6 rounded-lg border border-dashed border-slate-300 dark:border-white/[0.12] px-5 py-6 text-[13px] text-slate-500 dark:text-slate-400">
            Nothing matches this filter.
          </p>
        ) : (
          <div className="mt-6 space-y-10">
            {scheduleGroups.map((group) => (
              <div key={group.key} className="grid grid-cols-1 md:grid-cols-[160px_minmax(0,1fr)] gap-x-8 gap-y-2">
                <h3 className="md:sticky md:top-24 self-start text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {group.label}
                  <span className="ml-2 font-mono tabular font-normal text-slate-400 dark:text-slate-500">{group.events.length}</span>
                </h3>
                <ol className="divide-y divide-slate-200 dark:divide-white/[0.06] border-t md:border-t-0 border-slate-200 dark:border-white/[0.06]">
                  {group.events.map((evt) => {
                    const d = parseIsoLocalDate(evt.isoDate);
                    return (
                      <li key={evt.id}>
                        <button
                          type="button"
                          onClick={() => onSelectCompetition(evt.competition)}
                          className="w-full flex items-start gap-4 py-3.5 text-left group cursor-pointer"
                        >
                          <span className="w-8 shrink-0 font-mono tabular text-lg font-semibold leading-6 text-slate-900 dark:text-slate-100">
                            {d ? String(d.getDate()).padStart(2, '0') : '--'}
                          </span>
                          <span className="flex-1 min-w-0">
                            <span className="block text-[15px] font-medium text-slate-900 dark:text-slate-100 truncate group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors">
                              {evt.competition.name}
                            </span>
                            <span className="mt-0.5 flex items-center gap-2 text-[13px] text-slate-500 dark:text-slate-400">
                              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${EVENT_TYPE_STYLES[evt.type].dot}`} />
                              <span className="truncate">{evt.title}</span>
                            </span>
                          </span>
                          <ChevronRight className="w-4 h-4 mt-1 shrink-0 text-slate-300 dark:text-slate-600 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all" />
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
