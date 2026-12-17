import { AlertTriangle, Loader2 } from 'lucide-react';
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
import { DnaBackground3D } from './components/DnaBackground3D.tsx';
import { FeaturesAndFaqSection } from './components/FeaturesAndFaqSection.tsx';
import { FreeFireGallerySection } from './components/FreeFireGallerySection.tsx';
import { GameSelectionSection } from './components/GameSelectionSection.tsx';
import { HeroSection } from './components/HeroSection.tsx';
import { KryptonAiChat } from './components/KryptonAiChat.tsx';
import { KryptonDnaCardModal } from './components/KryptonDnaCardModal.tsx';
import { Navbar, type ActiveAppView } from './components/Navbar.tsx';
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
import { auth } from './lib/firebase.ts';
import { I18nProvider, useI18n, getExplicitStoredTheme } from './lib/i18n.ts';
import type {
  AuthUser,
  FreeFireAccountProfile,
  GameType,
  PubgAccountProfile,
  PublicAppConfig,
  PublicContentPayload,
} from './types/krypton.ts';

const PENDING_REFERRAL_STORAGE_KEY = 'krypton_pending_ref';
const ENTERED_PLATFORM_STORAGE_KEY = 'krypton_entered';

function checkIsAdminPath(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.pathname.toLowerCase().startsWith('/admin');
}

function checkIsPubgPath(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.pathname.toLowerCase().startsWith('/pubg');
}

function shouldBypassWelcomeGate(): boolean {
  if (typeof window === 'undefined') return true;
  if (checkIsAdminPath() || checkIsPubgPath()) return true;
  const params = new URLSearchParams(window.location.search);
  if (
    params.has('mode') ||
    params.has('authAction') ||
    params.has('action') ||
    params.has('ref') ||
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

function KryptonApp() {
  const { lang, setLang, theme, setTheme } = useI18n();

  const [enteredPlatform, setEnteredPlatform] = useState<boolean>(() => shouldBypassWelcomeGate());
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() => checkIsAdminPath());
  const [activeView, setActiveView] = useState<ActiveAppView>(() =>
    checkIsPubgPath() ? 'pubg' : 'home'
  );

  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState<boolean>(false);
  const [authToken, setAuthToken] = useState<string | null>(() => getStoredAuthToken());
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<PublicAuthTab>('login');
  const [authDeepLink, setAuthDeepLink] = useState<AuthDeepLinkPayload | null>(null);
  const [pendingReferralCode, setPendingReferralCode] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    try {
      return window.sessionStorage.getItem(PENDING_REFERRAL_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });

  const [publicConfig, setPublicConfig] = useState<PublicAppConfig | null>(null);
  const [publicContent, setPublicContent] = useState<PublicContentPayload | null>(null);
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

  const handleEnterPlatform = useCallback(() => {
    try {
      window.sessionStorage.setItem(ENTERED_PLATFORM_STORAGE_KEY, '1');
    } catch {
      // ignore storage error
    }
    setEnteredPlatform(true);
  }, []);

  const loadConfigAndContent = useCallback(async () => {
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
          const noteParsed = await readJsonSafe<{ unreadCount?: number }>(noteRes);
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

  const navigateView = (view: ActiveAppView) => {
    setEnteredPlatform(true);
    setActiveView(view);
    try {
      const targetPath = view === 'pubg' ? '/pubg' : '/';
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

  const handleOpenAuth = (tab: PublicAuthTab) => {
    setAuthModalTab(tab);
    setAuthModalOpen(true);
  };

  const handleQuickCheckUid = (uid: string) => {
    setQuickCheckUid(uid);
    navigateView('checker');
  };

  const openDnaCardModal = (
    game: GameType,
    profile: FreeFireAccountProfile | PubgAccountProfile
  ) => {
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

  const handleUserWalletUpdated = useCallback((ffPoints: number, pubgPoints: number) => {
    setCurrentUser((prev) =>
      prev
        ? {
            ...prev,
            ffPoints,
            pubgPoints,
          }
        : prev
    );
  }, []);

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

  if (isAdminRoute) {
    if (!authChecked) {
      return (
        <div className="min-h-dvh bg-[#171717] text-white flex items-center justify-center gap-3 text-sm px-4">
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

  const dnaEnabled = publicConfig?.dnaEnabled !== false;
  const dnaCardCost = publicConfig?.dnaCardCost ?? 5;

  return (
    <div
      className={`relative min-h-dvh w-full overflow-x-clip transition-colors duration-200 ${
        theme === 'light' ? 'bg-[#F5F1E6] text-[#171717]' : 'bg-[#171717] text-white'
      }`}
    >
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
                onGoToChecker={() => scrollToElementById('ff-uid-input', true)}
                onGoToPubg={() => navigateView('pubg')}
                onGoToGallery={() => navigateView('gallery')}
              />

              <GameSelectionSection
                publicConfig={publicConfig}
                onSelectFreeFire={() => navigateView('checker')}
                onSelectPubg={() => navigateView('pubg')}
              />

              <AccountCheckerSection
                initialUid={quickCheckUid}
                apiConfigured={publicConfig ? Boolean(publicConfig.freeFireApiConfigured) : true}
                publicConfig={publicConfig}
                currentUser={currentUser}
                dnaEnabled={dnaEnabled}
                dnaCardCost={dnaCardCost}
                onOpenDnaCard={(p) => openDnaCardModal('freefire', p)}
              />

              <FreeFireGallerySection items={publicContent?.gallery} />

              <FeaturesAndFaqSection
                showMainFeatures={true}
                faqs={publicContent?.faqs}
                onSelectView={navigateView}
              />
            </>
          )}

          {activeView === 'checker' && (
            <>
              <AccountCheckerSection
                initialUid={quickCheckUid}
                apiConfigured={publicConfig ? Boolean(publicConfig.freeFireApiConfigured) : true}
                publicConfig={publicConfig}
                currentUser={currentUser}
                dnaEnabled={dnaEnabled}
                dnaCardCost={dnaCardCost}
                onOpenDnaCard={(p) => openDnaCardModal('freefire', p)}
              />

              <FeaturesAndFaqSection
                showMainFeatures={false}
                faqs={publicContent?.faqs}
                onSelectView={navigateView}
              />
            </>
          )}

          {activeView === 'pubg' && (
            <>
              <PubgAccountCheckerPage
                publicConfig={publicConfig}
                currentUser={currentUser}
                dnaEnabled={dnaEnabled}
                dnaCardCost={dnaCardCost}
                onOpenDnaCard={(p) => openDnaCardModal('pubg', p)}
                onBackToHome={() => navigateView('home')}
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

          {activeView === 'account' && (
            <AccountSettingsPage
              currentUser={currentUser}
              authToken={authToken}
              avatarPresets={publicContent?.avatarPresets}
              publicConfig={publicConfig}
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
        dnaCardCost={dnaCardCost}
        idempotencySeed={dnaModalState.idempotencySeed}
        onRequireAuth={() => {
          setDnaModalState((prev) => ({ ...prev, isOpen: false }));
          handleOpenAuth('login');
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
