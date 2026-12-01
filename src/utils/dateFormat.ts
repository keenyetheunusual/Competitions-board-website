/**
 * Strict DD/MM/YYYY <-> YYYY-MM-DD date utilities.
 * Never swaps day and month, and validates real calendar dates (e.g. rejects 31/02/2027).
 */

export interface DateParseResult {
  valid: boolean;
  iso: string;
  error?: string;
}

/**
 * Checks whether (year, month 1-12, day 1-31) is a valid Gregorian calendar date.
 */
export function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

/**
 * Converts an ISO date string (YYYY-MM-DD or ISO timestamp starting with YYYY-MM-DD)
 * to DD/MM/YYYY without timezone shifts.
 */
export function isoToDdmmyyyy(isoDate?: string | null): string {
  if (!isoDate || typeof isoDate !== 'string') return '';
  const match = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return '';

  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const day = parseInt(match[3], 10);

  if (!isValidCalendarDate(year, month, day)) return '';

  const dd = String(day).padStart(2, '0');
  const mm = String(month).padStart(2, '0');
  const yyyy = String(year).padStart(4, '0');
  return `${dd}/${mm}/${yyyy}`;
}

/**
 * Parses a DD/MM/YYYY (or D/M/YYYY) string strictly as Day/Month/Year
 * and returns a strict YYYY-MM-DD ISO string.
 */
export function ddmmyyyyToIso(input: string): DateParseResult {
  const trimmed = (input || '').trim();
  if (!trimmed) {
    return { valid: true, iso: '' };
  }

  const match = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) {
    return {
      valid: false,
      iso: '',
      error: 'Use DD/MM/YYYY format (e.g. 13/11/2026).',
    };
  }

  const day = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const year = parseInt(match[3], 10);

  if (month < 1 || month > 12) {
    return {
      valid: false,
      iso: '',
      error: 'Month must be between 01 and 12 (DD/MM/YYYY).',
    };
  }

  if (!isValidCalendarDate(year, month, day)) {
    return {
      valid: false,
      iso: '',
      error: `"${trimmed}" is not a valid calendar date.`,
    };
  }

  const yyyy = String(year).padStart(4, '0');
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return {
    valid: true,
    iso: `${yyyy}-${mm}-${dd}`,
  };
}

/**
 * Auto-formats digits as DD/MM/YYYY while typing without altering valid slashes.
 */
export function maskDdmmyyyyInput(raw: string): string {
  // Allow user to type slashes naturally, or extract digits if typing continuously
  const cleaned = raw.replace(/[^\d/]/g, '');
  if (cleaned.includes('/')) {
    const parts = cleaned.split('/').slice(0, 3);
    const d = (parts[0] || '').slice(0, 2);
    const m = (parts[1] || '').slice(0, 2);
    const y = (parts[2] || '').slice(0, 4);
    if (parts.length === 1) return d;
    if (parts.length === 2) return `${d}/${m}`;
    return `${d}/${m}/${y}`;
  }

  const digits = cleaned.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/**
 * Formats an ISO date (YYYY-MM-DD) or timestamp to DD/MM/YYYY for UI display.
 */
export function formatDateDdmmyyyy(isoOrTimestamp?: string | null, fallback = 'TBD'): string {
  if (!isoOrTimestamp || !isoOrTimestamp.trim()) return fallback;
  const converted = isoToDdmmyyyy(isoOrTimestamp);
  if (converted) return converted;

  const parsed = new Date(isoOrTimestamp);
  if (!isNaN(parsed.getTime())) {
    const dd = String(parsed.getDate()).padStart(2, '0');
    const mm = String(parsed.getMonth() + 1).padStart(2, '0');
    const yyyy = String(parsed.getFullYear()).padStart(4, '0');
    return `${dd}/${mm}/${yyyy}`;
  }

  return isoOrTimestamp;
}

/**
 * Parses a YYYY-MM-DD string into a local Date object at midnight without UTC offset drift.
 */
export function parseIsoLocalDate(iso?: string | null): Date | null {
  if (!iso || typeof iso !== 'string') return null;
  const match = iso.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const day = parseInt(match[3], 10);
  if (!isValidCalendarDate(year, month, day)) return null;
  return new Date(year, month - 1, day);
}

/**
 * Converts a local Date object to YYYY-MM-DD.
 */
export function dateToIsoYyyymmdd(date: Date): string {
  const yyyy = String(date.getFullYear()).padStart(4, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}
