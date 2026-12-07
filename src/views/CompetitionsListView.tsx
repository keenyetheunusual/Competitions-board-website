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

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header section */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-2 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-brand-primary dark:text-blue-400 uppercase tracking-wider mb-1">
            <Trophy className="w-4 h-4 text-brand-secondary dark:text-blue-400" />
            <span>Official University Roster</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-brand-primary dark:text-white tracking-tight">
            All Competitions
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
            Browse, filter, and review details for all legal moot courts and academic advocacy competitions available to University of Uyo law students and delegations.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start md:self-auto">
          {/* Format toggle: Table vs Card */}
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1B36] p-0.5 text-xs font-semibold shadow-2xs">
            <button
              onClick={() => setViewFormat('table')}
              className={`px-3 py-1.5 rounded-md transition-all cursor-pointer ${
                viewFormat === 'table'
                  ? 'bg-brand-primary dark:bg-blue-700 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Table View
            </button>
            <button
              onClick={() => setViewFormat('cards')}
              className={`px-3 py-1.5 rounded-md transition-all cursor-pointer ${
                viewFormat === 'cards'
                  ? 'bg-brand-primary dark:bg-blue-700 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Card View
            </button>
          </div>
        </div>
      </div>

      {/* Search Bar & Filters Controls Bar */}
      <div className="bg-white dark:bg-[#0E1B36] p-4 sm:p-5 rounded-xl border border-slate-200 dark:border-slate-700/80 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by competition name, abbreviation, edition..."
              className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-600 focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-500 focus:border-transparent bg-slate-50/50 dark:bg-[#091326] hover:bg-white dark:hover:bg-[#0B1730] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 transition-colors"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          {/* Category Filter */}
          <div className="relative shrink-0">
            <Filter className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full sm:w-48 pl-8 pr-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-600 bg-slate-50/50 dark:bg-[#091326] hover:bg-white dark:hover:bg-[#0B1730] text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-500"
            >
              <option value="all">All Categories</option>
              {categoryOptions.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          {/* Registration Status Filter Tabs */}
          <div className="flex items-center gap-1.5 bg-slate-100/90 dark:bg-[#091326] p-1 rounded-lg shrink-0 overflow-x-auto border border-transparent dark:border-slate-800">
            <button
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                statusFilter === 'all'
                  ? 'bg-white dark:bg-[#16294D] text-brand-primary dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              All ({publishedCompetitions.length})
            </button>
            <button
              onClick={() => setStatusFilter('registered')}
              className={`px-3 py-1.5 rounded-md text-xs font-bold inline-flex items-center gap-1 transition-all whitespace-nowrap cursor-pointer ${
                statusFilter === 'registered'
                  ? 'bg-white dark:bg-[#16294D] text-emerald-800 dark:text-emerald-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Registered ({totalRegistered})</span>
            </button>
            <button
              onClick={() => setStatusFilter('not-registered')}
              className={`px-3 py-1.5 rounded-md text-xs font-bold inline-flex items-center gap-1 transition-all whitespace-nowrap cursor-pointer ${
                statusFilter === 'not-registered'
                  ? 'bg-white dark:bg-[#16294D] text-slate-800 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <XCircle className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
              <span>Not Registered ({totalNotRegistered})</span>
            </button>
          </div>
        </div>

        {/* Status bar info */}
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800 flex-wrap gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span>Showing <strong className="text-slate-800 dark:text-slate-100">{filteredCompetitions.length}</strong> of {publishedCompetitions.length} competitions</span>
            {searchQuery && (
              <span className="text-amber-700 dark:text-amber-400 font-medium">
                (filtered by &ldquo;{searchQuery}&rdquo;)
              </span>
            )}
            {categoryFilter !== 'all' && (
              <span className="text-brand-primary dark:text-blue-400 font-semibold">
                • Category: {categoryFilter}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-400 dark:text-slate-500">Sort:</span>
            <button
              onClick={() => handleSortToggle('name')}
              className={`hover:text-brand-primary dark:hover:text-blue-300 font-semibold cursor-pointer ${sortField === 'name' ? 'text-brand-primary dark:text-blue-400 underline' : 'text-slate-600 dark:text-slate-400'}`}
            >
              Name {sortField === 'name' && (sortOrder === 'asc' ? '↑' : '↓')}
            </button>
            <span>•</span>
            <button
              onClick={() => handleSortToggle('regDeadline')}
              className={`hover:text-brand-primary dark:hover:text-blue-300 font-semibold cursor-pointer ${sortField === 'regDeadline' ? 'text-brand-primary dark:text-blue-400 underline' : 'text-slate-600 dark:text-slate-400'}`}
            >
              Reg Deadline {sortField === 'regDeadline' && (sortOrder === 'asc' ? '↑' : '↓')}
            </button>
            <span>•</span>
            <button
              onClick={() => handleSortToggle('memDeadline')}
              className={`hover:text-brand-primary dark:hover:text-blue-300 font-semibold cursor-pointer ${sortField === 'memDeadline' ? 'text-brand-primary dark:text-blue-400 underline' : 'text-slate-600 dark:text-slate-400'}`}
            >
              Memorial Deadline {sortField === 'memDeadline' && (sortOrder === 'asc' ? '↑' : '↓')}
            </button>
          </div>
        </div>
      </div>

      {/* Main Table View */}
      {viewFormat === 'table' ? (
        <div className="bg-white dark:bg-[#0E1B36] rounded-xl border border-slate-200 dark:border-slate-700/80 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/90 dark:bg-[#132342] text-slate-700 dark:text-slate-300 text-xs uppercase tracking-wider font-bold border-b border-slate-200 dark:border-slate-700">
                  <th
                    scope="col"
                    className="py-3.5 px-4 sm:px-6 cursor-pointer hover:bg-slate-100 dark:hover:bg-[#192D55] transition-colors"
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
                    className="py-3.5 px-3 cursor-pointer hover:bg-slate-100 dark:hover:bg-[#192D55] transition-colors"
                    onClick={() => handleSortToggle('edition')}
                  >
                    <div className="flex items-center gap-1.5">
                      <span>Edition</span>
                      <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                  </th>
                  <th
                    scope="col"
                    className="py-3.5 px-3 cursor-pointer hover:bg-slate-100 dark:hover:bg-[#192D55] transition-colors"
                    onClick={() => handleSortToggle('regDeadline')}
                  >
                    <div className="flex items-center gap-1.5">
                      <span>Registration Deadline</span>
                      <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                  </th>
                  <th
                    scope="col"
                    className="py-3.5 px-3 cursor-pointer hover:bg-slate-100 dark:hover:bg-[#192D55] transition-colors"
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
                      className="hover:bg-blue-50/40 dark:hover:bg-[#152546] transition-colors cursor-pointer group"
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
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-[#152546] text-slate-700 dark:text-blue-300 text-xs font-mono font-bold border border-slate-200 dark:border-slate-700">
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
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-primary dark:text-blue-300 hover:text-white hover:bg-brand-primary dark:hover:bg-blue-700 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-brand-primary dark:hover:border-blue-600 transition-all duration-150 cursor-pointer shadow-2xs"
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
        <div className="bg-white dark:bg-[#0E1B36] rounded-xl border border-slate-200 dark:border-slate-700/80 p-12 text-center text-slate-500 dark:text-slate-400 shadow-xs">
          <div className="max-w-sm mx-auto space-y-2">
            <Trophy className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="font-semibold text-slate-800 dark:text-slate-100">No competitions found</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Try adjusting your search criteria, category filter, or registration status filter.
            </p>
            <button
              onClick={resetFilters}
              className="mt-2 text-xs font-bold text-brand-primary dark:text-blue-400 hover:underline cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        </div>
      ) : (
        /* Default Card View */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filteredCompetitions.map((comp) => (
            <div
              key={comp.id}
              onClick={() => onSelectCompetition(comp)}
              className="bg-white dark:bg-[#0E1B36] rounded-xl border border-slate-200 dark:border-slate-700/80 p-5 shadow-xs hover:shadow-md hover:border-slate-300 dark:hover:border-blue-500/60 transition-all cursor-pointer flex flex-col justify-between group"
            >
              <div>
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-[#152546] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                      {comp.abbreviation}
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-brand-primary dark:text-blue-300 border border-blue-100 dark:border-blue-800/70">
                      {comp.category}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                      {comp.edition}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                    {(() => {
                      const eoiCurrentlyOpen =
                        comp.isPublished !== false &&
                        isEffectiveEoiOpen(comp.eoiOpen === true, comp.eoiClosesAt, nowMs);
                      return (
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-0.5 rounded-full font-semibold border shadow-xs ${
                            eoiCurrentlyOpen
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {eoiCurrentlyOpen ? (
                            <>
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
                              <span>EOI Open</span>
                            </>
                          ) : (
                            <span>EOI Closed</span>
                          )}
                        </span>
                      );
                    })()}
                    <StatusBadge registered={comp.registeredStatus} size="sm" />
                  </div>
                </div>

                <h3 className="font-bold text-base text-slate-900 dark:text-white group-hover:text-brand-primary dark:group-hover:text-blue-300 transition-colors line-clamp-2 leading-snug">
                  {comp.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-2 leading-relaxed">
                  {comp.description}
                </p>

                {(comp.benefits || []).length > 0 && (
                  <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300 flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-amber-500" />
                      <span>What You Stand to Gain</span>
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {(comp.benefits || []).slice(0, 3).map((benefit, idx) => (
                        <span
                          key={idx}
                          className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 border border-amber-200/80 dark:border-amber-800/60 line-clamp-1 max-w-[220px]"
                        >
                          {benefit}
                        </span>
                      ))}
                      {(comp.benefits || []).length > 3 && (
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 px-1.5 py-0.5">
                          +{(comp.benefits || []).length - 3} more
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="bg-amber-50/60 dark:bg-amber-950/35 p-2 rounded-lg border border-amber-100 dark:border-amber-800/50">
                    <span className="text-[10px] uppercase font-bold text-amber-900 dark:text-amber-300 block">
                      Reg Deadline
                    </span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200 text-xs">
                      {comp.registrationDeadline}
                    </span>
                  </div>
                  <div className="bg-indigo-50/60 dark:bg-indigo-950/35 p-2 rounded-lg border border-indigo-100 dark:border-indigo-800/50">
                    <span className="text-[10px] uppercase font-bold text-indigo-900 dark:text-indigo-300 block">
                      Memorial Deadline
                    </span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200 text-xs">
                      {comp.memorialDeadline}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-1">
                  <span className="truncate max-w-[200px]">
                    Finals: {comp.finalRoundsLocation}
                  </span>
                  <span className="font-bold text-brand-primary dark:text-blue-400 group-hover:underline flex items-center gap-1">
                    Details <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
