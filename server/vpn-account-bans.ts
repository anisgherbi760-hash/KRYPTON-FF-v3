import crypto from 'crypto';
import type {
  AccountVpnSecurityRecord,
  VpnCheckResult,
  VpnReasonCode,
  VpnStrikeOutcome,
} from '../src/types/krypton.ts';
import { maskIpAddress } from './security.ts';
import { getDb, saveDb } from './store.ts';
import {
  getAppSettingFromSupabase,
  invalidateAppSettingCache,
  isSupabaseConfigured,
  persistAppSettingToSupabase,
} from './supabase.ts';

const SUPABASE_ACCOUNT_BANS_KEY = 'vpn_account_bans';
const MAX_STRIKE_HISTORY_PER_USER = 50;
const MAX_TRACKED_ACCOUNTS = 10_000;
const ACCOUNT_BANS_CACHE_TTL_MS = 10_000;

export const COUNTABLE_VPN_STRIKE_REASONS: ReadonlySet<VpnReasonCode> = new Set<VpnReasonCode>([
  'VPN',
  'PROXY',
  'TOR',
  'DATACENTER',
  'ANONYMIZER',
]);

export interface StoredAccountVpnBansState {
  records: Record<string, AccountVpnSecurityRecord>;
  updatedAt: string;
}

let accountBansCache: { state: StoredAccountVpnBansState; loadedAt: number } | null = null;
let writeQueue: Promise<unknown> = Promise.resolve();

function createEmptyState(): StoredAccountVpnBansState {
  return {
    records: {},
    updatedAt: new Date().toISOString(),
  };
}

function normalizeRecord(raw: unknown, keyFallback: string): AccountVpnSecurityRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<AccountVpnSecurityRecord>;
  const userId = String(r.userId || keyFallback || '').trim();
  if (!userId) return null;
  const strikes =
    typeof r.strikes === 'number' && Number.isFinite(r.strikes) && r.strikes >= 0
      ? Math.floor(r.strikes)
      : 0;
  const history = Array.isArray(r.strikeHistory)
    ? r.strikeHistory
        .filter((h) => h && typeof h === 'object')
        .slice(0, MAX_STRIKE_HISTORY_PER_USER)
        .map((h) => ({
          id: String(h.id || `stk_${crypto.randomBytes(4).toString('hex')}`),
          strikeNumber:
            typeof h.strikeNumber === 'number' && Number.isFinite(h.strikeNumber)
              ? Math.max(1, Math.floor(h.strikeNumber))
              : 1,
          reason: (String(h.reason || 'VPN') as VpnReasonCode),
          detail: String(h.detail || '').slice(0, 260),
          ipMasked: String(h.ipMasked || 'hidden').slice(0, 80),
          provider: String(h.provider || 'unknown').slice(0, 60),
          path: h.path ? String(h.path).slice(0, 200) : undefined,
          method: h.method ? String(h.method).slice(0, 16) : undefined,
          createdAt: typeof h.createdAt === 'string' ? h.createdAt : new Date().toISOString(),
        }))
    : [];

  return {
    userId,
    email: String(r.email || '').trim().toLowerCase().slice(0, 200),
    username: String(r.username || '').trim().slice(0, 120),
    strikes,
    lastStrikeAt: typeof r.lastStrikeAt === 'string' ? r.lastStrikeAt : null,
    lastStrikeIpMasked: typeof r.lastStrikeIpMasked === 'string' ? r.lastStrikeIpMasked : null,
    lastStrikeReason: typeof r.lastStrikeReason === 'string' ? (r.lastStrikeReason as VpnReasonCode) : null,
    warningPendingAck: Boolean(r.warningPendingAck),
    warningShownCount:
      typeof r.warningShownCount === 'number' && Number.isFinite(r.warningShownCount)
        ? Math.max(0, Math.floor(r.warningShownCount))
        : 0,
    banned: Boolean(r.banned),
    banReason: typeof r.banReason === 'string' ? r.banReason.slice(0, 300) : null,
    bannedAt: typeof r.bannedAt === 'string' ? r.bannedAt : null,
    bannedBy: r.bannedBy === 'auto_vpn' || r.bannedBy === 'admin' ? r.bannedBy : null,
    unbannedAt: typeof r.unbannedAt === 'string' ? r.unbannedAt : null,
    unbannedBy: typeof r.unbannedBy === 'string' ? r.unbannedBy.slice(0, 200) : null,
    strikeHistory: history,
    updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : new Date().toISOString(),
  };
}

function normalizeState(raw: unknown): StoredAccountVpnBansState {
  if (!raw || typeof raw !== 'object') return createEmptyState();
  const obj = raw as Partial<StoredAccountVpnBansState>;
  const records: Record<string, AccountVpnSecurityRecord> = {};
  if (obj.records && typeof obj.records === 'object') {
    for (const [key, val] of Object.entries(obj.records)) {
      const normalized = normalizeRecord(val, key);
      if (normalized) {
        records[normalized.userId] = normalized;
      }
    }
  }
  return {
    records,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : new Date().toISOString(),
  };
}

export function clearAccountVpnBansCache(): void {
  accountBansCache = null;
  if (isSupabaseConfigured()) {
    invalidateAppSettingCache(SUPABASE_ACCOUNT_BANS_KEY);
  }
}

export async function getAccountVpnBansState(options?: {
  bypassCache?: boolean;
}): Promise<StoredAccountVpnBansState> {
  const now = Date.now();
  if (!options?.bypassCache && accountBansCache && now - accountBansCache.loadedAt < ACCOUNT_BANS_CACHE_TTL_MS) {
    return accountBansCache.state;
  }

  let raw: unknown = null;
  if (isSupabaseConfigured()) {
    raw = await getAppSettingFromSupabase<unknown>(SUPABASE_ACCOUNT_BANS_KEY, null).catch(() => null);
  }
  if (!raw) {
    const db = getDb() as unknown as { vpnAccountBans?: StoredAccountVpnBansState };
    raw = db.vpnAccountBans || null;
  }
  const state = normalizeState(raw);
  accountBansCache = { state, loadedAt: now };
  return state;
}

async function saveAccountVpnBansState(
  state: StoredAccountVpnBansState
): Promise<StoredAccountVpnBansState> {
  const keys = Object.keys(state.records);
  if (keys.length > MAX_TRACKED_ACCOUNTS) {
    // Keep all banned accounts and most recently updated flagged accounts
    const sorted = Object.values(state.records).sort((a, b) => {
      if (a.banned !== b.banned) return a.banned ? -1 : 1;
      return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
    });
    const pruned: Record<string, AccountVpnSecurityRecord> = {};
    for (const item of sorted.slice(0, MAX_TRACKED_ACCOUNTS)) {
      pruned[item.userId] = item;
    }
    state.records = pruned;
  }

  const normalized = normalizeState(state);
  normalized.updatedAt = new Date().toISOString();

  const db = getDb() as unknown as { vpnAccountBans?: StoredAccountVpnBansState };
  db.vpnAccountBans = normalized;
  accountBansCache = { state: normalized, loadedAt: Date.now() };

  if (isSupabaseConfigured()) {
    const saved = await persistAppSettingToSupabase(SUPABASE_ACCOUNT_BANS_KEY, normalized);
    if (!saved.ok) {
      throw new Error(saved.error || 'تعذّر حفظ سجل حظر VPN في قاعدة البيانات.');
    }
  } else {
    saveDb();
  }
  return normalized;
}

function enqueueMutation<T>(fn: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(fn, fn);
  writeQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

export async function getAccountVpnRecord(
  userId: string,
  options?: { bypassCache?: boolean }
): Promise<AccountVpnSecurityRecord | null> {
  const cleanId = String(userId || '').trim();
  if (!cleanId) return null;
  const state = await getAccountVpnBansState(options);
  return state.records[cleanId] ? { ...state.records[cleanId] } : null;
}

export async function isAccountVpnBanned(
  userId: string,
  options?: { bypassCache?: boolean }
): Promise<{
  banned: boolean;
  record: AccountVpnSecurityRecord | null;
}> {
  const record = await getAccountVpnRecord(userId, options);
  return {
    banned: Boolean(record?.banned),
    record,
  };
}

export async function recordVpnStrikeForAccount(params: {
  userId: string;
  email: string;
  username: string;
  isAdmin: boolean;
  verdict: VpnCheckResult;
  path?: string;
  method?: string;
  maxStrikes?: number;
  cooldownMinutes?: number;
  nowMs?: number;
}): Promise<{ outcome: VpnStrikeOutcome; record: AccountVpnSecurityRecord | null }> {
  const maxStrikes = Math.min(Math.max(Math.floor(params.maxStrikes ?? 3), 2), 10);
  const cooldownMinutes = Math.min(Math.max(Math.floor(params.cooldownMinutes ?? 15), 1), 120);

  // 1. Admins verified by live backend RBAC are strictly exempt regardless of strike count
  if (params.isAdmin) {
    return {
      outcome: {
        action: 'exempt_admin',
        strikes: 0,
        maxStrikes,
        warning: false,
        banned: false,
      },
      record: null,
    };
  }

  // 2. Service errors / uncertain / unconfirmed checks NEVER count as VPN usage
  const v = params.verdict;
  if (
    !v.blocked ||
    v.failOpen === true ||
    v.uncertain === true ||
    v.verified === false ||
    !COUNTABLE_VPN_STRIKE_REASONS.has(v.reason)
  ) {
    const existing = await getAccountVpnRecord(params.userId);
    return {
      outcome: {
        action: 'ignored_unconfirmed',
        strikes: existing?.strikes ?? 0,
        maxStrikes,
        warning: Boolean(existing?.warningPendingAck),
        banned: Boolean(existing?.banned),
        banReason: existing?.banReason ?? null,
        bannedAt: existing?.bannedAt ?? null,
      },
      record: existing,
    };
  }

  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const cooldownMs = cooldownMinutes * 60_000;

  return enqueueMutation(async () => {
    const state = await getAccountVpnBansState({ bypassCache: true });
    const existing = state.records[params.userId];
    const rec: AccountVpnSecurityRecord = existing
      ? {
          ...existing,
          email: params.email.trim().toLowerCase() || existing.email,
          username: params.username.trim() || existing.username,
          strikeHistory: [...existing.strikeHistory],
        }
      : {
          userId: params.userId,
          email: params.email.trim().toLowerCase(),
          username: params.username.trim(),
          strikes: 0,
          lastStrikeAt: null,
          lastStrikeIpMasked: null,
          lastStrikeReason: null,
          warningPendingAck: false,
          warningShownCount: 0,
          banned: false,
          banReason: null,
          bannedAt: null,
          bannedBy: null,
          unbannedAt: null,
          unbannedBy: null,
          strikeHistory: [],
          updatedAt: nowIso,
        };

    // Already banned -> keep banned without inflating strike counter
    if (rec.banned) {
      return {
        outcome: {
          action: 'banned',
          strikes: rec.strikes,
          maxStrikes,
          warning: false,
          banned: true,
          banReason: rec.banReason,
          bannedAt: rec.bannedAt,
          deduplicated: true,
        },
        record: rec,
      };
    }

    // Deduplicate reloads / parallel API requests within cooldown window
    if (rec.lastStrikeAt) {
      const elapsed = nowMs - Date.parse(rec.lastStrikeAt);
      if (Number.isFinite(elapsed) && elapsed >= 0 && elapsed < cooldownMs) {
        return {
          outcome: {
            action: 'deduplicated',
            strikes: rec.strikes,
            maxStrikes,
            warning: rec.warningPendingAck,
            banned: false,
            deduplicated: true,
          },
          record: rec,
        };
      }
    }

    rec.strikes += 1;
    rec.lastStrikeAt = nowIso;
    rec.lastStrikeIpMasked = maskIpAddress(v.ip);
    rec.lastStrikeReason = v.reason;
    rec.updatedAt = nowIso;

    rec.strikeHistory.unshift({
      id: `stk_${crypto.randomBytes(6).toString('hex')}`,
      strikeNumber: rec.strikes,
      reason: v.reason,
      detail: String(v.detail || `${v.reason} detected`).slice(0, 260),
      ipMasked: maskIpAddress(v.ip),
      provider: String(v.provider || 'unknown').slice(0, 60),
      path: params.path ? String(params.path).slice(0, 200) : undefined,
      method: params.method ? String(params.method).slice(0, 16) : undefined,
      createdAt: nowIso,
    });
    if (rec.strikeHistory.length > MAX_STRIKE_HISTORY_PER_USER) {
      rec.strikeHistory.length = MAX_STRIKE_HISTORY_PER_USER;
    }

    let action: VpnStrikeOutcome['action'] = 'logged';
    let warning = false;

    if (rec.strikes >= maxStrikes) {
      rec.banned = true;
      rec.bannedAt = nowIso;
      rec.bannedBy = 'auto_vpn';
      rec.banReason = `حظر تلقائي بسبب تكرار استخدام ${v.reason} (${rec.strikes}/${maxStrikes} محاولات)`;
      rec.warningPendingAck = false;
      action = 'banned';
    } else if (rec.strikes >= Math.max(1, maxStrikes - 1)) {
      rec.warningPendingAck = true;
      rec.warningShownCount += 1;
      warning = true;
      action = 'warning';
    }

    state.records[rec.userId] = rec;
    await saveAccountVpnBansState(state);

    return {
      outcome: {
        action,
        strikes: rec.strikes,
        maxStrikes,
        warning,
        banned: rec.banned,
        banReason: rec.banReason,
        bannedAt: rec.bannedAt,
      },
      record: rec,
    };
  });
}

export async function acknowledgeAccountVpnWarning(userId: string): Promise<boolean> {
  return enqueueMutation(async () => {
    const state = await getAccountVpnBansState({ bypassCache: true });
    const existing = state.records[userId];
    if (!existing || !existing.warningPendingAck) return false;
    existing.warningPendingAck = false;
    existing.updatedAt = new Date().toISOString();
    await saveAccountVpnBansState(state);
    return true;
  });
}

export async function banAccountManually(params: {
  userId: string;
  email: string;
  username: string;
  reason: string;
  adminEmail: string;
  isTargetAdmin: boolean;
}): Promise<{ ok: true; record: AccountVpnSecurityRecord } | { ok: false; error: string }> {
  if (params.isTargetAdmin) {
    return {
      ok: false,
      error: 'لا يمكن حظر حسابات الإدارة (Admin) عبر نظام الحظر الأمني.',
    };
  }
  return enqueueMutation(async () => {
    const state = await getAccountVpnBansState({ bypassCache: true });
    const nowIso = new Date().toISOString();
    const existing = state.records[params.userId];
    const rec: AccountVpnSecurityRecord = existing
      ? {
          ...existing,
          email: params.email.trim().toLowerCase() || existing.email,
          username: params.username.trim() || existing.username,
          strikeHistory: [...existing.strikeHistory],
        }
      : {
          userId: params.userId,
          email: params.email.trim().toLowerCase(),
          username: params.username.trim(),
          strikes: 0,
          lastStrikeAt: null,
          lastStrikeIpMasked: null,
          lastStrikeReason: null,
          warningPendingAck: false,
          warningShownCount: 0,
          banned: false,
          banReason: null,
          bannedAt: null,
          bannedBy: null,
          unbannedAt: null,
          unbannedBy: null,
          strikeHistory: [],
          updatedAt: nowIso,
        };
    rec.banned = true;
    rec.bannedAt = nowIso;
    rec.bannedBy = 'admin';
    rec.banReason = params.reason.trim().slice(0, 300) || 'تم الحظر يدوياً من قبل الإدارة';
    rec.warningPendingAck = false;
    rec.updatedAt = nowIso;
    state.records[rec.userId] = rec;
    await saveAccountVpnBansState(state);
    return { ok: true, record: rec };
  });
}

export async function unbanAccountManually(params: {
  userId: string;
  adminEmail: string;
  resetStrikes?: boolean;
}): Promise<{ ok: true; record: AccountVpnSecurityRecord | null }> {
  const shouldReset = params.resetStrikes !== false;
  return enqueueMutation(async () => {
    const state = await getAccountVpnBansState({ bypassCache: true });
    const existing = state.records[params.userId];
    if (!existing) {
      return { ok: true, record: null };
    }
    const nowIso = new Date().toISOString();
    existing.banned = false;
    existing.banReason = null;
    existing.bannedAt = null;
    existing.bannedBy = null;
    existing.warningPendingAck = false;
    existing.unbannedAt = nowIso;
    existing.unbannedBy = params.adminEmail;
    if (shouldReset) {
      existing.strikes = 0;
    }
    existing.updatedAt = nowIso;
    await saveAccountVpnBansState(state);
    return { ok: true, record: { ...existing } };
  });
}

export async function getAccountVpnSummaryCounts(): Promise<{
  bannedUsersCount: number;
  flaggedUsersCount: number;
}> {
  const state = await getAccountVpnBansState();
  let bannedUsersCount = 0;
  let flaggedUsersCount = 0;
  for (const rec of Object.values(state.records)) {
    if (rec.banned) bannedUsersCount += 1;
    else if (rec.strikes > 0) flaggedUsersCount += 1;
  }
  return { bannedUsersCount, flaggedUsersCount };
}

export async function listAccountVpnRecords(options?: {
  filter?: 'all' | 'banned' | 'flagged';
  search?: string;
}): Promise<{
  records: AccountVpnSecurityRecord[];
  bannedUsersCount: number;
  flaggedUsersCount: number;
  totalTracked: number;
}> {
  const state = await getAccountVpnBansState({ bypassCache: true });
  const all = Object.values(state.records);
  const bannedUsersCount = all.filter((r) => r.banned).length;
  const flaggedUsersCount = all.filter((r) => !r.banned && r.strikes > 0).length;
  const filter = options?.filter || 'all';
  const q = (options?.search || '').trim().toLowerCase();

  const filtered = all
    .filter((r) => {
      if (filter === 'banned' && !r.banned) return false;
      if (filter === 'flagged' && (r.banned || r.strikes <= 0)) return false;
      if (q) {
        const hay = `${r.email} ${r.username} ${r.userId} ${r.banReason || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (a.banned !== b.banned) return a.banned ? -1 : 1;
      const aTime = Date.parse(a.bannedAt || a.lastStrikeAt || a.updatedAt || '');
      const bTime = Date.parse(b.bannedAt || b.lastStrikeAt || b.updatedAt || '');
      return (Number.isFinite(bTime) ? bTime : 0) - (Number.isFinite(aTime) ? aTime : 0);
    });

  return {
    records: filtered,
    bannedUsersCount,
    flaggedUsersCount,
    totalTracked: all.length,
  };
}
