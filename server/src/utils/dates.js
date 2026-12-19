const DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_DATETIME_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;

/**
 * Validates that a string is a valid IANA timezone identifier (e.g. 'UTC', 'Asia/Kolkata').
 */
export function isValidTimeZone(timeZone) {
  if (typeof timeZone !== 'string' || !timeZone.trim()) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timeZone.trim() }).format(new Date(0));
    return true;
  } catch {
    return false;
  }
}

/**
 * Resolves the authoritative company timezone for date-only business rules.
 * Deterministic default is 'UTC' whenever no valid company timezone is configured.
 */
export function resolveTimeZone(timeZone) {
  if (isValidTimeZone(timeZone)) {
    return timeZone.trim();
  }
  return 'UTC';
}

function getCalendarPartsInTimeZone(date, timeZone = 'UTC') {
  const tz = resolveTimeZone(timeZone);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const year = Number(parts.find((p) => p.type === 'year')?.value);
  const month = Number(parts.find((p) => p.type === 'month')?.value);
  const day = Number(parts.find((p) => p.type === 'day')?.value);
  return { year, month, day };
}

/**
 * Strictly validates YYYY-MM-DD or full ISO-8601 datetime strings with calendar verification.
 * Rejects calendar overflows (e.g., 2026-02-31) and bare numeric strings (e.g., 12345).
 */
export function isValidCalendarDate(val) {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();

  const dateOnlyMatch = DATE_ONLY_REGEX.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    if (month < 1 || month > 12 || day < 1 || day > 31) return false;
    const d = new Date(Date.UTC(year, month - 1, day));
    return (
      d.getUTCFullYear() === year &&
      d.getUTCMonth() === month - 1 &&
      d.getUTCDate() === day
    );
  }

  const isoMatch = ISO_DATETIME_REGEX.exec(trimmed);
  if (!isoMatch) return false;

  const year = Number(isoMatch[1]);
  const month = Number(isoMatch[2]);
  const day = Number(isoMatch[3]);
  const hour = Number(isoMatch[4]);
  const minute = Number(isoMatch[5]);
  const second = Number(isoMatch[6]);

  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  if (hour > 23 || minute > 59 || second > 59) return false;

  const d = new Date(Date.UTC(year, month - 1, day));
  const calendarValid =
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day;

  return calendarValid && !Number.isNaN(Date.parse(trimmed));
}

/**
 * Normalizes a Date or date string to canonical UTC midnight (YYYY-MM-DDT00:00:00.000Z)
 * for consistent validation, persistence, and date-only comparisons.
 * - YYYY-MM-DD strings preserve their literal calendar date.
 * - ISO-8601 datetime strings are resolved to their calendar date in the authoritative company timezone.
 * - Existing Date objects (persisted as canonical UTC midnight) use their UTC calendar date without re-shifting.
 */
export function toDateOnlyUTC(dateInput, timeZone = 'UTC') {
  if (typeof dateInput === 'string') {
    const trimmed = dateInput.trim();
    const match = DATE_ONLY_REGEX.exec(trimmed);
    if (match) {
      return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
    }
    const parsed = new Date(trimmed);
    const { year, month, day } = getCalendarPartsInTimeZone(parsed, timeZone);
    return new Date(Date.UTC(year, month - 1, day));
  }
  const d = new Date(dateInput);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/**
 * Returns today's calendar date as canonical UTC midnight in the authoritative company timezone,
 * defaulting deterministically to 'UTC' when no valid company timezone is provided.
 */
export function getCompanyTodayUTC(timeZone = 'UTC', now = new Date()) {
  const { year, month, day } = getCalendarPartsInTimeZone(now, timeZone);
  return new Date(Date.UTC(year, month - 1, day));
}

/**
 * Formats an instant (Date or ISO timestamp) into its YYYY-MM-DD calendar date key
 * in the authoritative company timezone (DST-safe via Intl.DateTimeFormat).
 */
export function toTimeZoneDateKey(dateInput, timeZone = 'UTC') {
  const { year, month, day } = getCalendarPartsInTimeZone(new Date(dateInput), timeZone);
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
