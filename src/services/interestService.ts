import {
  InterestAnswerValue,
  InterestQuestion,
  InterestSubmissionPayload,
  InterestSubmissionResponse,
  InterestUploadedFileRef,
  PublicInterestSettings,
} from '../types/competition';

export const ACADEMIC_LEVEL_OPTIONS = [
  '100 Level',
  '200 Level',
  '300 Level',
  '400 Level',
  '500 Level',
  'LL.M / Postgraduate',
];

export const EOI_FILE_TYPE_PRESETS = [
  { key: 'pdf', label: 'PDF (.pdf)', accept: '.pdf,application/pdf' },
  { key: 'doc', label: 'Word 97-2003 (.doc)', accept: '.doc,application/msword' },
  {
    key: 'docx',
    label: 'Word (.docx)',
    accept: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  },
  { key: 'txt', label: 'Plain Text (.txt)', accept: '.txt,text/plain' },
  { key: 'rtf', label: 'Rich Text (.rtf)', accept: '.rtf,application/rtf,text/rtf' },
  { key: 'jpg', label: 'JPEG Image (.jpg/.jpeg)', accept: '.jpg,.jpeg,image/jpeg' },
  { key: 'png', label: 'PNG Image (.png)', accept: '.png,image/png' },
  { key: 'webp', label: 'WebP Image (.webp)', accept: '.webp,image/webp' },
];

export function isValidIsoCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [yStr, mStr, dStr] = value.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function isValidTime24h(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function formatBytesCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return 'N/A';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

export interface PublicInterestFetchResult {
  configured: boolean;
  schemaPending?: boolean;
  uploadsConfigured?: boolean;
  settings: PublicInterestSettings;
  error?: string;
}

export interface PublicInterestStatusesResult {
  configured: boolean;
  schemaPending?: boolean;
  statuses: Record<string, boolean>;
  deadlines: Record<string, string | null>;
  error?: string;
}

export async function fetchPublicInterestStatuses(): Promise<PublicInterestStatusesResult> {
  try {
    const res = await fetch('/api/interest/statuses');
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      return {
        configured: false,
        statuses: {},
        deadlines: {},
        error: data.error || `Server responded with status ${res.status}`,
      };
    }

    return {
      configured: Boolean(data.configured),
      schemaPending: Boolean(data.schemaPending),
      statuses:
        data.statuses && typeof data.statuses === 'object' ? data.statuses : {},
      deadlines:
        data.deadlines && typeof data.deadlines === 'object' ? data.deadlines : {},
      error: data.error,
    };
  } catch (err: any) {
    return {
      configured: false,
      statuses: {},
      deadlines: {},
      error: err.message || 'Unable to load public EOI statuses.',
    };
  }
}

export async function fetchPublicInterestSettings(
  competitionId: string
): Promise<PublicInterestFetchResult> {
  try {
    const res = await fetch(`/api/competitions/${encodeURIComponent(competitionId)}/interest`);
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      return {
        configured: false,
        settings: {
          competitionId,
          isOpen: false,
          closesAt: null,
          closedReason: null,
          customQuestions: [],
        },
        error: data.error || `Server responded with status ${res.status}`,
      };
    }

    return {
      configured: Boolean(data.configured),
      schemaPending: Boolean(data.schemaPending),
      uploadsConfigured:
        typeof data.uploadsConfigured === 'boolean' ? data.uploadsConfigured : true,
      settings: {
        competitionId: data.settings?.competitionId || competitionId,
        isOpen: Boolean(data.settings?.isOpen),
        closesAt: data.settings?.closesAt || null,
        closedReason: data.settings?.closedReason || null,
        customQuestions: Array.isArray(data.settings?.customQuestions)
          ? data.settings.customQuestions
          : [],
        updatedAt: data.settings?.updatedAt,
      },
      error: data.error,
    };
  } catch (err: any) {
    return {
      configured: false,
      settings: {
        competitionId,
        isOpen: false,
        closesAt: null,
        closedReason: null,
        customQuestions: [],
      },
      error: err.message || 'Unable to load Expression of Interest settings.',
    };
  }
}

export function validateSingleQuestionAnswer(
  q: InterestQuestion,
  rawAnswer: InterestAnswerValue | undefined
): string | null {
  if (q.type === 'file_upload') {
    const files = Array.isArray(rawAnswer) ? (rawAnswer as InterestUploadedFileRef[]) : [];
    if (q.required && files.length === 0) {
      return 'Please upload at least one required file.';
    }
    const maxFiles = Math.max(1, Math.min(5, Number(q.maxFiles) || 1));
    if (files.length > maxFiles) {
      return `You can upload at most ${maxFiles} file(s).`;
    }
    return null;
  }

  if (q.type === 'checkboxes') {
    const selected = Array.isArray(rawAnswer)
      ? (rawAnswer as unknown[]).map((v) => String(v || '').trim()).filter(Boolean)
      : [];
    if (q.required && selected.length === 0) {
      return 'Please select at least one option.';
    }
    const opts = Array.isArray(q.options) ? q.options : [];
    for (const item of selected) {
      if (opts.includes(item)) continue;
      if (q.allowOther && item.startsWith('Other:')) {
        const otherDetail = item.slice('Other:'.length).trim();
        if (!otherDetail) {
          return 'Please specify your "Other" response.';
        }
        if (otherDetail.length > 300) {
          return 'Your "Other" response must be 300 characters or fewer.';
        }
        continue;
      }
      return 'One or more selected options are invalid.';
    }
    return null;
  }

  if (q.type === 'linear_scale') {
    const min = Number.isInteger(q.scaleMin) ? Number(q.scaleMin) : 1;
    const max = Number.isInteger(q.scaleMax) ? Number(q.scaleMax) : 5;
    if (rawAnswer === undefined || rawAnswer === null || String(rawAnswer).trim() === '') {
      return q.required ? 'Please select a value on the scale.' : null;
    }
    const num = Number(rawAnswer);
    if (!Number.isInteger(num) || num < min || num > max) {
      return `Please choose a value between ${min} and ${max}.`;
    }
    return null;
  }

  if (q.type === 'rating') {
    const max = Number.isInteger(q.ratingMax) ? Number(q.ratingMax) : 5;
    if (rawAnswer === undefined || rawAnswer === null || String(rawAnswer).trim() === '') {
      return q.required ? 'Please select a star rating.' : null;
    }
    const num = Number(rawAnswer);
    if (!Number.isInteger(num) || num < 1 || num > max) {
      return `Please choose a rating between 1 and ${max} stars.`;
    }
    return null;
  }

  // String-based question types
  const str = typeof rawAnswer === 'string' ? rawAnswer.trim() : '';
  if (q.required && !str) {
    return 'This question is required.';
  }
  if (!str) return null;

  if (q.type === 'short_text' && str.length > 300) {
    return 'Answer must be 300 characters or fewer.';
  }
  if (q.type === 'long_text' && str.length > 4000) {
    return 'Answer must be 4000 characters or fewer.';
  }
  if (q.type === 'yes_no' && str !== 'Yes' && str !== 'No') {
    return 'Please select Yes or No.';
  }
  if (q.type === 'multiple_choice' || q.type === 'dropdown') {
    const opts = Array.isArray(q.options) ? q.options : [];
    if (!opts.includes(str)) {
      if (q.allowOther && str.startsWith('Other:')) {
        const otherDetail = str.slice('Other:'.length).trim();
        if (!otherDetail) {
          return 'Please specify your "Other" response.';
        }
        if (otherDetail.length > 300) {
          return 'Your "Other" response must be 300 characters or fewer.';
        }
      } else {
        return 'Please choose one of the listed options.';
      }
    }
  }
  if (q.type === 'date' && !isValidIsoCalendarDate(str)) {
    return 'Please enter a valid calendar date.';
  }
  if (q.type === 'time' && !isValidTime24h(str)) {
    return 'Please enter a valid time (HH:MM).';
  }

  return null;
}

export function validateInterestSubmission(
  payload: InterestSubmissionPayload,
  questions: InterestQuestion[]
): Record<string, string> {
  const errors: Record<string, string> = {};

  if (!payload.fullName || payload.fullName.trim().length < 2) {
    errors.fullName = 'Please enter your full name (at least 2 characters).';
  } else if (payload.fullName.trim().length > 200) {
    errors.fullName = 'Full name must be 200 characters or fewer.';
  }

  const normalizedEmail = (payload.email || '').trim().toLowerCase();
  if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    errors.email = 'Please enter a valid email address.';
  }

  const cleanPhone = (payload.phoneNumber || '').trim();
  const phoneDigits = cleanPhone.replace(/\D/g, '');
  if (!cleanPhone || phoneDigits.length < 7) {
    errors.phoneNumber = 'Please enter a valid phone number (at least 7 digits).';
  } else if (cleanPhone.length > 40) {
    errors.phoneNumber = 'Phone number must be 40 characters or fewer.';
  }

  if (!payload.level || !ACADEMIC_LEVEL_OPTIONS.includes(payload.level.trim())) {
    errors.level = 'Please select your academic level.';
  }

  questions.forEach((q) => {
    const err = validateSingleQuestionAnswer(q, payload.answers?.[q.id]);
    if (err) {
      errors[`q_${q.id}`] = err;
    }
  });

  return errors;
}

export function validateClientFileBeforeUpload(
  file: File,
  question: InterestQuestion
): string | null {
  if (!file || file.size <= 0) {
    return 'Selected file is empty or unreadable.';
  }

  const maxMb = Math.max(1, Math.min(20, Number(question.maxFileSizeMb) || 5));
  if (file.size > maxMb * 1024 * 1024) {
    return `"${file.name}" (${formatBytesCompact(file.size)}) exceeds the ${maxMb} MB limit.`;
  }

  const allowedTypes =
    Array.isArray(question.allowedFileTypes) && question.allowedFileTypes.length > 0
      ? question.allowedFileTypes.map((t) => t.toLowerCase().replace(/^\./, ''))
      : ['pdf', 'doc', 'docx'];

  const ext = file.name.includes('.')
    ? file.name.split('.').pop()!.toLowerCase().trim()
    : '';
  const expanded = new Set(allowedTypes);
  if (expanded.has('jpg')) expanded.add('jpeg');
  if (expanded.has('jpeg')) expanded.add('jpg');

  if (!ext || !expanded.has(ext)) {
    return `"${file.name}" is not an accepted file type. Allowed: ${allowedTypes
      .map((t) => `.${t}`)
      .join(', ')}.`;
  }

  return null;
}

export function uploadInterestFile(
  competitionId: string,
  questionId: string,
  file: File,
  onProgress?: (percent: number) => void
): Promise<{
  success: boolean;
  file?: InterestUploadedFileRef;
  code?: string;
  error?: string;
}> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open(
      'POST',
      `/api/competitions/${encodeURIComponent(competitionId)}/interest/upload`
    );
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    xhr.setRequestHeader('x-question-id', questionId);
    xhr.setRequestHeader('x-file-name', encodeURIComponent(file.name));
    if (file.type) {
      xhr.setRequestHeader('x-file-mime', file.type);
    }

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && onProgress) {
        const pct = Math.min(99, Math.max(1, Math.round((evt.loaded / evt.total) * 100)));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      let data: any = {};
      try {
        data = JSON.parse(xhr.responseText || '{}');
      } catch (_) {}

      if (xhr.status >= 200 && xhr.status < 300 && data.success && data.file) {
        onProgress?.(100);
        resolve({ success: true, file: data.file });
      } else {
        resolve({
          success: false,
          code: data.code || 'SERVER_ERROR',
          error: data.error || `Upload failed (status ${xhr.status}).`,
        });
      }
    };

    xhr.onerror = () => {
      resolve({
        success: false,
        code: 'SERVER_ERROR',
        error: 'Network error while uploading file. Please try again.',
      });
    };

    xhr.send(file);
  });
}

export async function removePendingInterestFile(
  competitionId: string,
  uploadId: string,
  deleteToken?: string
): Promise<{ success: boolean; error?: string }> {
  if (!deleteToken) {
    return { success: true };
  }
  try {
    const res = await fetch(
      `/api/competitions/${encodeURIComponent(competitionId)}/interest/upload/${encodeURIComponent(uploadId)}`,
      {
        method: 'DELETE',
        headers: { 'x-delete-token': deleteToken },
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { success: false, error: data.error || 'Could not remove file.' };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Network error removing file.' };
  }
}

export function serializeAnswersForSubmission(
  answers: Record<string, InterestAnswerValue>,
  questions: InterestQuestion[]
): Record<string, any> {
  const serialized: Record<string, any> = {};
  questions.forEach((q) => {
    const val = answers?.[q.id];
    if (val === undefined || val === null) return;

    if (q.type === 'file_upload') {
      const refs = Array.isArray(val) ? (val as InterestUploadedFileRef[]) : [];
      const ids = refs.map((r) => r?.uploadId).filter(Boolean);
      if (ids.length > 0) {
        serialized[q.id] = ids;
      }
      return;
    }

    if (q.type === 'checkboxes') {
      const arr = Array.isArray(val)
        ? (val as unknown[]).map((v) => String(v || '').trim()).filter(Boolean)
        : [];
      if (arr.length > 0) {
        serialized[q.id] = arr;
      }
      return;
    }

    if (q.type === 'linear_scale' || q.type === 'rating') {
      const rawStr = String(val).trim();
      if (rawStr !== '') {
        serialized[q.id] = Number(rawStr);
      }
      return;
    }

    const str = String(val).trim();
    if (str !== '') {
      serialized[q.id] = str;
    }
  });
  return serialized;
}

export async function submitStudentInterest(
  payload: InterestSubmissionPayload,
  questions: InterestQuestion[] = []
): Promise<InterestSubmissionResponse> {
  try {
    const preparedAnswers =
      questions.length > 0
        ? serializeAnswersForSubmission(payload.answers || {}, questions)
        : payload.answers || {};

    const res = await fetch(
      `/api/competitions/${encodeURIComponent(payload.competitionId)}/interest`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: payload.fullName.trim(),
          email: payload.email.trim().toLowerCase(),
          phoneNumber: payload.phoneNumber.trim(),
          level: payload.level.trim(),
          answers: preparedAnswers,
        }),
      }
    );

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        success: false,
        code: data.code || 'SERVER_ERROR',
        closedReason: data.closedReason || null,
        closesAt: data.closesAt || null,
        error: data.error || `Submission failed (status ${res.status}).`,
      };
    }

    return {
      success: true,
      submissionId: data.submissionId,
      competitionId: data.competitionId || payload.competitionId,
      submittedAt: data.submittedAt,
      whatsappGroupUrl: data.whatsappGroupUrl || null,
    };
  } catch (err: any) {
    return {
      success: false,
      code: 'SERVER_ERROR',
      error: err.message || 'Network error while submitting your expression of interest.',
    };
  }
}
