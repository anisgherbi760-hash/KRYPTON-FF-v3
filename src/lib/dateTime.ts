export const ALGERIA_TIMEZONE = 'Africa/Algiers';
export const ALGERIA_TZ_LABEL = 'Africa/Algiers (UTC+1)';

const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const NAIVE_DATETIME_RE =
  /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/;

export interface NormalizedDateInput {
  date: Date;
  dateOnly: boolean;
  dateOnlyText?: string;
}

/**
 * Parses ISO strings (UTC or offset), naive UTC datetime strings ("YYYY-MM-DD HH:mm:ss"),
 * date-only strings ("YYYY-MM-DD"), Date objects, and Unix timestamps in seconds OR milliseconds.
 * Never manually adds hours and never depends on the browser's local system timezone.
 */
export function normalizeUtcDateInput(input: unknown): NormalizedDateInput | null {
  if (input === null || input === undefined) return null;

  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : { date: input, dateOnly: false };
  }

  if (typeof input === 'number' && Number.isFinite(input) && input > 0) {
    if (input < 1_000_000_000) return null;
    const ms = input >= 100_000_000_000 ? input : input * 1000;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : { date: d, dateOnly: false };
  }

  if (typeof input === 'string') {
    const s = input.trim();
    if (!s) return null;

    if (/^\d{9,15}$/.test(s)) {
      const n = Number(s);
      if (!Number.isFinite(n) || n < 1_000_000_000) return null;
      const ms = n >= 100_000_000_000 ? n : n * 1000;
      const d = new Date(ms);
      return Number.isNaN(d.getTime()) ? null : { date: d, dateOnly: false };
    }

    if (DATE_ONLY_RE.test(s)) {
      const [, y, m, day] = s.match(DATE_ONLY_RE)!;
      const d = new Date(Date.UTC(Number(y), Number(m) - 1, Number(day)));
      if (Number.isNaN(d.getTime())) return null;
      return { date: d, dateOnly: true, dateOnlyText: s };
    }

    const naiveMatch = s.match(NAIVE_DATETIME_RE);
    if (naiveMatch) {
      const y = Number(naiveMatch[1]);
      const mo = Number(naiveMatch[2]);
      const day = Number(naiveMatch[3]);
      const hh = Number(naiveMatch[4]);
      const mm = Number(naiveMatch[5]);
      const ss = Number(naiveMatch[6] || '0');
      const msPart = naiveMatch[7] ? Number(naiveMatch[7].padEnd(3, '0')) : 0;
      const d = new Date(Date.UTC(y, mo - 1, day, hh, mm, ss, msPart));
      return Number.isNaN(d.getTime()) ? null : { date: d, dateOnly: false };
    }

    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? null : { date: d, dateOnly: false };
  }

  return null;
}

function getAlgiersPartsMap(d: Date): Record<string, string> {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: ALGERIA_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  if (map.hour === '24') map.hour = '00';
  return map;
}

/**
 * Structured date/time parts formatted in Africa/Algiers.
 * Returns time: null when the source provided only a date (YYYY-MM-DD).
 */
export function formatAlgiersExactParts(
  input: unknown,
  dateOnlyFallback?: string
): { date: string; time: string | null; tz: string; available: boolean } {
  const normalized = normalizeUtcDateInput(input ?? dateOnlyFallback);
  if (!normalized) {
    return { date: '', time: null, tz: '', available: false };
  }
  if (normalized.dateOnly) {
    return {
      date: normalized.dateOnlyText || String(dateOnlyFallback || ''),
      time: null,
      tz: 'Source date only',
      available: true,
    };
  }
  const map = getAlgiersPartsMap(normalized.date);
  return {
    date: `${map.year}-${map.month}-${map.day}`,
    time: `${map.hour}:${map.minute}:${map.second}`,
    tz: ALGERIA_TZ_LABEL,
    available: true,
  };
}

/**
 * Formats full Algeria date + time: "YYYY-MM-DD HH:mm:ss" (or localized via options).
 */
export function formatAlgiersDateTime(
  input: unknown,
  options: { includeSeconds?: boolean; includeTz?: boolean; locale?: string; fallback?: string } = {}
): string {
  const { includeSeconds = true, includeTz = false, locale, fallback = '—' } = options;
  const normalized = normalizeUtcDateInput(input);
  if (!normalized) return fallback;
  if (normalized.dateOnly) {
    return normalized.dateOnlyText || fallback;
  }
  if (locale) {
    try {
      const formatted = normalized.date.toLocaleString(locale, {
        timeZone: ALGERIA_TIMEZONE,
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        ...(includeSeconds ? { second: '2-digit' } : {}),
        hour12: false,
      });
      return includeTz ? `${formatted} (DZ)` : formatted;
    } catch {
      // fall through to deterministic ISO-style Algiers parts
    }
  }
  const map = getAlgiersPartsMap(normalized.date);
  const timeStr = includeSeconds
    ? `${map.hour}:${map.minute}:${map.second}`
    : `${map.hour}:${map.minute}`;
  return includeTz
    ? `${map.year}-${map.month}-${map.day} ${timeStr} ${ALGERIA_TZ_LABEL}`
    : `${map.year}-${map.month}-${map.day} ${timeStr}`;
}

export function formatAlgiersTime(
  input: unknown,
  options: { includeSeconds?: boolean; includeTz?: boolean; fallback?: string } = {}
): string {
  const { includeSeconds = true, includeTz = false, fallback = '—' } = options;
  const normalized = normalizeUtcDateInput(input);
  if (!normalized || normalized.dateOnly) return fallback;
  const map = getAlgiersPartsMap(normalized.date);
  const timeStr = includeSeconds
    ? `${map.hour}:${map.minute}:${map.second}`
    : `${map.hour}:${map.minute}`;
  return includeTz ? `${timeStr} DZ` : timeStr;
}

export function formatAlgiersDate(
  input: unknown,
  options: { locale?: string; fallback?: string; month?: 'short' | 'long' | '2-digit' | 'numeric' } = {}
): string {
  const { locale, fallback = '—', month = 'short' } = options;
  const normalized = normalizeUtcDateInput(input);
  if (!normalized) return fallback;
  if (normalized.dateOnly && !locale) {
    return normalized.dateOnlyText || fallback;
  }
  if (locale) {
    try {
      return normalized.date.toLocaleDateString(locale, {
        timeZone: ALGERIA_TIMEZONE,
        year: 'numeric',
        month,
        day: 'numeric',
      });
    } catch {
      // fall through
    }
  }
  const map = getAlgiersPartsMap(normalized.date);
  return `${map.year}-${map.month}-${map.day}`;
}

export function formatAlgiersShortHistory(input: unknown, lang: 'ar' | 'en' | 'fr' = 'ar'): string {
  const normalized = normalizeUtcDateInput(input);
  if (!normalized) return '';
  try {
    return normalized.date.toLocaleString(
      lang === 'ar' ? 'ar-EG' : lang === 'fr' ? 'fr-FR' : 'en-US',
      {
        timeZone: ALGERIA_TIMEZONE,
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }
    );
  } catch {
    return formatAlgiersDateTime(input, { includeSeconds: false, fallback: '' });
  }
}

export function getTodayAlgiersDateKey(referenceDate: Date = new Date()): string {
  const map = getAlgiersPartsMap(referenceDate);
  return `${map.year}-${map.month}-${map.day}`;
}
