import type { NextFunction, Request, Response } from 'express';
import { recordSecurityEvent } from './security.ts';
import { getSupabaseAdmin, isSupabaseConfigured } from './supabase.ts';

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

const MAX_BUCKETS = 5000;
const EVICT_BATCH_SIZE = 500;

function pruneExpiredBuckets(now: number): void {
  for (const [key, bucket] of buckets.entries()) {
    if (bucket.resetAt <= now) {
      buckets.delete(key);
    }
  }
  if (buckets.size > MAX_BUCKETS) {
    // Evict only the oldest windows instead of wiping all active counters at once
    const overflow = Math.max(EVICT_BATCH_SIZE, buckets.size - MAX_BUCKETS);
    let removed = 0;
    for (const key of buckets.keys()) {
      buckets.delete(key);
      removed += 1;
      if (removed >= overflow) break;
    }
  }
}

const cleanupTimer = setInterval(() => {
  pruneExpiredBuckets(Date.now());
}, 60_000);
if (typeof cleanupTimer.unref === 'function') {
  cleanupTimer.unref();
}

const SUPABASE_RPC_TIMEOUT_MS = 1500;
const SUPABASE_RPC_BACKOFF_MS = 60_000;
let supabaseRpcUnreachableUntil = 0;
let lastSupabaseRpcWarnAt = 0;

export function resetRateLimiterForTests(): void {
  buckets.clear();
  supabaseRpcUnreachableUntil = 0;
  lastSupabaseRpcWarnAt = 0;
}

function isProdEnv(): boolean {
  return Boolean(
    process.env.NODE_ENV === 'production' ||
      process.env.VERCEL ||
      process.env.NETLIFY
  );
}

function isNetworkUnreachableError(reason: string): boolean {
  return /abort|timeout|fetch failed|enotfound|econnrefused|econnreset|etimedout|network|socket|connect tunnel/i.test(
    reason
  );
}

function warnSupabaseRateLimitOnce(reason: string, isNetworkError: boolean): void {
  if (isNetworkError && !isProdEnv()) {
    // In local/sandbox preview environments without egress to Supabase,
    // silently fall back to process memory instead of flooding logs.
    return;
  }
  const now = Date.now();
  if (now - lastSupabaseRpcWarnAt < 5 * 60_000) return;
  lastSupabaseRpcWarnAt = now;
  console.warn(
    `[rateLimit] Supabase check_rate_limit RPC unavailable (${reason}); falling back to process memory.`
  );
}

export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  keyPrefix: string;
  keyByUser?: boolean;
  getMaxRequests?: () => number | Promise<number>;
}) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const userId = (req as Request & { userRecord?: { id?: string; email?: string } })
      .userRecord?.id;
    const identitySegment =
      options.keyByUser && userId ? `u:${userId}` : `ip:${ip}`;
    const key = `${options.keyPrefix}:${identitySegment}`;
    const now = Date.now();

    let effectiveMax = options.maxRequests;
    if (options.getMaxRequests) {
      try {
        const dynamicVal = await options.getMaxRequests();
        if (Number.isFinite(dynamicVal) && dynamicVal >= 1) {
          effectiveMax = Math.round(dynamicVal);
        }
      } catch {
        // fallback to default maxRequests
      }
    }

    // 1. Try Supabase shared rate limiter if configured and circuit breaker is closed
    if (isSupabaseConfigured() && supabaseRpcUnreachableUntil <= now) {
      const admin = getSupabaseAdmin();
      if (admin) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), SUPABASE_RPC_TIMEOUT_MS);
        try {
          const windowSec = Math.max(1, Math.ceil(options.windowMs / 1000));
          const rpcQuery = admin.rpc('check_rate_limit', {
            p_key: key,
            p_max_requests: Math.max(1, Math.round(effectiveMax)),
            p_window_seconds: windowSec,
          });
          const { data, error } = await (typeof (rpcQuery as { abortSignal?: (s: AbortSignal) => unknown }).abortSignal === 'function'
            ? (rpcQuery as unknown as { abortSignal: (s: AbortSignal) => typeof rpcQuery }).abortSignal(controller.signal)
            : rpcQuery);
          if (!error && data && typeof data === 'object') {
            supabaseRpcUnreachableUntil = 0;
            const allowed = Boolean((data as Record<string, unknown>).allowed);
            const remaining = Number(
              (data as Record<string, unknown>).remaining ?? 0
            );
            const resetInSec = Number(
              (data as Record<string, unknown>).reset_in_seconds ?? windowSec
            );

            if (!allowed) {
              res.setHeader('Retry-After', String(Math.max(1, resetInSec)));
              res.setHeader('X-RateLimit-Limit', String(effectiveMax));
              res.setHeader('X-RateLimit-Remaining', '0');
              void recordSecurityEvent({
                category: 'rate_limit',
                severity: 'medium',
                message: `Rate limit exceeded on ${options.keyPrefix} (${req.method} ${req.originalUrl})`,
                ip,
                method: req.method,
                path: req.originalUrl,
              });
              res.status(429).json({
                error: 'تم تجاوز الحد المسموح من الطلبات. يرجى الانتظار قليلاً ثم المحاولة مرة أخرى.',
              });
              return;
            }
            res.setHeader('X-RateLimit-Limit', String(effectiveMax));
            res.setHeader('X-RateLimit-Remaining', String(remaining));
            next();
            return;
          }
          if (error) {
            const msg = String(error.message || error.code || 'rpc_error');
            const isNetErr = isNetworkUnreachableError(msg);
            if (isNetErr) {
              supabaseRpcUnreachableUntil = Date.now() + SUPABASE_RPC_BACKOFF_MS;
            }
            warnSupabaseRateLimitOnce(error.code || error.message || 'rpc_error', isNetErr);
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'unexpected_exception';
          const isNetErr = isNetworkUnreachableError(msg);
          if (isNetErr) {
            supabaseRpcUnreachableUntil = Date.now() + SUPABASE_RPC_BACKOFF_MS;
          }
          warnSupabaseRateLimitOnce(msg, isNetErr);
        } finally {
          clearTimeout(timer);
        }
      }
    }

    // 2. In-memory fallback with synchronous pruning
    if (buckets.size > 1000) {
      pruneExpiredBuckets(now);
    }

    const current = buckets.get(key);
    if (!current || current.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      res.setHeader('X-RateLimit-Limit', String(effectiveMax));
      res.setHeader('X-RateLimit-Remaining', String(Math.max(0, effectiveMax - 1)));
      next();
      return;
    }

    if (current.count >= effectiveMax) {
      const retryAfterSec = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.setHeader('X-RateLimit-Limit', String(effectiveMax));
      res.setHeader('X-RateLimit-Remaining', '0');
      void recordSecurityEvent({
        category: 'rate_limit',
        severity: 'medium',
        message: `Rate limit exceeded on ${options.keyPrefix} (${req.method} ${req.originalUrl})`,
        ip,
        method: req.method,
        path: req.originalUrl,
      });
      res.status(429).json({
        error: `طلبات كثيرة جداً. يرجى الانتظار ${retryAfterSec} ثانية قبل المحاولة مجدداً.`,
      });
      return;
    }

    current.count += 1;
    res.setHeader('X-RateLimit-Limit', String(effectiveMax));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, effectiveMax - current.count)));
    next();
  };
}
