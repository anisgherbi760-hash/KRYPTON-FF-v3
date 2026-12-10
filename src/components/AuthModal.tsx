import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LayoutDashboard,
  Loader2,
  LogOut,
  MailCheck,
  MessageSquare,
  ShieldAlert,
  UserCheck,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiUrl, getApiBaseUrl, readJsonSafe } from '../lib/api.ts';
import type {
  AuthUser,
  HumanVerificationSettings,
  PublicAppConfig,
  TopUpOrder,
} from '../types/krypton.ts';
import { BrandLogo } from './BrandLogo.tsx';
import {
  TurnstileWidget,
  type TurnstilePayload,
  type CaptchaPayload,
} from './TurnstileWidget.tsx';

export type PublicAuthTab = 'login' | 'register' | 'verify' | 'forgot' | 'account';
type AuthUiLang = 'ar' | 'en' | 'fr';

export interface AuthDeepLinkPayload {
  action: 'verify-email' | 'reset-password';
  email: string;
  token: string;
}

interface AuthModalProps {
  open: boolean;
  initialTab: PublicAuthTab;
  deepLink?: AuthDeepLinkPayload | null;
  onDeepLinkConsumed?: () => void;
  publicConfig: PublicAppConfig | null;
  verificationSettings?: HumanVerificationSettings | null;
  currentUser: AuthUser | null;
  authToken: string | null;
  onClose: () => void;
  onAuthSuccess: (user: AuthUser, token: string | null) => void;
  onLogout: () => void;
  onQuickCheckUid: (uid: string) => void;
  onOpenComplaints?: () => void;
  onOpenAdminDashboard?: () => void;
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
    acceptTerms: 'أوافق على شروط الاستخدام وسياسة الخصوصية في KRYPTON FF',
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
    acceptTerms: 'I accept the KRYPTON FF Terms & Conditions and Privacy Policy',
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
    acceptTerms: "J'accepte les conditions d'utilisation et la confidentialité KRYPTON FF",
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

export function AuthModal({
  open,
  initialTab,
  deepLink,
  onDeepLinkConsumed,
  publicConfig,
  verificationSettings,
  currentUser,
  authToken,
  onClose,
  onAuthSuccess,
  onLogout,
  onQuickCheckUid,
  onOpenComplaints,
  onOpenAdminDashboard,
}: AuthModalProps) {
  const [lang, setLang] = useState<AuthUiLang>('ar');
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
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPass, setShowRegPass] = useState(false);
  const [showRegConfirm, setShowRegConfirm] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);

  // Verify Email fields
  const [verifyEmailAddr, setVerifyEmailAddr] = useState('');
  const [verifyCode, setVerifyCode] = useState('');

  // Forgot / Reset Password fields
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetNewPass, setResetNewPass] = useState('');
  const [resetConfirmPass, setResetConfirmPass] = useState('');
  const [showResetPass, setShowResetPass] = useState(false);
  const [showResetConfirmPass, setShowResetConfirmPass] = useState(false);
  const [resetStage, setResetStage] = useState<'request' | 'confirm'>('request');

  // My Account Orders
  const [myOrders, setMyOrders] = useState<TopUpOrder[]>([]);

  const wasOpenRef = useRef(false);
  const consumedDeepLinkRef = useRef<string | null>(null);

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
    if (open && !wasOpenRef.current) {
      setTab(currentUser && initialTab === 'login' ? 'account' : initialTab);
      setError(null);
      setNotice(null);
      setCaptcha({});
      setCaptchaRefresh((n) => n + 1);
    }
    wasOpenRef.current = open;
  }, [open, initialTab, currentUser]);

  useEffect(() => {
    setCaptcha({});
    setCaptchaRefresh((n) => n + 1);
  }, [tab]);

  const submitVerifyEmailCode = useCallback(
    async (emailVal: string, tokenVal: string) => {
      setError(null);
      setNotice(null);
      setLoading(true);
      try {
        const res = await fetch(apiUrl('/api/auth/verify-email'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            email: emailVal.trim(),
            token: tokenVal.trim(),
          }),
        });
        const parsed = await readJsonSafe<{
          token?: string;
          user?: AuthUser;
          message?: string;
          error?: string;
        }>(res);
        if (!parsed.ok || !parsed.data?.user) {
          setError(parsed.error || 'رمز التحقق غير صالح.');
          return;
        }
        onAuthSuccess(parsed.data.user, parsed.data.token ?? null);
        setTab('account');
        setNotice(parsed.data.message || 'تم تأكيد البريد الإلكتروني بنجاح.');
      } catch {
        setError('تعذّر التحقق من البريد الإلكتروني.');
      } finally {
        setLoading(false);
      }
    },
    [onAuthSuccess]
  );

  useEffect(() => {
    if (!open || !deepLink) return;
    const key = `${deepLink.action}:${deepLink.email}:${deepLink.token}`;
    if (consumedDeepLinkRef.current === key) return;
    consumedDeepLinkRef.current = key;

    if (deepLink.action === 'verify-email') {
      setVerifyEmailAddr(deepLink.email);
      setVerifyCode(deepLink.token);
      setTab('verify');
      void submitVerifyEmailCode(deepLink.email, deepLink.token);
    } else if (deepLink.action === 'reset-password') {
      setForgotEmail(deepLink.email);
      setResetCode(deepLink.token);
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
  }, [open, deepLink, onDeepLinkConsumed, submitVerifyEmailCode, lang]);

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

  useEffect(() => {
    if (!open || tab !== 'account' || !currentUser) return;
    const headers: Record<string, string> = {};
    if (authToken) headers.Authorization = `Bearer ${authToken}`;
    fetch(apiUrl('/api/orders/my'), { credentials: 'include', headers })
      .then((res) => readJsonSafe<{ orders?: TopUpOrder[] }>(res))
      .then((parsed) => {
        if (parsed.ok && parsed.data?.orders) {
          setMyOrders(parsed.data.orders);
        }
      })
      .catch(() => {});
  }, [open, tab, currentUser, authToken]);

  if (!open) return null;

  const startOAuth = async (provider: 'google' | 'tiktok') => {
    setError(null);
    setNotice(null);
    setOauthLoading(provider);
    try {
      const res = await fetch(apiUrl(`/api/auth/oauth/${provider}/url`), {
        credentials: 'include',
      });
      const parsed = await readJsonSafe<{ url?: string; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.url) {
        setOauthLoading(null);
        setError(parsed.error || `تعذّر بدء تسجيل الدخول عبر ${provider}.`);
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
        setError('يرجى السماح بالنوافذ المنبثقة (Popups) لإتمام تسجيل الدخول.');
      }
    } catch {
      setOauthLoading(null);
      setError('تعذّر الاتصال بخادم OAuth.');
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError(null);
    setNotice(null);
    if (requireLoginCaptcha && !(captcha.turnstileToken || captcha.challengeProof)) {
      setError(c.completeVerification);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(apiUrl('/api/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          email: loginEmail.trim(),
          password: loginPassword,
          rememberMe,
          lang,
          ...(requireLoginCaptcha ? captcha : {}),
        }),
      });
      const parsed = await readJsonSafe<{
        token?: string;
        user?: AuthUser;
        requiresEmailVerification?: boolean;
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data?.user) {
        setCaptcha({});
        setCaptchaRefresh((n) => n + 1);
        if (parsed.data?.requiresEmailVerification) {
          setVerifyEmailAddr(loginEmail.trim());
          setTab('verify');
        }
        setError(parsed.error || 'تعذّر تسجيل الدخول.');
        return;
      }
      onAuthSuccess(parsed.data.user, parsed.data.token ?? null);
      setTab('account');
      setNotice(
        lang === 'ar'
          ? 'تم تسجيل الدخول بنجاح.'
          : lang === 'fr'
          ? 'Connecté avec succès.'
          : 'Signed in successfully.'
      );
    } catch {
      setError('تعذّر الاتصال بخادم المصادقة.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError(null);
    setNotice(null);

    if (regPassword !== regConfirmPassword) {
      setError(c.passwordMismatch);
      return;
    }
    if (!acceptTerms) {
      setError(c.termsRequired);
      return;
    }
    if (requireRegisterCaptcha && !(captcha.turnstileToken || captcha.challengeProof)) {
      setError(c.completeVerification);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(apiUrl('/api/auth/register'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          fullName: regFullName.trim(),
          email: regEmail.trim(),
          phone: regPhone.trim() || undefined,
          favoriteUid: regUid.trim() || undefined,
          password: regPassword,
          confirmPassword: regConfirmPassword,
          acceptTerms: true,
          lang,
          ...(requireRegisterCaptcha ? captcha : {}),
        }),
      });
      const parsed = await readJsonSafe<{
        requiresEmailVerification?: boolean;
        message?: string;
        error?: string;
      }>(res);
      if (!parsed.ok) {
        setCaptcha({});
        setCaptchaRefresh((n) => n + 1);
        setError(parsed.error || 'تعذّر إنشاء الحساب.');
        return;
      }
      setVerifyEmailAddr(regEmail.trim());
      setTab('verify');
      setNotice(
        parsed.data?.message ||
          'تم إنشاء الحساب وإرسال رمز التحقق إلى بريدك الإلكتروني.'
      );
    } catch {
      setError('تعذّر الاتصال بخادم التسجيل.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    await submitVerifyEmailCode(verifyEmailAddr, verifyCode);
  };

  const handleResendVerification = async () => {
    if (loading) return;
    if (!verifyEmailAddr.trim()) {
      setError('أدخل بريدك الإلكتروني أولاً.');
      return;
    }
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const res = await fetch(apiUrl('/api/auth/resend-verification'), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: verifyEmailAddr.trim() }),
      });
      const parsed = await readJsonSafe<{ message?: string; error?: string }>(res);
      if (!parsed.ok) {
        setError(parsed.error || 'تعذّر إعادة إرسال الرمز.');
        return;
      }
      setNotice(parsed.data?.message || 'تم إرسال رمز تحقق جديد.');
    } catch {
      setError('تعذّر إعادة إرسال البريد الإلكتروني.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError(null);
    setNotice(null);
    if (requireForgotCaptcha && !(captcha.turnstileToken || captcha.challengeProof)) {
      setError(c.completeVerification);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(apiUrl('/api/auth/forgot-password'), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: forgotEmail.trim(),
          lang,
          ...(requireForgotCaptcha ? captcha : {}),
        }),
      });
      const parsed = await readJsonSafe<{ message?: string; error?: string }>(res);
      if (!parsed.ok) {
        setCaptcha({});
        setCaptchaRefresh((n) => n + 1);
        setError(parsed.error || 'تعذّر إرسال رمز استعادة كلمة المرور.');
        return;
      }
      setNotice(
        parsed.data?.message ||
          'إذا كان البريد مسجلاً لدينا، فقد تم إرسال رمز الاستعادة.'
      );
      setResetStage('confirm');
    } catch {
      setError('تعذّر إرسال طلب الاستعادة.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError(null);
    setNotice(null);
    if (resetNewPass !== resetConfirmPass) {
      setError(c.passwordMismatch);
      return;
    }
    setLoading(true);
    try {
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
        setError(parsed.error || 'تعذّر إعادة تعيين كلمة المرور.');
        return;
      }
      setNotice(parsed.data?.message || 'تم تحديث كلمة المرور بنجاح.');
      setResetNewPass('');
      setResetConfirmPass('');
      setResetCode('');
      setTab('login');
      setResetStage('request');
    } catch {
      setError('تعذّر إتمام العملية.');
    } finally {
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
      <div className="relative w-full max-w-lg rounded-2xl border border-white/15 bg-[#090D12] shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Top Modal Bar */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/10 bg-[#06090D]">
          <div className="flex items-center gap-3">
            <BrandLogo size="sm" showWordmark />
          </div>

          <div className="flex items-center gap-2">
            <div
              role="group"
              aria-label="Auth language"
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#090D12] p-0.5"
            >
              {(['ar', 'en', 'fr'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase cursor-pointer ${
                    lang === code
                      ? 'bg-[#18B982] text-[#06090D]'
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
              className="rounded-lg p-2 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/5 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Public Navigation Tabs (ONLY Sign In / Create Account or My Account) */}
        <div className="flex flex-wrap gap-2 px-5 py-3 border-b border-white/10 bg-[#0B1016]">
          {!currentUser ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setTab('login');
                  setError(null);
                }}
                className={`flex-1 rounded-lg px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  tab === 'login'
                    ? 'bg-[#18B982] text-[#06090D]'
                    : 'bg-[#111820] text-[#94A3B8] hover:text-[#F8FAFC]'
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
                className={`flex-1 rounded-lg px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  tab === 'register'
                    ? 'bg-[#18B982] text-[#06090D]'
                    : 'bg-[#111820] text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                {c.createAccount}
              </button>
            </>
          ) : (
            <div className="flex w-full items-center justify-between text-xs">
              <span className="inline-flex items-center gap-2 font-semibold text-[#18B982]">
                <UserCheck className="h-4 w-4" />
                <span>{c.myAccount}</span>
              </span>
              <span className="text-[#94A3B8] font-mono-tabular">
                {currentUser.email}
              </span>
            </div>
          )}
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
          {error && (
            <div className="rounded-xl border border-red-400/35 bg-red-500/10 px-4 py-3 text-xs text-red-200 flex items-start gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
          {notice && (
            <div className="rounded-xl border border-[#18B982]/35 bg-[#18B982]/10 px-4 py-3 text-xs text-[#18B982] flex items-start gap-2">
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
                    className="w-full rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:border-[#18B982] focus:outline-none"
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
                      className="w-full rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-2.5 pe-10 text-sm text-[#F8FAFC] focus:border-[#18B982] focus:outline-none"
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

                <div className="flex items-center justify-between gap-2 text-xs">
                  <label className="inline-flex items-center gap-2 text-[#94A3B8] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="h-4 w-4 rounded border-white/20 bg-[#06090D] accent-[#18B982]"
                    />
                    <span>{c.rememberMe}</span>
                  </label>

                  <button
                    type="button"
                    onClick={() => {
                      setTab('forgot');
                      setForgotEmail(loginEmail);
                      setError(null);
                      setNotice(null);
                    }}
                    className="text-[#22D3EE] hover:underline cursor-pointer"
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
                  className="w-full rounded-xl bg-[#18B982] py-3 text-sm font-bold text-[#06090D] hover:bg-[#1fd195] disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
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
                        className="rounded-xl border border-white/15 bg-[#111820] py-2.5 px-3 text-xs font-semibold text-[#F8FAFC] hover:border-[#22D3EE] disabled:opacity-60 cursor-pointer"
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
                        className="rounded-xl border border-white/15 bg-[#111820] py-2.5 px-3 text-xs font-semibold text-[#F8FAFC] hover:border-[#9333EA] disabled:opacity-60 cursor-pointer"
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
                  className="text-[#18B982] hover:underline cursor-pointer"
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
                    className="w-full rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:border-[#18B982] focus:outline-none"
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
                    className="w-full rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:border-[#18B982] focus:outline-none"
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
                        className="w-full rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-2.5 pe-10 text-sm text-[#F8FAFC] focus:border-[#18B982] focus:outline-none"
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
                        className="w-full rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-2.5 pe-10 text-sm text-[#F8FAFC] focus:border-[#18B982] focus:outline-none"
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
                      className="w-full rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-2.5 text-sm font-mono-tabular text-[#F8FAFC] focus:border-[#18B982] focus:outline-none"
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
                      className="w-full rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-2.5 text-sm font-mono-tabular text-[#F8FAFC] focus:border-[#18B982] focus:outline-none"
                    />
                  </div>
                </div>

                <label className="flex items-start gap-2.5 text-xs text-[#94A3B8] cursor-pointer select-none pt-1">
                  <input
                    type="checkbox"
                    checked={acceptTerms}
                    onChange={(e) => setAcceptTerms(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-white/20 bg-[#06090D] accent-[#18B982]"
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
                  className="w-full rounded-xl bg-[#18B982] py-3 text-sm font-bold text-[#06090D] hover:bg-[#1fd195] disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>{loading ? c.creatingAccount : c.createAccount}</span>
                </button>
              </form>

              <div className="pt-2 border-t border-white/10 text-center text-xs">
                <button
                  type="button"
                  onClick={() => setTab('login')}
                  className="text-[#22D3EE] hover:underline cursor-pointer"
                >
                  {c.haveAccount}
                </button>
              </div>
            </div>
          )}

          {/* VERIFY EMAIL TAB */}
          {tab === 'verify' && !currentUser && (
            <form onSubmit={handleVerifyEmail} className="space-y-4">
              <div className="rounded-xl border border-[#22D3EE]/30 bg-[#111820] p-4 text-xs text-[#94A3B8] flex items-start gap-2.5">
                <MailCheck className="h-4 w-4 text-[#22D3EE] shrink-0 mt-0.5" />
                <span>
                  أدخل رمز التحقق المرسل إلى بريدك الإلكتروني لتفعيل حسابك وتسجيل الدخول.
                </span>
              </div>
              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">
                  {c.email}
                </label>
                <input
                  type="email"
                  required
                  value={verifyEmailAddr}
                  onChange={(e) => setVerifyEmailAddr(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-2.5 text-sm text-[#F8FAFC]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">
                  Verification Token
                </label>
                <input
                  type="text"
                  required
                  value={verifyCode}
                  onChange={(e) => setVerifyCode(e.target.value)}
                  placeholder="أدخل رمز التفعيل من بريدك"
                  className="w-full rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-2.5 text-sm font-mono-tabular text-[#F8FAFC]"
                />
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 rounded-xl bg-[#18B982] py-2.5 text-sm font-bold text-[#06090D] hover:bg-[#1fd195] cursor-pointer"
                >
                  {loading ? '...' : c.verifyEmail}
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handleResendVerification()}
                  className="rounded-xl border border-white/15 px-4 py-2.5 text-xs font-semibold text-[#F8FAFC] hover:border-[#22D3EE] cursor-pointer"
                >
                  إعادة إرسال الرمز
                </button>
              </div>
            </form>
          )}

          {/* FORGOT / RESET PASSWORD TAB */}
          {tab === 'forgot' && !currentUser && (
            <div className="space-y-4">
              {resetStage === 'request' ? (
                <form onSubmit={handleForgotRequest} className="space-y-4">
                  <div className="rounded-xl border border-white/10 bg-[#111820] p-4 text-xs text-[#94A3B8] flex items-start gap-2.5">
                    <KeyRound className="h-4 w-4 text-[#22D3EE] shrink-0 mt-0.5" />
                    <span>
                      أدخل بريدك الإلكتروني لإرسال رمز استعادة كلمة المرور.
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
                      className="w-full rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-2.5 text-sm text-[#F8FAFC]"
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
                    className="w-full rounded-xl bg-[#22D3EE] py-2.5 text-sm font-bold text-[#06090D] cursor-pointer"
                  >
                    {loading ? '...' : 'إرسال رمز الاستعادة'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setResetStage('confirm')}
                    className="w-full text-xs text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                  >
                    لدي رمز الاستعادة بالفعل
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
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-2.5 text-sm text-[#F8FAFC]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#94A3B8] mb-1">
                      رمز الاستعادة
                    </label>
                    <input
                      type="text"
                      required
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-2.5 text-sm font-mono-tabular text-[#F8FAFC]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#94A3B8] mb-1">
                      كلمة المرور الجديدة (8+ أحرف)
                    </label>
                    <div className="relative">
                      <input
                        type={showResetPass ? 'text' : 'password'}
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={resetNewPass}
                        onChange={(e) => setResetNewPass(e.target.value)}
                        className="w-full rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-2.5 pe-10 text-sm text-[#F8FAFC]"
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
                        className="w-full rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-2.5 pe-10 text-sm text-[#F8FAFC]"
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
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full rounded-xl bg-[#18B982] py-2.5 text-sm font-bold text-[#06090D] disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>تأكيد كلمة المرور الجديدة</span>
                  </button>
                </form>
              )}
              <button
                type="button"
                onClick={() => setTab('login')}
                className="w-full text-xs text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
              >
                العودة إلى تسجيل الدخول
              </button>
            </div>
          )}

          {/* MY ACCOUNT TAB */}
          {tab === 'account' && currentUser && (
            <div className="space-y-4">
              <div className="rounded-xl border border-white/10 bg-[#111820] p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-display text-base font-bold text-[#F8FAFC]">
                      {currentUser.fullName || currentUser.username}
                    </span>
                    {currentUser.role === 'admin' && (
                      <span className="rounded bg-[#18B982]/20 border border-[#18B982]/40 px-2 py-0.5 text-[10px] font-bold text-[#18B982] uppercase">
                        {currentUser.adminRole?.replace('_', ' ') || 'ADMIN'}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[#94A3B8] mt-0.5">
                    {currentUser.email}
                  </div>
                  {currentUser.favoriteUid && (
                    <div className="text-xs text-[#22D3EE] mt-1 font-mono-tabular">
                      UID: {currentUser.favoriteUid}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {currentUser.role === 'admin' && onOpenAdminDashboard && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenAdminDashboard();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#18B982] px-3 py-1.5 text-xs font-bold text-[#06090D] hover:bg-[#1fd195] cursor-pointer"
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
                      className="rounded-lg border border-[#18B982]/40 px-3 py-1.5 text-xs font-semibold text-[#18B982] cursor-pointer"
                    >
                      فحص UID
                    </button>
                  )}
                  {onOpenComplaints && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenComplaints();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#22D3EE]/40 px-3 py-1.5 text-xs font-semibold text-[#22D3EE] cursor-pointer"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      <span>الشكاوى</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onLogout}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs text-[#94A3B8] hover:text-red-300 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>خروج</span>
                  </button>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-semibold tracking-wider text-[#94A3B8] mb-2">
                  طلباتي ({myOrders.length})
                </h4>
                {myOrders.length === 0 ? (
                  <p className="text-xs text-[#94A3B8] rounded-xl border border-white/10 bg-[#06090D] p-4">
                    لم تقم بإرسال أي طلب شحن حتى الآن.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {myOrders.map((ord) => (
                      <div
                        key={ord.id}
                        className="rounded-xl border border-white/10 bg-[#06090D] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <div className="font-mono-tabular font-bold text-[#F8FAFC]">
                            {ord.orderCode} · {ord.packageName}
                          </div>
                          <div className="text-[#94A3B8]">
                            UID {ord.playerUid} ({ord.region}) · {ord.amountDzd} DZD
                          </div>
                        </div>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                            ord.status === 'completed'
                              ? 'bg-[#18B982]/15 text-[#18B982]'
                              : ord.status === 'rejected'
                              ? 'bg-red-500/15 text-red-300'
                              : 'bg-amber-400/15 text-amber-200'
                          }`}
                        >
                          {ord.status}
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
