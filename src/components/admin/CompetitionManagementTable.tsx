import React, { useState, useMemo } from 'react';
import { CompetitionDbRecord } from '../../types/competition';
import { formatDateDdmmyyyy } from '../../utils/dateFormat';
import {
  Search,
  Plus,
  Eye,
  Edit2,
  Trash2,
  Clock,
  Trophy,
  RefreshCw,
  Globe,
  EyeOff,
  Loader2,
  ExternalLink,
} from 'lucide-react';

interface CompetitionManagementTableProps {
  competitions: CompetitionDbRecord[];
  isLoading: boolean;
  togglingPublishId?: string | null;
  onRefresh: () => void;
  onAddNew: () => void;
  onView: (comp: CompetitionDbRecord) => void;
  onPreview: (comp: CompetitionDbRecord) => void;
  onEdit: (comp: CompetitionDbRecord) => void;
  onDelete: (comp: CompetitionDbRecord) => void;
  onTogglePublish: (comp: CompetitionDbRecord) => void;
}

export const CompetitionManagementTable: React.FC<CompetitionManagementTableProps> = ({
  competitions,
  isLoading,
  togglingPublishId,
  onRefresh,
  onAddNew,
  onView,
  onPreview,
  onEdit,
  onDelete,
  onTogglePublish,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [visibilityFilter, setVisibilityFilter] = useState<'ALL' | 'PUBLISHED' | 'DRAFT'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'REGISTERED' | 'NOT_REGISTERED'>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | 'High' | 'Medium' | 'Routine'>('ALL');

  const publishedCount = useMemo(
    () => competitions.filter((c) => Boolean(c.is_published)).length,
    [competitions]
  );
  const draftCount = competitions.length - publishedCount;

  // Extract unique categories from data
  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    competitions.forEach((c) => {
      if (c.category) set.add(c.category);
    });
    return Array.from(set);
  }, [competitions]);

  // Filtered dataset
  const filteredCompetitions = useMemo(() => {
    return competitions.filter((comp) => {
      // Search matches name, abbreviation, full name, or ID
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesName = comp.name?.toLowerCase().includes(q);
        const matchesAbbr = comp.abbreviation?.toLowerCase().includes(q);
        const matchesFullName = comp.full_name?.toLowerCase().includes(q);
        const matchesId = comp.id?.toLowerCase().includes(q);
        if (!matchesName && !matchesAbbr && !matchesFullName && !matchesId) {
          return false;
        }
      }

      // Visibility filter
      if (visibilityFilter === 'PUBLISHED' && !comp.is_published) return false;
      if (visibilityFilter === 'DRAFT' && comp.is_published) return false;

      // Category filter
      if (categoryFilter !== 'ALL' && comp.category !== categoryFilter) {
        return false;
      }

      // Registration status filter
      if (statusFilter === 'REGISTERED' && !comp.registered_status) return false;
      if (statusFilter === 'NOT_REGISTERED' && comp.registered_status) return false;

      // Priority filter
      if (priorityFilter !== 'ALL' && comp.priority_level !== priorityFilter) return false;

      return true;
    });
  }, [competitions, searchQuery, visibilityFilter, categoryFilter, statusFilter, priorityFilter]);

  const hasActiveFilters =
    Boolean(searchQuery) ||
    visibilityFilter !== 'ALL' ||
    categoryFilter !== 'ALL' ||
    statusFilter !== 'ALL' ||
    priorityFilter !== 'ALL';

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* Top Section Header & Actions */}
      <div className="bg-white dark:bg-ink-raised rounded-2xl border border-slate-200 dark:border-slate-700/80 p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-extrabold text-brand-primary dark:text-white tracking-tight">
              Manage Competitions
            </h2>
            <span className="px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-brand-primary dark:text-blue-300 font-bold text-xs border border-blue-200 dark:border-blue-800/70">
              {competitions.length} Total
            </span>
            <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 font-bold text-xs border border-emerald-200 dark:border-emerald-800/70">
              {publishedCount} Published
            </span>
            <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 font-bold text-xs border border-amber-200 dark:border-amber-800/70">
              {draftCount} Draft
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Create, preview, publish/unpublish, and manage official faculty moot court and advocacy competition records in <code className="font-mono text-slate-700 dark:text-slate-300">public.competitions</code>.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            onClick={onRefresh}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-slate-100 dark:bg-ink-inset hover:bg-slate-200 dark:hover:bg-ink-hover text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
            title="Refresh database records"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-brand-primary dark:text-blue-400' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <button
            onClick={onAddNew}
            className="inline-flex items-center gap-2 px-4 py-2 bg-brand-primary dark:bg-blue-500 hover:bg-brand-secondary dark:hover:bg-blue-400 text-white dark:text-slate-950 text-xs font-bold rounded-xl transition-all shadow-xs cursor-pointer hover:shadow-md"
          >
            <Plus className="w-4 h-4 text-brand-gold" />
            <span>Add New Competition</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white dark:bg-ink-raised rounded-2xl border border-slate-200 dark:border-slate-700/80 p-4 shadow-xs space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          {/* Search Input */}
          <div className="md:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, acronym, or slug..."
              className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-600 focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-500 bg-slate-50/50 dark:bg-ink-sunken hover:bg-white dark:hover:bg-ink-raised dark:text-slate-100 dark:placeholder:text-slate-500 text-xs transition-colors"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>

          {/* Visibility Filter */}
          <div className="md:col-span-2">
            <select
              value={visibilityFilter}
              onChange={(e) => setVisibilityFilter(e.target.value as any)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-500 bg-slate-50/50 dark:bg-ink-sunken hover:bg-white dark:hover:bg-ink-raised text-xs text-slate-700 dark:text-slate-100 transition-colors"
            >
              <option value="ALL">All Visibility</option>
              <option value="PUBLISHED">Published ({publishedCount})</option>
              <option value="DRAFT">Draft / Unpublished ({draftCount})</option>
            </select>
          </div>

          {/* Category Filter */}
          <div className="md:col-span-2">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-500 bg-slate-50/50 dark:bg-ink-sunken hover:bg-white dark:hover:bg-ink-raised text-xs text-slate-700 dark:text-slate-100 transition-colors"
            >
              <option value="ALL">All Categories</option>
              {availableCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          {/* Registration Status Filter */}
          <div className="md:col-span-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-500 bg-slate-50/50 dark:bg-ink-sunken hover:bg-white dark:hover:bg-ink-raised text-xs text-slate-700 dark:text-slate-100 transition-colors"
            >
              <option value="ALL">All Registration</option>
              <option value="REGISTERED">Registered</option>
              <option value="NOT_REGISTERED">Not Registered</option>
            </select>
          </div>

          {/* Priority Filter */}
          <div className="md:col-span-2">
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as any)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-500 bg-slate-50/50 dark:bg-ink-sunken hover:bg-white dark:hover:bg-ink-raised text-xs text-slate-700 dark:text-slate-100 transition-colors"
            >
              <option value="ALL">All Priorities</option>
              <option value="High">High Priority</option>
              <option value="Medium">Medium Priority</option>
              <option value="Routine">Routine Priority</option>
            </select>
          </div>
        </div>

        {/* Count Bar */}
        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-700/80">
          <span>
            Showing <strong className="text-slate-800 dark:text-slate-200">{filteredCompetitions.length}</strong> of{' '}
            <strong className="text-slate-800 dark:text-slate-200">{competitions.length}</strong> recorded competitions
          </span>
          {hasActiveFilters && (
            <button
              onClick={() => {
                setSearchQuery('');
                setVisibilityFilter('ALL');
                setCategoryFilter('ALL');
                setStatusFilter('ALL');
                setPriorityFilter('ALL');
              }}
              className="text-blue-700 dark:text-blue-400 font-semibold hover:underline cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>
      </div>

      {/* Main Table View */}
      <div className="bg-white dark:bg-ink-raised rounded-2xl border border-slate-200 dark:border-slate-700/80 overflow-hidden shadow-xs">
        {isLoading ? (
          <div className="p-12 text-center space-y-3">
            <RefreshCw className="w-6 h-6 animate-spin text-brand-primary dark:text-blue-400 mx-auto" />
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Loading competitions from Supabase...</p>
          </div>
        ) : filteredCompetitions.length === 0 ? (
          <div className="p-12 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-ink-inset flex items-center justify-center mx-auto text-slate-400">
              <Trophy className="w-6 h-6" />
            </div>
            <div className="space-y-1 max-w-sm mx-auto">
              <h3 className="font-bold text-slate-800 dark:text-white text-sm">
                {competitions.length === 0 ? 'No Competitions In Database' : 'No Matching Competitions'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {competitions.length === 0
                  ? 'Get started by creating your first moot or academic competition record.'
                  : 'Try adjusting your search query or clear your active filters.'}
              </p>
            </div>
            {competitions.length === 0 && (
              <button
                onClick={onAddNew}
                className="inline-flex items-center gap-2 px-4 py-2 bg-brand-primary dark:bg-blue-500 text-white dark:text-slate-950 text-xs font-bold rounded-xl hover:bg-brand-secondary dark:hover:bg-blue-400 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4 text-brand-gold" />
                <span>Add Competition</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 dark:bg-ink-inset border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold uppercase tracking-wider text-[10px]">
                  <th className="py-3.5 px-4 sm:px-6">Competition</th>
                  <th className="py-3.5 px-4">Visibility</th>
                  <th className="py-3.5 px-4">Category &amp; Edition</th>
                  <th className="py-3.5 px-4">Registration Deadline</th>
                  <th className="py-3.5 px-4">Team Status</th>
                  <th className="py-3.5 px-4">Priority</th>
                  <th className="py-3.5 px-4 sm:px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700/70 text-slate-700 dark:text-slate-300">
                {filteredCompetitions.map((comp) => {
                  const isPublished = Boolean(comp.is_published);
                  const isToggling = togglingPublishId === comp.id;

                  return (
                    <tr
                      key={comp.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-ink-inset transition-colors group"
                    >
                      {/* Competition Name & Abbr */}
                      <td className="py-4 px-4 sm:px-6">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-extrabold text-brand-primary dark:text-white text-xs sm:text-sm">
                              {comp.name}
                            </span>
                            {comp.abbreviation && (
                              <span className="font-bold font-mono text-[11px] bg-slate-100 dark:bg-ink-inset text-slate-700 dark:text-slate-200 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-600">
                                {comp.abbreviation}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] font-mono text-slate-400 dark:text-slate-500 truncate max-w-xs">
                            id: {comp.id}
                          </p>
                        </div>
                      </td>

                      {/* Public Visibility Badge */}
                      <td className="py-4 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold text-[10px] border ${
                            isPublished
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70'
                              : 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/70'
                          }`}
                        >
                          {isPublished ? (
                            <Globe className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <EyeOff className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                          )}
                          <span>{isPublished ? 'Published' : 'Draft'}</span>
                        </span>
                      </td>

                      {/* Category & Edition */}
                      <td className="py-4 px-4 whitespace-nowrap">
                        <div className="space-y-0.5">
                          <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/70">
                            {comp.category || 'Moot Court'}
                          </span>
                          {comp.edition && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                              {comp.edition}
                            </p>
                          )}
                        </div>
                      </td>

                      {/* Registration Deadline */}
                      <td className="py-4 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 text-slate-800 dark:text-slate-200 font-medium">
                          <Clock className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                          <span>
                            {comp.registration_deadline
                              ? formatDateDdmmyyyy(comp.registration_deadline)
                              : comp.registration_deadline_display || 'To be announced'}
                          </span>
                        </div>
                      </td>

                      {/* Registration Status */}
                      <td className="py-4 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold text-[10px] ${
                            comp.registered_status
                              ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300/60 dark:border-emerald-800/70'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              comp.registered_status ? 'bg-emerald-600 dark:bg-emerald-400' : 'bg-slate-400 dark:bg-slate-500'
                            }`}
                          ></span>
                          <span>{comp.registered_status ? 'Registered' : 'Not Registered'}</span>
                        </span>
                      </td>

                      {/* Priority Level */}
                      <td className="py-4 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md font-bold text-[10px] ${
                            comp.priority_level === 'High'
                              ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/70'
                              : comp.priority_level === 'Medium'
                              ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/70'
                              : 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/70'
                          }`}
                        >
                          {comp.priority_level || 'Medium'}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="py-4 px-4 sm:px-6 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={Boolean(togglingPublishId)}
                            onClick={() => onTogglePublish(comp)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold text-[11px] border transition-colors cursor-pointer disabled:opacity-50 ${
                              isPublished
                                ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/70 hover:bg-amber-100 dark:hover:bg-amber-900/60'
                                : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70 hover:bg-emerald-100 dark:hover:bg-emerald-900/60'
                            }`}
                            title={
                              isPublished
                                ? 'Unpublish (hide from students without deleting data)'
                                : 'Publish (make visible to students)'
                            }
                          >
                            {isToggling ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : isPublished ? (
                              <EyeOff className="w-3 h-3" />
                            ) : (
                              <Globe className="w-3 h-3" />
                            )}
                            <span>
                              {isToggling
                                ? 'Updating...'
                                : isPublished
                                ? 'Unpublish'
                                : 'Publish'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onPreview(comp)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-slate-600 dark:text-slate-300 hover:text-brand-primary dark:hover:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/60 font-semibold text-[11px] transition-colors cursor-pointer"
                            title="Preview Competition Page (as Student)"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Preview</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onView(comp)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-slate-600 dark:text-slate-300 hover:text-brand-primary dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-[11px] transition-colors cursor-pointer"
                            title="Inspect Metadata"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Details</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onEdit(comp)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-slate-600 dark:text-slate-300 hover:text-amber-800 dark:hover:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/50 font-semibold text-[11px] transition-colors cursor-pointer"
                            title="Edit Competition"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onDelete(comp)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-slate-600 dark:text-slate-300 hover:text-rose-700 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/50 font-semibold text-[11px] transition-colors cursor-pointer"
                            title="Delete Competition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
