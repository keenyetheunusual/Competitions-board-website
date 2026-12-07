export interface DeleteInterestSubmissionResult {
  ok: boolean;
  status: number;
  code?:
    | 'VALIDATION_ERROR'
    | 'NOT_FOUND'
    | 'FETCH_FAILED'
    | 'UPLOAD_LOOKUP_FAILED'
    | 'INVALID_STORAGE_BUCKET'
    | 'STORAGE_DELETE_FAILED'
    | 'UPLOAD_RECORDS_DELETE_FAILED'
    | 'SUBMISSION_DELETE_FAILED_AFTER_STORAGE';
  deletedSubmissionId?: string;
  deletedUploadRecordsCount?: number;
  deletedStorageFilesCount?: number;
  partialStorageDeleted?: boolean;
  error?: string;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STORAGE_REMOVE_BATCH_SIZE = 100;

export function isValidSubmissionUuid(value: string): boolean {
  return UUID_REGEX.test((value || '').trim());
}

/**
 * Extracts verified candidate upload IDs stored inside a submission's JSONB answers.
 * Never trusts raw storage paths from request input; only collects upload UUIDs from
 * the database submission row so they can be cross-checked against competition_interest_uploads.
 */
function extractCandidateUploadIdsFromAnswers(answers: unknown): string[] {
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) {
    return [];
  }

  const found = new Set<string>();
  for (const val of Object.values(answers as Record<string, unknown>)) {
    if (!Array.isArray(val)) continue;
    for (const item of val) {
      if (typeof item === 'string' && isValidSubmissionUuid(item)) {
        found.add(item.trim());
      } else if (
        item &&
        typeof item === 'object' &&
        typeof (item as Record<string, unknown>).uploadId === 'string'
      ) {
        const candidate = String((item as Record<string, unknown>).uploadId).trim();
        if (isValidSubmissionUuid(candidate)) {
          found.add(candidate);
        }
      }
    }
  }
  return Array.from(found);
}

/**
 * Deletes a single EOI submission and all associated private storage files & upload-tracking
 * rows in a storage-first, retry-safe sequence:
 *   1. Verify the target submission exists in DB.
 *   2. Look up all associated upload-tracking rows from competition_interest_uploads.
 *   3. Delete associated objects from private eoi-documents Storage bucket first.
 *      (If storage deletion fails, DB rows are left intact so no orphan files are stranded.)
 *   4. Delete associated competition_interest_uploads tracking rows.
 *   5. Delete the competition_interest_submissions row.
 */
export async function executeInterestSubmissionDeletion(
  adminClient: any,
  rawSubmissionId: string,
  expectedBucket = 'eoi-documents'
): Promise<DeleteInterestSubmissionResult> {
  const submissionId = (rawSubmissionId || '').trim();
  if (!isValidSubmissionUuid(submissionId)) {
    return {
      ok: false,
      status: 400,
      code: 'VALIDATION_ERROR',
      error: 'A valid submission ID is required.',
    };
  }

  // 1. Fetch target submission directly from database
  const { data: submissionRow, error: subFetchErr } = await adminClient
    .from('competition_interest_submissions')
    .select('id, competition_id, answers')
    .eq('id', submissionId)
    .maybeSingle();

  if (subFetchErr) {
    return {
      ok: false,
      status: 500,
      code: 'FETCH_FAILED',
      error: subFetchErr.message || 'Failed to look up submission record.',
    };
  }

  if (!submissionRow) {
    return {
      ok: false,
      status: 404,
      code: 'NOT_FOUND',
      error: 'Submission not found or already deleted.',
    };
  }

  // 2. Identify all upload-tracking records associated exclusively with this submission
  const { data: directUploads, error: uploadFetchErr } = await adminClient
    .from('competition_interest_uploads')
    .select('id, competition_id, submission_id, storage_bucket, storage_path')
    .eq('submission_id', submissionId);

  if (uploadFetchErr) {
    return {
      ok: false,
      status: 500,
      code: 'UPLOAD_LOOKUP_FAILED',
      error: uploadFetchErr.message || 'Failed to inspect associated upload records.',
    };
  }

  const uploadRowsById = new Map<string, any>();
  for (const row of directUploads || []) {
    if (row?.id) {
      uploadRowsById.set(String(row.id), row);
    }
  }

  // Cross-check any upload UUIDs inside submissionRow.answers in case a linked upload row
  // exists for the same competition without submission_id populated.
  const answerUploadIds = extractCandidateUploadIdsFromAnswers(submissionRow.answers).filter(
    (id) => !uploadRowsById.has(id)
  );

  if (answerUploadIds.length > 0) {
    const { data: fallbackUploads, error: fallbackErr } = await adminClient
      .from('competition_interest_uploads')
      .select('id, competition_id, submission_id, storage_bucket, storage_path')
      .in('id', answerUploadIds)
      .eq('competition_id', submissionRow.competition_id);

    if (fallbackErr) {
      return {
        ok: false,
        status: 500,
        code: 'UPLOAD_LOOKUP_FAILED',
        error: fallbackErr.message || 'Failed to verify submission upload references.',
      };
    }

    for (const row of fallbackUploads || []) {
      // Strictly avoid touching any record attached to a different submission
      if (row?.id && (!row.submission_id || String(row.submission_id) === submissionId)) {
        uploadRowsById.set(String(row.id), row);
      }
    }
  }

  const verifiedUploads = Array.from(uploadRowsById.values());

  // Validate bucket & storage paths strictly from DB records
  const storagePathsSet = new Set<string>();
  for (const row of verifiedUploads) {
    const bucket = row.storage_bucket ? String(row.storage_bucket).trim() : expectedBucket;
    if (bucket !== expectedBucket) {
      return {
        ok: false,
        status: 500,
        code: 'INVALID_STORAGE_BUCKET',
        error: `Unexpected storage bucket "${bucket}" on upload record; deletion aborted to protect data integrity.`,
      };
    }

    const storagePath = typeof row.storage_path === 'string' ? row.storage_path.trim() : '';
    if (storagePath && !storagePath.includes('..')) {
      storagePathsSet.add(storagePath);
    }
  }

  const storagePaths = Array.from(storagePathsSet);
  const uploadIds = verifiedUploads.map((r) => String(r.id));

  // 3. Phase A: Delete associated files from private Storage bucket BEFORE deleting DB records
  let deletedAnyStorageBatch = false;
  if (storagePaths.length > 0) {
    for (let i = 0; i < storagePaths.length; i += STORAGE_REMOVE_BATCH_SIZE) {
      const batch = storagePaths.slice(i, i + STORAGE_REMOVE_BATCH_SIZE);
      const { error: removeErr } = await adminClient.storage
        .from(expectedBucket)
        .remove(batch);

      if (removeErr) {
        return {
          ok: false,
          status: 502,
          code: 'STORAGE_DELETE_FAILED',
          partialStorageDeleted: deletedAnyStorageBatch,
          error:
            removeErr.message ||
            'Failed to delete associated document(s) from private storage. The submission record was preserved so you can safely retry.',
        };
      }
      deletedAnyStorageBatch = true;
    }
  }

  // 4. Phase B.1: Delete associated upload-tracking rows from database
  if (uploadIds.length > 0) {
    const { error: uploadDelErr } = await adminClient
      .from('competition_interest_uploads')
      .delete()
      .in('id', uploadIds)
      .eq('competition_id', submissionRow.competition_id);

    if (uploadDelErr) {
      return {
        ok: false,
        status: 500,
        code: 'UPLOAD_RECORDS_DELETE_FAILED',
        partialStorageDeleted: storagePaths.length > 0,
        error:
          storagePaths.length > 0
            ? 'Associated files were deleted from private storage, but removing upload tracking records failed. The submission record was preserved; please retry deletion.'
            : uploadDelErr.message || 'Failed to delete upload tracking records.',
      };
    }
  }

  // 5. Phase B.2: Delete the EOI submission row itself
  const { data: deletedRows, error: subDelErr } = await adminClient
    .from('competition_interest_submissions')
    .delete()
    .eq('id', submissionId)
    .select('id');

  if (subDelErr) {
    return {
      ok: false,
      status: 500,
      code: 'SUBMISSION_DELETE_FAILED_AFTER_STORAGE',
      partialStorageDeleted: storagePaths.length > 0,
      error:
        storagePaths.length > 0 || uploadIds.length > 0
          ? 'Associated uploaded files were removed, but deleting the submission record failed. Please retry deleting this submission to finish cleanup.'
          : subDelErr.message || 'Failed to delete the submission record.',
    };
  }

  if (!deletedRows || deletedRows.length === 0) {
    return {
      ok: false,
      status: 404,
      code: 'NOT_FOUND',
      error: 'Submission was not found or has already been deleted.',
    };
  }

  return {
    ok: true,
    status: 200,
    deletedSubmissionId: submissionId,
    deletedUploadRecordsCount: uploadIds.length,
    deletedStorageFilesCount: storagePaths.length,
  };
}
