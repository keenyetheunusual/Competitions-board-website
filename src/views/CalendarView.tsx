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

const EVENT_TYPE_STYLES: Record<
  CalendarEventType,
  { dot: string; badge: string; chip: string; filterActive: string; label: string }
> = {
  Registration: {
    dot: 'bg-amber-500',
    badge: 'bg-amber-50 text-amber-900 border-amber-200 font-bold',
    chip: 'bg-amber-100 text-amber-900 border-amber-200',
    filterActive: 'bg-amber-500 text-white shadow-xs',
    label: 'Registration',
  },
  Memorial: {
    dot: 'bg-indigo-600',
    badge: 'bg-indigo-50 text-indigo-900 border-indigo-200 font-bold',
    chip: 'bg-indigo-100 text-indigo-900 border-indigo-200',
    filterActive: 'bg-indigo-600 text-white shadow-xs',
    label: 'Memorial / Brief',
  },
  'National Rounds': {
    dot: 'bg-sky-600',
    badge: 'bg-sky-50 text-sky-900 border-sky-200 font-bold',
    chip: 'bg-sky-100 text-sky-900 border-sky-200',
    filterActive: 'bg-sky-600 text-white shadow-xs',
    label: 'National Rounds',
  },
  'Final Rounds': {
    dot: 'bg-emerald-600',
    badge: 'bg-emerald-50 text-emerald-900 border-emerald-200 font-bold',
    chip: 'bg-emerald-100 text-emerald-900 border-emerald-200',
    filterActive: 'bg-emerald-600 text-white shadow-xs',
    label: 'Final Rounds',
  },
  Milestone: {
    dot: 'bg-[#0B2545]',
    badge: 'bg-slate-100 text-[#0B2545] border-slate-300 font-bold',
    chip: 'bg-slate-100 text-[#0B2545] border-slate-300',
    filterActive: 'bg-[#0B2545] text-white shadow-xs',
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

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header section */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-[#0B2545] uppercase tracking-wider mb-1">
            <CalendarIcon className="w-4 h-4 text-amber-500" />
            <span>Faculty of Law • University of Uyo</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0B2545] tracking-tight">
            Competitions Calendar
          </h1>
          <p className="text-sm text-slate-500 mt-1 max-w-2xl">
            Interactive monthly schedule of registration deadlines, memorial submissions, oral rounds, and competition milestones.
          </p>
        </div>

        <button
          onClick={() => onNavigate('competitions')}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B2545] hover:bg-[#133E7C] text-white font-bold text-xs shadow-xs transition-colors self-start md:self-auto cursor-pointer"
        >
          <span>Browse All Competitions</span>
          <ArrowRight className="w-4 h-4 text-amber-400" />
        </button>
      </div>

      {/* Event Type Filters */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          onClick={() => setFilterType('all')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all shrink-0 cursor-pointer ${
            filterType === 'all'
              ? 'bg-[#0B2545] text-white shadow-xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          All Events ({allEvents.length})
        </button>
        {(Object.keys(EVENT_TYPE_STYLES) as CalendarEventType[]).map((type) => {
          const style = EVENT_TYPE_STYLES[type];
          const count = allEvents.filter((e) => e.type === type).length;
          return (
            <button
              key={type}
              onClick={() => setFilterType(type)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
                filterType === type
                  ? style.filterActive
                  : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  filterType === type ? 'bg-white' : style.dot
                }`}
              />
              <span>
                {style.label} ({count})
              </span>
            </button>
          );
        })}
      </div>

      {/* Interactive Monthly Calendar + Selected Date Drawer */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 7-Column (Sun-Sat) Monthly Calendar Grid */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          {/* Calendar Toolbar */}
          <div className="p-4 sm:p-5 bg-[#0B2545] text-white flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Previous month"
                onClick={handlePrevMonth}
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <h2 className="text-base sm:text-lg font-extrabold tracking-tight min-w-[160px] text-center">
                {MONTH_NAMES[viewMonth]} {viewYear}
              </h2>
              <button
                type="button"
                aria-label="Next month"
                onClick={handleNextMonth}
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-white/10 text-amber-300 border border-white/15">
                {currentMonthEvents.length}{' '}
                {currentMonthEvents.length === 1 ? 'event' : 'events'} this month
              </span>
              <button
                type="button"
                onClick={handleJumpToday}
                className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#0B2545] text-xs font-bold transition-colors cursor-pointer"
              >
                Today
              </button>
            </div>
          </div>

          {/* Weekday Headers (Sun - Sat) */}
          <div className="grid grid-cols-7 bg-slate-50 border-b border-slate-200">
            {WEEKDAYS_SHORT.map((day, idx) => (
              <div
                key={day}
                className="py-2.5 text-center text-[11px] font-bold uppercase tracking-wider text-slate-500"
              >
                <span className="hidden sm:inline">{day}</span>
                <span className="sm:hidden">{WEEKDAYS_TINY[idx]}</span>
              </div>
            ))}
          </div>

          {/* Calendar Day Cells */}
          <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
            {gridCells.map((cell) => {
              const dayEvents = eventsByDate.get(cell.isoDate) || [];
              const isToday = cell.isoDate === todayIso;
              const isSelected = cell.isoDate === selectedIsoDate;

              return (
                <button
                  key={cell.isoDate}
                  type="button"
                  onClick={() => handleSelectCell(cell.isoDate, cell.inCurrentMonth)}
                  className={`min-h-[68px] sm:min-h-[92px] p-1.5 sm:p-2 text-left flex flex-col justify-between transition-colors cursor-pointer focus:outline-none ${
                    isSelected
                      ? 'bg-amber-50/80 ring-2 ring-inset ring-[#0B2545]'
                      : isToday
                      ? 'bg-blue-50/60'
                      : cell.inCurrentMonth
                      ? 'bg-white hover:bg-slate-50'
                      : 'bg-slate-50/60 text-slate-400 hover:bg-slate-100/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 w-full">
                    <span
                      className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold ${
                        isToday
                          ? 'bg-[#0B2545] text-white'
                          : isSelected
                          ? 'bg-amber-400 text-[#0B2545]'
                          : cell.inCurrentMonth
                          ? 'text-slate-800'
                          : 'text-slate-400'
                      }`}
                    >
                      {cell.day}
                    </span>
                    {dayEvents.length > 0 && (
                      <span className="text-[10px] font-bold text-[#0B2545] bg-slate-100 px-1.5 rounded-full sm:hidden">
                        {dayEvents.length}
                      </span>
                    )}
                  </div>

                  {/* Event markers */}
                  {dayEvents.length > 0 && (
                    <div className="mt-1 space-y-1 w-full overflow-hidden">
                      {/* Mobile dots */}
                      <div className="flex items-center gap-1 flex-wrap sm:hidden">
                        {dayEvents.slice(0, 4).map((evt) => (
                          <span
                            key={evt.id}
                            className={`w-2 h-2 rounded-full ${EVENT_TYPE_STYLES[evt.type].dot}`}
                          />
                        ))}
                      </div>

                      {/* Desktop compact chips */}
                      <div className="hidden sm:flex sm:flex-col gap-0.5">
                        {dayEvents.slice(0, 2).map((evt) => (
                          <span
                            key={evt.id}
                            className={`block truncate text-[10px] font-semibold px-1.5 py-0.5 rounded border ${
                              EVENT_TYPE_STYLES[evt.type].chip
                            }`}
                            title={evt.title}
                          >
                            {evt.title}
                          </span>
                        ))}
                        {dayEvents.length > 2 && (
                          <span className="text-[10px] font-bold text-slate-500 pl-1">
                            +{dayEvents.length - 2} more
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Empty Month Notice + Legend */}
          <div className="p-4 bg-slate-50 border-t border-slate-200 space-y-3">
            {currentMonthEvents.length === 0 && (
              <div className="p-3 rounded-xl bg-white border border-dashed border-slate-300 text-center text-xs text-slate-500">
                No scheduled competition events in{' '}
                <strong className="text-slate-700">
                  {MONTH_NAMES[viewMonth]} {viewYear}
                </strong>
                . Use the arrows above to browse other months.
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
              <span className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                Legend:
              </span>
              {(Object.keys(EVENT_TYPE_STYLES) as CalendarEventType[]).map((type) => (
                <span key={type} className="inline-flex items-center gap-1.5">
                  <span className={`w-2.5 h-2.5 rounded-full ${EVENT_TYPE_STYLES[type].dot}`} />
                  <span>{EVENT_TYPE_STYLES[type].label}</span>
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Selected Date Events Panel */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                Selected Date
              </span>
              <div className="flex items-center justify-between gap-2 mt-1">
                <h3 className="text-lg font-extrabold text-[#0B2545]">
                  {formatDateDdmmyyyy(selectedIsoDate)}
                </h3>
                {selectedIsoDate === todayIso && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-[#0B2545] border border-blue-200">
                    Today
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {selectedDateEvents.length}{' '}
                {selectedDateEvents.length === 1 ? 'scheduled event' : 'scheduled events'}
              </p>
            </div>

            {selectedDateEvents.length > 0 ? (
              <div className="space-y-3">
                {selectedDateEvents.map((evt) => (
                  <button
                    key={evt.id}
                    type="button"
                    onClick={() => onSelectCompetition(evt.competition)}
                    className="w-full text-left p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-blue-50/50 hover:border-[#0B2545]/40 transition-all space-y-1.5 cursor-pointer group"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full border ${
                          EVENT_TYPE_STYLES[evt.type].badge
                        }`}
                      >
                        {evt.type}
                      </span>
                      <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#0B2545]" />
                    </div>
                    <h4 className="text-xs font-extrabold text-slate-900 group-hover:text-[#0B2545]">
                      {evt.competition.name}
                    </h4>
                    <p className="text-xs font-semibold text-slate-700">{evt.title}</p>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      {evt.description}
                    </p>
                  </button>
                ))}
              </div>
            ) : (
              <div className="p-6 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center space-y-1.5">
                <Clock className="w-6 h-6 text-slate-400 mx-auto" />
                <p className="text-xs font-bold text-slate-700">No Events on This Date</p>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Select a highlighted date on the monthly calendar or browse the schedule below.
                </p>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500">
            Click any date cell with colored markers to inspect all deadlines and milestones falling on that day.
          </div>
        </div>
      </div>

      {/* Chronological Master Schedule List (Below Calendar) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base sm:text-lg font-extrabold text-[#0B2545]">
            Upcoming Schedule &amp; Key Milestones
          </h2>
          <span className="text-xs font-semibold text-slate-500">
            Showing {filteredEvents.length}{' '}
            {filteredEvents.length === 1 ? 'entry' : 'entries'} (DD/MM/YYYY)
          </span>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs divide-y divide-slate-100 overflow-hidden">
          {filteredEvents.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <CalendarIcon className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-800">No Scheduled Events</p>
              <p className="text-xs text-slate-500">
                No competition deadlines or milestones match the selected filter.
              </p>
            </div>
          ) : (
            filteredEvents.map((evt) => {
              const parts = evt.formattedDate.split('/');
              const dayNum = parts[0] || '--';
              const monthNum = parseInt(parts[1] || '1', 10) - 1;
              const monthShort = MONTH_NAMES[monthNum]?.slice(0, 3) || 'TBD';

              return (
                <div
                  key={evt.id}
                  onClick={() => onSelectCompetition(evt.competition)}
                  className="p-4 sm:p-5 hover:bg-slate-50/80 transition-colors cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-4 group"
                >
                  <div className="flex items-start gap-4">
                    {/* Date stamp box */}
                    <div className="w-14 h-14 rounded-xl bg-slate-100 border border-slate-200 flex flex-col items-center justify-center shrink-0 group-hover:bg-[#0B2545] group-hover:text-white transition-colors">
                      <span className="text-[10px] font-bold uppercase tracking-wider group-hover:text-amber-400">
                        {monthShort}
                      </span>
                      <span className="text-base font-extrabold group-hover:text-white">
                        {dayNum}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`text-[11px] px-2 py-0.5 rounded-full border ${
                            EVENT_TYPE_STYLES[evt.type].badge
                          }`}
                        >
                          {evt.type}
                        </span>
                        <h3 className="text-sm font-bold text-slate-900 group-hover:text-[#0B2545] transition-colors">
                          {evt.title}
                        </h3>
                      </div>

                      <p className="text-xs text-slate-500 font-medium">{evt.description}</p>
                      <p className="text-xs text-slate-400">
                        Date: <strong className="text-slate-700 font-mono">{evt.formattedDate}</strong>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                    <span className="text-xs font-bold text-[#0B2545] group-hover:underline flex items-center gap-1">
                      <span>View Competition</span>
                      <ChevronRight className="w-4 h-4" />
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
