import {
  CreditCard,
  Gem,
  Image,
  MessageSquare,
  Search,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AccountCheckerSection } from './components/AccountCheckerSection.tsx';
import {
  AuthAndAdminModal,
  type AuthModalTab,
} from './components/AuthAndAdminModal.tsx';
import { ComplaintsSection } from './components/ComplaintsSection.tsx';
import { DiamondTopUpSection } from './components/DiamondTopUpSection.tsx';
import { DnaBackground3D } from './components/DnaBackground3D.tsx';
import { FeaturesAndFaqSection } from './components/FeaturesAndFaqSection.tsx';
import { FreeFireGallerySection } from './components/FreeFireGallerySection.tsx';
import { HeroSection } from './components/HeroSection.tsx';
import { KryptonAiChat } from './components/KryptonAiChat.tsx';
import { Navbar, type ActiveAppView } from './components/Navbar.tsx';
import { PaymentSection } from './components/PaymentSection.tsx';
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
import type {
  AuthUser,
  DiamondPackage,
  DiamondPackagesResponse,
  PublicAppConfig,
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

export default function App() {
  const [enteredPlatform, setEnteredPlatform] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem('krypton_entered') === '1';
    } catch {
      return false;
    }
  });
  const [activeView, setActiveView] = useState<ActiveAppView>('home');

  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(() =>
    getStoredAuthToken()
  );
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<AuthModalTab>('login');

  const [publicConfig, setPublicConfig] = useState<PublicAppConfig | null>(null);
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

  const loadCatalogAndConfig = useCallback(async () => {
    setPackagesLoading(true);
    setPackagesError(null);

    // Fetch public runtime configuration (including authoritative FLEXY_OOREDOO_NUMBER) independently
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
        if (meParsed.ok && meParsed.data?.user?.role === 'user') {
          setCurrentUser(meParsed.data.user);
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
        } else if (meRes.status === 401) {
          clearStoredAuthToken();
          setAuthToken(null);
        }
      } catch {
        // ignore unauthenticated / offline bootstrap
      }
    },
    [authToken]
  );

  useEffect(() => {
    void loadCatalogAndConfig();
    void hydrateSession();
  }, [loadCatalogAndConfig, hydrateSession]);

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

  const handleOpenAuth = (tab: AuthModalTab) => {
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
      await fetch(apiUrl('/api/auth/logout'), {
        method: 'POST',
        credentials: 'include',
      });
    } catch {
      // ignore
    }
    clearStoredAuthToken();
    setCurrentUser(null);
    setAuthToken(null);
    setUnreadNotifications(0);
    setAuthModalTab('login');
  };

  if (!enteredPlatform) {
    return <WelcomeGate onEnterPlatform={handleEnterPlatform} />;
  }

  const selectedPackage =
    packages.find((p) => p.id === selectedPkgId) || packages[0];

  return (
    <div className="relative min-h-screen bg-[#090D12] text-[#F8FAFC]">
      <DnaBackground3D />

      <div className="relative z-10 flex min-h-screen flex-col">
        <Navbar
          activeView={activeView}
          currentUser={currentUser}
          unreadNotifications={unreadNotifications}
          onOpenAuth={(mode) => handleOpenAuth(mode)}
          onSelectView={navigateView}
        />

        <main className="flex-1 flex flex-col">
          {activeView === 'home' && (
            <>
              <HeroSection
                onGoToChecker={() => navigateView('checker')}
                onGoToTopUp={() => navigateView('topup')}
              />

              <section className="relative z-10 py-6">
                <div className="mx-auto max-w-7xl px-4 sm:px-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                    {SERVICE_CARDS.map((card) => {
                      const Icon = card.icon;
                      return (
                        <button
                          key={card.view}
                          type="button"
                          onClick={() => navigateView(card.view)}
                          className="text-right rounded-2xl krypton-surface p-5 hover:border-[#18B982]/60 transition-colors flex flex-col justify-between gap-4 cursor-pointer"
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
                onOpenAdmin={() => handleOpenAuth('admin')}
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
                onOpenAdmin={() => handleOpenAuth('admin')}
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
                onOpenAdmin={() => handleOpenAuth('admin')}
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
                onOpenAdmin={() => handleOpenAuth('admin')}
                onSelectView={navigateView}
              />
            </>
          )}

          {activeView === 'gallery' && (
            <>
              <FreeFireGallerySection />
              <FeaturesAndFaqSection
                showMainFeatures={false}
                onOpenAdmin={() => handleOpenAuth('admin')}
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
                onOpenAdmin={() => handleOpenAuth('admin')}
                onSelectView={navigateView}
              />
            </>
          )}
        </main>
      </div>

      <KryptonAiChat
        authToken={authToken}
        aiConfigured={Boolean(publicConfig?.aiAssistantConfigured)}
        onGoToComplaints={() => navigateView('complaints')}
      />

      <AuthAndAdminModal
        open={authModalOpen}
        initialTab={authModalTab}
        publicConfig={publicConfig}
        currentUser={currentUser}
        authToken={authToken}
        onClose={() => setAuthModalOpen(false)}
        onAuthSuccess={(user, token) => {
          setCurrentUser(user);
          setAuthToken(token);
          if (token) {
            setStoredAuthToken(token);
          }
          void hydrateSession(token);
        }}
        onLogout={() => void handleLogout()}
        onQuickCheckUid={handleQuickCheckUid}
        onPackagesUpdated={() => void loadCatalogAndConfig()}
        onOpenComplaints={() => navigateView('complaints')}
      />
    </div>
  );
}
