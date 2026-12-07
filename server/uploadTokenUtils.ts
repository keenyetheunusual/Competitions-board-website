import crypto from 'crypto';

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export interface GeneratedPendingUploadToken {
  deleteToken: string;
  deleteTokenHash: string;
}

/**
 * Generates a high-entropy temporary delete token for a newly uploaded pending EOI file
 * and its SHA-256 hex digest for storage in competition_interest_uploads.delete_token_hash.
 */
export function generatePendingUploadDeleteToken(): GeneratedPendingUploadToken {
  const deleteToken = crypto.randomBytes(24).toString('hex');
  const deleteTokenHash = sha256Hex(deleteToken);
  if (!deleteTokenHash || deleteTokenHash.length !== 64) {
    throw new Error('Failed to generate pending upload delete token hash.');
  }
  return { deleteToken, deleteTokenHash };
}

export interface PendingUploadOwnershipRow {
  status?: unknown;
  submission_id?: unknown;
  delete_token_hash?: unknown;
}

/**
 * Verifies in constant time that a student-supplied x-delete-token authorizes deletion
 * of an uncommitted pending upload row. Attached rows (where delete_token_hash is cleared
 * to NULL upon submission) and rows without a valid hash are strictly rejected.
 */
export function verifyPendingUploadOwnership(
  row: PendingUploadOwnershipRow | null | undefined,
  rawDeleteToken: string
): boolean {
  if (!row || row.status !== 'pending' || row.submission_id) {
    return false;
  }

  const cleanToken = (rawDeleteToken || '').trim();
  if (!cleanToken) {
    return false;
  }

  if (typeof row.delete_token_hash !== 'string' || row.delete_token_hash.length === 0) {
    return false;
  }

  const expectedHash = sha256Hex(cleanToken);
  const storedBuf = Buffer.from(row.delete_token_hash, 'utf8');
  const expectedBuf = Buffer.from(expectedHash, 'utf8');
  if (storedBuf.length !== expectedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(storedBuf, expectedBuf);
}
