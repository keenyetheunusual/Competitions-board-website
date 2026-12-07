import { SupabaseClient } from '@supabase/supabase-js';
import {
  AdminInterestSettings,
  InterestQuestion,
  InterestSubmissionRecord,
  InterestUploadedFileRef,
} from '../types/competition';
import { formatDateDdmmyyyy } from '../utils/dateFormat';
import {
  isEoiDeadlineExpired,
  parseEoiTimestampMs,
} from '../utils/eoiDeadline';
import { formatBytesCompact, EOI_FILE_TYPE_PRESETS } from './interestService';

const VALID_FILE_TYPE_KEYS = new Set(EOI_FILE_TYPE_PRESETS.map((p) => p.key));

function isSchemaMissingError(error: any): boolean {
  if (!error) return false;
  const msg = String(error.message || '').toLowerCase();
  const code = String(error.code || '');
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    (msg.includes('does not exist') && !msg.includes('closes_at')) ||
    msg.includes('could not find the table') ||
    (msg.includes('schema cache') && !msg.includes('closes_at'))
  );
}

function isMissingClosesAtColumnError(error: any): boolean {
  if (!error) return false;
  const msg = String(error.message || '').toLowerCase();
  const code = String(error.code || '');
  return code === '42703' || code === 'PGRST204' || msg.includes('closes_at');
}

function mapSettingsRow(row: any): AdminInterestSettings {
  return {
    competitionId: row.competition_id,
    isOpen: Boolean(row.is_open),
    closesAt: row.closes_at ? String(row.closes_at) : null,
    whatsappGroupUrl: row.whatsapp_group_url || '',
    customQuestions: Array.isArray(row.custom_questions) ? row.custom_questions : [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapSubmissionRow(row: any): InterestSubmissionRecord {
  return {
    id: row.id,
    competitionId: row.competition_id,
    fullName: row.full_name,
    email: row.email,
    normalizedEmail: row.normalized_email || (row.email || '').trim().toLowerCase(),
    phoneNumber: row.phone_number,
    level: row.level,
    answers:
      row.answers && typeof row.answers === 'object' && !Array.isArray(row.answers)
        ? row.answers
        : {},
    submittedAt: row.submitted_at,
  };
}

export async function fetchAllAdminInterestSettings(
  client: SupabaseClient
): Promise<{
  settingsMap: Record<string, AdminInterestSettings>;
  schemaPending?: boolean;
  error?: string;
}> {
  try {
    const { data, error } = await client
      .from('competition_interest_settings')
      .select('*');

    if (error) {
      if (isSchemaMissingError(error)) {
        return { settingsMap: {}, schemaPending: true };
      }
      return { settingsMap: {}, error: error.message };
    }

    const settingsMap: Record<string, AdminInterestSettings> = {};
    (data || []).forEach((row: any) => {
      const mapped = mapSettingsRow(row);
      settingsMap[mapped.competitionId] = mapped;
    });

    return { settingsMap };
  } catch (err: any) {
    return {
      settingsMap: {},
      error: err.message || 'Failed to load interest settings.',
    };
  }
}

export async function fetchAdminInterestSubmissions(
  client: SupabaseClient,
  competitionId?: string
): Promise<{
  submissions: InterestSubmissionRecord[];
  schemaPending?: boolean;
  error?: string;
}> {
  try {
    let query = client
      .from('competition_interest_submissions')
      .select('*')
      .order('submitted_at', { ascending: false });

    if (competitionId && competitionId !== 'ALL') {
      query = query.eq('competition_id', competitionId);
    }

    const { data, error } = await query;

    if (error) {
      if (isSchemaMissingError(error)) {
        return { submissions: [], schemaPending: true };
      }
      return { submissions: [], error: error.message };
    }

    return {
      submissions: (data || []).map(mapSubmissionRow),
    };
  } catch (err: any) {
    return {
      submissions: [],
      error: err.message || 'Failed to load student submissions.',
    };
  }
}

export function validateAdminInterestSettings(
  settings: AdminInterestSettings
): string | null {
  if (settings.closesAt !== undefined && settings.closesAt !== null && settings.closesAt !== '') {
    const parsedMs = parseEoiTimestampMs(settings.closesAt);
    if (parsedMs === null) {
      return 'EOI Closing Date & Time must be a valid date and time.';
    }
    if (settings.isOpen && isEoiDeadlineExpired(settings.closesAt)) {
      return 'Cannot keep or reopen an EOI form with an expired deadline. Set a new future EOI Closing Date & Time (Africa/Lagos) or clear the expired deadline first.';
    }
  }

  const url = (settings.whatsappGroupUrl || '').trim();
  if (url && !/^https?:\/\/\S+$/i.test(url)) {
    return 'WhatsApp invitation link must be a valid URL starting with https:// or http://';
  }

  if (settings.customQuestions.length > 30) {
    return 'A maximum of 30 custom questions can be configured per competition.';
  }

  for (let i = 0; i < settings.customQuestions.length; i++) {
    const q = settings.customQuestions[i];
    const label = (q.label || '').trim();
    if (!label) {
      return `Question #${i + 1} requires a question title/label.`;
    }
    if (label.length > 300) {
      return `Question #${i + 1} title must be 300 characters or fewer.`;
    }
    if (q.description && q.description.trim().length > 500) {
      return `Description for "${label}" must be 500 characters or fewer.`;
    }

    if (
      q.type === 'multiple_choice' ||
      q.type === 'checkboxes' ||
      q.type === 'dropdown'
    ) {
      const validOpts = (q.options || []).map((o) => o.trim()).filter(Boolean);
      const minRequired = q.allowOther ? 1 : 2;
      if (validOpts.length < minRequired) {
        return `"${label}" requires at least ${minRequired} option(s).`;
      }
      if (validOpts.length > 25) {
        return `"${label}" cannot have more than 25 options.`;
      }
      if (validOpts.some((o) => o.length > 200)) {
        return `Options in "${label}" must each be 200 characters or fewer.`;
      }
    }

    if (q.type === 'file_upload') {
      const types = (q.allowedFileTypes || []).map((t) => t.toLowerCase().trim()).filter(Boolean);
      if (types.length === 0) {
        return `File upload question "${label}" must specify at least 1 allowed file type.`;
      }
      if (types.some((t) => !VALID_FILE_TYPE_KEYS.has(t))) {
        return `File upload question "${label}" contains an unsupported file type.`;
      }
      const maxSize = Number(q.maxFileSizeMb);
      if (!Number.isInteger(maxSize) || maxSize < 1 || maxSize > 20) {
        return `File upload question "${label}" must set a max file size between 1 and 20 MB.`;
      }
      const maxFiles = Number(q.maxFiles);
      if (!Number.isInteger(maxFiles) || maxFiles < 1 || maxFiles > 5) {
        return `File upload question "${label}" must set max files between 1 and 5.`;
      }
    }

    if (q.type === 'linear_scale') {
      const min = Number(q.scaleMin);
      const max = Number(q.scaleMax);
      if (!Number.isInteger(min) || min < 0 || min > 5) {
        return `Linear scale "${label}" minimum must be an integer between 0 and 5.`;
      }
      if (!Number.isInteger(max) || max < 2 || max > 10 || min >= max) {
        return `Linear scale "${label}" maximum must be greater than minimum (up to 10).`;
      }
      if (q.scaleMinLabel && q.scaleMinLabel.trim().length > 80) {
        return `Linear scale "${label}" start label must be 80 characters or fewer.`;
      }
      if (q.scaleMaxLabel && q.scaleMaxLabel.trim().length > 80) {
        return `Linear scale "${label}" end label must be 80 characters or fewer.`;
      }
    }

    if (q.type === 'rating') {
      const rMax = Number(q.ratingMax);
      if (!Number.isInteger(rMax) || rMax < 3 || rMax > 10) {
        return `Star rating "${label}" maximum stars must be between 3 and 10.`;
      }
    }
  }

  return null;
}

export function sanitizeQuestionsForStorage(
  questions: InterestQuestion[]
): InterestQuestion[] {
  return questions.map((q) => {
    const base: InterestQuestion = {
      id: q.id,
      label: q.label.trim(),
      type: q.type,
      required: Boolean(q.required),
    };

    if (q.description && q.description.trim()) {
      base.description = q.description.trim();
    }

    if ((q.type === 'short_text' || q.type === 'long_text') && q.placeholder?.trim()) {
      base.placeholder = q.placeholder.trim();
    }

    if (q.type === 'multiple_choice' || q.type === 'checkboxes' || q.type === 'dropdown') {
      base.options = (q.options || []).map((o) => o.trim()).filter(Boolean);
      if (q.allowOther) {
        base.allowOther = true;
      }
    }

    if (q.type === 'file_upload') {
      base.allowedFileTypes = (q.allowedFileTypes || ['pdf'])
        .map((t) => t.toLowerCase().trim())
        .filter((t) => VALID_FILE_TYPE_KEYS.has(t));
      base.maxFileSizeMb = Math.max(1, Math.min(20, Math.round(Number(q.maxFileSizeMb) || 5)));
      base.maxFiles = Math.max(1, Math.min(5, Math.round(Number(q.maxFiles) || 1)));
    }

    if (q.type === 'linear_scale') {
      base.scaleMin = Number.isInteger(q.scaleMin) ? Number(q.scaleMin) : 1;
      base.scaleMax = Number.isInteger(q.scaleMax) ? Number(q.scaleMax) : 5;
      if (q.scaleMinLabel?.trim()) base.scaleMinLabel = q.scaleMinLabel.trim();
      if (q.scaleMaxLabel?.trim()) base.scaleMaxLabel = q.scaleMaxLabel.trim();
    }

    if (q.type === 'rating') {
      base.ratingMax = Math.max(3, Math.min(10, Math.round(Number(q.ratingMax) || 5)));
    }

    return base;
  });
}

export async function upsertAdminInterestSettings(
  client: SupabaseClient,
  settings: AdminInterestSettings
): Promise<{
  success: boolean;
  data?: AdminInterestSettings;
  error?: string;
}> {
  const validationError = validateAdminInterestSettings(settings);
  if (validationError) {
    return { success: false, error: validationError };
  }

  const sanitizedQuestions = sanitizeQuestionsForStorage(settings.customQuestions);
  const normalizedClosesAt = settings.closesAt ? String(settings.closesAt).trim() : null;

  try {
    const payload = {
      competition_id: settings.competitionId,
      is_open: Boolean(settings.isOpen),
      closes_at: normalizedClosesAt,
      whatsapp_group_url: settings.whatsappGroupUrl.trim() || null,
      custom_questions: sanitizedQuestions,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await client
      .from('competition_interest_settings')
      .upsert(payload, { onConflict: 'competition_id' })
      .select('*')
      .single();

    if (error) {
      if (isMissingClosesAtColumnError(error)) {
        if (normalizedClosesAt) {
          return {
            success: false,
            error:
              'Database update required: run the Phase 5C.5 SQL migration to add closes_at before saving an EOI closing deadline.',
          };
        }

        // Pre-migration compatibility when no deadline is set
        const legacyPayload = {
          competition_id: settings.competitionId,
          is_open: Boolean(settings.isOpen),
          whatsapp_group_url: settings.whatsappGroupUrl.trim() || null,
          custom_questions: sanitizedQuestions,
          updated_at: new Date().toISOString(),
        };
        const { data: legacyData, error: legacyErr } = await client
          .from('competition_interest_settings')
          .upsert(legacyPayload, { onConflict: 'competition_id' })
          .select('*')
          .single();

        if (legacyErr) {
          return { success: false, error: legacyErr.message };
        }
        return { success: true, data: mapSettingsRow(legacyData) };
      }

      return { success: false, error: error.message };
    }

    return {
      success: true,
      data: mapSettingsRow(data),
    };
  } catch (err: any) {
    return {
      success: false,
      error: err.message || 'Failed to save Expression of Interest settings.',
    };
  }
}

export async function toggleInterestFormStatus(
  client: SupabaseClient,
  competitionId: string,
  nextOpen: boolean,
  existing?: AdminInterestSettings,
  overrideClosesAt?: string | null
): Promise<{
  success: boolean;
  data?: AdminInterestSettings;
  error?: string;
}> {
  const nextClosesAt =
    overrideClosesAt !== undefined ? overrideClosesAt : existing?.closesAt ?? null;

  return upsertAdminInterestSettings(client, {
    competitionId,
    isOpen: nextOpen,
    closesAt: nextClosesAt,
    whatsappGroupUrl: existing?.whatsappGroupUrl || '',
    customQuestions: existing?.customQuestions || [],
  });
}

export async function fetchAdminSignedDownloadUrl(
  client: SupabaseClient,
  params: {
    uploadId?: string;
    storagePath?: string;
    submissionId?: string;
  }
): Promise<{ success: boolean; signedUrl?: string; filename?: string; error?: string }> {
  try {
    const { data: sessionData } = await client.auth.getSession();
    const token = sessionData?.session?.access_token;
    if (!token) {
      return { success: false, error: 'Administrator session expired. Please sign in again.' };
    }

    const res = await fetch('/api/admin/interest/files/signed-url', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(params),
    });

    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success && data.signedUrl) {
      return {
        success: true,
        signedUrl: data.signedUrl,
        filename: data.filename,
      };
    }

    // Fallback to direct authenticated admin Storage signed URL if RLS storage policy allows
    if (params.storagePath) {
      const { data: fallbackData, error: fallbackErr } = await client.storage
        .from('eoi-documents')
        .createSignedUrl(params.storagePath, 60);
      if (!fallbackErr && fallbackData?.signedUrl) {
        return { success: true, signedUrl: fallbackData.signedUrl };
      }
    }

    return {
      success: false,
      error: data.error || `Failed to generate download link (status ${res.status}).`,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err.message || 'Unexpected error generating secure download link.',
    };
  }
}

export async function cleanupAdminPendingUploads(
  client: SupabaseClient,
  olderThanHours = 24
): Promise<{ success: boolean; cleanedCount?: number; error?: string }> {
  try {
    const { data: sessionData } = await client.auth.getSession();
    const token = sessionData?.session?.access_token;
    if (!token) {
      return { success: false, error: 'Administrator session expired.' };
    }

    const res = await fetch('/api/admin/interest/cleanup-uploads', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ olderThanHours }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      return { success: false, error: data.error || 'Cleanup failed.' };
    }
    return { success: true, cleanedCount: data.cleanedCount ?? 0 };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to clean up pending uploads.' };
  }
}

export interface DeleteAdminInterestSubmissionResult {
  success: boolean;
  deletedSubmissionId?: string;
  deletedUploadRecordsCount?: number;
  deletedStorageFilesCount?: number;
  code?: string;
  partialStorageDeleted?: boolean;
  error?: string;
}

export async function deleteAdminInterestSubmission(
  client: SupabaseClient,
  submissionId: string
): Promise<DeleteAdminInterestSubmissionResult> {
  const cleanId = (submissionId || '').trim();
  if (!cleanId) {
    return { success: false, error: 'Missing submission ID.' };
  }

  try {
    const { data: sessionData } = await client.auth.getSession();
    const token = sessionData?.session?.access_token;
    if (!token) {
      return { success: false, error: 'Administrator session expired. Please sign in again.' };
    }

    const res = await fetch(
      `/api/admin/interest/submissions/${encodeURIComponent(cleanId)}`,
      {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      return {
        success: false,
        code: data.code,
        partialStorageDeleted: Boolean(data.partialStorageDeleted),
        error:
          data.error ||
          `Failed to delete Expression of Interest submission (status ${res.status}).`,
      };
    }

    return {
      success: true,
      deletedSubmissionId: data.deletedSubmissionId || cleanId,
      deletedUploadRecordsCount: data.deletedUploadRecordsCount ?? 0,
      deletedStorageFilesCount: data.deletedStorageFilesCount ?? 0,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Unexpected error deleting submission.',
    };
  }
}

export function isFileUploadAnswerArray(val: unknown): val is InterestUploadedFileRef[] {
  return (
    Array.isArray(val) &&
    val.length > 0 &&
    val.every((item) => item && typeof item === 'object' && 'originalFilename' in item)
  );
}

export function formatInterestAnswerText(
  val: unknown,
  question?: InterestQuestion
): string {
  if (val === undefined || val === null) return '';

  if (isFileUploadAnswerArray(val)) {
    return val
      .map((f) => `${f.originalFilename} (${formatBytesCompact(f.fileSizeBytes)})`)
      .join('; ');
  }

  if (Array.isArray(val)) {
    return val.map((v) => String(v ?? '')).filter(Boolean).join('; ');
  }

  if (question?.type === 'rating' && typeof val === 'number') {
    const max = question.ratingMax || 5;
    return `${val} / ${max} stars`;
  }

  if (question?.type === 'linear_scale' && typeof val === 'number') {
    const min = question.scaleMin ?? 1;
    const max = question.scaleMax ?? 5;
    return `${val} (scale ${min}–${max})`;
  }

  if (question?.type === 'date' && typeof val === 'string') {
    return formatDateDdmmyyyy(val, val);
  }

  if (typeof val === 'object') {
    return JSON.stringify(val);
  }

  return String(val);
}

function escapeCsvCell(raw: unknown): string {
  const str = String(raw ?? '');
  // Prevent CSV spreadsheet formula injection
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildSubmissionsCsv(
  submissions: InterestSubmissionRecord[],
  questions: InterestQuestion[],
  competitionNameLookup?: Record<string, string>
): string {
  const questionMap = new Map<string, InterestQuestion>();
  questions.forEach((q) => questionMap.set(q.id, q));

  const questionIds = questions.map((q) => q.id);
  const extraKeys: string[] = [];
  submissions.forEach((sub) => {
    Object.keys(sub.answers || {}).forEach((k) => {
      if (!questionIds.includes(k) && !extraKeys.includes(k)) {
        extraKeys.push(k);
      }
    });
  });

  const headers = [
    'Submission ID',
    'Competition',
    'Full Name',
    'Email Address',
    'Phone Number',
    'Level',
    'Submitted Date (DD/MM/YYYY)',
    ...questions.map((q) => q.label),
    ...extraKeys.map((k) => `Additional Question (${k})`),
  ];

  const rows = submissions.map((sub) => {
    const compLabel = competitionNameLookup?.[sub.competitionId] || sub.competitionId;
    const submittedFormatted = formatDateDdmmyyyy(sub.submittedAt, sub.submittedAt);
    return [
      sub.id,
      compLabel,
      sub.fullName,
      sub.email,
      sub.phoneNumber,
      sub.level,
      submittedFormatted,
      ...questions.map((q) => formatInterestAnswerText(sub.answers?.[q.id], q)),
      ...extraKeys.map((k) => formatInterestAnswerText(sub.answers?.[k], questionMap.get(k))),
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
}
