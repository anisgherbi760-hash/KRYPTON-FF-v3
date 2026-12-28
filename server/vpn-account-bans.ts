import crypto from 'crypto';
import type {
  AccountVpnSecurityRecord,
  VpnCheckResult,
  VpnReasonCode,
  VpnStrikeLogItem,
  VpnStrikeOutcome,
} from '../src/types/krypton.ts';
import { maskIpAddress } from './security.ts';
import { getDb, saveDb } from './store.ts';
import {
  getAppSettingStrictFromSupabase,
  getSupabaseAdmin,
  invalidateAppSettingCache,
  isSupabaseConfigured,
  persistAppSettingToSupabase,
  updateAppSettingAtomicallyInSupabase,
  withAppSettingLock,
} from './supabase.ts';

const SUPABASE_ACCOUNT_BANS_KEY = 'vpn_account_bans';
const MAX_STRIKE_HISTORY_PER_USER = 50;
const MAX_TRACKED_ACCOUNTS = 10_000;
const ACCOUNT_BANS_CACHE_TTL_MS = 2_000;
const LOGIN_BURST_DEDUP_SECONDS = 3;
const MISSING_SCHEMA_RETRY_MS = 60_000;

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
let rpcSchemaMissingUntil = 0;

function createEmptyState(): StoredAccountVpnBansState {
  return {
    records: {},
    updatedAt: new Date().toISOString(),
  };
}

function isMissingSchemaError(err: { code?: string | null; message?: string | null } | null | undefined): boolean {
  if (!err) return false;
  const code = String(err.code || '').toUpperCase();
  const msg = String(err.message || '');
  return (
    code === 'PGRST202' ||
    code === 'PGRST205' ||
    code === '42P01' ||
    code === '42883' ||
    /does not exist|could not find the (?:table|function)|schema cache/i.test(msg)
  );
}

function canUseAtomicRpc(): boolean {
  return isSupabaseConfigured() && Date.now() >= rpcSchemaMissingUntil;
}

function markRpcSchemaMissing(): void {
  rpcSchemaMissingUntil = Date.now() + MISSING_SCHEMA_RETRY_MS;
}

function mapEventRow(row: Record<string, unknown>): VpnStrikeLogItem {
  return {
    id: String(row.id || `stk_${crypto.randomBytes(4).toString('hex')}`),
    strikeNumber:
      typeof row.strike_number === 'number' && Number.isFinite(row.strike_number)
        ? Math.max(1, Math.floor(row.strike_number))
        : 1,
    reason: String(row.reason || 'VPN') as VpnReasonCode,
    detail: String(row.detail || '').slice(0, 260),
    ipMasked: String(row.ip_masked || 'hidden').slice(0, 80),
    provider: String(row.provider || 'unknown').slice(0, 60),
    eventSource: row.event_source === 'login' ? 'login' : 'request',
    path: row.path ? String(row.path).slice(0, 200) : undefined,
    method: row.method ? String(row.method).slice(0, 16) : undefined,
    createdAt: typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
  };
}

function mapDbAccountRow(
  row: Record<string, unknown>,
  history: VpnStrikeLogItem[] = []
): AccountVpnSecurityRecord {
  const strikes =
    typeof row.strikes === 'number' && Number.isFinite(row.strikes) && row.strikes >= 0
      ? Math.floor(row.strikes)
      : 0;
  return {
    userId: String(row.user_id || '').trim(),
    email: String(row.email || '').trim().toLowerCase().slice(0, 200),
    username: String(row.username || '').trim().slice(0, 120),
    strikes,
    lastStrikeAt: typeof row.last_strike_at === 'string' ? row.last_strike_at : null,
    lastStrikeIpMasked:
      typeof row.last_strike_ip_masked === 'string' ? row.last_strike_ip_masked : null,
    lastStrikeReason:
      typeof row.last_strike_reason === 'string'
        ? (row.last_strike_reason as VpnReasonCode)
        : null,
    warningPendingAck: Boolean(row.warning_pending_ack),
    warningShownCount:
      typeof row.warning_shown_count === 'number' && Number.isFinite(row.warning_shown_count)
        ? Math.max(0, Math.floor(row.warning_shown_count))
        : 0,
    banned: Boolean(row.banned),
    banReason: typeof row.ban_reason === 'string' ? row.ban_reason.slice(0, 300) : null,
    bannedAt: typeof row.banned_at === 'string' ? row.banned_at : null,
    bannedBy: row.banned_by === 'auto_vpn' || row.banned_by === 'admin' ? row.banned_by : null,
    unbannedAt: typeof row.unbanned_at === 'string' ? row.unbanned_at : null,
    unbannedBy: typeof row.unbanned_by === 'string' ? row.unbanned_by.slice(0, 200) : null,
    strikeHistory: history,
    updatedAt: typeof row.updated_at === 'string' ? row.updated_at : new Date().toISOString(),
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
          reason: String(h.reason || 'VPN') as VpnReasonCode,
          detail: String(h.detail || '').slice(0, 260),
          ipMasked: String(h.ipMasked || 'hidden').slice(0, 80),
          provider: String(h.provider || 'unknown').slice(0, 60),
          eventSource: (h.eventSource === 'login' ? 'login' : 'request') as 'login' | 'request',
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
    lastStrikeReason:
      typeof r.lastStrikeReason === 'string' ? (r.lastStrikeReason as VpnReasonCode) : null,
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
  rpcSchemaMissingUntil = 0;
  if (isSupabaseConfigured()) {
    invalidateAppSettingCache(SUPABASE_ACCOUNT_BANS_KEY);
  }
}

async function readFallbackStateStrict(): Promise<StoredAccountVpnBansState> {
  if (isSupabaseConfigured()) {
    const strict = await getAppSettingStrictFromSupabase<unknown>(SUPABASE_ACCOUNT_BANS_KEY);
    if (!strict.ok) {
      // CRITICAL: Never return an empty state on transient DB read error before a write,
      // otherwise saving would overwrite and erase existing bans/strikes!
      throw new Error(`تعذّر قراءة سجل حظر VPN من Supabase: ${strict.error}`);
    }
    if (strict.found && strict.value) {
      return normalizeState(strict.value);
    }
    return createEmptyState();
  }
  const db = getDb() as unknown as { vpnAccountBans?: StoredAccountVpnBansState };
  return normalizeState(db.vpnAccountBans || null);
}

export async function getAccountVpnBansState(options?: {
  bypassCache?: boolean;
}): Promise<StoredAccountVpnBansState> {
  const now = Date.now();
  if (
    !options?.bypassCache &&
    accountBansCache &&
    now - accountBansCache.loadedAt < ACCOUNT_BANS_CACHE_TTL_MS
  ) {
    return accountBansCache.state;
  }

  let state: StoredAccountVpnBansState;
  if (isSupabaseConfigured()) {
    const strict = await getAppSettingStrictFromSupabase<unknown>(SUPABASE_ACCOUNT_BANS_KEY);
    if (strict.ok) {
      state = strict.found && strict.value ? normalizeState(strict.value) : createEmptyState();
    } else if (accountBansCache) {
      return accountBansCache.state;
    } else {
      const db = getDb() as unknown as { vpnAccountBans?: StoredAccountVpnBansState };
      state = normalizeState(db.vpnAccountBans || null);
    }
  } else {
    const db = getDb() as unknown as { vpnAccountBans?: StoredAccountVpnBansState };
    state = normalizeState(db.vpnAccountBans || null);
  }

  accountBansCache = { state, loadedAt: now };
  return state;
}

function pruneFallbackRecords(
  records: Record<string, AccountVpnSecurityRecord>
): Record<string, AccountVpnSecurityRecord> {
  const keys = Object.keys(records);
  if (keys.length <= MAX_TRACKED_ACCOUNTS) return records;
  const sorted = Object.values(records).sort((a, b) => {
    if (a.banned !== b.banned) return a.banned ? -1 : 1;
    return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
  });
  const pruned: Record<string, AccountVpnSecurityRecord> = {};
  for (const item of sorted.slice(0, MAX_TRACKED_ACCOUNTS)) {
    pruned[item.userId] = item;
  }
  return pruned;
}

async function saveAccountVpnBansState(
  state: StoredAccountVpnBansState
): Promise<StoredAccountVpnBansState> {
  return withAppSettingLock(SUPABASE_ACCOUNT_BANS_KEY, async () => {
    state.records = pruneFallbackRecords(state.records);
    const normalized = normalizeState(state);
    normalized.updatedAt = new Date().toISOString();

    if (isSupabaseConfigured()) {
      const saved = await persistAppSettingToSupabase(SUPABASE_ACCOUNT_BANS_KEY, normalized);
      if (!saved.ok) {
        throw new Error(saved.error || 'تعذّر حفظ سجل حظر VPN في قاعدة البيانات.');
      }
    } else {
      const db = getDb() as unknown as { vpnAccountBans?: StoredAccountVpnBansState };
      db.vpnAccountBans = normalized;
      saveDb();
    }
    accountBansCache = { state: normalized, loadedAt: Date.now() };
    return normalized;
  });
}

async function mutateFallbackStateAtomically<T>(
  mutator: (state: StoredAccountVpnBansState) => { changed: boolean; result: T }
): Promise<T> {
  return enqueueMutation(async () => {
    if (isSupabaseConfigured()) {
      let captured!: { changed: boolean; result: T };
      const res = await updateAppSettingAtomicallyInSupabase<StoredAccountVpnBansState>(
        SUPABASE_ACCOUNT_BANS_KEY,
        createEmptyState(),
        (currentRaw) => {
          const state = normalizeState(currentRaw);
          captured = mutator(state);
          if (!captured.changed) {
            return state;
          }
          state.records = pruneFallbackRecords(state.records);
          const next = normalizeState(state);
          next.updatedAt = new Date().toISOString();
          return next;
        }
      );
      if (!res.ok) {
        throw new Error(res.error || 'تعذّر حفظ سجل حظر VPN في قاعدة البيانات.');
      }
      const normalized = normalizeState(res.value);
      accountBansCache = { state: normalized, loadedAt: Date.now() };
      return captured.result;
    }

    const state = await readFallbackStateStrict();
    const out = mutator(state);
    if (out.changed) {
      await saveAccountVpnBansState(state);
    }
    return out.result;
  });
}

function enqueueMutation<T>(fn: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(fn, fn);
  writeQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

async function fetchRecordFromSupabaseTable(
  userId: string,
  includeHistory: boolean
): Promise<{ supported: boolean; record: AccountVpnSecurityRecord | null }> {
  const client = getSupabaseAdmin();
  if (!client || !canUseAtomicRpc()) return { supported: false, record: null };

  const { data, error } = await client
    .from('vpn_account_records')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    if (isMissingSchemaError(error)) {
      markRpcSchemaMissing();
      return { supported: false, record: null };
    }
    throw new Error(error.message || 'Failed to read vpn_account_records');
  }

  if (!data) {
    return { supported: true, record: null };
  }

  let history: VpnStrikeLogItem[] = [];
  if (includeHistory) {
    const evRes = await client
      .from('vpn_strike_events')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(MAX_STRIKE_HISTORY_PER_USER);
    if (!evRes.error && Array.isArray(evRes.data)) {
      history = evRes.data.map((r) => mapEventRow(r as Record<string, unknown>));
    }
  }

  return {
    supported: true,
    record: mapDbAccountRow(data as Record<string, unknown>, history),
  };
}

export async function getAccountVpnRecord(
  userId: string,
  options?: { bypassCache?: boolean; includeHistory?: boolean }
): Promise<AccountVpnSecurityRecord | null> {
  const cleanId = String(userId || '').trim();
  if (!cleanId) return null;

  if (canUseAtomicRpc()) {
    try {
      const tableRes = await fetchRecordFromSupabaseTable(
        cleanId,
        options?.includeHistory !== false
      );
      if (tableRes.supported) {
        if (tableRes.record) return tableRes.record;
        // Also check legacy app_settings fallback record in case user was banned before migration
        const legacy = await getAccountVpnBansState({ bypassCache: options?.bypassCache });
        return legacy.records[cleanId] ? { ...legacy.records[cleanId] } : null;
      }
    } catch {
      // Fall through to app_settings reader if dedicated table query fails transiently
    }
  }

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
  const record = await getAccountVpnRecord(userId, {
    bypassCache: options?.bypassCache ?? true,
    includeHistory: false,
  });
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
  attemptKind?: 'login' | 'request';
  path?: string;
  method?: string;
  maxStrikes?: number;
  cooldownMinutes?: number;
  nowMs?: number;
}): Promise<{ outcome: VpnStrikeOutcome; record: AccountVpnSecurityRecord | null }> {
  const maxStrikes = Math.min(Math.max(Math.floor(params.maxStrikes ?? 3), 2), 10);
  const cooldownMinutes = Math.min(Math.max(Math.floor(params.cooldownMinutes ?? 15), 1), 120);
  const attemptKind: 'login' | 'request' = params.attemptKind === 'login' ? 'login' : 'request';
  const dedupSeconds =
    attemptKind === 'login' ? LOGIN_BURST_DEDUP_SECONDS : cooldownMinutes * 60;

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
    const existing = await getAccountVpnRecord(params.userId, { includeHistory: false });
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
  const eventId = `stk_${crypto.randomBytes(6).toString('hex')}`;
  const ipMasked = maskIpAddress(v.ip);

  // 3. Preferred path: atomic PostgreSQL RPC with row-level FOR UPDATE locking in Supabase
  if (canUseAtomicRpc()) {
    const client = getSupabaseAdmin();
    if (client) {
      const { data, error } = await client.rpc('record_vpn_strike_atomic', {
        p_user_id: params.userId.trim(),
        p_email: params.email.trim().toLowerCase(),
        p_username: params.username.trim(),
        p_reason: v.reason,
        p_detail: String(v.detail || `${v.reason} detected`).slice(0, 260),
        p_ip_masked: ipMasked,
        p_provider: String(v.provider || 'unknown').slice(0, 60),
        p_event_source: attemptKind,
        p_path: params.path ? String(params.path).slice(0, 200) : null,
        p_method: params.method ? String(params.method).slice(0, 16) : null,
        p_max_strikes: maxStrikes,
        p_dedup_seconds: dedupSeconds,
        p_event_id: eventId,
        p_now: nowIso,
      });

      if (!error && data && typeof data === 'object') {
        const res = data as {
          action?: VpnStrikeOutcome['action'];
          deduplicated?: boolean;
          warning?: boolean;
          banned?: boolean;
          strikes?: number;
          maxStrikes?: number;
          banReason?: string | null;
          bannedAt?: string | null;
          record?: Record<string, unknown>;
        };
        const record = res.record ? mapDbAccountRow(res.record, []) : null;
        return {
          outcome: {
            action: res.action || 'logged',
            strikes: Number(res.strikes ?? record?.strikes ?? 0),
            maxStrikes: Number(res.maxStrikes ?? maxStrikes),
            warning: Boolean(res.warning),
            banned: Boolean(res.banned),
            banReason: res.banReason ?? null,
            bannedAt: res.bannedAt ?? null,
            deduplicated: Boolean(res.deduplicated),
          },
          record,
        };
      }

      if (isMissingSchemaError(error)) {
        markRpcSchemaMissing();
      } else if (error) {
        throw new Error(error.message || 'تعذّر تسجيل محاولة VPN في قاعدة البيانات.');
      }
    }
  }

  // 4. Fallback path (local store or Supabase before new migration SQL is executed):
  //    Atomic CAS update in Supabase (or serialized in-process locally) — never overwrites other accounts!
  const dedupMs = dedupSeconds * 1000;
  return mutateFallbackStateAtomically<{
    outcome: VpnStrikeOutcome;
    record: AccountVpnSecurityRecord | null;
  }>((state) => {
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

    if (rec.banned) {
      return {
        changed: false,
        result: {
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
        },
      };
    }

    if (rec.lastStrikeAt) {
      const elapsed = nowMs - Date.parse(rec.lastStrikeAt);
      if (Number.isFinite(elapsed) && elapsed >= 0 && elapsed < dedupMs) {
        return {
          changed: false,
          result: {
            outcome: {
              action: 'deduplicated',
              strikes: rec.strikes,
              maxStrikes,
              warning: rec.warningPendingAck,
              banned: false,
              deduplicated: true,
            },
            record: rec,
          },
        };
      }
    }

    rec.strikes += 1;
    rec.lastStrikeAt = nowIso;
    rec.lastStrikeIpMasked = ipMasked;
    rec.lastStrikeReason = v.reason;
    rec.updatedAt = nowIso;

    rec.strikeHistory.unshift({
      id: eventId,
      strikeNumber: rec.strikes,
      reason: v.reason,
      detail: String(v.detail || `${v.reason} detected`).slice(0, 260),
      ipMasked,
      provider: String(v.provider || 'unknown').slice(0, 60),
      eventSource: attemptKind,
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

    return {
      changed: true,
      result: {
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
      },
    };
  });
}

export async function acknowledgeAccountVpnWarning(userId: string): Promise<boolean> {
  if (canUseAtomicRpc()) {
    const client = getSupabaseAdmin();
    if (client) {
      const { data, error } = await client
        .from('vpn_account_records')
        .update({ warning_pending_ack: false, updated_at: new Date().toISOString() })
        .eq('user_id', userId)
        .eq('warning_pending_ack', true)
        .select('user_id');
      if (!error) {
        return Array.isArray(data) && data.length > 0;
      }
      if (isMissingSchemaError(error)) {
        markRpcSchemaMissing();
      }
    }
  }

  return mutateFallbackStateAtomically((state) => {
    const existing = state.records[userId];
    if (!existing || !existing.warningPendingAck) {
      return { changed: false, result: false };
    }
    existing.warningPendingAck = false;
    existing.updatedAt = new Date().toISOString();
    return { changed: true, result: true };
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
  const nowIso = new Date().toISOString();
  const cleanReason =
    params.reason.trim().slice(0, 300) || 'تم الحظر يدوياً من قبل الإدارة';

  if (canUseAtomicRpc()) {
    const client = getSupabaseAdmin();
    if (client) {
      const { data, error } = await client
        .from('vpn_account_records')
        .upsert(
          {
            user_id: params.userId,
            email: params.email.trim().toLowerCase().slice(0, 200),
            username: params.username.trim().slice(0, 120),
            banned: true,
            banned_at: nowIso,
            banned_by: 'admin',
            ban_reason: cleanReason,
            warning_pending_ack: false,
            updated_at: nowIso,
          },
          { onConflict: 'user_id' }
        )
        .select('*')
        .single();
      if (!error && data) {
        return { ok: true, record: mapDbAccountRow(data as Record<string, unknown>, []) };
      }
      if (isMissingSchemaError(error)) {
        markRpcSchemaMissing();
      } else if (error) {
        return { ok: false, error: error.message || 'تعذّر حفظ الحظر اليدوي.' };
      }
    }
  }

  return mutateFallbackStateAtomically((state) => {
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
    rec.banReason = cleanReason;
    rec.warningPendingAck = false;
    rec.updatedAt = nowIso;
    state.records[rec.userId] = rec;
    return { changed: true, result: { ok: true as const, record: rec } };
  });
}

export async function unbanAccountManually(params: {
  userId: string;
  adminEmail: string;
  resetStrikes?: boolean;
}): Promise<{ ok: true; record: AccountVpnSecurityRecord | null }> {
  const shouldReset = params.resetStrikes !== false;
  const nowIso = new Date().toISOString();

  if (canUseAtomicRpc()) {
    const client = getSupabaseAdmin();
    if (client) {
      const patch: Record<string, unknown> = {
        banned: false,
        ban_reason: null,
        banned_at: null,
        banned_by: null,
        warning_pending_ack: false,
        unbanned_at: nowIso,
        unbanned_by: params.adminEmail.slice(0, 200),
        updated_at: nowIso,
      };
      if (shouldReset) {
        patch.strikes = 0;
      }
      const { data, error } = await client
        .from('vpn_account_records')
        .update(patch)
        .eq('user_id', params.userId)
        .select('*')
        .maybeSingle();

      if (error && isMissingSchemaError(error)) {
        markRpcSchemaMissing();
      } else if (!error && data) {
        // Also clear any legacy fallback entry silently so it cannot re-ban the user
        await mutateFallbackStateAtomically((state) => {
          const legacyRec = state.records[params.userId];
          if (!legacyRec) return { changed: false, result: undefined };
          legacyRec.banned = false;
          legacyRec.banReason = null;
          legacyRec.bannedAt = null;
          legacyRec.bannedBy = null;
          legacyRec.warningPendingAck = false;
          legacyRec.unbannedAt = nowIso;
          legacyRec.unbannedBy = params.adminEmail;
          if (shouldReset) legacyRec.strikes = 0;
          legacyRec.updatedAt = nowIso;
          return { changed: true, result: undefined };
        }).catch(() => {});
        return { ok: true, record: mapDbAccountRow(data as Record<string, unknown>, []) };
      }
    }
  }

  return mutateFallbackStateAtomically<{
    ok: true;
    record: AccountVpnSecurityRecord | null;
  }>((state) => {
    const existing = state.records[params.userId];
    if (!existing) {
      return { changed: false, result: { ok: true as const, record: null } };
    }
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
    return { changed: true, result: { ok: true as const, record: { ...existing } } };
  });
}

async function listAllFromSupabaseTable(): Promise<{
  supported: boolean;
  records: AccountVpnSecurityRecord[];
}> {
  const client = getSupabaseAdmin();
  if (!client || !canUseAtomicRpc()) return { supported: false, records: [] };

  const { data: rows, error } = await client
    .from('vpn_account_records')
    .select('*')
    .order('banned', { ascending: false })
    .order('updated_at', { ascending: false })
    .limit(500);

  if (error) {
    if (isMissingSchemaError(error)) {
      markRpcSchemaMissing();
      return { supported: false, records: [] };
    }
    return { supported: false, records: [] };
  }

  const list = Array.isArray(rows) ? (rows as Record<string, unknown>[]) : [];
  if (list.length === 0) {
    return { supported: true, records: [] };
  }

  const userIds = list.map((r) => String(r.user_id || '')).filter(Boolean);
  const eventsByUser = new Map<string, VpnStrikeLogItem[]>();

  if (userIds.length > 0) {
    const evRes = await client
      .from('vpn_strike_events')
      .select('*')
      .in('user_id', userIds)
      .order('created_at', { ascending: false })
      .limit(1000);
    if (!evRes.error && Array.isArray(evRes.data)) {
      for (const rawEv of evRes.data as Record<string, unknown>[]) {
        const uid = String(rawEv.user_id || '');
        if (!uid) continue;
        const arr = eventsByUser.get(uid) || [];
        if (arr.length < MAX_STRIKE_HISTORY_PER_USER) {
          arr.push(mapEventRow(rawEv));
          eventsByUser.set(uid, arr);
        }
      }
    }
  }

  return {
    supported: true,
    records: list.map((r) =>
      mapDbAccountRow(r, eventsByUser.get(String(r.user_id || '')) || [])
    ),
  };
}

export async function getAccountVpnSummaryCounts(): Promise<{
  bannedUsersCount: number;
  flaggedUsersCount: number;
}> {
  if (canUseAtomicRpc()) {
    const tableRes = await listAllFromSupabaseTable();
    if (tableRes.supported) {
      let bannedUsersCount = 0;
      let flaggedUsersCount = 0;
      for (const rec of tableRes.records) {
        if (rec.banned) bannedUsersCount += 1;
        else if (rec.strikes > 0) flaggedUsersCount += 1;
      }
      return { bannedUsersCount, flaggedUsersCount };
    }
  }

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
  const merged = new Map<string, AccountVpnSecurityRecord>();
  const legacyState = await getAccountVpnBansState({ bypassCache: true });
  for (const rec of Object.values(legacyState.records)) {
    merged.set(rec.userId, rec);
  }
  if (canUseAtomicRpc()) {
    const tableRes = await listAllFromSupabaseTable();
    if (tableRes.supported) {
      for (const rec of tableRes.records) {
        merged.set(rec.userId, rec);
      }
    }
  }

  const all = Array.from(merged.values());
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
