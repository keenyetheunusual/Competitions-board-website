import React, { useState, useEffect, useCallback } from 'react';
import { getSupabaseClient } from '../lib/supabase';
import {
  AdminProfile,
  Competition,
  CompetitionDbRecord,
  CompetitionDocument,
  CompetitionFormData,
  PublicInterestSettings,
  ViewMode,
} from '../types/competition';
import {
  fetchAdminCompetitions,
  createCompetition,
  updateCompetition,
  updateCompetitionPublishedStatus,
  deleteCompetition,
} from '../services/adminCompetitionsService';
import {
  fetchAdminDocuments,
  fetchAdminCompetitionDocumentSignedUrl,
} from '../services/adminDocumentsService';
import { fetchAdminMilestones } from '../services/adminTimelinesService';
import { fetchAllAdminInterestSettings } from '../services/adminInterestService';
import { mapSupabaseToCompetition } from '../services/competitionsService';
import { getEoiClosedReason, isEffectiveEoiOpen } from '../utils/eoiDeadline';
import { CompetitionDetailsView } from './CompetitionDetailsView';
import { CompetitionManagementTable } from '../components/admin/CompetitionManagementTable';
import { CompetitionFormModal } from '../components/admin/CompetitionFormModal';
import { CompetitionDetailsModal } from '../components/admin/CompetitionDetailsModal';
import { DeleteCompetitionDialog } from '../components/admin/DeleteCompetitionDialog';
import { DocumentManagementPanel } from '../components/admin/DocumentManagementPanel';
import { TimelineManagementPanel } from '../components/admin/TimelineManagementPanel';
import { InterestManagementPanel } from '../components/admin/InterestManagementPanel';
import {
  ShieldCheck,
  LogOut,
  ExternalLink,
  Trophy,
  FileText,
  Calendar,
  RefreshCw,
  UserCheck,
  AlertCircle,
  CheckCircle2,
  X,
  Plus,
  LayoutDashboard,
  MessageSquarePlus,
  Loader2,
} from 'lucide-react';

interface AdminDashboardViewProps {
  adminProfile: AdminProfile;
  onLogout: () => void;
  onNavigate: (view: ViewMode) => void;
  onCompetitionsUpdated?: () => void;
}

interface DatabaseMetrics {
  competitionsCount: number | null;
  documentsCount: number | null;
  milestonesCount: number | null;
  interestCount: number | null;
  isLoading: boolean;
  error?: string;
  lastChecked?: string;
}

interface ToastNotice {
  type: 'success' | 'error';
  message: string;
}

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  adminProfile,
  onLogout,
  onNavigate,
  onCompetitionsUpdated,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'competitions' | 'documents' | 'timelines' | 'interest'>('competitions');

  // Metrics state
  const [metrics, setMetrics] = useState<DatabaseMetrics>({
    competitionsCount: null,
    documentsCount: null,
    milestonesCount: null,
    interestCount: null,
    isLoading: true,
  });

  // Competitions list state
  const [competitions, setCompetitions] = useState<CompetitionDbRecord[]>([]);
  const [isLoadingCompetitions, setIsLoadingCompetitions] = useState<boolean>(true);
  const [competitionsError, setCompetitionsError] = useState<string | null>(null);

  // Modal & Dialog states
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create');
  const [selectedRecord, setSelectedRecord] = useState<CompetitionDbRecord | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [isViewOpen, setIsViewOpen] = useState(false);
  const [viewRecord, setViewRecord] = useState<CompetitionDbRecord | null>(null);

  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deleteRecord, setDeleteRecord] = useState<CompetitionDbRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Publishing & Admin Student-Page Preview states
  const [togglingPublishId, setTogglingPublishId] = useState<string | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [previewState, setPreviewState] = useState<{
    competition: Competition;
    interestSettings: PublicInterestSettings;
  } | null>(null);

  // Toast feedback state
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((current) => (current?.message === message ? null : current));
    }, 5000);
  };

  // 1. Fetch live metrics from database
  const fetchMetrics = useCallback(async () => {
    if (!adminProfile?.userId) return;

    setMetrics((prev) => ({ ...prev, isLoading: true, error: undefined }));

    try {
      const client = await getSupabaseClient();
      if (!client) {
        setMetrics({
          competitionsCount: null,
          documentsCount: null,
          milestonesCount: null,
          interestCount: null,
          isLoading: false,
          error: 'Supabase client session unavailable.',
        });
        return;
      }

      const [compRes, docsRes, milesRes, interestRes] = await Promise.all([
        client.from('competitions').select('id', { count: 'exact', head: true }),
        client.from('competition_documents').select('id', { count: 'exact', head: true }),
        client.from('competition_milestones').select('id', { count: 'exact', head: true }),
        client.from('competition_interest_submissions').select('id', { count: 'exact', head: true }),
      ]);

      if (compRes.error) throw new Error(compRes.error.message);

      setMetrics({
        competitionsCount: compRes.count ?? 0,
        documentsCount: docsRes.count ?? 0,
        milestonesCount: milesRes.count ?? 0,
        interestCount: interestRes.error ? 0 : (interestRes.count ?? 0),
        isLoading: false,
        lastChecked: new Date().toLocaleTimeString(),
      });
    } catch (err: any) {
      setMetrics({
        competitionsCount: null,
        documentsCount: null,
        milestonesCount: null,
        interestCount: null,
        isLoading: false,
        error: err.message || 'Failed to retrieve database metrics.',
      });
    }
  }, [adminProfile]);

  // 2. Fetch all competitions for admin table
  const loadAdminCompetitions = useCallback(async () => {
    if (!adminProfile?.userId) return;

    setIsLoadingCompetitions(true);
    setCompetitionsError(null);

    try {
      const client = await getSupabaseClient();
      if (!client) {
        setCompetitionsError('Client session unavailable.');
        setIsLoadingCompetitions(false);
        return;
      }

      const res = await fetchAdminCompetitions(client);
      if (res.error) {
        setCompetitionsError(res.error);
        setCompetitions([]);
      } else {
        setCompetitions(res.competitions);
      }
    } catch (err: any) {
      setCompetitionsError(err.message || 'Error fetching administrative competitions list.');
      setCompetitions([]);
    } finally {
      setIsLoadingCompetitions(false);
    }
  }, [adminProfile]);

  useEffect(() => {
    fetchMetrics();
    loadAdminCompetitions();
  }, [fetchMetrics, loadAdminCompetitions]);

  // ==========================================
  // CRUD Handlers
  // ==========================================

  // Open Create Form
  const handleAddNew = () => {
    setSelectedRecord(null);
    setFormMode('create');
    setFormError(null);
    setIsFormOpen(true);
  };

  // Open Edit Form
  const handleEdit = (comp: CompetitionDbRecord) => {
    setSelectedRecord(comp);
    setFormMode('edit');
    setFormError(null);
    setIsFormOpen(true);
  };

  // Open View Details
  const handleView = (comp: CompetitionDbRecord) => {
    setViewRecord(comp);
    setIsViewOpen(true);
  };

  // Open Delete Confirmation
  const handleDeletePrompt = (comp: CompetitionDbRecord) => {
    setDeleteRecord(comp);
    setDeleteError(null);
    setIsDeleteOpen(true);
  };

  // Submit Create or Update
  const handleFormSubmit = async (formData: CompetitionFormData, id?: string): Promise<boolean> => {
    setIsSaving(true);
    setFormError(null);

    try {
      const client = await getSupabaseClient();
      if (!client) {
        setFormError('Authentication session not ready. Please try again.');
        setIsSaving(false);
        return false;
      }

      if (id) {
        // Update existing record
        const res = await updateCompetition(client, id, formData);
        if (!res.success) {
          setFormError(res.error || 'Failed to update competition.');
          setIsSaving(false);
          return false;
        }

        showToast(
          res.warning ? 'error' : 'success',
          res.warning || `Competition "${res.data?.name || formData.name}" updated successfully.`
        );
      } else {
        // Create new record
        const res = await createCompetition(client, formData);
        if (!res.success) {
          setFormError(res.error || 'Failed to create competition.');
          setIsSaving(false);
          return false;
        }

        showToast(
          res.warning ? 'error' : 'success',
          res.warning || `Competition "${res.data?.name || formData.name}" created successfully.`
        );
      }

      // Refresh database tables, metrics, and notify public website
      await Promise.all([loadAdminCompetitions(), fetchMetrics()]);
      onCompetitionsUpdated?.();

      setIsSaving(false);
      return true;
    } catch (err: any) {
      setFormError(err.message || 'An unexpected error occurred during save.');
      setIsSaving(false);
      return false;
    }
  };

  // Execute Delete
  const handleConfirmDelete = async (id: string) => {
    setIsDeleting(true);
    setDeleteError(null);

    try {
      const client = await getSupabaseClient();
      if (!client) {
        setDeleteError('Supabase client session unavailable.');
        setIsDeleting(false);
        return;
      }

      const res = await deleteCompetition(client, id);
      if (!res.success) {
        setDeleteError(res.error || 'Failed to delete competition.');
        setIsDeleting(false);
        return;
      }

      showToast('success', `Competition "${deleteRecord?.name || id}" was permanently deleted.`);
      setIsDeleteOpen(false);
      setDeleteRecord(null);

      // Refresh data
      await Promise.all([loadAdminCompetitions(), fetchMetrics()]);
      onCompetitionsUpdated?.();
    } catch (err: any) {
      setDeleteError(err.message || 'Unexpected failure while deleting competition.');
    } finally {
      setIsDeleting(false);
    }
  };

  // Toggle Publish / Unpublish (independent of EOI status)
  const handleTogglePublish = async (comp: CompetitionDbRecord) => {
    const nextPublished = !Boolean(comp.is_published);
    setTogglingPublishId(comp.id);

    try {
      const client = await getSupabaseClient();
      if (!client) {
        showToast('error', 'Authentication session not ready. Please try again.');
        return;
      }

      const res = await updateCompetitionPublishedStatus(client, comp.id, nextPublished);
      if (!res.success) {
        showToast('error', res.error || 'Failed to update competition visibility.');
        return;
      }

      setCompetitions((prev) =>
        prev.map((item) =>
          item.id === comp.id ? { ...item, is_published: nextPublished } : item
        )
      );
      setViewRecord((prev) =>
        prev && prev.id === comp.id ? { ...prev, is_published: nextPublished } : prev
      );
      setPreviewState((prev) =>
        prev && prev.competition.id === comp.id
          ? {
              ...prev,
              competition: { ...prev.competition, isPublished: nextPublished },
            }
          : prev
      );

      showToast(
        'success',
        nextPublished
          ? `"${comp.name}" is now Published on the public hub (its EOI status was not changed).`
          : `"${comp.name}" is now Unpublished (Draft) and hidden from public views. All documents, timelines, and EOI records remain intact.`
      );

      fetchMetrics();
      onCompetitionsUpdated?.();
    } catch (err: any) {
      showToast('error', err.message || 'Unexpected error updating publication status.');
    } finally {
      setTogglingPublishId(null);
    }
  };

  // Load full in-portal admin preview (works for both Published and Draft competitions)
  const handlePreview = async (comp: CompetitionDbRecord) => {
    setIsLoadingPreview(true);
    try {
      const client = await getSupabaseClient();
      if (!client) {
        showToast('error', 'Authentication session not ready. Please try again.');
        return;
      }

      const [docsRes, milesRes, settingsRes] = await Promise.all([
        fetchAdminDocuments(client, comp.id),
        fetchAdminMilestones(client, comp.id),
        fetchAllAdminInterestSettings(client),
      ]);

      const mappedCompetition = mapSupabaseToCompetition({
        ...comp,
        is_published: Boolean(comp.is_published),
        documents: docsRes.documents || [],
        timeline: milesRes.milestones || [],
      });

      const compSetting = settingsRes.settingsMap[comp.id];
      const previewInterestSettings: PublicInterestSettings = {
        competitionId: comp.id,
        isOpen: isEffectiveEoiOpen(Boolean(compSetting?.isOpen), compSetting?.closesAt ?? null),
        closesAt: compSetting?.closesAt ?? null,
        closedReason: compSetting
          ? getEoiClosedReason(Boolean(compSetting.isOpen), compSetting.closesAt ?? null)
          : 'MANUAL_CLOSED',
        customQuestions: compSetting?.customQuestions || [],
      };

      setIsViewOpen(false);
      setPreviewState({
        competition: mappedCompetition,
        interestSettings: previewInterestSettings,
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      showToast('error', err.message || 'Failed to load competition preview.');
    } finally {
      setIsLoadingPreview(false);
    }
  };

  const handleAdminResolvePreviewDocUrl = async (
    doc: CompetitionDocument,
    download = false
  ): Promise<string | null> => {
    const compId = previewState?.competition.id;
    if (!compId) return null;

    const client = await getSupabaseClient();
    if (!client) return null;

    const res = await fetchAdminCompetitionDocumentSignedUrl(client, {
      competitionId: compId,
      documentId: doc.id,
      download,
    });

    if (!res.signedUrl) {
      showToast('error', res.error || 'Could not generate secure signed document URL.');
      return null;
    }

    return res.signedUrl;
  };

  const publishedCompetitionsCount = competitions.filter((c) => Boolean(c.is_published)).length;
  const draftCompetitionsCount = competitions.length - publishedCompetitionsCount;

  if (previewState) {
    return (
      <div className="space-y-5 animate-fadeIn">
        {toast && (
          <div
            className={`p-4 rounded-xl border flex items-center justify-between gap-3 shadow-md transition-all ${
              toast.type === 'success'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                : 'bg-rose-50 border-rose-300 text-rose-900'
            }`}
          >
            <div className="flex items-center gap-2.5 text-xs font-semibold">
              {toast.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>{toast.message}</span>
            </div>
            <button
              onClick={() => setToast(null)}
              className="p-1 rounded-md hover:bg-black/5 text-slate-500 hover:text-slate-800"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <CompetitionDetailsView
          competition={previewState.competition}
          onBack={() => setPreviewState(null)}
          onNavigate={onNavigate}
          isAdminPreview={true}
          previewInterestSettings={previewState.interestSettings}
          onAdminResolveDocumentUrl={handleAdminResolvePreviewDocUrl}
        />
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-fadeIn">
      {isLoadingPreview && (
        <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-[#0B2545] text-xs font-semibold flex items-center gap-2.5 shadow-xs">
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          <span>Loading full student-page preview with private documents and timelines...</span>
        </div>
      )}
      {/* Toast Notification Banner */}
      {toast && (
        <div
          className={`p-4 rounded-xl border flex items-center justify-between gap-3 shadow-md transition-all ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : 'bg-rose-50 border-rose-300 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2.5 text-xs font-semibold">
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
          <button
            onClick={() => setToast(null)}
            className="p-1 rounded-md hover:bg-black/5 text-slate-500 hover:text-slate-800"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Top Admin Header Bar */}
      <div className="bg-[#0B2545] text-white rounded-2xl p-6 sm:p-7 shadow-md border border-[#133E7C]">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-[11px] font-bold">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>Verified Administrator Session</span>
              </span>
              <span className="text-xs text-slate-400">•</span>
              <span className="text-xs text-amber-300 font-semibold uppercase tracking-wider">
                {adminProfile.role === 'super_admin' ? 'Super Administrator' : 'Board Administrator'}
              </span>
            </div>

            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              Competitions Board Administrative Portal
            </h1>
            <p className="text-xs text-slate-300">
              Authenticated Account:{' '}
              <strong className="text-white">{adminProfile.email || adminProfile.userId}</strong>
            </p>
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-3 self-start md:self-auto">
            <button
              onClick={() => onNavigate('dashboard')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 hover:text-white transition-colors border border-white/15 cursor-pointer"
            >
              <span>View Public Hub</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-rose-600 hover:bg-rose-500 text-white transition-colors shadow-2xs cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Log Out</span>
            </button>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2 overflow-x-auto">
        <button
          onClick={() => setActiveTab('overview')}
          className={`px-3.5 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
            activeTab === 'overview'
              ? 'bg-[#0B2545] text-white shadow-xs'
              : 'text-slate-600 hover:text-[#0B2545] hover:bg-slate-100'
          }`}
        >
          <LayoutDashboard className="w-3.5 h-3.5" />
          <span>Overview</span>
        </button>
        <button
          onClick={() => setActiveTab('competitions')}
          className={`px-3.5 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
            activeTab === 'competitions'
              ? 'bg-[#0B2545] text-white shadow-xs'
              : 'text-slate-600 hover:text-[#0B2545] hover:bg-slate-100'
          }`}
        >
          <Trophy className="w-3.5 h-3.5" />
          <span>Manage Competitions</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] ${
              activeTab === 'competitions' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
            }`}
          >
            {competitions.length}
          </span>
        </button>
        <button
          onClick={() => setActiveTab('documents')}
          className={`px-3.5 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
            activeTab === 'documents'
              ? 'bg-[#0B2545] text-white shadow-xs'
              : 'text-slate-600 hover:text-[#0B2545] hover:bg-slate-100'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>Manage Documents</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] ${
              activeTab === 'documents' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
            }`}
          >
            {metrics.documentsCount ?? 0}
          </span>
        </button>
        <button
          onClick={() => setActiveTab('timelines')}
          className={`px-3.5 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
            activeTab === 'timelines'
              ? 'bg-[#0B2545] text-white shadow-xs'
              : 'text-slate-600 hover:text-[#0B2545] hover:bg-slate-100'
          }`}
        >
          <Calendar className="w-3.5 h-3.5" />
          <span>Manage Timelines</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] ${
              activeTab === 'timelines' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
            }`}
          >
            {metrics.milestonesCount ?? 0}
          </span>
        </button>
        <button
          onClick={() => setActiveTab('interest')}
          className={`px-3.5 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
            activeTab === 'interest'
              ? 'bg-[#0B2545] text-white shadow-xs'
              : 'text-slate-600 hover:text-[#0B2545] hover:bg-slate-100'
          }`}
        >
          <MessageSquarePlus className="w-3.5 h-3.5" />
          <span>Expressions of Interest</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] ${
              activeTab === 'interest' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
            }`}
          >
            {metrics.interestCount ?? 0}
          </span>
        </button>
      </div>

      {/* TAB 1 (DEFAULT): COMPETITIONS MANAGEMENT (PHASE 3) */}
      {activeTab === 'competitions' && (
        <div className="space-y-6 animate-fadeIn">
          {/* Compact Live Metrics Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 px-4 py-3.5 shadow-xs flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                  Total Competitions
                </span>
                <span className="text-2xl font-extrabold text-[#0B2545]">
                  {metrics.isLoading ? '...' : (metrics.competitionsCount ?? competitions.length)}
                </span>
                <span className="block text-[11px] text-slate-500 mt-0.5">
                  {publishedCompetitionsCount} Published • {draftCompetitionsCount} Draft
                </span>
              </div>
              <div className="w-9 h-9 rounded-lg bg-blue-50 text-[#0B2545] flex items-center justify-center">
                <Trophy className="w-4.5 h-4.5" />
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 px-4 py-3.5 shadow-xs flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                  Attached Documents
                </span>
                <span className="text-2xl font-extrabold text-amber-700">
                  {metrics.isLoading ? '...' : (metrics.documentsCount ?? 0)}
                </span>
              </div>
              <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center">
                <FileText className="w-4.5 h-4.5" />
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 px-4 py-3.5 shadow-xs flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                  Timeline Milestones
                </span>
                <span className="text-2xl font-extrabold text-indigo-700">
                  {metrics.isLoading ? '...' : (metrics.milestonesCount ?? 0)}
                </span>
              </div>
              <div className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center">
                <Calendar className="w-4.5 h-4.5" />
              </div>
            </div>

            <div
              onClick={() => setActiveTab('interest')}
              className="bg-white rounded-xl border border-slate-200 px-4 py-3.5 shadow-xs flex items-center justify-between cursor-pointer hover:border-emerald-400 transition-colors"
            >
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                  Interest Submissions
                </span>
                <span className="text-2xl font-extrabold text-emerald-700">
                  {metrics.isLoading ? '...' : (metrics.interestCount ?? 0)}
                </span>
              </div>
              <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <MessageSquarePlus className="w-4.5 h-4.5" />
              </div>
            </div>
          </div>

          {competitionsError && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>
                  <strong>Error loading competitions:</strong> {competitionsError}
                </span>
              </div>
              <button
                onClick={loadAdminCompetitions}
                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          <CompetitionManagementTable
            competitions={competitions}
            isLoading={isLoadingCompetitions}
            togglingPublishId={togglingPublishId}
            onRefresh={() => {
              loadAdminCompetitions();
              fetchMetrics();
            }}
            onAddNew={handleAddNew}
            onView={handleView}
            onPreview={handlePreview}
            onEdit={handleEdit}
            onDelete={handleDeletePrompt}
            onTogglePublish={handleTogglePublish}
          />
        </div>
      )}

      {/* TAB 2: OVERVIEW & METRICS */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Database Record Counts</h2>
              <p className="text-xs text-slate-500">
                Live metrics retrieved from Supabase PostgreSQL tables using verified administrator credentials.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleAddNew}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-lg bg-[#0B2545] hover:bg-[#133E7C] text-white transition-colors shadow-2xs cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-amber-400" />
                <span>Add New Competition</span>
              </button>
              <button
                onClick={() => {
                  fetchMetrics();
                  loadAdminCompetitions();
                }}
                disabled={metrics.isLoading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 transition-colors shadow-2xs disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${metrics.isLoading ? 'animate-spin text-[#0B2545]' : ''}`} />
                <span>{metrics.isLoading ? 'Refreshing...' : 'Refresh Counts'}</span>
              </button>
            </div>
          </div>

          {/* Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {/* Metric 1: Total Competitions */}
            <div
              onClick={() => setActiveTab('competitions')}
              className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs hover:border-[#0B2545] transition-all cursor-pointer group"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 group-hover:text-[#0B2545]">
                  Total Competitions
                </span>
                <div className="w-9 h-9 rounded-lg bg-blue-50 text-[#0B2545] flex items-center justify-center group-hover:bg-[#0B2545] group-hover:text-white transition-colors">
                  <Trophy className="w-4.5 h-4.5" />
                </div>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                {metrics.isLoading ? (
                  <span className="text-2xl font-bold text-slate-400 animate-pulse">...</span>
                ) : (
                  <span className="text-3xl font-extrabold text-[#0B2545]">
                    {metrics.competitionsCount ?? 0}
                  </span>
                )}
                <span className="text-xs text-slate-500">
                  ({publishedCompetitionsCount} published, {draftCompetitionsCount} draft)
                </span>
              </div>
              <p className="text-[11px] text-blue-700 font-semibold mt-2 group-hover:underline">
                Click to manage competitions →
              </p>
            </div>

            {/* Metric 2: Competition Documents */}
            <div
              onClick={() => setActiveTab('documents')}
              className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs hover:border-amber-500 transition-all cursor-pointer group"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 group-hover:text-amber-800">
                  Attached Documents
                </span>
                <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center group-hover:bg-amber-600 group-hover:text-white transition-colors">
                  <FileText className="w-4.5 h-4.5" />
                </div>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                {metrics.isLoading ? (
                  <span className="text-2xl font-bold text-slate-400 animate-pulse">...</span>
                ) : (
                  <span className="text-3xl font-extrabold text-amber-700">
                    {metrics.documentsCount ?? 0}
                  </span>
                )}
                <span className="text-xs text-slate-500">files cataloged</span>
              </div>
              <p className="text-[11px] text-amber-700 font-semibold mt-2 group-hover:underline">
                Click to manage documents →
              </p>
            </div>

            {/* Metric 3: Timeline Milestones */}
            <div
              onClick={() => setActiveTab('timelines')}
              className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs hover:border-indigo-500 transition-all cursor-pointer group"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 group-hover:text-indigo-800">
                  Timeline Milestones
                </span>
                <div className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center group-hover:bg-indigo-600 group-hover:text-white transition-colors">
                  <Calendar className="w-4.5 h-4.5" />
                </div>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                {metrics.isLoading ? (
                  <span className="text-2xl font-bold text-slate-400 animate-pulse">...</span>
                ) : (
                  <span className="text-3xl font-extrabold text-indigo-700">
                    {metrics.milestonesCount ?? 0}
                  </span>
                )}
                <span className="text-xs text-slate-500">scheduled events</span>
              </div>
              <p className="text-[11px] text-indigo-700 font-semibold mt-2 group-hover:underline">
                Click to manage timelines →
              </p>
            </div>

            {/* Metric 4: Expressions of Interest */}
            <div
              onClick={() => setActiveTab('interest')}
              className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs hover:border-emerald-500 transition-all cursor-pointer group"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 group-hover:text-emerald-800">
                  Interest Submissions
                </span>
                <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center group-hover:bg-emerald-600 group-hover:text-white transition-colors">
                  <MessageSquarePlus className="w-4.5 h-4.5" />
                </div>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                {metrics.isLoading ? (
                  <span className="text-2xl font-bold text-slate-400 animate-pulse">...</span>
                ) : (
                  <span className="text-3xl font-extrabold text-emerald-700">
                    {metrics.interestCount ?? 0}
                  </span>
                )}
                <span className="text-xs text-slate-500">student expressions</span>
              </div>
              <p className="text-[11px] text-emerald-700 font-semibold mt-2 group-hover:underline">
                Click to review &amp; configure →
              </p>
            </div>
          </div>

          {metrics.error && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Metrics notice: {metrics.error}</span>
            </div>
          )}

          {/* Administrator Profile Card */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-[#0B2545]" />
                <h3 className="font-bold text-slate-900 text-sm">
                  Active Administrator Credentials & Permissions
                </h3>
              </div>
              <span className="text-xs text-slate-400">
                Verified against <code className="font-mono text-slate-600">public.admin_users</code>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                <span className="text-slate-500 block mb-0.5">User UUID:</span>
                <span className="font-mono font-semibold text-slate-800 break-all">
                  {adminProfile.userId}
                </span>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                <span className="text-slate-500 block mb-0.5">Assigned Role:</span>
                <span className="font-semibold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded text-[11px] inline-block">
                  {adminProfile.role}
                </span>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                <span className="text-slate-500 block mb-0.5">Administrative Scope:</span>
                <span className="font-semibold text-slate-800">
                  Full CRUD Authority & Competition Management
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: DOCUMENT MANAGEMENT (PHASE 4) */}
      {activeTab === 'documents' && (
        <DocumentManagementPanel
          competitions={competitions}
          onDataChanged={() => {
            fetchMetrics();
            onCompetitionsUpdated?.();
          }}
          onNotify={showToast}
        />
      )}

      {/* TAB 4: TIMELINE MANAGEMENT (PHASE 4) */}
      {activeTab === 'timelines' && (
        <TimelineManagementPanel
          competitions={competitions}
          onDataChanged={() => {
            fetchMetrics();
            onCompetitionsUpdated?.();
          }}
          onNotify={showToast}
        />
      )}

      {/* TAB 5: EXPRESSIONS OF INTEREST (PHASE 5B) */}
      {activeTab === 'interest' && (
        <InterestManagementPanel
          competitions={competitions}
          onNotify={showToast}
          onSettingsChanged={() => onCompetitionsUpdated?.()}
          onSubmissionDeleted={fetchMetrics}
        />
      )}

      {/* MODALS */}

      {/* 1. Add / Edit Competition Form Modal */}
      <CompetitionFormModal
        isOpen={isFormOpen}
        mode={formMode}
        initialRecord={selectedRecord}
        isSaving={isSaving}
        error={formError}
        onClose={() => {
          setIsFormOpen(false);
          setSelectedRecord(null);
          setFormError(null);
        }}
        onSubmit={handleFormSubmit}
      />

      {/* 2. View Competition Details Modal */}
      {viewRecord && (
        <CompetitionDetailsModal
          competition={viewRecord}
          isOpen={isViewOpen}
          onClose={() => {
            setIsViewOpen(false);
            setViewRecord(null);
          }}
          onEdit={(comp) => {
            setIsViewOpen(false);
            handleEdit(comp);
          }}
          onPreview={(comp) => {
            handlePreview(comp);
          }}
        />
      )}

      {/* 3. Delete Competition Dialog */}
      <DeleteCompetitionDialog
        competition={deleteRecord}
        isOpen={isDeleteOpen}
        isDeleting={isDeleting}
        error={deleteError}
        onClose={() => {
          setIsDeleteOpen(false);
          setDeleteRecord(null);
          setDeleteError(null);
        }}
        onConfirmDelete={handleConfirmDelete}
      />
    </div>
  );
};
