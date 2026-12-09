import { Bell, LayoutDashboard, Menu, User, X } from 'lucide-react';
import { useState } from 'react';
import type { AuthUser } from '../types/krypton.ts';
import { BrandLogo } from './BrandLogo.tsx';
import { PWAInstallButton } from './PwaManager.tsx';

export type ActiveAppView =
  | 'home'
  | 'checker'
  | 'topup'
  | 'payment'
  | 'gallery'
  | 'complaints';

interface NavbarProps {
  activeView: ActiveAppView;
  currentUser: AuthUser | null;
  unreadNotifications: number;
  onOpenAuth: (mode: 'login' | 'register' | 'account') => void;
  onSelectView: (view: ActiveAppView) => void;
  onOpenAdminDashboard?: () => void;
}

const NAV_LINKS: { id: ActiveAppView; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'checker', label: 'Account Checker' },
  { id: 'topup', label: 'Diamond Top-Up' },
  { id: 'payment', label: 'Flexy Payment' },
  { id: 'gallery', label: 'Gallery' },
  { id: 'complaints', label: 'Complaints' },
];

export function Navbar({
  activeView,
  currentUser,
  unreadNotifications,
  onOpenAuth,
  onSelectView,
  onOpenAdminDashboard,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleViewClick = (view: ActiveAppView) => {
    setMobileMenuOpen(false);
    onSelectView(view);
  };

  const isAdmin = currentUser?.role === 'admin';

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#090D12]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-4 py-3 sm:px-6">
        <button
          type="button"
          onClick={() => handleViewClick('home')}
          className="shrink-0 whitespace-nowrap focus-visible:outline-none cursor-pointer"
        >
          <BrandLogo size="sm" showWordmark />
        </button>

        <nav
          aria-label="Primary Navigation"
          className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#94A3B8]"
        >
          {NAV_LINKS.map((item) => {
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

        <div className="flex items-center gap-2.5 shrink-0">
          <div className="hidden sm:inline-flex">
            <PWAInstallButton compact />
          </div>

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
              <span>Admin Dashboard</span>
            </button>
          )}

          {currentUser && unreadNotifications > 0 && (
            <button
              type="button"
              onClick={() => handleViewClick('complaints')}
              aria-label="Unread notifications"
              className="relative inline-flex items-center justify-center rounded-lg border border-[#18B982]/40 bg-[#111820] p-2 text-[#18B982] hover:border-[#18B982] min-h-[40px] min-w-[40px] cursor-pointer"
            >
              <Bell className="h-4 w-4" />
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#18B982] text-[#06090D] text-[10px] font-bold font-mono-tabular flex items-center justify-center">
                {unreadNotifications}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              onOpenAuth(currentUser ? 'account' : 'login')
            }
            className="inline-flex items-center gap-2 rounded-lg bg-[#18B982] px-4 py-2 text-xs sm:text-sm font-semibold text-[#06090D] hover:bg-[#1fd195] transition-colors whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer"
          >
            <User className="h-4 w-4 shrink-0" />
            <span>
              {currentUser ? currentUser.username : 'Sign In'}
            </span>
          </button>

          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex lg:hidden items-center justify-center rounded-lg border border-white/15 bg-[#111820] p-2.5 text-[#F8FAFC] hover:border-[#18B982]/60 min-h-[44px] min-w-[44px] cursor-pointer"
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-white/10 bg-[#090D12] px-4 py-4 space-y-2">
          {NAV_LINKS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleViewClick(item.id)}
              className={`w-full text-left flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium cursor-pointer ${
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
              className="w-full text-left flex items-center gap-2 rounded-lg border border-[#22D3EE]/40 bg-[#111820] px-3 py-2.5 text-sm font-semibold text-[#22D3EE] cursor-pointer"
            >
              <LayoutDashboard className="h-4 w-4" />
              <span>Admin Dashboard</span>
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
                className="flex-1 rounded-lg border border-white/15 py-2.5 text-sm font-medium text-[#F8FAFC] cursor-pointer"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenAuth('register');
                }}
                className="flex-1 rounded-lg bg-[#18B982] py-2.5 text-sm font-semibold text-[#06090D] cursor-pointer"
              >
                Create Account
              </button>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
