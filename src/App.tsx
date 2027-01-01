import { AlertTriangle, Bell, Loader2, RefreshCw, Sparkles, WifiOff, X } from 'lucide-react';
import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import type {
  AuthDeepLinkPayload,
  PublicAuthTab,
} from './components/AuthModal.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { HeroSection } from './components/HeroSection.tsx';
import { Navbar, type ActiveAppView } from './components/Navbar.tsx';
import { ViewCardSkeleton } from './components/Skeletons.tsx';
import { WelcomeGate } from './components/WelcomeGate.tsx';
import {
  checkBackendVpnAccess,
  subscribeAccountBanned,
  subscribeVpnBlocked,
  type PendingVpnWarning,
  type VpnGateState,
} from './lib/vpnGate.ts';
import {
  apiJsonCached,
  apiUrl,
  clearStoredAuthToken,
  getAuthHeaders,
  getStoredAuthToken,
  invalidateApiCache,
  readJsonSafe,
  setStoredAuthToken,
} from './lib/api.ts';
import { markServerOnline, useServerConnectivity } from './lib/connectivity.ts';
import { installCopyProtection } from './lib/copyProtection.ts';
import { isFeatureActive, isFeatureVisibleToUser } from './lib/featureFlags.ts';
import { I18nProvider, useI18n, type SupportedLanguage } from './lib/i18n.ts';
import {
  subscribeForegroundPushMessages,
  type ForegroundPushMessage,
} from './lib/pushClient.ts';
import {
  clearViewCache,
  setComplaintsCache,
  setDnaCardsCache,
  setNotificationsCache,
} from './lib/viewCache.ts';
import type {
  AiClientContext,
  AuthUser,
  Complaint,
  DnaCardRecord,
  FreeFireAccountProfile,
  GameType,
  PubgAccountProfile,
  PublicAppConfig,
  PublicContentPayload,
  UserNotification,
} from './types/krypton.ts';

function lazyWithRetry<
  T extends Record<string, unknown>,
  K extends keyof T,
>(
  importer: () => Promise<T>,
  exportName: K,
  options?: { optional?: boolean }
) {
  type Comp = T[K] extends React.ComponentType<infer P>
    ? React.ComponentType<P>
    : React.ComponentType<Record<string, unknown>>;
  return lazy<Comp>(async () => {
    try {
      const mod = await importer();
      return { default: mod[exportName] as Comp };
    } catch (firstErr) {
      try {
        await new Promise((r) => setTimeout(r, 350));
        const mod = await importer();
        return { default: mod[exportName] as Comp };
      } catch (retryErr) {
        if (options?.optional) {
          console.warn(
            `Optional module "${String(exportName)}" skipped after load error:`,
            retryErr || firstErr
          );
          return { default: (() => null) as unknown as Comp };
        }
        throw retryErr || firstErr;
      }
    }
  });
}

const AdminDashboardPage = lazyWithRetry(
  () => import('./components/AdminDashboardPage.tsx'),
  'AdminDashboardPage'
);
const AccountSettingsPage = lazyWithRetry(
  () => import('./components/AccountSettingsPage.tsx'),
  'AccountSettingsPage'
);
const PubgAccountCheckerPage = lazyWithRetry(
  () => import('./components/PubgAccountCheckerPage.tsx'),
  'PubgAccountCheckerPage'
);
const KryptonStudioPage = lazyWithRetry(
  () => import('./components/KryptonStudioPage.tsx'),
  'KryptonStudioPage'
);
const ComplaintsSection = lazyWithRetry(
  () => import('./components/ComplaintsSection.tsx'),
  'ComplaintsSection'
);
const KryptonDnaCardModal = lazyWithRetry(
  () => import('./components/KryptonDnaCardModal.tsx'),
  'KryptonDnaCardModal'
);
const AuthModal = lazyWithRetry(
  () => import('./components/AuthModal.tsx'),
  'AuthModal'
);
const AccountCheckerSection = lazyWithRetry(
  () => import('./components/AccountCheckerSection.tsx'),
  'AccountCheckerSection'
);
const LikesPage = lazyWithRetry(
  () => import('./components/LikesPage.tsx'),
  'LikesPage'
);
const DevelopersPage = lazyWithRetry(
  () => import('./components/DevelopersPage.tsx'),
  'DevelopersPage'
);
const KryptonAiChat = lazyWithRetry(
  () => import('./components/KryptonAiChat.tsx'),
  'KryptonAiChat',
  { optional: true }
);
const GameSelectionSection = lazyWithRetry(
  () => import('./components/GameSelectionSection.tsx'),
  'GameSelectionSection'
);
const FeaturesAndFaqSection = lazyWithRetry(
  () => import('./components/FeaturesAndFaqSection.tsx'),
  'FeaturesAndFaqSection'
);
const BannedScreen = lazyWithRetry(
  () => import('./components/BannedScreen.tsx'),
  'BannedScreen'
);
const VpnBlockedScreen = lazyWithRetry(
  () => import('./components/VpnBlockedScreen.tsx'),
  'VpnBlockedScreen'
);
const FeatureUnavailableModal = lazyWithRetry(
  () => import('./components/FeatureUnavailableModal.tsx'),
  'FeatureUnavailableModal'
);
const PwaInstallBanner = lazyWithRetry(
  () => import('./components/PwaInstallBanner.tsx'),
  'PwaInstallBanner',
  { optional: true }
);
const PwaManager = lazyWithRetry(
  () => import('./components/PwaManager.tsx'),
  'PwaManager',
  { optional: true }
);
function ViewLoadingFallback() {
  return <ViewCardSkeleton />;
}

const ENTERED_PLATFORM_STORAGE_KEY = 'krypton_entered';

function checkIsAdminPath(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.pathname.toLowerCase().startsWith('/admin');
}

function checkIsPubgPath(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.pathname.toLowerCase().startsWith('/pubg');
}

function checkIsStudioPath(): boolean {
  if (typeof window === 'undefined') return false;
  const p = window.location.pathname.toLowerCase();
  return p.startsWith('/studio') || p.startsWith('/names');
}

function checkIsLikesPath(): boolean {
  if (typeof window === 'undefined') return false;
  const p = window.location.pathname.toLowerCase();
  return p === '/likes' || p.startsWith('/likes/');
}

function checkIsDevelopersPath(): boolean {
  if (typeof window === 'undefined') return false;
  const p = window.location.pathname.toLowerCase();
  return p === '/developers' || p.startsWith('/developers/');
}

function shouldBypassWelcomeGate(): boolean {
  if (typeof window === 'undefined') return true;
  if (
    checkIsAdminPath() ||
    checkIsPubgPath() ||
    checkIsStudioPath() ||
    checkIsLikesPath() ||
    checkIsDevelopersPath()
  )
    return true;
  const params = new URLSearchParams(window.location.search);
  if (
    params.has('mode') ||
    params.has('authAction') ||
    params.has('action') ||
    params.has('uid')
  ) {
    return true;
  }
  try {
    return window.sessionStorage.getItem(ENTERED_PLATFORM_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

const SEO_METADATA_BY_LANG: Record<
  SupportedLanguage,
  Record<
    ActiveAppView,
    { title: string; description: string; canonicalPath: string }
  >
> = {
  ar: {
    home: {
      title: 'KRYPTON FF – Free Fire & PUBG Account Checker',
      description: 'منصة KRYPTON FF الاحترافية لفحص حسابات Free Fire وPUBG Mobile عبر UID، معرفة المستوى، الإعجابات، وتفاصيل الحساب بدقة عالية.',
      canonicalPath: '/',
    },
    checker: {
      title: 'KRYPTON FF – Free Fire & PUBG Account Checker',
      description: 'منصة KRYPTON FF الاحترافية لفحص حسابات Free Fire وPUBG Mobile عبر UID، معرفة المستوى، الإعجابات، وتفاصيل الحساب بدقة عالية.',
      canonicalPath: '/',
    },
    likes: {
      title: 'KRYPTON FF — خدمة زيادة إعجابات Free Fire',
      description: 'صفحة مستقلة لتنفيذ طلبات زيادة إعجابات Free Fire عبر مزوّد مفعّل من الإدارة.',
      canonicalPath: '/likes',
    },
    pubg: {
      title: 'KRYPTON FF — فحص حسابات ببجي موبايل PUBG ID والإحصائيات',
      description: 'أداة فحص حسابات ببجي موبايل المتقدمة عبر Player ID. استعرض الإحصائيات، الرتب، والموسم الحالي فورياً.',
      canonicalPath: '/pubg',
    },
    studio: {
      title: 'KRYPTON FF — استوديو بطاقات KRYPTON DNA وتصميم الأسماء',
      description: 'أنشئ بطاقات KRYPTON DNA الاحترافية لإحصائيات اللاعبين وصمم أسماء مزخرفة فريدة لفري فاير وببجي موبايل.',
      canonicalPath: '/studio',
    },
    developers: {
      title: 'KRYPTON FF — بوابة المطورين وواجهة KRYPTON API',
      description: 'أنشئ مفاتيح API خاصة بك، استعرض التوثيق والأمثلة الحية، راقب حدود الاستخدام، واختبر نقاط فحص Free Fire وPUBG.',
      canonicalPath: '/developers',
    },
    complaints: {
      title: 'KRYPTON FF — الشكاوى والدعم الفني',
      description: 'تواصل مع فريق دعم KRYPTON FF واحصل على المساعدة وحل المشكلات التقنية.',
      canonicalPath: '/',
    },
    account: {
      title: 'KRYPTON FF — إعدادات الحساب الشخصي',
      description: 'إدارة حسابك الشخصي، الجلسات، وتفضيلات منصة KRYPTON FF.',
      canonicalPath: '/',
    },
  },
  en: {
    home: {
      title: 'KRYPTON FF – Free Fire & PUBG Account Checker',
      description: 'Professional KRYPTON FF platform to check Free Fire account stats, player levels, likes, and region details via UID securely.',
      canonicalPath: '/',
    },
    checker: {
      title: 'KRYPTON FF – Free Fire & PUBG Account Checker',
      description: 'Professional KRYPTON FF platform to check Free Fire account stats, player levels, likes, and region details via UID securely.',
      canonicalPath: '/',
    },
    likes: {
      title: 'KRYPTON FF — Free Fire Likes Service',
      description: 'Standalone Free Fire Likes service connected directly to the active administrator-configured backend.',
      canonicalPath: '/likes',
    },
    pubg: {
      title: 'KRYPTON FF — PUBG Mobile Account ID Checker & Stats',
      description: 'Advanced PUBG Mobile account checker via Player ID. Instantly review player stats, tier rank, and career records.',
      canonicalPath: '/pubg',
    },
    studio: {
      title: 'KRYPTON FF — KRYPTON DNA Card Studio & Name Generator',
      description: 'Create professional KRYPTON DNA player stat cards and design unique stylish nicknames for Free Fire and PUBG Mobile.',
      canonicalPath: '/studio',
    },
    developers: {
      title: 'KRYPTON FF — Developer Portal & API Documentation',
      description: 'Create personal API keys, explore live endpoint documentation, track rate limits and request logs, and integrate Free Fire & PUBG lookup APIs.',
      canonicalPath: '/developers',
    },
    complaints: {
      title: 'KRYPTON FF — Support & Complaints',
      description: 'Contact KRYPTON FF support team for assistance and technical inquiries.',
      canonicalPath: '/',
    },
    account: {
      title: 'KRYPTON FF — Account Settings',
      description: 'Manage your KRYPTON FF account settings, profile preferences, and sessions.',
      canonicalPath: '/',
    },
  },
  fr: {
    home: {
      title: 'KRYPTON FF – Free Fire & PUBG Account Checker',
      description: 'Plateforme professionnelle KRYPTON FF pour vérifier les statistiques des comptes Free Fire, niveau et likes par UID.',
      canonicalPath: '/',
    },
    checker: {
      title: 'KRYPTON FF – Free Fire & PUBG Account Checker',
      description: 'Plateforme professionnelle KRYPTON FF pour vérifier les statistiques des comptes Free Fire, niveau et likes par UID.',
      canonicalPath: '/',
    },
    likes: {
      title: 'KRYPTON FF — Service de Likes Free Fire',
      description: 'Service indépendant de Likes Free Fire connecté au fournisseur actif configuré par l’administrateur.',
      canonicalPath: '/likes',
    },
    pubg: {
      title: 'KRYPTON FF — Vérificateur de Compte PUBG Mobile ID & Statistiques',
      description: 'Outil avancé de vérification des comptes PUBG Mobile par Player ID. Consultez instantanément les statistiques.',
      canonicalPath: '/pubg',
    },
    studio: {
      title: 'KRYPTON FF — Studio de Cartes KRYPTON DNA & Générateur de Noms',
      description: 'Créez des cartes de statistiques de joueurs KRYPTON DNA professionnelles et concevez des pseudos stylés.',
      canonicalPath: '/studio',
    },
    developers: {
      title: 'KRYPTON FF — Portail Développeurs & Documentation API',
      description: 'Créez vos clés API, consultez la documentation des endpoints, suivez vos quotas et testez les appels en direct.',
      canonicalPath: '/developers',
    },
    complaints: {
      title: 'KRYPTON FF — Support & Réclamations',
      description: 'Contactez le support technique KRYPTON FF pour toute assistance.',
      canonicalPath: '/',
    },
    account: {
      title: 'KRYPTON FF — Paramètres du Compte',
      description: 'Gérez vos paramètres de compte et préférences sur KRYPTON FF.',
      canonicalPath: '/',
    },
  },
};

function KryptonApp() {
  const { lang, setLang } = useI18n();

  const [vpnGate, setVpnGate] = useState<VpnGateState>({
    status: 'allowed',
    verified: false,
    trustLevel: 'unconfirmed',
  });
  const [pendingVpnWarning, setPendingVpnWarning] = useState<PendingVpnWarning | null>(null);
  const [ackingWarning, setAckingWarning] = useState(false);
  const [enteredPlatform, setEnteredPlatform] = useState<boolean>(() => shouldBypassWelcomeGate());
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() => checkIsAdminPath());
  const [activeView, setActiveView] = useState<ActiveAppView>(() =>
    checkIsPubgPath()
      ? 'pubg'
      : checkIsStudioPath()
      ? 'studio'
      : checkIsLikesPath()
      ? 'likes'
      : checkIsDevelopersPath()
      ? 'developers'
      : 'home'
  );

  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState<boolean>(false);
  const [authToken, setAuthToken] = useState<string | null>(() => getStoredAuthToken());
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<PublicAuthTab>('login');
  const [authModalNotice, setAuthModalNotice] = useState<string | null>(null);
  const [authDeepLink, setAuthDeepLink] = useState<AuthDeepLinkPayload | null>(null);

  const [publicConfig, setPublicConfig] = useState<PublicAppConfig | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem('krypton_offline_public_config_v1');
      if (!raw) return null;
      const parsed = JSON.parse(raw) as PublicAppConfig;
      // Never show maintenance mode from stale offline cache before live server confirms it
      return { ...parsed, maintenanceMode: false };
    } catch {
      return null;
    }
  });
  const [publicContent, setPublicContent] = useState<PublicContentPayload | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem('krypton_offline_public_content_v1');
      if (!raw) return null;
      const parsed = JSON.parse(raw) as PublicContentPayload;
      // Never show scheduled maintenance banner from stale localStorage cache
      return parsed.system
        ? {
            ...parsed,
            system: {
              ...parsed.system,
              maintenanceMode: false,
            },
          }
        : parsed;
    } catch {
      return null;
    }
  });
  const [configAttempted, setConfigAttempted] = useState<boolean>(false);
  const [liveConfigConfirmed, setLiveConfigConfirmed] = useState<boolean>(false);
  const [liveContentConfirmed, setLiveContentConfirmed] = useState<boolean>(false);
  const [checkingConnection, setCheckingConnection] = useState<boolean>(false);
  const { isOnline: serverOnline, checkNow: recheckConnectivity } = useServerConnectivity();
  const prevServerOnlineRef = useRef<boolean>(serverOnline);
  const [openOfflineAiSignal, setOpenOfflineAiSignal] = useState(0);
  const [aiChatReady, setAiChatReady] = useState(false);
  const [bg3dReady, setBg3dReady] = useState(false);
  const [pwaReady, setPwaReady] = useState(false);
  const [quickCheckUid, setQuickCheckUid] = useState<string | undefined>(() => {
    if (typeof window === 'undefined') return undefined;
    const rawUid = new URLSearchParams(window.location.search).get('uid')?.trim() || '';
    return /^\d{6,12}$/.test(rawUid) ? rawUid : undefined;
  });

  const [dnaModalState, setDnaModalState] = useState<{
    isOpen: boolean;
    game: GameType;
    profile: FreeFireAccountProfile | PubgAccountProfile | null;
    idempotencySeed: string;
  }>({
    isOpen: false,
    game: 'freefire',
    profile: null,
    idempotencySeed: '',
  });
  const [unavailableModal, setUnavailableModal] = useState<{
    open: boolean;
    title: string;
    message: string;
    featureLabel?: string;
  }>({
    open: false,
    title: 'غير متوفر حالياً',
    message: 'هذه الخدمة غير متوفرة حالياً، يرجى المحاولة لاحقاً.',
  });
  const [aiClientContext, setAiClientContext] = useState<AiClientContext>({
    page: checkIsAdminPath() ? 'admin' : checkIsPubgPath() ? 'pubg' : 'home',
  });
  const [foregroundPush, setForegroundPush] = useState<ForegroundPushMessage | null>(null);
  const authTokenRef = useRef<string | null>(authToken);
  const activeUserIdRef = useRef<string | null>(currentUser?.id ?? null);
  const bootstrapStartedRef = useRef(false);
  const configAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    authTokenRef.current = authToken;
  }, [authToken]);

  useEffect(() => {
    activeUserIdRef.current = currentUser?.id ?? null;
  }, [currentUser?.id]);

  useEffect(() => {
    setAiClientContext((prev) => ({
      ...prev,
      page: isAdminRoute ? 'admin' : activeView,
    }));
  }, [activeView, isAdminRoute]);

  useEffect(() => {
    const meta = SEO_METADATA_BY_LANG[lang]?.[activeView] || SEO_METADATA_BY_LANG.ar.home;
    document.title = meta.title;

    const descEl = document.querySelector('meta[name="description"]');
    if (descEl) descEl.setAttribute('content', meta.description);

    const ogTitleEl = document.querySelector('meta[property="og:title"]');
    if (ogTitleEl) ogTitleEl.setAttribute('content', meta.title);

    const ogDescEl = document.querySelector('meta[property="og:description"]');
    if (ogDescEl) ogDescEl.setAttribute('content', meta.description);

    const canonicalEl = document.querySelector('link[rel="canonical"]');
    if (canonicalEl) {
      canonicalEl.setAttribute('href', `https://krypton-ff.vercel.app${meta.canonicalPath}`);
    }
  }, [activeView, lang]);

  const visitBeaconSentRef = useRef(false);
  useEffect(() => {
    const cleanupCopyProtection = installCopyProtection();
    if (!visitBeaconSentRef.current) {
      visitBeaconSentRef.current = true;
      void fetch(apiUrl('/api/analytics/visit'), {
        method: 'POST',
        keepalive: true,
        credentials: 'include',
      }).catch(() => {});
    }
    return cleanupCopyProtection;
  }, []);

  // Initial pre-render VPN/Proxy/Tor & account-ban verification + global 403 listeners
  useEffect(() => {
    let active = true;
    void checkBackendVpnAccess({ authToken: authTokenRef.current }).then((result) => {
      if (!active) return;
      setVpnGate(result);
      if (result.vpnWarning) {
        setPendingVpnWarning(result.vpnWarning);
      }
    });
    const unsubscribeVpn = subscribeVpnBlocked((detail) => {
      if (!active) return;
      setVpnGate({
        status: 'blocked',
        verified: true,
        trustLevel: 'blocked',
        reason: detail.reason || 'VPN',
        detail: detail.detail,
        ipMasked: detail.ipMasked,
        vpnStrike: detail.vpnStrike || null,
      });
    });
    const unsubscribeBan = subscribeAccountBanned((detail) => {
      if (!active) return;
      clearStoredAuthToken();
      setAuthToken(null);
      setCurrentUser(null);
      setVpnGate({
        status: 'banned',
        banned: true,
        verified: true,
        trustLevel: 'blocked',
        banReason: detail.banReason || null,
        bannedAt: detail.bannedAt || null,
      });
    });
    return () => {
      active = false;
      unsubscribeVpn();
      unsubscribeBan();
    };
  }, []);

  // Re-verify unconfirmed connections in the background (never assume clean on upstream outage)
  useEffect(() => {
    if (vpnGate.status !== 'allowed' || vpnGate.trustLevel !== 'unconfirmed') return;
    if (vpnGate.reason === 'ALLOWED') return; // explicitly disabled by admin
    const delayMs = Math.min(Math.max(vpnGate.recheckAfterMs ?? 20_000, 10_000), 120_000);
    const timer = window.setTimeout(() => {
      void checkBackendVpnAccess({ fresh: true }).then((next) => {
        setVpnGate(next);
      });
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [vpnGate]);

  const handleRetryVpnCheck = useCallback(async (): Promise<boolean> => {
    const next = await checkBackendVpnAccess({ fresh: true, authToken: authTokenRef.current });
    setVpnGate(next);
    if (next.vpnWarning) {
      setPendingVpnWarning(next.vpnWarning);
    }
    return next.status === 'allowed';
  }, []);

  const handleAcknowledgeVpnWarning = useCallback(async () => {
    setAckingWarning(true);
    try {
      await fetch(apiUrl('/api/security/vpn-warning/ack'), {
        method: 'POST',
        credentials: 'include',
        headers: getAuthHeaders(authTokenRef.current),
      });
    } catch {
      // ignore transient error
    } finally {
      setAckingWarning(false);
      setPendingVpnWarning(null);
    }
  }, []);

  const handleDiagnosticChange = useCallback((ctx: Partial<AiClientContext>) => {
    setAiClientContext((prev) => ({
      ...prev,
      ...ctx,
    }));
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const adminPath = checkIsAdminPath();
      const pubgPath = checkIsPubgPath();
      const studioPath = checkIsStudioPath();
      const likesPath = checkIsLikesPath();
      const developersPath = checkIsDevelopersPath();
      setIsAdminRoute(adminPath);
      if (pubgPath) {
        setEnteredPlatform(true);
        if (
          publicConfig &&
          (publicConfig.featureFlags?.pubg_ui?.enabled === false ||
            publicConfig.pubgEnabled === false)
        ) {
          const f = publicConfig.featureFlags?.pubg_ui;
          setUnavailableModal({
            open: true,
            title: f?.alertTitle || 'غير متوفر حالياً',
            message: f?.alertMessage || 'هذه الخدمة غير متوفرة حالياً، يرجى المحاولة لاحقاً.',
            featureLabel: f?.label || 'واجهة PUBG',
          });
          setActiveView('home');
          try {
            window.history.replaceState(null, '', '/');
          } catch {
            // ignore
          }
          return;
        }
        setActiveView('pubg');
      } else if (likesPath) {
        setEnteredPlatform(true);
        setActiveView('likes');
      } else if (studioPath) {
        setEnteredPlatform(true);
        setActiveView('studio');
      } else if (developersPath) {
        setEnteredPlatform(true);
        setActiveView('developers');
      } else if (!adminPath) {
        setActiveView((prev) =>
          prev === 'pubg' || prev === 'studio' || prev === 'likes' || prev === 'developers'
            ? 'home'
            : prev
        );
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [publicConfig]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode');
    const oobCode = params.get('oobCode')?.trim() || '';
    const authAction = params.get('authAction');
    const legacyAction = params.get('action');
    const emailParam = params.get('email')?.trim() || '';
    const tokenParam = params.get('token')?.trim() || '';

    let nextDeepLink: AuthDeepLinkPayload | null = null;
    let nextTab: PublicAuthTab | null = null;

    if (mode === 'verifyEmail' && oobCode) {
      nextDeepLink = { action: 'firebase-verify', oobCode, email: emailParam };
      nextTab = 'verify';
    } else if (mode === 'resetPassword' && oobCode) {
      nextDeepLink = { action: 'firebase-reset', oobCode, email: emailParam };
      nextTab = 'forgot';
    } else if (authAction === 'verify-email') {
      nextDeepLink = { action: 'firebase-verify-continue', email: emailParam };
      nextTab = 'verify';
    } else if (legacyAction === 'reset-password' && emailParam && tokenParam) {
      nextDeepLink = { action: 'reset-password', email: emailParam, token: tokenParam };
      nextTab = 'forgot';
    }

    if (nextDeepLink && nextTab) {
      setEnteredPlatform(true);
      setAuthDeepLink(nextDeepLink);
      setAuthModalTab(nextTab);
      setAuthModalOpen(true);
      try {
        const cleanUrl = `${window.location.pathname}${window.location.hash || ''}`;
        window.history.replaceState(null, '', cleanUrl || '/');
      } catch {
        // ignore history error
      }
    }
  }, []);

  const handleEnterPlatform = useCallback(() => {
    try {
      window.sessionStorage.setItem(ENTERED_PLATFORM_STORAGE_KEY, '1');
    } catch {
      // ignore storage error
    }
    setEnteredPlatform(true);
  }, []);

  const loadConfigAndContent = useCallback(async (opts?: { force?: boolean }) => {
    configAbortRef.current?.abort();
    const controller = new AbortController();
    configAbortRef.current = controller;
    const forceRefresh = opts?.force === true;

    await Promise.allSettled([
      apiJsonCached<PublicAppConfig>('/api/config/public', 25_000, {
        signal: controller.signal,
        forceRefresh,
        cache: 'no-store',
        headers: getAuthHeaders(authTokenRef.current),
      }).then((cfg) => {
        if (!controller.signal.aborted && cfg && typeof cfg === 'object') {
          markServerOnline();
          setLiveConfigConfirmed(true);
          setPublicConfig(cfg);
          try {
            window.localStorage.setItem('krypton_offline_public_config_v1', JSON.stringify(cfg));
          } catch {
            // ignore storage errors
          }
        }
      }),
      apiJsonCached<PublicContentPayload>('/api/content/public', 25_000, {
        signal: controller.signal,
        forceRefresh,
        cache: 'no-store',
      }).then((data) => {
        if (!controller.signal.aborted && data) {
          setLiveContentConfirmed(true);
          setPublicContent(data);
          try {
            window.localStorage.setItem('krypton_offline_public_content_v1', JSON.stringify(data));
          } catch {
            // ignore storage errors
          }
        }
      }),
    ]);
    if (!controller.signal.aborted) {
      setConfigAttempted(true);
    }
  }, []);

  const hydrateSession = useCallback(
    async (explicitToken?: string | null) => {
      try {
        const headers = getAuthHeaders(
          explicitToken !== undefined ? explicitToken : authTokenRef.current
        );
        const meRes = await fetch(apiUrl('/api/auth/session'), {
          credentials: 'include',
          cache: 'no-store',
          headers,
        });
        markServerOnline();
        const meParsed = await readJsonSafe<{
          authenticated?: boolean;
          banned?: boolean;
          banReason?: string;
          bannedAt?: string | null;
          vpnStrikes?: number;
          clearToken?: boolean;
          user?: AuthUser | null;
        }>(meRes);

        if (meParsed.data?.banned) {
          setVpnGate({
            status: 'banned',
            verified: true,
            trustLevel: 'verified',
            banned: true,
            detail: meParsed.data.banReason,
            vpnStrike: {
              action: 'banned',
              banned: true,
              strikes: meParsed.data.vpnStrikes ?? 3,
              maxStrikes: 3,
              banReason: meParsed.data.banReason,
            },
          });
          setCurrentUser(null);
          return;
        }

        if (meParsed.ok && meParsed.data?.authenticated && meParsed.data?.user) {
          const user = meParsed.data.user;
          setCurrentUser(user);

          if (user.preferredLanguage && ['ar', 'en', 'fr'].includes(user.preferredLanguage)) {
            setLang(user.preferredLanguage);
          }

          if (user.role === 'admin') {
            invalidateApiCache('/api/config/public');
            void loadConfigAndContent({ force: true });
          }

          const noteRes = await fetch(apiUrl('/api/notifications/my'), {
            credentials: 'include',
            cache: 'no-store',
            headers,
          });
          const noteParsed = await readJsonSafe<{
            notifications?: UserNotification[];
            unreadCount?: number;
          }>(noteRes);
          if (noteParsed.ok && noteParsed.data) {
            const unread = noteParsed.data.unreadCount || 0;
            setUnreadNotifications(unread);
            setNotificationsCache(
              user.id,
              noteParsed.data.notifications || [],
              unread
            );
          }

          // Quietly pre-warm Complaints and DNA cards once on idle so first click is instant
          const warmUserId = user.id;
          activeUserIdRef.current = warmUserId;
          const warmTask = () => {
            if (activeUserIdRef.current !== warmUserId) return;
            void fetch(apiUrl('/api/complaints/my'), {
              credentials: 'include',
              cache: 'no-store',
              headers,
            })
              .then((r) => readJsonSafe<{ complaints?: Complaint[] }>(r))
              .then((p) => {
                if (
                  activeUserIdRef.current === warmUserId &&
                  p.ok &&
                  p.data &&
                  Array.isArray(p.data.complaints)
                ) {
                  setComplaintsCache(warmUserId, p.data.complaints);
                }
              })
              .catch(() => {});

            void fetch(apiUrl('/api/dna/cards'), {
              credentials: 'include',
              cache: 'no-store',
              headers,
            })
              .then((r) =>
                readJsonSafe<{
                  cards?: DnaCardRecord[];
                }>(r)
              )
              .then((p) => {
                if (activeUserIdRef.current === warmUserId && p.ok && p.data) {
                  setDnaCardsCache(
                    warmUserId,
                    Array.isArray(p.data.cards) ? p.data.cards : []
                  );
                }
              })
              .catch(() => {});
          };
          if (typeof window !== 'undefined') {
            const win = window as Window & {
              requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
            };
            if (typeof win.requestIdleCallback === 'function') {
              win.requestIdleCallback(warmTask, { timeout: 1800 });
            } else {
              window.setTimeout(warmTask, 350);
            }
          }
        } else if (
          meParsed.data?.clearToken ||
          meRes.status === 401 ||
          meRes.status === 403
        ) {
          clearStoredAuthToken();
          clearViewCache();
          if (authTokenRef.current !== null) {
            setAuthToken(null);
          }
          setCurrentUser(null);
        } else {
          setCurrentUser(null);
        }
      } catch {
        // ignore unauthenticated / offline bootstrap
      } finally {
        setAuthChecked(true);
      }
    },
    [setLang]
  );

  useEffect(() => {
    if (!enteredPlatform && openOfflineAiSignal === 0) return;
    if (aiChatReady) return;
    if (openOfflineAiSignal > 0) {
      setAiChatReady(true);
      return;
    }
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    let timer = 0;
    let idleId = 0;
    if (typeof win.requestIdleCallback === 'function') {
      idleId = win.requestIdleCallback(() => {
        timer = window.setTimeout(() => setAiChatReady(true), 600);
      }, { timeout: 2000 });
    } else {
      timer = window.setTimeout(() => setAiChatReady(true), 1200);
    }
    return () => {
      if (idleId && typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(idleId);
      }
      if (timer) window.clearTimeout(timer);
    };
  }, [aiChatReady, enteredPlatform, openOfflineAiSignal]);

  // Remove static #krypton-boot-poster once entered, routed to admin, or intercepted by VPN/ban gates
  useEffect(() => {
    if (
      enteredPlatform ||
      isAdminRoute ||
      vpnGate.status === 'banned' ||
      vpnGate.status === 'blocked'
    ) {
      document.getElementById('krypton-boot-poster')?.remove();
    }
  }, [enteredPlatform, isAdminRoute, vpnGate.status]);

  // Defer Three.js 3D background until after platform entry and browser idle (renders instant gradient on reduced motion)
  useEffect(() => {
    if (!enteredPlatform || bg3dReady || isAdminRoute) return;
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    let timer = 0;
    let idleId = 0;
    if (typeof win.requestIdleCallback === 'function') {
      idleId = win.requestIdleCallback(
        () => {
          setBg3dReady(true);
        },
        { timeout: 800 }
      );
    } else {
      timer = window.setTimeout(() => setBg3dReady(true), 300);
    }
    return () => {
      if (idleId && typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(idleId);
      }
      if (timer) window.clearTimeout(timer);
    };
  }, [bg3dReady, enteredPlatform, isAdminRoute]);

  // Defer PWA Service Worker manager outside critical entry bundle
  useEffect(() => {
    if (pwaReady) return;
    if (!enteredPlatform) {
      const fallbackTimer = window.setTimeout(() => setPwaReady(true), 4500);
      return () => window.clearTimeout(fallbackTimer);
    }
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    let idleId = 0;
    let timer = 0;
    if (typeof win.requestIdleCallback === 'function') {
      idleId = win.requestIdleCallback(() => setPwaReady(true), { timeout: 2000 });
    } else {
      timer = window.setTimeout(() => setPwaReady(true), 900);
    }
    return () => {
      if (idleId && typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(idleId);
      }
      if (timer) window.clearTimeout(timer);
    };
  }, [enteredPlatform, pwaReady]);

  useEffect(() => {
    if (bootstrapStartedRef.current) return;
    bootstrapStartedRef.current = true;
    void loadConfigAndContent();
    void hydrateSession();
    return () => {
      configAbortRef.current?.abort();
    };
  }, [loadConfigAndContent, hydrateSession]);

  // Listen to FCM foreground messages ONLY when user already granted permission (never auto-prompt)
  useEffect(() => {
    if (
      !currentUser ||
      typeof window === 'undefined' ||
      !('Notification' in window) ||
      Notification.permission !== 'granted'
    ) {
      return;
    }
    let active = true;
    let unsubscribeFn = () => {};
    let dismissTimer = 0;

    void subscribeForegroundPushMessages((msg) => {
      if (!active) return;
      setForegroundPush(msg);
      if (dismissTimer) window.clearTimeout(dismissTimer);
      dismissTimer = window.setTimeout(() => {
        if (active) setForegroundPush(null);
      }, 12_000);
    }).then((unsub) => {
      if (active) unsubscribeFn = unsub;
      else unsub();
    });

    return () => {
      active = false;
      if (dismissTimer) window.clearTimeout(dismissTimer);
      unsubscribeFn();
    };
  }, [currentUser]);

  // Keep feature flags synced on focus and automatically resync session/data when real connectivity returns
  useEffect(() => {
    if (typeof window === 'undefined' || isAdminRoute || vpnGate.status !== 'allowed') return;
    let lastRefreshAt = 0;
    const refreshFlags = () => {
      const now = Date.now();
      if (now - lastRefreshAt < 2500) return;
      lastRefreshAt = now;
      invalidateApiCache('/api/config/public');
      void loadConfigAndContent({ force: true });
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refreshFlags();
    };
    const onOnline = () => {
      lastRefreshAt = 0;
      refreshFlags();
      void hydrateSession();
    };
    window.addEventListener('focus', refreshFlags);
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', refreshFlags);
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [isAdminRoute, vpnGate.status, loadConfigAndContent, hydrateSession]);

  useEffect(() => {
    if (!prevServerOnlineRef.current && serverOnline && !isAdminRoute) {
      invalidateApiCache('/api/config/public');
      void loadConfigAndContent({ force: true });
      void hydrateSession();
    }
    prevServerOnlineRef.current = serverOnline;
  }, [serverOnline, isAdminRoute, loadConfigAndContent, hydrateSession]);

  useEffect(() => {
    if (!authChecked || !isAdminRoute) return;
    if (!currentUser || currentUser.role !== 'admin') {
      try {
        window.history.replaceState(null, '', '/');
      } catch {
        // ignore history error
      }
      setIsAdminRoute(false);
    }
  }, [authChecked, isAdminRoute, currentUser]);

  const openAdminDashboardRoute = () => {
    if (!currentUser || currentUser.role !== 'admin') return;
    try {
      window.history.pushState(null, '', '/admin');
    } catch {
      // ignore
    }
    setIsAdminRoute(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const exitAdminDashboardRoute = () => {
    try {
      window.history.pushState(null, '', '/');
    } catch {
      // ignore
    }
    setIsAdminRoute(false);
    setActiveView('home');
    void loadConfigAndContent({ force: true });
  };

  const scrollToElementById = (id: string, focusInput = false) => {
    window.setTimeout(() => {
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        if (focusInput && el instanceof HTMLInputElement) {
          el.focus({ preventScroll: true });
        }
      }
    }, 60);
  };

  const openFeatureDisabledModal = useCallback(
    (info?: { title?: string; message?: string; featureLabel?: string }) => {
      setUnavailableModal({
        open: true,
        title: info?.title || 'غير متوفر حالياً',
        message: info?.message || 'هذه الخدمة غير متوفرة حالياً، يرجى المحاولة لاحقاً.',
        featureLabel: info?.featureLabel,
      });
    },
    []
  );

  const isFeatureDisabled = useCallback(
    (featureId: string): boolean => !isFeatureActive(publicConfig, featureId),
    [publicConfig]
  );

  const getDisabledModalInfo = useCallback(
    (featureId: string, fallbackLabel: string) => {
      const flag = publicConfig?.featureFlags?.[featureId];
      return {
        title: flag?.alertTitle || 'غير متوفر حالياً',
        message: flag?.alertMessage || 'هذه الخدمة غير متوفرة حالياً، يرجى المحاولة لاحقاً.',
        featureLabel: flag?.label || fallbackLabel,
      };
    },
    [publicConfig]
  );

  const checkFeatureOrAlert = useCallback(
    (featureId: string): boolean => {
      if (currentUser?.role === 'admin' || !isFeatureDisabled(featureId)) return true;
      const fallbackLabels: Record<string, string> = {
        freefire_ui: 'واجهة Free Fire',
        freefire_checker: 'فحص حسابات Free Fire',
        freefire_likes: 'خدمة زيادة الإعجابات',
        pubg_ui: 'واجهة PUBG',
        pubg_checker: 'فحص حسابات PUBG',
        dna_card: 'بطاقة DNA',
        complaints: 'قسم الشكاوى والدعم',
      };
      openFeatureDisabledModal(
        getDisabledModalInfo(featureId, fallbackLabels[featureId] || 'الخدمة')
      );
      return false;
    },
    [currentUser?.role, isFeatureDisabled, getDisabledModalInfo, openFeatureDisabledModal]
  );

  useEffect(() => {
    if (!publicConfig || isAdminRoute || currentUser?.role === 'admin') return;
    if (
      activeView === 'checker' &&
      (isFeatureDisabled('freefire_ui') || isFeatureDisabled('freefire_checker'))
    ) {
      setActiveView('home');
      try {
        window.history.replaceState(null, '', '/');
      } catch {
        // ignore
      }
    } else if (
      activeView === 'likes' &&
      (isFeatureDisabled('freefire_ui') || isFeatureDisabled('freefire_likes'))
    ) {
      setActiveView('home');
      try {
        window.history.replaceState(null, '', '/');
      } catch {
        // ignore
      }
    } else if (
      activeView === 'pubg' &&
      (isFeatureDisabled('pubg_ui') || isFeatureDisabled('pubg_checker'))
    ) {
      setActiveView('home');
      try {
        window.history.replaceState(null, '', '/');
      } catch {
        // ignore
      }
    } else if (activeView === 'complaints' && isFeatureDisabled('complaints')) {
      setActiveView('home');
      try {
        window.history.replaceState(null, '', '/');
      } catch {
        // ignore
      }
    }
  }, [
    activeView,
    currentUser?.role,
    isAdminRoute,
    isFeatureDisabled,
    publicConfig,
  ]);

  const navigateView = (view: ActiveAppView) => {
    if (
      view === 'checker' &&
      (!checkFeatureOrAlert('freefire_ui') || !checkFeatureOrAlert('freefire_checker'))
    )
      return;
    if (
      view === 'likes' &&
      (!checkFeatureOrAlert('freefire_ui') || !checkFeatureOrAlert('freefire_likes'))
    )
      return;
    if (
      view === 'pubg' &&
      (!checkFeatureOrAlert('pubg_ui') || !checkFeatureOrAlert('pubg_checker'))
    )
      return;
    if (view === 'complaints' && !checkFeatureOrAlert('complaints')) return;

    setEnteredPlatform(true);
    setActiveView(view);
    try {
      const targetPath =
        view === 'studio'
          ? '/names'
          : view === 'pubg'
          ? '/pubg'
          : view === 'likes'
          ? '/likes'
          : view === 'developers'
          ? '/developers'
          : '/';
      if (window.location.pathname !== targetPath) {
        window.history.pushState(null, '', targetPath);
      }
    } catch {
      // ignore history error
    }

    if (view === 'checker') {
      scrollToElementById('ff-uid-input', true);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleOpenAuth = (tab: PublicAuthTab, notice?: string) => {
    setAuthModalNotice(notice || null);
    setAuthModalTab(tab);
    setAuthModalOpen(true);
  };

  const handleQuickCheckUid = (uid: string) => {
    if (!checkFeatureOrAlert('freefire_ui')) return;
    setQuickCheckUid(uid);
    navigateView('checker');
  };

  const openDnaCardModal = (
    game: GameType,
    profile: FreeFireAccountProfile | PubgAccountProfile
  ) => {
    if (!checkFeatureOrAlert('dna_card')) return;
    const seed =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    setDnaModalState({
      isOpen: true,
      game,
      profile,
      idempotencySeed: seed,
    });
  };

  const handleLogout = async () => {
    try {
      const tasks: Promise<unknown>[] = [
        fetch(apiUrl('/api/auth/logout'), {
          method: 'POST',
          credentials: 'include',
        }),
        Promise.all([
          import('firebase/auth'),
          import('./lib/firebase.ts'),
        ]).then(([{ signOut }, { auth }]) => signOut(auth)),
      ];
      await Promise.allSettled(tasks);
    } catch {
      // ignore
    }
    clearStoredAuthToken();
    clearViewCache();
    setCurrentUser(null);
    setAuthToken(null);
    setUnreadNotifications(0);
    setPendingVpnWarning(null);
    setAuthModalTab('login');
    invalidateApiCache('/api/config/public');
    void loadConfigAndContent({ force: true });
    void checkBackendVpnAccess({ fresh: true, authToken: null }).then((next) => {
      setVpnGate(next);
    });
    if (isAdminRoute) {
      exitAdminDashboardRoute();
    }
  };

  if (vpnGate.status === 'banned' || vpnGate.banned) {
    return (
      <Suspense fallback={<div className="min-h-dvh bg-[#080B16]" />}>
        <BannedScreen onLogout={() => void handleLogout()} />
      </Suspense>
    );
  }

  if (vpnGate.status === 'blocked') {
    return (
      <Suspense fallback={<div className="min-h-dvh bg-[#080B16]" />}>
        <VpnBlockedScreen
          reason={vpnGate.reason}
          detail={vpnGate.detail}
          ipMasked={vpnGate.ipMasked}
          vpnStrike={vpnGate.vpnStrike}
          onRetry={handleRetryVpnCheck}
        />
      </Suspense>
    );
  }

  if (isAdminRoute) {
    if (!authChecked) {
      return (
        <div className="min-h-dvh bg-[#080B16] text-[#F8FAFC] flex items-center justify-center gap-3 text-sm px-4">
          <Loader2 className="h-5 w-5 animate-spin text-[#00E5FF]" />
          <span>Verifying session...</span>
        </div>
      );
    }
    if (currentUser?.role === 'admin') {
      return (
        <ErrorBoundary>
          <Suspense
            fallback={
              <div className="min-h-dvh bg-[#080B16] text-[#F8FAFC] flex items-center justify-center gap-3 text-sm px-4">
                <Loader2 className="h-5 w-5 animate-spin text-[#00E5FF]" />
                <span>Loading Admin Dashboard...</span>
              </div>
            }
          >
            <AdminDashboardPage
              currentUser={currentUser}
              authToken={authToken}
              publicConfig={publicConfig}
              onBackToSite={exitAdminDashboardRoute}
              onLogout={() => void handleLogout()}
              onCatalogUpdated={async () => {
                invalidateApiCache('/api/content/public');
                invalidateApiCache('/api/config/public');
                invalidateApiCache('/api/avatars');
                await loadConfigAndContent({ force: true });
              }}
            />
          </Suspense>
        </ErrorBoundary>
      );
    }
  }

  const isAdmin = currentUser?.role === 'admin';
  const dnaEnabled = isFeatureVisibleToUser(publicConfig, 'dna_card', isAdmin);

  return (
    <div className="relative min-h-dvh w-full overflow-x-clip bg-[#080B16] text-[#F8FAFC]">
      {!enteredPlatform && <WelcomeGate onEnterPlatform={handleEnterPlatform} />}

      <div className="relative z-10 flex min-h-dvh w-full flex-col">
        {enteredPlatform && (
          <Suspense fallback={null}>
            <PwaInstallBanner />
          </Suspense>
        )}
        <Navbar
          activeView={activeView}
          currentUser={currentUser}
          unreadNotifications={unreadNotifications}
          publicConfig={publicConfig}
          onOpenAuth={(mode) => handleOpenAuth(mode)}
          onSelectView={navigateView}
          onOpenAdminDashboard={openAdminDashboardRoute}
        />

        {!serverOnline && (
          <div
            role="status"
            aria-live="polite"
            dir={lang === 'ar' ? 'rtl' : 'ltr'}
            className="border-b border-amber-400/35 bg-[#12101A]/95 px-3 sm:px-4 py-2.5 text-xs text-amber-100"
          >
            <div className="mx-auto max-w-7xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-start sm:items-center gap-2 min-w-0">
                <WifiOff className="h-4 w-4 shrink-0 text-amber-300 mt-0.5 sm:mt-0" />
                <div className="min-w-0 space-y-0.5">
                  <div className="font-bold text-amber-200">
                    {lang === 'ar'
                      ? 'أنت الآن في وضع عدم الاتصال (Offline)'
                      : lang === 'fr'
                      ? 'Vous êtes actuellement hors ligne'
                      : 'You are currently offline'}
                  </div>
                  <p className="text-[11px] text-amber-100/80 leading-relaxed">
                    {lang === 'ar'
                      ? 'متاح أوفلاين: التصفح، المساعد الذكي أوفلاين والألعاب (XO وRPS وتخمين الرقم). يتطلب إنترنت: تسجيل الدخول، فحص UID، الإعجابات، بطاقات DNA والشكاوى.'
                      : lang === 'fr'
                      ? 'Disponible hors ligne : navigation, assistant IA hors ligne & 4 jeux. Internet requis : connexion, vérification UID, Likes, cartes DNA et support.'
                      : 'Available offline: browsing, Offline AI Chat & 4 mini-games. Requires internet: sign-in, UID checking, Likes, DNA cards & support.'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setOpenOfflineAiSignal((n) => n + 1)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#00E5FF]/40 bg-[#00E5FF]/12 px-2.5 py-1.5 text-[11px] font-bold text-[#00E5FF] hover:bg-[#00E5FF]/20 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>
                    {lang === 'ar'
                      ? 'AI وألعاب أوفلاين'
                      : lang === 'fr'
                      ? 'IA & Jeux hors ligne'
                      : 'Offline AI & Games'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={checkingConnection}
                  onClick={async () => {
                    setCheckingConnection(true);
                    try {
                      const ok = await recheckConnectivity();
                      if (ok) {
                        invalidateApiCache('/api/config/public');
                        await loadConfigAndContent({ force: true });
                        await hydrateSession();
                      }
                    } finally {
                      setCheckingConnection(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25 disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${checkingConnection ? 'animate-spin' : ''}`} />
                  <span>
                    {lang === 'ar'
                      ? 'إعادة الفحص'
                      : lang === 'fr'
                      ? 'Réessayer'
                      : 'Retry'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}

        {serverOnline &&
          liveContentConfirmed &&
          publicContent?.system?.maintenanceMode === true &&
          (liveConfigConfirmed ? publicConfig?.maintenanceMode === true : true) && (
          <div className="border-b border-amber-400/35 bg-amber-500/10 px-4 py-2.5 text-center text-xs text-amber-200 flex items-center justify-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              {publicContent.system.maintenanceMessage ||
                'تعمل المنصة حالياً في وضع الصيانة المجدولة.'}
            </span>
          </div>
        )}

        <main className="flex-1 flex flex-col w-full min-w-0">
          <ErrorBoundary>
          {activeView === 'home' && (
            <>
              <HeroSection
                content={publicContent?.websiteContent}
                publicConfig={publicConfig}
                isAdmin={isAdmin}
                prioritizeHeroImage={enteredPlatform}
                onGoToChecker={() => navigateView('checker')}
                onGoToPubg={() => navigateView('pubg')}
                onGoToStudio={() => navigateView('studio')}
              />

              {enteredPlatform ? (
                <>
                  <Suspense fallback={<div className="min-h-[340px]" aria-hidden="true" />}>
                    <GameSelectionSection
                      publicConfig={publicConfig}
                      isAdmin={isAdmin}
                      onSelectFreeFire={() => navigateView('checker')}
                      onSelectPubg={() => navigateView('pubg')}
                    />
                  </Suspense>

                  <section className="relative z-10 py-3 sm:py-5">
                    <div className="mx-auto max-w-7xl px-4 sm:px-6">
                      <div className="rounded-2xl krypton-surface-elevated border border-[#00E5FF]/30 p-5 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-5">
                        <div className="space-y-2 max-w-2xl">
                          <p className="text-xs font-semibold tracking-wider uppercase text-[#00E5FF]">
                            KRYPTON STUDIO · {lang === 'ar' ? 'مجاني بدون تسجيل دخول' : lang === 'fr' ? 'Gratuit sans connexion' : 'Free · No Sign-In'}
                          </p>
                          <h2 className="font-display text-lg sm:text-2xl font-bold text-[#F8FAFC]">
                            {lang === 'ar'
                              ? 'مولّد الأسماء المزخرفة وبايو Free Fire الملوّن'
                              : lang === 'fr'
                              ? 'Studio Pseudos Unicode & Bios Free Fire Colorées'
                              : 'Name & Colorful Free Fire Bio Generator'}
                          </h2>
                          <p className="text-xs sm:text-sm text-[#94A3B8] leading-relaxed">
                            {lang === 'ar'
                              ? 'زخارف Unicode عربية وإنجليزية، محرر أكواد بايو ملونة مع فحص الصيغة ومعاينة فورية، ومكتبة بايوهات مباشرة من مصادر خارجية.'
                              : lang === 'fr'
                              ? 'Générez des pseudos Unicode uniques, éditez vos bios colorées avec vérification syntaxique et parcourez des bios externes.'
                              : 'Generate Arabic & English Unicode names, validate colorful Free Fire bio codes live, and browse external pro & clan bios.'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => navigateView('studio')}
                          className="krypton-btn-neon inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3.5 min-h-[48px] text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <span>
                            {lang === 'ar'
                              ? 'فتح KRYPTON STUDIO'
                              : lang === 'fr'
                              ? 'Ouvrir KRYPTON STUDIO'
                              : 'Open KRYPTON STUDIO'}
                          </span>
                        </button>
                      </div>
                    </div>
                  </section>

                  <Suspense fallback={<div className="min-h-[420px]" aria-hidden="true" />}>
                    <FeaturesAndFaqSection
                      showMainFeatures={true}
                      faqs={publicContent?.faqs}
                      publicConfig={publicConfig}
                      isAdmin={isAdmin}
                      onSelectView={navigateView}
                    />
                  </Suspense>
                </>
              ) : (
                <div className="min-h-[640px]" aria-hidden="true" />
              )}
            </>
          )}

          {activeView === 'checker' && (
            !publicConfig && !configAttempted ? (
              <ViewLoadingFallback />
            ) : !isAdmin &&
              (isFeatureDisabled('freefire_ui') || isFeatureDisabled('freefire_checker')) ? null : (
              <>
                <Suspense fallback={<ViewLoadingFallback />}>
                  <AccountCheckerSection
                    initialUid={quickCheckUid}
                    apiConfigured={publicConfig ? Boolean(publicConfig.freeFireApiConfigured) : true}
                    publicConfig={publicConfig}
                    currentUser={currentUser}
                    dnaEnabled={dnaEnabled}
                    onOpenDnaCard={(p) => openDnaCardModal('freefire', p)}
                    onRequireAuth={(mode, notice) => handleOpenAuth(mode, notice)}
                    onOpenLikesPage={() => navigateView('likes')}
                    onFeatureDisabled={openFeatureDisabledModal}
                    onDiagnosticChange={handleDiagnosticChange}
                  />
                </Suspense>

                <Suspense fallback={<div className="min-h-[200px]" aria-hidden="true" />}>
                  <FeaturesAndFaqSection
                    showMainFeatures={false}
                    faqs={publicContent?.faqs}
                    publicConfig={publicConfig}
                    isAdmin={isAdmin}
                    onSelectView={navigateView}
                  />
                </Suspense>
              </>
            )
          )}

          {activeView === 'pubg' && (
            !publicConfig && !configAttempted ? (
              <ViewLoadingFallback />
            ) : !isAdmin &&
              (isFeatureDisabled('pubg_ui') || isFeatureDisabled('pubg_checker')) ? null : (
              <>
                <Suspense fallback={<ViewLoadingFallback />}>
                  <PubgAccountCheckerPage
                    publicConfig={publicConfig}
                    currentUser={currentUser}
                    dnaEnabled={dnaEnabled}
                    onOpenDnaCard={(p) => openDnaCardModal('pubg', p)}
                    onRequireAuth={(mode, notice) => handleOpenAuth(mode, notice)}
                    onFeatureDisabled={openFeatureDisabledModal}
                    onBackToHome={() => navigateView('home')}
                  />
                </Suspense>

                <Suspense fallback={<div className="min-h-[200px]" aria-hidden="true" />}>
                  <FeaturesAndFaqSection
                    showMainFeatures={false}
                    faqs={publicContent?.faqs}
                    publicConfig={publicConfig}
                    isAdmin={isAdmin}
                    onSelectView={navigateView}
                  />
                </Suspense>
              </>
            )
          )}

          {activeView === 'studio' && (
            <Suspense fallback={<ViewLoadingFallback />}>
              <KryptonStudioPage onBackToHome={() => navigateView('home')} />
            </Suspense>
          )}

          {activeView === 'developers' && (
            <Suspense fallback={<ViewLoadingFallback />}>
              <DevelopersPage
                currentUser={currentUser}
                authToken={authToken}
                onRequireAuth={(mode, notice) => handleOpenAuth(mode, notice)}
                onBackToHome={() => navigateView('home')}
              />
            </Suspense>
          )}

          {activeView === 'likes' && (
            !publicConfig && !configAttempted ? (
              <ViewLoadingFallback />
            ) : !isAdmin &&
              (isFeatureDisabled('freefire_ui') || isFeatureDisabled('freefire_likes')) ? null : (
              <Suspense fallback={<ViewLoadingFallback />}>
                <LikesPage
                  publicConfig={publicConfig}
                  currentUser={currentUser}
                  onRequireAuth={(mode, notice) => handleOpenAuth(mode, notice)}
                  onBackToHome={() => navigateView('home')}
                />
              </Suspense>
            )
          )}

          {activeView === 'complaints' && (
            !publicConfig && !configAttempted ? (
              <ViewLoadingFallback />
            ) : !isAdmin && isFeatureDisabled('complaints') ? null : (
              <>
                <Suspense fallback={<ViewLoadingFallback />}>
                  <ComplaintsSection
                    currentUser={currentUser}
                    authToken={authToken}
                    onOpenAuth={(mode) => handleOpenAuth(mode)}
                    onNotificationsSynced={setUnreadNotifications}
                    onFeatureDisabled={openFeatureDisabledModal}
                  />
                </Suspense>
                <Suspense fallback={<div className="min-h-[200px]" aria-hidden="true" />}>
                  <FeaturesAndFaqSection
                    showMainFeatures={false}
                    faqs={publicContent?.faqs}
                    publicConfig={publicConfig}
                    isAdmin={isAdmin}
                    onSelectView={navigateView}
                  />
                </Suspense>
              </>
            )
          )}

          {activeView === 'account' && (
            <Suspense fallback={<ViewLoadingFallback />}>
              <AccountSettingsPage
                currentUser={currentUser}
                authToken={authToken}
                avatarPresets={publicContent?.avatarPresets}
                bannerPresets={publicContent?.bannerPresets}
                profileSettings={publicContent?.profileSettings}
                publicConfig={publicConfig}
                onBackToHome={() => navigateView('home')}
                onOpenAuth={(mode) => handleOpenAuth(mode)}
                onLogout={() => void handleLogout()}
                onUserUpdated={(updatedUser) => {
                  setCurrentUser(updatedUser);
                  if (
                    updatedUser.preferredLanguage &&
                    updatedUser.preferredLanguage !== lang
                  ) {
                    setLang(updatedUser.preferredLanguage);
                  }
                }}
                onQuickCheckUid={handleQuickCheckUid}
              />
            </Suspense>
          )}
          </ErrorBoundary>
        </main>
      </div>

      {pwaReady && (
        <Suspense fallback={null}>
          <PwaManager
            onOpenOfflineAi={() => setOpenOfflineAiSignal((n) => n + 1)}
          />
        </Suspense>
      )}

      {(aiChatReady || openOfflineAiSignal > 0) &&
        isFeatureVisibleToUser(publicConfig, 'ai_assistant', isAdmin) && (
        <Suspense fallback={null}>
          <KryptonAiChat
            authToken={authToken}
            aiConfigured={Boolean(publicConfig?.aiAssistantConfigured)}
            clientContext={aiClientContext}
            openSignal={openOfflineAiSignal}
            onGoToComplaints={() => navigateView('complaints')}
          />
        </Suspense>
      )}

      {dnaModalState.isOpen && (
        <Suspense fallback={null}>
          <KryptonDnaCardModal
            isOpen={dnaModalState.isOpen}
            onClose={() =>
              setDnaModalState((prev) => ({
                ...prev,
                isOpen: false,
              }))
            }
            game={dnaModalState.game}
            profile={dnaModalState.profile}
            user={currentUser}
            authToken={authToken}
            dnaEnabled={dnaEnabled}
            idempotencySeed={dnaModalState.idempotencySeed}
            onRequireAuth={() => {
              setDnaModalState((prev) => ({ ...prev, isOpen: false }));
              handleOpenAuth('login');
            }}
            lang={lang}
          />
        </Suspense>
      )}

      {authModalOpen && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70">
              <Loader2 className="h-6 w-6 animate-spin text-[#00E5FF]" />
            </div>
          }
        >
          <AuthModal
            open={authModalOpen}
            initialTab={authModalTab}
            initialNotice={authModalNotice}
            deepLink={authDeepLink}
            onDeepLinkConsumed={() => setAuthDeepLink(null)}
            publicConfig={publicConfig}
            verificationSettings={publicContent?.verification}
            currentUser={currentUser}
            authToken={authToken}
            onClose={() => {
              setAuthModalOpen(false);
              setAuthModalNotice(null);
            }}
            onAuthSuccess={(user, token) => {
              setCurrentUser(user);
              if (user.preferredLanguage) {
                setLang(user.preferredLanguage);
              }
              setAuthToken(token);
              if (token) {
                setStoredAuthToken(token);
              }
              void hydrateSession(token);
              void checkBackendVpnAccess({ fresh: true, authToken: token }).then((next) => {
                setVpnGate(next);
                if (next.vpnWarning) {
                  setPendingVpnWarning(next.vpnWarning);
                }
              });
            }}
            onLogout={() => void handleLogout()}
            onQuickCheckUid={handleQuickCheckUid}
            onOpenComplaints={() => navigateView('complaints')}
            onOpenAdminDashboard={openAdminDashboardRoute}
            onOpenSettings={() => navigateView('account')}
          />
        </Suspense>
      )}

      {unavailableModal.open && (
        <Suspense fallback={null}>
          <FeatureUnavailableModal
            open={unavailableModal.open}
            title={unavailableModal.title}
            message={unavailableModal.message}
            featureLabel={unavailableModal.featureLabel}
            onClose={() => setUnavailableModal((prev) => ({ ...prev, open: false }))}
          />
        </Suspense>
      )}

      {pendingVpnWarning && (
        <div
          role="alertdialog"
          aria-modal="true"
          dir="rtl"
          className="fixed inset-0 z-[950] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-2xl border border-red-500/50 bg-[#0E1326] p-6 text-center shadow-[0_24px_64px_-16px_rgba(0,0,0,0.9)] space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-red-500/50 bg-red-500/15 text-red-400">
              <AlertTriangle className="h-7 w-7" />
            </div>
            <h2 className="font-display text-lg font-extrabold text-red-300">
              تحذير أمني هام
            </h2>
            <p className="text-sm text-[#E2E8F0] leading-relaxed">
              تم رصد استخدام اتصال VPN أو Proxy على حسابك للمرة رقم{' '}
              <span className="font-mono-tabular font-bold text-red-300">
                {pendingVpnWarning.strikes}
              </span>{' '}
              من{' '}
              <span className="font-mono-tabular font-bold text-white">
                {pendingVpnWarning.maxStrikes}
              </span>
              . عند تكرار ذلك في المحاولة القادمة سيتم حظر حسابك تلقائياً.
            </p>
            <button
              type="button"
              disabled={ackingWarning}
              onClick={() => void handleAcknowledgeVpnWarning()}
              className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-[#FF3D9A] to-[#9333EA] px-5 text-sm font-bold text-white hover:brightness-110 disabled:opacity-60 cursor-pointer"
            >
              {ackingWarning ? 'جاري التأكيد...' : 'فهمت التحذير، المتابعة'}
            </button>
          </div>
        </div>
      )}
      {foregroundPush && (
        <div
          role="status"
          dir="rtl"
          className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:w-96 z-[920] rounded-2xl border border-orange-500/45 bg-[#0E1326]/95 p-4 shadow-[0_20px_50px_rgba(0,0,0,0.85)] backdrop-blur-md space-y-2"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-orange-500/20 text-orange-400">
                <Bell className="h-4 w-4" />
              </span>
              <span className="text-xs font-extrabold text-white truncate">
                {foregroundPush.title}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setForegroundPush(null)}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[#94A3B8] hover:text-white cursor-pointer"
              aria-label="Close notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          {foregroundPush.body && (
            <p className="text-xs text-[#CBD5E1] leading-relaxed">{foregroundPush.body}</p>
          )}
          {foregroundPush.imageUrl && foregroundPush.imageUrl.startsWith('https://') && (
            <img
              src={foregroundPush.imageUrl}
              alt=""
              className="w-full h-28 rounded-xl object-cover border border-white/10"
            />
          )}
          {foregroundPush.clickUrl && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => {
                  const target = foregroundPush.clickUrl || '/';
                  setForegroundPush(null);
                  if (target.startsWith('/') || target.startsWith('https://')) {
                    window.location.assign(target);
                  }
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-orange-500/20 border border-orange-400/35 px-3 py-1 text-[11px] font-bold text-orange-200 hover:bg-orange-500/30 cursor-pointer"
              >
                فتح الرابط
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <KryptonApp />
    </I18nProvider>
  );
}
