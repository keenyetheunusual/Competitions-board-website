import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { getSupabaseClient } from '../../lib/supabase';
import {
  AdminInterestSettings,
  CompetitionDbRecord,
  InterestQuestion,
  InterestQuestionType,
  InterestSubmissionRecord,
  InterestUploadedFileRef,
} from '../../types/competition';
import {
  buildSubmissionsCsv,
  cleanupAdminPendingUploads,
  deleteAdminInterestSubmission,
  fetchAdminInterestSubmissions,
  fetchAdminSignedDownloadUrl,
  fetchAllAdminInterestSettings,
  formatInterestAnswerText,
  isFileUploadAnswerArray,
  toggleInterestFormStatus,
  upsertAdminInterestSettings,
} from '../../services/adminInterestService';
import {
  ACADEMIC_LEVEL_OPTIONS,
  EOI_FILE_TYPE_PRESETS,
  formatBytesCompact,
} from '../../services/interestService';
import { ExpressionOfInterestSection } from '../ExpressionOfInterestSection';
import { DeleteInterestSubmissionDialog } from './DeleteInterestSubmissionDialog';
import { ReopenExpiredEoiDialog } from './ReopenExpiredEoiDialog';
import { formatDateDdmmyyyy } from '../../utils/dateFormat';
import {
  formatLagosDeadlineDisplay,
  getEoiClosedReason,
  isEffectiveEoiOpen,
  isEoiDeadlineExpired,
  lagosDateTimeToUtcIso,
  utcIsoToLagosInputParts,
} from '../../utils/eoiDeadline';
import {
  MessageSquarePlus,
  Users,
  Settings,
  Eye,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Save,
  RefreshCw,
  Search,
  Download,
  Lock,
  Unlock,
  AlertCircle,
  Loader2,
  Edit2,
  Link as LinkIcon,
  X,
  FileText,
  Star,
  Sparkles,
  Globe,
  EyeOff,
  CalendarClock,
} from 'lucide-react';

interface InterestManagementPanelProps {
  competitions: CompetitionDbRecord[];
  onNotify: (type: 'success' | 'error', message: string) => void;
  onSettingsChanged?: () => void;
  onSubmissionDeleted?: () => void;
}

const QUESTION_TYPE_LABELS: Record<InterestQuestionType, string> = {
  short_text: 'Short text',
  long_text: 'Paragraph',
  multiple_choice: 'Multiple choice',
  checkboxes: 'Checkboxes',
  dropdown: 'Dropdown',
  file_upload: 'File upload',
  linear_scale: 'Linear scale',
  rating: 'Rating (stars)',
  date: 'Date',
  time: 'Time',
  yes_no: 'Yes / No',
};

const QUESTION_TYPE_ORDER: InterestQuestionType[] = [
  'short_text',
  'long_text',
  'multiple_choice',
  'checkboxes',
  'dropdown',
  'file_upload',
  'linear_scale',
  'rating',
  'date',
  'time',
  'yes_no',
];

function createQuestionId(): string {
  return `q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export const InterestManagementPanel: React.FC<InterestManagementPanelProps> = ({
  competitions,
  onNotify,
  onSettingsChanged,
  onSubmissionDeleted,
}) => {
  const [subTab, setSubTab] = useState<'submissions' | 'configure' | 'preview'>('submissions');
  const [selectedCompetitionId, setSelectedCompetitionId] = useState<string>('');
  const [submissionsCompFilter, setSubmissionsCompFilter] = useState<string>('ALL');

  const [settingsMap, setSettingsMap] = useState<Record<string, AdminInterestSettings>>({});
  const [submissions, setSubmissions] = useState<InterestSubmissionRecord[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [schemaPending, setSchemaPending] = useState<boolean>(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Submission filters, download, & individual deletion states
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [levelFilter, setLevelFilter] = useState<string>('ALL');
  const [downloadingFileKey, setDownloadingFileKey] = useState<string | null>(null);
  const [isCleaningUploads, setIsCleaningUploads] = useState<boolean>(false);
  const [deleteTargetSubmission, setDeleteTargetSubmission] =
    useState<InterestSubmissionRecord | null>(null);
  const [isDeletingSubmission, setIsDeletingSubmission] = useState<boolean>(false);
  const [deleteSubmissionError, setDeleteSubmissionError] = useState<string | null>(null);

  // Draft configuration state for selected competition
  const [draftSettings, setDraftSettings] = useState<AdminInterestSettings>({
    competitionId: '',
    isOpen: false,
    closesAt: null,
    whatsappGroupUrl: '',
    customQuestions: [],
  });
  const [deadlineDateInput, setDeadlineDateInput] = useState<string>('');
  const [deadlineTimeInput, setDeadlineTimeInput] = useState<string>('');
  const [deadlineError, setDeadlineError] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [isSavingConfig, setIsSavingConfig] = useState<boolean>(false);
  const [togglingCompId, setTogglingCompId] = useState<string | null>(null);
  const [reopenTargetCompId, setReopenTargetCompId] = useState<string | null>(null);
  const [isReopeningExpired, setIsReopeningExpired] = useState<boolean>(false);
  const [reopenExpiredError, setReopenExpiredError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Question Composer State
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [qLabel, setQLabel] = useState('');
  const [qDescription, setQDescription] = useState('');
  const [qType, setQType] = useState<InterestQuestionType>('short_text');
  const [qRequired, setQRequired] = useState<boolean>(true);
  const [qPlaceholder, setQPlaceholder] = useState('');

  // Choice-type builder state (multiple_choice, checkboxes, dropdown)
  const [qOptions, setQOptions] = useState<string[]>(['Option 1', 'Option 2']);
  const [qAllowOther, setQAllowOther] = useState<boolean>(false);

  // File upload config state
  const [qAllowedFileTypes, setQAllowedFileTypes] = useState<string[]>(['pdf', 'docx']);
  const [qMaxFileSizeMb, setQMaxFileSizeMb] = useState<number>(5);
  const [qMaxFiles, setQMaxFiles] = useState<number>(1);

  // Linear scale config state
  const [qScaleMin, setQScaleMin] = useState<number>(1);
  const [qScaleMax, setQScaleMax] = useState<number>(5);
  const [qScaleMinLabel, setQScaleMinLabel] = useState<string>('');
  const [qScaleMaxLabel, setQScaleMaxLabel] = useState<string>('');

  // Star rating config state
  const [qRatingMax, setQRatingMax] = useState<number>(5);

  const [questionEditorError, setQuestionEditorError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedCompetitionId && competitions.length > 0) {
      setSelectedCompetitionId(competitions[0].id);
    }
  }, [competitions, selectedCompetitionId]);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setFetchError(null);

    try {
      const client = await getSupabaseClient();
      if (!client) {
        setFetchError('Supabase session unavailable.');
        setIsLoading(false);
        return;
      }

      const [settingsRes, subsRes] = await Promise.all([
        fetchAllAdminInterestSettings(client),
        fetchAdminInterestSubmissions(client),
      ]);

      if (settingsRes.schemaPending || subsRes.schemaPending) {
        setSchemaPending(true);
        setSettingsMap({});
        setSubmissions([]);
      } else if (settingsRes.error || subsRes.error) {
        setSchemaPending(false);
        setFetchError(settingsRes.error || subsRes.error || 'Failed to load data.');
      } else {
        setSchemaPending(false);
        setSettingsMap(settingsRes.settingsMap);
        setSubmissions(subsRes.submissions);
      }
    } catch (err: any) {
      setFetchError(err.message || 'Failed to load Expression of Interest data.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!selectedCompetitionId) return;
    const existing = settingsMap[selectedCompetitionId];
    const nextSettings: AdminInterestSettings = existing
      ? {
          ...existing,
          closesAt: existing.closesAt ?? null,
          customQuestions: [...existing.customQuestions],
        }
      : {
          competitionId: selectedCompetitionId,
          isOpen: false,
          closesAt: null,
          whatsappGroupUrl: '',
          customQuestions: [],
        };
    setDraftSettings(nextSettings);
    const parts = utcIsoToLagosInputParts(nextSettings.closesAt);
    setDeadlineDateInput(parts.date);
    setDeadlineTimeInput(parts.time);
    setDeadlineError(null);
    setIsDirty(false);
    resetQuestionComposer();
  }, [selectedCompetitionId, settingsMap]);

  const selectedCompetition = useMemo(
    () => competitions.find((c) => c.id === selectedCompetitionId) || null,
    [competitions, selectedCompetitionId]
  );

  const competitionNameLookup = useMemo(() => {
    const map: Record<string, string> = {};
    competitions.forEach((c) => {
      map[c.id] = c.abbreviation ? `[${c.abbreviation}] ${c.name}` : c.name;
    });
    return map;
  }, [competitions]);

  const submissionCountsByCompetition = useMemo(() => {
    const counts: Record<string, number> = {};
    submissions.forEach((s) => {
      counts[s.competitionId] = (counts[s.competitionId] || 0) + 1;
    });
    return counts;
  }, [submissions]);

  const openFormsCount = useMemo(
    () =>
      Object.values(settingsMap).filter((s) =>
        isEffectiveEoiOpen(s.isOpen, s.closesAt, nowMs)
      ).length,
    [settingsMap, nowMs]
  );

  const filteredSubmissions = useMemo(() => {
    return submissions.filter((sub) => {
      if (submissionsCompFilter !== 'ALL' && sub.competitionId !== submissionsCompFilter) {
        return false;
      }
      if (levelFilter !== 'ALL' && sub.level !== levelFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesBasic =
          sub.fullName.toLowerCase().includes(q) ||
          sub.email.toLowerCase().includes(q) ||
          sub.phoneNumber.toLowerCase().includes(q) ||
          sub.level.toLowerCase().includes(q);
        const compQuestions = settingsMap[sub.competitionId]?.customQuestions || [];
        const qLookup: Record<string, InterestQuestion> = {};
        compQuestions.forEach((cq) => {
          qLookup[cq.id] = cq;
        });
        const matchesAnswers = Object.entries(sub.answers || {}).some(([qId, ans]) =>
          formatInterestAnswerText(ans, qLookup[qId]).toLowerCase().includes(q)
        );
        if (!matchesBasic && !matchesAnswers) return false;
      }
      return true;
    });
  }, [submissions, submissionsCompFilter, levelFilter, searchQuery, settingsMap]);

  const groupedSubmissions = useMemo(() => {
    const groups: Array<{
      competitionId: string;
      competition?: CompetitionDbRecord;
      items: InterestSubmissionRecord[];
    }> = [];
    const byComp = new Map<string, InterestSubmissionRecord[]>();

    filteredSubmissions.forEach((sub) => {
      const list = byComp.get(sub.competitionId) || [];
      list.push(sub);
      byComp.set(sub.competitionId, list);
    });

    competitions.forEach((c) => {
      const items = byComp.get(c.id);
      if (items && items.length > 0) {
        groups.push({ competitionId: c.id, competition: c, items });
        byComp.delete(c.id);
      }
    });

    byComp.forEach((items, compId) => {
      groups.push({ competitionId: compId, items });
    });

    return groups;
  }, [filteredSubmissions, competitions]);

  const resetQuestionComposer = () => {
    setEditingQuestionId(null);
    setQLabel('');
    setQDescription('');
    setQType('short_text');
    setQRequired(true);
    setQPlaceholder('');
    setQOptions(['Option 1', 'Option 2']);
    setQAllowOther(false);
    setQAllowedFileTypes(['pdf', 'docx']);
    setQMaxFileSizeMb(5);
    setQMaxFiles(1);
    setQScaleMin(1);
    setQScaleMax(5);
    setQScaleMinLabel('');
    setQScaleMaxLabel('');
    setQRatingMax(5);
    setQuestionEditorError(null);
  };

  const handleEditQuestion = (q: InterestQuestion) => {
    setEditingQuestionId(q.id);
    setQLabel(q.label);
    setQDescription(q.description || '');
    setQType(q.type);
    setQRequired(q.required);
    setQPlaceholder(q.placeholder || '');
    setQOptions(
      Array.isArray(q.options) && q.options.length > 0
        ? [...q.options]
        : ['Option 1', 'Option 2']
    );
    setQAllowOther(Boolean(q.allowOther));
    setQAllowedFileTypes(
      Array.isArray(q.allowedFileTypes) && q.allowedFileTypes.length > 0
        ? [...q.allowedFileTypes]
        : ['pdf', 'docx']
    );
    setQMaxFileSizeMb(q.maxFileSizeMb || 5);
    setQMaxFiles(q.maxFiles || 1);
    setQScaleMin(Number.isInteger(q.scaleMin) ? Number(q.scaleMin) : 1);
    setQScaleMax(Number.isInteger(q.scaleMax) ? Number(q.scaleMax) : 5);
    setQScaleMinLabel(q.scaleMinLabel || '');
    setQScaleMaxLabel(q.scaleMaxLabel || '');
    setQRatingMax(q.ratingMax || 5);
    setQuestionEditorError(null);
  };

  const handleAddOptionRow = () => {
    if (qOptions.length >= 25) return;
    setQOptions((prev) => [...prev, `Option ${prev.length + 1}`]);
  };

  const handleUpdateOptionRow = (idx: number, val: string) => {
    setQOptions((prev) => prev.map((o, i) => (i === idx ? val : o)));
  };

  const handleMoveOptionRow = (idx: number, dir: 'up' | 'down') => {
    const target = dir === 'up' ? idx - 1 : idx + 1;
    if (target < 0 || target >= qOptions.length) return;
    setQOptions((prev) => {
      const next = [...prev];
      const temp = next[idx];
      next[idx] = next[target];
      next[target] = temp;
      return next;
    });
  };

  const handleDeleteOptionRow = (idx: number) => {
    setQOptions((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleToggleAllowedFileType = (typeKey: string) => {
    setQAllowedFileTypes((prev) =>
      prev.includes(typeKey) ? prev.filter((k) => k !== typeKey) : [...prev, typeKey]
    );
  };

  const handleSaveQuestionItem = () => {
    const label = qLabel.trim();
    if (!label) {
      setQuestionEditorError('Please enter a question title/prompt.');
      return;
    }
    if (label.length > 300) {
      setQuestionEditorError('Question title must be 300 characters or fewer.');
      return;
    }
    if (qDescription.trim().length > 500) {
      setQuestionEditorError('Description/instructions must be 500 characters or fewer.');
      return;
    }

    if (!editingQuestionId && draftSettings.customQuestions.length >= 30) {
      setQuestionEditorError('A maximum of 30 custom questions can be configured per form.');
      return;
    }

    const questionItem: InterestQuestion = {
      id: editingQuestionId || createQuestionId(),
      label,
      type: qType,
      required: qRequired,
      ...(qDescription.trim() ? { description: qDescription.trim() } : {}),
    };

    if (qType === 'short_text' || qType === 'long_text') {
      if (qPlaceholder.trim()) {
        questionItem.placeholder = qPlaceholder.trim();
      }
    }

    if (qType === 'multiple_choice' || qType === 'checkboxes' || qType === 'dropdown') {
      const cleanOpts = qOptions.map((o) => o.trim()).filter(Boolean);
      const minNeeded = qAllowOther ? 1 : 2;
      if (cleanOpts.length < minNeeded) {
        setQuestionEditorError(
          `Please provide at least ${minNeeded} non-empty option(s).`
        );
        return;
      }
      if (cleanOpts.length > 25) {
        setQuestionEditorError('Maximum 25 options allowed.');
        return;
      }
      if (cleanOpts.some((o) => o.length > 200)) {
        setQuestionEditorError('Each option must be 200 characters or fewer.');
        return;
      }
      questionItem.options = cleanOpts;
      if (qAllowOther) {
        questionItem.allowOther = true;
      }
    }

    if (qType === 'file_upload') {
      if (qAllowedFileTypes.length === 0) {
        setQuestionEditorError('Select at least one permitted file type.');
        return;
      }
      if (!Number.isInteger(qMaxFileSizeMb) || qMaxFileSizeMb < 1 || qMaxFileSizeMb > 20) {
        setQuestionEditorError('Max file size must be between 1 and 20 MB.');
        return;
      }
      if (!Number.isInteger(qMaxFiles) || qMaxFiles < 1 || qMaxFiles > 5) {
        setQuestionEditorError('Maximum files per question must be between 1 and 5.');
        return;
      }
      questionItem.allowedFileTypes = [...qAllowedFileTypes];
      questionItem.maxFileSizeMb = qMaxFileSizeMb;
      questionItem.maxFiles = qMaxFiles;
    }

    if (qType === 'linear_scale') {
      if (!Number.isInteger(qScaleMin) || qScaleMin < 0 || qScaleMin > 5) {
        setQuestionEditorError('Minimum scale value must be between 0 and 5.');
        return;
      }
      if (!Number.isInteger(qScaleMax) || qScaleMax < 2 || qScaleMax > 10 || qScaleMin >= qScaleMax) {
        setQuestionEditorError('Maximum scale value must be greater than minimum (up to 10).');
        return;
      }
      if (qScaleMinLabel.trim().length > 80 || qScaleMaxLabel.trim().length > 80) {
        setQuestionEditorError('Endpoint labels must be 80 characters or fewer.');
        return;
      }
      questionItem.scaleMin = qScaleMin;
      questionItem.scaleMax = qScaleMax;
      if (qScaleMinLabel.trim()) questionItem.scaleMinLabel = qScaleMinLabel.trim();
      if (qScaleMaxLabel.trim()) questionItem.scaleMaxLabel = qScaleMaxLabel.trim();
    }

    if (qType === 'rating') {
      if (!Number.isInteger(qRatingMax) || qRatingMax < 3 || qRatingMax > 10) {
        setQuestionEditorError('Star rating maximum must be between 3 and 10.');
        return;
      }
      questionItem.ratingMax = qRatingMax;
    }

    setDraftSettings((prev) => {
      const updated = editingQuestionId
        ? prev.customQuestions.map((q) => (q.id === editingQuestionId ? questionItem : q))
        : [...prev.customQuestions, questionItem];
      return { ...prev, customQuestions: updated };
    });

    setIsDirty(true);
    resetQuestionComposer();
  };

  const handleMoveQuestion = (index: number, direction: 'up' | 'down') => {
    const target = direction === 'up' ? index - 1 : index + 1;
    if (target < 0 || target >= draftSettings.customQuestions.length) return;

    setDraftSettings((prev) => {
      const next = [...prev.customQuestions];
      const temp = next[index];
      next[index] = next[target];
      next[target] = temp;
      return { ...prev, customQuestions: next };
    });
    setIsDirty(true);
  };

  const handleRemoveQuestion = (id: string) => {
    setDraftSettings((prev) => ({
      ...prev,
      customQuestions: prev.customQuestions.filter((q) => q.id !== id),
    }));
    if (editingQuestionId === id) {
      resetQuestionComposer();
    }
    setIsDirty(true);
  };

  const resolveDraftClosesAt = (
    dateStr: string,
    timeStr: string
  ): { ok: boolean; closesAt: string | null; error?: string } => {
    const cleanDate = dateStr.trim();
    const cleanTime = timeStr.trim();
    if (!cleanDate && !cleanTime) {
      return { ok: true, closesAt: null };
    }
    if (!cleanDate || !cleanTime) {
      return {
        ok: false,
        closesAt: null,
        error:
          'Provide both a closing date and time (Africa/Lagos), or click Clear Deadline.',
      };
    }
    const utcIso = lagosDateTimeToUtcIso(cleanDate, cleanTime);
    if (!utcIso) {
      return {
        ok: false,
        closesAt: null,
        error: 'Enter a valid EOI Closing Date & Time (HH:MM in Africa/Lagos).',
      };
    }
    return { ok: true, closesAt: utcIso };
  };

  const handleClearDraftDeadline = () => {
    setDeadlineDateInput('');
    setDeadlineTimeInput('');
    setDeadlineError(null);
    setDraftSettings((prev) => ({
      ...prev,
      closesAt: null,
    }));
    setIsDirty(true);
  };

  const handleSaveConfiguration = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!draftSettings.competitionId || isSavingConfig) return;

    setDeadlineError(null);
    const resolved = resolveDraftClosesAt(deadlineDateInput, deadlineTimeInput);
    if (!resolved.ok) {
      setDeadlineError(resolved.error || 'Invalid EOI Closing Date & Time.');
      onNotify('error', resolved.error || 'Invalid EOI Closing Date & Time.');
      return;
    }

    if (
      draftSettings.isOpen &&
      resolved.closesAt &&
      isEoiDeadlineExpired(resolved.closesAt)
    ) {
      const msg =
        'This EOI deadline has passed. To reopen or keep this form open, set a new future EOI Closing Date & Time (Africa/Lagos) or click "Clear Deadline" first.';
      setDeadlineError(msg);
      onNotify('error', msg);
      return;
    }

    const payloadToSave: AdminInterestSettings = {
      ...draftSettings,
      closesAt: resolved.closesAt,
    };

    setIsSavingConfig(true);
    const client = await getSupabaseClient();
    if (!client) {
      onNotify('error', 'Supabase session unavailable.');
      setIsSavingConfig(false);
      return;
    }

    const res = await upsertAdminInterestSettings(client, payloadToSave);
    setIsSavingConfig(false);

    if (!res.success || !res.data) {
      if (
        res.error?.toLowerCase().includes('deadline') ||
        res.error?.toLowerCase().includes('closes_at')
      ) {
        setDeadlineError(res.error);
      }
      onNotify('error', res.error || 'Failed to save interest form settings.');
      return;
    }

    setSettingsMap((prev) => ({
      ...prev,
      [res.data!.competitionId]: res.data!,
    }));
    setIsDirty(false);
    onSettingsChanged?.();
    onNotify(
      'success',
      `Saved Expression of Interest settings for "${selectedCompetition?.abbreviation || draftSettings.competitionId}".`
    );
  };

  const handleQuickToggleOpen = async (competitionId: string, nextOpen: boolean) => {
    if (togglingCompId) return;

    const existing = settingsMap[competitionId];
    if (
      nextOpen &&
      existing?.closesAt &&
      isEoiDeadlineExpired(existing.closesAt, Date.now())
    ) {
      setReopenExpiredError(null);
      setReopenTargetCompId(competitionId);
      return;
    }

    setTogglingCompId(competitionId);

    const client = await getSupabaseClient();
    if (!client) {
      onNotify('error', 'Supabase session unavailable.');
      setTogglingCompId(null);
      return;
    }

    const res = await toggleInterestFormStatus(
      client,
      competitionId,
      nextOpen,
      existing
    );
    setTogglingCompId(null);

    if (!res.success || !res.data) {
      onNotify('error', res.error || 'Failed to update form status.');
      return;
    }

    setSettingsMap((prev) => ({
      ...prev,
      [competitionId]: res.data!,
    }));
    if (draftSettings.competitionId === competitionId) {
      setDraftSettings((prev) => ({
        ...prev,
        isOpen: res.data!.isOpen,
        closesAt: res.data!.closesAt ?? null,
      }));
    }
    onSettingsChanged?.();

    onNotify(
      'success',
      `${competitionNameLookup[competitionId] || competitionId} submissions ${
        nextOpen ? 'opened' : 'closed'
      }.`
    );
  };

  const executeReopenWithDeadlineChange = async (nextClosesAt: string | null) => {
    if (!reopenTargetCompId || isReopeningExpired) return;
    setIsReopeningExpired(true);
    setReopenExpiredError(null);

    try {
      const client = await getSupabaseClient();
      if (!client) {
        const msg = 'Supabase session unavailable.';
        setReopenExpiredError(msg);
        onNotify('error', msg);
        return;
      }

      const targetId = reopenTargetCompId;
      const existing = settingsMap[targetId];
      const res = await toggleInterestFormStatus(
        client,
        targetId,
        true,
        existing,
        nextClosesAt
      );

      if (!res.success || !res.data) {
        const msg = res.error || 'Failed to reopen EOI form.';
        setReopenExpiredError(msg);
        onNotify('error', msg);
        return;
      }

      setSettingsMap((prev) => ({
        ...prev,
        [targetId]: res.data!,
      }));

      if (draftSettings.competitionId === targetId) {
        const parts = utcIsoToLagosInputParts(res.data!.closesAt);
        setDeadlineDateInput(parts.date);
        setDeadlineTimeInput(parts.time);
        setDeadlineError(null);
        setDraftSettings((prev) => ({
          ...prev,
          isOpen: res.data!.isOpen,
          closesAt: res.data!.closesAt ?? null,
        }));
      }

      setReopenTargetCompId(null);
      setReopenExpiredError(null);
      onSettingsChanged?.();

      onNotify(
        'success',
        nextClosesAt
          ? `${competitionNameLookup[targetId] || targetId} reopened with new deadline (${formatLagosDeadlineDisplay(nextClosesAt)}).`
          : `${competitionNameLookup[targetId] || targetId} deadline cleared and EOI reopened.`
      );
    } finally {
      setIsReopeningExpired(false);
    }
  };

  const handleSecureFileDownload = async (
    submissionId: string,
    fileRef: InterestUploadedFileRef
  ) => {
    const downloadKey = `${submissionId}:${fileRef.uploadId || fileRef.originalFilename}`;
    setDownloadingFileKey(downloadKey);

    try {
      const client = await getSupabaseClient();
      if (!client) {
        onNotify('error', 'Supabase session unavailable.');
        return;
      }

      const res = await fetchAdminSignedDownloadUrl(client, {
        uploadId: fileRef.uploadId,
        storagePath: fileRef.storagePath,
        submissionId,
      });

      if (!res.success || !res.signedUrl) {
        onNotify('error', res.error || 'Could not generate secure download link.');
        return;
      }

      const anchor = document.createElement('a');
      anchor.href = res.signedUrl;
      anchor.download = fileRef.originalFilename || res.filename || 'document';
      anchor.rel = 'noopener noreferrer';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
    } finally {
      setDownloadingFileKey(null);
    }
  };

  const handleCleanupAbandonedUploads = async () => {
    if (isCleaningUploads) return;
    setIsCleaningUploads(true);

    try {
      const client = await getSupabaseClient();
      if (!client) {
        onNotify('error', 'Supabase session unavailable.');
        return;
      }

      const res = await cleanupAdminPendingUploads(client, 24);
      if (!res.success) {
        onNotify('error', res.error || 'Cleanup failed.');
        return;
      }

      onNotify(
        'success',
        `Cleanup complete: removed ${res.cleanedCount ?? 0} abandoned pending file(s) older than 24 hours.`
      );
    } finally {
      setIsCleaningUploads(false);
    }
  };

  const countSubmissionAttachedFiles = useCallback(
    (sub: InterestSubmissionRecord | null): number => {
      if (!sub || !sub.answers) return 0;
      let count = 0;
      Object.values(sub.answers).forEach((val) => {
        if (isFileUploadAnswerArray(val)) {
          count += val.length;
        }
      });
      return count;
    },
    []
  );

  const handleOpenDeleteSubmission = (sub: InterestSubmissionRecord) => {
    setDeleteSubmissionError(null);
    setDeleteTargetSubmission(sub);
  };

  const handleCloseDeleteSubmission = () => {
    if (isDeletingSubmission) return;
    setDeleteTargetSubmission(null);
    setDeleteSubmissionError(null);
  };

  const handleConfirmDeleteSubmission = async (submissionId: string) => {
    if (isDeletingSubmission) return;
    setIsDeletingSubmission(true);
    setDeleteSubmissionError(null);

    try {
      const client = await getSupabaseClient();
      if (!client) {
        const msg = 'Supabase session unavailable. Please refresh and sign in again.';
        setDeleteSubmissionError(msg);
        onNotify('error', msg);
        return;
      }

      const res = await deleteAdminInterestSubmission(client, submissionId);
      if (!res.success) {
        const errMsg = res.error || 'Failed to delete Expression of Interest submission.';
        setDeleteSubmissionError(errMsg);
        onNotify('error', errMsg);
        return;
      }

      const deletedName = deleteTargetSubmission?.fullName || 'Student';
      const deletedFiles = res.deletedStorageFilesCount ?? 0;

      setSubmissions((prev) => prev.filter((item) => item.id !== submissionId));
      setDeleteTargetSubmission(null);
      setDeleteSubmissionError(null);

      onNotify(
        'success',
        deletedFiles > 0
          ? `Deleted ${deletedName}'s EOI submission and ${deletedFiles} associated uploaded ${
              deletedFiles === 1 ? 'document' : 'documents'
            }.`
          : `Deleted ${deletedName}'s EOI submission.`
      );
      onSubmissionDeleted?.();
    } finally {
      setIsDeletingSubmission(false);
    }
  };

  const handleExportCsv = (targetCompId?: string) => {
    const rows =
      targetCompId && targetCompId !== 'ALL'
        ? filteredSubmissions.filter((s) => s.competitionId === targetCompId)
        : filteredSubmissions;

    if (rows.length === 0) {
      onNotify('error', 'No submissions available to export.');
      return;
    }

    const questionMap = new Map<string, InterestQuestion>();
    const compIds = Array.from(new Set(rows.map((r) => r.competitionId)));
    compIds.forEach((cid) => {
      (settingsMap[cid]?.customQuestions || []).forEach((q) => {
        if (!questionMap.has(q.id)) questionMap.set(q.id, q);
      });
    });

    const csvContent = buildSubmissionsCsv(
      rows,
      Array.from(questionMap.values()),
      competitionNameLookup
    );

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const slug =
      targetCompId && targetCompId !== 'ALL' ? targetCompId : 'all-competitions';
    link.download = `interest-submissions-${slug}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    onNotify('success', `Exported ${rows.length} submission(s) to CSV.`);
  };

  const formatTimestamp = (iso: string) => {
    if (!iso) return 'Recent';
    const d = new Date(iso);
    const datePart = formatDateDdmmyyyy(iso, '');
    if (!isNaN(d.getTime()) && datePart) {
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      return `${datePart} • ${hh}:${mm}`;
    }
    return iso;
  };

  const renderAdminAnswerValue = (
    submissionId: string,
    qId: string,
    rawVal: unknown,
    question?: InterestQuestion
  ) => {
    if (isFileUploadAnswerArray(rawVal)) {
      return (
        <div className="space-y-1.5 pt-0.5">
          {rawVal.map((fileRef, idx) => {
            const dlKey = `${submissionId}:${fileRef.uploadId || fileRef.originalFilename}`;
            const isDownloading = downloadingFileKey === dlKey;
            return (
              <div
                key={fileRef.uploadId || `${qId}-f-${idx}`}
                className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-50 dark:bg-ink-inset border border-slate-200 dark:border-slate-700"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="w-3.5 h-3.5 text-brand-primary dark:text-blue-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {fileRef.originalFilename}
                    </p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">
                      {formatBytesCompact(fileRef.fileSizeBytes)} • {fileRef.mimeType}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isDownloading}
                  onClick={() => handleSecureFileDownload(submissionId, fileRef)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-brand-primary dark:bg-blue-500 hover:bg-brand-secondary dark:hover:bg-blue-400 text-white dark:text-slate-950 text-[11px] font-bold cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {isDownloading ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Download className="w-3 h-3 text-brand-gold" />
                  )}
                  <span>{isDownloading ? 'Preparing...' : 'Download'}</span>
                </button>
              </div>
            );
          })}
        </div>
      );
    }

    if (Array.isArray(rawVal)) {
      return (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {rawVal.map((item, idx) => (
            <span
              key={`${qId}-arr-${idx}`}
              className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800/70 text-brand-primary dark:text-blue-300 text-[11px] font-semibold"
            >
              {String(item)}
            </span>
          ))}
        </div>
      );
    }

    if (question?.type === 'rating' && typeof rawVal === 'number') {
      const max = question.ratingMax || 5;
      return (
        <div className="flex items-center gap-1.5 pt-0.5">
          <div className="flex items-center gap-0.5">
            {Array.from({ length: max }, (_, idx) => (
              <Star
                key={idx}
                className={`w-3.5 h-3.5 ${
                  idx + 1 <= rawVal
                    ? 'text-amber-500 fill-amber-400'
                    : 'text-slate-300 dark:text-slate-600'
                }`}
              />
            ))}
          </div>
          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
            {rawVal} / {max}
          </span>
        </div>
      );
    }

    return (
      <p className="text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
        {formatInterestAnswerText(rawVal, question)}
      </p>
    );
  };

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* Header Card */}
      <div className="bg-white dark:bg-ink-raised rounded-2xl border border-slate-200 dark:border-slate-700/80 p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-extrabold text-brand-primary dark:text-white tracking-tight">
              Expressions of Interest
            </h2>
            <span className="px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/50 text-brand-primary dark:text-blue-300 font-bold text-xs border border-blue-200 dark:border-blue-800/70">
              {submissions.length} Submissions
            </span>
            <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 font-bold text-xs border border-emerald-200 dark:border-emerald-800/70">
              {openFormsCount} Open Forms
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Build custom Google Forms-style questionnaires, manage private student uploads, and review submissions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
          <button
            onClick={loadData}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-slate-100 dark:bg-ink-inset hover:bg-slate-200 dark:hover:bg-ink-hover text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-brand-primary dark:text-blue-400' : ''}`} />
            <span>Refresh</span>
          </button>

          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-ink-inset p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => setSubTab('submissions')}
              className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-all ${
                subTab === 'submissions'
                  ? 'bg-brand-primary dark:bg-blue-500 text-white dark:text-slate-950 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Submissions ({submissions.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('configure')}
              className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-all ${
                subTab === 'configure'
                  ? 'bg-brand-primary dark:bg-blue-500 text-white dark:text-slate-950 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Configure Form</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('preview')}
              className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-all ${
                subTab === 'preview'
                  ? 'bg-brand-primary dark:bg-blue-500 text-white dark:text-slate-950 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Preview Form</span>
            </button>
          </div>
        </div>
      </div>

      {/* Pending SQL Migration Banner */}
      {schemaPending && (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800/70 text-amber-950 dark:text-amber-200 text-xs flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h3 className="font-bold text-sm">Database Migration Pending</h3>
            <p className="leading-relaxed">
              The Expression of Interest tables have not been initialized in Supabase yet. Execute the SQL migration script in your Supabase SQL Editor, then click <strong>Refresh</strong>.
            </p>
          </div>
        </div>
      )}

      {/* Error Banner */}
      {fetchError && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 text-rose-900 dark:text-rose-200 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            <span>
              <strong>Error loading Expression of Interest data:</strong> {fetchError}
            </span>
          </div>
          <button
            onClick={loadData}
            className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-TAB 1: SUBMISSIONS INBOX (GROUPED BY COMPETITION)             */}
      {/* ================================================================= */}
      {subTab === 'submissions' && (
        <div className="space-y-5 animate-fadeIn">
          {/* Competition Counts Summary Strip */}
          {competitions.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {competitions.map((comp) => {
                const count = submissionCountsByCompetition[comp.id] || 0;
                const compSetting = settingsMap[comp.id];
                const effectiveOpen = isEffectiveEoiOpen(
                  Boolean(compSetting?.isOpen),
                  compSetting?.closesAt,
                  nowMs
                );
                const deadlineExpired =
                  Boolean(compSetting?.closesAt) &&
                  isEoiDeadlineExpired(compSetting?.closesAt, nowMs);
                const lagosDeadline = compSetting?.closesAt
                  ? formatLagosDeadlineDisplay(compSetting.closesAt)
                  : '';
                const isSelectedFilter = submissionsCompFilter === comp.id;

                return (
                  <div
                    key={comp.id}
                    className={`bg-white dark:bg-ink-raised rounded-xl border p-4 shadow-xs transition-all flex flex-col justify-between gap-3 ${
                      isSelectedFilter
                        ? 'border-brand-primary dark:border-blue-500 ring-2 ring-brand-primary/10 dark:ring-blue-500/20'
                        : 'border-slate-200 dark:border-slate-700/80'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setSubmissionsCompFilter(isSelectedFilter ? 'ALL' : comp.id)
                        }
                        className="text-left cursor-pointer group"
                      >
                        <span className="font-mono text-[11px] font-bold text-brand-primary dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 px-2 py-0.5 rounded border border-blue-100 dark:border-blue-800/70">
                          {comp.abbreviation || 'COMP'}
                        </span>
                        <h3 className="text-xs font-extrabold text-slate-900 dark:text-white mt-1.5 line-clamp-1 group-hover:text-brand-primary dark:group-hover:text-blue-300">
                          {comp.name}
                        </h3>
                      </button>

                      <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            comp.is_published
                              ? 'bg-blue-50 dark:bg-blue-950/50 text-brand-primary dark:text-blue-300 border-blue-200 dark:border-blue-800/70'
                              : 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/70'
                          }`}
                        >
                          {comp.is_published ? (
                            <Globe className="w-2.5 h-2.5" />
                          ) : (
                            <EyeOff className="w-2.5 h-2.5" />
                          )}
                          <span>{comp.is_published ? 'Published' : 'Draft'}</span>
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            effectiveOpen
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70'
                              : deadlineExpired
                              ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800/70'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {effectiveOpen
                            ? 'Open'
                            : deadlineExpired
                            ? 'Deadline Passed'
                            : 'Closed'}
                        </span>
                      </div>
                    </div>

                    {lagosDeadline && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                        <CalendarClock className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                        <span className="truncate">
                          {deadlineExpired ? 'Closed: ' : 'Closes: '}
                          <span className="font-mono text-slate-700 dark:text-slate-200">{lagosDeadline}</span>
                        </span>
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-700/80 text-xs">
                      <span className="font-extrabold text-brand-primary dark:text-blue-300">
                        {count} {count === 1 ? 'submission' : 'submissions'}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={schemaPending || togglingCompId === comp.id}
                          onClick={() => handleQuickToggleOpen(comp.id, !effectiveOpen)}
                          className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-brand-primary dark:hover:text-blue-300 hover:underline cursor-pointer disabled:opacity-40"
                        >
                          {togglingCompId === comp.id
                            ? 'Updating...'
                            : effectiveOpen
                            ? 'Close'
                            : deadlineExpired
                            ? 'Reopen'
                            : 'Open'}
                        </button>
                        <span className="text-slate-300 dark:text-slate-600">•</span>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCompetitionId(comp.id);
                            setSubTab('configure');
                          }}
                          className="text-[11px] font-bold text-brand-primary dark:text-blue-400 hover:underline cursor-pointer"
                        >
                          Configure
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Filter, Search, and CSV Export Bar */}
          <div className="bg-white dark:bg-ink-raised rounded-2xl border border-slate-200 dark:border-slate-700/80 p-4 shadow-xs space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-5 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by student name, email, phone, filename, or answer..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50/50 dark:bg-ink-sunken hover:bg-white dark:hover:bg-ink-sunken dark:text-slate-100 dark:placeholder:text-slate-500 text-xs focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-400"
                />
              </div>

              <div className="md:col-span-3">
                <select
                  value={submissionsCompFilter}
                  onChange={(e) => setSubmissionsCompFilter(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50/50 dark:bg-ink-sunken hover:bg-white dark:hover:bg-ink-sunken text-xs font-semibold text-slate-700 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-400"
                >
                  <option value="ALL">All Competitions ({submissions.length})</option>
                  {competitions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.abbreviation ? `[${c.abbreviation}] ` : ''}
                      {c.name} ({submissionCountsByCompetition[c.id] || 0})
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <select
                  value={levelFilter}
                  onChange={(e) => setLevelFilter(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50/50 dark:bg-ink-sunken hover:bg-white dark:hover:bg-ink-sunken text-xs font-semibold text-slate-700 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-400"
                >
                  <option value="ALL">All Levels</option>
                  {ACADEMIC_LEVEL_OPTIONS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2 flex justify-end">
                <button
                  type="button"
                  disabled={filteredSubmissions.length === 0}
                  onClick={() => handleExportCsv(submissionsCompFilter)}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-700/80">
              <span>
                Showing <strong className="text-slate-800 dark:text-slate-200">{filteredSubmissions.length}</strong> of{' '}
                <strong className="text-slate-800 dark:text-slate-200">{submissions.length}</strong> total submissions
              </span>
              <div className="flex items-center gap-3">
                {(searchQuery || submissionsCompFilter !== 'ALL' || levelFilter !== 'ALL') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSubmissionsCompFilter('ALL');
                      setLevelFilter('ALL');
                    }}
                    className="text-blue-700 dark:text-blue-400 font-semibold hover:underline cursor-pointer"
                  >
                    Reset Filters
                  </button>
                )}
                <button
                  type="button"
                  disabled={isCleaningUploads || schemaPending}
                  onClick={handleCleanupAbandonedUploads}
                  className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-brand-primary dark:hover:text-blue-300 font-semibold cursor-pointer disabled:opacity-40"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>{isCleaningUploads ? 'Cleaning...' : 'Clean Up Abandoned Uploads'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Submissions Grouped by Competition */}
          {isLoading ? (
            <div className="bg-white dark:bg-ink-raised rounded-2xl border border-slate-200 dark:border-slate-700/80 p-12 text-center space-y-3">
              <Loader2 className="w-6 h-6 animate-spin text-brand-primary dark:text-blue-400 mx-auto" />
              <p className="text-xs text-slate-500 dark:text-slate-400">Loading student submissions...</p>
            </div>
          ) : groupedSubmissions.length === 0 ? (
            <div className="bg-white dark:bg-ink-raised rounded-2xl border border-slate-200 dark:border-slate-700/80 p-12 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-ink-inset flex items-center justify-center mx-auto text-slate-400">
                <MessageSquarePlus className="w-6 h-6" />
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  {submissions.length === 0
                    ? 'No Expressions of Interest Yet'
                    : 'No Matching Submissions'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {submissions.length === 0
                    ? 'Once you open a competition interest form and students submit their interest, responses will appear here grouped by competition.'
                    : 'Try clearing your search query or adjusting your competition/level filters.'}
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {groupedSubmissions.map((group) => {
                const compSettings = settingsMap[group.competitionId];
                const questions = compSettings?.customQuestions || [];
                const questionLookup: Record<string, InterestQuestion> = {};
                questions.forEach((q) => {
                  questionLookup[q.id] = q;
                });

                return (
                  <div
                    key={group.competitionId}
                    className="bg-white dark:bg-ink-raised rounded-2xl border border-slate-200 dark:border-slate-700/80 overflow-hidden shadow-xs"
                  >
                    {/* Competition Group Header */}
                    <div className="p-4 sm:p-5 bg-slate-50 dark:bg-ink-inset border-b border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-brand-primary dark:bg-blue-500 text-white dark:text-slate-950">
                            {group.competition?.abbreviation || 'COMP'}
                          </span>
                          <h3 className="text-sm font-extrabold text-brand-primary dark:text-white">
                            {group.competition?.name || group.competitionId}
                          </h3>
                          {group.competition && (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                group.competition.is_published
                                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70'
                                  : 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/70'
                              }`}
                            >
                              {group.competition.is_published ? (
                                <Globe className="w-2.5 h-2.5" />
                              ) : (
                                <EyeOff className="w-2.5 h-2.5" />
                              )}
                              <span>{group.competition.is_published ? 'Published' : 'Draft'}</span>
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/50 text-brand-primary dark:text-blue-300 font-bold text-[11px] border border-blue-200 dark:border-blue-800/70">
                            {group.items.length}{' '}
                            {group.items.length === 1 ? 'student' : 'students'}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-start sm:self-auto">
                        <button
                          type="button"
                          onClick={() => handleExportCsv(group.competitionId)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-ink-raised border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-ink-hover text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>CSV</span>
                        </button>
                        {(() => {
                          const groupEffectiveOpen = isEffectiveEoiOpen(
                            Boolean(compSettings?.isOpen),
                            compSettings?.closesAt,
                            nowMs
                          );
                          return (
                            <button
                              type="button"
                              disabled={togglingCompId === group.competitionId}
                              onClick={() =>
                                handleQuickToggleOpen(
                                  group.competitionId,
                                  !groupEffectiveOpen
                                )
                              }
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                                groupEffectiveOpen
                                  ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800/70 text-rose-800 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50'
                                  : 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800/70 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50'
                              }`}
                            >
                              {groupEffectiveOpen ? (
                                <>
                                  <Lock className="w-3.5 h-3.5" />
                                  <span>Close Form</span>
                                </>
                              ) : (
                                <>
                                  <Unlock className="w-3.5 h-3.5" />
                                  <span>Reopen Form</span>
                                </>
                              )}
                            </button>
                          );
                        })()}
                      </div>
                    </div>

                    {/* Student Submissions Rows */}
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {group.items.map((sub) => {
                        const answerEntries = Object.entries(sub.answers || {}).filter(
                          ([, val]) => {
                            if (Array.isArray(val)) return val.length > 0;
                            if (typeof val === 'number') return true;
                            return String(val ?? '').trim().length > 0;
                          }
                        );

                        return (
                          <div key={sub.id} className="p-4 sm:p-5 space-y-3 hover:bg-slate-50/50 dark:hover:bg-ink-inset transition-colors">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                                  {sub.fullName}
                                </span>
                                <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-300 border border-amber-200 dark:border-amber-800/70 text-[11px] font-bold">
                                  {sub.level}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-2.5">
                                <span className="text-[11px] font-mono text-slate-400 dark:text-slate-400">
                                  {formatTimestamp(sub.submittedAt)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleOpenDeleteSubmission(sub)}
                                  disabled={isDeletingSubmission && deleteTargetSubmission?.id === sub.id}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/70 text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                  title={`Delete submission from ${sub.fullName}`}
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>Delete Submission</span>
                                </button>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-600 dark:text-slate-300">
                              <div>
                                <span className="text-slate-400 font-semibold">Email: </span>
                                <span className="font-mono text-slate-800 dark:text-slate-100">{sub.email}</span>
                              </div>
                              <div>
                                <span className="text-slate-400 font-semibold">Phone: </span>
                                <span className="font-mono text-slate-800 dark:text-slate-100">{sub.phoneNumber}</span>
                              </div>
                            </div>

                            {/* Competition-Specific Answers */}
                            {answerEntries.length > 0 && (
                              <div className="bg-slate-50 dark:bg-ink-inset rounded-xl border border-slate-200/80 dark:border-slate-700 p-3 space-y-2">
                                <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                  Question Responses
                                </span>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                  {answerEntries.map(([qId, ansVal]) => {
                                    const qMeta = questionLookup[qId];
                                    return (
                                      <div
                                        key={qId}
                                        className="bg-white dark:bg-ink-sunken rounded-lg border border-slate-200/80 dark:border-slate-700 p-2.5 text-xs space-y-1"
                                      >
                                        <span className="block text-[11px] font-bold text-brand-primary dark:text-blue-300">
                                          {qMeta?.label || `Question (${qId})`}
                                        </span>
                                        {renderAdminAnswerValue(sub.id, qId, ansVal, qMeta)}
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-TAB 2 & 3: CONFIGURE FORM / PREVIEW STUDENT FORM              */}
      {/* ================================================================= */}
      {(subTab === 'configure' || subTab === 'preview') && (
        <div className="space-y-5 animate-fadeIn">
          {/* Competition Selector */}
          <div className="bg-white dark:bg-ink-raised rounded-2xl border border-slate-200 dark:border-slate-700/80 p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex-1 space-y-1">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Select Competition to Configure
              </label>
              <select
                value={selectedCompetitionId}
                onChange={(e) => setSelectedCompetitionId(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50/50 dark:bg-ink-sunken hover:bg-white dark:hover:bg-ink-sunken text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-400"
              >
                {competitions.length === 0 ? (
                  <option value="">No competitions available</option>
                ) : (
                  competitions.map((comp) => {
                    const compSetting = settingsMap[comp.id];
                    const effectiveOpen = isEffectiveEoiOpen(
                      Boolean(compSetting?.isOpen),
                      compSetting?.closesAt,
                      nowMs
                    );
                    const deadlineExpired =
                      Boolean(compSetting?.closesAt) &&
                      isEoiDeadlineExpired(compSetting?.closesAt, nowMs);
                    return (
                      <option key={comp.id} value={comp.id}>
                        {comp.abbreviation ? `[${comp.abbreviation}] ` : ''}
                        {comp.name} [{comp.is_published ? 'Published' : 'Draft'}] (
                        {effectiveOpen
                          ? 'Open'
                          : deadlineExpired
                          ? 'Deadline Passed'
                          : 'Closed'}
                        )
                      </option>
                    );
                  })
                )}
              </select>
            </div>

            {isDirty && (
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 px-3 py-2 rounded-xl border border-amber-200 dark:border-amber-800/70 shrink-0">
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                <span>Unsaved changes</span>
              </div>
            )}
          </div>

          {subTab === 'preview' ? (
            selectedCompetition ? (
              (() => {
                const draftResolved = resolveDraftClosesAt(
                  deadlineDateInput,
                  deadlineTimeInput
                );
                const previewClosesAt = draftResolved.ok
                  ? draftResolved.closesAt
                  : draftSettings.closesAt ?? null;
                const previewEffectiveOpen = isEffectiveEoiOpen(
                  draftSettings.isOpen,
                  previewClosesAt,
                  nowMs
                );
                const previewClosedReason = getEoiClosedReason(
                  draftSettings.isOpen,
                  previewClosesAt,
                  nowMs
                );

                return (
                  <div className="space-y-3">
                    <div className="p-3 rounded-xl bg-slate-100 dark:bg-ink-inset border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Previewing live draft configuration for{' '}
                        <strong className="text-slate-900 dark:text-white">{selectedCompetition.name}</strong> (
                        <strong>
                          {previewEffectiveOpen
                            ? 'Open'
                            : previewClosedReason === 'DEADLINE_EXPIRED'
                            ? 'Closed (Deadline Passed)'
                            : 'Closed'}
                        </strong>
                        ).
                      </span>
                      <button
                        type="button"
                        onClick={() => setSubTab('configure')}
                        className="font-bold text-brand-primary dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        &larr; Back to Form Builder
                      </button>
                    </div>

                    <ExpressionOfInterestSection
                      competitionId={selectedCompetition.id}
                      competitionName={selectedCompetition.name}
                      competitionAbbreviation={selectedCompetition.abbreviation || undefined}
                      previewSettings={{
                        ...draftSettings,
                        isOpen: previewEffectiveOpen,
                        closesAt: previewClosesAt,
                        closedReason: previewClosedReason,
                      }}
                    />
                  </div>
                );
              })()
            ) : null
          ) : (
            /* GOOGLE FORMS-STYLE BUILDER */
            <form onSubmit={handleSaveConfiguration} className="space-y-5">
              {/* Availability & WhatsApp Settings */}
              <div className="bg-white dark:bg-ink-raised rounded-2xl border border-slate-200 dark:border-slate-700/80 p-5 sm:p-6 shadow-xs space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-700/80">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-extrabold text-brand-primary dark:text-white">
                        1. Form Availability &amp; WhatsApp Invitation Link
                      </h3>
                      {selectedCompetition && (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            selectedCompetition.is_published
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70'
                              : 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/70'
                          }`}
                        >
                          {selectedCompetition.is_published ? (
                            <Globe className="w-2.5 h-2.5" />
                          ) : (
                            <EyeOff className="w-2.5 h-2.5" />
                          )}
                          <span>
                            {selectedCompetition.is_published
                              ? 'Published Competition'
                              : 'Unpublished Draft'}
                          </span>
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Control manual open/closed state, schedule an automatic Nigeria-time closing deadline, and provide the post-submission WhatsApp invite link.
                    </p>
                  </div>

                  {/* Open / Closed Switch */}
                  <label className="inline-flex items-center gap-3 cursor-pointer bg-slate-50 dark:bg-ink-inset px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 shrink-0">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      {draftSettings.isOpen ? 'Accepting Submissions' : 'Form Closed'}
                    </span>
                    <div className="relative inline-flex items-center">
                      <input
                        type="checkbox"
                        checked={draftSettings.isOpen}
                        onChange={(e) => {
                          const nextChecked = e.target.checked;
                          const resolved = resolveDraftClosesAt(
                            deadlineDateInput,
                            deadlineTimeInput
                          );
                          if (
                            nextChecked &&
                            resolved.ok &&
                            resolved.closesAt &&
                            isEoiDeadlineExpired(resolved.closesAt, Date.now())
                          ) {
                            setDeadlineError(
                              'This EOI Closing Date & Time has passed. Set a new future deadline in Nigeria time or click "Clear Deadline" before reopening.'
                            );
                          } else if (!nextChecked) {
                            setDeadlineError(null);
                          }
                          setDraftSettings((prev) => ({
                            ...prev,
                            isOpen: nextChecked,
                          }));
                          setIsDirty(true);
                        }}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-slate-300 dark:bg-slate-700 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600" />
                    </div>
                  </label>
                </div>

                {selectedCompetition && !selectedCompetition.is_published && draftSettings.isOpen && (
                  <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-amber-900 dark:text-amber-200 text-xs flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div className="space-y-0.5 leading-relaxed">
                      <p className="font-bold">
                        Competition is currently an unpublished Draft
                      </p>
                      <p>
                        Your EOI configuration and Open status are preserved independently, but students cannot view this competition or submit interest until the competition is Published.
                      </p>
                    </div>
                  </div>
                )}

                {/* Scheduled EOI Closing Date & Time (Africa/Lagos, UTC+1) */}
                {(() => {
                  const savedClosesAt = settingsMap[draftSettings.competitionId]?.closesAt ?? null;
                  const savedDisplay = formatLagosDeadlineDisplay(savedClosesAt);
                  const draftResolved = resolveDraftClosesAt(
                    deadlineDateInput,
                    deadlineTimeInput
                  );
                  const activePreviewIso = draftResolved.ok ? draftResolved.closesAt : null;
                  const activePreviewDisplay = formatLagosDeadlineDisplay(activePreviewIso);
                  const activePreviewExpired =
                    Boolean(activePreviewIso) && isEoiDeadlineExpired(activePreviewIso, nowMs);

                  return (
                    <div className="p-4 rounded-xl bg-slate-50/80 dark:bg-ink-inset border border-slate-200 dark:border-slate-700 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <CalendarClock className="w-4 h-4 text-brand-primary dark:text-blue-400 shrink-0" />
                          <label
                            htmlFor="eoi-closing-date-input"
                            className="text-xs font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wide"
                          >
                            EOI Closing Date &amp; Time
                          </label>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/50 text-brand-primary dark:text-blue-300 border border-blue-200 dark:border-blue-800/70">
                            Nigeria Time (Africa/Lagos, UTC+1)
                          </span>
                        </div>

                        {(deadlineDateInput || deadlineTimeInput || savedClosesAt) && (
                          <button
                            type="button"
                            onClick={handleClearDraftDeadline}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-ink-sunken hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/70 text-[11px] font-bold transition-colors cursor-pointer self-start sm:self-auto"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Clear Deadline</span>
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label
                            htmlFor="eoi-closing-date-input"
                            className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                          >
                            Closing Date (Africa/Lagos)
                          </label>
                          <input
                            id="eoi-closing-date-input"
                            type="date"
                            value={deadlineDateInput}
                            onChange={(e) => {
                              const nextDate = e.target.value;
                              setDeadlineDateInput(nextDate);
                              if (nextDate && !deadlineTimeInput) {
                                setDeadlineTimeInput('23:59');
                              }
                              if (!nextDate) {
                                setDeadlineTimeInput('');
                              }
                              setDeadlineError(null);
                              const nextIso = nextDate
                                ? lagosDateTimeToUtcIso(
                                    nextDate,
                                    deadlineTimeInput || '23:59'
                                  )
                                : null;
                              setDraftSettings((prev) => ({
                                ...prev,
                                closesAt: nextIso,
                              }));
                              setIsDirty(true);
                            }}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-ink-sunken dark:text-slate-100 dark:[color-scheme:dark] focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-400 text-xs"
                          />
                        </div>

                        <div className="space-y-1">
                          <label
                            htmlFor="eoi-closing-time-input"
                            className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                          >
                            Closing Time (24h WAT)
                          </label>
                          <input
                            id="eoi-closing-time-input"
                            type="time"
                            value={deadlineTimeInput}
                            onChange={(e) => {
                              const nextTime = e.target.value;
                              setDeadlineTimeInput(nextTime);
                              setDeadlineError(null);
                              const nextIso =
                                deadlineDateInput && nextTime
                                  ? lagosDateTimeToUtcIso(deadlineDateInput, nextTime)
                                  : null;
                              setDraftSettings((prev) => ({
                                ...prev,
                                closesAt: nextIso,
                              }));
                              setIsDirty(true);
                            }}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-ink-sunken dark:text-slate-100 dark:[color-scheme:dark] focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-400 text-xs"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="text-slate-600 dark:text-slate-300">
                          {activePreviewDisplay ? (
                            <span>
                              Configured deadline:{' '}
                              <strong className="font-mono text-slate-900 dark:text-white">
                                {activePreviewDisplay}
                              </strong>
                            </span>
                          ) : (
                            <span>
                              No closing deadline is scheduled. The form follows the manual Open/Closed switch only.
                            </span>
                          )}
                        </div>

                        {activePreviewDisplay && (
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              activePreviewExpired
                                ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800/70'
                                : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70'
                            }`}
                          >
                            {activePreviewExpired ? 'Deadline Passed' : 'Scheduled Closure Active'}
                          </span>
                        )}
                      </div>

                      {savedDisplay && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Currently saved in database:{' '}
                          <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                            {savedDisplay}
                          </span>
                        </p>
                      )}

                      {activePreviewExpired && !deadlineError && (
                        <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-amber-900 dark:text-amber-200 text-[11px] leading-relaxed">
                          This deadline has passed, so submissions are automatically blocked. To reopen this EOI, set a new future closing date/time or click <strong>Clear Deadline</strong>.
                        </div>
                      )}

                      {deadlineError && (
                        <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 text-rose-800 dark:text-rose-200 text-[11px] font-semibold leading-relaxed">
                          {deadlineError}
                        </div>
                      )}
                    </div>
                  );
                })()}

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wide">
                    WhatsApp Group Invitation URL (Shown ONLY after successful submission)
                  </label>
                  <div className="relative">
                    <LinkIcon className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="url"
                      value={draftSettings.whatsappGroupUrl}
                      onChange={(e) => {
                        setDraftSettings((prev) => ({
                          ...prev,
                          whatsappGroupUrl: e.target.value,
                        }));
                        setIsDirty(true);
                      }}
                      placeholder="https://chat.whatsapp.com/..."
                      className="w-full pl-9 pr-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-ink-sunken dark:text-slate-100 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-400 text-xs"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Stored privately in <code className="font-mono text-slate-700 dark:text-slate-200">public.competition_interest_settings</code> and returned to students only upon completing a valid submission.
                  </p>
                </div>
              </div>

              {/* Custom Questions Builder */}
              <div className="bg-white dark:bg-ink-raised rounded-2xl border border-slate-200 dark:border-slate-700/80 p-5 sm:p-6 shadow-xs space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-700/80">
                  <div>
                    <h3 className="text-sm font-extrabold text-brand-primary dark:text-white">
                      2. Competition-Specific Questions ({draftSettings.customQuestions.length}/30)
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Standard student fields (Full Name, Email, Phone Number, Level) are always included automatically.
                    </p>
                  </div>
                </div>

                {/* Existing Questions List */}
                {draftSettings.customQuestions.length > 0 ? (
                  <div className="space-y-2.5">
                    {draftSettings.customQuestions.map((q, idx) => (
                      <div
                        key={q.id}
                        className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          editingQuestionId === q.id
                            ? 'bg-amber-50/70 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700'
                            : 'bg-slate-50/80 dark:bg-ink-inset border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="w-5 h-5 rounded-full bg-brand-primary dark:bg-blue-500 text-white dark:text-slate-950 text-[10px] font-bold inline-flex items-center justify-center">
                              {idx + 1}
                            </span>
                            <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                              {q.label}
                            </span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/50 text-brand-primary dark:text-blue-300 border border-blue-200 dark:border-blue-800/70">
                              {QUESTION_TYPE_LABELS[q.type] || q.type}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                                q.required
                                  ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/70'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              {q.required ? 'Required' : 'Optional'}
                            </span>
                          </div>
                          {q.description && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 pl-7">{q.description}</p>
                          )}
                          {(q.type === 'multiple_choice' || q.type === 'checkboxes' || q.type === 'dropdown') &&
                            q.options && (
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 pl-7">
                                Options: {q.options.join(' • ')}
                                {q.allowOther ? ' (+ Other)' : ''}
                              </p>
                            )}
                          {q.type === 'file_upload' && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 pl-7">
                              Allowed: {(q.allowedFileTypes || []).map((t) => `.${t}`).join(', ')} • Max{' '}
                              {q.maxFileSizeMb || 5} MB • Up to {q.maxFiles || 1} file(s)
                            </p>
                          )}
                          {q.type === 'linear_scale' && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 pl-7">
                              Scale: {q.scaleMin ?? 1} ({q.scaleMinLabel || 'Min'}) to {q.scaleMax ?? 5} (
                              {q.scaleMaxLabel || 'Max'})
                            </p>
                          )}
                          {q.type === 'rating' && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 pl-7">
                              Rating scale: 1 to {q.ratingMax || 5} stars
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveQuestion(idx, 'up')}
                            title="Move Up"
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-ink-raised text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-ink-hover disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === draftSettings.customQuestions.length - 1}
                            onClick={() => handleMoveQuestion(idx, 'down')}
                            title="Move Down"
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-ink-raised text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-ink-hover disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleEditQuestion(q)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-ink-raised text-slate-700 dark:text-slate-200 hover:bg-amber-50 dark:hover:bg-amber-950/50 hover:text-amber-800 dark:hover:text-amber-300 text-[11px] font-semibold cursor-pointer"
                          >
                            <Edit2 className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveQuestion(q.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-ink-raised text-slate-600 dark:text-slate-300 hover:bg-rose-50 dark:hover:bg-rose-950/50 hover:text-rose-700 dark:hover:text-rose-300 text-[11px] font-semibold cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Remove</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 dark:text-slate-500 italic">
                    No custom questions added yet for this competition. Use the builder below to add questions.
                  </p>
                )}

                {/* Question Composer Box */}
                <div className="p-4 sm:p-5 rounded-xl bg-slate-50 dark:bg-ink-inset border border-slate-200 dark:border-slate-700 space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-brand-primary dark:text-blue-300 uppercase tracking-wide">
                      {editingQuestionId ? 'Edit Question' : 'Add Custom Question'}
                    </span>
                    {editingQuestionId && (
                      <button
                        type="button"
                        onClick={resetQuestionComposer}
                        className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Cancel Edit</span>
                      </button>
                    )}
                  </div>

                  {questionEditorError && (
                    <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 text-rose-800 dark:text-rose-200 text-xs flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                      <span>{questionEditorError}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-6 space-y-1">
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase">
                        Question Title / Prompt
                      </label>
                      <input
                        type="text"
                        value={qLabel}
                        onChange={(e) => setQLabel(e.target.value)}
                        placeholder="e.g. Upload your academic CV or writing sample"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-ink-sunken dark:text-slate-100 dark:placeholder:text-slate-500 text-xs focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-400"
                      />
                    </div>

                    <div className="sm:col-span-4 space-y-1">
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase">
                        Question Type
                      </label>
                      <select
                        value={qType}
                        onChange={(e) => setQType(e.target.value as InterestQuestionType)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-ink-sunken dark:text-slate-100 text-xs focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-400"
                      >
                        {QUESTION_TYPE_ORDER.map((t) => (
                          <option key={t} value={t}>
                            {QUESTION_TYPE_LABELS[t]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-2 flex items-end">
                      <label className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-ink-sunken text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={qRequired}
                          onChange={(e) => setQRequired(e.target.checked)}
                          className="accent-brand-primary dark:accent-blue-500"
                        />
                        <span>Required</span>
                      </label>
                    </div>
                  </div>

                  {/* Optional Description / Instructions */}
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase">
                      Description / Instructions (Optional)
                    </label>
                    <input
                      type="text"
                      value={qDescription}
                      onChange={(e) => setQDescription(e.target.value)}
                      placeholder="Helpful guidance or formatting note shown under the question..."
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-ink-sunken dark:text-slate-100 dark:placeholder:text-slate-500 text-xs focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-400"
                    />
                  </div>

                  {/* Type-specific Config: Multiple choice, Checkboxes, Dropdown */}
                  {(qType === 'multiple_choice' || qType === 'checkboxes' || qType === 'dropdown') && (
                    <div className="space-y-2.5 p-3.5 rounded-xl bg-white dark:bg-ink-raised border border-slate-200 dark:border-slate-700">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 uppercase">
                          Options ({qOptions.length}/25)
                        </span>
                        <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={qAllowOther}
                            onChange={(e) => setQAllowOther(e.target.checked)}
                            className="accent-brand-primary dark:accent-blue-500"
                          />
                          <span>Include &ldquo;Other&rdquo; response</span>
                        </label>
                      </div>

                      <div className="space-y-2">
                        {qOptions.map((opt, oIdx) => (
                          <div key={`opt-row-${oIdx}`} className="flex items-center gap-2">
                            <span className="text-[11px] font-mono text-slate-400 w-5 text-right shrink-0">
                              {oIdx + 1}.
                            </span>
                            <input
                              type="text"
                              value={opt}
                              onChange={(e) => handleUpdateOptionRow(oIdx, e.target.value)}
                              placeholder={`Option ${oIdx + 1}`}
                              className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-ink-sunken dark:text-slate-100 dark:placeholder:text-slate-500 text-xs focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-400"
                            />
                            <button
                              type="button"
                              disabled={oIdx === 0}
                              onClick={() => handleMoveOptionRow(oIdx, 'up')}
                              title="Move Option Up"
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-ink-hover disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={oIdx === qOptions.length - 1}
                              onClick={() => handleMoveOptionRow(oIdx, 'down')}
                              title="Move Option Down"
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-ink-hover disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={qOptions.length <= (qAllowOther ? 1 : 2)}
                              onClick={() => handleDeleteOptionRow(oIdx)}
                              title="Delete Option"
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 disabled:opacity-30 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>

                      <button
                        type="button"
                        disabled={qOptions.length >= 25}
                        onClick={handleAddOptionRow}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-ink-inset hover:bg-slate-200 dark:hover:bg-ink-hover text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer disabled:opacity-40"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Option</span>
                      </button>
                    </div>
                  )}

                  {/* Type-specific Config: File Upload */}
                  {qType === 'file_upload' && (
                    <div className="space-y-3 p-3.5 rounded-xl bg-white dark:bg-ink-raised border border-slate-200 dark:border-slate-700">
                      <div className="space-y-1.5">
                        <span className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 uppercase">
                          Permitted File Types
                        </span>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {EOI_FILE_TYPE_PRESETS.map((preset) => {
                            const checked = qAllowedFileTypes.includes(preset.key);
                            return (
                              <label
                                key={preset.key}
                                className={`flex items-center gap-2 p-2 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                                  checked
                                    ? 'bg-blue-50 dark:bg-blue-950/50 border-brand-primary dark:border-blue-500 text-brand-primary dark:text-blue-300'
                                    : 'bg-slate-50 dark:bg-ink-inset border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => handleToggleAllowedFileType(preset.key)}
                                  className="accent-brand-primary dark:accent-blue-500"
                                />
                                <span>{preset.label}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase">
                            Maximum File Size (MB)
                          </label>
                          <select
                            value={qMaxFileSizeMb}
                            onChange={(e) => setQMaxFileSizeMb(Number(e.target.value))}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-ink-sunken dark:text-slate-100 text-xs"
                          >
                            {[1, 2, 5, 10, 15, 20].map((mb) => (
                              <option key={mb} value={mb}>
                                {mb} MB
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="space-y-1">
                          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase">
                            Maximum Files Per Question
                          </label>
                          <select
                            value={qMaxFiles}
                            onChange={(e) => setQMaxFiles(Number(e.target.value))}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-ink-sunken dark:text-slate-100 text-xs"
                          >
                            {[1, 2, 3, 4, 5].map((cnt) => (
                              <option key={cnt} value={cnt}>
                                {cnt} {cnt === 1 ? 'file' : 'files'}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Type-specific Config: Linear Scale */}
                  {qType === 'linear_scale' && (
                    <div className="space-y-3 p-3.5 rounded-xl bg-white dark:bg-ink-raised border border-slate-200 dark:border-slate-700">
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase">
                            Minimum Value
                          </label>
                          <select
                            value={qScaleMin}
                            onChange={(e) => setQScaleMin(Number(e.target.value))}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-ink-sunken dark:text-slate-100 text-xs"
                          >
                            <option value={0}>0</option>
                            <option value={1}>1</option>
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase">
                            Maximum Value
                          </label>
                          <select
                            value={qScaleMax}
                            onChange={(e) => setQScaleMax(Number(e.target.value))}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-ink-sunken dark:text-slate-100 text-xs"
                          >
                            {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => (
                              <option key={v} value={v}>
                                {v}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase">
                            Start Label ({qScaleMin})
                          </label>
                          <input
                            type="text"
                            value={qScaleMinLabel}
                            onChange={(e) => setQScaleMinLabel(e.target.value)}
                            placeholder="e.g. Beginner / Strongly Disagree"
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-ink-sunken dark:text-slate-100 dark:placeholder:text-slate-500 text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase">
                            End Label ({qScaleMax})
                          </label>
                          <input
                            type="text"
                            value={qScaleMaxLabel}
                            onChange={(e) => setQScaleMaxLabel(e.target.value)}
                            placeholder="e.g. Advanced / Strongly Agree"
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-ink-sunken dark:text-slate-100 dark:placeholder:text-slate-500 text-xs"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Type-specific Config: Rating (stars) */}
                  {qType === 'rating' && (
                    <div className="p-3.5 rounded-xl bg-white dark:bg-ink-raised border border-slate-200 dark:border-slate-700 space-y-2">
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase">
                        Maximum Star Rating
                      </label>
                      <select
                        value={qRatingMax}
                        onChange={(e) => setQRatingMax(Number(e.target.value))}
                        className="w-full sm:w-56 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-ink-sunken dark:text-slate-100 text-xs"
                      >
                        {[3, 4, 5, 6, 7, 8, 9, 10].map((stars) => (
                          <option key={stars} value={stars}>
                            1-{stars} Stars
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Type-specific Config: Short text / Paragraph */}
                  {(qType === 'short_text' || qType === 'long_text') && (
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase">
                        Placeholder Hint (Optional)
                      </label>
                      <input
                        type="text"
                        value={qPlaceholder}
                        onChange={(e) => setQPlaceholder(e.target.value)}
                        placeholder="e.g. Briefly describe your moot or research background..."
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-ink-sunken dark:text-slate-100 dark:placeholder:text-slate-500 text-xs focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-400"
                      />
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleSaveQuestionItem}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-primary dark:bg-blue-500 hover:bg-brand-secondary dark:hover:bg-blue-400 text-white dark:text-slate-950 text-xs font-bold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-brand-gold" />
                      <span>{editingQuestionId ? 'Update Question' : 'Add Question to Form'}</span>
                    </button>
                  </div>
                </div>

                {/* Save Form Configuration Footer */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-700/80 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setSubTab('preview')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 dark:bg-ink-inset hover:bg-slate-200 dark:hover:bg-ink-hover text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Preview Student Form</span>
                  </button>

                  <button
                    type="submit"
                    disabled={isSavingConfig || schemaPending || !draftSettings.competitionId}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-primary dark:bg-blue-500 hover:bg-brand-secondary dark:hover:bg-blue-400 text-white dark:text-slate-950 text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    {isSavingConfig ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-brand-gold" />
                        <span>Saving Settings...</span>
                      </>
                    ) : (
                      <>
                        <Save className="w-4 h-4 text-brand-gold" />
                        <span>Save Form Configuration</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Confirmation dialog for deleting an individual EOI submission */}
      <DeleteInterestSubmissionDialog
        submission={deleteTargetSubmission}
        competitionName={
          deleteTargetSubmission
            ? competitionNameLookup[deleteTargetSubmission.competitionId] ||
              deleteTargetSubmission.competitionId
            : ''
        }
        attachedFilesCount={countSubmissionAttachedFiles(deleteTargetSubmission)}
        isOpen={Boolean(deleteTargetSubmission)}
        isDeleting={isDeletingSubmission}
        error={deleteSubmissionError}
        onClose={handleCloseDeleteSubmission}
        onConfirmDelete={handleConfirmDeleteSubmission}
      />

      {/* Guarded dialog for reopening an EOI whose closing deadline has passed */}
      <ReopenExpiredEoiDialog
        isOpen={Boolean(reopenTargetCompId)}
        competitionName={
          reopenTargetCompId
            ? competitionNameLookup[reopenTargetCompId] || reopenTargetCompId
            : ''
        }
        expiredClosesAt={
          reopenTargetCompId ? settingsMap[reopenTargetCompId]?.closesAt ?? null : null
        }
        isSubmitting={isReopeningExpired}
        error={reopenExpiredError}
        onClose={() => {
          if (isReopeningExpired) return;
          setReopenTargetCompId(null);
          setReopenExpiredError(null);
        }}
        onReopenWithNewDeadline={(newClosesAt) =>
          executeReopenWithDeadlineChange(newClosesAt)
        }
        onClearDeadlineAndReopen={() => executeReopenWithDeadlineChange(null)}
      />
    </div>
  );
};
