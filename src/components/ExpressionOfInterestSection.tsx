import React, { useState, useEffect } from 'react';
import {
  InterestAnswerValue,
  InterestQuestion,
  InterestUploadedFileRef,
  PublicInterestSettings,
} from '../types/competition';
import {
  ACADEMIC_LEVEL_OPTIONS,
  EOI_FILE_TYPE_PRESETS,
  fetchPublicInterestSettings,
  formatBytesCompact,
  removePendingInterestFile,
  submitStudentInterest,
  uploadInterestFile,
  validateClientFileBeforeUpload,
  validateInterestSubmission,
} from '../services/interestService';
import {
  MessageSquarePlus,
  CheckCircle2,
  AlertCircle,
  Lock,
  Loader2,
  Send,
  ExternalLink,
  Info,
  ChevronDown,
  ChevronUp,
  UserCheck,
  UploadCloud,
  FileText,
  Trash2,
  Star,
  Calendar,
  Clock,
} from 'lucide-react';
import {
  formatEoiCountdown,
  formatLagosDeadlineDisplay,
  isEffectiveEoiOpen,
  isEoiDeadlineExpired,
} from '../utils/eoiDeadline';

interface ExpressionOfInterestSectionProps {
  competitionId: string;
  competitionName: string;
  competitionAbbreviation?: string;
  /** When provided, renders in non-persisting Admin Preview mode */
  previewSettings?: PublicInterestSettings;
}

interface UploadProgressState {
  filename: string;
  progress: number;
}

export const ExpressionOfInterestSection: React.FC<ExpressionOfInterestSectionProps> = ({
  competitionId,
  competitionName,
  competitionAbbreviation,
  previewSettings,
}) => {
  const isPreview = Boolean(previewSettings);

  const [isLoading, setIsLoading] = useState<boolean>(!isPreview);
  const [settings, setSettings] = useState<PublicInterestSettings>(
    previewSettings || {
      competitionId,
      isOpen: false,
      customQuestions: [],
    }
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [schemaPending, setSchemaPending] = useState<boolean>(false);
  const [uploadsConfigured, setUploadsConfigured] = useState<boolean>(true);

  const [isFormExpanded, setIsFormExpanded] = useState<boolean>(isPreview);

  // Student form fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [level, setLevel] = useState('');
  const [answers, setAnswers] = useState<Record<string, InterestAnswerValue>>({});
  // Track explicit "Other" text inputs for multiple_choice, dropdown, and checkboxes
  const [otherInputs, setOtherInputs] = useState<Record<string, string>>({});
  const [otherSelected, setOtherSelected] = useState<Record<string, boolean>>({});
  // Track live upload progress & upload errors per questionId
  const [uploadingMap, setUploadingMap] = useState<Record<string, UploadProgressState | null>>({});
  const [uploadErrors, setUploadErrors] = useState<Record<string, string | null>>({});

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Post-submission success state (WhatsApp URL ONLY populated from server response after submit)
  const [submissionSuccess, setSubmissionSuccess] = useState<{
    whatsappGroupUrl: string | null;
    submittedEmail: string;
  } | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!settings.closesAt) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 15000);
    return () => window.clearInterval(timer);
  }, [settings.closesAt]);

  const isDeadlineExpired =
    settings.closedReason === 'DEADLINE_EXPIRED' ||
    isEoiDeadlineExpired(settings.closesAt, nowMs);
  const effectiveIsOpen = isEffectiveEoiOpen(settings.isOpen, settings.closesAt, nowMs);
  const lagosDeadlineDisplay = formatLagosDeadlineDisplay(settings.closesAt);
  const countdownText = effectiveIsOpen
    ? formatEoiCountdown(settings.closesAt, nowMs)
    : null;

  useEffect(() => {
    if (previewSettings) {
      setSettings(previewSettings);
      setIsLoading(false);
      setIsFormExpanded(true);
      setSubmissionSuccess(null);
      setSubmitError(null);
      setFieldErrors({});
      setUploadErrors({});
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    setLoadError(null);
    setSchemaPending(false);
    setIsFormExpanded(false);
    setSubmissionSuccess(null);
    setSubmitError(null);
    setFieldErrors({});
    setFullName('');
    setEmail('');
    setPhoneNumber('');
    setLevel('');
    setAnswers({});
    setOtherInputs({});
    setOtherSelected({});
    setUploadingMap({});
    setUploadErrors({});

    fetchPublicInterestSettings(competitionId).then((res) => {
      if (cancelled) return;
      setSettings(res.settings);
      setSchemaPending(Boolean(res.schemaPending));
      setUploadsConfigured(res.uploadsConfigured !== false);
      if (res.error) {
        setLoadError(res.error);
      }
      setIsLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [competitionId, previewSettings]);

  const anyUploadInProgress = Object.values(uploadingMap).some(Boolean);

  const clearFieldError = (key: string) => {
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const setQuestionAnswer = (questionId: string, val: InterestAnswerValue) => {
    setAnswers((prev) => ({ ...prev, [questionId]: val }));
    clearFieldError(`q_${questionId}`);
  };

  const handleToggleCheckboxOption = (q: InterestQuestion, opt: string, checked: boolean) => {
    const current = Array.isArray(answers[q.id]) ? ([...(answers[q.id] as string[])]) : [];
    const next = checked
      ? Array.from(new Set([...current, opt]))
      : current.filter((item) => item !== opt);
    setQuestionAnswer(q.id, next);
  };

  const handleToggleCheckboxOther = (q: InterestQuestion, checked: boolean) => {
    setOtherSelected((prev) => ({ ...prev, [q.id]: checked }));
    const current = Array.isArray(answers[q.id]) ? ([...(answers[q.id] as string[])]) : [];
    const withoutOther = current.filter((item) => !item.startsWith('Other:'));
    if (checked) {
      const txt = (otherInputs[q.id] || '').trim();
      setQuestionAnswer(q.id, [...withoutOther, `Other: ${txt}`]);
    } else {
      setQuestionAnswer(q.id, withoutOther);
    }
  };

  const handleCheckboxOtherTextChange = (q: InterestQuestion, text: string) => {
    setOtherInputs((prev) => ({ ...prev, [q.id]: text }));
    if (otherSelected[q.id]) {
      const current = Array.isArray(answers[q.id]) ? ([...(answers[q.id] as string[])]) : [];
      const withoutOther = current.filter((item) => !item.startsWith('Other:'));
      setQuestionAnswer(q.id, [...withoutOther, `Other: ${text}`]);
    }
  };

  const handleFileInputChange = async (
    q: InterestQuestion,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (files.length === 0) return;

    setUploadErrors((prev) => ({ ...prev, [q.id]: null }));
    clearFieldError(`q_${q.id}`);

    const existing = Array.isArray(answers[q.id])
      ? ([...(answers[q.id] as InterestUploadedFileRef[])])
      : [];
    const maxFiles = Math.max(1, Math.min(5, Number(q.maxFiles) || 1));

    if (existing.length + files.length > maxFiles) {
      setUploadErrors((prev) => ({
        ...prev,
        [q.id]: `You can upload a maximum of ${maxFiles} file(s) for this question.`,
      }));
      return;
    }

    if (isPreview) {
      setUploadErrors((prev) => ({
        ...prev,
        [q.id]: 'Preview Mode: File uploads are disabled in preview and run securely on the live form.',
      }));
      return;
    }

    let currentList = [...existing];
    for (const file of files) {
      const clientErr = validateClientFileBeforeUpload(file, q);
      if (clientErr) {
        setUploadErrors((prev) => ({ ...prev, [q.id]: clientErr }));
        continue;
      }

      setUploadingMap((prev) => ({
        ...prev,
        [q.id]: { filename: file.name, progress: 5 },
      }));

      const res = await uploadInterestFile(competitionId, q.id, file, (pct) => {
        setUploadingMap((prev) => ({
          ...prev,
          [q.id]: { filename: file.name, progress: pct },
        }));
      });

      setUploadingMap((prev) => ({ ...prev, [q.id]: null }));

      if (!res.success || !res.file) {
        setUploadErrors((prev) => ({
          ...prev,
          [q.id]: res.error || `Failed to upload "${file.name}".`,
        }));
        break;
      }

      currentList = [...currentList, res.file];
      setQuestionAnswer(q.id, currentList);
    }
  };

  const handleRemoveUploadedFile = async (
    q: InterestQuestion,
    fileRef: InterestUploadedFileRef
  ) => {
    const existing = Array.isArray(answers[q.id])
      ? (answers[q.id] as InterestUploadedFileRef[])
      : [];
    const updated = existing.filter((f) => f.uploadId !== fileRef.uploadId);
    setQuestionAnswer(q.id, updated);
    setUploadErrors((prev) => ({ ...prev, [q.id]: null }));

    if (!isPreview) {
      await removePendingInterestFile(competitionId, fileRef.uploadId, fileRef.deleteToken);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (anyUploadInProgress) {
      setSubmitError('Please wait for your file upload(s) to finish before submitting.');
      return;
    }

    const payload = {
      competitionId,
      fullName,
      email,
      phoneNumber,
      level,
      answers,
    };

    const errors = validateInterestSubmission(payload, settings.customQuestions);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setSubmitError('Please review and fix the highlighted fields below.');
      return;
    }

    if (isPreview) {
      setSubmitError(
        'Preview Mode: Client validation passed. Live student submissions and WhatsApp group links are active on the public competition page.'
      );
      return;
    }

    if (!effectiveIsOpen) {
      setIsFormExpanded(false);
      setSubmitError(
        isDeadlineExpired
          ? 'The Expression of Interest deadline for this competition has passed.'
          : 'Expressions of interest are closed for this competition.'
      );
      return;
    }

    setIsSubmitting(true);
    const res = await submitStudentInterest(payload, settings.customQuestions);
    setIsSubmitting(false);

    if (!res.success) {
      setSubmitError(res.error || 'Could not submit your expression of interest.');
      if (res.code === 'INTEREST_CLOSED') {
        setSettings((prev) => ({
          ...prev,
          isOpen: false,
          closedReason: res.closedReason || prev.closedReason || null,
          closesAt: res.closesAt !== undefined ? res.closesAt : prev.closesAt,
        }));
        setIsFormExpanded(false);
      }
      return;
    }

    setSubmissionSuccess({
      whatsappGroupUrl: res.whatsappGroupUrl || null,
      submittedEmail: email.trim().toLowerCase(),
    });
  };

  const renderCustomQuestionInput = (q: InterestQuestion) => {
    const err = fieldErrors[`q_${q.id}`];

    if (q.type === 'long_text') {
      const value = typeof answers[q.id] === 'string' ? (answers[q.id] as string) : '';
      return (
        <textarea
          rows={4}
          value={value}
          onChange={(e) => setQuestionAnswer(q.id, e.target.value)}
          placeholder={q.placeholder || 'Enter your detailed response...'}
          className={`w-full px-3.5 py-2.5 rounded-lg border text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B2545] ${
            err ? 'border-rose-400 bg-rose-50/30' : 'border-slate-300 bg-white'
          }`}
        />
      );
    }

    if (q.type === 'multiple_choice') {
      const options = Array.isArray(q.options) ? q.options : [];
      const valStr = typeof answers[q.id] === 'string' ? (answers[q.id] as string) : '';
      const isOtherActive = Boolean(otherSelected[q.id]) || valStr.startsWith('Other:');

      return (
        <div className="space-y-2 pt-0.5">
          {options.map((opt, idx) => (
            <label
              key={`${q.id}-opt-${idx}`}
              className={`flex items-center gap-2.5 p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                !isOtherActive && valStr === opt
                  ? 'bg-blue-50/70 border-[#0B2545] text-[#0B2545] font-semibold'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <input
                type="radio"
                name={`question-${q.id}`}
                value={opt}
                checked={!isOtherActive && valStr === opt}
                onChange={() => {
                  setOtherSelected((prev) => ({ ...prev, [q.id]: false }));
                  setQuestionAnswer(q.id, opt);
                }}
                className="accent-[#0B2545]"
              />
              <span>{opt}</span>
            </label>
          ))}

          {q.allowOther && (
            <div
              className={`p-2.5 rounded-lg border space-y-2 transition-colors ${
                isOtherActive
                  ? 'bg-blue-50/70 border-[#0B2545]'
                  : 'bg-white border-slate-200'
              }`}
            >
              <label className="flex items-center gap-2.5 text-xs cursor-pointer text-slate-700 font-medium">
                <input
                  type="radio"
                  name={`question-${q.id}`}
                  checked={isOtherActive}
                  onChange={() => {
                    setOtherSelected((prev) => ({ ...prev, [q.id]: true }));
                    setQuestionAnswer(q.id, `Other: ${otherInputs[q.id] || ''}`);
                  }}
                  className="accent-[#0B2545]"
                />
                <span>Other:</span>
              </label>
              {isOtherActive && (
                <input
                  type="text"
                  value={otherInputs[q.id] ?? (valStr.startsWith('Other:') ? valStr.slice(6).trimStart() : '')}
                  onChange={(e) => {
                    const txt = e.target.value;
                    setOtherInputs((prev) => ({ ...prev, [q.id]: txt }));
                    setQuestionAnswer(q.id, `Other: ${txt}`);
                  }}
                  placeholder="Please specify..."
                  className="w-full px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                />
              )}
            </div>
          )}
        </div>
      );
    }

    if (q.type === 'checkboxes') {
      const options = Array.isArray(q.options) ? q.options : [];
      const selectedArr = Array.isArray(answers[q.id]) ? (answers[q.id] as string[]) : [];
      const isOtherChecked =
        Boolean(otherSelected[q.id]) || selectedArr.some((item) => item.startsWith('Other:'));

      return (
        <div className="space-y-2 pt-0.5">
          {options.map((opt, idx) => {
            const checked = selectedArr.includes(opt);
            return (
              <label
                key={`${q.id}-chk-${idx}`}
                className={`flex items-center gap-2.5 p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                  checked
                    ? 'bg-blue-50/70 border-[#0B2545] text-[#0B2545] font-semibold'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => handleToggleCheckboxOption(q, opt, e.target.checked)}
                  className="accent-[#0B2545] rounded"
                />
                <span>{opt}</span>
              </label>
            );
          })}

          {q.allowOther && (
            <div
              className={`p-2.5 rounded-lg border space-y-2 transition-colors ${
                isOtherChecked
                  ? 'bg-blue-50/70 border-[#0B2545]'
                  : 'bg-white border-slate-200'
              }`}
            >
              <label className="flex items-center gap-2.5 text-xs cursor-pointer text-slate-700 font-medium">
                <input
                  type="checkbox"
                  checked={isOtherChecked}
                  onChange={(e) => handleToggleCheckboxOther(q, e.target.checked)}
                  className="accent-[#0B2545] rounded"
                />
                <span>Other:</span>
              </label>
              {isOtherChecked && (
                <input
                  type="text"
                  value={otherInputs[q.id] || ''}
                  onChange={(e) => handleCheckboxOtherTextChange(q, e.target.value)}
                  placeholder="Please specify..."
                  className="w-full px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
                />
              )}
            </div>
          )}
        </div>
      );
    }

    if (q.type === 'dropdown') {
      const options = Array.isArray(q.options) ? q.options : [];
      const valStr = typeof answers[q.id] === 'string' ? (answers[q.id] as string) : '';
      const isOtherActive = Boolean(otherSelected[q.id]) || valStr.startsWith('Other:');

      return (
        <div className="space-y-2">
          <select
            value={isOtherActive ? '__OTHER__' : valStr}
            onChange={(e) => {
              const v = e.target.value;
              if (v === '__OTHER__') {
                setOtherSelected((prev) => ({ ...prev, [q.id]: true }));
                setQuestionAnswer(q.id, `Other: ${otherInputs[q.id] || ''}`);
              } else {
                setOtherSelected((prev) => ({ ...prev, [q.id]: false }));
                setQuestionAnswer(q.id, v);
              }
            }}
            className={`w-full px-3.5 py-2.5 rounded-lg border text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B2545] ${
              err ? 'border-rose-400 bg-rose-50/30' : 'border-slate-300 bg-white'
            }`}
          >
            <option value="">Choose an option...</option>
            {options.map((opt, idx) => (
              <option key={`${q.id}-dd-${idx}`} value={opt}>
                {opt}
              </option>
            ))}
            {q.allowOther && <option value="__OTHER__">Other (specify)...</option>}
          </select>

          {q.allowOther && isOtherActive && (
            <input
              type="text"
              value={otherInputs[q.id] ?? (valStr.startsWith('Other:') ? valStr.slice(6).trimStart() : '')}
              onChange={(e) => {
                const txt = e.target.value;
                setOtherInputs((prev) => ({ ...prev, [q.id]: txt }));
                setQuestionAnswer(q.id, `Other: ${txt}`);
              }}
              placeholder="Please specify your answer..."
              className="w-full px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B2545]"
            />
          )}
        </div>
      );
    }

    if (q.type === 'file_upload') {
      const uploadedFiles = Array.isArray(answers[q.id])
        ? (answers[q.id] as InterestUploadedFileRef[])
        : [];
      const allowedTypes =
        Array.isArray(q.allowedFileTypes) && q.allowedFileTypes.length > 0
          ? q.allowedFileTypes
          : ['pdf', 'doc', 'docx'];
      const maxMb = Math.max(1, Math.min(20, Number(q.maxFileSizeMb) || 5));
      const maxFiles = Math.max(1, Math.min(5, Number(q.maxFiles) || 1));
      const acceptAttr = allowedTypes
        .map(
          (key) =>
            EOI_FILE_TYPE_PRESETS.find((p) => p.key === key)?.accept || `.${key}`
        )
        .join(',');
      const activeUpload = uploadingMap[q.id];
      const upError = uploadErrors[q.id];
      const atLimit = uploadedFiles.length >= maxFiles;

      return (
        <div className="space-y-2.5">
          {!isPreview && !uploadsConfigured && (
            <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px] flex items-start gap-2">
              <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
              <span>
                Private file uploads are temporarily unavailable until server storage credentials are configured.
              </span>
            </div>
          )}

          <div
            className={`p-4 rounded-xl border-2 border-dashed text-center space-y-2 transition-colors ${
              err || upError
                ? 'border-rose-300 bg-rose-50/40'
                : atLimit
                ? 'border-emerald-200 bg-emerald-50/30'
                : 'border-slate-300 bg-slate-50/70 hover:bg-slate-50'
            }`}
          >
            <UploadCloud className="w-6 h-6 text-[#0B2545] mx-auto" />
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-slate-800">
                {atLimit
                  ? `Maximum of ${maxFiles} file(s) attached`
                  : `Upload ${maxFiles > 1 ? `up to ${maxFiles} files` : 'a file'}`}
              </p>
              <p className="text-[11px] text-slate-500">
                Accepted: <strong>{allowedTypes.map((t) => `.${t}`).join(', ')}</strong> • Max size:{' '}
                <strong>{maxMb} MB</strong> per file
              </p>
            </div>

            {!atLimit && (
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0B2545] hover:bg-[#133E7C] text-white text-xs font-bold cursor-pointer transition-colors">
                <UploadCloud className="w-3.5 h-3.5 text-amber-400" />
                <span>{activeUpload ? 'Uploading...' : 'Choose File'}</span>
                <input
                  type="file"
                  accept={acceptAttr}
                  multiple={maxFiles > 1}
                  disabled={Boolean(activeUpload)}
                  onChange={(e) => handleFileInputChange(q, e)}
                  className="sr-only"
                />
              </label>
            )}
          </div>

          {activeUpload && (
            <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-[#0B2545]">
                <span className="truncate">{activeUpload.filename}</span>
                <span>{activeUpload.progress}%</span>
              </div>
              <div className="w-full h-1.5 bg-blue-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#0B2545] transition-all duration-150"
                  style={{ width: `${activeUpload.progress}%` }}
                />
              </div>
            </div>
          )}

          {upError && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px] flex items-start gap-2">
              <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
              <span>{upError}</span>
            </div>
          )}

          {uploadedFiles.length > 0 && (
            <ul className="space-y-1.5">
              {uploadedFiles.map((fileRef) => (
                <li
                  key={fileRef.uploadId}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="w-4 h-4 text-emerald-700 shrink-0" />
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">
                        {fileRef.originalFilename}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {formatBytesCompact(fileRef.fileSizeBytes)} • Securely uploaded
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveUploadedFile(q, fileRef)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white border border-slate-200 text-rose-700 hover:bg-rose-50 text-[11px] font-semibold cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Remove</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      );
    }

    if (q.type === 'linear_scale') {
      const min = Number.isInteger(q.scaleMin) ? Number(q.scaleMin) : 1;
      const max = Number.isInteger(q.scaleMax) ? Number(q.scaleMax) : 5;
      const values = Array.from({ length: max - min + 1 }, (_, idx) => min + idx);
      const selectedNum =
        answers[q.id] !== undefined && answers[q.id] !== '' ? Number(answers[q.id]) : null;

      return (
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
          {(q.scaleMinLabel || q.scaleMaxLabel) && (
            <div className="flex items-center justify-between gap-4 text-[11px] font-semibold text-slate-600">
              <span>{q.scaleMinLabel || min}</span>
              <span className="text-right">{q.scaleMaxLabel || max}</span>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {values.map((val) => {
              const active = selectedNum === val;
              return (
                <button
                  key={`${q.id}-scale-${val}`}
                  type="button"
                  onClick={() => setQuestionAnswer(q.id, val)}
                  className={`flex-1 min-w-[36px] py-2 px-2 rounded-lg border text-xs font-bold transition-all cursor-pointer ${
                    active
                      ? 'bg-[#0B2545] border-[#0B2545] text-white shadow-2xs'
                      : 'bg-white border-slate-300 text-slate-700 hover:border-[#0B2545]'
                  }`}
                >
                  {val}
                </button>
              );
            })}
          </div>
          {!q.required && selectedNum !== null && (
            <button
              type="button"
              onClick={() => setQuestionAnswer(q.id, '')}
              className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Clear selection
            </button>
          )}
        </div>
      );
    }

    if (q.type === 'rating') {
      const maxStars = Number.isInteger(q.ratingMax) ? Number(q.ratingMax) : 5;
      const stars = Array.from({ length: maxStars }, (_, idx) => idx + 1);
      const currentRating =
        answers[q.id] !== undefined && answers[q.id] !== '' ? Number(answers[q.id]) : 0;

      return (
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {stars.map((starVal) => {
              const filled = starVal <= currentRating;
              return (
                <button
                  key={`${q.id}-star-${starVal}`}
                  type="button"
                  aria-label={`${starVal} out of ${maxStars} stars`}
                  onClick={() => setQuestionAnswer(q.id, starVal)}
                  className="p-1 rounded-lg hover:bg-amber-100/60 transition-colors cursor-pointer"
                >
                  <Star
                    className={`w-6 h-6 transition-colors ${
                      filled
                        ? 'text-amber-500 fill-amber-400'
                        : 'text-slate-300 hover:text-amber-300'
                    }`}
                  />
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span className="font-bold text-slate-700">
              {currentRating > 0 ? `${currentRating} / ${maxStars} stars` : 'Not rated'}
            </span>
            {!q.required && currentRating > 0 && (
              <button
                type="button"
                onClick={() => setQuestionAnswer(q.id, '')}
                className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      );
    }

    if (q.type === 'date') {
      const value = typeof answers[q.id] === 'string' ? (answers[q.id] as string) : '';
      return (
        <div className="relative max-w-xs">
          <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="date"
            value={value}
            onChange={(e) => setQuestionAnswer(q.id, e.target.value)}
            className={`w-full pl-9 pr-3.5 py-2.5 rounded-lg border text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B2545] ${
              err ? 'border-rose-400 bg-rose-50/30' : 'border-slate-300 bg-white'
            }`}
          />
        </div>
      );
    }

    if (q.type === 'time') {
      const value = typeof answers[q.id] === 'string' ? (answers[q.id] as string) : '';
      return (
        <div className="relative max-w-xs">
          <Clock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="time"
            value={value}
            onChange={(e) => setQuestionAnswer(q.id, e.target.value)}
            className={`w-full pl-9 pr-3.5 py-2.5 rounded-lg border text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B2545] ${
              err ? 'border-rose-400 bg-rose-50/30' : 'border-slate-300 bg-white'
            }`}
          />
        </div>
      );
    }

    if (q.type === 'yes_no') {
      const value = typeof answers[q.id] === 'string' ? (answers[q.id] as string) : '';
      return (
        <div className="grid grid-cols-2 gap-3 pt-0.5">
          {(['Yes', 'No'] as const).map((choice) => (
            <label
              key={`${q.id}-${choice}`}
              className={`flex items-center justify-center gap-2 p-2.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                value === choice
                  ? 'bg-[#0B2545] border-[#0B2545] text-white'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <input
                type="radio"
                name={`question-${q.id}`}
                value={choice}
                checked={value === choice}
                onChange={() => setQuestionAnswer(q.id, choice)}
                className="sr-only"
              />
              <span>{choice}</span>
            </label>
          ))}
        </div>
      );
    }

    // Default: short_text
    const value = typeof answers[q.id] === 'string' ? (answers[q.id] as string) : '';
    return (
      <input
        type="text"
        value={value}
        onChange={(e) => setQuestionAnswer(q.id, e.target.value)}
        placeholder={q.placeholder || 'Enter your answer...'}
        className={`w-full px-3.5 py-2.5 rounded-lg border text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B2545] ${
          err ? 'border-rose-400 bg-rose-50/30' : 'border-slate-300 bg-white'
        }`}
      />
    );
  };

  return (
    <div
      id="expression-of-interest"
      className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-5"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <MessageSquarePlus className="w-5 h-5 text-[#0B2545]" />
            <h2 className="text-lg font-bold text-slate-900">
              Student Expression of Interest
            </h2>
            {isPreview && (
              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold uppercase tracking-wider">
                Admin Form Preview
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500">
            Indicate your interest in participating for{' '}
            <strong className="text-slate-700">
              {competitionAbbreviation || competitionName}
            </strong>
            .
          </p>
        </div>

        {/* Status Badge */}
        {!isLoading && (
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {effectiveIsOpen && countdownText && (
              <span
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border bg-amber-50 text-amber-900 border-amber-200"
                title={lagosDeadlineDisplay ? `Closes ${lagosDeadlineDisplay}` : undefined}
              >
                <Clock className="w-3.5 h-3.5 text-amber-600" />
                <span>{countdownText}</span>
              </span>
            )}
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
                effectiveIsOpen
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  effectiveIsOpen ? 'bg-emerald-600' : 'bg-slate-400'
                }`}
              />
              <span>{effectiveIsOpen ? 'Open for Interest' : 'Closed'}</span>
            </span>
          </div>
        )}
      </div>

      {/* Explicit non-registration disclaimer */}
      <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200/80 flex items-start gap-2.5 text-xs text-slate-700">
        <Info className="w-4 h-4 text-[#0B2545] shrink-0 mt-0.5" />
        <div className="space-y-1 leading-relaxed">
          <p>
            <strong className="text-[#0B2545]">Important Notice:</strong> Submitting an expression of interest simply lets the Competitions Board know you are interested in this competition. It does <strong>not</strong> constitute official competition registration.
          </p>
          {!isLoading && effectiveIsOpen && lagosDeadlineDisplay && (
            <p className="text-[11px] font-semibold text-[#0B2545] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>
                EOI Closing Date &amp; Time: <span className="font-mono">{lagosDeadlineDisplay}</span>
                {countdownText ? ` (${countdownText})` : ''}
              </span>
            </p>
          )}
        </div>
      </div>

      {/* Loading State */}
      {isLoading ? (
        <div className="py-8 text-center space-y-2">
          <Loader2 className="w-6 h-6 animate-spin text-[#0B2545] mx-auto" />
          <p className="text-xs text-slate-500">
            Checking expression of interest availability...
          </p>
        </div>
      ) : loadError ? (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>Unable to load the expression of interest form right now: {loadError}</span>
        </div>
      ) : !effectiveIsOpen ? (
        /* CLOSED STATE */
        <div className="p-6 rounded-xl bg-slate-50 border border-slate-200 text-center space-y-2">
          <div className="w-10 h-10 rounded-full bg-slate-200/80 text-slate-600 flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-bold text-slate-800">
            {isDeadlineExpired
              ? 'Expression of Interest Deadline Passed'
              : 'Expressions of Interest Closed'}
          </h3>
          <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
            {schemaPending
              ? 'Expressions of interest are not open yet for this competition.'
              : isDeadlineExpired
              ? lagosDeadlineDisplay
                ? `The Expression of Interest deadline has passed (${lagosDeadlineDisplay}). Submissions are no longer being accepted for this competition.`
                : 'The Expression of Interest deadline for this competition has passed. Submissions are no longer being accepted.'
              : 'Expressions of interest are no longer being accepted for this competition.'}
          </p>
        </div>
      ) : submissionSuccess ? (
        /* POST-SUBMISSION SUCCESS STATE (WhatsApp link shown ONLY after successful submit) */
        <div className="p-6 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-4 animate-fadeIn">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 border border-emerald-200">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-extrabold text-emerald-950">
                Expression of Interest Submitted
              </h3>
              <p className="text-xs text-emerald-900 leading-relaxed">
                Thank you! Your expression of interest for{' '}
                <strong>{competitionName}</strong> has been recorded for{' '}
                <code className="font-mono font-semibold">{submissionSuccess.submittedEmail}</code>.
              </p>
            </div>
          </div>

          {submissionSuccess.whatsappGroupUrl ? (
            <div className="p-4 rounded-xl bg-white border border-emerald-200 space-y-3">
              <div className="space-y-1">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#0B2545]">
                  Next Step: Competition WhatsApp Group
                </h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Join the competition WhatsApp group using the official invitation link below for updates and onboarding notices from the Board.
                </p>
              </div>

              <a
                href={submissionSuccess.whatsappGroupUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors shadow-xs"
              >
                <span>Join Competition WhatsApp Group</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>

              <p className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200/80 rounded-lg p-2.5 font-medium leading-relaxed">
                Please note: Joining the WhatsApp group does <strong>not</strong> constitute official competition registration. Official team selection and registration are handled separately by the Faculty of Law Competitions Board.
              </p>
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-white border border-emerald-200 text-xs text-slate-700 leading-relaxed">
              The Competitions Board will contact interested students directly with further updates. Note that submitting interest does not constitute official competition registration.
            </div>
          )}
        </div>
      ) : (
        /* OPEN STATE */
        <div className="space-y-5">
          {!isPreview && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-slate-900">
                  Interested in representing Team Uniuyo?
                </p>
                <p className="text-xs text-slate-500">
                  Complete the form below to submit your details and receive next steps.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsFormExpanded((prev) => !prev)}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B2545] hover:bg-[#133E7C] text-white text-xs font-bold transition-colors shadow-xs cursor-pointer shrink-0"
              >
                <UserCheck className="w-4 h-4 text-amber-400" />
                <span>
                  {isFormExpanded ? 'Hide Interest Form' : 'Express Interest'}
                </span>
                {isFormExpanded ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>
            </div>
          )}

          {isFormExpanded && (
            <form onSubmit={handleSubmit} className="space-y-5 pt-1 animate-fadeIn">
              {submitError && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-bold">Submission Notice</p>
                    <p className="leading-relaxed">{submitError}</p>
                  </div>
                </div>
              )}

              {/* Standard Required Student Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-800">
                    Full Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      clearFieldError('fullName');
                    }}
                    placeholder="e.g. Iniobong Udoh"
                    className={`w-full px-3.5 py-2.5 rounded-lg border text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B2545] ${
                      fieldErrors.fullName
                        ? 'border-rose-400 bg-rose-50/30'
                        : 'border-slate-300 bg-white'
                    }`}
                  />
                  {fieldErrors.fullName && (
                    <p className="text-[11px] text-rose-600 font-semibold">
                      {fieldErrors.fullName}
                    </p>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-800">
                    Email Address <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      clearFieldError('email');
                    }}
                    placeholder="e.g. student@uniuyo.edu.ng"
                    className={`w-full px-3.5 py-2.5 rounded-lg border text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B2545] ${
                      fieldErrors.email
                        ? 'border-rose-400 bg-rose-50/30'
                        : 'border-slate-300 bg-white'
                    }`}
                  />
                  {fieldErrors.email && (
                    <p className="text-[11px] text-rose-600 font-semibold">
                      {fieldErrors.email}
                    </p>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-800">
                    Phone Number (WhatsApp preferred){' '}
                    <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="tel"
                    value={phoneNumber}
                    onChange={(e) => {
                      setPhoneNumber(e.target.value);
                      clearFieldError('phoneNumber');
                    }}
                    placeholder="e.g. +234 803 000 0000"
                    className={`w-full px-3.5 py-2.5 rounded-lg border text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B2545] ${
                      fieldErrors.phoneNumber
                        ? 'border-rose-400 bg-rose-50/30'
                        : 'border-slate-300 bg-white'
                    }`}
                  />
                  {fieldErrors.phoneNumber && (
                    <p className="text-[11px] text-rose-600 font-semibold">
                      {fieldErrors.phoneNumber}
                    </p>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-800">
                    Academic Level <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={level}
                    onChange={(e) => {
                      setLevel(e.target.value);
                      clearFieldError('level');
                    }}
                    className={`w-full px-3.5 py-2.5 rounded-lg border text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0B2545] ${
                      fieldErrors.level
                        ? 'border-rose-400 bg-rose-50/30'
                        : 'border-slate-300 bg-white'
                    }`}
                  >
                    <option value="">Select your level...</option>
                    {ACADEMIC_LEVEL_OPTIONS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                  {fieldErrors.level && (
                    <p className="text-[11px] text-rose-600 font-semibold">
                      {fieldErrors.level}
                    </p>
                  )}
                </div>
              </div>

              {/* Competition-Specific Custom Questions */}
              {settings.customQuestions.length > 0 && (
                <div className="space-y-4 pt-3 border-t border-slate-100">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Competition-Specific Questions
                  </h3>
                  <div className="space-y-5">
                    {settings.customQuestions.map((q) => (
                      <div key={q.id} className="space-y-1.5">
                        <label className="block text-xs sm:text-sm font-bold text-slate-800">
                          {q.label}{' '}
                          {q.required ? (
                            <span className="text-rose-500">*</span>
                          ) : (
                            <span className="text-slate-400 font-normal text-xs">
                              (Optional)
                            </span>
                          )}
                        </label>
                        {q.description && (
                          <p className="text-xs text-slate-500 leading-relaxed">
                            {q.description}
                          </p>
                        )}
                        {renderCustomQuestionInput(q)}
                        {fieldErrors[`q_${q.id}`] && (
                          <p className="text-[11px] text-rose-600 font-semibold">
                            {fieldErrors[`q_${q.id}`]}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-100">
                <p className="text-[11px] text-slate-500">
                  One expression of interest per email address for this competition.
                </p>
                <button
                  type="submit"
                  disabled={isSubmitting || anyUploadInProgress}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B2545] hover:bg-[#133E7C] text-white text-xs font-bold transition-colors shadow-xs cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                      <span>Submitting...</span>
                    </>
                  ) : anyUploadInProgress ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                      <span>Uploading File...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5 text-amber-400" />
                      <span>Submit Expression of Interest</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
};
