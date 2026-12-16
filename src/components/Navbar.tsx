import {
  Bell,
  Globe,
  LayoutDashboard,
  Menu,
  Moon,
  Sun,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { apiUrl, getAuthHeaders, getStoredAuthToken } from '../lib/api.ts';
import { useI18n } from '../lib/i18n.ts';
import type { AuthUser, PublicAppConfig } from '../types/krypton.ts';
import { BrandLogo } from './BrandLogo.tsx';
import { PWAInstallButton } from './PwaManager.tsx';
import { UserAvatar } from './UserAvatar.tsx';

export type ActiveAppView =
  | 'home'
  | 'checker'
  | 'pubg'
  | 'gallery'
  | 'complaints'
  | 'account';

interface NavbarProps {
  activeView: ActiveAppView;
  currentUser: AuthUser | null;
  unreadNotifications: number;
  publicConfig?: PublicAppConfig | null;
  onOpenAuth: (mode: 'login' | 'register' | 'account') => void;
  onSelectView: (view: ActiveAppView) => void;
  onOpenAdminDashboard?: () => void;
}

export function Navbar({
  activeView,
  currentUser,
  unreadNotifications,
  publicConfig,
  onOpenAuth,
  onSelectView,
  onOpenAdminDashboard,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { lang, setLang, theme, setTheme, t } = useI18n();

  const handleViewClick = (view: ActiveAppView) => {
    setMobileMenuOpen(false);
    onSelectView(view);
  };

  const isAdmin = currentUser?.role === 'admin';
  const displayName =
    currentUser?.fullName || currentUser?.username || 'Player';

  const handleToggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    if (currentUser) {
      const token = getStoredAuthToken();
      void fetch(apiUrl('/api/user/profile'), {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(token),
        },
        body: JSON.stringify({ preferredTheme: nextTheme }),
      }).catch(() => {});
    }
  };

  const navItems: { id: ActiveAppView; label: string }[] = [
    { id: 'home', label: t.nav.home },
    ...(publicConfig?.freeFireEnabled !== false
      ? [{ id: 'checker' as const, label: t.nav.checker }]
      : []),
    ...(publicConfig?.pubgEnabled !== false
      ? [{ id: 'pubg' as const, label: t.nav.pubg }]
      : []),
    { id: 'gallery', label: t.nav.gallery },
    ...(publicConfig?.complaintsEnabled !== false
      ? [{ id: 'complaints' as const, label: t.nav.complaints }]
      : []),
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#090D12]/90 backdrop-blur-md transition-colors pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-1.5 sm:gap-4 px-2.5 py-2 sm:px-6 sm:py-3">
        {/* Brand Logo */}
        <button
          type="button"
          onClick={() => handleViewClick('home')}
          className="min-w-0 shrink whitespace-nowrap focus-visible:outline-none cursor-pointer min-h-[38px] sm:min-h-[40px] flex items-center"
        >
          <BrandLogo size="sm" showWordmark />
        </button>

        {/* Primary Desktop Navigation */}
        <nav
          aria-label="Primary Navigation"
          className="hidden lg:flex items-center gap-5 text-sm font-medium text-[#94A3B8]"
        >
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleViewClick(item.id)}
                className={`relative whitespace-nowrap shrink-0 py-1.5 border-b-2 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  isActive
                    ? 'border-[#18B982] text-[#F8FAFC]'
                    : 'border-transparent hover:border-[#18B982]/60 hover:text-[#F8FAFC]'
                }`}
              >
                <span>{item.label}</span>
                {item.id === 'complaints' && unreadNotifications > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[#18B982] text-[#06090D] text-[10px] font-bold font-mono-tabular">
                    {unreadNotifications}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Right Action Icons & User Button */}
        <div className="flex items-center gap-1 sm:gap-2.5 shrink-0">
          {/* Theme Quick Toggle */}
          <button
            type="button"
            onClick={handleToggleTheme}
            className="inline-flex items-center justify-center rounded-lg border border-white/10 bg-[#111820] p-1.5 sm:p-2 text-[#94A3B8] hover:text-[#F8FAFC] hover:border-white/20 transition-colors cursor-pointer min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px]"
            title={theme === 'dark' ? t.settings.lightMode : t.settings.darkMode}
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4 text-amber-400" />
            ) : (
              <Moon className="h-4 w-4 text-cyan-400" />
            )}
          </button>

          {/* Quick Language Cycle */}
          <button
            type="button"
            onClick={() => {
              const nextLang = lang === 'ar' ? 'en' : lang === 'en' ? 'fr' : 'ar';
              setLang(nextLang);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#111820] px-1.5 sm:px-2.5 py-1.5 text-xs font-semibold text-[#94A3B8] hover:text-[#F8FAFC] hover:border-white/20 transition-colors cursor-pointer min-h-[38px] sm:min-h-[40px]"
            title="Switch Language (AR / EN / FR)"
          >
            <Globe className="h-3.5 w-3.5 text-[#18B982] shrink-0" />
            <span className="font-mono uppercase">{lang}</span>
          </button>

          <div className="hidden sm:inline-flex">
            <PWAInstallButton compact />
          </div>

          {/* Admin Dashboard button */}
          {isAdmin && onOpenAdminDashboard && (
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenAdminDashboard();
              }}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-[#22D3EE]/45 bg-[#111820] px-3 py-2 text-xs font-semibold text-[#22D3EE] hover:border-[#22D3EE] hover:bg-[#16202b] transition-colors whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer"
            >
              <LayoutDashboard className="h-3.5 w-3.5 shrink-0" />
              <span>{t.nav.admin}</span>
            </button>
          )}

          {/* Notifications bell */}
          {currentUser && unreadNotifications > 0 && (
            <button
              type="button"
              onClick={() => handleViewClick('complaints')}
              aria-label="Unread notifications"
              className="hidden min-[380px]:inline-flex relative items-center justify-center rounded-lg border border-[#18B982]/40 bg-[#111820] p-2 text-[#18B982] hover:border-[#18B982] min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px] cursor-pointer"
            >
              <Bell className="h-4 w-4" />
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#18B982] text-[#06090D] text-[10px] font-bold font-mono-tabular flex items-center justify-center">
                {unreadNotifications}
              </span>
            </button>
          )}

          {/* User Button: If logged in, displays Avatar + Name and clicking opens Account Settings */}
          {currentUser ? (
            <button
              type="button"
              onClick={() => handleViewClick('account')}
              className={`inline-flex items-center gap-1.5 sm:gap-2 rounded-xl border px-2 min-[380px]:px-3 py-1.5 text-xs sm:text-sm font-semibold transition-all whitespace-nowrap shrink-0 min-h-[38px] sm:min-h-[40px] cursor-pointer group ${
                activeView === 'account'
                  ? 'border-[#18B982] bg-[#18B982]/20 text-[#18B982] ring-1 ring-[#18B982]/40'
                  : 'border-white/15 bg-[#111820] text-[#F8FAFC] hover:border-[#18B982]/50 hover:bg-[#151f2b]'
              }`}
              title={displayName}
            >
              <UserAvatar
                src={currentUser.avatarUrl}
                fallbackSrc={currentUser.previousAvatarUrl || undefined}
                name={displayName}
                size="xs"
                shape="circle"
                className="border-[#18B982]/60"
              />
              <span className="hidden min-[380px]:inline max-w-[96px] sm:max-w-[140px] truncate">
                {displayName}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="inline-flex items-center gap-1.5 sm:gap-2 rounded-xl bg-[#18B982] px-2 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-bold text-[#06090D] hover:bg-[#1fd195] transition-all hover:scale-[1.02] shadow-sm shadow-[#18B982]/20 whitespace-nowrap shrink-0 min-h-[38px] min-w-[38px] sm:min-h-[40px] justify-center cursor-pointer"
            >
              <UserIcon className="h-4 w-4 shrink-0" />
              <span className="hidden min-[360px]:inline">{t.nav.signIn}</span>
            </button>
          )}

          {/* Mobile hamburger menu toggle */}
          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex lg:hidden items-center justify-center rounded-lg border border-white/15 bg-[#111820] p-1.5 sm:p-2 text-[#F8FAFC] hover:border-[#18B982]/60 min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px] cursor-pointer"
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-white/10 bg-[#090D12] px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain space-y-2 animate-in slide-in-from-top-2 duration-200">
          {currentUser && (
            <button
              type="button"
              onClick={() => handleViewClick('account')}
              className={`w-full flex items-center gap-3 rounded-xl p-3 border text-start cursor-pointer transition-colors min-h-[52px] ${
                activeView === 'account'
                  ? 'border-[#18B982] bg-[#18B982]/15 text-[#18B982]'
                  : 'border-white/10 bg-white/5 text-[#F8FAFC]'
              }`}
            >
              <UserAvatar
                src={currentUser.avatarUrl}
                fallbackSrc={currentUser.previousAvatarUrl || undefined}
                name={displayName}
                size="sm"
                shape="circle"
                className="border-[#18B982]"
              />
              <div className="flex-1 min-w-0">
                <div className="font-bold text-sm truncate">{displayName}</div>
                <div className="text-[11px] text-[#94A3B8] truncate">
                  {t.nav.account}
                </div>
              </div>
            </button>
          )}

          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleViewClick(item.id)}
              className={`w-full text-start flex items-center justify-between rounded-lg px-3 py-2.5 min-h-[44px] text-sm font-medium cursor-pointer ${
                activeView === item.id
                  ? 'bg-[#18B982]/15 text-[#18B982]'
                  : 'text-[#F8FAFC] hover:bg-[#111820]'
              }`}
            >
              <span>{item.label}</span>
              {item.id === 'complaints' && unreadNotifications > 0 && (
                <span className="rounded-full bg-[#18B982] text-[#06090D] px-2 py-0.5 text-xs font-bold font-mono-tabular">
                  {unreadNotifications}
                </span>
              )}
            </button>
          ))}

          <PWAInstallButton />

          {isAdmin && onOpenAdminDashboard && (
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenAdminDashboard();
              }}
              className="w-full text-start flex items-center gap-2 rounded-lg border border-[#22D3EE]/40 bg-[#111820] px-3 py-2.5 min-h-[44px] text-sm font-semibold text-[#22D3EE] cursor-pointer"
            >
              <LayoutDashboard className="h-4 w-4" />
              <span>{t.nav.admin}</span>
            </button>
          )}

          {!currentUser && (
            <div className="pt-2 border-t border-white/10 flex gap-3">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenAuth('login');
                }}
                className="flex-1 rounded-lg border border-white/15 py-2.5 min-h-[44px] text-sm font-medium text-[#F8FAFC] cursor-pointer text-center"
              >
                {t.nav.signIn}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenAuth('register');
                }}
                className="flex-1 rounded-lg bg-[#18B982] py-2.5 min-h-[44px] text-sm font-semibold text-[#06090D] cursor-pointer text-center"
              >
                {lang === 'ar'
                  ? 'إنشاء حساب'
                  : lang === 'fr'
                  ? 'Créer un compte'
                  : 'Register'}
              </button>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
