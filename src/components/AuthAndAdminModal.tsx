import {
  Bot,
  CheckCircle2,
  Eye,
  KeyRound,
  Loader2,
  LogOut,
  MailCheck,
  MessageSquare,
  Send,
  ShieldAlert,
  UserCheck,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiUrl, getApiBaseUrl, readJsonSafe } from '../lib/api.ts';
import type {
  AdminOverviewData,
  ApiProviderPublicConfig,
  AuthUser,
  ComplaintStatus,
  FreeFireProviderType,
  OrderStatus,
  PublicAppConfig,
  ServerRegion,
  TopUpOrder,
} from '../types/krypton.ts';
import { BrandLogo } from './BrandLogo.tsx';
import {
  HumanVerificationWidget,
  type CaptchaPayload,
} from './HumanVerificationWidget.tsx';

export type AuthModalTab =
  | 'login'
  | 'register'
  | 'verify'
  | 'forgot'
  | 'account'
  | 'admin';

type AdminSubTab = 'orders' | 'complaints' | 'ai' | 'packages' | 'provider';

const PROVIDER_REGIONS: ServerRegion[] = ['ME', 'EU', 'BR', 'IND', 'SG', 'ID', 'TH'];

interface AuthAndAdminModalProps {
  open: boolean;
  initialTab: AuthModalTab;
  publicConfig: PublicAppConfig | null;
  currentUser: AuthUser | null;
  authToken: string | null;
  onClose: () => void;
  onAuthSuccess: (user: AuthUser, token: string | null) => void;
  onLogout: () => void;
  onQuickCheckUid: (uid: string) => void;
  onPackagesUpdated: () => void;
  onOpenComplaints?: () => void;
}

export function AuthAndAdminModal({
  open,
  initialTab,
  publicConfig,
  currentUser,
  authToken,
  onClose,
  onAuthSuccess,
  onLogout,
  onQuickCheckUid,
  onPackagesUpdated,
  onOpenComplaints,
}: AuthAndAdminModalProps) {
  const [tab, setTab] = useState<AuthModalTab>(initialTab);
  const [adminSubTab, setAdminSubTab] = useState<AdminSubTab>('orders');
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<'google' | 'tiktok' | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [captcha, setCaptcha] = useState<CaptchaPayload>({});
  const [captchaRefresh, setCaptchaRefresh] = useState(0);

  // Login fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register fields
  const [regUsername, setRegUsername] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regUid, setRegUid] = useState('');
  const [regPassword, setRegPassword] = useState('');

  // Email verification
  const [verifyEmailAddr, setVerifyEmailAddr] = useState('');
  const [verifyCode, setVerifyCode] = useState('');

  // Forgot / Reset password
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetNewPass, setResetNewPass] = useState('');
  const [resetStage, setResetStage] = useState<'request' | 'confirm'>('request');

  // User orders
  const [myOrders, setMyOrders] = useState<TopUpOrder[]>([]);

  // Admin state (Single Admin Account)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminAuthenticated, setAdminAuthenticated] = useState(false);
  const [adminClaimed, setAdminClaimed] = useState<boolean>(true);
  const [adminPasscode, setAdminPasscode] = useState('');
  const [adminOverview, setAdminOverview] = useState<AdminOverviewData | null>(
    null
  );
  const [previewProofSrc, setPreviewProofSrc] = useState<string | null>(null);
  const proofObjectUrlRef = useRef<string | null>(null);

  const revokeActiveProofUrl = useCallback(() => {
    if (proofObjectUrlRef.current) {
      URL.revokeObjectURL(proofObjectUrlRef.current);
      proofObjectUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      revokeActiveProofUrl();
    };
  }, [revokeActiveProofUrl]);

  // Admin support & AI controls
  const [adminReplyMap, setAdminReplyMap] = useState<Record<string, string>>({});
  const [autoReplyEnabled, setAutoReplyEnabled] = useState(true);
  const [autoReplyTemplate, setAutoReplyTemplate] = useState('');
  const [savingAiSettings, setSavingAiSettings] = useState(false);

  // Admin package editing & creation
  const [pkgPriceDrafts, setPkgPriceDrafts] = useState<Record<string, string>>({});
  const [newPkgId, setNewPkgId] = useState('');
  const [newPkgName, setNewPkgName] = useState('');
  const [newPkgCategory, setNewPkgCategory] = useState<'diamonds' | 'membership' | 'pass'>('diamonds');
  const [newPkgDiamonds, setNewPkgDiamonds] = useState('');
  const [newPkgBonus, setNewPkgBonus] = useState('0');
  const [newPkgPriceDzd, setNewPkgPriceDzd] = useState('');
  const [savingPkg, setSavingPkg] = useState(false);

  // Admin External Free Fire API Provider controls
  const [providerType, setProviderType] = useState<FreeFireProviderType>('gex');
  const [providerName, setProviderName] = useState('Free Fire API');
  const [providerBaseUrl, setProviderBaseUrl] = useState('');
  const [providerEnabled, setProviderEnabled] = useState(false);
  const [providerApiKey, setProviderApiKey] = useState('');
  const [clearProviderKey, setClearProviderKey] = useState(false);
  const [providerUserAgent, setProviderUserAgent] = useState('KRYPTON-FF/1.0');
  const [providerRegions, setProviderRegions] =
    useState<ServerRegion[]>(PROVIDER_REGIONS);
  const [providerTimeoutMs, setProviderTimeoutMs] = useState('8000');
  const [providerCacheTtl, setProviderCacheTtl] = useState('60');
  const [savingProvider, setSavingProvider] = useState(false);
  const [testingProvider, setTestingProvider] = useState(false);
  const [providerTestResult, setProviderTestResult] = useState<{
    ok: boolean;
    status: string;
    message: string;
    capabilities: string[];
    latencyMs: number;
  } | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setError(null);
      setNotice(null);
      setCaptchaRefresh((n) => n + 1);
    }
  }, [open, initialTab]);

  useEffect(() => {
    const handleOAuthMessage = async (event: MessageEvent) => {
      const allowedOrigins = new Set<string>([window.location.origin]);
      const apiBase = getApiBaseUrl();
      if (apiBase) {
        try {
          allowedOrigins.add(new URL(apiBase).origin);
        } catch {
          // ignore invalid apiBase
        }
      }
      if (!allowedOrigins.has(event.origin)) return;
      if (!event.data || typeof event.data !== 'object') return;
      const msg = event.data as {
        type?: string;
        provider?: string;
        error?: string;
      };
      if (msg.type === 'OAUTH_AUTH_SUCCESS') {
        setOauthLoading(null);
        try {
          const meRes = await fetch(apiUrl('/api/auth/me'), {
            credentials: 'include',
          });
          if (meRes.ok) {
            const meParsed = await readJsonSafe<{ user?: AuthUser }>(meRes);
            if (meParsed.ok && meParsed.data?.user) {
              onAuthSuccess(meParsed.data.user, null);
              setTab('account');
              setNotice('تم تسجيل الدخول وحفظ الجلسة بنجاح.');
            }
          }
        } catch {
          setError('تعذّر التحقق من جلسة OAuth.');
        }
      } else if (msg.type === 'OAUTH_AUTH_ERROR') {
        setOauthLoading(null);
        setError(msg.error || 'فشل تسجيل الدخول عبر المزود الخارجي.');
      }
    };
    window.addEventListener('message', handleOAuthMessage);
    return () => window.removeEventListener('message', handleOAuthMessage);
  }, [onAuthSuccess]);

  useEffect(() => {
    if (!open || tab !== 'account' || !currentUser) return;
    const loadMyOrders = async () => {
      try {
        const headers: Record<string, string> = {};
        if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
        const res = await fetch(apiUrl('/api/orders/my'), {
          credentials: 'include',
          headers,
        });
        if (res.ok) {
          const parsed = await readJsonSafe<{ orders?: TopUpOrder[] }>(res);
          if (parsed.ok && parsed.data) {
            setMyOrders(parsed.data.orders || []);
          }
        }
      } catch {
        // ignore transient error
      }
    };
    void loadMyOrders();
  }, [open, tab, currentUser, authToken]);

  const getAdminHeaders = useCallback((): Record<string, string> => {
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    if (adminToken) h['Authorization'] = `Bearer ${adminToken}`;
    return h;
  }, [adminToken]);

  const loadAdminOverview = useCallback(
    async (explicitToken?: string) => {
      setLoading(true);
      setError(null);
      try {
        const headers: Record<string, string> = {};
        const tk = explicitToken ?? adminToken;
        if (tk) headers['Authorization'] = `Bearer ${tk}`;

        const res = await fetch(apiUrl('/api/admin/overview'), {
          credentials: 'include',
          headers,
        });
        const parsed = await readJsonSafe<
          AdminOverviewData & { error?: string }
        >(res);
        if (!parsed.ok || !parsed.data) {
          setError(
            parsed.error ||
              parsed.data?.error ||
              'تعذّر تحميل لوحة الإدارة.'
          );
          if (res.status === 401 || res.status === 403) {
            setAdminToken(null);
            setAdminAuthenticated(false);
          }
        } else {
          const data = parsed.data;
          setAdminAuthenticated(true);
          setAdminOverview(data);
          setAutoReplyEnabled(data.aiSettings.autoReplyEnabled);
          setAutoReplyTemplate(data.aiSettings.autoReplyTemplate);
          if (data.apiProvider) {
            setProviderType(data.apiProvider.providerType);
            setProviderName(data.apiProvider.name);
            setProviderBaseUrl(data.apiProvider.baseUrl);
            setProviderEnabled(data.apiProvider.enabled);
            setProviderUserAgent(data.apiProvider.userAgent || 'KRYPTON-FF/1.0');
            setProviderRegions(
              data.apiProvider.supportedRegions?.length
                ? data.apiProvider.supportedRegions
                : PROVIDER_REGIONS
            );
            setProviderTimeoutMs(String(data.apiProvider.timeoutMs ?? 8000));
            setProviderCacheTtl(String(data.apiProvider.cacheTtlSeconds ?? 60));
          }
        }
      } catch {
        setError('تعذّر الاتصال بخادم لوحة الإدارة.');
      } finally {
        setLoading(false);
      }
    },
    [adminToken]
  );

  useEffect(() => {
    if (!open || tab !== 'admin') return;
    const initAdmin = async () => {
      try {
        const [bootRes, sessRes] = await Promise.all([
          fetch(apiUrl('/api/admin/bootstrap-status')),
          fetch(apiUrl('/api/admin/session'), { credentials: 'include' }),
        ]);
        if (bootRes.ok) {
          const bootParsed = await readJsonSafe<{ claimed?: boolean }>(bootRes);
          if (bootParsed.ok && typeof bootParsed.data?.claimed === 'boolean') {
            setAdminClaimed(bootParsed.data.claimed);
          }
        }
        if (sessRes.ok) {
          setAdminAuthenticated(true);
          await loadAdminOverview();
        } else if (adminToken) {
          await loadAdminOverview(adminToken);
        }
      } catch {
        // ignore
      }
    };
    void initAdmin();
  }, [open, tab, adminToken, loadAdminOverview]);

  if (!open) return null;

  const switchTab = (next: AuthModalTab) => {
    setTab(next);
    setError(null);
    setNotice(null);
    setCaptchaRefresh((n) => n + 1);
  };

  const handleOAuthPopup = async (provider: 'google' | 'tiktok') => {
    setError(null);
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
            parsed.data?.error ||
            `${provider} OAuth غير مفعّل على الخادم.`
        );
        return;
      }
      const popup = window.open(
        parsed.data.url,
        `krypton_oauth_${provider}`,
        'width=520,height=640'
      );
      if (!popup) {
        setOauthLoading(null);
        setError('المتصفح منع النافذة المنبثقة. يرجى السماح بالنوافذ المنبثقة للمتابعة.');
      }
    } catch {
      setOauthLoading(null);
      setError(`تعذّر بدء تسجيل الدخول عبر ${provider}.`);
    }
  };

  const hasCompletedHumanCheck = () =>
    Boolean(
      captcha.turnstileToken ||
        (captcha.challengeToken && captcha.challengeAnswer?.trim())
    );

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasCompletedHumanCheck()) {
      setError('يرجى إكمال التحقق البشري KRYPTON HUMAN CHECK قبل تسجيل الدخول.');
      return;
    }
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(apiUrl('/api/auth/login'), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: loginEmail.trim(),
          password: loginPassword,
          ...captcha,
        }),
      });
      const parsed = await readJsonSafe<{
        user?: AuthUser;
        token?: string;
        requiresEmailVerification?: boolean;
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data?.user || !parsed.data?.token) {
        setError(
          parsed.error ||
            parsed.data?.error ||
            'فشل تسجيل الدخول. تحقق من البيانات والمحاولة مجدداً.'
        );
        setCaptchaRefresh((n) => n + 1);
        if (parsed.data?.requiresEmailVerification) {
          setVerifyEmailAddr(loginEmail.trim());
          setTab('verify');
        }
      } else {
        onAuthSuccess(parsed.data.user, parsed.data.token);
        setTab('account');
      }
    } catch {
      setError('تعذّر الاتصال بخادم تسجيل الدخول.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasCompletedHumanCheck()) {
      setError('يرجى إكمال التحقق البشري KRYPTON HUMAN CHECK قبل إنشاء الحساب.');
      return;
    }
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(apiUrl('/api/auth/register'), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: regUsername.trim(),
          email: regEmail.trim(),
          phone: regPhone.trim(),
          favoriteUid: regUid.trim(),
          password: regPassword,
          ...captcha,
        }),
      });
      const parsed = await readJsonSafe<{
        requiresEmailVerification?: boolean;
        user?: AuthUser;
        message?: string;
        error?: string;
      }>(res);
      if (!parsed.ok) {
        setError(
          parsed.error ||
            parsed.data?.error ||
            'تعذّر إنشاء الحساب.'
        );
        setCaptchaRefresh((n) => n + 1);
      } else if (parsed.data && !parsed.data.requiresEmailVerification && parsed.data.user) {
        onAuthSuccess(parsed.data.user, null);
        setTab('account');
      } else {
        setVerifyEmailAddr(regEmail.trim());
        setNotice(
          parsed.data?.message ||
            'تم إنشاء الحساب وإرسال رمز التحقق إلى بريدك الإلكتروني.'
        );
        setTab('verify');
      }
    } catch {
      setError('تعذّر الاتصال بالخادم أثناء إنشاء الحساب.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(apiUrl('/api/auth/verify-email'), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: verifyEmailAddr.trim(),
          token: verifyCode.trim(),
        }),
      });
      const parsed = await readJsonSafe<{
        token?: string;
        user?: AuthUser;
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data?.token || !parsed.data?.user) {
        setError(
          parsed.error ||
            parsed.data?.error ||
            'فشل تأكيد البريد الإلكتروني.'
        );
      } else {
        onAuthSuccess(parsed.data.user, parsed.data.token);
        setTab('account');
      }
    } catch {
      setError('تعذّر الاتصال بالخادم أثناء تأكيد البريد الإلكتروني.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (!verifyEmailAddr.trim()) {
      setError('أدخل بريدك الإلكتروني أولاً.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(apiUrl('/api/auth/resend-verification'), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: verifyEmailAddr.trim() }),
      });
      const parsed = await readJsonSafe<{
        message?: string;
        error?: string;
      }>(res);
      if (!parsed.ok) {
        setError(
          parsed.error ||
            parsed.data?.error ||
            'تعذّر إعادة إرسال رمز التحقق.'
        );
      } else {
        setNotice(
          parsed.data?.message || 'تم إرسال رمز تحقق جديد إلى بريدك الإلكتروني.'
        );
      }
    } catch {
      setError('تعذّر الاتصال بالخادم لإعادة إرسال التحقق.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasCompletedHumanCheck()) {
      setError('يرجى إكمال التحقق البشري KRYPTON HUMAN CHECK قبل طلب الاستعادة.');
      return;
    }
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(apiUrl('/api/auth/forgot-password'), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: forgotEmail.trim(),
          ...captcha,
        }),
      });
      const parsed = await readJsonSafe<{
        message?: string;
        error?: string;
      }>(res);
      if (!parsed.ok) {
        setError(
          parsed.error ||
            parsed.data?.error ||
            'تعذّر إرسال طلب استعادة كلمة المرور.'
        );
        setCaptchaRefresh((n) => n + 1);
      } else {
        setNotice(
          parsed.data?.message ||
            'إذا كان البريد مسجلاً، فقد تم إرسال تعليمات استعادة كلمة المرور.'
        );
        setResetStage('confirm');
      }
    } catch {
      setError('تعذّر الاتصال بالخادم لبدء استعادة كلمة المرور.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(apiUrl('/api/auth/reset-password'), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: forgotEmail.trim(),
          token: resetCode.trim(),
          newPassword: resetNewPass,
        }),
      });
      const parsed = await readJsonSafe<{ message?: string; error?: string }>(
        res
      );
      if (!parsed.ok) {
        setError(
          parsed.error ||
            parsed.data?.error ||
            'فشل تحديث كلمة المرور.'
        );
      } else {
        setNotice(
          parsed.data?.message || 'تم تحديث كلمة المرور. يمكنك تسجيل الدخول الآن.'
        );
        setLoginEmail(forgotEmail.trim());
        setResetStage('request');
        setTab('login');
      }
    } catch {
      setError('تعذّر الاتصال بالخادم لتأكيد إعادة التعيين.');
    } finally {
      setLoading(false);
    }
  };

  const handleAdminAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const endpoint = adminClaimed ? '/api/admin/login' : '/api/admin/claim';
    try {
      const res = await fetch(apiUrl(endpoint), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: adminPasscode }),
      });
      const parsed = await readJsonSafe<{ token?: string; error?: string }>(
        res
      );
      if (!parsed.ok || !parsed.data?.token) {
        setError(
          parsed.error || parsed.data?.error || 'فشل تسجيل دخول الإدارة.'
        );
      } else {
        setAdminToken(parsed.data.token);
        setAdminAuthenticated(true);
        setAdminClaimed(true);
        setAdminPasscode('');
        await loadAdminOverview(parsed.data.token);
      }
    } catch {
      setError('تعذّر الاتصال بالخادم لتسجيل دخول الإدارة.');
    } finally {
      setLoading(false);
    }
  };

  const handleAdminLogout = async () => {
    try {
      await fetch(apiUrl('/api/admin/logout'), {
        method: 'POST',
        credentials: 'include',
      });
    } catch {
      // ignore
    }
    setAdminToken(null);
    setAdminAuthenticated(false);
    setAdminOverview(null);
  };

  const handleUpdateOrderStatus = async (
    orderId: string,
    status: OrderStatus
  ) => {
    if (!adminAuthenticated) return;
    setError(null);
    try {
      const res = await fetch(apiUrl(`/api/admin/orders/${orderId}`), {
        method: 'PATCH',
        credentials: 'include',
        headers: getAdminHeaders(),
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        await loadAdminOverview();
      } else {
        const parsed = await readJsonSafe<{ error?: string }>(res);
        setError(parsed.error || parsed.data?.error || 'Could not update order status.');
      }
    } catch {
      setError('Network error updating order status.');
    }
  };

  const handleTogglePackage = async (pkgId: string, active: boolean) => {
    if (!adminAuthenticated) return;
    try {
      const res = await fetch(apiUrl(`/api/admin/packages/${pkgId}`), {
        method: 'PATCH',
        credentials: 'include',
        headers: getAdminHeaders(),
        body: JSON.stringify({ active: !active }),
      });
      if (res.ok) {
        await loadAdminOverview();
        onPackagesUpdated();
      }
    } catch {
      // ignore
    }
  };

  const handleUpdatePackagePrice = async (pkgId: string) => {
    if (!adminAuthenticated) return;
    const raw = pkgPriceDrafts[pkgId];
    const parsedPrice = Number(raw);
    if (!Number.isInteger(parsedPrice) || parsedPrice < 50) {
      setError('Enter a valid integer price (>= 50 DZD).');
      return;
    }
    setError(null);
    setSavingPkg(true);
    try {
      const res = await fetch(apiUrl(`/api/admin/packages/${pkgId}`), {
        method: 'PATCH',
        credentials: 'include',
        headers: getAdminHeaders(),
        body: JSON.stringify({ priceDzd: parsedPrice }),
      });
      if (res.ok) {
        setNotice('Package price updated.');
        await loadAdminOverview();
        onPackagesUpdated();
      } else {
        const parsed = await readJsonSafe<{ error?: string }>(res);
        setError(parsed.error || parsed.data?.error || 'Failed to update package.');
      }
    } catch {
      setError('Network error updating package.');
    } finally {
      setSavingPkg(false);
    }
  };

  const handleCreatePackage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminAuthenticated) return;
    setError(null);
    setNotice(null);
    setSavingPkg(true);
    try {
      const res = await fetch(apiUrl('/api/admin/packages'), {
        method: 'POST',
        credentials: 'include',
        headers: getAdminHeaders(),
        body: JSON.stringify({
          id: newPkgId.trim().toLowerCase(),
          name: newPkgName.trim(),
          category: newPkgCategory,
          diamonds: Number(newPkgDiamonds),
          bonusDiamonds: Number(newPkgBonus || 0),
          priceDzd: Number(newPkgPriceDzd),
        }),
      });
      const parsed = await readJsonSafe<{ error?: string }>(res);
      if (!parsed.ok) {
        setError(parsed.error || parsed.data?.error || 'Failed to create package.');
        return;
      }
      setNewPkgId('');
      setNewPkgName('');
      setNewPkgDiamonds('');
      setNewPkgBonus('0');
      setNewPkgPriceDzd('');
      setNotice('New Free Fire diamond package added.');
      await loadAdminOverview();
      onPackagesUpdated();
    } catch {
      setError('Network error creating package.');
    } finally {
      setSavingPkg(false);
    }
  };

  const handleInspectProof = async (proofUrl: string) => {
    if (!adminAuthenticated) return;
    if (proofUrl.startsWith('http')) {
      revokeActiveProofUrl();
      setPreviewProofSrc(proofUrl);
      return;
    }
    try {
      const headers: Record<string, string> = {};
      if (adminToken) headers['Authorization'] = `Bearer ${adminToken}`;
      const res = await fetch(apiUrl(proofUrl), {
        credentials: 'include',
        headers,
      });
      if (res.ok) {
        const blob = await res.blob();
        revokeActiveProofUrl();
        const objectUrl = URL.createObjectURL(blob);
        proofObjectUrlRef.current = objectUrl;
        setPreviewProofSrc(objectUrl);
      }
    } catch {
      // ignore
    }
  };

  const handleAdminComplaintReply = async (
    complaintId: string,
    status: 'in_progress' | 'replied' | 'closed' = 'replied'
  ) => {
    const reply = (adminReplyMap[complaintId] || '').trim();
    if (!reply) return;
    try {
      const res = await fetch(
        apiUrl(`/api/admin/complaints/${complaintId}/reply`),
        {
          method: 'POST',
          credentials: 'include',
          headers: getAdminHeaders(),
          body: JSON.stringify({ reply, status }),
        }
      );
      if (res.ok) {
        setAdminReplyMap((prev) => ({ ...prev, [complaintId]: '' }));
        setNotice('تم إرسال رد الإدارة وإشعار المستخدم بنجاح.');
        await loadAdminOverview();
      }
    } catch {
      setError('تعذّر إرسال الرد.');
    }
  };

  const handleAdminComplaintStatusChange = async (
    complaintId: string,
    status: ComplaintStatus
  ) => {
    try {
      const res = await fetch(
        apiUrl(`/api/admin/complaints/${complaintId}/status`),
        {
          method: 'PATCH',
          credentials: 'include',
          headers: getAdminHeaders(),
          body: JSON.stringify({ status }),
        }
      );
      if (res.ok) {
        await loadAdminOverview();
      }
    } catch {
      // ignore
    }
  };

  const handleSaveAiSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAiSettings(true);
    try {
      const res = await fetch(apiUrl('/api/admin/ai-settings'), {
        method: 'PATCH',
        credentials: 'include',
        headers: getAdminHeaders(),
        body: JSON.stringify({
          autoReplyEnabled,
          autoReplyTemplate,
        }),
      });
      if (res.ok) {
        setNotice('تم تحديث إعدادات الرد الآلي للذكاء الاصطناعي.');
        await loadAdminOverview();
      }
    } catch {
      setError('تعذّر حفظ إعدادات الرد الآلي.');
    } finally {
      setSavingAiSettings(false);
    }
  };

  const handleSaveProviderSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminAuthenticated) return;
    setError(null);
    setNotice(null);
    setSavingProvider(true);
    try {
      const payload: Record<string, unknown> = {
        providerType,
        name: providerName.trim(),
        baseUrl: providerBaseUrl.trim(),
        enabled: providerEnabled,
        userAgent: providerUserAgent.trim(),
        supportedRegions:
          providerRegions.length > 0 ? providerRegions : PROVIDER_REGIONS,
        timeoutMs: Number(providerTimeoutMs) || 8000,
        cacheTtlSeconds: Math.max(0, Number(providerCacheTtl) || 0),
        clearApiKey: clearProviderKey,
      };
      if (providerApiKey.trim()) {
        payload.apiKey = providerApiKey.trim();
      }
      const res = await fetch(apiUrl('/api/admin/provider'), {
        method: 'PUT',
        credentials: 'include',
        headers: getAdminHeaders(),
        body: JSON.stringify(payload),
      });
      const parsed = await readJsonSafe<{
        provider?: ApiProviderPublicConfig;
        error?: string;
      }>(res);
      if (!parsed.ok) {
        setError(
          parsed.error ||
            parsed.data?.error ||
            'Failed to save API provider configuration.'
        );
      } else {
        setProviderApiKey('');
        setClearProviderKey(false);
        setNotice('تم حفظ إعدادات مزود Free Fire API بنجاح.');
        await loadAdminOverview();
        onPackagesUpdated();
      }
    } catch {
      setError('Network error saving API provider configuration.');
    } finally {
      setSavingProvider(false);
    }
  };

  const handleTestProvider = async () => {
    if (!adminAuthenticated) return;
    setError(null);
    setNotice(null);
    setTestingProvider(true);
    try {
      const res = await fetch(apiUrl('/api/admin/provider/test'), {
        method: 'POST',
        credentials: 'include',
        headers: getAdminHeaders(),
      });
      const parsed = await readJsonSafe<{
        provider?: ApiProviderPublicConfig;
        test?: {
          ok: boolean;
          status: string;
          message: string;
          capabilities: string[];
          latencyMs: number;
        };
        error?: string;
      }>(res);
      if (!parsed.ok) {
        setError(
          parsed.error ||
            parsed.data?.error ||
            'Failed to test provider connection.'
        );
      } else if (parsed.data?.test) {
        setProviderTestResult(parsed.data.test);
        await loadAdminOverview();
      }
    } catch {
      setError('Network error testing API provider.');
    } finally {
      setTestingProvider(false);
    }
  };

  const renderOAuthButtons = () => (
    <div className="space-y-2.5 pt-2 border-t border-white/10">
      <p className="text-[11px] text-center text-[#94A3B8]">
        أو المتابعة السريعة عبر:
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          disabled={oauthLoading !== null}
          onClick={() => void handleOAuthPopup('google')}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#111820] px-3 py-2.5 text-xs font-semibold text-[#F8FAFC] hover:border-[#18B982] disabled:opacity-60 cursor-pointer"
        >
          {oauthLoading === 'google' && (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          )}
          <span>Google OAuth</span>
          {publicConfig !== null && !publicConfig.googleOAuthConfigured && (
            <span className="text-[10px] text-[#94A3B8]">(Not configured)</span>
          )}
        </button>

        <button
          type="button"
          disabled={oauthLoading !== null}
          onClick={() => void handleOAuthPopup('tiktok')}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#111820] px-3 py-2.5 text-xs font-semibold text-[#F8FAFC] hover:border-[#22D3EE] disabled:opacity-60 cursor-pointer"
        >
          {oauthLoading === 'tiktok' && (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          )}
          <span>TikTok OAuth</span>
          {publicConfig !== null && !publicConfig.tiktokOAuthConfigured && (
            <span className="text-[10px] text-[#94A3B8]">(Not configured)</span>
          )}
        </button>
      </div>
    </div>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="KRYPTON FF Account and Admin Console"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto"
    >
      <div className="w-full max-w-5xl rounded-2xl border border-white/15 bg-[#090D12] shadow-2xl overflow-hidden my-auto">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-6 py-4 bg-[#111820]">
          <BrandLogo size="sm" showWordmark />

          <div className="flex flex-wrap items-center gap-2">
            {!currentUser ? (
              <>
                <button
                  type="button"
                  onClick={() => switchTab('login')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                    tab === 'login'
                      ? 'bg-[#18B982] text-[#06090D]'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  Login
                </button>
                <button
                  type="button"
                  onClick={() => switchTab('register')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                    tab === 'register'
                      ? 'bg-[#18B982] text-[#06090D]'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  Register
                </button>
                <button
                  type="button"
                  onClick={() => switchTab('verify')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                    tab === 'verify'
                      ? 'bg-[#22D3EE] text-[#06090D]'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  Verify Email
                </button>
                <button
                  type="button"
                  onClick={() => switchTab('forgot')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                    tab === 'forgot'
                      ? 'bg-[#22D3EE] text-[#06090D]'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  Reset Password
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => switchTab('account')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  tab === 'account'
                    ? 'bg-[#18B982] text-[#06090D]'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                My Account
              </button>
            )}

            <button
              type="button"
              onClick={() => switchTab('admin')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                tab === 'admin'
                  ? 'bg-[#9333EA] text-[#F8FAFC]'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              Single Admin
            </button>

            <button
              type="button"
              aria-label="Close modal"
              onClick={onClose}
              className="ml-1 rounded-lg p-2 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/5 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="p-6 max-h-[82vh] overflow-y-auto">
          {error && (
            <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
              {error}
            </div>
          )}

          {notice && (
            <div className="mb-4 rounded-xl border border-[#18B982]/40 bg-[#18B982]/10 px-4 py-3 text-xs text-[#18B982]">
              {notice}
            </div>
          )}

          {tab === 'login' && (
            <form onSubmit={handleLogin} className="max-w-md mx-auto space-y-4">
              <div>
                <h3 className="font-display text-xl font-bold text-[#F8FAFC]">
                  Sign In to KRYPTON FF
                </h3>
                <p className="text-xs text-[#94A3B8] mt-1">
                  Persistent secure session — never asks for your Free Fire
                  password or game OTP.
                </p>
              </div>
              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:border-[#18B982] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:border-[#18B982] focus:outline-none"
                />
              </div>

              <HumanVerificationWidget
                config={publicConfig}
                refreshSignal={captchaRefresh}
                onChange={setCaptcha}
              />

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-[#18B982] py-3 text-sm font-bold text-[#06090D] hover:bg-[#1fd195] cursor-pointer"
              >
                {loading ? 'Signing in...' : 'Sign In'}
              </button>

              {renderOAuthButtons()}

              <div className="flex justify-between text-xs text-[#94A3B8] pt-1">
                <button
                  type="button"
                  onClick={() => switchTab('forgot')}
                  className="hover:text-[#18B982] cursor-pointer"
                >
                  Forgot password?
                </button>
                <button
                  type="button"
                  onClick={() => switchTab('register')}
                  className="text-[#22D3EE] hover:underline cursor-pointer"
                >
                  Create account
                </button>
              </div>
            </form>
          )}

          {tab === 'register' && (
            <form
              onSubmit={handleRegister}
              className="max-w-md mx-auto space-y-4"
            >
              <div>
                <h3 className="font-display text-xl font-bold text-[#F8FAFC]">
                  Create Player Account
                </h3>
                <p className="text-xs text-[#94A3B8] mt-1">
                  Protected by KRYPTON HUMAN CHECK and email verification.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#94A3B8] mb-1">
                    Gamer Tag
                  </label>
                  <input
                    type="text"
                    required
                    value={regUsername}
                    onChange={(e) => setRegUsername(e.target.value)}
                    placeholder="KPT_Yassine"
                    className="w-full rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:border-[#18B982] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#94A3B8] mb-1">
                    Algerian Phone
                  </label>
                  <input
                    type="tel"
                    required
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                    placeholder="0550123456"
                    className="w-full rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-2.5 text-sm font-mono-tabular text-[#F8FAFC] focus:border-[#18B982] focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">
                  Email Address (Verification Required)
                </label>
                <input
                  type="email"
                  required
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:border-[#18B982] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">
                  Public Free Fire UID (Optional — UID Only)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={regUid}
                  onChange={(e) =>
                    setRegUid(e.target.value.replace(/[^\d]/g, ''))
                  }
                  placeholder="2148905632"
                  className="w-full rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-2.5 text-sm font-mono-tabular text-[#F8FAFC] focus:border-[#18B982] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">
                  KRYPTON FF Password (min 8 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:border-[#18B982] focus:outline-none"
                />
              </div>

              <HumanVerificationWidget
                config={publicConfig}
                refreshSignal={captchaRefresh}
                onChange={setCaptcha}
              />

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-[#18B982] py-3 text-sm font-bold text-[#06090D] hover:bg-[#1fd195] cursor-pointer"
              >
                {loading ? 'Creating Account...' : 'Create Account'}
              </button>

              {renderOAuthButtons()}
            </form>
          )}

          {tab === 'verify' && (
            <form
              onSubmit={handleVerifyEmail}
              className="max-w-md mx-auto space-y-4"
            >
              <div className="flex items-start gap-3">
                <MailCheck className="h-5 w-5 text-[#22D3EE] shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-display text-xl font-bold text-[#F8FAFC]">
                    Verify Your Email Address
                  </h3>
                  <p className="text-xs text-[#94A3B8] mt-1">
                    Enter your email and verification token to activate your
                    persistent KRYPTON FF session.
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={verifyEmailAddr}
                  onChange={(e) => setVerifyEmailAddr(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:border-[#18B982] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">
                  Verification Code
                </label>
                <input
                  type="text"
                  required
                  value={verifyCode}
                  onChange={(e) => setVerifyCode(e.target.value)}
                  placeholder="Paste verification code"
                  className="w-full rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-2.5 text-sm font-mono-tabular text-[#F8FAFC] focus:border-[#18B982] focus:outline-none"
                />
              </div>

              <div className="flex gap-3">
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 rounded-xl bg-[#18B982] py-3 text-sm font-bold text-[#06090D] hover:bg-[#1fd195] cursor-pointer"
                >
                  {loading ? 'Verifying...' : 'Verify Email'}
                </button>
                <button
                  type="button"
                  onClick={handleResendVerification}
                  className="rounded-xl border border-white/15 px-4 py-3 text-xs font-semibold text-[#F8FAFC] hover:border-[#22D3EE] cursor-pointer"
                >
                  Resend Code
                </button>
              </div>
            </form>
          )}

          {tab === 'forgot' && (
            <div className="max-w-md mx-auto space-y-4">
              <div className="flex items-start gap-3">
                <KeyRound className="h-5 w-5 text-[#22D3EE] shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-display text-xl font-bold text-[#F8FAFC]">
                    Password Recovery
                  </h3>
                  <p className="text-xs text-[#94A3B8] mt-1">
                    Request a password reset code and set a new KRYPTON FF
                    password.
                  </p>
                </div>
              </div>

              {resetStage === 'request' ? (
                <form onSubmit={handleForgotRequest} className="space-y-4">
                  <div>
                    <label className="block text-xs text-[#94A3B8] mb-1">
                      Account Email Address
                    </label>
                    <input
                      type="email"
                      required
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:border-[#18B982] focus:outline-none"
                    />
                  </div>
                  <HumanVerificationWidget
                    config={publicConfig}
                    refreshSignal={captchaRefresh}
                    onChange={setCaptcha}
                  />
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full rounded-xl bg-[#22D3EE] py-3 text-sm font-bold text-[#06090D] hover:opacity-90 cursor-pointer"
                  >
                    {loading ? 'Requesting...' : 'Send Recovery Code'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleResetConfirm} className="space-y-4">
                  <div>
                    <label className="block text-xs text-[#94A3B8] mb-1">
                      Reset Code
                    </label>
                    <input
                      type="text"
                      required
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-2.5 text-sm font-mono-tabular text-[#F8FAFC] focus:border-[#18B982] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#94A3B8] mb-1">
                      New Password (min 8 characters)
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={resetNewPass}
                      onChange={(e) => setResetNewPass(e.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:border-[#18B982] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full rounded-xl bg-[#18B982] py-3 text-sm font-bold text-[#06090D] hover:bg-[#1fd195] cursor-pointer"
                  >
                    {loading ? 'Updating...' : 'Update Password'}
                  </button>
                </form>
              )}
            </div>
          )}

          {tab === 'account' && currentUser && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#111820] p-5">
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-[#18B982]/15 p-3 text-[#18B982]">
                    <UserCheck className="h-6 w-6" />
                  </div>
                  <div>
                    <div className="font-display text-lg font-bold text-[#F8FAFC]">
                      {currentUser.username}
                    </div>
                    <div className="text-xs text-[#94A3B8]">
                      {currentUser.email} · {currentUser.authProvider} ·{' '}
                      <span className="text-[#18B982]">
                        {currentUser.emailVerified
                          ? 'Verified Session'
                          : 'Unverified'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {onOpenComplaints && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenComplaints();
                        onClose();
                      }}
                      className="rounded-xl border border-[#22D3EE]/40 bg-[#22D3EE]/10 px-3.5 py-2 text-xs font-semibold text-[#22D3EE] cursor-pointer"
                    >
                      Complaints & Notifications
                    </button>
                  )}
                  {currentUser.favoriteUid && (
                    <button
                      type="button"
                      onClick={() => {
                        onQuickCheckUid(currentUser.favoriteUid!);
                        onClose();
                      }}
                      className="rounded-xl border border-[#18B982]/40 bg-[#18B982]/10 px-3.5 py-2 text-xs font-semibold text-[#18B982] cursor-pointer"
                    >
                      Check UID {currentUser.favoriteUid}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onLogout}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3.5 py-2 text-xs font-semibold text-[#F8FAFC] hover:border-red-400 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>

              <div>
                <h4 className="text-sm font-bold text-[#F8FAFC] mb-3">
                  My Flexy Ooredoo Top-Up Orders
                </h4>
                {myOrders.length === 0 ? (
                  <p className="text-xs text-[#94A3B8]">
                    You have not placed any top-up orders while signed in yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {myOrders.map((order) => (
                      <div
                        key={order.id}
                        className="rounded-xl border border-white/10 bg-[#06090D] p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <div className="font-mono-tabular font-bold text-[#F8FAFC]">
                            {order.orderCode} · {order.packageName}
                          </div>
                          <div className="text-[#94A3B8] mt-0.5">
                            UID {order.playerUid} ({order.playerNickname}) ·
                            Flexy Ooredoo Ref: {order.paymentReference}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-mono-tabular font-bold text-[#18B982]">
                            {order.amountDzd.toLocaleString()} DZD
                          </div>
                          <div className="text-[#22D3EE]">
                            {order.status === 'awaiting_verification'
                              ? 'Awaiting Manual Verification'
                              : order.status}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'admin' && !adminAuthenticated && (
            <form
              onSubmit={handleAdminAuth}
              className="max-w-md mx-auto space-y-4"
            >
              <div className="flex items-start gap-3">
                <ShieldAlert className="h-5 w-5 text-[#9333EA] shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-display text-xl font-bold text-[#F8FAFC]">
                    {adminClaimed
                      ? 'Single Admin Console Sign In'
                      : 'Claim Single Admin Account'}
                  </h3>
                  <p className="text-xs text-[#94A3B8] mt-1">
                    {adminClaimed
                      ? 'Restricted strictly to the single platform administrator. Verify Flexy Ooredoo payments, manage complaints, and control AI settings.'
                      : 'Claim the single administrator passcode (min 12 chars). Additional admin accounts are blocked by the server.'}
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">
                  Admin Passcode
                </label>
                <input
                  type="password"
                  required
                  minLength={12}
                  value={adminPasscode}
                  onChange={(e) => setAdminPasscode(e.target.value)}
                  placeholder="Enter admin passcode"
                  className="w-full rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:border-[#9333EA] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#9333EA] py-3 text-sm font-bold text-[#F8FAFC] hover:bg-[#a855f7] cursor-pointer"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>
                  {adminClaimed ? 'Unlock Admin Console' : 'Claim Single Admin'}
                </span>
              </button>
            </form>
          )}

          {tab === 'admin' && adminAuthenticated && adminOverview && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      { id: 'orders', label: `Orders (${adminOverview.orders.length})` },
                      {
                        id: 'complaints',
                        label: `Complaints (${adminOverview.stats.openComplaints} open)`,
                      },
                      {
                        id: 'ai',
                        label: `AI Support (${adminOverview.stats.aiConversationsCount})`,
                      },
                      { id: 'packages', label: 'Packages' },
                      { id: 'provider', label: 'API Provider' },
                    ] as const
                  ).map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setAdminSubTab(sub.id)}
                      className={`rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                        adminSubTab === sub.id
                          ? 'bg-[#9333EA] text-[#F8FAFC]'
                          : 'border border-white/15 bg-[#111820] text-[#94A3B8] hover:text-[#F8FAFC]'
                      }`}
                    >
                      {sub.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => void handleAdminLogout()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3 py-1.5 text-xs text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Lock Admin</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-white/10 bg-[#111820] p-4">
                  <div className="text-xs text-[#94A3B8]">Pending Flexy</div>
                  <div className="mt-1 font-mono-tabular text-xl font-bold text-[#22D3EE]">
                    {adminOverview.stats.pendingOrders}
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#111820] p-4">
                  <div className="text-xs text-[#94A3B8]">Approved Revenue</div>
                  <div className="mt-1 font-mono-tabular text-xl font-bold text-[#18B982]">
                    {adminOverview.stats.totalRevenueDzd.toLocaleString()} DZD
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#111820] p-4">
                  <div className="text-xs text-[#94A3B8]">Open Complaints</div>
                  <div className="mt-1 font-mono-tabular text-xl font-bold text-[#F8FAFC]">
                    {adminOverview.stats.openComplaints}
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#111820] p-4">
                  <div className="text-xs text-[#94A3B8]">Verified Users</div>
                  <div className="mt-1 font-mono-tabular text-xl font-bold text-[#F8FAFC]">
                    {adminOverview.stats.verifiedUsers}
                  </div>
                </div>
              </div>

              {adminSubTab === 'orders' && (
                <div className="space-y-3">
                  <h4 className="text-sm font-bold text-[#F8FAFC]">
                    Flexy Ooredoo Manual Verification Queue
                  </h4>
                  {adminOverview.orders.length === 0 ? (
                    <p className="text-xs text-[#94A3B8]">No orders yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {adminOverview.orders.map((order) => (
                        <div
                          key={order.id}
                          className="rounded-xl border border-white/10 bg-[#06090D] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                        >
                          <div>
                            <div className="font-mono-tabular font-bold text-[#F8FAFC]">
                              {order.orderCode} · {order.packageName} (
                              {order.amountDzd.toLocaleString()} DZD)
                            </div>
                            <div className="text-[#94A3B8] mt-0.5">
                              UID {order.playerUid} ({order.playerNickname}) ·
                              Flexy Ref: {order.paymentReference} · Tel:{' '}
                              {order.customerPhone}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {order.proofUrl && (
                              <button
                                type="button"
                                onClick={() => handleInspectProof(order.proofUrl!)}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#22D3EE]/40 px-2.5 py-1.5 font-semibold text-[#22D3EE] cursor-pointer"
                              >
                                <Eye className="h-3.5 w-3.5" />
                                Proof
                              </button>
                            )}
                            <span className="font-semibold text-[#94A3B8] mr-1">
                              {order.status === 'awaiting_verification'
                                ? 'Pending'
                                : order.status}
                            </span>
                            <button
                              type="button"
                              disabled={order.status === 'completed'}
                              onClick={() =>
                                handleUpdateOrderStatus(order.id, 'completed')
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-[#18B982] px-2.5 py-1.5 font-semibold text-[#06090D] disabled:opacity-45 cursor-pointer"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {order.status === 'completed' ? 'Approved' : 'Approve'}
                            </button>
                            <button
                              type="button"
                              disabled={order.status === 'completed'}
                              onClick={() =>
                                handleUpdateOrderStatus(order.id, 'rejected')
                              }
                              className="rounded-lg border border-red-500/40 px-2.5 py-1.5 font-semibold text-red-300 disabled:opacity-40 cursor-pointer"
                            >
                              Reject
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {previewProofSrc && (
                    <div className="rounded-xl border border-[#22D3EE]/40 bg-[#06090D] p-4 space-y-2">
                      <div className="flex items-center justify-between text-xs text-[#22D3EE]">
                        <span>Payment Proof Preview</span>
                        <button
                          type="button"
                          onClick={() => {
                            revokeActiveProofUrl();
                            setPreviewProofSrc(null);
                          }}
                          className="text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                        >
                          Close
                        </button>
                      </div>
                      <img
                        src={previewProofSrc}
                        alt="Flexy Ooredoo Payment Proof"
                        className="max-h-72 rounded-lg object-contain"
                      />
                    </div>
                  )}
                </div>
              )}

              {adminSubTab === 'complaints' && (
                <div className="space-y-4">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="h-4 w-4 text-[#22D3EE]" />
                    <h4 className="text-sm font-bold text-[#F8FAFC]">
                      Complaints Inbox & Admin Replies
                    </h4>
                  </div>
                  {adminOverview.complaints.length === 0 ? (
                    <p className="text-xs text-[#94A3B8]">
                      No complaints filed yet.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {adminOverview.complaints.map((c) => (
                        <div
                          key={c.id}
                          className="rounded-xl border border-white/10 bg-[#06090D] p-4 space-y-3 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
                            <div>
                              <span className="font-mono-tabular font-bold text-[#18B982]">
                                {c.complaintCode}
                              </span>{' '}
                              <span className="font-bold text-[#F8FAFC]">
                                · {c.title}
                              </span>
                              <div className="text-[#94A3B8] mt-0.5">
                                {c.userName} ({c.userEmail})
                                {c.orderCode ? ` · Order ${c.orderCode}` : ''}
                                {c.aiAutoReplied
                                  ? ' · AI Auto-Replied'
                                  : ''}
                                {c.escalatedToAdmin ? ' · Escalated' : ''}
                              </div>
                            </div>

                            <select
                              aria-label="Update complaint status"
                              value={c.status}
                              onChange={(e) =>
                                void handleAdminComplaintStatusChange(
                                  c.id,
                                  e.target.value as ComplaintStatus
                                )
                              }
                              className="rounded-lg border border-white/15 bg-[#111820] px-2.5 py-1.5 text-xs text-[#F8FAFC]"
                            >
                              <option value="new">New</option>
                              <option value="in_progress">In Progress</option>
                              <option value="replied">Replied</option>
                              <option value="closed">Closed</option>
                            </select>
                          </div>

                          <div className="space-y-1.5 max-h-48 overflow-y-auto">
                            {c.messages.map((m) => (
                              <div
                                key={m.id}
                                className="rounded-lg bg-[#111820] px-3 py-2"
                              >
                                <span className="font-semibold text-[#22D3EE]">
                                  {m.senderName} ({m.senderRole}):
                                </span>{' '}
                                <span className="text-[#F8FAFC] whitespace-pre-wrap">
                                  {m.body}
                                </span>
                              </div>
                            ))}
                          </div>

                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={adminReplyMap[c.id] || ''}
                              onChange={(e) =>
                                setAdminReplyMap((prev) => ({
                                  ...prev,
                                  [c.id]: e.target.value,
                                }))
                              }
                              placeholder="Write official admin reply (notifies user)..."
                              className="flex-1 min-w-0 rounded-lg border border-white/15 bg-[#111820] px-3 py-2 text-xs text-[#F8FAFC]"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                void handleAdminComplaintReply(c.id, 'replied')
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#18B982] px-3.5 py-2 font-bold text-[#06090D] cursor-pointer"
                            >
                              <Send className="h-3.5 w-3.5" />
                              <span>Reply & Notify</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {adminSubTab === 'ai' && (
                <div className="space-y-6">
                  <form
                    onSubmit={handleSaveAiSettings}
                    className="rounded-xl border border-white/10 bg-[#06090D] p-5 space-y-4 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Bot className="h-4 w-4 text-[#18B982]" />
                        <span className="font-bold text-sm text-[#F8FAFC]">
                          Automatic Complaint Receipt Reply Settings
                        </span>
                      </div>
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={autoReplyEnabled}
                          onChange={(e) => setAutoReplyEnabled(e.target.checked)}
                          className="accent-[#18B982]"
                        />
                        <span className="text-[#F8FAFC] font-semibold">
                          {autoReplyEnabled ? 'Enabled' : 'Disabled'}
                        </span>
                      </label>
                    </div>

                    <div>
                      <label className="block text-[#94A3B8] mb-1">
                        Auto-Reply Template (placeholders: {'{name}'}, {'{title}'}, {'{code}'})
                      </label>
                      <textarea
                        rows={3}
                        value={autoReplyTemplate}
                        onChange={(e) => setAutoReplyTemplate(e.target.value)}
                        className="w-full rounded-lg border border-white/15 bg-[#111820] p-3 text-xs text-[#F8FAFC]"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={savingAiSettings}
                      className="rounded-lg bg-[#18B982] px-4 py-2 font-bold text-[#06090D] cursor-pointer"
                    >
                      {savingAiSettings ? 'Saving...' : 'Save AI Settings'}
                    </button>
                  </form>

                  <div className="space-y-2">
                    <h4 className="text-sm font-bold text-[#F8FAFC]">
                      Recent KRYPTON AI Chat Logs (
                      {adminOverview.aiConversations.length})
                    </h4>
                    {adminOverview.aiConversations.length === 0 ? (
                      <p className="text-xs text-[#94A3B8]">
                        No AI chat logs recorded yet.
                      </p>
                    ) : (
                      <div className="space-y-2 max-h-72 overflow-y-auto">
                        {adminOverview.aiConversations.map((convo) => (
                          <div
                            key={convo.id}
                            className="rounded-xl border border-white/10 bg-[#06090D] p-3 text-xs space-y-1.5"
                          >
                            <div className="flex items-center justify-between text-[#94A3B8]">
                              <span className="font-mono-tabular">
                                {convo.userEmail || 'Guest'} · {convo.sessionId}
                              </span>
                              <span
                                className={
                                  convo.escalatedToAdmin
                                    ? 'text-[#22D3EE] font-semibold'
                                    : ''
                                }
                              >
                                {convo.escalatedToAdmin
                                  ? 'Escalated Suggested'
                                  : 'Standard'}
                              </span>
                            </div>
                            {convo.turns.slice(-2).map((t, i) => (
                              <div key={i} className="text-[#F8FAFC]">
                                <strong className="text-[#18B982]">
                                  {t.role}:
                                </strong>{' '}
                                {t.text.slice(0, 180)}
                              </div>
                            ))}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {adminSubTab === 'packages' && (
                <div className="space-y-4">
                  <h4 className="text-sm font-bold text-[#F8FAFC]">
                    Free Fire Package Controls
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {adminOverview.packages.map((pkg) => (
                      <div
                        key={pkg.id}
                        className="rounded-xl border border-white/10 bg-[#06090D] p-3 flex flex-col justify-between gap-2.5 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-semibold text-[#F8FAFC]">
                              {pkg.name}
                            </div>
                            <div className="font-mono-tabular text-[#94A3B8] text-[11px]">
                              {pkg.diamonds}
                              {pkg.bonusDiamonds > 0
                                ? ` + ${pkg.bonusDiamonds}`
                                : ''}{' '}
                              💎 · {pkg.id}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              handleTogglePackage(pkg.id, pkg.active)
                            }
                            className={`rounded-lg px-2.5 py-1 font-semibold cursor-pointer shrink-0 ${
                              pkg.active
                                ? 'bg-[#18B982]/20 text-[#18B982]'
                                : 'bg-white/10 text-[#94A3B8]'
                            }`}
                          >
                            {pkg.active ? 'Active' : 'Paused'}
                          </button>
                        </div>

                        <div className="flex items-center gap-2 pt-2 border-t border-white/10">
                          <input
                            type="number"
                            min={50}
                            value={pkgPriceDrafts[pkg.id] ?? String(pkg.priceDzd)}
                            onChange={(e) =>
                              setPkgPriceDrafts((prev) => ({
                                ...prev,
                                [pkg.id]: e.target.value,
                              }))
                            }
                            aria-label={`${pkg.name} price DZD`}
                            className="w-24 rounded-lg border border-white/15 bg-[#0B1117] px-2 py-1 font-mono-tabular text-[#18B982] text-xs"
                          />
                          <span className="text-[#94A3B8]">DZD</span>
                          <button
                            type="button"
                            disabled={savingPkg}
                            onClick={() => handleUpdatePackagePrice(pkg.id)}
                            className="ml-auto rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1 font-semibold text-[#F8FAFC] cursor-pointer"
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <form
                    onSubmit={handleCreatePackage}
                    className="rounded-xl border border-white/10 bg-[#06090D] p-4 space-y-3"
                  >
                    <div className="text-xs font-bold text-[#F8FAFC]">
                      Add New Free Fire Package
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                      <input
                        type="text"
                        required
                        placeholder="ID (e.g. ff-1500)"
                        value={newPkgId}
                        onChange={(e) => setNewPkgId(e.target.value)}
                        className="rounded-lg border border-white/15 bg-[#0B1117] px-2.5 py-2 text-[#F8FAFC]"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Name (e.g. 1,500 Diamonds)"
                        value={newPkgName}
                        onChange={(e) => setNewPkgName(e.target.value)}
                        className="rounded-lg border border-white/15 bg-[#0B1117] px-2.5 py-2 text-[#F8FAFC]"
                      />
                      <select
                        value={newPkgCategory}
                        onChange={(e) =>
                          setNewPkgCategory(
                            e.target.value as 'diamonds' | 'membership' | 'pass'
                          )
                        }
                        className="rounded-lg border border-white/15 bg-[#0B1117] px-2.5 py-2 text-[#F8FAFC]"
                      >
                        <option value="diamonds">Diamonds</option>
                        <option value="membership">Membership</option>
                        <option value="pass">Booyah Pass</option>
                      </select>
                      <input
                        type="number"
                        required
                        min={1}
                        placeholder="Diamonds"
                        value={newPkgDiamonds}
                        onChange={(e) => setNewPkgDiamonds(e.target.value)}
                        className="rounded-lg border border-white/15 bg-[#0B1117] px-2.5 py-2 text-[#F8FAFC]"
                      />
                      <input
                        type="number"
                        min={0}
                        placeholder="Bonus Diamonds"
                        value={newPkgBonus}
                        onChange={(e) => setNewPkgBonus(e.target.value)}
                        className="rounded-lg border border-white/15 bg-[#0B1117] px-2.5 py-2 text-[#F8FAFC]"
                      />
                      <input
                        type="number"
                        required
                        min={50}
                        placeholder="Price (DZD)"
                        value={newPkgPriceDzd}
                        onChange={(e) => setNewPkgPriceDzd(e.target.value)}
                        className="rounded-lg border border-white/15 bg-[#0B1117] px-2.5 py-2 text-[#F8FAFC]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={savingPkg}
                      className="rounded-lg bg-[#18B982] px-4 py-2 text-xs font-bold text-[#06090D] hover:bg-[#1fd195] cursor-pointer"
                    >
                      {savingPkg ? 'Saving...' : 'Add Package'}
                    </button>
                  </form>
                </div>
              )}

              {adminSubTab === 'provider' && (
                <div className="space-y-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-[#F8FAFC]">
                        External Free Fire API Provider Configuration
                      </h4>
                      <p className="text-[#94A3B8] mt-0.5">
                        Configure GEX FF API or another authorized HTTPS Free Fire endpoint. Credentials remain strictly server-side.
                      </p>
                    </div>
                    {adminOverview.apiProvider && (
                      <span
                        className={`rounded-lg px-2.5 py-1 font-mono-tabular font-semibold ${
                          adminOverview.apiProvider.lastStatus === 'ok'
                            ? 'bg-[#18B982]/20 text-[#18B982]'
                            : adminOverview.apiProvider.lastStatus === 'degraded'
                            ? 'bg-amber-500/20 text-amber-300'
                            : adminOverview.apiProvider.lastStatus === 'error'
                            ? 'bg-red-500/20 text-red-300'
                            : 'bg-white/10 text-[#94A3B8]'
                        }`}
                      >
                        Status: {adminOverview.apiProvider.lastStatus.toUpperCase()}
                      </span>
                    )}
                  </div>

                  <form
                    onSubmit={handleSaveProviderSettings}
                    className="rounded-xl border border-white/10 bg-[#06090D] p-4 space-y-4"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[#94A3B8] mb-1">
                          Provider Adapter Type
                        </label>
                        <select
                          value={providerType}
                          onChange={(e) => {
                            const next = e.target.value as FreeFireProviderType;
                            setProviderType(next);
                          }}
                          className="w-full rounded-lg border border-white/15 bg-[#0B1117] px-3 py-2 text-[#F8FAFC]"
                        >
                          <option value="gex">GEX FF API (Env Configured)</option>
                          <option value="custom">Custom HTTPS JSON API</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[#94A3B8] mb-1">
                          Display Name
                        </label>
                        <input
                          type="text"
                          required
                          value={providerName}
                          onChange={(e) => setProviderName(e.target.value)}
                          className="w-full rounded-lg border border-white/15 bg-[#0B1117] px-3 py-2 text-[#F8FAFC]"
                        />
                      </div>

                      <div className="flex items-end">
                        <label className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#0B1117] px-3 py-2 w-full cursor-pointer">
                          <input
                            type="checkbox"
                            checked={providerEnabled}
                            onChange={(e) => setProviderEnabled(e.target.checked)}
                            className="accent-[#18B982]"
                          />
                          <span className="font-semibold text-[#F8FAFC]">
                            {providerEnabled ? 'Provider Enabled' : 'Provider Disabled'}
                          </span>
                        </label>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[#94A3B8] mb-1">
                        Provider Base URL (Configured via FREE_FIRE_API_URL env var)
                      </label>
                      <input
                        type="url"
                        required
                        value={providerBaseUrl}
                        onChange={(e) => setProviderBaseUrl(e.target.value)}
                        placeholder="https://api.example.com"
                        className="w-full rounded-lg border border-white/15 bg-[#0B1117] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[#94A3B8] mb-1">
                          API Key (Write-Only{' '}
                          {adminOverview.apiProvider?.hasApiKey
                            ? '· Configured'
                            : '· Optional for GEX'}
                          )
                        </label>
                        <input
                          type="password"
                          value={providerApiKey}
                          onChange={(e) => setProviderApiKey(e.target.value)}
                          placeholder={
                            adminOverview.apiProvider?.hasApiKey
                              ? 'Configured (leave blank to keep)'
                              : 'Enter optional Bearer / x-api-key'
                          }
                          className="w-full rounded-lg border border-white/15 bg-[#0B1117] px-3 py-2 text-[#F8FAFC]"
                        />
                        {adminOverview.apiProvider?.hasApiKey && (
                          <label className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-[#94A3B8] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={clearProviderKey}
                              onChange={(e) => setClearProviderKey(e.target.checked)}
                            />
                            Clear stored override key
                          </label>
                        )}
                      </div>

                      <div>
                        <label className="block text-[#94A3B8] mb-1">
                          User-Agent Header
                        </label>
                        <input
                          type="text"
                          required
                          value={providerUserAgent}
                          onChange={(e) => setProviderUserAgent(e.target.value)}
                          className="w-full rounded-lg border border-white/15 bg-[#0B1117] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[#94A3B8] mb-1">
                            Timeout (ms)
                          </label>
                          <input
                            type="number"
                            min={2000}
                            max={15000}
                            value={providerTimeoutMs}
                            onChange={(e) => setProviderTimeoutMs(e.target.value)}
                            className="w-full rounded-lg border border-white/15 bg-[#0B1117] px-2.5 py-2 font-mono-tabular text-[#F8FAFC]"
                          />
                        </div>
                        <div>
                          <label className="block text-[#94A3B8] mb-1">
                            Cache (s)
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={3600}
                            value={providerCacheTtl}
                            onChange={(e) => setProviderCacheTtl(e.target.value)}
                            className="w-full rounded-lg border border-white/15 bg-[#0B1117] px-2.5 py-2 font-mono-tabular text-[#F8FAFC]"
                          />
                        </div>
                      </div>
                    </div>

                    <div>
                      <div className="text-[#94A3B8] mb-1.5">
                        Supported Server Regions
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {PROVIDER_REGIONS.map((reg) => {
                          const checked = providerRegions.includes(reg);
                          return (
                            <label
                              key={reg}
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 cursor-pointer ${
                                checked
                                  ? 'border-[#18B982]/60 bg-[#18B982]/10 text-[#18B982]'
                                  : 'border-white/15 bg-[#0B1117] text-[#94A3B8]'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setProviderRegions((prev) =>
                                      prev.includes(reg) ? prev : [...prev, reg]
                                    );
                                  } else {
                                    setProviderRegions((prev) =>
                                      prev.length > 1
                                        ? prev.filter((r) => r !== reg)
                                        : prev
                                    );
                                  }
                                }}
                                className="accent-[#18B982]"
                              />
                              <span className="font-mono-tabular font-semibold">
                                {reg}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="submit"
                        disabled={savingProvider}
                        className="rounded-lg bg-[#18B982] px-4 py-2 font-bold text-[#06090D] hover:bg-[#1fd195] cursor-pointer"
                      >
                        {savingProvider ? 'Saving...' : 'Save Provider Settings'}
                      </button>

                      <button
                        type="button"
                        disabled={testingProvider}
                        onClick={() => void handleTestProvider()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#22D3EE]/50 bg-[#22D3EE]/10 px-4 py-2 font-semibold text-[#22D3EE] hover:bg-[#22D3EE]/20 cursor-pointer"
                      >
                        {testingProvider && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        )}
                        <span>
                          {testingProvider ? 'Testing...' : 'Test Connection'}
                        </span>
                      </button>
                    </div>
                  </form>

                  {(providerTestResult || adminOverview.apiProvider?.lastError || (adminOverview.apiProvider?.capabilities?.length ?? 0) > 0) && (
                    <div className="rounded-xl border border-white/10 bg-[#06090D] p-4 space-y-1.5">
                      {providerTestResult && (
                        <div
                          className={
                            providerTestResult.ok ? 'text-[#18B982]' : 'text-red-300'
                          }
                        >
                          <strong>
                            Test Result ({providerTestResult.status.toUpperCase()} ·{' '}
                            {providerTestResult.latencyMs}ms):
                          </strong>{' '}
                          {providerTestResult.message}
                        </div>
                      )}
                      {adminOverview.apiProvider?.capabilities &&
                        adminOverview.apiProvider.capabilities.length > 0 && (
                          <div className="text-[#94A3B8]">
                            Active Upstream Capabilities:{' '}
                            <span className="font-mono-tabular text-[#F8FAFC]">
                              {adminOverview.apiProvider.capabilities.join(', ')}
                            </span>
                          </div>
                        )}
                      {adminOverview.apiProvider?.lastError && !providerTestResult && (
                        <div className="text-red-300">
                          Last Error: {adminOverview.apiProvider.lastError}
                        </div>
                      )}
                      {adminOverview.apiProvider?.lastTestedAt && (
                        <div className="text-[#94A3B8]">
                          Last Checked:{' '}
                          {new Date(
                            adminOverview.apiProvider.lastTestedAt
                          ).toLocaleString()}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
