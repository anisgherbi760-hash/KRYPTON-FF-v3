import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ensureDataDirs, isWritableLocalFs } from './store.ts';

interface StoredVisitorRecord {
  ipHash: string;
  firstSeenAt: string;
  lastSeenAt: string;
  lastCountedUniqueAt: string;
  visitCount: number;
  lastDayKey: string;
}

interface DailyBucket {
  pageViews: number;
  uniqueHashes: string[];
}

interface VisitorAnalyticsStore {
  version: number;
  salt: string;
  totalPageViews: number;
  visitors: Record<string, StoredVisitorRecord>;
  dailyBuckets: Record<string, DailyBucket>;
}

const DATA_FILE = path.join(process.cwd(), 'data', 'visitor-analytics.json');
const DEDUP_WINDOW_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const MAX_DAILY_BUCKETS = 45;
const MAX_TRACKED_VISITORS = 50_000;

let memoryStore: VisitorAnalyticsStore | null = null;

function resolveSecretSalt(existing?: string): string {
  const envSalt = process.env.VISITOR_IP_SALT || process.env.SESSION_SECRET;
  if (envSalt && envSalt.trim().length >= 16) return envSalt.trim();
  if (existing && existing.length >= 32) return existing;
  return crypto.randomBytes(32).toString('hex');
}

function loadStore(): VisitorAnalyticsStore {
  if (memoryStore) return memoryStore;
  if (isWritableLocalFs()) {
    try {
      ensureDataDirs();
      if (fs.existsSync(DATA_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')) as Partial<VisitorAnalyticsStore>;
        memoryStore = {
          version: 1,
          salt: resolveSecretSalt(parsed.salt),
          totalPageViews: typeof parsed.totalPageViews === 'number' ? parsed.totalPageViews : 0,
          visitors: parsed.visitors && typeof parsed.visitors === 'object' ? parsed.visitors : {},
          dailyBuckets:
            parsed.dailyBuckets && typeof parsed.dailyBuckets === 'object' ? parsed.dailyBuckets : {},
        };
        return memoryStore;
      }
    } catch {
      // fall through
    }
  }
  memoryStore = {
    version: 1,
    salt: resolveSecretSalt(),
    totalPageViews: 0,
    visitors: {},
    dailyBuckets: {},
  };
  return memoryStore;
}

function saveStore(): void {
  if (!memoryStore || !isWritableLocalFs()) return;
  try {
    ensureDataDirs();
    const tmp = `${DATA_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(memoryStore), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, DATA_FILE);
  } catch {
    // ignore read-only fs errors
  }
}

export function hashVisitorIp(rawIp: string, customSalt?: string): string {
  const normalized = (rawIp || 'unknown').trim().toLowerCase();
  const salt = customSalt || loadStore().salt;
  return crypto.createHmac('sha256', salt).update(normalized, 'utf8').digest('hex');
}

function toDayKey(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function pruneOldBuckets(store: VisitorAnalyticsStore, nowMs: number): void {
  const cutoffMs = nowMs - MAX_DAILY_BUCKETS * 24 * 60 * 60 * 1000;
  for (const key of Object.keys(store.dailyBuckets)) {
    const parsed = Date.parse(`${key}T00:00:00.000Z`);
    if (Number.isNaN(parsed) || parsed < cutoffMs) {
      delete store.dailyBuckets[key];
    }
  }
}

export interface RecordVisitResult {
  countedAsUnique: boolean;
  isNewVisitor: boolean;
  dayKey: string;
}

export function recordVisitorHit(
  rawIp: string,
  nowMs: number = Date.now()
): RecordVisitResult {
  const store = loadStore();
  const ipHash = hashVisitorIp(rawIp, store.salt);
  const nowIso = new Date(nowMs).toISOString();
  const dayKey = toDayKey(nowMs);

  store.totalPageViews += 1;

  let bucket = store.dailyBuckets[dayKey];
  if (!bucket) {
    bucket = { pageViews: 0, uniqueHashes: [] };
    store.dailyBuckets[dayKey] = bucket;
  }
  bucket.pageViews += 1;
  if (!bucket.uniqueHashes.includes(ipHash)) {
    bucket.uniqueHashes.push(ipHash);
  }

  const existing = store.visitors[ipHash];
  let countedAsUnique = false;
  let isNewVisitor = false;

  if (!existing) {
    // Guard against unbounded map growth
    const keys = Object.keys(store.visitors);
    if (keys.length >= MAX_TRACKED_VISITORS) {
      const oldestKey = keys.sort(
        (a, b) =>
          Date.parse(store.visitors[a].lastSeenAt) - Date.parse(store.visitors[b].lastSeenAt)
      )[0];
      if (oldestKey) delete store.visitors[oldestKey];
    }

    store.visitors[ipHash] = {
      ipHash,
      firstSeenAt: nowIso,
      lastSeenAt: nowIso,
      lastCountedUniqueAt: nowIso,
      visitCount: 1,
      lastDayKey: dayKey,
    };
    countedAsUnique = true;
    isNewVisitor = true;
  } else {
    const prevUniqueMs = Date.parse(existing.lastCountedUniqueAt);
    existing.lastSeenAt = nowIso;
    existing.visitCount += 1;
    existing.lastDayKey = dayKey;
    if (Number.isNaN(prevUniqueMs) || nowMs - prevUniqueMs >= DEDUP_WINDOW_MS) {
      existing.lastCountedUniqueAt = nowIso;
      countedAsUnique = true;
    }
  }

  pruneOldBuckets(store, nowMs);
  saveStore();
  return { countedAsUnique, isNewVisitor, dayKey };
}

export interface VisitorAnalyticsReport {
  summary: {
    uniqueVisitors30d: number;
    dailyVisitors: number;
    weeklyVisitors: number;
    monthlyVisitors: number;
    newVisitors30d: number;
    returningVisitors30d: number;
    totalPageViews: number;
    totalTrackedUniqueEver: number;
  };
  chart: Array<{ date: string; unique: number; pageViews: number }>;
  privacyNotice: {
    ar: string;
    en: string;
    fr: string;
  };
  generatedAt: string;
}

export function getVisitorAnalyticsReport(nowMs: number = Date.now()): VisitorAnalyticsReport {
  const store = loadStore();
  const dayMs = 24 * 60 * 60 * 1000;
  const todayKey = toDayKey(nowMs);
  const weekCutoff = nowMs - 7 * dayMs;
  const monthCutoff = nowMs - 30 * dayMs;

  let uniqueVisitors30d = 0;
  let newVisitors30d = 0;
  let returningVisitors30d = 0;
  const weeklySet = new Set<string>();
  const monthlySet = new Set<string>();
  const dailySet = new Set<string>();

  const records = Object.values(store.visitors);
  for (const v of records) {
    const lastSeenMs = Date.parse(v.lastSeenAt);
    const firstSeenMs = Date.parse(v.firstSeenAt);
    if (!Number.isNaN(lastSeenMs)) {
      if (v.lastDayKey === todayKey) dailySet.add(v.ipHash);
      if (lastSeenMs >= weekCutoff) weeklySet.add(v.ipHash);
      if (lastSeenMs >= monthCutoff) {
        monthlySet.add(v.ipHash);
        uniqueVisitors30d += 1;
        if (!Number.isNaN(firstSeenMs) && firstSeenMs >= monthCutoff) {
          if (v.visitCount > 1 && v.firstSeenAt.slice(0, 10) !== v.lastSeenAt.slice(0, 10)) {
            returningVisitors30d += 1;
          } else {
            newVisitors30d += 1;
          }
        } else {
          returningVisitors30d += 1;
        }
      }
    }
  }

  // Build 14-day chart
  const chart: Array<{ date: string; unique: number; pageViews: number }> = [];
  for (let i = 13; i >= 0; i -= 1) {
    const key = toDayKey(nowMs - i * dayMs);
    const bucket = store.dailyBuckets[key];
    chart.push({
      date: key,
      unique: bucket ? bucket.uniqueHashes.length : 0,
      pageViews: bucket ? bucket.pageViews : 0,
    });
  }

  return {
    summary: {
      uniqueVisitors30d,
      dailyVisitors: dailySet.size,
      weeklyVisitors: weeklySet.size,
      monthlyVisitors: monthlySet.size,
      newVisitors30d,
      returningVisitors30d,
      totalPageViews: store.totalPageViews,
      totalTrackedUniqueEver: records.length,
    },
    chart,
    privacyNotice: {
      ar: 'يتم تشفير عناوين IP باستخدام HMAC-SHA256 مع Secret Salt ولا يتم تخزين أو عرض أي عنوان IP خام. ملاحظة: عنوان IP ليس معرّفاً ثابتاً للجهاز وقد يجمع عدة زوار أو يعيد احتساب نفس الزائر عند تغيّر عنوانه.',
      en: 'IP addresses are hashed with HMAC-SHA256 and a secret server salt — raw IPs are never stored or displayed. Note: an IP is not a permanent device ID; NAT may merge users and dynamic IPs may recount returning visitors.',
      fr: 'Les adresses IP sont hachées via HMAC-SHA256 avec un sel secret et ne sont jamais stockées ni exposées en clair. Remarque : une IP n’est pas un identifiant permanent d’appareil.',
    },
    generatedAt: new Date(nowMs).toISOString(),
  };
}

export function resetVisitorAnalyticsForTests(): void {
  memoryStore = {
    version: 1,
    salt: 'test-visitor-salt-0123456789abcdef',
    totalPageViews: 0,
    visitors: {},
    dailyBuckets: {},
  };
}
