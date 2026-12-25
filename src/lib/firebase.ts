import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  sendEmailVerification,
  type ActionCodeSettings,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getFirestore,
  initializeFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Firestore,
} from 'firebase/firestore';
import firebaseAppletConfig from '../../firebase-applet-config.json';

const envProjectId = (
  import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined
)?.trim();
const envDatabaseId = (
  import.meta.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID as string | undefined
)?.trim();
const resolvedProjectId = envProjectId || firebaseAppletConfig.projectId;
const resolvedDatabaseId =
  envDatabaseId ||
  (resolvedProjectId === firebaseAppletConfig.projectId
    ? firebaseAppletConfig.firestoreDatabaseId
    : '');

const resolvedFirebaseConfig = {
  apiKey:
    (import.meta.env.VITE_FIREBASE_API_KEY as string | undefined)?.trim() ||
    firebaseAppletConfig.apiKey,
  authDomain:
    (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined)?.trim() ||
    firebaseAppletConfig.authDomain,
  projectId: resolvedProjectId,
  storageBucket:
    (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined)?.trim() ||
    firebaseAppletConfig.storageBucket,
  messagingSenderId:
    (
      import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined
    )?.trim() || firebaseAppletConfig.messagingSenderId,
  appId:
    (import.meta.env.VITE_FIREBASE_APP_ID as string | undefined)?.trim() ||
    firebaseAppletConfig.appId,
  firestoreDatabaseId: resolvedDatabaseId,
};

export const firebaseApp: FirebaseApp = getApps().length
  ? getApp()
  : initializeApp(resolvedFirebaseConfig);

export const auth: Auth = getAuth(firebaseApp);

function createFirestoreInstance(): Firestore {
  const databaseId = resolvedFirebaseConfig.firestoreDatabaseId;
  const firestoreSettings = {
    experimentalForceLongPolling: true,
    ignoreUndefinedProperties: true,
  };
  try {
    return databaseId
      ? initializeFirestore(firebaseApp, firestoreSettings, databaseId)
      : initializeFirestore(firebaseApp, firestoreSettings);
  } catch {
    return databaseId
      ? getFirestore(firebaseApp, databaseId)
      : getFirestore(firebaseApp);
  }
}

export const db: Firestore = createFirestoreInstance();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Startup connectivity test removed so importing auth never triggers eager Firestore
// long-polling or offline console errors on public page loads.

export function buildVerificationContinueUrl(): string {
  if (typeof window === 'undefined') {
    return 'https://krypton-ff-v3-chi.vercel.app/?authAction=verify-email';
  }
  return `${window.location.origin}/?authAction=verify-email`;
}

export function buildFirebaseActionCodeSettings(): ActionCodeSettings {
  return {
    url: buildVerificationContinueUrl(),
    handleCodeInApp: true,
  };
}

export async function sendFirebaseVerificationEmailWithFallback(
  user: User
): Promise<{ usedCustomContinueUrl: boolean }> {
  try {
    await sendEmailVerification(user, buildFirebaseActionCodeSettings());
    return { usedCustomContinueUrl: true };
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (
      code === 'auth/unauthorized-continue-uri' ||
      code === 'auth/invalid-continue-uri' ||
      code === 'auth/missing-continue-uri'
    ) {
      await sendEmailVerification(user);
      return { usedCustomContinueUrl: false };
    }
    throw err;
  }
}

export async function syncVerifiedUserToFirestore(params: {
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  favoriteUid?: string;
}): Promise<void> {
  const current = auth.currentUser;
  if (!current || current.uid !== params.uid || !current.emailVerified) {
    return;
  }

  const profilePath = `users/${params.uid}`;
  const privatePath = `users/${params.uid}/private/info`;
  const cleanName = params.displayName.trim().slice(0, 80) || 'KRYPTON Player';
  const cleanUid =
    params.favoriteUid && /^\d{6,12}$/.test(params.favoriteUid.trim())
      ? params.favoriteUid.trim()
      : undefined;

  try {
    const userRef = doc(db, 'users', params.uid);
    const existingSnap = await getDoc(userRef);
    const safeDisplayName = cleanName.length >= 2 ? cleanName : `${cleanName} FF`;

    if (existingSnap.exists()) {
      await updateDoc(userRef, {
        displayName: safeDisplayName,
        emailVerified: true,
        ...(cleanUid ? { favoriteUid: cleanUid } : {}),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(userRef, {
        uid: params.uid,
        displayName: safeDisplayName,
        emailVerified: true,
        ...(cleanUid ? { favoriteUid: cleanUid } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, profilePath);
  }

  try {
    const cleanPhone = params.phone?.trim().slice(0, 25);
    await setDoc(
      doc(db, 'users', params.uid, 'private', 'info'),
      {
        uid: params.uid,
        email: params.email.trim().toLowerCase().slice(0, 120),
        ...(cleanPhone ? { phone: cleanPhone } : {}),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, privatePath);
  }
}

export function mapFirebaseAuthError(
  err: unknown,
  lang: 'ar' | 'en' | 'fr' = 'ar'
): string {
  const code =
    typeof (err as { code?: unknown })?.code === 'string'
      ? String((err as { code: string }).code)
      : '';

  const messages: Record<string, { ar: string; en: string; fr: string }> = {
    'auth/email-already-in-use': {
      ar: 'يوجد حساب مسجّل بهذا البريد الإلكتروني مسبقاً.',
      en: 'An account with this email already exists.',
      fr: 'Un compte avec cette adresse e-mail existe déjà.',
    },
    'auth/invalid-email': {
      ar: 'صيغة البريد الإلكتروني غير صحيحة.',
      en: 'Invalid email address format.',
      fr: "Format d'adresse e-mail invalide.",
    },
    'auth/weak-password': {
      ar: 'كلمة المرور ضعيفة ولا تستوفي الحد الأدنى للأمان.',
      en: 'Password is too weak.',
      fr: 'Mot de passe trop faible.',
    },
    'auth/password-does-not-meet-requirements': {
      ar: 'كلمة المرور لا تستوفي جميع شروط Firebase المطلوبة أعلاه.',
      en: 'Password does not meet all required Firebase policy rules.',
      fr: 'Le mot de passe ne respecte pas toutes les exigences Firebase requises.',
    },
    'auth/wrong-password': {
      ar: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
      en: 'Incorrect email or password.',
      fr: 'E-mail ou mot de passe incorrect.',
    },
    'auth/invalid-credential': {
      ar: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
      en: 'Invalid email or password.',
      fr: 'Identifiants invalides.',
    },
    'auth/user-not-found': {
      ar: 'لا يوجد حساب مسجّل بهذا البريد الإلكتروني.',
      en: 'No account found with this email.',
      fr: 'Aucun compte trouvé avec cet e-mail.',
    },
    'auth/user-disabled': {
      ar: 'تم تعطيل هذا الحساب. تواصل مع الدعم الفني.',
      en: 'This account has been disabled.',
      fr: 'Ce compte a été désactivé.',
    },
    'auth/too-many-requests': {
      ar: 'تم إرسال عدد كبير من الطلبات. يرجى الانتظار قليلاً ثم المحاولة مرة أخرى.',
      en: 'Too many requests. Please wait a moment before trying again.',
      fr: 'Trop de requêtes. Veuillez patienter avant de réessayer.',
    },
    'auth/network-request-failed': {
      ar: 'تعذّر الاتصال بخوادم Firebase بسبب مشكلة في الشبكة. تحقق من اتصالك بالإنترنت.',
      en: 'Network error communicating with Firebase. Check your internet connection.',
      fr: 'Erreur réseau lors de la connexion à Firebase.',
    },
    'auth/expired-action-code': {
      ar: 'انتهت صلاحية رابط التحقق أو استعادة كلمة المرور. يرجى طلب رابط جديد.',
      en: 'This verification or reset link has expired. Please request a new one.',
      fr: 'Ce lien a expiré. Veuillez en demander un nouveau.',
    },
    'auth/invalid-action-code': {
      ar: 'رابط التحقق غير صالح أو تم استخدامه مسبقاً.',
      en: 'This verification link is invalid or has already been used.',
      fr: 'Ce lien est invalide ou a déjà été utilisé.',
    },
    'auth/requires-recent-login': {
      ar: 'يرجى تسجيل الدخول مجدداً لإتمام هذه العملية.',
      en: 'Please sign in again to complete this action.',
      fr: 'Veuillez vous reconnecter pour continuer.',
    },
    'auth/operation-not-allowed': {
      ar: 'طريقة تسجيل الدخول هذه غير مفعّلة في إعدادات Firebase Console (Authentication > Sign-in method).',
      en: 'This sign-in method is not enabled in Firebase Console (Authentication > Sign-in method).',
      fr: "Cette méthode de connexion n'est pas activée dans Firebase Console (Authentication > Sign-in method).",
    },
    'auth/popup-closed-by-user': {
      ar: 'تم إلغاء تسجيل الدخول عبر Google قبل إكماله.',
      en: 'Google sign-in was cancelled before completion.',
      fr: 'La connexion avec Google a été annulée.',
    },
    'auth/cancelled-popup-request': {
      ar: 'تم إلغاء طلب نافذة Google السابق. يرجى المحاولة مرة أخرى.',
      en: 'Previous Google sign-in request was cancelled. Please try again.',
      fr: 'La demande de connexion précédente a été annulée. Veuillez réessayer.',
    },
    'auth/popup-blocked': {
      ar: 'حظر المتصفح نافذة Google المنبثقة. يرجى السماح بالنوافذ المنبثقة ثم المحاولة مجدداً.',
      en: 'Pop-up was blocked by your browser. Please allow pop-ups and try again.',
      fr: 'La fenêtre contextuelle a été bloquée par votre navigateur. Veuillez autoriser les pop-ups.',
    },
    'auth/unauthorized-domain': {
      ar: 'هذا النطاق غير مضاف في Authorized domains ضمن Firebase Console > Authentication > Settings.',
      en: 'This domain is not allowlisted in Firebase Console > Authentication > Settings > Authorized domains.',
      fr: "Ce domaine n'est pas autorisé dans Firebase Console > Authentication > Settings > Authorized domains.",
    },
    'auth/account-exists-with-different-credential': {
      ar: 'يوجد حساب مسجّل مسبقاً بنفس البريد الإلكتروني بطريقة دخول مختلفة. يرجى تسجيل الدخول بالبريد وكلمة المرور.',
      en: 'An account already exists with this email using a different sign-in method. Sign in with email and password.',
      fr: 'Un compte existe déjà avec cet e-mail via une autre méthode. Connectez-vous par e-mail et mot de passe.',
    },
  };

  if (code && messages[code]) {
    return messages[code][lang];
  }

  if (err instanceof Error && err.message) {
    return err.message;
  }
  return lang === 'ar'
    ? 'حدث خطأ غير متوقع في المصادقة.'
    : lang === 'fr'
    ? "Erreur d'authentification inattendue."
    : 'Unexpected authentication error.';
}
