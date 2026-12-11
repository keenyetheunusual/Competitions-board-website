import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { getSupabaseClient } from '../../lib/supabase';
import {
  CompetitionDbRecord,
  CompetitionDocumentDbRecord,
  DocumentType,
} from '../../types/competition';
import { formatDateDdmmyyyy } from '../../utils/dateFormat';
import {
  DOCUMENT_TYPES,
  DEFAULT_ACCEPTED_EXTENSIONS,
  StorageBucketConfig,
  getStorageBucketConfig,
  validateDocumentFile,
  formatFileSize,
  fetchAdminCompetitionDocumentSignedUrl,
  fetchAdminDocuments,
  uploadCompetitionDocument,
  updateCompetitionDocumentMetadata,
  deleteCompetitionDocument,
} from '../../services/adminDocumentsService';
import {
  FileText,
  Upload,
  Plus,
  Search,
  RefreshCw,
  Edit2,
  Trash2,
  ExternalLink,
  AlertCircle,
  CheckCircle2,
  Loader2,
  X,
  FileCheck2,
  HardDrive,
  AlertTriangle,
  ShieldAlert,
} from 'lucide-react';

interface DocumentManagementPanelProps {
  competitions: CompetitionDbRecord[];
  onDataChanged: () => void;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

export const DocumentManagementPanel: React.FC<DocumentManagementPanelProps> = ({
  competitions,
  onDataChanged,
  onNotify,
}) => {
  const [documents, setDocuments] = useState<CompetitionDocumentDbRecord[]>([]);
  const [openingDocId, setOpeningDocId] = useState<string | null>(null);
  const [bucketConfig, setBucketConfig] = useState<StorageBucketConfig | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Filters
  const [selectedCompetitionFilter, setSelectedCompetitionFilter] = useState<string>('ALL');
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Upload Modal state
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [uploadCompId, setUploadCompId] = useState<string>('');
  const [uploadTitle, setUploadTitle] = useState<string>('');
  const [uploadType, setUploadType] = useState<DocumentType>('Moot Problem');
  const [uploadDescription, setUploadDescription] = useState<string>('');
  const [uploadSortOrder, setUploadSortOrder] = useState<number>(0);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadStage, setUploadStage] = useState<
    null | 'validating' | 'uploading-storage' | 'saving-metadata' | 'verifying'
  >(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Edit Metadata Modal state
  const [editingDoc, setEditingDoc] = useState<CompetitionDocumentDbRecord | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editType, setEditType] = useState<DocumentType>('Moot Problem');
  const [editDescription, setEditDescription] = useState('');
  const [editSortOrder, setEditSortOrder] = useState(0);
  const [isUpdating, setIsUpdating] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Delete Confirmation Modal state
  const [deletingDoc, setDeletingDoc] = useState<CompetitionDocumentDbRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteFailedStage, setDeleteFailedStage] = useState<'storage' | 'database' | null>(null);
  const [storageAlreadyRemoved, setStorageAlreadyRemoved] = useState(false);

  // Map competition ID -> competition summary
  const competitionMap = useMemo(() => {
    const map: Record<string, CompetitionDbRecord> = {};
    competitions.forEach((c) => {
      map[c.id] = c;
    });
    return map;
  }, [competitions]);

  const loadDocuments = useCallback(async () => {
    setIsLoading(true);
    setFetchError(null);

    try {
      const client = await getSupabaseClient();
      if (!client) {
        setFetchError('Supabase session unavailable.');
        setIsLoading(false);
        return;
      }

      const [docsRes, cfg] = await Promise.all([
        fetchAdminDocuments(client),
        getStorageBucketConfig(client),
      ]);

      setBucketConfig(cfg);

      if (docsRes.error) {
        setFetchError(docsRes.error);
        setDocuments([]);
      } else {
        setDocuments(docsRes.documents);
      }
    } catch (err: any) {
      setFetchError(err.message || 'Failed to load competition documents.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  const filteredDocuments = useMemo(() => {
    return documents.filter((doc) => {
      if (selectedCompetitionFilter !== 'ALL' && doc.competition_id !== selectedCompetitionFilter) {
        return false;
      }
      if (selectedTypeFilter !== 'ALL' && doc.type !== selectedTypeFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const compName = competitionMap[doc.competition_id]?.name?.toLowerCase() || '';
        const matchesTitle = doc.title?.toLowerCase().includes(q);
        const matchesFilename = doc.filename?.toLowerCase().includes(q);
        const matchesDesc = doc.description?.toLowerCase().includes(q);
        const matchesComp = compName.includes(q);
        if (!matchesTitle && !matchesFilename && !matchesDesc && !matchesComp) {
          return false;
        }
      }
      return true;
    });
  }, [documents, selectedCompetitionFilter, selectedTypeFilter, searchQuery, competitionMap]);

  const handleOpenSecureDocument = async (doc: CompetitionDocumentDbRecord) => {
    if (!doc.storage_path || openingDocId) return;
    setOpeningDocId(doc.id);
    try {
      const client = await getSupabaseClient();
      if (!client) {
        onNotify('error', 'Supabase session unavailable.');
        return;
      }
      const res = await fetchAdminCompetitionDocumentSignedUrl(client, {
        competitionId: doc.competition_id,
        documentId: doc.id,
        download: false,
      });
      if (!res.success || !res.signedUrl) {
        onNotify('error', res.error || 'Could not generate secure document URL.');
        return;
      }
      const anchor = document.createElement('a');
      anchor.href = res.signedUrl;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
    } finally {
      setOpeningDocId(null);
    }
  };

  // Open Upload Modal
  const handleOpenUpload = () => {
    const defaultComp =
      selectedCompetitionFilter !== 'ALL'
        ? selectedCompetitionFilter
        : competitions[0]?.id || '';
    const existingForComp = documents.filter((d) => d.competition_id === defaultComp);
    setUploadCompId(defaultComp);
    setUploadTitle('');
    setUploadType('Moot Problem');
    setUploadDescription('');
    setUploadSortOrder(existingForComp.length);
    setSelectedFile(null);
    setUploadError(null);
    setUploadStage(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setIsUploadOpen(true);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const file = e.target.files?.[0] || null;
    if (!file) {
      setSelectedFile(null);
      return;
    }

    if (bucketConfig) {
      const check = validateDocumentFile(file, bucketConfig);
      if (!check.valid) {
        setUploadError(check.error || 'Invalid file selected.');
        setSelectedFile(null);
        return;
      }
    }

    setSelectedFile(file);

    // Suggest a clean title if user hasn't typed one yet
    if (!uploadTitle.trim()) {
      const baseName = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
      setUploadTitle(baseName);
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploadStage) return; // Prevent duplicate submission

    setUploadError(null);

    if (!uploadCompId) {
      setUploadError('Please select a target competition.');
      return;
    }
    if (!uploadTitle.trim()) {
      setUploadError('Please enter a document title.');
      return;
    }
    if (!selectedFile) {
      setUploadError('Please choose a document file to upload.');
      return;
    }

    const client = await getSupabaseClient();
    if (!client) {
      setUploadError('Authentication session unavailable. Please refresh or sign in again.');
      return;
    }

    setUploadStage('validating');
    const result = await uploadCompetitionDocument(
      client,
      {
        competitionId: uploadCompId,
        title: uploadTitle,
        type: uploadType,
        description: uploadDescription,
        sortOrder: uploadSortOrder,
        file: selectedFile,
      },
      (stage) => setUploadStage(stage)
    );

    if (!result.success) {
      setUploadStage(null);
      setUploadError(result.error || 'Upload failed.');
      return;
    }

    setUploadStage(null);
    setIsUploadOpen(false);
    onNotify('success', `Document "${result.data?.title || uploadTitle}" uploaded and verified.`);
    await loadDocuments();
    onDataChanged();
  };

  // Open Edit Metadata Modal
  const handleOpenEdit = (doc: CompetitionDocumentDbRecord) => {
    setEditingDoc(doc);
    setEditTitle(doc.title);
    setEditType(doc.type);
    setEditDescription(doc.description || '');
    setEditSortOrder(doc.sort_order ?? 0);
    setEditError(null);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDoc || isUpdating) return;

    setEditError(null);
    if (!editTitle.trim()) {
      setEditError('Document title is required.');
      return;
    }

    setIsUpdating(true);
    const client = await getSupabaseClient();
    if (!client) {
      setEditError('Supabase session unavailable.');
      setIsUpdating(false);
      return;
    }

    const res = await updateCompetitionDocumentMetadata(client, editingDoc.id, {
      title: editTitle,
      type: editType,
      description: editDescription,
      sortOrder: editSortOrder,
    });

    setIsUpdating(false);

    if (!res.success) {
      setEditError(res.error || 'Failed to update document metadata.');
      return;
    }

    setEditingDoc(null);
    onNotify('success', `Updated metadata for "${res.data?.title || editTitle}".`);
    await loadDocuments();
    onDataChanged();
  };

  // Open Delete Confirmation
  const handleOpenDelete = (doc: CompetitionDocumentDbRecord) => {
    setDeletingDoc(doc);
    setDeleteError(null);
    setDeleteFailedStage(null);
    setStorageAlreadyRemoved(false);
  };

  const handleConfirmDelete = async (skipStorage = false) => {
    if (!deletingDoc || isDeleting) return;

    setIsDeleting(true);
    setDeleteError(null);

    const client = await getSupabaseClient();
    if (!client) {
      setDeleteError('Supabase session unavailable.');
      setIsDeleting(false);
      return;
    }

    const res = await deleteCompetitionDocument(client, deletingDoc, {
      skipStorage: skipStorage || storageAlreadyRemoved,
    });

    setIsDeleting(false);

    if (!res.success) {
      setDeleteError(res.error || 'Failed to delete document.');
      setDeleteFailedStage(res.failedStage || null);
      if (res.storageDeleted) {
        setStorageAlreadyRemoved(true);
      }
      return;
    }

    const removedTitle = deletingDoc.title;
    setDeletingDoc(null);
    onNotify('success', `Document "${removedTitle}" and its Storage file were deleted.`);
    await loadDocuments();
    onDataChanged();
  };

  const getTypeBadgeStyle = (type: DocumentType) => {
    switch (type) {
      case 'Moot Problem':
        return 'bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-300 border-amber-200 dark:border-amber-800/70';
      case 'Competition Rules':
        return 'bg-blue-50 dark:bg-blue-950/50 text-blue-900 dark:text-blue-300 border-blue-200 dark:border-blue-800/70';
      case 'Clarifications':
        return 'bg-purple-50 dark:bg-purple-950/50 text-purple-900 dark:text-purple-300 border-purple-200 dark:border-purple-800/70';
      case 'Memorial Template':
        return 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70';
      case 'Scoresheet Guidelines':
        return 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800/70';
      default:
        return 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700';
    }
  };

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* Header Card */}
      <div className="bg-white dark:bg-ink-raised rounded-2xl border border-slate-200 dark:border-slate-700/80 p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-extrabold text-brand-primary dark:text-white tracking-tight">
              Manage Documents
            </h2>
            <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 font-bold text-xs border border-amber-200 dark:border-amber-800/70">
              {documents.length} Total
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Upload official moot problems, rules, clarifications, and templates to{' '}
            <code className="font-mono text-slate-700 dark:text-slate-200">competition-documents</code> Storage and catalog them in{' '}
            <code className="font-mono text-slate-700 dark:text-slate-200">public.competition_documents</code>.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            onClick={loadDocuments}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-slate-100 dark:bg-ink-inset hover:bg-slate-200 dark:hover:bg-ink-hover text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-brand-primary dark:text-blue-400' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <button
            onClick={handleOpenUpload}
            disabled={competitions.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 bg-brand-primary dark:bg-blue-500 hover:bg-brand-secondary dark:hover:bg-blue-400 text-white dark:text-slate-950 text-xs font-bold rounded-xl transition-all shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Upload className="w-4 h-4 text-brand-gold" />
            <span>Upload Document</span>
          </button>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-white dark:bg-ink-raised rounded-2xl border border-slate-200 dark:border-slate-700/80 p-4 shadow-xs space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by title, filename, or competition..."
              className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-600 focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-400 bg-slate-50/50 dark:bg-ink-sunken hover:bg-white dark:hover:bg-ink-sunken dark:text-slate-100 dark:placeholder:text-slate-500 text-xs transition-colors"
            />
          </div>

          <div className="md:col-span-4">
            <select
              value={selectedCompetitionFilter}
              onChange={(e) => setSelectedCompetitionFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-400 bg-slate-50/50 dark:bg-ink-sunken hover:bg-white dark:hover:bg-ink-sunken text-xs text-slate-700 dark:text-slate-100"
            >
              <option value="ALL">All Competitions ({competitions.length})</option>
              {competitions.map((comp) => (
                <option key={comp.id} value={comp.id}>
                  {comp.abbreviation ? `[${comp.abbreviation}] ` : ''}
                  {comp.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <select
              value={selectedTypeFilter}
              onChange={(e) => setSelectedTypeFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-400 bg-slate-50/50 dark:bg-ink-sunken hover:bg-white dark:hover:bg-ink-sunken text-xs text-slate-700 dark:text-slate-100"
            >
              <option value="ALL">All Document Types</option>
              {DOCUMENT_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-700/80">
          <span>
            Showing <strong className="text-slate-800 dark:text-slate-200">{filteredDocuments.length}</strong> of{' '}
            <strong className="text-slate-800 dark:text-slate-200">{documents.length}</strong> cataloged documents
          </span>
          {bucketConfig && (
            <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
              <HardDrive className="w-3.5 h-3.5 text-slate-400" />
              <span>
                Bucket: <code className="font-mono text-slate-700 dark:text-slate-200">{bucketConfig.bucketName}</code>
                {bucketConfig.fileSizeLimitBytes
                  ? ` • Max ${formatFileSize(bucketConfig.fileSizeLimitBytes)}`
                  : ''}
              </span>
            </span>
          )}
        </div>
      </div>

      {/* Fetch Error Banner */}
      {fetchError && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 text-rose-900 dark:text-rose-200 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            <span>
              <strong>Error loading documents:</strong> {fetchError}
            </span>
          </div>
          <button
            onClick={loadDocuments}
            className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Documents List / Table */}
      <div className="bg-white dark:bg-ink-raised rounded-2xl border border-slate-200 dark:border-slate-700/80 overflow-hidden shadow-xs">
        {isLoading ? (
          <div className="p-12 text-center space-y-3">
            <RefreshCw className="w-6 h-6 animate-spin text-brand-primary dark:text-blue-400 mx-auto" />
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              Loading competition documents from Supabase...
            </p>
          </div>
        ) : filteredDocuments.length === 0 ? (
          <div className="p-12 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-ink-inset flex items-center justify-center mx-auto text-slate-400">
              <FileText className="w-6 h-6" />
            </div>
            <div className="space-y-1 max-w-sm mx-auto">
              <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">
                {documents.length === 0 ? 'No Documents Uploaded Yet' : 'No Matching Documents'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {competitions.length === 0
                  ? 'Create a competition first before uploading documents.'
                  : documents.length === 0
                  ? 'Upload moot problems, competition rules, or templates to make them available on the public website.'
                  : 'Try adjusting your competition, type, or search filter.'}
              </p>
            </div>
            {competitions.length > 0 && documents.length === 0 && (
              <button
                onClick={handleOpenUpload}
                className="inline-flex items-center gap-2 px-4 py-2 bg-brand-primary dark:bg-blue-500 text-white dark:text-slate-950 text-xs font-bold rounded-xl hover:bg-brand-secondary dark:hover:bg-blue-400 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4 text-brand-gold" />
                <span>Upload First Document</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 dark:bg-ink-inset border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold uppercase tracking-wider text-[10px]">
                  <th className="py-3.5 px-4 sm:px-6">Document</th>
                  <th className="py-3.5 px-4">Competition</th>
                  <th className="py-3.5 px-4">Type</th>
                  <th className="py-3.5 px-4">File &amp; Size</th>
                  <th className="py-3.5 px-4">Uploaded</th>
                  <th className="py-3.5 px-4 sm:px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-200">
                {filteredDocuments.map((doc) => {
                  const comp = competitionMap[doc.competition_id];
                  const isOpening = openingDocId === doc.id;

                  return (
                    <tr key={doc.id} className="hover:bg-slate-50/70 dark:hover:bg-ink-inset transition-colors">
                      <td className="py-4 px-4 sm:px-6 max-w-xs">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <FileCheck2 className="w-4 h-4 text-brand-primary dark:text-blue-400 shrink-0" />
                            <span className="font-bold text-slate-900 dark:text-white">{doc.title}</span>
                          </div>
                          {doc.description && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 pl-6">
                              {doc.description}
                            </p>
                          )}
                        </div>
                      </td>

                      <td className="py-4 px-4">
                        <div className="space-y-0.5">
                          <span className="font-semibold text-slate-800 dark:text-slate-100 block max-w-[200px] truncate">
                            {comp?.name || doc.competition_id}
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {comp?.abbreviation && (
                              <span className="font-mono text-[10px] font-bold bg-slate-100 dark:bg-ink-inset text-slate-600 dark:text-slate-300 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                                {comp.abbreviation}
                              </span>
                            )}
                            {comp && (
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                                  comp.is_published
                                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70'
                                    : 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/70'
                                }`}
                              >
                                {comp.is_published ? 'Published' : 'Draft'}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-4 px-4 whitespace-nowrap">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${getTypeBadgeStyle(
                            doc.type
                          )}`}
                        >
                          {doc.type}
                        </span>
                      </td>

                      <td className="py-4 px-4 whitespace-nowrap">
                        <div className="space-y-0.5">
                          <span className="font-mono text-[11px] text-slate-700 dark:text-slate-200 block max-w-[180px] truncate" title={doc.filename}>
                            {doc.filename}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                            {doc.size_display ||
                              (doc.file_size_bytes ? formatFileSize(doc.file_size_bytes) : 'N/A')}
                            {doc.storage_path ? ' • Private Storage' : ' • Metadata only'}
                          </span>
                        </div>
                      </td>

                      <td className="py-4 px-4 whitespace-nowrap text-slate-500 dark:text-slate-400 text-[11px]">
                        {doc.uploaded_at ? formatDateDdmmyyyy(doc.uploaded_at, 'Recent') : 'Recent'}
                      </td>

                      <td className="py-4 px-4 sm:px-6 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {doc.storage_path && (
                            <button
                              type="button"
                              disabled={isOpening}
                              onClick={() => handleOpenSecureDocument(doc)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-slate-600 dark:text-slate-300 hover:text-emerald-800 dark:hover:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 font-semibold text-[11px] transition-colors cursor-pointer disabled:opacity-50"
                              title="Open secure temporary file link"
                            >
                              {isOpening ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <ExternalLink className="w-3.5 h-3.5" />
                              )}
                              <span>{isOpening ? 'Opening...' : 'Open'}</span>
                            </button>
                          )}
                          <button
                            onClick={() => handleOpenEdit(doc)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-slate-600 dark:text-slate-300 hover:text-amber-800 dark:hover:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/50 font-semibold text-[11px] transition-colors cursor-pointer"
                            title="Edit Document Metadata"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            onClick={() => handleOpenDelete(doc)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-slate-600 dark:text-slate-300 hover:text-rose-700 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/50 font-semibold text-[11px] transition-colors cursor-pointer"
                            title="Delete Document"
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

      {/* ================================================= */}
      {/* UPLOAD DOCUMENT MODAL                             */}
      {/* ================================================= */}
      {isUploadOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-slate-950/75 backdrop-blur-xs animate-fadeIn overflow-y-auto">
          <div className="bg-white dark:bg-ink-raised rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-2xl max-w-lg w-full my-6 overflow-hidden">
            <div className="bg-brand-primary dark:bg-ink-base text-white p-5 flex items-start justify-between gap-4 border-b border-transparent dark:border-slate-700/80">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-brand-gold bg-brand-gold/15 px-2 py-0.5 rounded-full border border-brand-gold/40">
                  Supabase Storage Upload
                </span>
                <h3 className="text-lg font-extrabold mt-1">Upload Competition Document</h3>
              </div>
              <button
                onClick={() => !uploadStage && setIsUploadOpen(false)}
                disabled={Boolean(uploadStage)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 disabled:opacity-40 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} className="p-5 sm:p-6 space-y-4 text-xs">
              {uploadError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 text-rose-800 dark:text-rose-200 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  <span>{uploadError}</span>
                </div>
              )}

              <div className="space-y-1">
                <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
                  Target Competition <span className="text-rose-500">*</span>
                </label>
                <select
                  value={uploadCompId}
                  onChange={(e) => setUploadCompId(e.target.value)}
                  required
                  disabled={Boolean(uploadStage)}
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-600 focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-400 bg-white dark:bg-ink-sunken dark:text-slate-100 text-xs"
                >
                  <option value="">-- Select Competition --</option>
                  {competitions.map((comp) => (
                    <option key={comp.id} value={comp.id}>
                      {comp.abbreviation ? `[${comp.abbreviation}] ` : ''}
                      {comp.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
                    Document Type <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={uploadType}
                    onChange={(e) => setUploadType(e.target.value as DocumentType)}
                    required
                    disabled={Boolean(uploadStage)}
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-600 focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-400 bg-white dark:bg-ink-sunken dark:text-slate-100 text-xs"
                  >
                    {DOCUMENT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
                    Display Sort Order
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={uploadSortOrder}
                    onChange={(e) => setUploadSortOrder(parseInt(e.target.value || '0', 10))}
                    disabled={Boolean(uploadStage)}
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-600 focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-400 bg-white dark:bg-ink-sunken dark:text-slate-100 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
                  Document Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                  placeholder="e.g. Official 2027 Moot Compromis & Record"
                  required
                  disabled={Boolean(uploadStage)}
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-600 focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-400 bg-white dark:bg-ink-sunken dark:text-slate-100 dark:placeholder:text-slate-500 text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
                  Description (Optional)
                </label>
                <textarea
                  rows={2}
                  value={uploadDescription}
                  onChange={(e) => setUploadDescription(e.target.value)}
                  placeholder="Brief summary of the file contents or revision notes..."
                  disabled={Boolean(uploadStage)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-400 bg-white dark:bg-ink-sunken dark:text-slate-100 dark:placeholder:text-slate-500 text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
                  Select File <span className="text-rose-500">*</span>
                </label>
                <div className="border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-xl p-4 bg-slate-50/70 dark:bg-ink-inset hover:bg-slate-50 dark:hover:bg-ink-inset transition-colors space-y-2 text-center">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={DEFAULT_ACCEPTED_EXTENSIONS.join(',')}
                    onChange={handleFileChange}
                    disabled={Boolean(uploadStage)}
                    className="block w-full text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-brand-primary dark:file:bg-blue-700 file:text-white hover:file:bg-brand-secondary dark:hover:file:bg-blue-600 cursor-pointer"
                  />
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Supported: PDF, Word (.doc/.docx), PowerPoint, Excel, ODT, RTF, TXT
                    {bucketConfig?.fileSizeLimitBytes
                      ? ` • Max ${formatFileSize(bucketConfig.fileSizeLimitBytes)}`
                      : ''}
                  </p>
                  {selectedFile && (
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/70 text-emerald-800 dark:text-emerald-300 text-[11px] font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>
                        {selectedFile.name} ({formatFileSize(selectedFile.size)})
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Upload Progress Indicator */}
              {uploadStage && (
                <div className="p-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/70 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-brand-primary dark:text-blue-300">
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-brand-primary dark:text-blue-400" />
                      <span>
                        {uploadStage === 'validating' && 'Validating file and permissions...'}
                        {uploadStage === 'uploading-storage' && 'Uploading binary file to competition-documents...'}
                        {uploadStage === 'saving-metadata' && 'Saving record to public.competition_documents...'}
                        {uploadStage === 'verifying' && 'Verifying upload & database entry...'}
                      </span>
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-blue-200 dark:bg-blue-900 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-brand-primary dark:bg-blue-400 transition-all duration-300"
                      style={{
                        width:
                          uploadStage === 'validating'
                            ? '25%'
                            : uploadStage === 'uploading-storage'
                            ? '60%'
                            : uploadStage === 'saving-metadata'
                            ? '88%'
                            : '100%',
                      }}
                    />
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 dark:border-slate-700 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsUploadOpen(false)}
                  disabled={Boolean(uploadStage)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer disabled:opacity-40"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={Boolean(uploadStage) || !selectedFile}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-brand-primary dark:bg-blue-500 hover:bg-brand-secondary dark:hover:bg-blue-400 text-white dark:text-slate-950 text-xs font-bold rounded-lg transition-colors shadow-2xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {uploadStage ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-brand-gold" />
                      <span>Uploading...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-3.5 h-3.5 text-brand-gold" />
                      <span>Upload &amp; Save</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================= */}
      {/* EDIT DOCUMENT METADATA MODAL                      */}
      {/* ================================================= */}
      {editingDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-slate-950/75 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white dark:bg-ink-raised rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-2xl max-w-md w-full overflow-hidden">
            <div className="bg-brand-primary dark:bg-ink-base text-white p-5 flex items-center justify-between border-b border-transparent dark:border-slate-700/80">
              <div>
                <h3 className="text-base font-extrabold">Edit Document Metadata</h3>
                <p className="text-[11px] text-slate-300 font-mono truncate max-w-xs">
                  {editingDoc.filename}
                </p>
              </div>
              <button
                onClick={() => !isUpdating && setEditingDoc(null)}
                className="p-1 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="p-5 space-y-4 text-xs">
              {editError && (
                <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 text-rose-800 dark:text-rose-200">
                  {editError}
                </div>
              )}

              <div className="space-y-1">
                <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
                  Document Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-ink-sunken dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
                    Document Type
                  </label>
                  <select
                    value={editType}
                    onChange={(e) => setEditType(e.target.value as DocumentType)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-ink-sunken dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-400"
                  >
                    {DOCUMENT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
                    Sort Order
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editSortOrder}
                    onChange={(e) => setEditSortOrder(parseInt(e.target.value || '0', 10))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-ink-sunken dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-400"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-ink-sunken dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-400"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-700 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingDoc(null)}
                  disabled={isUpdating}
                  className="px-4 py-2 font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUpdating}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-brand-primary dark:bg-blue-500 hover:bg-brand-secondary dark:hover:bg-blue-400 text-white dark:text-slate-950 font-bold rounded-lg cursor-pointer disabled:opacity-60"
                >
                  {isUpdating ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-brand-gold" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>Save Metadata</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================= */}
      {/* DELETE DOCUMENT CONFIRMATION DIALOG               */}
      {/* ================================================= */}
      {deletingDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-slate-950/75 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white dark:bg-ink-raised rounded-2xl border border-rose-200 dark:border-rose-800/70 shadow-2xl max-w-md w-full overflow-hidden">
            <div className="p-5 bg-rose-50 dark:bg-rose-950/50 border-b border-rose-100 dark:border-rose-800/70 flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300 flex items-center justify-center border border-rose-200 dark:border-rose-700/70 shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-rose-950 dark:text-rose-200">Delete Document</h3>
                  <p className="text-xs text-rose-700 dark:text-rose-300">Storage &amp; Database Removal</p>
                </div>
              </div>
              <button
                onClick={() => !isDeleting && setDeletingDoc(null)}
                disabled={isDeleting}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs text-slate-600 dark:text-slate-300">
              <p className="leading-relaxed">
                Are you sure you want to permanently delete{' '}
                <strong className="text-slate-900 dark:text-white">{deletingDoc.title}</strong>?
              </p>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-ink-inset border border-slate-200 dark:border-slate-700 space-y-1 text-[11px]">
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Filename:</span>{' '}
                  <code className="font-mono text-slate-800 dark:text-slate-200">{deletingDoc.filename}</code>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Competition:</span>{' '}
                  <strong className="text-slate-800 dark:text-slate-100">
                    {competitionMap[deletingDoc.competition_id]?.name || deletingDoc.competition_id}
                  </strong>
                </div>
                {deletingDoc.storage_path && (
                  <div className="truncate">
                    <span className="text-slate-500 dark:text-slate-400">Storage Path:</span>{' '}
                    <code className="font-mono text-slate-700 dark:text-slate-300">{deletingDoc.storage_path}</code>
                  </div>
                )}
              </div>

              {deleteError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 text-rose-800 dark:text-rose-200 space-y-1.5">
                  <div className="flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                    <span>{deleteError}</span>
                  </div>
                  {deleteFailedStage === 'storage' && (
                    <button
                      type="button"
                      onClick={() => handleConfirmDelete(true)}
                      disabled={isDeleting}
                      className="text-[11px] font-bold underline text-rose-900 dark:text-rose-300 hover:text-rose-700 dark:hover:text-rose-200 cursor-pointer"
                    >
                      Force remove database record only (keep storage clean manually)
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="p-4 bg-slate-50 dark:bg-ink-sunken border-t border-slate-200 dark:border-slate-700 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingDoc(null)}
                disabled={isDeleting}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleConfirmDelete(false)}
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
                    <span>
                      {deleteFailedStage === 'database'
                        ? 'Retry Database Deletion'
                        : 'Confirm Delete'}
                    </span>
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
