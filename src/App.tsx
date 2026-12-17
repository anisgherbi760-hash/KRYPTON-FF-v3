import {
  AlertTriangle,
  Crosshair,
  Dna,
  Gift,
  Image,
  Loader2,
  MessageSquare,
  Search,
} from 'lucide-react';
import { signOut } from 'firebase/auth';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AccountCheckerSection } from './components/AccountCheckerSection.tsx';
import { AccountSettingsPage } from './components/AccountSettingsPage.tsx';
import { AdminDashboardPage } from './components/AdminDashboardPage.tsx';
import {
  AuthModal,
  type AuthDeepLinkPayload,
  type PublicAuthTab,
} from './components/AuthModal.tsx';
import { ComplaintsSection } from './components/ComplaintsSection.tsx';
import { DnaBackground3D } from './components/DnaBackground3D.tsx';
import { FeaturesAndFaqSection } from './components/FeaturesAndFaqSection.tsx';
import { FreeFireGallerySection } from './components/FreeFireGallerySection.tsx';
import { GameSelectionSection } from './components/GameSelectionSection.tsx';
import { HeroSection } from './components/HeroSection.tsx';
import { KryptonAiChat } from './components/KryptonAiChat.tsx';
import { KryptonDnaCardModal } from './components/KryptonDnaCardModal.tsx';
import { Navbar, type ActiveAppView } from './components/Navbar.tsx';
import { MusicPlayerWidget } from './components/MusicPlayerWidget.tsx';
import { PubgAccountCheckerPage } from './components/PubgAccountCheckerPage.tsx';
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
import {
  kryptonAudioEngine,
  loadMusicSettings,
  saveMusicSettings,
} from './lib/audioEngine.ts';
import { auth } from './lib/firebase.ts';
import { I18nProvider, useI18n, getExplicitStoredTheme } from './lib/i18n.ts';
import type {
  AuthUser,
  FreeFireAccountProfile,
  GameType,
  MusicSettings,
  PubgAccountProfile,
  PublicAppConfig,
  PublicContentPayload,
} from './types/krypton.ts';

const PENDING_REFERRAL_STORAGE_KEY = 'krypton_pending_ref';
const MUSIC_STORAGE_KEY = 'krypton_music_settings_v1';

interface ServiceCardItem {
  view: ActiveAppView;
  code: string;
  title: string;
  desc: string;
  icon: typeof Search;
  accent: string;
}

const SERVICE_CARDS: ServiceCardItem[] = [
  {
    view: 'checker',
    code: '01 · FREE FIRE UID',
    title: 'فحص حسابات Free Fire',
    desc: 'فحص مباشر وموثوق لمعرف اللاعب UID عبر API خارجي حقيقي دون أي بيانات وهمية.',
    icon: Search,
    accent: 'text-[#D4AF37]',
  },
  {
    view: 'pubg',
    code: '02 · PUBG MOBILE',
    title: 'فحص حسابات PUBG Mobile',
    desc: 'فحص مباشر وموثوق لمعرف اللاعب UID لببجي موبايل عبر مزود API خارجي حقيقي.',
    icon: Crosshair,
    accent: 'text-amber-400',
  },
  {
    view: 'account',
    code: '03 · WALLETS & REFERRALS',
    title: 'المحافظ المستقلة والدعوات',
    desc: 'رصيد مستقل لكل لعبة، رابط دعوة يمنح +10 نقاط عند التسجيل أو التفعيل، وسجل معاملات موثق.',
    icon: Gift,
    accent: 'text-[#F5F1E6]',
  },
  {
    view: 'checker',
    code: '04 · KRYPTON DNA',
    title: 'بطاقات KRYPTON DNA (1200×720 PNG)',
    desc: 'أنشئ بطاقة هوية رقمية فاخرة مخصصة بعد أي فحص حقيقي لـ Free Fire أو PUBG مقابل 5 نقاط.',
    icon: Dna,
    accent: 'text-[#9333EA]',
  },
  {
    view: 'gallery',
    code: '05 · GALLERY',
    title: 'معرض بنرات Free Fire',
    desc: 'صور وشخصيات وبنرات Free Fire الأصلية والمرخصة فقط بجودة عالية.',
    icon: Image,
    accent: 'text-[#D4AF37]',
  },
  {
    view: 'complaints',
    code: '06 · COMPLAINTS',
    title: 'الشكاوى والإشعارات',
    desc: 'تقديم شكوى برقم متابعة CMP، رد استلام تلقائي، وإشعارات عند رد الإدارة.',
    icon: MessageSquare,
    accent: 'text-[#F5F1E6]',
  },
];

function checkIsAdminPath(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.pathname.toLowerCase().startsWith('/admin');
}

function checkIsPubgPath(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.pathname.toLowerCase().startsWith('/pubg');
}

function KryptonApp() {
  const { lang, setLang, theme, setTheme } = useI18n();

  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() =>
    checkIsAdminPath()
  );
  const [enteredPlatform, setEnteredPlatform] = useState<boolean>(() => {
    if (checkIsAdminPath() || checkIsPubgPath()) return true;
    try {
      return window.sessionStorage.getItem('krypton_entered') === '1';
    } catch {
      return false;
    }
  });
  const [activeView, setActiveView] = useState<ActiveAppView>(() =>
    checkIsPubgPath() ? 'pubg' : 'home'
  );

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
  const [pendingReferralCode, setPendingReferralCode] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    try {
      return window.sessionStorage.getItem(PENDING_REFERRAL_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });

  const [publicConfig, setPublicConfig] = useState<PublicAppConfig | null>(null);
  const [publicContent, setPublicContent] =
    useState<PublicContentPayload | null>(null);

  const [checkerUidOverride, setCheckerUidOverride] = useState<
    string | undefined
  >(undefined);

  // Audio playback state (controlled exclusively from AccountSettingsPage)
  const [musicSettings, setMusicSettings] = useState<MusicSettings>(() =>
    loadMusicSettings()
  );

  // KRYPTON DNA Card Modal state
  const [dnaModalState, setDnaModalState] = useState<{
    open: boolean;
    game: GameType;
    profile: FreeFireAccountProfile | PubgAccountProfile | null;
    seed: string;
  }>({
    open: false,
    game: 'freefire',
    profile: null,
    seed: '',
  });

  useEffect(() => {
    const onPopState = () => {
      const adminPath = checkIsAdminPath();
      const pubgPath = checkIsPubgPath();
      setIsAdminRoute(adminPath);
      if (pubgPath) {
        setEnteredPlatform(true);
        setActiveView('pubg');
      } else if (!adminPath) {
        setActiveView((prev) => (prev === 'pubg' ? 'home' : prev));
      }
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
    const refParam = params.get('ref')?.trim().toUpperCase() || '';

    if (refParam) {
      setPendingReferralCode(refParam);
      try {
        window.sessionStorage.setItem(PENDING_REFERRAL_STORAGE_KEY, refParam);
      } catch {
        // ignore storage error
      }
    }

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
    } else if (refParam) {
      try {
        const cleanUrl = `${window.location.pathname}${window.location.hash || ''}`;
        window.history.replaceState(null, '', cleanUrl || '/');
      } catch {
        // ignore history error
      }
    }
  }, []);

  const clearPendingReferralCode = useCallback(() => {
    setPendingReferralCode('');
    try {
      window.sessionStorage.removeItem(PENDING_REFERRAL_STORAGE_KEY);
    } catch {
      // ignore storage error
    }
  }, []);

  const loadConfigAndContent = useCallback(async () => {
    apiJson<PublicAppConfig>('/api/config/public')
      .then((cfg) => {
        if (cfg && typeof cfg === 'object') {
          setPublicConfig(cfg);
          // Apply admin audio defaults only if user hasn't stored custom music settings
          try {
            const hasSavedMusic = Boolean(window.localStorage.getItem(MUSIC_STORAGE_KEY));
            if (!hasSavedMusic && (cfg.defaultMusicTrack || typeof cfg.defaultMusicVolume === 'number')) {
              setMusicSettings((prev) => ({
                ...prev,
                trackId: cfg.defaultMusicTrack || prev.trackId,
                volume:
                  typeof cfg.defaultMusicVolume === 'number'
                    ? cfg.defaultMusicVolume
                    : prev.volume,
              }));
            }
          } catch {
            // ignore storage errors
          }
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
  }, []);

  useEffect(() => {
    saveMusicSettings(musicSettings);
    kryptonAudioEngine.apply(musicSettings, publicConfig?.musicEnabled !== false);
  }, [musicSettings, publicConfig?.musicEnabled]);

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

          if (user.preferredLanguage && ['ar', 'en', 'fr'].includes(user.preferredLanguage)) {
            setLang(user.preferredLanguage);
          }

          const explicitLocalTheme = getExplicitStoredTheme();
          if (explicitLocalTheme) {
            setTheme(explicitLocalTheme);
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
    void loadConfigAndContent();
    void hydrateSession();
  }, [loadConfigAndContent, hydrateSession]);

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
    try {
      const isCurrentlyPubg = checkIsPubgPath();
      if (view === 'pubg' && !isCurrentlyPubg) {
        window.history.pushState(null, '', '/pubg');
      } else if (view !== 'pubg' && isCurrentlyPubg) {
        window.history.pushState(null, '', '/');
      }
    } catch {
      // ignore history error
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenAuth = (tab: PublicAuthTab) => {
    setAuthModalTab(tab);
    setAuthModalOpen(true);
  };

  const handleQuickCheckUid = (uid: string) => {
    setCheckerUidOverride(uid);
    navigateView('checker');
  };

  const handleUserWalletUpdated = useCallback(
    (ffPoints: number, pubgPoints: number) => {
      setCurrentUser((prev) =>
        prev
          ? {
              ...prev,
              ffPoints,
              pubgPoints,
            }
          : prev
      );
    },
    []
  );

  const openDnaModal = useCallback(
    (
      game: GameType,
      profile: FreeFireAccountProfile | PubgAccountProfile
    ) => {
      setDnaModalState({
        open: true,
        game,
        profile,
        seed: `${game}_${profile.uid}_${Date.now()}`,
      });
    },
    []
  );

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

  const visibleServiceCards = useMemo(() => {
    return SERVICE_CARDS.filter((card) => {
      if (card.view === 'checker' && card.code.startsWith('01')) {
        return publicConfig?.freeFireEnabled !== false;
      }
      if (card.view === 'pubg') {
        return publicConfig?.pubgEnabled !== false;
      }
      if (card.code.startsWith('04')) {
        return publicConfig?.dnaEnabled !== false;
      }
      if (card.view === 'complaints') {
        return publicConfig?.complaintsEnabled !== false;
      }
      return true;
    });
  }, [publicConfig]);

  // Show loading guard while resolving admin session on direct /admin navigation
  if (isAdminRoute) {
    if (!authChecked) {
      return (
        <div className="min-h-dvh bg-[#171717] text-[#F8FAFC] flex items-center justify-center gap-3 text-sm px-4">
          <Loader2 className="h-5 w-5 animate-spin text-[#D4AF37]" />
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
          onCatalogUpdated={() => void loadConfigAndContent()}
        />
      );
    }
  }

  if (!enteredPlatform) {
    return <WelcomeGate onEnterPlatform={handleEnterPlatform} />;
  }

  return (
    <div
      className={`relative min-h-dvh w-full overflow-x-clip transition-colors duration-200 ${
        theme === 'light'
          ? 'bg-[#F8FAFC]/50 text-[#0F172A]'
          : 'bg-[#171717] text-[#F8FAFC]'
      }`}
    >
      {/* 3D Animated Background: Stays 100% active and unpaused in both Dark and Light themes */}
      <DnaBackground3D />

      <div className="relative z-10 flex min-h-dvh w-full flex-col">
        <PwaInstallBanner />
        <Navbar
          activeView={activeView}
          currentUser={currentUser}
          unreadNotifications={unreadNotifications}
          publicConfig={publicConfig}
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
                publicConfig={publicConfig}
                onGoToChecker={() => navigateView('checker')}
                onGoToPubg={() => navigateView('pubg')}
              />

              <GameSelectionSection
                publicConfig={publicConfig}
                onSelectFreeFire={() => navigateView('checker')}
                onSelectPubg={() => navigateView('pubg')}
              />

              <section className="relative z-10 py-6">
                <div className="mx-auto max-w-7xl px-4 sm:px-6">
                  <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
                    {visibleServiceCards.map((card) => {
                      const Icon = card.icon;
                      return (
                        <button
                          key={`${card.view}-${card.code}`}
                          type="button"
                          onClick={() => navigateView(card.view)}
                          className="min-w-0 text-right rounded-2xl krypton-surface p-4 sm:p-5 hover:border-[#D4AF37]/60 transition-colors flex flex-col justify-between gap-4 cursor-pointer"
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
                currentUser={currentUser}
                dnaEnabled={publicConfig?.dnaEnabled !== false}
                dnaCardCost={publicConfig?.dnaCardCost ?? 5}
                onOpenDnaCard={(profile) => openDnaModal('freefire', profile)}
              />
              <FeaturesAndFaqSection
                showMainFeatures={false}
                faqs={publicContent?.faqs}
                onSelectView={navigateView}
              />
            </>
          )}

          {activeView === 'pubg' && (
            <PubgAccountCheckerPage
              publicConfig={publicConfig}
              currentUser={currentUser}
              dnaEnabled={publicConfig?.dnaEnabled !== false}
              dnaCardCost={publicConfig?.dnaCardCost ?? 5}
              onOpenDnaCard={(profile) => openDnaModal('pubg', profile)}
              onBackToHome={() => navigateView('home')}
            />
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
              {publicConfig?.complaintsEnabled === false ? (
                <section className="relative z-10 py-14 px-4">
                  <div className="mx-auto max-w-2xl rounded-2xl border border-amber-500/35 bg-amber-500/10 p-6 text-center space-y-2">
                    <AlertTriangle className="h-7 w-7 text-amber-300 mx-auto" />
                    <h2 className="font-display text-lg font-bold text-[#F8FAFC]">
                      {lang === 'ar'
                        ? 'قسم الشكاوى معطل مؤقتاً من قبل الإدارة'
                        : 'Complaints Section Temporarily Disabled'}
                    </h2>
                    <p className="text-xs text-[#94A3B8]">
                      {lang === 'ar'
                        ? 'يرجى العودة لاحقاً أو التواصل مع الدعم عند تفعيل القسم.'
                        : 'An administrator has temporarily paused new complaint submissions.'}
                    </p>
                  </div>
                </section>
              ) : (
                <ComplaintsSection
                  currentUser={currentUser}
                  authToken={authToken}
                  onOpenAuth={(mode) => handleOpenAuth(mode)}
                  onNotificationsSynced={setUnreadNotifications}
                />
              )}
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
              publicConfig={publicConfig}
              musicSettings={musicSettings}
              onMusicSettingsChange={setMusicSettings}
              onUserWalletUpdated={handleUserWalletUpdated}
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

      {publicConfig?.aiEnabled !== false && (
        <KryptonAiChat
          authToken={authToken}
          aiConfigured={Boolean(publicConfig?.aiAssistantConfigured)}
          onGoToComplaints={() => navigateView('complaints')}
        />
      )}

      <KryptonDnaCardModal
        isOpen={dnaModalState.open}
        onClose={() =>
          setDnaModalState((prev) => ({ ...prev, open: false }))
        }
        game={dnaModalState.game}
        profile={dnaModalState.profile}
        user={currentUser}
        authToken={authToken}
        dnaEnabled={publicConfig?.dnaEnabled !== false}
        dnaCardCost={publicConfig?.dnaCardCost ?? 5}
        idempotencySeed={dnaModalState.seed}
        onRequireAuth={() => {
          setDnaModalState((prev) => ({ ...prev, open: false }));
          handleOpenAuth('register');
        }}
        onUserWalletUpdated={handleUserWalletUpdated}
        lang={lang}
      />

      <AuthModal
        open={authModalOpen}
        initialTab={authModalTab}
        initialReferralCode={pendingReferralCode}
        deepLink={authDeepLink}
        onDeepLinkConsumed={() => setAuthDeepLink(null)}
        onReferralConsumed={clearPendingReferralCode}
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

      <MusicPlayerWidget lang={lang} />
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
