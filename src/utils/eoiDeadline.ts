import { isValidCalendarDate } from './dateFormat.js';

export const EOI_TIMEZONE = 'Africa/Lagos';
const LAGOS_UTC_OFFSET_MS = 60 * 60 * 1000; // Africa/Lagos is permanently UTC+1 (no DST)

export type EoiClosedReason = 'DEADLINE_EXPIRED' | 'MANUAL_CLOSED' | null;

export function parseEoiTimestampMs(closesAt?: string | null): number | null {
  if (!closesAt || typeof closesAt !== 'string') return null;
  const trimmed = closesAt.trim();
  if (!trimmed) return null;
  const ms = Date.parse(trimmed);
  return Number.isFinite(ms) ? ms : null;
}

export function isEoiDeadlineExpired(
  closesAt?: string | null,
  nowMs: number = Date.now()
): boolean {
  const targetMs = parseEoiTimestampMs(closesAt);
  if (targetMs === null) return false;
  return nowMs >= targetMs;
}

export function isEffectiveEoiOpen(
  manualIsOpen: boolean,
  closesAt?: string | null,
  nowMs: number = Date.now()
): boolean {
  if (!manualIsOpen) return false;
  return !isEoiDeadlineExpired(closesAt, nowMs);
}

export function getEoiClosedReason(
  manualIsOpen: boolean,
  closesAt?: string | null,
  nowMs: number = Date.now()
): EoiClosedReason {
  if (isEffectiveEoiOpen(manualIsOpen, closesAt, nowMs)) {
    return null;
  }
  if (isEoiDeadlineExpired(closesAt, nowMs)) {
    return 'DEADLINE_EXPIRED';
  }
  return 'MANUAL_CLOSED';
}

/**
 * Converts an administrator-selected calendar date (YYYY-MM-DD) and 24h time (HH:MM)
 * interpreted strictly in Nigeria time (Africa/Lagos, UTC+1) into a UTC ISO-8601 string.
 */
export function lagosDateTimeToUtcIso(dateYmd: string, timeHm: string): string | null {
  const cleanDate = (dateYmd || '').trim();
  const cleanTime = (timeHm || '').trim();

  const dateMatch = cleanDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const timeMatch = cleanTime.match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  if (!dateMatch || !timeMatch) return null;

  const year = parseInt(dateMatch[1], 10);
  const month = parseInt(dateMatch[2], 10);
  const day = parseInt(dateMatch[3], 10);
  const hour = parseInt(timeMatch[1], 10);
  const minute = parseInt(timeMatch[2], 10);

  if (!isValidCalendarDate(year, month, day)) {
    return null;
  }

  // Since Africa/Lagos is fixed at UTC+1, UTC instant = Lagos wall clock - 1 hour
  const utcMs = Date.UTC(year, month - 1, day, hour - 1, minute, 0, 0);
  return new Date(utcMs).toISOString();
}

/**
 * Extracts YYYY-MM-DD and HH:MM parts in Nigeria time (Africa/Lagos, UTC+1)
 * from any timezone-aware ISO timestamp, independent of the user's browser timezone.
 */
export function utcIsoToLagosInputParts(
  isoTimestamp?: string | null
): { date: string; time: string } {
  const ms = parseEoiTimestampMs(isoTimestamp);
  if (ms === null) {
    return { date: '', time: '' };
  }

  const lagosWall = new Date(ms + LAGOS_UTC_OFFSET_MS);
  const yyyy = String(lagosWall.getUTCFullYear()).padStart(4, '0');
  const mm = String(lagosWall.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(lagosWall.getUTCDate()).padStart(2, '0');
  const hh = String(lagosWall.getUTCHours()).padStart(2, '0');
  const min = String(lagosWall.getUTCMinutes()).padStart(2, '0');

  return {
    date: `${yyyy}-${mm}-${dd}`,
    time: `${hh}:${min}`,
  };
}

/**
 * Formats a timezone-aware timestamp in Nigeria local time (Africa/Lagos, WAT)
 * using the portal's DD/MM/YYYY date convention.
 */
export function formatLagosDeadlineDisplay(isoTimestamp?: string | null): string {
  const { date, time } = utcIsoToLagosInputParts(isoTimestamp);
  if (!date || !time) return '';
  const [yyyy, mm, dd] = date.split('-');
  return `${dd}/${mm}/${yyyy} • ${time} WAT`;
}

/**
 * Formats a compact student-facing EOI countdown relative to real current time.
 * Returns null when no deadline is set or when the deadline has already passed.
 */
export function formatEoiCountdown(
  closesAt?: string | null,
  nowMs: number = Date.now()
): string | null {
  const targetMs = parseEoiTimestampMs(closesAt);
  if (targetMs === null) return null;

  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) return null;

  const totalMinutes = Math.floor(diffMs / 60000);
  const totalHours = Math.floor(diffMs / 3600000);
  const days = Math.floor(totalHours / 24);
  const remHours = totalHours % 24;
  const remMinutes = totalMinutes % 60;

  if (days >= 1) {
    return remHours > 0
      ? `EOI closes in ${days}d ${remHours}h`
      : `EOI closes in ${days}d`;
  }

  if (totalHours >= 1) {
    return remMinutes > 0
      ? `EOI closes in ${totalHours}h ${remMinutes}m`
      : `EOI closes in ${totalHours}h`;
  }

  if (totalMinutes >= 1) {
    return `EOI closes in ${totalMinutes}m`;
  }

  return 'EOI closes in <1m';
}
