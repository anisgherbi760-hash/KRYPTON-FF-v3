import type {
  Complaint,
  DnaCardRecord,
  UserNotification,
} from '../types/krypton.ts';

export const VIEW_CACHE_TTL_MS = 60_000;

export interface CachedDnaCardsData {
  dnaCards: DnaCardRecord[];
  fetchedAt: number;
}

export interface CachedComplaintsData {
  complaints: Complaint[];
  fetchedAt: number;
}

export interface CachedNotificationsData {
  notifications: UserNotification[];
  unreadCount: number;
  fetchedAt: number;
}

let cachedUserId: string | null = null;
let dnaCardsCache: CachedDnaCardsData | null = null;
let complaintsCache: CachedComplaintsData | null = null;
let notificationsCache: CachedNotificationsData | null = null;

function ensureUserScope(userId: string): void {
  if (cachedUserId !== userId) {
    cachedUserId = userId;
    dnaCardsCache = null;
    complaintsCache = null;
    notificationsCache = null;
  }
}

export function isCacheFresh(
  entry: { fetchedAt: number } | null,
  ttlMs = VIEW_CACHE_TTL_MS
): boolean {
  return Boolean(entry && Date.now() - entry.fetchedAt < ttlMs);
}

export function getDnaCardsCache(userId: string | null): CachedDnaCardsData | null {
  if (!userId || cachedUserId !== userId) return null;
  return dnaCardsCache;
}

export function setDnaCardsCache(
  userId: string,
  dnaCards: DnaCardRecord[]
): void {
  ensureUserScope(userId);
  dnaCardsCache = {
    dnaCards,
    fetchedAt: Date.now(),
  };
}

export function invalidateDnaCardsCache(userId?: string | null): void {
  if (!userId || cachedUserId === userId) {
    dnaCardsCache = null;
  }
}

export function getComplaintsCache(
  userId: string | null
): CachedComplaintsData | null {
  if (!userId || cachedUserId !== userId) return null;
  return complaintsCache;
}

export function setComplaintsCache(
  userId: string,
  complaints: Complaint[]
): void {
  ensureUserScope(userId);
  complaintsCache = {
    complaints,
    fetchedAt: Date.now(),
  };
}

export function invalidateComplaintsCache(userId?: string | null): void {
  if (!userId || cachedUserId === userId) {
    complaintsCache = null;
  }
}

export function getNotificationsCache(
  userId: string | null
): CachedNotificationsData | null {
  if (!userId || cachedUserId !== userId) return null;
  return notificationsCache;
}

export function setNotificationsCache(
  userId: string,
  notifications: UserNotification[],
  unreadCount: number
): void {
  ensureUserScope(userId);
  notificationsCache = {
    notifications,
    unreadCount,
    fetchedAt: Date.now(),
  };
}

export function invalidateNotificationsCache(userId?: string | null): void {
  if (!userId || cachedUserId === userId) {
    notificationsCache = null;
  }
}

export function clearViewCache(): void {
  cachedUserId = null;
  dnaCardsCache = null;
  complaintsCache = null;
  notificationsCache = null;
}
