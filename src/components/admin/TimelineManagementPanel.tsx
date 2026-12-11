import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { getSupabaseClient } from '../../lib/supabase';
import {
  CompetitionDbRecord,
  CompetitionMilestoneDbRecord,
  MilestoneFormData,
  MilestoneStatus,
} from '../../types/competition';
import { formatDisplayDate } from '../../services/adminCompetitionsService';
import { formatDateDdmmyyyy } from '../../utils/dateFormat';
import { DateInputDDMMYYYY } from '../DateInputDDMMYYYY';
import {
  MILESTONE_STATUSES,
  fetchAdminMilestones,
  createCompetitionMilestone,
  updateCompetitionMilestone,
  updateMilestoneStatus,
  swapMilestoneOrder,
  deleteCompetitionMilestone,
} from '../../services/adminTimelinesService';
import {
  Calendar,
  Plus,
  RefreshCw,
  Edit2,
  Trash2,
  ArrowUp,
  ArrowDown,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
  AlertTriangle,
} from 'lucide-react';

interface TimelineManagementPanelProps {
  competitions: CompetitionDbRecord[];
  onDataChanged: () => void;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

export const TimelineManagementPanel: React.FC<TimelineManagementPanelProps> = ({
  competitions,
  onDataChanged,
  onNotify,
}) => {
  const [selectedCompetitionId, setSelectedCompetitionId] = useState<string>('');
  const [milestones, setMilestones] = useState<CompetitionMilestoneDbRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Add / Edit Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingMilestone, setEditingMilestone] = useState<CompetitionMilestoneDbRecord | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formData, setFormData] = useState<MilestoneFormData>({
    competitionId: '',
    phase: '',
    milestoneDate: '',
    dateDisplay: '',
    description: '',
    status: 'upcoming',
    sortOrder: 0,
  });

  // Delete Confirmation Modal
  const [deletingMilestone, setDeletingMilestone] = useState<CompetitionMilestoneDbRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Auto-select first competition once competitions load
  useEffect(() => {
    if (!selectedCompetitionId && competitions.length > 0) {
      setSelectedCompetitionId(competitions[0].id);
    }
  }, [competitions, selectedCompetitionId]);

  const selectedCompetition = useMemo(
    () => competitions.find((c) => c.id === selectedCompetitionId) || null,
    [competitions, selectedCompetitionId]
  );

  const loadMilestones = useCallback(async () => {
    if (!selectedCompetitionId) {
      setMilestones([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setFetchError(null);

    try {
      const client = await getSupabaseClient();
      if (!client) {
        setFetchError('Supabase session unavailable.');
        setIsLoading(false);
        return;
      }

      const res = await fetchAdminMilestones(client, selectedCompetitionId);
      if (res.error) {
        setFetchError(res.error);
        setMilestones([]);
      } else {
        setMilestones(res.milestones);
      }
    } catch (err: any) {
      setFetchError(err.message || 'Failed to load competition milestones.');
    } finally {
      setIsLoading(false);
    }
  }, [selectedCompetitionId]);

  useEffect(() => {
    loadMilestones();
  }, [loadMilestones]);

  const handleOpenAdd = () => {
    setEditingMilestone(null);
    setFormError(null);
    setFormData({
      competitionId: selectedCompetitionId || competitions[0]?.id || '',
      phase: '',
      milestoneDate: '',
      dateDisplay: '',
      description: '',
      status: 'upcoming',
      sortOrder: milestones.length,
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (m: CompetitionMilestoneDbRecord) => {
    setEditingMilestone(m);
    setFormError(null);
    setFormData({
      competitionId: m.competition_id,
      phase: m.phase,
      milestoneDate: m.milestone_date || '',
      dateDisplay: m.date_display || '',
      description: m.description || '',
      status: m.status,
      sortOrder: m.sort_order ?? 0,
    });
    setIsModalOpen(true);
  };

  const handleDateChange = (isoDate: string) => {
    setFormData((prev) => ({
      ...prev,
      milestoneDate: isoDate,
      dateDisplay:
        !prev.dateDisplay || prev.dateDisplay === formatDisplayDate(prev.milestoneDate)
          ? formatDisplayDate(isoDate)
          : prev.dateDisplay,
    }));
  };

  const handleSaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    setFormError(null);
    setIsSaving(true);

    const client = await getSupabaseClient();
    if (!client) {
      setFormError('Supabase session unavailable.');
      setIsSaving(false);
      return;
    }

    const res = editingMilestone
      ? await updateCompetitionMilestone(client, editingMilestone.id, formData)
      : await createCompetitionMilestone(client, formData);

    setIsSaving(false);

    if (!res.success) {
      setFormError(res.error || 'Failed to save milestone.');
      return;
    }

    setIsModalOpen(false);
    onNotify(
      'success',
      editingMilestone
        ? `Milestone "${res.data?.phase || formData.phase}" updated.`
        : `Milestone "${res.data?.phase || formData.phase}" added.`
    );
    await loadMilestones();
    onDataChanged();
  };

  const handleQuickStatusChange = async (m: CompetitionMilestoneDbRecord, status: MilestoneStatus) => {
    if (m.status === status || busyId) return;
    setBusyId(m.id);

    const client = await getSupabaseClient();
    if (!client) {
      onNotify('error', 'Supabase session unavailable.');
      setBusyId(null);
      return;
    }

    const res = await updateMilestoneStatus(client, m.id, status);
    setBusyId(null);

    if (!res.success) {
      onNotify('error', res.error || 'Failed to update milestone status.');
      return;
    }

    onNotify('success', `Marked "${m.phase}" as ${status}.`);
    await loadMilestones();
    onDataChanged();
  };

  const handleMove = async (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= milestones.length || busyId) return;

    const current = milestones[index];
    const target = milestones[targetIndex];
    setBusyId(current.id);

    const client = await getSupabaseClient();
    if (!client) {
      onNotify('error', 'Supabase session unavailable.');
      setBusyId(null);
      return;
    }

    const res = await swapMilestoneOrder(client, current, target);
    setBusyId(null);

    if (!res.success) {
      onNotify('error', res.error || 'Failed to reorder milestone.');
      return;
    }

    await loadMilestones();
    onDataChanged();
  };

  const handleConfirmDelete = async () => {
    if (!deletingMilestone || isDeleting) return;
    setIsDeleting(true);
    setDeleteError(null);

    const client = await getSupabaseClient();
    if (!client) {
      setDeleteError('Supabase session unavailable.');
      setIsDeleting(false);
      return;
    }

    const res = await deleteCompetitionMilestone(client, deletingMilestone.id);
    setIsDeleting(false);

    if (!res.success) {
      setDeleteError(res.error || 'Failed to delete milestone.');
      return;
    }

    const removedPhase = deletingMilestone.phase;
    setDeletingMilestone(null);
    onNotify('success', `Milestone "${removedPhase}" deleted.`);
    await loadMilestones();
    onDataChanged();
  };

  const getStatusBadge = (status: MilestoneStatus) => {
    switch (status) {
      case 'completed':
        return 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70';
      case 'current':
        return 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border-amber-300 dark:border-amber-700/70';
      default:
        return 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';
    }
  };

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* Header Card */}
      <div className="bg-white dark:bg-ink-raised rounded-2xl border border-slate-200 dark:border-slate-700/80 p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-extrabold text-brand-primary dark:text-white tracking-tight">
              Manage Timelines
            </h2>
            <span className="px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 font-bold text-xs border border-indigo-200 dark:border-indigo-800/70">
              {milestones.length} Milestones
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Configure chronological competition milestones and active phases in{' '}
            <code className="font-mono text-slate-700 dark:text-slate-300">public.competition_milestones</code>.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            onClick={loadMilestones}
            disabled={isLoading || !selectedCompetitionId}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-slate-100 dark:bg-ink-inset hover:bg-slate-200 dark:hover:bg-ink-hover text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-brand-primary dark:text-blue-400' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <button
            onClick={handleOpenAdd}
            disabled={!selectedCompetitionId}
            className="inline-flex items-center gap-2 px-4 py-2 bg-brand-primary dark:bg-blue-500 hover:bg-brand-secondary dark:hover:bg-blue-400 text-white dark:text-slate-950 text-xs font-bold rounded-xl transition-all shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Plus className="w-4 h-4 text-brand-gold" />
            <span>Add Milestone</span>
          </button>
        </div>
      </div>

      {/* Competition Selector Bar */}
      <div className="bg-white dark:bg-ink-raised rounded-2xl border border-slate-200 dark:border-slate-700/80 p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex-1 space-y-1">
          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Select Competition to Manage Timeline
          </label>
          <select
            value={selectedCompetitionId}
            onChange={(e) => setSelectedCompetitionId(e.target.value)}
            className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-600 focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-500 bg-slate-50/50 dark:bg-ink-sunken hover:bg-white dark:hover:bg-ink-raised text-xs font-semibold text-slate-800 dark:text-slate-100"
          >
            {competitions.length === 0 ? (
              <option value="">No competitions available</option>
            ) : (
              competitions.map((comp) => (
                <option key={comp.id} value={comp.id}>
                  {comp.abbreviation ? `[${comp.abbreviation}] ` : ''}
                  {comp.name} ({comp.edition || 'Current Edition'})
                </option>
              ))
            )}
          </select>
        </div>

        {selectedCompetition && (
          <div className="text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-ink-inset px-3.5 py-2 rounded-xl border border-slate-200/80 dark:border-slate-700 shrink-0">
            <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Ordering Rule
            </span>
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              Chronological Date • Tie-break by Sort Order
            </span>
          </div>
        )}
      </div>

      {/* Error Banner */}
      {fetchError && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 text-rose-900 dark:text-rose-200 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            <span>
              <strong>Error loading milestones:</strong> {fetchError}
            </span>
          </div>
          <button
            onClick={loadMilestones}
            className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Milestones List */}
      <div className="bg-white dark:bg-ink-raised rounded-2xl border border-slate-200 dark:border-slate-700/80 overflow-hidden shadow-xs">
        {isLoading ? (
          <div className="p-12 text-center space-y-3">
            <RefreshCw className="w-6 h-6 animate-spin text-brand-primary dark:text-blue-400 mx-auto" />
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Loading competition timeline...</p>
          </div>
        ) : !selectedCompetitionId ? (
          <div className="p-12 text-center space-y-2">
            <Calendar className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-sm font-bold text-slate-800 dark:text-white">No Competition Selected</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Create a competition in Manage Competitions to start adding milestones.
            </p>
          </div>
        ) : milestones.length === 0 ? (
          <div className="p-12 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-ink-inset flex items-center justify-center mx-auto text-slate-400">
              <Clock className="w-6 h-6" />
            </div>
            <div className="space-y-1 max-w-sm mx-auto">
              <h3 className="font-bold text-slate-800 dark:text-white text-sm">No Milestones Scheduled</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Add key dates and stages (e.g. Registration Closure, Memorial Submission, Oral Rounds) for{' '}
                <strong>{selectedCompetition?.name}</strong>.
              </p>
            </div>
            <button
              onClick={handleOpenAdd}
              className="inline-flex items-center gap-2 px-4 py-2 bg-brand-primary dark:bg-blue-500 text-white dark:text-slate-950 text-xs font-bold rounded-xl hover:bg-brand-secondary dark:hover:bg-blue-400 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4 text-brand-gold" />
              <span>Add First Milestone</span>
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-700/70">
            {milestones.map((m, idx) => (
              <div
                key={m.id}
                className="p-4 sm:p-5 hover:bg-slate-50/70 dark:hover:bg-ink-inset transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3.5">
                  {/* Chronological index badge */}
                  <div className="w-7 h-7 rounded-full bg-brand-primary dark:bg-blue-500 text-white dark:text-slate-950 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    {idx + 1}
                  </div>

                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">{m.phase}</h3>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${getStatusBadge(
                          m.status
                        )}`}
                      >
                        {m.status}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500">
                        order: {m.sort_order}
                      </span>
                    </div>

                    <p className="text-xs font-semibold text-brand-primary dark:text-blue-300">
                      {m.milestone_date
                        ? formatDateDdmmyyyy(m.milestone_date)
                        : m.date_display || 'Date TBD'}
                      {m.milestone_date && (
                        <span className="text-slate-400 dark:text-slate-500 font-mono text-[11px] ml-2">
                          (ISO: {m.milestone_date})
                        </span>
                      )}
                    </p>

                    {m.description && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                        {m.description}
                      </p>
                    )}
                  </div>
                </div>

                {/* Controls */}
                <div className="flex flex-wrap items-center gap-2 self-end lg:self-center">
                  {/* Quick Status Selector */}
                  <select
                    value={m.status}
                    disabled={busyId === m.id}
                    onChange={(e) => handleQuickStatusChange(m, e.target.value as MilestoneStatus)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-ink-sunken text-[11px] font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-500 cursor-pointer"
                    title="Change milestone status"
                  >
                    {MILESTONE_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        Status: {st}
                      </option>
                    ))}
                  </select>

                  {/* Order buttons */}
                  <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-ink-inset overflow-hidden">
                    <button
                      onClick={() => handleMove(idx, 'up')}
                      disabled={idx === 0 || busyId === m.id}
                      title="Move Earlier / Up"
                      className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-ink-hover disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleMove(idx, 'down')}
                      disabled={idx === milestones.length - 1 || busyId === m.id}
                      title="Move Later / Down"
                      className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-ink-hover border-l border-slate-200 dark:border-slate-600 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Edit / Delete */}
                  <button
                    onClick={() => handleOpenEdit(m)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:text-amber-800 dark:hover:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/50 border border-slate-200 dark:border-slate-600 bg-white dark:bg-ink-inset font-semibold text-[11px] cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>

                  <button
                    onClick={() => {
                      setDeletingMilestone(m);
                      setDeleteError(null);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:text-rose-700 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/50 border border-slate-200 dark:border-slate-600 bg-white dark:bg-ink-inset font-semibold text-[11px] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ================================================= */}
      {/* ADD / EDIT MILESTONE MODAL                        */}
      {/* ================================================= */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-slate-950/75 backdrop-blur-xs animate-fadeIn overflow-y-auto">
          <div className="bg-white dark:bg-ink-raised rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-2xl max-w-lg w-full my-6 overflow-hidden">
            <div className="bg-brand-primary dark:bg-ink-base text-white p-5 flex items-center justify-between border-b border-transparent dark:border-slate-700/80">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-brand-gold bg-brand-gold/15 px-2 py-0.5 rounded-full border border-brand-gold/40">
                  Competition Timeline
                </span>
                <h3 className="text-lg font-extrabold mt-1">
                  {editingMilestone ? 'Edit Milestone' : 'Add New Milestone'}
                </h3>
              </div>
              <button
                onClick={() => !isSaving && setIsModalOpen(false)}
                className="p-1 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSubmit} className="p-5 sm:p-6 space-y-4 text-xs dark:text-slate-200">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 text-rose-800 dark:text-rose-200 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="space-y-1">
                <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
                  Competition <span className="text-rose-500">*</span>
                </label>
                <select
                  value={formData.competitionId}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, competitionId: e.target.value }))
                  }
                  required
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-ink-sunken dark:text-slate-100 text-xs focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-500"
                >
                  {competitions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.abbreviation ? `[${c.abbreviation}] ` : ''}
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
                  Phase / Milestone Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.phase}
                  onChange={(e) => setFormData((prev) => ({ ...prev, phase: e.target.value }))}
                  placeholder="e.g. Official Compromis Release / Memorials Due"
                  required
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-ink-sunken dark:text-slate-100 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
                    Milestone Date (DD/MM/YYYY)
                  </label>
                  <DateInputDDMMYYYY
                    value={formData.milestoneDate}
                    onChange={handleDateChange}
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
                      Date Display Label
                    </label>
                    {formData.milestoneDate && (
                      <button
                        type="button"
                        onClick={() =>
                          setFormData((prev) => ({
                            ...prev,
                            dateDisplay: formatDisplayDate(prev.milestoneDate),
                          }))
                        }
                        className="text-[10px] text-blue-700 dark:text-blue-400 font-semibold hover:underline cursor-pointer"
                      >
                        Auto-format
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={formData.dateDisplay}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, dateDisplay: e.target.value }))
                    }
                    placeholder="e.g. 18/11/2026"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-ink-sunken dark:text-slate-100 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
                    Milestone Status <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={formData.status}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        status: e.target.value as MilestoneStatus,
                      }))
                    }
                    required
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-ink-sunken dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-500"
                  >
                    <option value="completed">completed</option>
                    <option value="current">current</option>
                    <option value="upcoming">upcoming</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
                    Sort Order (Tie-breaker)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={formData.sortOrder}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        sortOrder: parseInt(e.target.value || '0', 10),
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-ink-sunken dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
                  Description (Optional)
                </label>
                <textarea
                  rows={3}
                  value={formData.description}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, description: e.target.value }))
                  }
                  placeholder="Describe deliverables, submission requirements, or round details..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-ink-sunken dark:text-slate-100 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-500"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-700/80 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  disabled={isSaving}
                  className="px-4 py-2 font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-brand-primary dark:bg-blue-500 hover:bg-brand-secondary dark:hover:bg-blue-400 text-white dark:text-slate-950 font-bold rounded-lg cursor-pointer disabled:opacity-60"
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-brand-gold" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-brand-gold" />
                      <span>{editingMilestone ? 'Save Milestone' : 'Create Milestone'}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================= */}
      {/* DELETE MILESTONE CONFIRMATION                     */}
      {/* ================================================= */}
      {deletingMilestone && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-slate-950/75 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white dark:bg-ink-raised rounded-2xl border border-rose-200 dark:border-rose-900/70 shadow-2xl max-w-md w-full overflow-hidden">
            <div className="p-5 bg-rose-50 dark:bg-rose-950/50 border-b border-rose-100 dark:border-rose-900/60 flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300 flex items-center justify-center border border-rose-200 dark:border-rose-800/70 shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-rose-950 dark:text-rose-100">Delete Milestone</h3>
                  <p className="text-xs text-rose-700 dark:text-rose-300">Permanent Timeline Removal</p>
                </div>
              </div>
              <button
                onClick={() => !isDeleting && setDeletingMilestone(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs text-slate-600 dark:text-slate-300">
              <p className="leading-relaxed">
                Are you sure you want to remove the milestone{' '}
                <strong className="text-slate-900 dark:text-white">{deletingMilestone.phase}</strong>?
              </p>
              {deleteError && (
                <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 text-rose-800 dark:text-rose-200">
                  {deleteError}
                </div>
              )}
            </div>

            <div className="p-4 bg-slate-50 dark:bg-ink-sunken border-t border-slate-200 dark:border-slate-700/80 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingMilestone(null)}
                disabled={isDeleting}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg cursor-pointer disabled:opacity-60"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Milestone</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
