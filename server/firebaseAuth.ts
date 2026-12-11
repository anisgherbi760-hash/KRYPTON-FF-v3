import fs from 'fs';
import { createRequire } from 'module';
import path from 'path';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import firebaseAppletConfig from '../firebase-applet-config.json' with { type: 'json' };

interface FirebaseAppletConfig {
  projectId?: string;
}

const FIREBASE_ADMIN_APP_NAME = 'krypton-ff-auth';

function loadAppletProjectId(): string {
  const envProjectId =
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ||
    process.env.VITE_FIREBASE_PROJECT_ID?.trim();
  if (envProjectId) return envProjectId;

  const bundledProjectId = (firebaseAppletConfig as FirebaseAppletConfig | undefined)?.projectId?.trim();
  if (bundledProjectId) return bundledProjectId;

  // Guarded runtime fallbacks for non-bundled execution modes
  try {
    if (typeof import.meta !== 'undefined' && typeof import.meta.url === 'string') {
      const requireFromHere = createRequire(import.meta.url);
      const requiredConfig = requireFromHere('../firebase-applet-config.json') as FirebaseAppletConfig;
      if (requiredConfig?.projectId?.trim()) {
        return requiredConfig.projectId.trim();
      }
    }
  } catch {
    // fallback to fs paths
  }

  const candidates = [path.resolve(process.cwd(), 'firebase-applet-config.json')];
  try {
    if (typeof import.meta !== 'undefined' && typeof import.meta.url === 'string') {
      candidates.push(
        path.resolve(path.dirname(new URL(import.meta.url).pathname), '../firebase-applet-config.json')
      );
    }
  } catch {
    // ignore invalid import.meta.url
  }

  for (const filePath of candidates) {
    try {
      if (fs.existsSync(filePath)) {
        const parsed = JSON.parse(
          fs.readFileSync(filePath, 'utf8')
        ) as FirebaseAppletConfig;
        if (parsed.projectId && parsed.projectId.trim()) {
          return parsed.projectId.trim();
        }
      }
    } catch {
      // try next path
    }
  }
  return '';
}

export function getFirebaseProjectId(): string {
  return loadAppletProjectId();
}

export function isFirebaseAuthConfigured(): boolean {
  return Boolean(getFirebaseProjectId());
}

function getFirebaseAdminAuthInstance() {
  const projectId = getFirebaseProjectId();
  if (!projectId) {
    throw new Error('Firebase projectId is not configured on the server.');
  }
  const existing = getApps().find((a) => a.name === FIREBASE_ADMIN_APP_NAME);
  const app = existing ?? initializeApp({ projectId }, FIREBASE_ADMIN_APP_NAME);
  return getAuth(app);
}

export interface VerifiedFirebaseTokenResult {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string | null;
  signInProvider: string | null;
  decoded: DecodedIdToken;
}

export async function verifyFirebaseIdToken(
  idToken: string
): Promise<
  | { ok: true; data: VerifiedFirebaseTokenResult }
  | { ok: false; status: number; error: string; code?: string }
> {
  const trimmed = idToken?.trim();
  if (!trimmed || trimmed.length < 20) {
    return {
      ok: false,
      status: 400,
      error: 'رمز مصادقة Firebase (ID Token) غير صالح أو مفقود.',
      code: 'missing_token',
    };
  }

  let auth: ReturnType<typeof getAuth>;
  try {
    auth = getFirebaseAdminAuthInstance();
  } catch (initErr) {
    console.error('[firebaseAuth] Initialization error:', {
      message: initErr instanceof Error ? initErr.message : String(initErr),
    });
    return {
      ok: false,
      status: 503,
      code: 'firebase_not_configured',
      error: 'إعدادات مصادقة Firebase غير مكتملة على الخادم.',
    };
  }

  try {
    const decoded = await auth.verifyIdToken(trimmed);
    const email = typeof decoded.email === 'string' ? decoded.email.trim().toLowerCase() : '';
    if (!email || !email.includes('@')) {
      return {
        ok: false,
        status: 400,
        error: 'حساب Firebase لا يحتوي على بريد إلكتروني صالح.',
        code: 'missing_email',
      };
    }

    return {
      ok: true,
      data: {
        uid: decoded.uid,
        email,
        emailVerified: decoded.email_verified === true,
        displayName: typeof decoded.name === 'string' ? decoded.name.trim() : null,
        signInProvider:
          typeof decoded.firebase?.sign_in_provider === 'string'
            ? decoded.firebase.sign_in_provider
            : null,
        decoded,
      },
    };
  } catch (err) {
    const code =
      typeof (err as { code?: unknown })?.code === 'string'
        ? String((err as { code?: string }).code)
        : 'invalid_token';
    const message = err instanceof Error ? err.message : String(err);
    const lowerMsg = message.toLowerCase();
    const isNetworkOrUpstream =
      code === 'auth/internal-error' ||
      code === 'app/network-error' ||
      lowerMsg.includes('fetch') ||
      lowerMsg.includes('econnreset') ||
      lowerMsg.includes('etimedout') ||
      lowerMsg.includes('enotfound') ||
      lowerMsg.includes('certificate') ||
      lowerMsg.includes('public key');

    console.error('[firebaseAuth] verifyIdToken failed:', { code, isNetworkOrUpstream });

    if (isNetworkOrUpstream) {
      return {
        ok: false,
        status: 503,
        code,
        error: 'تعذّر الاتصال بخوادم التحقق من Firebase. يرجى المحاولة مرة أخرى.',
      };
    }

    const isExpired = code.includes('id-token-expired');
    return {
      ok: false,
      status: 401,
      code,
      error: isExpired
        ? 'انتهت صلاحية جلسة Firebase. يرجى إعادة المحاولة أو تسجيل الدخول مجدداً.'
        : 'فشل التحقق من رمز Firebase ID Token في الخادم.',
    };
  }
}
