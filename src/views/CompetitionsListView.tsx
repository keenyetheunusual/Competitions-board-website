import React, { useEffect, useMemo, useState } from 'react';
import { Competition, ViewMode } from '../types/competition';
import { StatusBadge } from '../components/StatusBadge';
import {
  Search,
  Filter,
  ArrowUpDown,
  Trophy,
  Calendar,
  FileText,
  ChevronRight,
  ExternalLink,
  MapPin,
  CheckCircle2,
  XCircle,
  Clock,
  Sparkles,
} from 'lucide-react';
import { isEffectiveEoiOpen } from '../utils/eoiDeadline';
import { CompetitionCard } from '../components/CompetitionCard';

interface CompetitionsListViewProps {
  competitions: Competition[];
  onSelectCompetition: (comp: Competition) => void;
  onNavigate: (view: ViewMode) => void;
}

type RegistrationFilter = 'all' | 'registered' | 'not-registered';
type SortField = 'name' | 'regDeadline' | 'memDeadline' | 'edition';
type SortOrder = 'asc' | 'desc';

const BASE_CATEGORIES = [
  'International Moot',
  'National Moot',
  'Regional Moot',
  'Specialised Law',
  'Academic Advocacy',
  'Arbitration',
  'Client Consultation',
  'Mediation & Negotiation',
  'Essay & Scholarly Writing',
];

export const CompetitionsListView: React.FC<CompetitionsListViewProps> = ({
  competitions,
  onSelectCompetition,
  onNavigate,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<RegistrationFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [sortField, setSortField] = useState<SortField>('regDeadline');
  const [sortOrder, setSortOrder] = useState<SortOrder>('asc');
  const [viewFormat, setViewFormat] = useState<'table' | 'cards'>('cards');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  const publishedCompetitions = useMemo(
    () => competitions.filter((c) => c.isPublished !== false),
    [competitions]
  );

  const categoryOptions = useMemo(() => {
    const set = new Set<string>(BASE_CATEGORIES);
    publishedCompetitions.forEach((c) => {
      if (c.category) set.add(c.category);
    });
    return Array.from(set);
  }, [publishedCompetitions]);

  // Filter and sort competitions
  const filteredCompetitions = useMemo(() => {
    let result = [...publishedCompetitions];

    // Filter by search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.abbreviation.toLowerCase().includes(q) ||
          c.edition.toLowerCase().includes(q) ||
          c.fullName.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q) ||
          c.finalRoundsLocation.toLowerCase().includes(q)
      );
    }

    // Filter by category
    if (categoryFilter !== 'all') {
      result = result.filter((c) => c.category === categoryFilter);
    }

    // Filter by registration status
    if (statusFilter === 'registered') {
      result = result.filter((c) => c.registeredStatus === true);
    } else if (statusFilter === 'not-registered') {
      result = result.filter((c) => c.registeredStatus === false);
    }

    // Sort (place missing ISO dates last in ascending order)
    result.sort((a, b) => {
      let comparison = 0;
      if (sortField === 'name') {
        comparison = a.name.localeCompare(b.name);
      } else if (sortField === 'edition') {
        comparison = a.edition.localeCompare(b.edition);
      } else if (sortField === 'regDeadline') {
        const aIso = a.registrationDeadlineIso || '9999-12-31';
        const bIso = b.registrationDeadlineIso || '9999-12-31';
        comparison = aIso.localeCompare(bIso);
      } else if (sortField === 'memDeadline') {
        const aIso = a.memorialDeadlineIso || '9999-12-31';
        const bIso = b.memorialDeadlineIso ? b.memorialDeadlineIso : '9999-12-31';
        comparison = aIso.localeCompare(bIso);
      }

      return sortOrder === 'asc' ? comparison : -comparison;
    });

    return result;
  }, [publishedCompetitions, searchQuery, categoryFilter, statusFilter, sortField, sortOrder]);

  const handleSortToggle = (field: SortField) => {
    if (sortField === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
  };

  const resetFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setCategoryFilter('all');
  };

  const totalRegistered = publishedCompetitions.filter((c) => c.registeredStatus).length;
  const totalNotRegistered = publishedCompetitions.length - totalRegistered;

  const chip = (active: boolean) =>
    `inline-flex items-center gap-1.5 h-8 px-3 rounded-md text-[13px] font-medium whitespace-nowrap transition-colors duration-200 cursor-pointer ${
      active
        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900 dark:bg-ink-inset dark:text-slate-400 dark:hover:bg-ink-hover dark:hover:text-slate-100'
    }`;

  const sortOptions: { field: SortField; label: string }[] = [
    { field: 'regDeadline', label: 'Registration deadline' },
    { field: 'memDeadline', label: 'Memorial deadline' },
    { field: 'name', label: 'Name' },
  ];

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pt-2">
        <div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-slate-900 dark:text-slate-50">
            Explore competitions
            <span className="ml-2 font-mono tabular text-lg font-medium text-slate-400 dark:text-slate-500">
              ({publishedCompetitions.length})
            </span>
          </h1>
          <p className="mt-2 text-[15px] text-slate-500 dark:text-slate-400 max-w-[60ch]">
            Moot court, arbitration and academic advocacy competitions open to University of Uyo law students.
          </p>
        </div>

        <div
          role="group"
          aria-label="Layout"
          className="inline-flex self-start md:self-auto rounded-md bg-slate-100 dark:bg-ink-sunken p-0.5 text-[13px] font-semibold"
        >
          {(['cards', 'table'] as const).map((fmt) => (
            <button
              key={fmt}
              type="button"
              onClick={() => setViewFormat(fmt)}
              aria-pressed={viewFormat === fmt}
              className={`h-8 px-3.5 rounded transition-colors duration-200 cursor-pointer ${
                viewFormat === fmt
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-ink-inset dark:text-slate-100'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-500 dark:hover:text-slate-200'
              }`}
            >
              {fmt === 'cards' ? 'Grid' : 'Table'}
            </button>
          ))}
        </div>
      </div>

      {/* Toolbar */}
      <div className="space-y-4 pb-6 border-b border-slate-200 dark:border-white/[0.07]">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, abbreviation, edition or city"
              aria-label="Search competitions"
              className="w-full h-10 pl-9 pr-16 text-sm rounded-md border border-slate-200 dark:border-white/[0.09] bg-white dark:bg-ink-sunken text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 bg-slate-100 dark:bg-ink-inset px-2 py-1 rounded cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          <div className="flex gap-3">
            <label className="relative">
              <span className="sr-only">Sort by</span>
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={sortField}
                onChange={(e) => {
                  setSortField(e.target.value as SortField);
                  setSortOrder('asc');
                }}
                className="h-10 pl-8 pr-8 text-[13px] font-medium rounded-md border border-slate-200 dark:border-white/[0.09] bg-white dark:bg-ink-sunken text-slate-700 dark:text-slate-300 focus:outline-none focus:border-blue-600 cursor-pointer"
              >
                {sortOptions.map((o) => (
                  <option key={o.field} value={o.field}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
              aria-label={sortOrder === 'asc' ? 'Sorted ascending, switch to descending' : 'Sorted descending, switch to ascending'}
              className="h-10 w-10 shrink-0 rounded-md border border-slate-200 dark:border-white/[0.09] bg-white dark:bg-ink-sunken text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 font-mono text-sm transition-colors cursor-pointer"
            >
              {sortOrder === 'asc' ? '↑' : '↓'}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto -mx-1 px-1 pb-1">
          <button type="button" onClick={() => setStatusFilter('all')} className={chip(statusFilter === 'all')}>
            All
          </button>
          <button type="button" onClick={() => setStatusFilter('registered')} className={chip(statusFilter === 'registered')}>
            Registered <span className="font-mono tabular opacity-60">{totalRegistered}</span>
          </button>
          <button type="button" onClick={() => setStatusFilter('not-registered')} className={chip(statusFilter === 'not-registered')}>
            Not registered <span className="font-mono tabular opacity-60">{totalNotRegistered}</span>
          </button>
          <span aria-hidden="true" className="w-px h-5 bg-slate-200 dark:bg-white/[0.09] mx-1 shrink-0" />
          <button type="button" onClick={() => setCategoryFilter('all')} className={chip(categoryFilter === 'all')}>
            Every category
          </button>
          {categoryOptions.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(categoryFilter === cat ? 'all' : cat)}
              className={chip(categoryFilter === cat)}
            >
              {cat}
            </button>
          ))}
        </div>

        {(searchQuery || categoryFilter !== 'all' || statusFilter !== 'all') && (
          <p className="text-[13px] text-slate-500 dark:text-slate-400">
            Showing <strong className="font-semibold text-slate-900 dark:text-slate-100">{filteredCompetitions.length}</strong> of{' '}
            {publishedCompetitions.length}.{' '}
            <button type="button" onClick={resetFilters} className="font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer">
              Clear filters
            </button>
          </p>
        )}
      </div>

      {/* Main Table View */}
      {viewFormat === 'table' ? (
        <div className="rounded-lg border border-slate-200 dark:border-white/[0.09] bg-white dark:bg-ink-raised/60 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/90 dark:bg-ink-inset text-slate-700 dark:text-slate-300 text-xs uppercase tracking-wider font-bold border-b border-slate-200 dark:border-slate-700">
                  <th
                    scope="col"
                    className="py-3.5 px-4 sm:px-6 cursor-pointer hover:bg-slate-100 dark:hover:bg-ink-hover transition-colors"
                    onClick={() => handleSortToggle('name')}
                  >
                    <div className="flex items-center gap-1.5">
                      <span>Competition Name</span>
                      <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                  </th>
                  <th scope="col" className="py-3.5 px-3">
                    Abbreviation
                  </th>
                  <th
                    scope="col"
                    className="py-3.5 px-3 cursor-pointer hover:bg-slate-100 dark:hover:bg-ink-hover transition-colors"
                    onClick={() => handleSortToggle('edition')}
                  >
                    <div className="flex items-center gap-1.5">
                      <span>Edition</span>
                      <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                  </th>
                  <th
                    scope="col"
                    className="py-3.5 px-3 cursor-pointer hover:bg-slate-100 dark:hover:bg-ink-hover transition-colors"
                    onClick={() => handleSortToggle('regDeadline')}
                  >
                    <div className="flex items-center gap-1.5">
                      <span>Registration Deadline</span>
                      <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                  </th>
                  <th
                    scope="col"
                    className="py-3.5 px-3 cursor-pointer hover:bg-slate-100 dark:hover:bg-ink-hover transition-colors"
                    onClick={() => handleSortToggle('memDeadline')}
                  >
                    <div className="flex items-center gap-1.5">
                      <span>Memorial / Brief Deadline</span>
                      <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                  </th>
                  <th scope="col" className="py-3.5 px-3 text-center">
                    Registration Status
                  </th>
                  <th scope="col" className="py-3.5 px-3 text-center">
                    EOI Status
                  </th>
                  <th scope="col" className="py-3.5 px-4 sm:px-6 text-right">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {filteredCompetitions.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-500 dark:text-slate-400">
                      <div className="max-w-sm mx-auto space-y-2">
                        <Trophy className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                        <p className="font-semibold text-slate-800 dark:text-slate-100">No competitions found</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Try adjusting your search criteria or resetting the registration status filter.
                        </p>
                        <button
                          onClick={resetFilters}
                          className="mt-2 text-xs font-bold text-brand-primary dark:text-blue-400 hover:underline cursor-pointer"
                        >
                          Reset Filters
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredCompetitions.map((comp) => (
                    <tr
                      key={comp.id}
                      onClick={() => onSelectCompetition(comp)}
                      className="hover:bg-blue-50/40 dark:hover:bg-ink-inset transition-colors cursor-pointer group"
                    >
                      {/* Column 1: Competition Name */}
                      <td className="py-4 px-4 sm:px-6">
                        <div className="flex items-start gap-3">
                          <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-brand-primary dark:text-blue-400 flex items-center justify-center shrink-0 border border-blue-100/80 dark:border-blue-800/70 group-hover:bg-brand-primary dark:group-hover:bg-blue-600 group-hover:text-white transition-colors">
                            <Trophy className="w-4 h-4" />
                          </div>
                          <div>
                            <span className="font-bold text-slate-900 dark:text-white group-hover:text-brand-primary dark:group-hover:text-blue-300 transition-colors leading-snug block">
                              {comp.name}
                            </span>
                            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium block mt-0.5 line-clamp-1 max-w-md">
                              {comp.fullName}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Column 2: Abbreviation */}
                      <td className="py-4 px-3 font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-ink-inset text-slate-700 dark:text-blue-300 text-xs font-mono font-bold border border-slate-200 dark:border-slate-700">
                          {comp.abbreviation}
                        </span>
                      </td>

                      {/* Column 3: Edition */}
                      <td className="py-4 px-3 text-slate-600 dark:text-slate-300 text-xs whitespace-nowrap font-medium">
                        {comp.edition}
                      </td>

                      {/* Column 4: Registration Deadline */}
                      <td className="py-4 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-800 dark:text-slate-200">
                          <Calendar className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                          <span>{comp.registrationDeadline}</span>
                        </div>
                      </td>

                      {/* Column 5: Memorial/Brief Deadline */}
                      <td className="py-4 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-800 dark:text-slate-200">
                          <FileText className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                          <span>{comp.memorialDeadline}</span>
                        </div>
                      </td>

                      {/* Column 6: Registration Status */}
                      <td className="py-4 px-3 text-center whitespace-nowrap">
                        <StatusBadge registered={comp.registeredStatus} size="sm" />
                      </td>

                      {/* Column 7: EOI Status */}
                      <td className="py-4 px-3 text-center whitespace-nowrap">
                        {(() => {
                          const eoiCurrentlyOpen =
                            comp.isPublished !== false &&
                            isEffectiveEoiOpen(comp.eoiOpen === true, comp.eoiClosesAt, nowMs);
                          return (
                            <span
                              className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-0.5 rounded-full font-semibold border ${
                                eoiCurrentlyOpen
                                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              {eoiCurrentlyOpen ? 'EOI Open' : 'EOI Closed'}
                            </span>
                          );
                        })()}
                      </td>

                      {/* Column 7: Action */}
                      <td className="py-4 px-4 sm:px-6 text-right whitespace-nowrap">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectCompetition(comp);
                          }}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-primary dark:text-blue-300 hover:text-white hover:bg-brand-primary dark:hover:bg-blue-400 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-brand-primary dark:hover:border-blue-600 transition-all duration-150 cursor-pointer shadow-2xs"
                        >
                          <span>View Details</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : filteredCompetitions.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 dark:border-white/[0.12] px-6 py-14 text-center">
          <p className="text-base font-semibold text-slate-800 dark:text-slate-200">No competitions match</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Try a different search, or clear the category and registration filters.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-5 inline-flex items-center h-9 px-4 rounded-md bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-semibold hover:bg-slate-800 dark:hover:bg-white transition-colors cursor-pointer"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredCompetitions.map((comp, i) => (
            <CompetitionCard key={comp.id} index={i} competition={comp} nowMs={nowMs} onSelect={onSelectCompetition} />
          ))}
        </div>
      )}
    </div>
  );
};
