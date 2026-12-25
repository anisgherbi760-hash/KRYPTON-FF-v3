import {
  applyActionCode,
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  getIdToken,
  reload,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  updateProfile,
  validatePassword,
  verifyPasswordResetCode,
  type PasswordPolicy,
  type User,
} from 'firebase/auth';
import {
  Check,
  CheckCircle2,
  Circle,
  Coins,
  Copy,
  Dna,
  Eye,
  EyeOff,
  Gift,
  KeyRound,
  LayoutDashboard,
  Loader2,
  LogOut,
  MailCheck,
  MessageSquare,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  WifiOff,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiUrl, getApiBaseUrl, getAuthHeaders, readJsonSafe } from '../lib/api.ts';
import { probeServerReachability, useServerConnectivity } from '../lib/connectivity.ts';
import { useI18n } from '../lib/i18n.ts';
import {
  auth,
  mapFirebaseAuthError,
  sendFirebaseVerificationEmailWithFallback,
  syncVerifiedUserToFirestore,
} from '../lib/firebase.ts';
import type {
  AuthUser,
  DnaCardRecord,
  GameType,
  HumanVerificationSettings,
  PointTransaction,
  PublicAppConfig,
} from '../types/krypton.ts';
import { BrandLogo } from './BrandLogo.tsx';
import { TurnstileWidget, type CaptchaPayload } from './TurnstileWidget.tsx';
import { UserAvatar } from './UserAvatar.tsx';

export type PublicAuthTab = 'login' | 'register' | 'verify' | 'forgot' | 'account';
type AuthUiLang = 'ar' | 'en' | 'fr';

export interface AuthDeepLinkPayload {
  action:
    | 'firebase-verify'
    | 'firebase-verify-continue'
    | 'firebase-reset'
    | 'reset-password';
  email?: string;
  token?: string;
  oobCode?: string;
}

const RESEND_COOLDOWN_SECONDS = 60;
const PENDING_PROFILE_STORAGE_KEY = 'krypton_pending_firebase_profile';

interface PendingProfileMeta {
  email: string;
  fullName?: string;
  phone?: string;
  favoriteUid?: string;
  referralCode?: string;
  referralContext?: GameType;
}

function readPendingProfileMeta(email: string): PendingProfileMeta | null {
  try {
    const raw = window.sessionStorage.getItem(PENDING_PROFILE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingProfileMeta;
    if (
      parsed &&
      parsed.email &&
      parsed.email.toLowerCase() === email.trim().toLowerCase()
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function writePendingProfileMeta(meta: PendingProfileMeta) {
  try {
    window.sessionStorage.setItem(
      PENDING_PROFILE_STORAGE_KEY,
      JSON.stringify(meta)
    );
  } catch {
    // ignore storage errors
  }
}

function clearPendingProfileMeta() {
  try {
    window.sessionStorage.removeItem(PENDING_PROFILE_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

function getCooldownStorageKey(email: string): string {
  return `krypton_resend_until_${email.trim().toLowerCase()}`;
}

function readRemainingCooldownSeconds(email: string): number {
  if (!email.trim()) return 0;
  try {
    const raw = window.sessionStorage.getItem(getCooldownStorageKey(email));
    if (!raw) return 0;
    const until = Number(raw);
    if (!Number.isFinite(until)) return 0;
    const remaining = Math.ceil((until - Date.now()) / 1000);
    return remaining > 0 ? Math.min(remaining, RESEND_COOLDOWN_SECONDS) : 0;
  } catch {
    return 0;
  }
}

function persistResendCooldown(email: string, seconds = RESEND_COOLDOWN_SECONDS) {
  if (!email.trim()) return;
  try {
    window.sessionStorage.setItem(
      getCooldownStorageKey(email),
      String(Date.now() + seconds * 1000)
    );
  } catch {
    // ignore storage errors
  }
}

interface AuthModalProps {
  open: boolean;
  initialTab: PublicAuthTab;
  initialReferralCode?: string;
  deepLink?: AuthDeepLinkPayload | null;
  onDeepLinkConsumed?: () => void;
  publicConfig: PublicAppConfig | null;
  verificationSettings?: HumanVerificationSettings | null;
  currentUser: AuthUser | null;
  authToken: string | null;
  onClose: () => void;
  onAuthSuccess: (user: AuthUser, token: string | null) => void;
  onReferralConsumed?: () => void;
  onLogout: () => void;
  onQuickCheckUid: (uid: string) => void;
  onOpenComplaints?: () => void;
  onOpenAdminDashboard?: () => void;
  onOpenSettings?: () => void;
}

const COPY: Record<
  AuthUiLang,
  {
    signIn: string;
    createAccount: string;
    myAccount: string;
    verifyEmail: string;
    resetPassword: string;
    fullName: string;
    email: string;
    phoneOptional: string;
    uidOptional: string;
    password: string;
    confirmPassword: string;
    rememberMe: string;
    acceptTerms: string;
    forgotPasswordLink: string;
    haveAccount: string;
    noAccount: string;
    orSocial: string;
    continueGoogle: string;
    continueTikTok: string;
    signingIn: string;
    creatingAccount: string;
    passwordMismatch: string;
    termsRequired: string;
    completeVerification: string;
    close: string;
  }
> = {
  ar: {
    signIn: 'تسجيل الدخول',
    createAccount: 'إنشاء حساب',
    myAccount: 'حسابي',
    verifyEmail: 'تأكيد البريد الإلكتروني',
    resetPassword: 'استعادة كلمة المرور',
    fullName: 'الاسم الكامل',
    email: 'البريد الإلكتروني',
    phoneOptional: 'رقم الهاتف (اختياري - الجزائر)',
    uidOptional: 'معرف Free Fire UID (اختياري)',
    password: 'كلمة المرور',
    confirmPassword: 'تأكيد كلمة المرور',
    rememberMe: 'تذكرني',
    acceptTerms: 'أوافق على شروط الاستخدام وسياسة الخصوصية في KRYPTON',
    forgotPasswordLink: 'نسيت كلمة المرور؟',
    haveAccount: 'لديك حساب بالفعل؟ تسجيل الدخول',
    noAccount: 'ليس لديك حساب؟ إنشاء حساب جديد',
    orSocial: 'أو المتابعة عبر',
    continueGoogle: 'المتابعة عبر Google',
    continueTikTok: 'المتابعة عبر TikTok',
    signingIn: 'جاري تسجيل الدخول...',
    creatingAccount: 'جاري إنشاء الحساب...',
    passwordMismatch: 'كلمتا المرور غير متطابقتين.',
    termsRequired: 'يجب الموافقة على الشروط والأحكام لإنشاء الحساب.',
    completeVerification: 'يرجى إكمال التحقق البشري (Cloudflare Turnstile) أولاً.',
    close: 'إغلاق',
  },
  en: {
    signIn: 'Sign In',
    createAccount: 'Create Account',
    myAccount: 'My Account',
    verifyEmail: 'Verify Email',
    resetPassword: 'Reset Password',
    fullName: 'Full Name',
    email: 'Email Address',
    phoneOptional: 'Algerian Phone (Optional)',
    uidOptional: 'Free Fire UID (Optional)',
    password: 'Password',
    confirmPassword: 'Confirm Password',
    rememberMe: 'Remember me',
    acceptTerms: 'I accept the KRYPTON Terms & Conditions and Privacy Policy',
    forgotPasswordLink: 'Forgot password?',
    haveAccount: 'Already have an account? Sign In',
    noAccount: "Don't have an account? Create Account",
    orSocial: 'Or continue with',
    continueGoogle: 'Continue with Google',
    continueTikTok: 'Continue with TikTok',
    signingIn: 'Signing in...',
    creatingAccount: 'Creating account...',
    passwordMismatch: 'Passwords do not match.',
    termsRequired: 'Please accept the terms & conditions to create an account.',
    completeVerification: 'Please complete the Cloudflare Turnstile human verification first.',
    close: 'Close',
  },
  fr: {
    signIn: 'Connexion',
    createAccount: 'Créer un compte',
    myAccount: 'Mon compte',
    verifyEmail: 'Vérifier e-mail',
    resetPassword: 'Mot de passe oublié',
    fullName: 'Nom complet',
    email: 'Adresse e-mail',
    phoneOptional: 'Téléphone Algérie (Optionnel)',
    uidOptional: 'Free Fire UID (Optionnel)',
    password: 'Mot de passe',
    confirmPassword: 'Confirmer le mot de passe',
    rememberMe: 'Se souvenir de moi',
    acceptTerms: "J'accepte les conditions d'utilisation et la confidentialité KRYPTON",
    forgotPasswordLink: 'Mot de passe oublié ?',
    haveAccount: 'Déjà un compte ? Connexion',
    noAccount: 'Pas encore de compte ? Créer un compte',
    orSocial: 'Ou continuer avec',
    continueGoogle: 'Continuer avec Google',
    continueTikTok: 'Continuer avec TikTok',
    signingIn: 'Connexion en cours...',
    creatingAccount: 'Création du compte...',
    passwordMismatch: 'Les mots de passe ne correspondent pas.',
    termsRequired: 'Veuillez accepter les conditions pour créer un compte.',
    completeVerification: 'Veuillez d’abord compléter la vérification humaine (Cloudflare Turnstile).',
    close: 'Fermer',
  },
};

const FALLBACK_FIREBASE_ALLOWED_SPECIAL =
  '^$*.[]{}()?"!@#%&/\\,><\':;|_~`-';

const FALLBACK_FIREBASE_POLICY: PasswordPolicy = {
  customStrengthOptions: {
    minPasswordLength: 8,
    maxPasswordLength: 72,
    containsLowercaseLetter: true,
    containsUppercaseLetter: true,
    containsNumericCharacter: true,
    containsNonAlphanumericCharacter: true,
  },
  allowedNonAlphanumericCharacters: FALLBACK_FIREBASE_ALLOWED_SPECIAL,
  enforcementState: 'ENFORCE',
  forceUpgradeOnSignin: false,
};

let cachedFirebasePasswordPolicy: PasswordPolicy | null = null;

async function fetchFirebasePasswordPolicy(): Promise<PasswordPolicy> {
  if (cachedFirebasePasswordPolicy) return cachedFirebasePasswordPolicy;
  try {
    const status = await validatePassword(auth, '');
    if (status?.passwordPolicy?.customStrengthOptions) {
      cachedFirebasePasswordPolicy = status.passwordPolicy;
      return status.passwordPolicy;
    }
  } catch {
    // Offline or unreachable — fall back to the exact policy enforced in this Firebase project
  }
  return FALLBACK_FIREBASE_POLICY;
}

const PASSWORD_REQUIREMENT_COPY: Record<
  'ar' | 'en' | 'fr',
  {
    title: string;
    minLength: (n: number) => string;
    maxLength: (n: number) => string;
    lowercase: string;
    uppercase: string;
    number: string;
    special: string;
    match: string;
    resetCode: string;
    newPasswordLabel: (n: number) => string;
    confirmResetBtn: string;
    backToLogin: string;
  }
> = {
  ar: {
    title: 'شروط كلمة المرور (حسب Firebase):',
    minLength: (n) => `${n} أحرف على الأقل`,
    maxLength: (n) => `${n} حرفاً كحد أقصى`,
    lowercase: 'حرف إنجليزي صغير واحد على الأقل (a-z)',
    uppercase: 'حرف إنجليزي كبير واحد على الأقل (A-Z)',
    number: 'رقم واحد على الأقل (0-9)',
    special: 'رمز خاص واحد على الأقل (مثل ! @ # $ % _ -)',
    match: 'تطابق كلمتي المرور',
    resetCode: 'رمز الاستعادة',
    newPasswordLabel: (n) => `كلمة المرور الجديدة (${n}+ أحرف)`,
    confirmResetBtn: 'تأكيد كلمة المرور الجديدة',
    backToLogin: 'العودة إلى تسجيل الدخول',
  },
  en: {
    title: 'Password requirements (Firebase policy):',
    minLength: (n) => `At least ${n} characters`,
    maxLength: (n) => `Maximum ${n} characters`,
    lowercase: 'At least one lowercase letter (a-z)',
    uppercase: 'At least one uppercase letter (A-Z)',
    number: 'At least one number (0-9)',
    special: 'At least one special character (e.g. ! @ # $ % _ -)',
    match: 'Passwords match',
    resetCode: 'Reset code',
    newPasswordLabel: (n) => `New password (${n}+ characters)`,
    confirmResetBtn: 'Confirm new password',
    backToLogin: 'Back to sign in',
  },
  fr: {
    title: 'Exigences du mot de passe (politique Firebase) :',
    minLength: (n) => `Au moins ${n} caractères`,
    maxLength: (n) => `${n} caractères maximum`,
    lowercase: 'Au moins une lettre minuscule (a-z)',
    uppercase: 'Au moins une lettre majuscule (A-Z)',
    number: 'Au moins un chiffre (0-9)',
    special: 'Au moins un caractère spécial (ex. ! @ # $ % _ -)',
    match: 'Les mots de passe correspondent',
    resetCode: 'Code de réinitialisation',
    newPasswordLabel: (n) => `Nouveau mot de passe (${n}+ caractères)`,
    confirmResetBtn: 'Confirmer le nouveau mot de passe',
    backToLogin: 'Retour à la connexion',
  },
};

function PasswordRequirements({
  password,
  confirmPassword,
  lang,
}: {
  password: string;
  confirmPassword: string;
  lang: 'ar' | 'en' | 'fr';
}) {
  const [policy, setPolicy] = useState<PasswordPolicy>(
    () => cachedFirebasePasswordPolicy || FALLBACK_FIREBASE_POLICY
  );

  useEffect(() => {
    let active = true;
    void fetchFirebasePasswordPolicy().then((livePolicy) => {
      if (active) setPolicy(livePolicy);
    });
    return () => {
      active = false;
    };
  }, []);

  const copy = PASSWORD_REQUIREMENT_COPY[lang] || PASSWORD_REQUIREMENT_COPY.ar;
  const opts = policy.customStrengthOptions || {};
  const allowedSpecial =
    policy.allowedNonAlphanumericCharacters || FALLBACK_FIREBASE_ALLOWED_SPECIAL;
  const hasStartedPassword = password.length > 0;
  const hasStartedConfirm = confirmPassword.length > 0;

  const rules: Array<{ key: string; label: string; met: boolean; active: boolean }> = [];

  if (typeof opts.minPasswordLength === 'number' && opts.minPasswordLength > 0) {
    rules.push({
      key: 'min',
      label: copy.minLength(opts.minPasswordLength),
      met: password.length >= opts.minPasswordLength,
      active: hasStartedPassword,
    });
  }

  if (typeof opts.maxPasswordLength === 'number' && opts.maxPasswordLength > 0) {
    rules.push({
      key: 'max',
      label: copy.maxLength(opts.maxPasswordLength),
      met: hasStartedPassword && password.length <= opts.maxPasswordLength,
      active: hasStartedPassword,
    });
  }

  if (opts.containsLowercaseLetter) {
    rules.push({
      key: 'lower',
      label: copy.lowercase,
      met: /[a-z]/.test(password),
      active: hasStartedPassword,
    });
  }

  if (opts.containsUppercaseLetter) {
    rules.push({
      key: 'upper',
      label: copy.uppercase,
      met: /[A-Z]/.test(password),
      active: hasStartedPassword,
    });
  }

  if (opts.containsNumericCharacter) {
    rules.push({
      key: 'num',
      label: copy.number,
      met: /[0-9]/.test(password),
      active: hasStartedPassword,
    });
  }

  if (opts.containsNonAlphanumericCharacter) {
    const hasAllowedSpecial = Array.from(password).some((ch) =>
      allowedSpecial.includes(ch)
    );
    rules.push({
      key: 'special',
      label: copy.special,
      met: hasAllowedSpecial,
      active: hasStartedPassword,
    });
  }

  rules.push({
    key: 'match',
    label: copy.match,
    met: hasStartedConfirm && password === confirmPassword,
    active: hasStartedConfirm,
  });

  return (
    <div
      className="rounded-xl border border-white/10 bg-[#080B16]/70 px-3 py-2.5 space-y-1.5"
      aria-live="polite"
    >
      <p className="text-[11px] font-semibold text-[#94A3B8]">{copy.title}</p>
      <ul className="space-y-1">
        {rules.map((rule) => {
          const colorClass = rule.met
            ? 'text-emerald-400'
            : rule.active
            ? 'text-red-400'
            : 'text-[#94A3B8]';
          return (
            <li
              key={rule.key}
              className={`flex items-start gap-2 text-xs leading-snug transition-colors ${colorClass}`}
            >
              {rule.met ? (
                <CheckCircle2
                  className="h-3.5 w-3.5 mt-0.5 shrink-0 text-emerald-400"
                  aria-hidden="true"
                />
              ) : (
                <Circle
                  className={`h-3.5 w-3.5 mt-0.5 shrink-0 ${
                    rule.active ? 'text-red-400' : 'text-[#64748B]'
                  }`}
                  aria-hidden="true"
                />
              )}
              <span>{rule.label}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function AuthModal({
  open,
  initialTab,
  initialReferralCode,
  deepLink,
  onDeepLinkConsumed,
  publicConfig,
  verificationSettings,
  currentUser,
  authToken,
  onClose,
  onAuthSuccess,
  onReferralConsumed,
  onLogout,
  onQuickCheckUid,
  onOpenComplaints,
  onOpenAdminDashboard,
  onOpenSettings,
}: AuthModalProps) {
  const { lang: globalLang, setLang: setGlobalLang } = useI18n();
  const [lang, setLangState] = useState<AuthUiLang>(globalLang);
  const setLang = useCallback(
    (next: AuthUiLang) => {
      setLangState(next);
      setGlobalLang(next);
    },
    [setGlobalLang]
  );
  useEffect(() => {
    setLangState(globalLang);
  }, [globalLang]);
  const [tab, setTab] = useState<PublicAuthTab>(initialTab);
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<'google' | 'tiktok' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [captcha, setCaptcha] = useState<CaptchaPayload>({});
  const [captchaRefresh, setCaptchaRefresh] = useState(0);

  // Sign In fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);

  // Create Account fields
  const [regFullName, setRegFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regUid, setRegUid] = useState('');
  const [regReferralCode, setRegReferralCode] = useState(initialReferralCode || '');
  const [regReferralContext, setRegReferralContext] = useState<GameType>('freefire');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPass, setShowRegPass] = useState(false);
  const [showRegConfirm, setShowRegConfirm] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);

  // Verify Email fields
  const [verifyEmailAddr, setVerifyEmailAddr] = useState('');
  const [checkingVerification, setCheckingVerification] = useState(false);
  const [resendingVerification, setResendingVerification] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [emailVerifiedStandalone, setEmailVerifiedStandalone] = useState(false);

  // Forgot / Reset Password fields
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [firebaseResetOobCode, setFirebaseResetOobCode] = useState<string | null>(
    null
  );
  const [resetNewPass, setResetNewPass] = useState('');
  const [resetConfirmPass, setResetConfirmPass] = useState('');
  const [showResetPass, setShowResetPass] = useState(false);
  const [showResetConfirmPass, setShowResetConfirmPass] = useState(false);
  const [resetStage, setResetStage] = useState<'request' | 'confirm'>('request');

  // My Account Wallets, Referrals & DNA Cards
  const [walletLoading, setWalletLoading] = useState(false);
  const [invitedCount, setInvitedCount] = useState(0);
  const [myTransactions, setMyTransactions] = useState<PointTransaction[]>([]);
  const [myDnaCards, setMyDnaCards] = useState<DnaCardRecord[]>([]);
  const [redeemCodeInput, setRedeemCodeInput] = useState('');
  const [redeemGameContext, setRedeemGameContext] = useState<GameType>('freefire');
  const [redeemBusy, setRedeemBusy] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);

  const wasOpenRef = useRef(false);
  const consumedDeepLinkRef = useRef<string | null>(null);
  const submitLockRef = useRef(false);
  const resendLockRef = useRef(false);
  const checkLockRef = useRef(false);
  const { isOnline: serverOnline, checkNow: recheckConnectivity } = useServerConnectivity();

  const c = COPY[lang];
  const isRtl = lang === 'ar';

  const humanCheckEnabled =
    verificationSettings?.enabled !== false &&
    publicConfig?.humanVerificationEnabled !== false;
  const requireLoginCaptcha =
    humanCheckEnabled && verificationSettings?.requireOnLogin !== false;
  const requireRegisterCaptcha =
    humanCheckEnabled && verificationSettings?.requireOnRegister !== false;
  const requireForgotCaptcha =
    humanCheckEnabled && verificationSettings?.requireOnForgotPassword !== false;

  useEffect(() => {
    if (initialReferralCode && !regReferralCode) {
      setRegReferralCode(initialReferralCode);
    }
  }, [initialReferralCode, regReferralCode]);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setTab(currentUser && initialTab === 'login' ? 'account' : initialTab);
      if (initialReferralCode) {
        setRegReferralCode((prev) => prev || initialReferralCode);
        setRedeemCodeInput((prev) => prev || initialReferralCode);
      }
      setError(null);
      setNotice(null);
      setCaptcha({});
      setCaptchaRefresh((n) => n + 1);
    }
    wasOpenRef.current = open;
  }, [open, initialTab, currentUser, initialReferralCode]);

  useEffect(() => {
    setCaptcha({});
    setCaptchaRefresh((n) => n + 1);
  }, [tab]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  useEffect(() => {
    if (!open) return;
    const targetEmail =
      verifyEmailAddr.trim() || auth.currentUser?.email || '';
    if (targetEmail) {
      const rem = readRemainingCooldownSeconds(targetEmail);
      if (rem > 0) setResendCooldown(rem);
    }
  }, [open, tab, verifyEmailAddr]);

  const completeVerifiedFirebaseSession = useCallback(
    async (
      firebaseUser: User,
      options?: {
        rememberMe?: boolean;
        fullName?: string;
        phone?: string;
        favoriteUid?: string;
        successNotice?: string;
      }
    ): Promise<boolean> => {
      if (!firebaseUser.emailVerified) {
        return false;
      }
      const idToken = await getIdToken(firebaseUser, true);
      const pendingMeta = firebaseUser.email
        ? readPendingProfileMeta(firebaseUser.email)
        : null;
      const resolvedName =
        options?.fullName?.trim() ||
        pendingMeta?.fullName?.trim() ||
        firebaseUser.displayName?.trim() ||
        undefined;
      const resolvedPhone =
        options?.phone?.trim() || pendingMeta?.phone?.trim() || undefined;
      const resolvedUid =
        options?.favoriteUid?.trim() ||
        pendingMeta?.favoriteUid?.trim() ||
        undefined;
      const resolvedRefCode =
        pendingMeta?.referralCode?.trim().toUpperCase() ||
        regReferralCode.trim().toUpperCase() ||
        initialReferralCode?.trim().toUpperCase() ||
        undefined;
      const resolvedRefContext =
        pendingMeta?.referralContext || regReferralContext || 'freefire';

      const sessionRes = await fetch(apiUrl('/api/auth/firebase/session'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          idToken,
          fullName: resolvedName,
          phone: resolvedPhone,
          favoriteUid: resolvedUid,
          referralCode: resolvedRefCode,
          referralContext: resolvedRefContext,
          rememberMe: options?.rememberMe,
          acceptTerms: true,
        }),
      });
      const parsed = await readJsonSafe<{
        token?: string;
        user?: AuthUser;
        requiresEmailVerification?: boolean;
        message?: string;
        error?: string;
      }>(sessionRes);

      if (!parsed.ok || !parsed.data?.user) {
        if (parsed.data?.requiresEmailVerification) {
          setTab('verify');
        }
        setError(
          parsed.error ||
            (lang === 'ar'
              ? 'تعذّر تفعيل الجلسة بعد التحقق.'
              : lang === 'fr'
              ? 'Impossible d’activer la session vérifiée.'
              : 'Could not activate verified session.')
        );
        return false;
      }

      if (firebaseUser.email) {
        void syncVerifiedUserToFirestore({
          uid: firebaseUser.uid,
          displayName:
            resolvedName ||
            parsed.data.user.fullName ||
            firebaseUser.email.split('@')[0] ||
            'KRYPTON Player',
          email: firebaseUser.email,
          phone: resolvedPhone,
          favoriteUid: resolvedUid,
        }).catch(() => {});
      }

      clearPendingProfileMeta();
      if (resolvedRefCode) onReferralConsumed?.();
      setEmailVerifiedStandalone(false);
      onAuthSuccess(parsed.data.user, parsed.data.token ?? null);
      setTab('account');
      setNotice(
        options?.successNotice ||
          (lang === 'ar'
            ? 'تم تأكيد البريد الإلكتروني وتسجيل الدخول بنجاح.'
            : lang === 'fr'
            ? 'E-mail vérifié et connexion réussie.'
            : 'Email verified and signed in successfully.')
      );
      return true;
    },
    [lang, onAuthSuccess, regReferralCode, regReferralContext, initialReferralCode, onReferralConsumed]
  );

  const handleCheckVerification = useCallback(
    async (silentIfMissing = false) => {
      if (checkLockRef.current) return;
      checkLockRef.current = true;
      setError(null);
      if (!silentIfMissing) setNotice(null);
      setCheckingVerification(true);
      try {
        const user = auth.currentUser;
        if (!user) {
          if (!silentIfMissing) {
            setError(
              lang === 'ar'
                ? 'للمتابعة بعد الضغط على رابط التفعيل في بريدك، يرجى تسجيل الدخول ببريدك الإلكتروني وكلمة المرور.'
                : lang === 'fr'
                ? 'Après avoir cliqué sur le lien de vérification, connectez-vous avec votre e-mail et mot de passe.'
                : 'After clicking the verification link in your inbox, sign in with your email and password.'
            );
          }
          return;
        }

        await reload(user);

        if (!user.emailVerified) {
          setError(
            lang === 'ar'
              ? 'لم يتم تأكيد البريد الإلكتروني بعد. افتح رسالة Firebase في بريدك (أو مجلد Spam) واضغط على رابط التفعيل أولاً ثم اضغط Check Verification.'
              : lang === 'fr'
              ? "Votre e-mail n'est pas encore vérifié. Ouvrez le lien reçu par e-mail puis cliquez sur Check Verification."
              : 'Email is not verified yet. Open the Firebase verification link in your inbox (check Spam too), then click Check Verification.'
          );
          return;
        }

        await completeVerifiedFirebaseSession(user, {
          rememberMe,
        });
      } catch (err) {
        setError(mapFirebaseAuthError(err, lang));
      } finally {
        setCheckingVerification(false);
        checkLockRef.current = false;
      }
    },
    [completeVerifiedFirebaseSession, lang, rememberMe]
  );

  useEffect(() => {
    if (!open || !deepLink) return;
    const key = `${deepLink.action}:${deepLink.email || ''}:${deepLink.oobCode || deepLink.token || ''}`;
    if (consumedDeepLinkRef.current === key) return;
    consumedDeepLinkRef.current = key;

    if (deepLink.action === 'firebase-verify' && deepLink.oobCode) {
      setTab('verify');
      setError(null);
      setNotice(null);
      setCheckingVerification(true);
      void (async () => {
        try {
          await applyActionCode(auth, deepLink.oobCode!);
          if (auth.currentUser) {
            await reload(auth.currentUser);
            if (auth.currentUser.emailVerified) {
              await completeVerifiedFirebaseSession(auth.currentUser, {
                rememberMe,
              });
              return;
            }
          }
          setEmailVerifiedStandalone(true);
          setNotice(
            lang === 'ar'
              ? 'تم تأكيد بريدك الإلكتروني بنجاح! يمكنك الآن تسجيل الدخول إلى حسابك في KRYPTON FF.'
              : lang === 'fr'
              ? 'Votre adresse e-mail est vérifiée ! Vous pouvez maintenant vous connecter.'
              : 'Your email address has been verified! You can now sign in to KRYPTON FF.'
          );
        } catch (err) {
          setError(mapFirebaseAuthError(err, lang));
        } finally {
          setCheckingVerification(false);
        }
      })();
    } else if (deepLink.action === 'firebase-verify-continue') {
      setTab('verify');
      if (deepLink.email) setVerifyEmailAddr(deepLink.email);
      setEmailVerifiedStandalone(true);
      if (auth.currentUser) {
        void handleCheckVerification(true);
      } else {
        setNotice(
          lang === 'ar'
            ? 'إذا قمت بتأكيد بريدك عبر الرابط، يمكنك تسجيل الدخول الآن أو الضغط على Check Verification.'
            : lang === 'fr'
            ? 'Si vous avez confirmé votre e-mail via le lien, connectez-vous maintenant.'
            : 'If you completed email verification via the link, sign in now or click Check Verification.'
        );
      }
    } else if (deepLink.action === 'firebase-reset' && deepLink.oobCode) {
      setFirebaseResetOobCode(deepLink.oobCode);
      setResetCode('');
      setResetNewPass('');
      setResetConfirmPass('');
      setResetStage('confirm');
      setTab('forgot');
      setError(null);
      void verifyPasswordResetCode(auth, deepLink.oobCode)
        .then((verifiedEmail) => {
          if (verifiedEmail) setForgotEmail(verifiedEmail);
          setNotice(
            lang === 'ar'
              ? 'تم التحقق من رابط استعادة كلمة المرور. أدخل كلمة المرور الجديدة الآن.'
              : lang === 'fr'
              ? 'Lien de réinitialisation vérifié. Saisissez votre nouveau mot de passe.'
              : 'Reset link verified. Enter your new password below.'
          );
        })
        .catch((err) => {
          setFirebaseResetOobCode(null);
          setResetStage('request');
          setError(mapFirebaseAuthError(err, lang));
        });
    } else if (deepLink.action === 'reset-password') {
      setFirebaseResetOobCode(null);
      setForgotEmail(deepLink.email || '');
      setResetCode(deepLink.token || '');
      setResetNewPass('');
      setResetConfirmPass('');
      setResetStage('confirm');
      setTab('forgot');
      setError(null);
      setNotice(
        lang === 'ar'
          ? 'تم تعبئة رمز الاستعادة تلقائياً. أدخل كلمة المرور الجديدة الآن.'
          : lang === 'fr'
          ? 'Code de réinitialisation pré-rempli. Entrez votre nouveau mot de passe.'
          : 'Reset code pre-filled. Enter your new password below.'
      );
    }
    onDeepLinkConsumed?.();
  }, [
    open,
    deepLink,
    onDeepLinkConsumed,
    completeVerifiedFirebaseSession,
    handleCheckVerification,
    lang,
    rememberMe,
  ]);

  useEffect(() => {
    const handleOAuthMessage = async (event: MessageEvent) => {
      const apiBaseOrigin = (() => {
        const base = getApiBaseUrl();
        if (!base) return window.location.origin;
        try {
          return new URL(base).origin;
        } catch {
          return window.location.origin;
        }
      })();
      if (
        event.origin !== window.location.origin &&
        event.origin !== apiBaseOrigin
      ) {
        return;
      }
      const data = event.data as
        | { type?: string; provider?: string; error?: string }
        | undefined;
      if (!data?.type) return;

      if (data.type === 'OAUTH_AUTH_SUCCESS') {
        setOauthLoading(null);
        setError(null);
        setNotice(
          lang === 'ar'
            ? 'تم تسجيل الدخول بنجاح.'
            : lang === 'fr'
            ? 'Connexion réussie.'
            : 'Signed in successfully.'
        );
        try {
          const meRes = await fetch(apiUrl('/api/auth/me'), {
            credentials: 'include',
          });
          const meParsed = await readJsonSafe<{ user?: AuthUser }>(meRes);
          if (meParsed.ok && meParsed.data?.user) {
            onAuthSuccess(meParsed.data.user, null);
            setTab('account');
          }
        } catch {
          // ignore
        }
      } else if (data.type === 'OAUTH_AUTH_ERROR') {
        setOauthLoading(null);
        setError(data.error || 'OAuth sign-in failed.');
      }
    };

    window.addEventListener('message', handleOAuthMessage);
    return () => window.removeEventListener('message', handleOAuthMessage);
  }, [onAuthSuccess, lang]);

  const loadWalletOverview = useCallback(async () => {
    if (!currentUser) return;
    setWalletLoading(true);
    try {
      const res = await fetch(apiUrl('/api/wallets/me'), {
        credentials: 'include',
        headers: getAuthHeaders(authToken),
      });
      const parsed = await readJsonSafe<{
        ffPoints?: number;
        pubgPoints?: number;
        referralCode?: string;
        referredByUserId?: string | null;
        referralContext?: GameType | null;
        invitedCount?: number;
        transactions?: PointTransaction[];
        dnaCards?: DnaCardRecord[];
      }>(res);
      if (parsed.ok && parsed.data) {
        setInvitedCount(parsed.data.invitedCount ?? 0);
        setMyTransactions(parsed.data.transactions || []);
        setMyDnaCards(parsed.data.dnaCards || []);
      }
    } catch {
      // ignore
    } finally {
      setWalletLoading(false);
    }
  }, [currentUser, authToken]);

  useEffect(() => {
    if (!open || tab !== 'account' || !currentUser) return;
    void loadWalletOverview();
  }, [open, tab, currentUser, loadWalletOverview]);

  if (!open) return null;

  const startOAuth = async (provider: 'google' | 'tiktok') => {
    if (submitLockRef.current || oauthLoading) return;
    setError(null);
    setNotice(null);
    if (!serverOnline) {
      const ok = await recheckConnectivity();
      if (!ok) {
        setError(
          lang === 'ar'
            ? 'تسجيل الدخول يتطلب اتصالاً بالإنترنت. تحقق من الشبكة ثم أعد المحاولة.'
            : lang === 'fr'
            ? 'La connexion nécessite un accès Internet. Réessayez une fois connecté.'
            : 'Sign-in requires an internet connection. Reconnect and try again.'
        );
        return;
      }
    }
    setOauthLoading(provider);
    try {
      const res = await fetch(apiUrl(`/api/auth/oauth/${provider}/url`), {
        credentials: 'include',
      });
      const parsed = await readJsonSafe<{ url?: string; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.url) {
        setOauthLoading(null);
        setError(
          parsed.error ||
            (lang === 'ar'
              ? `تعذّر بدء تسجيل الدخول عبر ${provider}.`
              : lang === 'fr'
              ? `Impossible de démarrer la connexion via ${provider}.`
              : `Could not start ${provider} sign-in.`)
        );
        return;
      }
      const w = 520;
      const h = 640;
      const left = Math.max(0, window.screenX + (window.outerWidth - w) / 2);
      const top = Math.max(0, window.screenY + (window.outerHeight - h) / 2);
      const popup = window.open(
        parsed.data.url,
        `krypton_oauth_${provider}`,
        `width=${w},height=${h},left=${left},top=${top}`
      );
      if (!popup) {
        setOauthLoading(null);
        setError(
          lang === 'ar'
            ? 'يرجى السماح بالنوافذ المنبثقة (Popups) لإتمام تسجيل الدخول.'
            : lang === 'fr'
            ? 'Veuillez autoriser les fenêtres contextuelles (pop-ups) pour finaliser la connexion.'
            : 'Please allow browser pop-ups to complete sign-in.'
        );
      }
    } catch {
      setOauthLoading(null);
      setError(
        lang === 'ar'
          ? 'تعذّر الاتصال بخادم OAuth.'
          : lang === 'fr'
          ? 'Impossible de contacter le serveur OAuth.'
          : 'Could not reach the OAuth server.'
      );
    }
  };

  const getOfflineAuthMessage = () =>
    lang === 'ar'
      ? 'تسجيل الدخول وإنشاء الحساب واستعادة كلمة المرور تتطلب اتصالاً بالإنترنت. يمكنك متابعة استخدام الموقع والذكاء الاصطناعي أوفلاين.'
      : lang === 'fr'
      ? 'La connexion, l’inscription et la récupération nécessitent Internet. Vous pouvez continuer à utiliser le site et l’IA hors ligne.'
      : 'Sign-in, registration, and password recovery require an internet connection. Offline site features and AI remain available.';

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || loading) return;
    setError(null);
    setNotice(null);

    if (!serverOnline) {
      const ok = await recheckConnectivity();
      if (!ok) {
        setError(getOfflineAuthMessage());
        return;
      }
    }

    if (
      requireLoginCaptcha &&
      !(captcha.turnstileToken || captcha.challengeProof)
    ) {
      setError(c.completeVerification);
      return;
    }

    const emailTrimmed = loginEmail.trim().toLowerCase();
    submitLockRef.current = true;
    setLoading(true);
    try {
      const precheckRes = await fetch(apiUrl('/api/auth/firebase/precheck'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          action: 'login',
          email: emailTrimmed,
          lang,
          ...(requireLoginCaptcha ? captcha : {}),
        }),
      });
      const precheckParsed = await readJsonSafe<{
        ok?: boolean;
        precheckToken?: string;
        error?: string;
      }>(precheckRes);
      if (!precheckRes.ok || !precheckParsed.ok) {
        setCaptcha({});
        setCaptchaRefresh((n) => n + 1);
        setError(
          precheckParsed.error ||
            (lang === 'ar'
              ? 'تعذّر التحقق الأمني قبل تسجيل الدخول.'
              : lang === 'fr'
              ? 'Échec du contrôle de sécurité avant connexion.'
              : 'Security verification check failed before sign-in.')
        );
        return;
      }
      const precheckToken = precheckParsed.data?.precheckToken;

      let signedInUser: User | null = null;
      let firebaseSignInError: unknown = null;
      try {
        const cred = await signInWithEmailAndPassword(
          auth,
          emailTrimmed,
          loginPassword
        );
        await reload(cred.user);
        signedInUser = cred.user;
      } catch (firebaseErr) {
        firebaseSignInError = firebaseErr;
      }

      if (signedInUser) {
        if (!signedInUser.emailVerified) {
          setVerifyEmailAddr(emailTrimmed);
          setEmailVerifiedStandalone(false);
          setTab('verify');
          setError(
            lang === 'ar'
              ? 'حسابك غير مفعّل بعد. يرجى فتح رابط تأكيد البريد الإلكتروني المرسل إليك ثم الضغط على Check Verification.'
              : lang === 'fr'
              ? "Votre compte n'est pas encore vérifié. Ouvrez le lien reçu par e-mail puis cliquez sur Check Verification."
              : 'Your email is not verified yet. Please click the verification link in your inbox, then click Check Verification.'
          );
          return;
        }

        await completeVerifiedFirebaseSession(signedInUser, {
          rememberMe,
        });
        return;
      }

      const errCode = (firebaseSignInError as { code?: string })?.code || '';
      const shouldTryLegacyFallback =
        errCode === 'auth/user-not-found' ||
        errCode === 'auth/invalid-credential';

      if (!shouldTryLegacyFallback) {
        setCaptcha({});
        setCaptchaRefresh((n) => n + 1);
        setError(mapFirebaseAuthError(firebaseSignInError, lang));
        return;
      }

      // Legacy fallback ONLY for pre-existing verified accounts created before Firebase migration
      const legacyRes = await fetch(apiUrl('/api/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          email: emailTrimmed,
          password: loginPassword,
          rememberMe,
          lang,
          ...(precheckToken
            ? { precheckToken }
            : requireLoginCaptcha
            ? captcha
            : {}),
        }),
      });
      const legacyParsed = await readJsonSafe<{
        token?: string;
        user?: AuthUser;
        requiresEmailVerification?: boolean;
        error?: string;
      }>(legacyRes);
      if (!legacyParsed.ok || !legacyParsed.data?.user) {
        setCaptcha({});
        setCaptchaRefresh((n) => n + 1);
        if (legacyParsed.data?.requiresEmailVerification) {
          setVerifyEmailAddr(emailTrimmed);
          setTab('verify');
        }
        setError(
          legacyParsed.error || mapFirebaseAuthError(firebaseSignInError, lang)
        );
        return;
      }

      onAuthSuccess(legacyParsed.data.user, legacyParsed.data.token ?? null);
      setTab('account');
      setNotice(
        lang === 'ar'
          ? 'تم تسجيل الدخول بنجاح.'
          : lang === 'fr'
          ? 'Connecté avec succès.'
          : 'Signed in successfully.'
      );
    } catch {
      const reachable = await probeServerReachability({ force: true });
      setError(
        !reachable
          ? getOfflineAuthMessage()
          : lang === 'ar'
          ? 'تعذّر الاتصال بخادم المصادقة.'
          : lang === 'fr'
          ? 'Impossible de joindre le serveur d’authentification.'
          : 'Could not connect to authentication server.'
      );
    } finally {
      submitLockRef.current = false;
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || loading) return;
    setError(null);
    setNotice(null);

    if (!serverOnline) {
      const ok = await recheckConnectivity();
      if (!ok) {
        setError(getOfflineAuthMessage());
        return;
      }
    }

    if (regPassword !== regConfirmPassword) {
      setError(c.passwordMismatch);
      return;
    }
    if (!acceptTerms) {
      setError(c.termsRequired);
      return;
    }
    if (
      requireRegisterCaptcha &&
      !(captcha.turnstileToken || captcha.challengeProof)
    ) {
      setError(c.completeVerification);
      return;
    }

    const emailTrimmed = regEmail.trim().toLowerCase();
    const fullNameTrimmed = regFullName.trim();

    submitLockRef.current = true;
    setLoading(true);
    try {
      const precheckRes = await fetch(apiUrl('/api/auth/firebase/precheck'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          action: 'register',
          email: emailTrimmed,
          fullName: fullNameTrimmed,
          acceptTerms: true,
          lang,
          ...(requireRegisterCaptcha ? captcha : {}),
        }),
      });
      const precheckParsed = await readJsonSafe<{ ok?: boolean; error?: string }>(
        precheckRes
      );
      if (!precheckRes.ok || !precheckParsed.ok) {
        setCaptcha({});
        setCaptchaRefresh((n) => n + 1);
        setError(
          precheckParsed.error ||
            (lang === 'ar'
              ? 'تعذّر إنشاء الحساب.'
              : lang === 'fr'
              ? 'Impossible de créer le compte.'
              : 'Could not create account.')
        );
        return;
      }

      const cred = await createUserWithEmailAndPassword(
        auth,
        emailTrimmed,
        regPassword
      );
      if (fullNameTrimmed) {
        await updateProfile(cred.user, {
          displayName: fullNameTrimmed,
        }).catch(() => {});
      }

      writePendingProfileMeta({
        email: emailTrimmed,
        fullName: fullNameTrimmed,
        phone: regPhone.trim() || undefined,
        favoriteUid: regUid.trim() || undefined,
        referralCode: regReferralCode.trim().toUpperCase() || undefined,
        referralContext: regReferralContext,
      });

      await sendFirebaseVerificationEmailWithFallback(cred.user);
      persistResendCooldown(emailTrimmed, RESEND_COOLDOWN_SECONDS);
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      setVerifyEmailAddr(emailTrimmed);
      setEmailVerifiedStandalone(false);
      setTab('verify');
      setNotice(
        lang === 'ar'
          ? 'تم إنشاء حسابك وإرسال رابط تأكيد البريد الإلكتروني عبر Firebase Authentication. افتح بريدك واضغط على الرابط ثم اضغط Check Verification.'
          : lang === 'fr'
          ? 'Compte créé ! Un lien de vérification Firebase a été envoyé à votre e-mail. Cliquez dessus puis sur Check Verification.'
          : 'Account created! A Firebase verification link has been sent to your email. Click the link, then click Check Verification.'
      );
    } catch (err) {
      setCaptcha({});
      setCaptchaRefresh((n) => n + 1);
      setError(mapFirebaseAuthError(err, lang));
    } finally {
      submitLockRef.current = false;
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (resendLockRef.current || resendingVerification || resendCooldown > 0) {
      return;
    }

    const user = auth.currentUser;
    const targetEmail = (
      verifyEmailAddr.trim() ||
      user?.email ||
      ''
    ).toLowerCase();

    if (!targetEmail) {
      setError(
        lang === 'ar'
          ? 'أدخل بريدك الإلكتروني أو سجّل الدخول أولاً لإعادة إرسال رابط التفعيل.'
          : lang === 'fr'
          ? 'Connectez-vous ou saisissez votre e-mail pour renvoyer le lien.'
          : 'Sign in or enter your email first to resend the verification link.'
      );
      return;
    }

    if (!user || (user.email && user.email.toLowerCase() !== targetEmail)) {
      setError(
        lang === 'ar'
          ? 'لأسباب أمنية في Firebase، يرجى إدخال بريدك وكلمة المرور في تبويب تسجيل الدخول أولاً ليتمكن النظام من إعادة إرسال رابط التحقق.'
          : lang === 'fr'
          ? 'Pour renvoyer le lien Firebase, veuillez d’abord vous identifier dans Connexion.'
          : 'To resend your Firebase verification email securely, sign in first from the Sign In tab.'
      );
      return;
    }

    resendLockRef.current = true;
    setResendingVerification(true);
    setError(null);
    setNotice(null);

    try {
      await reload(user);
      if (user.emailVerified) {
        await completeVerifiedFirebaseSession(user, { rememberMe });
        return;
      }

      await sendFirebaseVerificationEmailWithFallback(user);
      persistResendCooldown(targetEmail, RESEND_COOLDOWN_SECONDS);
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      setNotice(
        lang === 'ar'
          ? 'تم إرسال رابط تأكيد جديد إلى بريدك الإلكتروني بنجاح. يرجى فحص البريد الوارد والرسائل غير المرغوب فيها (Spam).'
          : lang === 'fr'
          ? 'Un nouveau lien de vérification a été envoyé à votre adresse e-mail.'
          : 'A new verification email link has been sent to your inbox.'
      );
    } catch (err) {
      setError(mapFirebaseAuthError(err, lang));
    } finally {
      setResendingVerification(false);
      resendLockRef.current = false;
    }
  };

  const handleForgotRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || loading) return;
    setError(null);
    setNotice(null);

    if (!serverOnline) {
      const ok = await recheckConnectivity();
      if (!ok) {
        setError(getOfflineAuthMessage());
        return;
      }
    }

    if (
      requireForgotCaptcha &&
      !(captcha.turnstileToken || captcha.challengeProof)
    ) {
      setError(c.completeVerification);
      return;
    }

    const emailTrimmed = forgotEmail.trim().toLowerCase();
    submitLockRef.current = true;
    setLoading(true);
    try {
      const precheckRes = await fetch(apiUrl('/api/auth/firebase/precheck'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          action: 'forgot_password',
          email: emailTrimmed,
          lang,
          ...(requireForgotCaptcha ? captcha : {}),
        }),
      });
      const precheckParsed = await readJsonSafe<{ ok?: boolean; error?: string }>(
        precheckRes
      );
      if (!precheckRes.ok || !precheckParsed.ok) {
        setCaptcha({});
        setCaptchaRefresh((n) => n + 1);
        setError(
          precheckParsed.error ||
            (lang === 'ar'
              ? 'فشل التحقق الأمني. يرجى المحاولة مجدداً.'
              : lang === 'fr'
              ? 'Échec de la vérification de sécurité. Veuillez réessayer.'
              : 'Security check failed. Please try again.')
        );
        return;
      }

      await sendPasswordResetEmail(auth, emailTrimmed);
      setNotice(
        lang === 'ar'
          ? 'تم إرسال رابط إعادة تعيين كلمة المرور إلى بريدك الإلكتروني عبر Firebase. افتح الرابط لتعيين كلمة مرور جديدة.'
          : lang === 'fr'
          ? 'Un lien de réinitialisation du mot de passe a été envoyé par Firebase à votre adresse e-mail.'
          : 'A Firebase password reset link has been sent to your email address.'
      );
    } catch (err) {
      setCaptcha({});
      setCaptchaRefresh((n) => n + 1);
      setError(mapFirebaseAuthError(err, lang));
    } finally {
      submitLockRef.current = false;
      setLoading(false);
    }
  };

  const handleResetConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || loading) return;
    setError(null);
    setNotice(null);

    if (!serverOnline) {
      const ok = await recheckConnectivity();
      if (!ok) {
        setError(getOfflineAuthMessage());
        return;
      }
    }

    if (resetNewPass !== resetConfirmPass) {
      setError(c.passwordMismatch);
      return;
    }
    submitLockRef.current = true;
    setLoading(true);
    try {
      if (firebaseResetOobCode) {
        await confirmPasswordReset(auth, firebaseResetOobCode, resetNewPass);
        setFirebaseResetOobCode(null);
        setResetNewPass('');
        setResetConfirmPass('');
        setResetStage('request');
        setTab('login');
        setNotice(
          lang === 'ar'
            ? 'تم تحديث كلمة المرور بنجاح. يمكنك تسجيل الدخول الآن.'
            : lang === 'fr'
            ? 'Mot de passe mis à jour avec succès.'
            : 'Password updated successfully. You can now sign in.'
        );
        return;
      }

      const res = await fetch(apiUrl('/api/auth/reset-password'), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: forgotEmail.trim(),
          token: resetCode.trim(),
          newPassword: resetNewPass,
          confirmPassword: resetConfirmPass,
        }),
      });
      const parsed = await readJsonSafe<{ message?: string; error?: string }>(res);
      if (!parsed.ok) {
        setError(
          parsed.error ||
            (lang === 'ar'
              ? 'تعذّر إعادة تعيين كلمة المرور.'
              : lang === 'fr'
              ? 'Impossible de réinitialiser le mot de passe.'
              : 'Could not reset password.')
        );
        return;
      }
      setNotice(
        parsed.data?.message ||
          (lang === 'ar'
            ? 'تم تحديث كلمة المرور بنجاح.'
            : lang === 'fr'
            ? 'Mot de passe mis à jour.'
            : 'Password updated successfully.')
      );
      setResetNewPass('');
      setResetConfirmPass('');
      setResetCode('');
      setTab('login');
      setResetStage('request');
    } catch (err) {
      setError(mapFirebaseAuthError(err, lang));
    } finally {
      submitLockRef.current = false;
      setLoading(false);
    }
  };

  const showSocialOAuth =
    Boolean(publicConfig?.googleOAuthConfigured) ||
    Boolean(publicConfig?.tiktokOAuthConfigured);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="KRYPTON FF Authentication"
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto"
    >
      <div className="relative w-full max-w-lg rounded-2xl border border-white/15 bg-[#080B16] shadow-2xl overflow-hidden my-auto max-h-[92dvh] flex flex-col">
        {/* Top Modal Bar */}
        <div className="flex items-center justify-between gap-2 px-3.5 sm:px-5 py-3 sm:py-4 border-b border-white/10 bg-[#080B16]">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <BrandLogo size="sm" showWordmark />
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div
              role="group"
              aria-label="Auth language"
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#080B16] p-0.5"
            >
              {(['ar', 'en', 'fr'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  className={`rounded px-2 py-1 text-[10px] font-bold uppercase cursor-pointer ${
                    lang === code
                      ? 'bg-[#00E5FF] text-[#080B16]'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>
            <button
              type="button"
              aria-label={c.close}
              onClick={onClose}
              className="rounded-lg p-2 min-h-[40px] min-w-[40px] flex items-center justify-center text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/5 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Public Navigation Tabs (ONLY Sign In / Create Account or My Account) */}
        <div className="flex flex-wrap gap-2 px-3.5 sm:px-5 py-3 border-b border-white/10 bg-[#080B16]">
          {!currentUser ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setTab('login');
                  setError(null);
                }}
                className={`flex-1 min-h-[42px] rounded-lg px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  tab === 'login'
                    ? 'bg-[#00E5FF] text-[#080B16]'
                    : 'bg-[#0E1326] text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                {c.signIn}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('register');
                  setError(null);
                }}
                className={`flex-1 min-h-[42px] rounded-lg px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  tab === 'register'
                    ? 'bg-[#00E5FF] text-[#080B16]'
                    : 'bg-[#0E1326] text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                {c.createAccount}
              </button>
            </>
          ) : (
            <div className="flex flex-wrap w-full items-center justify-between gap-1.5 text-xs">
              <span className="inline-flex items-center gap-2 font-semibold text-[#00E5FF]">
                <UserCheck className="h-4 w-4" />
                <span>{c.myAccount}</span>
              </span>
              <span className="text-[#94A3B8] font-mono-tabular truncate max-w-[200px]">
                {currentUser.email}
              </span>
            </div>
          )}
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto overscroll-contain space-y-4">
          {!serverOnline && !currentUser && (
            <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-100 flex items-start justify-between gap-3">
              <div className="flex items-start gap-2 min-w-0">
                <WifiOff className="h-4 w-4 shrink-0 mt-0.5 text-amber-300" />
                <span>{getOfflineAuthMessage()}</span>
              </div>
              <button
                type="button"
                onClick={() => void recheckConnectivity()}
                className="shrink-0 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25 cursor-pointer"
              >
                {lang === 'ar' ? 'تحديث' : lang === 'fr' ? 'Réessayer' : 'Retry'}
              </button>
            </div>
          )}
          {error && (
            <div className="rounded-xl border border-red-400/35 bg-red-500/10 px-4 py-3 text-xs text-red-200 flex items-start gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
          {notice && (
            <div className="rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-4 py-3 text-xs text-[#00E5FF] flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
          )}

          {/* SIGN IN TAB */}
          {tab === 'login' && !currentUser && (
            <div className="space-y-4">
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs text-[#94A3B8] mb-1.5">
                    {c.email}
                  </label>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="player@example.com"
                    className="w-full rounded-xl border border-white/15 bg-[#080B16] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs text-[#94A3B8] mb-1.5">
                    {c.password}
                  </label>
                  <div className="relative">
                    <input
                      type={showLoginPass ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-[#080B16] px-3.5 py-2.5 pe-10 text-sm text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPass((v) => !v)}
                      aria-label={showLoginPass ? 'Hide password' : 'Show password'}
                      className="absolute inset-y-0 end-0 px-3 flex items-center text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                    >
                      {showLoginPass ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <label className="inline-flex items-center gap-2 text-[#94A3B8] cursor-pointer select-none min-h-[36px]">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="h-4 w-4 rounded border-white/20 bg-[#080B16] accent-[#00E5FF]"
                    />
                    <span>{c.rememberMe}</span>
                  </label>

                  <button
                    type="button"
                    onClick={() => {
                      setTab('forgot');
                      setResetStage('request');
                      setFirebaseResetOobCode(null);
                      setForgotEmail(loginEmail);
                      setError(null);
                      setNotice(null);
                    }}
                    className="text-[#E2E8F0] hover:underline cursor-pointer min-h-[36px] inline-flex items-center"
                  >
                    {c.forgotPasswordLink}
                  </button>
                </div>

                {requireLoginCaptcha && (
                  <TurnstileWidget
                    config={publicConfig}
                    refreshSignal={captchaRefresh}
                    onChange={setCaptcha}
                    lang={lang}
                    action="login"
                  />
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[44px] rounded-xl bg-[#00E5FF] py-3 text-sm font-bold text-[#080B16] hover:bg-[#38EEFF] disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>{loading ? c.signingIn : c.signIn}</span>
                </button>
              </form>

              {showSocialOAuth && (
                <div className="space-y-2.5 pt-2 border-t border-white/10">
                  <p className="text-[11px] text-center text-[#94A3B8]">
                    {c.orSocial}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {publicConfig?.googleOAuthConfigured && (
                      <button
                        type="button"
                        disabled={oauthLoading !== null}
                        onClick={() => void startOAuth('google')}
                        className="rounded-xl border border-white/15 bg-[#0E1326] py-2.5 px-3 text-xs font-semibold text-[#F8FAFC] hover:border-[#E2E8F0] disabled:opacity-60 cursor-pointer"
                      >
                        {oauthLoading === 'google'
                          ? '...'
                          : c.continueGoogle}
                      </button>
                    )}
                    {publicConfig?.tiktokOAuthConfigured && (
                      <button
                        type="button"
                        disabled={oauthLoading !== null}
                        onClick={() => void startOAuth('tiktok')}
                        className="rounded-xl border border-white/15 bg-[#0E1326] py-2.5 px-3 text-xs font-semibold text-[#F8FAFC] hover:border-[#00E5FF] disabled:opacity-60 cursor-pointer"
                      >
                        {oauthLoading === 'tiktok'
                          ? '...'
                          : c.continueTikTok}
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10 text-xs">
                <button
                  type="button"
                  onClick={() => setTab('register')}
                  className="text-[#00E5FF] hover:underline cursor-pointer"
                >
                  {c.noAccount}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setVerifyEmailAddr(loginEmail);
                    setTab('verify');
                  }}
                  className="text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                >
                  {c.verifyEmail}
                </button>
              </div>
            </div>
          )}

          {/* CREATE ACCOUNT TAB */}
          {tab === 'register' && !currentUser && (
            <div className="space-y-4">
              <form onSubmit={handleRegister} className="space-y-3.5">
                <div>
                  <label className="block text-xs text-[#94A3B8] mb-1">
                    {c.fullName}
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    autoComplete="name"
                    value={regFullName}
                    onChange={(e) => setRegFullName(e.target.value)}
                    placeholder="Mohamed Amine"
                    className="w-full rounded-xl border border-white/15 bg-[#080B16] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs text-[#94A3B8] mb-1">
                    {c.email}
                  </label>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="player@example.com"
                    className="w-full rounded-xl border border-white/15 bg-[#080B16] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[#94A3B8] mb-1">
                      {c.password}
                    </label>
                    <div className="relative">
                      <input
                        type={showRegPass ? 'text' : 'password'}
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        className="w-full rounded-xl border border-white/15 bg-[#080B16] px-3.5 py-2.5 pe-10 text-sm text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPass((v) => !v)}
                        className="absolute inset-y-0 end-0 px-3 flex items-center text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                      >
                        {showRegPass ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-[#94A3B8] mb-1">
                      {c.confirmPassword}
                    </label>
                    <div className="relative">
                      <input
                        type={showRegConfirm ? 'text' : 'password'}
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={regConfirmPassword}
                        onChange={(e) => setRegConfirmPassword(e.target.value)}
                        className="w-full rounded-xl border border-white/15 bg-[#080B16] px-3.5 py-2.5 pe-10 text-sm text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegConfirm((v) => !v)}
                        className="absolute inset-y-0 end-0 px-3 flex items-center text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                      >
                        {showRegConfirm ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <PasswordRequirements
                  password={regPassword}
                  confirmPassword={regConfirmPassword}
                  lang={lang}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[#94A3B8] mb-1">
                      {c.phoneOptional}
                    </label>
                    <input
                      type="tel"
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      placeholder="0550123456"
                      className="w-full rounded-xl border border-white/15 bg-[#080B16] px-3.5 py-2.5 text-sm font-mono-tabular text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#94A3B8] mb-1">
                      {c.uidOptional}
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={regUid}
                      onChange={(e) =>
                        setRegUid(e.target.value.replace(/\D/g, '').slice(0, 12))
                      }
                      placeholder="1645791347"
                      className="w-full rounded-xl border border-white/15 bg-[#080B16] px-3.5 py-2.5 text-sm font-mono-tabular text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none"
                    />
                  </div>
                </div>

                {publicConfig?.referralsEnabled !== false && (
                  <div className="rounded-xl border border-[#E2E8F0]/25 bg-[#0E1326]/70 p-3 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#E2E8F0]">
                        <Gift className="h-3.5 w-3.5" />
                        <span>
                          {lang === 'ar'
                            ? `رمز الدعوة (اختياري · +${publicConfig?.referralBonusPoints ?? 10} نقاط)`
                            : `Referral Code (Optional · +${publicConfig?.referralBonusPoints ?? 10} pts)`}
                        </span>
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        value={regReferralCode}
                        onChange={(e) =>
                          setRegReferralCode(
                            e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 16)
                          )
                        }
                        placeholder="KRP-XXXXXX"
                        className="w-full rounded-xl border border-white/15 bg-[#080B16] px-3 py-2 text-xs font-mono-tabular text-[#F8FAFC] focus:border-[#E2E8F0] focus:outline-none"
                      />
                      <select
                        value={regReferralContext}
                        onChange={(e) =>
                          setRegReferralContext(e.target.value as GameType)
                        }
                        className="w-full rounded-xl border border-white/15 bg-[#080B16] px-3 py-2 text-xs text-[#F8FAFC] focus:border-[#E2E8F0] focus:outline-none"
                      >
                        <option value="freefire">
                          {lang === 'ar' ? 'محفظة Free Fire' : 'Free Fire Wallet'}
                        </option>
                        <option value="pubg">
                          {lang === 'ar' ? 'محفظة PUBG Mobile' : 'PUBG Wallet'}
                        </option>
                      </select>
                    </div>
                  </div>
                )}

                <label className="flex items-start gap-2.5 text-xs text-[#94A3B8] cursor-pointer select-none pt-1">
                  <input
                    type="checkbox"
                    checked={acceptTerms}
                    onChange={(e) => setAcceptTerms(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-white/20 bg-[#080B16] accent-[#00E5FF]"
                  />
                  <span>{c.acceptTerms}</span>
                </label>

                {requireRegisterCaptcha && (
                  <TurnstileWidget
                    config={publicConfig}
                    refreshSignal={captchaRefresh}
                    onChange={setCaptcha}
                    lang={lang}
                    action="register"
                  />
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-xl bg-[#00E5FF] py-3 text-sm font-bold text-[#080B16] hover:bg-[#38EEFF] disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>{loading ? c.creatingAccount : c.createAccount}</span>
                </button>
              </form>

              <div className="pt-2 border-t border-white/10 text-center text-xs">
                <button
                  type="button"
                  onClick={() => setTab('login')}
                  className="text-[#E2E8F0] hover:underline cursor-pointer"
                >
                  {c.haveAccount}
                </button>
              </div>
            </div>
          )}

          {/* VERIFY EMAIL TAB (FIREBASE EMAIL LINK VERIFICATION) */}
          {tab === 'verify' && !currentUser && (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#E2E8F0]/30 bg-[#0E1326] p-4 space-y-2 text-xs text-[#CBD5E1]">
                <div className="flex items-start gap-2.5">
                  <MailCheck className="h-5 w-5 text-[#E2E8F0] shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-semibold text-[#F8FAFC]">
                      {lang === 'ar'
                        ? 'افتح بريدك الإلكتروني لتأكيد حسابك'
                        : lang === 'fr'
                        ? 'Ouvrez votre boîte mail pour vérifier votre compte'
                        : 'Open your email inbox to verify your account'}
                    </p>
                    <p className="text-[#94A3B8] leading-relaxed">
                      {lang === 'ar'
                        ? 'تم إرسال رابط تأكيد رسمي عبر Firebase Authentication. افتح الرسالة واضغط على رابط التفعيل، ثم عد إلى هنا واضغط على زر Check Verification للدخول.'
                        : lang === 'fr'
                        ? 'Un lien de confirmation Firebase a été envoyé. Cliquez sur le lien dans votre e-mail puis appuyez sur Check Verification.'
                        : 'A Firebase verification link has been sent. Open your email, click the confirmation link, then return here and press Check Verification.'}
                    </p>
                    <p className="text-[11px] text-[#94A3B8]/80">
                      {lang === 'ar'
                        ? 'ملاحظة: إذا لم تجد الرسالة في البريد الوارد، تحقّق من مجلد الرسائل غير المرغوب فيها (Spam / Junk).'
                        : lang === 'fr'
                        ? 'Astuce : vérifiez aussi votre dossier Spam / Courrier indésirable.'
                        : 'Tip: If you do not see it in your inbox, check your Spam / Junk folder.'}
                    </p>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">
                  {c.email}
                </label>
                <input
                  type="email"
                  value={verifyEmailAddr || auth.currentUser?.email || ''}
                  onChange={(e) => setVerifyEmailAddr(e.target.value)}
                  placeholder="player@example.com"
                  className="w-full rounded-xl border border-white/15 bg-[#080B16] px-3.5 py-2.5 text-sm font-mono-tabular text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none"
                />
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  disabled={checkingVerification || resendingVerification}
                  onClick={() => void handleCheckVerification(false)}
                  className="flex-1 rounded-xl bg-[#00E5FF] py-2.5 px-4 text-sm font-bold text-[#080B16] hover:bg-[#38EEFF] disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
                >
                  {checkingVerification ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RefreshCw className="h-4 w-4" />
                  )}
                  <span>
                    {lang === 'ar'
                      ? 'Check Verification · تحقّق من التفعيل'
                      : 'Check Verification'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={
                    resendingVerification ||
                    checkingVerification ||
                    resendCooldown > 0
                  }
                  onClick={() => void handleResendVerification()}
                  className="rounded-xl border border-[#E2E8F0]/40 bg-[#0E1326] px-4 py-2.5 text-xs font-semibold text-[#F8FAFC] hover:border-[#E2E8F0] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
                >
                  {resendingVerification && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  <span>
                    {resendCooldown > 0
                      ? lang === 'ar'
                        ? `Resend Verification Email (${resendCooldown}ث)`
                        : `Resend Verification Email (${resendCooldown}s)`
                      : lang === 'ar'
                      ? 'Resend Verification Email · إعادة إرسال'
                      : 'Resend Verification Email'}
                  </span>
                </button>
              </div>

              {emailVerifiedStandalone && (
                <button
                  type="button"
                  onClick={() => {
                    setLoginEmail(verifyEmailAddr || auth.currentUser?.email || '');
                    setTab('login');
                  }}
                  className="w-full rounded-xl border border-[#00E5FF]/40 bg-[#00E5FF]/10 py-2.5 text-xs font-bold text-[#00E5FF] hover:bg-[#00E5FF]/20 cursor-pointer"
                >
                  {lang === 'ar'
                    ? 'الانتقال إلى تسجيل الدخول'
                    : lang === 'fr'
                    ? 'Aller à la connexion'
                    : 'Proceed to Sign In'}
                </button>
              )}

              <div className="pt-2 border-t border-white/10 text-center text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setTab('login');
                  }}
                  className="text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                >
                  {lang === 'ar'
                    ? 'العودة إلى تسجيل الدخول'
                    : lang === 'fr'
                    ? 'Retour à la connexion'
                    : 'Back to Sign In'}
                </button>
              </div>
            </div>
          )}

          {/* FORGOT / RESET PASSWORD TAB */}
          {tab === 'forgot' && !currentUser && (
            <div className="space-y-4">
              {resetStage === 'request' ? (
                <form onSubmit={handleForgotRequest} className="space-y-4">
                  <div className="rounded-xl border border-white/10 bg-[#0E1326] p-4 text-xs text-[#94A3B8] flex items-start gap-2.5">
                    <KeyRound className="h-4 w-4 text-[#E2E8F0] shrink-0 mt-0.5" />
                    <span>
                      {lang === 'ar'
                        ? 'أدخل بريدك الإلكتروني لإرسال رابط استعادة كلمة المرور عبر Firebase.'
                        : lang === 'fr'
                        ? 'Entrez votre e-mail pour recevoir un lien de réinitialisation Firebase.'
                        : 'Enter your email to receive a Firebase password reset link.'}
                    </span>
                  </div>
                  <div>
                    <label className="block text-xs text-[#94A3B8] mb-1">
                      {c.email}
                    </label>
                    <input
                      type="email"
                      required
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-[#080B16] px-3.5 py-2.5 text-sm text-[#F8FAFC]"
                    />
                  </div>
                  {requireForgotCaptcha && (
                    <TurnstileWidget
                      config={publicConfig}
                      refreshSignal={captchaRefresh}
                      onChange={setCaptcha}
                      lang={lang}
                      action="forgot_password"
                    />
                  )}
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full rounded-xl bg-[#E2E8F0] py-2.5 text-sm font-bold text-[#080B16] cursor-pointer"
                  >
                    {loading
                      ? '...'
                      : lang === 'ar'
                      ? 'إرسال رابط الاستعادة'
                      : lang === 'fr'
                      ? 'Envoyer le lien de réinitialisation'
                      : 'Send Reset Link'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleResetConfirm} className="space-y-3.5">
                  <div>
                    <label className="block text-xs text-[#94A3B8] mb-1">
                      {c.email}
                    </label>
                    <input
                      type="email"
                      required
                      readOnly={Boolean(firebaseResetOobCode)}
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-[#080B16] px-3.5 py-2.5 text-sm text-[#F8FAFC]"
                    />
                  </div>
                  {!firebaseResetOobCode && (
                    <div>
                      <label className="block text-xs text-[#94A3B8] mb-1">
                        {PASSWORD_REQUIREMENT_COPY[lang].resetCode}
                      </label>
                      <input
                        type="text"
                        required
                        value={resetCode}
                        onChange={(e) => setResetCode(e.target.value)}
                        className="w-full rounded-xl border border-white/15 bg-[#080B16] px-3.5 py-2.5 text-sm font-mono-tabular text-[#F8FAFC]"
                      />
                    </div>
                  )}
                  <div>
                    <label className="block text-xs text-[#94A3B8] mb-1">
                      {PASSWORD_REQUIREMENT_COPY[lang].newPasswordLabel(
                        cachedFirebasePasswordPolicy?.customStrengthOptions
                          ?.minPasswordLength ?? 8
                      )}
                    </label>
                    <div className="relative">
                      <input
                        type={showResetPass ? 'text' : 'password'}
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={resetNewPass}
                        onChange={(e) => setResetNewPass(e.target.value)}
                        className="w-full rounded-xl border border-white/15 bg-[#080B16] px-3.5 py-2.5 pe-10 text-sm text-[#F8FAFC]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowResetPass((v) => !v)}
                        className="absolute inset-y-0 end-0 px-3 flex items-center text-[#94A3B8] cursor-pointer"
                      >
                        {showResetPass ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs text-[#94A3B8] mb-1">
                      {c.confirmPassword}
                    </label>
                    <div className="relative">
                      <input
                        type={showResetConfirmPass ? 'text' : 'password'}
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={resetConfirmPass}
                        onChange={(e) => setResetConfirmPass(e.target.value)}
                        className="w-full rounded-xl border border-white/15 bg-[#080B16] px-3.5 py-2.5 pe-10 text-sm text-[#F8FAFC]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowResetConfirmPass((v) => !v)}
                        className="absolute inset-y-0 end-0 px-3 flex items-center text-[#94A3B8] cursor-pointer"
                      >
                        {showResetConfirmPass ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                  <PasswordRequirements
                    password={resetNewPass}
                    confirmPassword={resetConfirmPass}
                    lang={lang}
                  />
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full rounded-xl bg-[#00E5FF] py-2.5 text-sm font-bold text-[#080B16] disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>{PASSWORD_REQUIREMENT_COPY[lang].confirmResetBtn}</span>
                  </button>
                </form>
              )}
              <button
                type="button"
                onClick={() => setTab('login')}
                className="w-full text-xs text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
              >
                {PASSWORD_REQUIREMENT_COPY[lang].backToLogin}
              </button>
            </div>
          )}

          {/* MY ACCOUNT TAB */}
          {tab === 'account' && currentUser && (
            <div className="space-y-4">
              <div className="rounded-xl border border-white/10 bg-[#0E1326] p-4 flex flex-col gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <UserAvatar
                    src={currentUser.avatarUrl}
                    fallbackSrc={currentUser.previousAvatarUrl || undefined}
                    name={currentUser.fullName || currentUser.username}
                    size="md"
                    shape="rounded"
                    className="border-[#00E5FF]/50"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-base font-bold text-[#F8FAFC] truncate">
                        {currentUser.fullName || currentUser.username}
                      </span>
                      {currentUser.role === 'admin' && (
                        <span className="rounded bg-[#00E5FF]/20 border border-[#00E5FF]/40 px-2 py-0.5 text-[10px] font-bold text-[#00E5FF] uppercase shrink-0">
                          {currentUser.adminRole?.replace('_', ' ') || 'ADMIN'}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[#94A3B8] mt-0.5 truncate">
                      {currentUser.email}
                    </div>
                    {currentUser.favoriteUid && (
                      <div className="text-xs text-[#E2E8F0] mt-1 font-mono-tabular">
                        UID: {currentUser.favoriteUid}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {onOpenSettings && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenSettings();
                      }}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-3 py-1.5 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/20 cursor-pointer"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      <span>
                        {lang === 'ar'
                          ? 'الملف الشخصي والإعدادات'
                          : lang === 'fr'
                          ? 'Profil & Paramètres'
                          : 'Profile & Settings'}
                      </span>
                    </button>
                  )}
                  {currentUser.role === 'admin' && onOpenAdminDashboard && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenAdminDashboard();
                      }}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-[#00E5FF] px-3 py-1.5 text-xs font-bold text-[#080B16] hover:bg-[#38EEFF] cursor-pointer"
                    >
                      <LayoutDashboard className="h-3.5 w-3.5" />
                      <span>Admin Dashboard</span>
                    </button>
                  )}
                  {currentUser.favoriteUid && (
                    <button
                      type="button"
                      onClick={() => {
                        onQuickCheckUid(currentUser.favoriteUid!);
                        onClose();
                      }}
                      className="min-h-[40px] rounded-lg border border-[#00E5FF]/40 px-3 py-1.5 text-xs font-semibold text-[#00E5FF] cursor-pointer"
                    >
                      {lang === 'ar'
                        ? 'فحص UID'
                        : lang === 'fr'
                        ? 'Vérifier UID'
                        : 'Check UID'}
                    </button>
                  )}
                  {onOpenComplaints && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenComplaints();
                      }}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0]/40 px-3 py-1.5 text-xs font-semibold text-[#E2E8F0] cursor-pointer"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      <span>
                        {lang === 'ar'
                          ? 'الشكاوى'
                          : lang === 'fr'
                          ? 'Support'
                          : 'Support'}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onLogout}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs text-[#94A3B8] hover:text-red-300 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>
                      {lang === 'ar'
                        ? 'خروج'
                        : lang === 'fr'
                        ? 'Déconnexion'
                        : 'Sign Out'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Dual Isolated Wallets */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/10 p-3.5">
                  <div className="text-[11px] text-[#94A3B8] flex items-center gap-1.5">
                    <Coins className="h-3.5 w-3.5 text-[#00E5FF]" />
                    <span>Free Fire Wallet</span>
                  </div>
                  <div className="mt-1 font-mono-tabular text-xl font-bold text-[#00E5FF]">
                    {currentUser.ffPoints ?? 0} pts
                  </div>
                </div>

                <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-3.5">
                  <div className="text-[11px] text-[#94A3B8] flex items-center gap-1.5">
                    <Coins className="h-3.5 w-3.5 text-amber-300" />
                    <span>PUBG Wallet</span>
                  </div>
                  <div className="mt-1 font-mono-tabular text-xl font-bold text-amber-300">
                    {currentUser.pubgPoints ?? 0} pts
                  </div>
                </div>
              </div>

              {/* Referral Link & One-Time Redeem */}
              {publicConfig?.referralsEnabled !== false && (
                <div className="rounded-xl border border-white/10 bg-[#080B16] p-3.5 space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-bold text-[#E2E8F0]">
                      <Gift className="h-3.5 w-3.5" />
                      <span>
                        {lang === 'ar'
                          ? `رابط الدعوة الخاص بك (${invitedCount} مدعوين)`
                          : `Your Referral Link (${invitedCount} invited)`}
                      </span>
                    </span>
                    <span className="font-mono-tabular font-bold text-[#00E5FF]">
                      {currentUser.referralCode}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={
                        typeof window !== 'undefined'
                          ? `${window.location.origin}/?ref=${currentUser.referralCode}`
                          : `?ref=${currentUser.referralCode}`
                      }
                      className="flex-1 min-w-0 rounded-lg border border-white/10 bg-[#0E1326] px-2.5 py-1.5 text-[11px] font-mono-tabular text-[#CBD5E1]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const shareUrl = `${window.location.origin}/?ref=${currentUser.referralCode}`;
                        void navigator.clipboard?.writeText(shareUrl);
                        setCopiedRef(true);
                        setTimeout(() => setCopiedRef(false), 1800);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#E2E8F0]/15 border border-[#E2E8F0]/35 px-3 py-1.5 text-[11px] font-semibold text-[#E2E8F0] hover:bg-[#E2E8F0]/25 cursor-pointer"
                    >
                      {copiedRef ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>
                        {copiedRef
                          ? lang === 'ar'
                            ? 'تم النسخ'
                            : lang === 'fr'
                            ? 'Copié'
                            : 'Copied'
                          : lang === 'ar'
                          ? 'نسخ'
                          : lang === 'fr'
                          ? 'Copier'
                          : 'Copy'}
                      </span>
                    </button>
                  </div>

                  {!currentUser.referredByUserId && (
                    <div className="pt-2 border-t border-white/10 space-y-2">
                      <div className="text-[11px] text-[#94A3B8]">
                        {lang === 'ar'
                          ? 'تفعيل كود دعوة (مرة واحدة لكل حساب):'
                          : lang === 'fr'
                          ? 'Activer un code d’invitation (une fois par compte) :'
                          : 'Redeem an invite code (once per account):'}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <input
                          type="text"
                          value={redeemCodeInput}
                          onChange={(e) =>
                            setRedeemCodeInput(
                              e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 16)
                            )
                          }
                          placeholder="KRP-XXXXXX"
                          className="flex-1 min-w-[120px] rounded-lg border border-white/15 bg-[#0E1326] px-2.5 py-1.5 text-xs font-mono-tabular text-[#F8FAFC]"
                        />
                        <select
                          value={redeemGameContext}
                          onChange={(e) =>
                            setRedeemGameContext(e.target.value as GameType)
                          }
                          className="rounded-lg border border-white/15 bg-[#0E1326] px-2.5 py-1.5 text-xs text-[#F8FAFC]"
                        >
                          <option value="freefire">Free Fire</option>
                          <option value="pubg">PUBG</option>
                        </select>
                        <button
                          type="button"
                          disabled={redeemBusy || !redeemCodeInput.trim()}
                          onClick={async () => {
                            setRedeemBusy(true);
                            setError(null);
                            setNotice(null);
                            try {
                              const res = await fetch(apiUrl('/api/referrals/redeem'), {
                                method: 'POST',
                                credentials: 'include',
                                headers: getAuthHeaders(authToken, {
                                  'Content-Type': 'application/json',
                                }),
                                body: JSON.stringify({
                                  referralCode: redeemCodeInput.trim(),
                                  gameContext: redeemGameContext,
                                }),
                              });
                              const parsed = await readJsonSafe<{
                                ffPoints?: number;
                                pubgPoints?: number;
                                error?: string;
                              }>(res);
                              if (!parsed.ok) {
                                setError(
                                  parsed.error ||
                                    (lang === 'ar'
                                      ? 'تعذّر تفعيل رمز الإحالة.'
                                      : lang === 'fr'
                                      ? 'Impossible d’activer le code de parrainage.'
                                      : 'Could not redeem referral code.')
                                );
                              } else {
                                onReferralConsumed?.();
                                onAuthSuccess(
                                  {
                                    ...currentUser,
                                    ffPoints: parsed.data?.ffPoints ?? currentUser.ffPoints,
                                    pubgPoints: parsed.data?.pubgPoints ?? currentUser.pubgPoints,
                                    referredByUserId: 'redeemed',
                                    referralContext: redeemGameContext,
                                  },
                                  authToken
                                );
                                setNotice(
                                  lang === 'ar'
                                    ? 'تم تفعيل رمز الإحالة وإضافة النقاط إلى محفظتك!'
                                    : lang === 'fr'
                                    ? 'Code activé et points ajoutés à votre portefeuille !'
                                    : 'Referral code redeemed and points added to your wallet!'
                                );
                                void loadWalletOverview();
                              }
                            } catch {
                              setError(getOfflineAuthMessage());
                            } finally {
                              setRedeemBusy(false);
                            }
                          }}
                          className="rounded-lg bg-[#00E5FF] px-3 py-1.5 text-xs font-bold text-[#080B16] hover:bg-[#38EEFF] disabled:opacity-50 cursor-pointer"
                        >
                          {redeemBusy
                            ? '...'
                            : lang === 'ar'
                            ? 'تفعيل'
                            : lang === 'fr'
                            ? 'Activer'
                            : 'Redeem'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* DNA Cards & Wallet Ledger */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <h4 className="font-semibold tracking-wider text-[#94A3B8] inline-flex items-center gap-1.5">
                    <Dna className="h-3.5 w-3.5 text-amber-300" />
                    <span>
                      {lang === 'ar'
                        ? `بطاقات DNA (${myDnaCards.length}) · الحركات (${myTransactions.length})`
                        : `DNA Cards (${myDnaCards.length}) · Ledger (${myTransactions.length})`}
                    </span>
                  </h4>
                  {walletLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#00E5FF]" />}
                </div>
                {myTransactions.length === 0 && myDnaCards.length === 0 ? (
                  <p className="text-xs text-[#94A3B8] rounded-xl border border-white/10 bg-[#080B16] p-4">
                    {lang === 'ar'
                      ? 'لا توجد حركات نقاط أو بطاقات DNA بعد.'
                      : 'No point transactions or DNA cards yet.'}
                  </p>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {myTransactions.slice(0, 6).map((tx) => (
                      <div
                        key={tx.id}
                        className="rounded-xl border border-white/10 bg-[#080B16] px-3.5 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-[#F8FAFC] truncate">
                            {tx.description}
                          </div>
                          <div className="text-[11px] text-[#94A3B8] uppercase font-mono-tabular">
                            {tx.game} · {new Date(tx.createdAt).toLocaleDateString()}
                          </div>
                        </div>
                        <span
                          className={`font-mono-tabular font-bold shrink-0 ${
                            tx.amount >= 0 ? 'text-[#00E5FF]' : 'text-amber-300'
                          }`}
                        >
                          {tx.amount >= 0 ? `+${tx.amount}` : tx.amount} pts
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
