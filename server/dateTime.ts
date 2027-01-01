export const ALGERIA_TIMEZONE = 'Africa/Algiers';

export interface ParsedUtcTimestamp {
  iso: string;
  date: string;
  time: string;
  timezone: string;
  dateOnly?: boolean;
}

const OFFSET_RE = /([+-]\d{2}:?\d{2}|Z)$/i;
const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const NAIVE_DATETIME_RE = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/;

function toValidDate(ms: number): Date | null {
  if (!Number.isFinite(ms)) return null;
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return null;
  const year = d.getUTCFullYear();
  if (year < 2010 || year > 2100) return null;
  return d;
}

/**
 * Normalizes any numeric or string timestamp into a canonical UTC representation
 * independent of the Node.js server or browser system timezone.
 *
 * - Unix seconds (9-11 digits / < 1e11) -> multiplied by 1000.
 * - Unix milliseconds (12-13+ digits / >= 1e11) -> used directly.
 * - Date-only "YYYY-MM-DD" -> preserved with time='' and dateOnly=true.
 * - Naive datetime "YYYY-MM-DD HH:mm:ss" (no offset/Z) -> explicitly parsed as UTC.
 * - Offset/ISO datetime -> parsed into canonical UTC ISO string with original offset label.
 * - Never manually adds hours (+1h); display conversion happens exclusively via Intl.DateTimeFormat(..., { timeZone: 'Africa/Algiers' }).
 */
export function parseExactUtcTimestamp(value: unknown): ParsedUtcTimestamp | undefined {
  if (value === null || value === undefined) return undefined;

  let d: Date | null = null;
  let tzLabel = 'UTC';

  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    const abs = Math.abs(value);
    if (abs < 1_000_000_000) return undefined;
    const ms = abs >= 100_000_000_000 ? value : value * 1000;
    d = toValidDate(ms);
  } else if (typeof value === 'string') {
    const s = value.trim();
    if (!s) return undefined;

    if (/^\d{9,15}$/.test(s)) {
      const num = Number(s);
      if (!Number.isFinite(num) || num < 1_000_000_000) return undefined;
      const ms = num >= 100_000_000_000 ? num : num * 1000;
      d = toValidDate(ms);
    } else if (DATE_ONLY_RE.test(s)) {
      const match = s.match(DATE_ONLY_RE)!;
      const y = Number(match[1]);
      const m = Number(match[2]);
      const day = Number(match[3]);
      const check = new Date(Date.UTC(y, m - 1, day));
      if (
        Number.isNaN(check.getTime()) ||
        check.getUTCFullYear() !== y ||
        check.getUTCMonth() !== m - 1 ||
        check.getUTCDate() !== day
      ) {
        return undefined;
      }
      return {
        iso: `${s}T00:00:00.000Z`,
        date: s,
        time: '',
        timezone: 'Source date only (time unavailable)',
        dateOnly: true,
      };
    } else {
      const naiveMatch = s.match(NAIVE_DATETIME_RE);
      if (naiveMatch) {
        const y = Number(naiveMatch[1]);
        const mo = Number(naiveMatch[2]);
        const day = Number(naiveMatch[3]);
        const hh = Number(naiveMatch[4]);
        const mm = Number(naiveMatch[5]);
        const ss = Number(naiveMatch[6] || '0');
        const msPart = naiveMatch[7] ? Number(naiveMatch[7].padEnd(3, '0')) : 0;
        d = toValidDate(Date.UTC(y, mo - 1, day, hh, mm, ss, msPart));
        tzLabel = 'UTC';
      } else {
        const offsetMatch = s.match(OFFSET_RE);
        if (offsetMatch) {
          const rawOff = offsetMatch[1].toUpperCase();
          tzLabel = rawOff === 'Z' ? 'UTC' : `UTC${rawOff}`;
          const parsed = new Date(s);
          d = Number.isNaN(parsed.getTime()) ? null : toValidDate(parsed.getTime());
        } else {
          // Fallback: attempt standard parsing, avoid local TZ drift on slash/space dates if possible
          const parsed = new Date(s);
          d = Number.isNaN(parsed.getTime()) ? null : toValidDate(parsed.getTime());
        }
      }
    }
  } else if (value instanceof Date) {
    d = Number.isNaN(value.getTime()) ? null : toValidDate(value.getTime());
  }

  if (!d) return undefined;
  const iso = d.toISOString();
  const [date, timeFull] = iso.split('T');
  return {
    iso,
    date,
    time: timeFull.slice(0, 8),
    timezone: tzLabel,
  };
}

export function normalizeTimestampToUtcIso(value: unknown): string | undefined {
  return parseExactUtcTimestamp(value)?.iso;
}

/**
 * Formats a UTC timestamp into Algeria time (Africa/Algiers) using Intl.DateTimeFormat.
 * Never manually adds hours.
 */
export function formatAlgiersParts(value: unknown): {
  date: string;
  time: string;
  timezone: string;
} | null {
  const parsed = parseExactUtcTimestamp(value);
  if (!parsed) return null;
  if (parsed.dateOnly) {
    return {
      date: parsed.date,
      time: '',
      timezone: 'Source date only (time unavailable)',
    };
  }
  const d = new Date(parsed.iso);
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
  const hour = map.hour === '24' ? '00' : map.hour;
  return {
    date: `${map.year}-${map.month}-${map.day}`,
    time: `${hour}:${map.minute}:${map.second}`,
    timezone: 'Africa/Algiers (UTC+01:00)',
  };
}
