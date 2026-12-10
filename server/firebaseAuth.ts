import fs from 'fs';
import { createRequire } from 'module';
import path from 'path';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';

interface FirebaseAppletConfig {
  projectId?: string;
}

const requireFromHere = createRequire(import.meta.url);

function loadAppletProjectId(): string {
  const envProjectId =
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ||
    process.env.VITE_FIREBASE_PROJECT_ID?.trim();
  if (envProjectId) return envProjectId;

  try {
    const requiredConfig = requireFromHere('../firebase-applet-config.json') as FirebaseAppletConfig;
    if (requiredConfig?.projectId?.trim()) {
      return requiredConfig.projectId.trim();
    }
  } catch {
    // fallback to fs paths
  }

  const candidates = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    path.resolve(path.dirname(new URL(import.meta.url).pathname), '../firebase-applet-config.json'),
  ];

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
  const app = getApps().length
    ? getApp()
    : initializeApp({ projectId });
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

  try {
    const auth = getFirebaseAdminAuthInstance();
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
