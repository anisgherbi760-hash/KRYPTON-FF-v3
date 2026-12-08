import type { NextFunction, Request, Response } from 'express';
import { getSupabaseAdmin, isSupabaseConfigured } from './supabase.js';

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

export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  keyPrefix: string;
}) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${options.keyPrefix}:${ip}`;
    const now = Date.now();

    // 1. Try Supabase shared rate limiter if configured
    if (isSupabaseConfigured()) {
      const admin = getSupabaseAdmin();
      if (admin) {
        try {
          const windowSec = Math.ceil(options.windowMs / 1000);
          const { data, error } = await admin.rpc('check_rate_limit', {
            p_key: key,
            p_max_requests: options.maxRequests,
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
              res.status(429).json({
                error: 'تم تجاوز الحد المسموح من الطلبات. يرجى الانتظار قليلاً ثم المحاولة مرة أخرى.',
              });
              return;
            }
            res.setHeader('X-RateLimit-Remaining', String(remaining));
            next();
            return;
          }
        } catch {
          // fallback to memory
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
      next();
      return;
    }

    if (current.count >= options.maxRequests) {
      const retryAfterSec = Math.ceil((current.resetAt - now) / 1000);
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: `طلبات كثيرة جداً. يرجى الانتظار ${retryAfterSec} ثانية قبل المحاولة مجدداً.`,
      });
      return;
    }

    current.count += 1;
    next();
  };
}
