import { SupabaseClient } from '@supabase/supabase-js';
import {
  CompetitionDocumentDbRecord,
  DocumentMetadataFormData,
  DocumentType,
} from '../types/competition';

export const STORAGE_BUCKET_NAME = 'competition-documents';

export const DOCUMENT_TYPES: DocumentType[] = [
  'Moot Problem',
  'Competition Rules',
  'Clarifications',
  'Memorial Template',
  'Scoresheet Guidelines',
  'Other',
];

export const DEFAULT_ACCEPTED_EXTENSIONS = [
  '.pdf',
  '.doc',
  '.docx',
  '.ppt',
  '.pptx',
  '.xls',
  '.xlsx',
  '.odt',
  '.rtf',
  '.txt',
];

export const DEFAULT_ACCEPTED_MIME_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.oasis.opendocument.text',
  'application/rtf',
  'text/rtf',
  'text/plain',
];

export interface StorageBucketConfig {
  bucketName: string;
  isPublic: boolean;
  fileSizeLimitBytes: number | null;
  allowedMimeTypes: string[] | null;
  source: 'bucket-metadata' | 'default-policy';
}

/**
 * Formats byte size into human-readable string (e.g., "1.4 MB", "420 KB").
 */
export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return 'N/A';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  const gb = mb / 1024;
  return `${gb.toFixed(2)} GB`;
}

/**
 * Sanitizes a filename for predictable, collision-safe Supabase Storage keys.
 */
export function sanitizeFilename(filename: string): string {
  const parts = filename.trim().split('.');
  const ext = parts.length > 1 ? '.' + parts.pop()!.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() : '';
  const base = parts
    .join('.')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

  return `${base || 'document'}${ext}`;
}

/**
 * Builds a predictable, collision-safe storage path scoped to the competition.
 */
export function buildStoragePath(competitionId: string, filename: string): string {
  const safeCompId = competitionId.replace(/[^a-zA-Z0-9_-]/g, '-');
  const safeName = sanitizeFilename(filename);
  const timestamp = Date.now();
  const randomSuffix = Math.random().toString(36).substring(2, 7);
  return `${safeCompId}/${timestamp}-${randomSuffix}-${safeName}`;
}

/**
 * Inspects the existing `competition-documents` bucket metadata if accessible via the authenticated client.
 */
export async function getStorageBucketConfig(client: SupabaseClient): Promise<StorageBucketConfig> {
  try {
    const { data, error } = await client.storage.getBucket(STORAGE_BUCKET_NAME);
    if (!error && data) {
      return {
        bucketName: data.name || STORAGE_BUCKET_NAME,
        isPublic: Boolean(data.public),
        fileSizeLimitBytes: typeof data.file_size_limit === 'number' ? data.file_size_limit : null,
        allowedMimeTypes: Array.isArray(data.allowed_mime_types) && data.allowed_mime_types.length > 0
          ? data.allowed_mime_types
          : null,
        source: 'bucket-metadata',
      };
    }
  } catch (_) {}

  // Fallback when storage.buckets table metadata is restricted by RLS
  return {
    bucketName: STORAGE_BUCKET_NAME,
    isPublic: false,
    fileSizeLimitBytes: 50 * 1024 * 1024, // 50 MB fallback validation
    allowedMimeTypes: null,
    source: 'default-policy',
  };
}

/**
 * Validates file type and file size against the Storage bucket limits.
 */
export function validateDocumentFile(
  file: File,
  bucketConfig: StorageBucketConfig
): { valid: boolean; error?: string } {
  if (!file) {
    return { valid: false, error: 'Please select a file to upload.' };
  }

  if (file.size <= 0) {
    return { valid: false, error: 'Selected file appears to be empty (0 bytes).' };
  }

  const maxBytes = bucketConfig.fileSizeLimitBytes ?? 50 * 1024 * 1024;
  if (file.size > maxBytes) {
    return {
      valid: false,
      error: `File size (${formatFileSize(file.size)}) exceeds the maximum allowed limit of ${formatFileSize(maxBytes)}.`,
    };
  }

  const lowerName = file.name.toLowerCase();
  const hasAllowedExtension = DEFAULT_ACCEPTED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));

  if (bucketConfig.allowedMimeTypes && bucketConfig.allowedMimeTypes.length > 0) {
    const mimeMatched = bucketConfig.allowedMimeTypes.some((allowed) => {
      if (allowed.endsWith('/*')) {
        return file.type.startsWith(allowed.replace('/*', '/'));
      }
      return file.type === allowed;
    });
    if (!mimeMatched) {
      return {
        valid: false,
        error: `File type "${file.type || 'unknown'}" is not allowed by bucket policy (${bucketConfig.allowedMimeTypes.join(', ')}).`,
      };
    }
  } else {
    const hasAllowedMime = !file.type || DEFAULT_ACCEPTED_MIME_TYPES.includes(file.type);
    if (!hasAllowedExtension && !hasAllowedMime) {
      return {
        valid: false,
        error: `Unsupported file format. Accepted formats: ${DEFAULT_ACCEPTED_EXTENSIONS.join(', ')}.`,
      };
    }
  }

  return { valid: true };
}

/**
 * Requests a short-lived signed download URL for a competition document via the admin backend endpoint.
 * Works for both published and unpublished (draft) competitions when authenticated as an administrator.
 */
export async function fetchAdminCompetitionDocumentSignedUrl(
  client: SupabaseClient,
  params: {
    competitionId: string;
    documentId: string;
    download?: boolean;
  }
): Promise<{ success: boolean; signedUrl?: string; filename?: string; error?: string }> {
  try {
    const { data: sessionData } = await client.auth.getSession();
    const token = sessionData?.session?.access_token;
    if (!token) {
      return { success: false, error: 'Administrator session expired. Please sign in again.' };
    }

    const res = await fetch('/api/admin/documents/signed-url', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        competitionId: params.competitionId,
        documentId: params.documentId,
        download: params.download !== false,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success && data.signedUrl) {
      return {
        success: true,
        signedUrl: data.signedUrl,
        filename: data.filename,
      };
    }

    return {
      success: false,
      error: data.error || `Failed to generate secure document link (status ${res.status}).`,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err.message || 'Unexpected error generating secure document download link.',
    };
  }
}

/**
 * Fetches documents from public.competition_documents using the authenticated admin client.
 */
export async function fetchAdminDocuments(
  client: SupabaseClient,
  competitionId?: string
): Promise<{ documents: CompetitionDocumentDbRecord[]; error?: string }> {
  try {
    let query = client
      .from('competition_documents')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('uploaded_at', { ascending: false });

    if (competitionId && competitionId !== 'ALL') {
      query = query.eq('competition_id', competitionId);
    }

    const { data, error } = await query;

    if (error) {
      return { documents: [], error: error.message };
    }

    return { documents: (data || []) as CompetitionDocumentDbRecord[] };
  } catch (err: any) {
    return { documents: [], error: err.message || 'Failed to fetch competition documents' };
  }
}

export interface UploadDocumentParams {
  competitionId: string;
  title: string;
  type: DocumentType;
  description?: string;
  sortOrder?: number;
  file: File;
}

/**
 * Two-step verified upload:
 * 1. Uploads binary object to Storage bucket `competition-documents`.
 * 2. Inserts verified metadata record into `public.competition_documents`.
 * Automatically rolls back the Storage object if step 2 fails so no orphaned file remains.
 */
export async function uploadCompetitionDocument(
  client: SupabaseClient,
  params: UploadDocumentParams,
  onStageChange?: (stage: 'validating' | 'uploading-storage' | 'saving-metadata' | 'verifying') => void
): Promise<{ success: boolean; data?: CompetitionDocumentDbRecord; error?: string }> {
  try {
    onStageChange?.('validating');

    if (!params.competitionId?.trim()) {
      return { success: false, error: 'Please select a competition.' };
    }
    if (!params.title?.trim()) {
      return { success: false, error: 'Document title is required.' };
    }
    if (!DOCUMENT_TYPES.includes(params.type)) {
      return { success: false, error: `Invalid document type: ${params.type}` };
    }

    const bucketConfig = await getStorageBucketConfig(client);
    const validation = validateDocumentFile(params.file, bucketConfig);
    if (!validation.valid) {
      return { success: false, error: validation.error };
    }

    const storagePath = buildStoragePath(params.competitionId, params.file.name);

    // Step 1: Upload to Supabase Storage
    onStageChange?.('uploading-storage');
    const { data: storageData, error: storageError } = await client.storage
      .from(STORAGE_BUCKET_NAME)
      .upload(storagePath, params.file, {
        contentType: params.file.type || undefined,
        cacheControl: '3600',
        upsert: false,
      });

    if (storageError || !storageData?.path) {
      return {
        success: false,
        error: storageError?.message || 'Storage upload failed before completion.',
      };
    }

    // Step 2: Insert metadata into public.competition_documents
    onStageChange?.('saving-metadata');
    const payload = {
      competition_id: params.competitionId.trim(),
      title: params.title.trim(),
      type: params.type,
      filename: params.file.name,
      storage_path: storageData.path,
      file_size_bytes: params.file.size,
      size_display: formatFileSize(params.file.size),
      description: params.description?.trim() || null,
      sort_order: Number.isFinite(params.sortOrder) ? Number(params.sortOrder) : 0,
    };

    const { data: dbData, error: dbError } = await client
      .from('competition_documents')
      .insert([payload])
      .select('*')
      .single();

    if (dbError || !dbData) {
      // Rollback Storage upload so no orphaned file remains
      const { error: cleanupError } = await client.storage
        .from(STORAGE_BUCKET_NAME)
        .remove([storageData.path]);

      const cleanupNote = cleanupError
        ? ` Additionally, automatic Storage cleanup failed (${cleanupError.message}); path: ${storageData.path}.`
        : ' Uploaded Storage object was automatically rolled back.';

      return {
        success: false,
        error: `Database metadata insert failed (${dbError?.message || 'unknown error'}).${cleanupNote}`,
      };
    }

    onStageChange?.('verifying');
    return { success: true, data: dbData as CompetitionDocumentDbRecord };
  } catch (err: any) {
    return {
      success: false,
      error: err.message || 'Unexpected error during document upload.',
    };
  }
}

/**
 * Updates editable metadata fields (title, type, description, sort_order) on public.competition_documents.
 */
export async function updateCompetitionDocumentMetadata(
  client: SupabaseClient,
  documentId: string,
  updates: Partial<DocumentMetadataFormData>
): Promise<{ success: boolean; data?: CompetitionDocumentDbRecord; error?: string }> {
  try {
    if (!documentId?.trim()) {
      return { success: false, error: 'Document ID is required.' };
    }
    if (updates.title !== undefined && !updates.title.trim()) {
      return { success: false, error: 'Document title cannot be empty.' };
    }
    if (updates.type !== undefined && !DOCUMENT_TYPES.includes(updates.type)) {
      return { success: false, error: 'Invalid document type.' };
    }

    const payload: Record<string, any> = {};
    if (updates.title !== undefined) payload.title = updates.title.trim();
    if (updates.type !== undefined) payload.type = updates.type;
    if (updates.description !== undefined) {
      payload.description = updates.description.trim() || null;
    }
    if (updates.sortOrder !== undefined && Number.isFinite(updates.sortOrder)) {
      payload.sort_order = Number(updates.sortOrder);
    }

    const { data, error } = await client
      .from('competition_documents')
      .update(payload)
      .eq('id', documentId)
      .select('*')
      .single();

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true, data: data as CompetitionDocumentDbRecord };
  } catch (err: any) {
    return {
      success: false,
      error: err.message || 'Unexpected error updating document metadata.',
    };
  }
}

export interface DeleteDocumentResult {
  success: boolean;
  failedStage?: 'storage' | 'database';
  storageDeleted?: boolean;
  error?: string;
}

/**
 * Safely deletes a document:
 * 1. Removes Storage object from `competition-documents` (unless `skipStorage` recovery flag is passed).
 * 2. Removes database record from `public.competition_documents`.
 * Provides granular stage status so partial failures can be retried cleanly without silent orphans.
 */
export async function deleteCompetitionDocument(
  client: SupabaseClient,
  doc: CompetitionDocumentDbRecord,
  options?: { skipStorage?: boolean }
): Promise<DeleteDocumentResult> {
  let storageDeleted = Boolean(options?.skipStorage || !doc.storage_path);

  try {
    if (doc.storage_path && !options?.skipStorage) {
      const { error: storageError } = await client.storage
        .from(STORAGE_BUCKET_NAME)
        .remove([doc.storage_path]);

      if (storageError) {
        const msg = storageError.message || 'Storage object removal failed';
        const isNotFound = msg.toLowerCase().includes('not found') || (storageError as any)?.statusCode === '404';
        if (!isNotFound) {
          return {
            success: false,
            failedStage: 'storage',
            storageDeleted: false,
            error: `Storage deletion failed: ${msg}. The database record was preserved so you can retry safely.`,
          };
        }
      }
      storageDeleted = true;
    }

    const { error: dbError } = await client
      .from('competition_documents')
      .delete()
      .eq('id', doc.id);

    if (dbError) {
      return {
        success: false,
        failedStage: 'database',
        storageDeleted,
        error: `Database record deletion failed: ${dbError.message}.${
          storageDeleted && doc.storage_path
            ? ' The Storage file was already removed; retry deletion to remove the database record.'
            : ''
        }`,
      };
    }

    return { success: true, storageDeleted: true };
  } catch (err: any) {
    return {
      success: false,
      failedStage: storageDeleted ? 'database' : 'storage',
      storageDeleted,
      error: err.message || 'Unexpected failure deleting competition document.',
    };
  }
}
