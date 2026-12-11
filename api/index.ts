import type { IncomingMessage, ServerResponse } from 'http';
import { createApp } from '../server.ts';

let appPromise: ReturnType<typeof createApp> | null = null;

function sendJsonError(
  res: ServerResponse,
  status: number,
  payload: Record<string, unknown>
): void {
  if (res.writableEnded || res.destroyed) return;
  if (!res.headersSent) {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
  }
  try {
    res.end(JSON.stringify(payload));
  } catch {
    // ignore if stream already closed
  }
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    if (!appPromise) {
      appPromise = createApp({ enableFrontend: false }).catch((err) => {
        appPromise = null;
        throw err;
      });
    }
    const app = await appPromise;

    await new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      res.once('finish', done);
      res.once('close', done);

      try {
        (
          app as unknown as (
            a: IncomingMessage,
            b: ServerResponse,
            next?: (err?: unknown) => void
          ) => void
        )(req, res, (err?: unknown) => {
          if (err) {
            console.error('[Vercel API Handler] Express error:', {
              method: req.method,
              url: req.url,
              message: err instanceof Error ? err.message : String(err),
            });
            sendJsonError(res, 500, {
              error: 'حدث خطأ داخلي في الخادم أثناء معالجة الطلب.',
              code: 'EXPRESS_UNHANDLED_ERROR',
            });
          } else if (!res.headersSent && !res.writableEnded) {
            sendJsonError(res, 404, { error: 'Not found' });
          }
          done();
        });
      } catch (invokeErr) {
        console.error('[Vercel API Handler] Synchronous invoke error:', {
          method: req.method,
          url: req.url,
          message: invokeErr instanceof Error ? invokeErr.message : String(invokeErr),
        });
        sendJsonError(res, 500, {
          error: 'حدث خطأ داخلي في الخادم أثناء معالجة الطلب.',
          code: 'HANDLER_INVOKE_ERROR',
        });
        done();
      }
    });
  } catch (err) {
    console.error('[Vercel API Handler] Initialization or request error:', {
      method: req.method,
      url: req.url,
      message: err instanceof Error ? err.message : String(err),
    });
    sendJsonError(res, 500, {
      error: 'تعذّر تهيئة الخادم. يرجى المحاولة مرة أخرى أو مراجعة إعدادات البيئة.',
      code: 'SERVER_INIT_FAILED',
    });
  }
}
