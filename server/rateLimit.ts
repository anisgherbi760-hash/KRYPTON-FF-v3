import type { NextFunction, Request, Response } from 'express';
import { recordSecurityEvent } from './security.ts';
import { getSupabaseAdmin, isSupabaseConfigured } from './supabase.ts';

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

function pruneExpiredBuckets(now: number): void {
  if (buckets.size > 5000) {
    buckets.clear();
    return;
  }
  for (const [key, bucket] of buckets.entries()) {
    if (bucket.resetAt <= now) {
      buckets.delete(key);
    }
  }
}

const cleanupTimer = setInterval(() => {
  pruneExpiredBuckets(Date.now());
}, 60_000);
if (typeof cleanupTimer.unref === 'function') {
  cleanupTimer.unref();
}

export function resetRateLimiterForTests(): void {
  buckets.clear();
}

let lastSupabaseRpcWarnAt = 0;

function warnSupabaseRateLimitOnce(reason: string): void {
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

    // 1. Try Supabase shared rate limiter if configured
    if (isSupabaseConfigured()) {
      const admin = getSupabaseAdmin();
      if (admin) {
        try {
          const windowSec = Math.max(1, Math.ceil(options.windowMs / 1000));
          const { data, error } = await admin.rpc('check_rate_limit', {
            p_key: key,
            p_max_requests: Math.max(1, Math.round(effectiveMax)),
            p_window_seconds: windowSec,
          });
          if (!error && data && typeof data === 'object') {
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
            warnSupabaseRateLimitOnce(error.code || error.message || 'rpc_error');
          }
        } catch (err) {
          warnSupabaseRateLimitOnce(
            err instanceof Error ? err.message : 'unexpected_exception'
          );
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
