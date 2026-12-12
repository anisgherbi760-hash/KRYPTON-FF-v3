import {
  AlertTriangle,
  CreditCard,
  Gem,
  Image,
  Loader2,
  MessageSquare,
  Search,
} from 'lucide-react';
import { signOut } from 'firebase/auth';
import { useCallback, useEffect, useState } from 'react';
import { AccountCheckerSection } from './components/AccountCheckerSection.tsx';
import { AccountSettingsPage } from './components/AccountSettingsPage.tsx';
import { AdminDashboardPage } from './components/AdminDashboardPage.tsx';
import {
  AuthModal,
  type AuthDeepLinkPayload,
  type PublicAuthTab,
} from './components/AuthModal.tsx';
import { ComplaintsSection } from './components/ComplaintsSection.tsx';
import { DiamondTopUpSection } from './components/DiamondTopUpSection.tsx';
import { DnaBackground3D } from './components/DnaBackground3D.tsx';
import { FeaturesAndFaqSection } from './components/FeaturesAndFaqSection.tsx';
import { FreeFireGallerySection } from './components/FreeFireGallerySection.tsx';
import { HeroSection } from './components/HeroSection.tsx';
import { KryptonAiChat } from './components/KryptonAiChat.tsx';
import { Navbar, type ActiveAppView } from './components/Navbar.tsx';
import { PaymentSection } from './components/PaymentSection.tsx';
import { PwaInstallBanner } from './components/PwaInstallBanner.tsx';
import { WelcomeGate } from './components/WelcomeGate.tsx';
import {
  apiJson,
  apiUrl,
  clearStoredAuthToken,
  getAuthHeaders,
  getStoredAuthToken,
  readJsonSafe,
  setStoredAuthToken,
} from './lib/api.ts';
import { auth } from './lib/firebase.ts';
import { I18nProvider, useI18n, getExplicitStoredTheme } from './lib/i18n.ts';
import type {
  AuthUser,
  DiamondPackage,
  DiamondPackagesResponse,
  PublicAppConfig,
  PublicContentPayload,
  ServerRegion,
} from './types/krypton.ts';

const FALLBACK_DIAMOND_PACKAGES: DiamondPackage[] = [
  {
    id: 'ff-100',
    name: '100 Diamonds',
    category: 'diamonds',
    diamonds: 100,
    bonusDiamonds: 0,
    priceDzd: 270,
    popular: true,
    deliveryEta: 'Manual Verification (5–15 min)',
    active: true,
  },
  {
    id: 'ff-310',
    name: '310 + 31 Diamonds',
    category: 'diamonds',
    diamonds: 310,
    bonusDiamonds: 31,
    priceDzd: 790,
    deliveryEta: 'Manual Verification (5–15 min)',
    active: true,
  },
  {
    id: 'ff-520',
    name: '520 + 52 Diamonds',
    category: 'diamonds',
    diamonds: 520,
    bonusDiamonds: 52,
    priceDzd: 1290,
    popular: true,
    deliveryEta: 'Manual Verification (5–15 min)',
    active: true,
  },
  {
    id: 'ff-1060',
    name: '1,060 + 106 Diamonds',
    category: 'diamonds',
    diamonds: 1060,
    bonusDiamonds: 106,
    priceDzd: 2490,
    deliveryEta: 'Manual Verification (5–20 min)',
    active: true,
  },
  {
    id: 'ff-2180',
    name: '2,180 + 218 Diamonds',
    category: 'diamonds',
    diamonds: 2180,
    bonusDiamonds: 218,
    priceDzd: 4890,
    deliveryEta: 'Manual Verification (5–20 min)',
    active: true,
  },
  {
    id: 'ff-5600',
    name: '5,600 + 560 Diamonds',
    category: 'diamonds',
    diamonds: 5600,
    bonusDiamonds: 560,
    priceDzd: 11900,
    deliveryEta: 'Manual Verification (10–30 min)',
    active: true,
  },
  {
    id: 'ff-weekly',
    name: 'Weekly Membership',
    category: 'membership',
    diamonds: 450,
    bonusDiamonds: 0,
    priceDzd: 430,
    deliveryEta: 'Manual Verification (5–15 min)',
    active: true,
  },
  {
    id: 'ff-monthly',
    name: 'Monthly Membership',
    category: 'membership',
    diamonds: 2600,
    bonusDiamonds: 0,
    priceDzd: 2050,
    deliveryEta: 'Manual Verification (5–20 min)',
    active: true,
  },
  {
    id: 'ff-booyah',
    name: 'Booyah Pass Card',
    category: 'pass',
    diamonds: 500,
    bonusDiamonds: 0,
    priceDzd: 1090,
    deliveryEta: 'Manual Verification (5–15 min)',
    active: true,
  },
];

const SERVICE_CARDS: {
  view: ActiveAppView;
  code: string;
  title: string;
  desc: string;
  icon: typeof Search;
  accent: string;
}[] = [
  {
    view: 'checker',
    code: '01 · UID CHECKER',
    title: 'فحص حسابات Free Fire',
    desc: 'فحص مباشر وموثوق لمعرف اللاعب UID عبر API خارجي حقيقي دون أي بيانات وهمية.',
    icon: Search,
    accent: 'text-[#18B982]',
  },
  {
    view: 'topup',
    code: '02 · DZD PACKS',
    title: 'شحن جواهر Free Fire',
    desc: 'باقات مخصصة حصراً لـ Free Fire بالدينار الجزائري، تبدأ من 100 جوهرة = 270 DZD.',
    icon: Gem,
    accent: 'text-[#22D3EE]',
  },
  {
    view: 'payment',
    code: '03 · FLEXY OOREDOO',
    title: 'الدفع عبر Flexy Ooredoo',
    desc: 'تعليمات التحويل، رفع الإثبات، وتتبع حالة الطلب حتى التأكيد اليدوي من المدير.',
    icon: CreditCard,
    accent: 'text-[#9333EA]',
  },
  {
    view: 'gallery',
    code: '04 · GALLERY',
    title: 'معرض بنرات Free Fire',
    desc: 'صور وشخصيات وبنرات Free Fire الأصلية والمرخصة فقط بجودة عالية.',
    icon: Image,
    accent: 'text-[#18B982]',
  },
  {
    view: 'complaints',
    code: '05 · COMPLAINTS',
    title: 'الشكاوى والإشعارات',
    desc: 'تقديم شكوى برقم متابعة CMP، رد استلام تلقائي، وإشعارات عند رد الإدارة.',
    icon: MessageSquare,
    accent: 'text-[#22D3EE]',
  },
];

function checkIsAdminPath(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.pathname.toLowerCase().startsWith('/admin');
}

function KryptonApp() {
  const { lang, setLang, theme, setTheme } = useI18n();

  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() =>
    checkIsAdminPath()
  );
  const [enteredPlatform, setEnteredPlatform] = useState<boolean>(() => {
    if (checkIsAdminPath()) return true;
    try {
      return window.sessionStorage.getItem('krypton_entered') === '1';
    } catch {
      return false;
    }
  });
  const [activeView, setActiveView] = useState<ActiveAppView>('home');

  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState<boolean>(false);
  const [authToken, setAuthToken] = useState<string | null>(() =>
    getStoredAuthToken()
  );
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<PublicAuthTab>('login');
  const [authDeepLink, setAuthDeepLink] = useState<AuthDeepLinkPayload | null>(
    null
  );

  const [publicConfig, setPublicConfig] = useState<PublicAppConfig | null>(null);
  const [publicContent, setPublicContent] =
    useState<PublicContentPayload | null>(null);
  const [packages, setPackages] = useState<DiamondPackage[]>(
    FALLBACK_DIAMOND_PACKAGES
  );
  const [packagesLoading, setPackagesLoading] = useState<boolean>(true);
  const [packagesError, setPackagesError] = useState<string | null>(null);
  const [selectedPkgId, setSelectedPkgId] = useState<string>('ff-100');

  const [checkerUidOverride, setCheckerUidOverride] = useState<
    string | undefined
  >(undefined);
  const [paymentPrefill, setPaymentPrefill] = useState<{
    uid?: string;
    region?: ServerRegion;
    nickname?: string;
  }>({});

  useEffect(() => {
    const onPopState = () => {
      setIsAdminRoute(checkIsAdminPath());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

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
      nextDeepLink = {
        action: 'firebase-verify',
        oobCode,
        email: emailParam,
      };
      nextTab = 'verify';
    } else if (mode === 'resetPassword' && oobCode) {
      nextDeepLink = {
        action: 'firebase-reset',
        oobCode,
        email: emailParam,
      };
      nextTab = 'forgot';
    } else if (authAction === 'verify-email') {
      nextDeepLink = {
        action: 'firebase-verify-continue',
        email: emailParam,
      };
      nextTab = 'verify';
    } else if (legacyAction === 'reset-password' && emailParam && tokenParam) {
      nextDeepLink = {
        action: 'reset-password',
        email: emailParam,
        token: tokenParam,
      };
      nextTab = 'forgot';
    }

    if (nextDeepLink && nextTab) {
      setAuthDeepLink(nextDeepLink);
      setAuthModalTab(nextTab);
      setAuthModalOpen(true);
      setEnteredPlatform(true);
      try {
        window.sessionStorage.setItem('krypton_entered', '1');
        const cleanUrl = `${window.location.pathname}${window.location.hash || ''}`;
        window.history.replaceState(null, '', cleanUrl || '/');
      } catch {
        // ignore history error
      }
    }
  }, []);

  const loadCatalogAndConfig = useCallback(async () => {
    setPackagesLoading(true);
    setPackagesError(null);

    apiJson<PublicAppConfig>('/api/config/public')
      .then((cfg) => {
        if (cfg && typeof cfg === 'object') {
          setPublicConfig(cfg);
        }
      })
      .catch(async () => {
        try {
          const res = await fetch(apiUrl('/api/config/public'));
          const parsed = await readJsonSafe<PublicAppConfig>(res);
          if (parsed.ok && parsed.data) {
            setPublicConfig(parsed.data);
          }
        } catch {
          // ignore
        }
      });

    fetch(apiUrl('/api/content/public'))
      .then((res) => readJsonSafe<PublicContentPayload>(res))
      .then((parsed) => {
        if (parsed.ok && parsed.data) {
          setPublicContent(parsed.data);
        }
      })
      .catch(() => {});

    try {
      const pkgRes = await fetch(apiUrl('/api/packages'));
      const pkgParsed = await readJsonSafe<
        Partial<DiamondPackagesResponse> & { packages?: DiamondPackage[] }
      >(pkgRes);

      if (
        pkgParsed.ok &&
        pkgParsed.data?.packages &&
        pkgParsed.data.packages.length > 0
      ) {
        setPackages(pkgParsed.data.packages);
        setPackagesError(null);
      } else {
        setPackages((prev) =>
          prev.length > 0 ? prev : FALLBACK_DIAMOND_PACKAGES
        );
        setPackagesError(
          pkgParsed.error ||
            'تعذّر تحديث الباقات من الخادم، يتم عرض الباقات الافتراضية مؤقتاً.'
        );
      }
    } catch {
      setPackages((prev) =>
        prev.length > 0 ? prev : FALLBACK_DIAMOND_PACKAGES
      );
      setPackagesError(
        'تعذّر الاتصال بالخادم لتحديث الأسعار، يتم عرض باقات Free Fire الافتراضية.'
      );
    } finally {
      setPackagesLoading(false);
    }
  }, []);

  const hydrateSession = useCallback(
    async (explicitToken?: string | null) => {
      try {
        const headers = getAuthHeaders(explicitToken ?? authToken);
        const meRes = await fetch(apiUrl('/api/auth/me'), {
          credentials: 'include',
          headers,
        });
        const meParsed = await readJsonSafe<{ user?: AuthUser }>(meRes);
        if (meParsed.ok && meParsed.data?.user) {
          const user = meParsed.data.user;
          setCurrentUser(user);

          // Sync preferred user language if present
          if (user.preferredLanguage && ['ar', 'en', 'fr'].includes(user.preferredLanguage)) {
            setLang(user.preferredLanguage);
          }

          // User's active choice is the single source of truth for theme
          const explicitLocalTheme = getExplicitStoredTheme();
          if (explicitLocalTheme) {
            // Keep the user's explicit local choice (e.g. Light mode)
            setTheme(explicitLocalTheme);
            // If the server record does not match the active choice, update server in background
            if (user.preferredTheme !== explicitLocalTheme) {
              void fetch(apiUrl('/api/user/profile'), {
                method: 'PUT',
                credentials: 'include',
                headers: {
                  'Content-Type': 'application/json',
                  ...headers,
                },
                body: JSON.stringify({ preferredTheme: explicitLocalTheme }),
              }).catch(() => {});
            }
          } else if (user.preferredTheme && ['dark', 'light'].includes(user.preferredTheme)) {
            // No explicit local choice on this device yet, adopt the user's account preference
            setTheme(user.preferredTheme);
          }

          const noteRes = await fetch(apiUrl('/api/notifications/my'), {
            credentials: 'include',
            headers,
          });
          const noteParsed = await readJsonSafe<{ unreadCount?: number }>(
            noteRes
          );
          if (noteParsed.ok && noteParsed.data) {
            setUnreadNotifications(noteParsed.data.unreadCount || 0);
          }
        } else if (meRes.status === 401 || meRes.status === 403) {
          clearStoredAuthToken();
          setAuthToken(null);
          setCurrentUser(null);
        }
      } catch {
        // ignore unauthenticated / offline bootstrap
      } finally {
        setAuthChecked(true);
      }
    },
    [authToken, setLang, setTheme]
  );

  useEffect(() => {
    void loadCatalogAndConfig();
    void hydrateSession();
  }, [loadCatalogAndConfig, hydrateSession]);

  // Enforce private /admin route protection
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
  };

  const handleEnterPlatform = () => {
    try {
      window.sessionStorage.setItem('krypton_entered', '1');
    } catch {
      // ignore storage restriction
    }
    setEnteredPlatform(true);
    setActiveView('home');
  };

  const navigateView = (view: ActiveAppView) => {
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenAuth = (tab: PublicAuthTab) => {
    setAuthModalTab(tab);
    setAuthModalOpen(true);
  };

  const handleTopUpWithAccount = (
    uid: string,
    region: ServerRegion,
    nickname: string
  ) => {
    setPaymentPrefill({ uid, region, nickname });
    navigateView('topup');
  };

  const handleQuickCheckUid = (uid: string) => {
    setCheckerUidOverride(uid);
    navigateView('checker');
  };

  const handleLogout = async () => {
    try {
      await Promise.allSettled([
        signOut(auth),
        fetch(apiUrl('/api/auth/logout'), {
          method: 'POST',
          credentials: 'include',
        }),
      ]);
    } catch {
      // ignore
    }
    clearStoredAuthToken();
    setCurrentUser(null);
    setAuthToken(null);
    setUnreadNotifications(0);
    setAuthModalTab('login');
    if (isAdminRoute) {
      exitAdminDashboardRoute();
    }
  };

  // Show loading guard while resolving admin session on direct /admin navigation
  if (isAdminRoute) {
    if (!authChecked) {
      return (
        <div className="min-h-dvh bg-[#090D12] text-[#F8FAFC] flex items-center justify-center gap-3 text-sm px-4">
          <Loader2 className="h-5 w-5 animate-spin text-[#18B982]" />
          <span>Verifying session...</span>
        </div>
      );
    }
    if (currentUser?.role === 'admin') {
      return (
        <AdminDashboardPage
          currentUser={currentUser}
          authToken={authToken}
          publicConfig={publicConfig}
          onBackToSite={exitAdminDashboardRoute}
          onLogout={() => void handleLogout()}
          onCatalogUpdated={() => void loadCatalogAndConfig()}
        />
      );
    }
  }

  if (!enteredPlatform) {
    return <WelcomeGate onEnterPlatform={handleEnterPlatform} />;
  }

  const selectedPackage =
    packages.find((p) => p.id === selectedPkgId) || packages[0];

  return (
    <div className={`relative min-h-dvh w-full overflow-x-clip transition-colors duration-200 ${theme === 'light' ? 'bg-[#F8FAFC]/50 text-[#0F172A]' : 'bg-[#090D12] text-[#F8FAFC]'}`}>
      {/* 3D Animated Background: Stays 100% active and unpaused in both Dark and Light themes */}
      <DnaBackground3D />

      <div className="relative z-10 flex min-h-dvh w-full flex-col">
        <PwaInstallBanner />
        <Navbar
          activeView={activeView}
          currentUser={currentUser}
          unreadNotifications={unreadNotifications}
          onOpenAuth={(mode) => handleOpenAuth(mode)}
          onSelectView={navigateView}
          onOpenAdminDashboard={openAdminDashboardRoute}
        />

        {publicContent?.system?.maintenanceMode && (
          <div className="border-b border-amber-400/35 bg-amber-500/10 px-4 py-2.5 text-center text-xs text-amber-200 flex items-center justify-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              {publicContent.system.maintenanceMessage ||
                'تعمل المنصة حالياً في وضع الصيانة المجدولة.'}
            </span>
          </div>
        )}

        <main className="flex-1 flex flex-col">
          {activeView === 'home' && (
            <>
              <HeroSection
                content={publicContent?.websiteContent}
                onGoToChecker={() => navigateView('checker')}
                onGoToTopUp={() => navigateView('topup')}
              />

              <section className="relative z-10 py-6">
                <div className="mx-auto max-w-7xl px-4 sm:px-6">
                  <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
                    {SERVICE_CARDS.map((card) => {
                      const Icon = card.icon;
                      return (
                        <button
                          key={card.view}
                          type="button"
                          onClick={() => navigateView(card.view)}
                          className="min-w-0 text-right rounded-2xl krypton-surface p-4 sm:p-5 hover:border-[#18B982]/60 transition-colors flex flex-col justify-between gap-4 cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <Icon className={`h-5 w-5 ${card.accent}`} />
                            <span className="text-[11px] font-mono-tabular text-[#94A3B8]">
                              {card.code}
                            </span>
                          </div>
                          <div className="space-y-1">
                            <div className="font-display text-sm font-bold text-[#F8FAFC]">
                              {card.title}
                            </div>
                            <p className="text-xs leading-relaxed text-[#94A3B8]">
                              {card.desc}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>

              <DiamondTopUpSection
                packages={packages}
                loading={packagesLoading}
                error={packagesError}
                onRetry={loadCatalogAndConfig}
                selectedPkgId={selectedPkgId}
                onSelectPackage={(pkg) => setSelectedPkgId(pkg.id)}
                onProceedToPayment={(pkg) => {
                  setSelectedPkgId(pkg.id);
                  navigateView('payment');
                }}
              />

              <FeaturesAndFaqSection
                showMainFeatures
                faqs={publicContent?.faqs}
                onSelectView={navigateView}
              />
            </>
          )}

          {activeView === 'checker' && (
            <>
              <AccountCheckerSection
                initialUid={checkerUidOverride}
                apiConfigured={Boolean(publicConfig?.freeFireApiConfigured)}
                publicConfig={publicConfig}
                onTopUpWithAccount={handleTopUpWithAccount}
              />
              <FeaturesAndFaqSection
                showMainFeatures={false}
                faqs={publicContent?.faqs}
                onSelectView={navigateView}
              />
            </>
          )}

          {activeView === 'topup' && (
            <>
              <DiamondTopUpSection
                packages={packages}
                loading={packagesLoading}
                error={packagesError}
                onRetry={loadCatalogAndConfig}
                selectedPkgId={selectedPkgId}
                onSelectPackage={(pkg) => setSelectedPkgId(pkg.id)}
                onProceedToPayment={(pkg) => {
                  setSelectedPkgId(pkg.id);
                  navigateView('payment');
                }}
              />
              <FeaturesAndFaqSection
                showMainFeatures={false}
                faqs={publicContent?.faqs}
                onSelectView={navigateView}
              />
            </>
          )}

          {activeView === 'payment' && (
            <>
              <PaymentSection
                authToken={authToken}
                publicConfig={publicConfig}
                selectedPackage={selectedPackage}
                flexyOoredooNumber={
                  publicConfig?.flexyOoredooNumber?.trim() ||
                  (import.meta.env.VITE_FLEXY_OOREDOO_NUMBER as string | undefined)?.trim() ||
                  ''
                }
                prefilledUid={paymentPrefill.uid}
                prefilledRegion={paymentPrefill.region}
                prefilledNickname={paymentPrefill.nickname}
              />
              <FeaturesAndFaqSection
                showMainFeatures={false}
                faqs={publicContent?.faqs}
                onSelectView={navigateView}
              />
            </>
          )}

          {activeView === 'gallery' && (
            <>
              <FreeFireGallerySection items={publicContent?.gallery} />
              <FeaturesAndFaqSection
                showMainFeatures={false}
                faqs={publicContent?.faqs}
                onSelectView={navigateView}
              />
            </>
          )}

          {activeView === 'complaints' && (
            <>
              <ComplaintsSection
                currentUser={currentUser}
                authToken={authToken}
                onOpenAuth={(mode) => handleOpenAuth(mode)}
                onNotificationsSynced={setUnreadNotifications}
              />
              <FeaturesAndFaqSection
                showMainFeatures={false}
                faqs={publicContent?.faqs}
                onSelectView={navigateView}
              />
            </>
          )}

          {/* Dedicated Full Page Account & Settings */}
          {activeView === 'account' && (
            <AccountSettingsPage
              currentUser={currentUser}
              authToken={authToken}
              avatarPresets={publicContent?.avatarPresets}
              onBackToHome={() => navigateView('home')}
              onOpenAuth={(mode) => handleOpenAuth(mode)}
              onLogout={() => void handleLogout()}
              onUserUpdated={(updatedUser) => {
                setCurrentUser(updatedUser);
                if (updatedUser.preferredLanguage) {
                  setLang(updatedUser.preferredLanguage);
                }
                if (updatedUser.preferredTheme) {
                  setTheme(updatedUser.preferredTheme);
                }
              }}
              onQuickCheckUid={handleQuickCheckUid}
            />
          )}
        </main>
      </div>

      <KryptonAiChat
        authToken={authToken}
        aiConfigured={Boolean(publicConfig?.aiAssistantConfigured)}
        onGoToComplaints={() => navigateView('complaints')}
      />

      <AuthModal
        open={authModalOpen}
        initialTab={authModalTab}
        deepLink={authDeepLink}
        onDeepLinkConsumed={() => setAuthDeepLink(null)}
        publicConfig={publicConfig}
        verificationSettings={publicContent?.verification}
        currentUser={currentUser}
        authToken={authToken}
        onClose={() => setAuthModalOpen(false)}
        onAuthSuccess={(user, token) => {
          setCurrentUser(user);
          if (user.preferredLanguage) {
            setLang(user.preferredLanguage);
          }
          if (user.preferredTheme) {
            setTheme(user.preferredTheme);
          }
          setAuthToken(token);
          if (token) {
            setStoredAuthToken(token);
          }
          void hydrateSession(token);
        }}
        onLogout={() => void handleLogout()}
        onQuickCheckUid={handleQuickCheckUid}
        onOpenComplaints={() => navigateView('complaints')}
        onOpenAdminDashboard={openAdminDashboardRoute}
        onOpenSettings={() => navigateView('account')}
      />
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
