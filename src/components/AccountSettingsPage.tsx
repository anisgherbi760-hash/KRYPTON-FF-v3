import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Globe,
  LogOut,
  Moon,
  RefreshCw,
  Save,
  Shield,
  Sparkles,
  Sun,
  User as UserIcon,
} from 'lucide-react';
import React, { useRef, useState } from 'react';
import { apiUrl, getAuthHeaders, readJsonSafe } from '../lib/api.ts';
import {
  useI18n,
  type SupportedLanguage,
  type SupportedTheme,
} from '../lib/i18n.ts';
import type { AuthUser } from '../types/krypton.ts';

interface AccountSettingsPageProps {
  currentUser: AuthUser | null;
  authToken: string | null;
  onBackToHome: () => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onLogout: () => void;
  onUserUpdated: (updatedUser: AuthUser) => void;
  onQuickCheckUid?: (uid: string) => void;
}

// Preset gamer avatars with cyberpunk styles
const PRESET_AVATARS: { id: string; name: string; url: string }[] = [
  {
    id: 'phoenix',
    name: 'Phoenix Neon',
    url: 'https://images.unsplash.com/photo-1566492031773-4f4e44671857?w=160&auto=format&fit=crop&q=80',
  },
  {
    id: 'cyberpunk',
    name: 'Cyber Blade',
    url: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=160&auto=format&fit=crop&q=80',
  },
  {
    id: 'tactical',
    name: 'Elite Ghost',
    url: 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=160&auto=format&fit=crop&q=80',
  },
  {
    id: 'sniper',
    name: 'Viper SpecOps',
    url: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=160&auto=format&fit=crop&q=80',
  },
  {
    id: 'ninja',
    name: 'Shadow Striker',
    url: 'https://images.unsplash.com/photo-1628157582853-a796fa650a6a?w=160&auto=format&fit=crop&q=80',
  },
  {
    id: 'booyah',
    name: 'Booyah Champion',
    url: 'https://images.unsplash.com/photo-1624561172888-ac93c696e10c?w=160&auto=format&fit=crop&q=80',
  },
];

export function AccountSettingsPage({
  currentUser,
  authToken,
  onBackToHome,
  onOpenAuth,
  onLogout,
  onUserUpdated,
  onQuickCheckUid,
}: AccountSettingsPageProps) {
  const { lang, setLang, theme, setTheme, dir, t } = useI18n();

  // Form states
  const [fullName, setFullName] = useState<string>(
    currentUser?.fullName || currentUser?.username || ''
  );
  const [favoriteUid, setFavoriteUid] = useState<string>(
    currentUser?.favoriteUid || ''
  );
  const [avatarUrl, setAvatarUrl] = useState<string>(
    currentUser?.avatarUrl || ''
  );

  // Status feedback
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showSignOutModal, setShowSignOutModal] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Synchronize initial user state if prop changes
  React.useEffect(() => {
    if (currentUser) {
      setFullName(currentUser.fullName || currentUser.username || '');
      setFavoriteUid(currentUser.favoriteUid || '');
      setAvatarUrl(currentUser.avatarUrl || '');
    }
  }, [currentUser]);

  const handleAvatarFileSelected = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate mime type
    const validTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'];
    if (!validTypes.includes(file.type.toLowerCase())) {
      setErrorMessage(
        lang === 'ar'
          ? 'صيغة الصورة غير مدعومة. يرجى اختيار ملف PNG أو JPG أو WEBP أو GIF.'
          : lang === 'fr'
          ? 'Format d’image non pris en charge. Veuillez choisir PNG, JPG, WEBP ou GIF.'
          : 'Unsupported image format. Please select PNG, JPG, WEBP, or GIF.'
      );
      return;
    }

    // Validate size (max 3MB)
    const maxBytes = 3 * 1024 * 1024;
    if (file.size > maxBytes) {
      setErrorMessage(
        lang === 'ar'
          ? 'حجم الصورة يتجاوز الحد الأقصى (3 ميجابايت). يرجى اختيار صورة أصغر.'
          : lang === 'fr'
          ? 'La taille de l’image dépasse 3 Mo. Veuillez sélectionner un fichier plus petit.'
          : 'Image size exceeds 3MB limit. Please choose a smaller image.'
      );
      return;
    }

    setUploadingAvatar(true);
    setErrorMessage(null);

    try {
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result as string;
      try {
        const res = await fetch(apiUrl('/api/user/avatar'), {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            ...getAuthHeaders(authToken),
          },
          body: JSON.stringify({ dataUrl }),
        });

        const parsed = await readJsonSafe<{
          avatarUrl?: string;
          user?: AuthUser;
          error?: string;
        }>(res);

        if (!parsed.ok || !parsed.data) {
          throw new Error(parsed.error || 'Failed to upload avatar');
        }

        if (parsed.data.avatarUrl) {
          setAvatarUrl(parsed.data.avatarUrl);
        }
        if (parsed.data.user) {
          onUserUpdated(parsed.data.user);
        }

          setSuccessMessage(
            lang === 'ar'
              ? 'تم تحديث الصورة الشخصية بنجاح!'
              : lang === 'fr'
              ? 'Photo de profil mise à jour avec succès !'
              : 'Profile picture updated successfully!'
          );
          setTimeout(() => setSuccessMessage(null), 4000);
        } catch (err: unknown) {
          const message =
            err instanceof Error ? err.message : 'Upload failed';
          setErrorMessage(message);
        } finally {
          setUploadingAvatar(false);
        }
      };

      reader.onerror = () => {
        setErrorMessage(
          lang === 'ar' ? 'تعذّر قراءة ملف الصورة.' : 'Failed to read image file.'
        );
        setUploadingAvatar(false);
      };

      reader.readAsDataURL(file);
    } catch {
      setErrorMessage(
        lang === 'ar' ? 'حدث خطأ أثناء معالجة الصورة.' : 'Error processing avatar.'
      );
      setUploadingAvatar(false);
    } finally {
      e.target.value = '';
    }
  };

  const handleSelectPresetAvatar = (presetUrl: string) => {
    setAvatarUrl(presetUrl);
    setSuccessMessage(
      lang === 'ar'
        ? 'تم تحديد الصورة الرمزية، اضغط "حفظ التغييرات" لتأكيدها بحسابك.'
        : lang === 'fr'
        ? 'Avatar sélectionné, cliquez sur "Enregistrer" pour confirmer.'
        : 'Avatar selected, click "Save Changes" to confirm.'
    );
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;

    setSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    // Validate UID format if provided
    const cleanUid = favoriteUid.trim();
    if (cleanUid && !/^\d{6,12}$/.test(cleanUid)) {
      setErrorMessage(
        lang === 'ar'
          ? 'معرف Free Fire (UID) يجب أن يتكون من 6 إلى 12 رقماً.'
          : 'Free Fire UID must be between 6 and 12 digits.'
      );
      setSaving(false);
      return;
    }

    try {
      const res = await fetch(apiUrl('/api/user/profile'), {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(authToken),
        },
        body: JSON.stringify({
          fullName: fullName.trim() || currentUser.username,
          favoriteUid: cleanUid,
          avatarUrl: avatarUrl || '',
          preferredLanguage: lang,
          preferredTheme: theme,
        }),
      });

      const parsed = await readJsonSafe<{ user?: AuthUser; error?: string }>(
        res
      );
      if (!parsed.ok || !parsed.data) {
        throw new Error(parsed.error || t.settings.errorSaving);
      }

      if (parsed.data.user) {
        onUserUpdated(parsed.data.user);
      }

      setSuccessMessage(t.settings.savedSuccessfully);
      setTimeout(() => setSuccessMessage(null), 5000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : t.settings.errorSaving;
      setErrorMessage(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleLanguageChange = (newLang: SupportedLanguage) => {
    setLang(newLang);
    if (currentUser) {
      // Background sync to user profile
      fetch(apiUrl('/api/user/profile'), {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(authToken),
        },
        body: JSON.stringify({ preferredLanguage: newLang }),
      }).catch(() => {});
    }
  };

  const handleThemeChange = (newTheme: SupportedTheme) => {
    setTheme(newTheme);
    if (currentUser) {
      // Background sync to user profile
      fetch(apiUrl('/api/user/profile'), {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(authToken),
        },
        body: JSON.stringify({ preferredTheme: newTheme }),
      }).catch(() => {});
    }
  };

  const BackArrow = dir === 'rtl' ? ArrowRight : ArrowLeft;

  return (
    <div className="relative z-10 py-8 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto w-full">
      {/* Top Header Navigation */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
        <div>
          <button
            type="button"
            onClick={onBackToHome}
            className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#18B982] hover:text-[#1fd195] transition-colors mb-2 cursor-pointer group"
          >
            <BackArrow className="h-4 w-4 transition-transform group-hover:-translate-x-1" />
            <span>{t.settings.backToHome}</span>
          </button>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
            {t.settings.pageTitle}
          </h1>
          <p className="text-xs sm:text-sm text-[#94A3B8] mt-1">
            {t.settings.pageSubtitle}
          </p>
        </div>

        {currentUser && (
          <button
            type="button"
            onClick={() => setShowSignOutModal(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs font-semibold text-red-400 hover:bg-red-500/20 hover:border-red-500/50 transition-colors cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span>{t.nav.signOut}</span>
          </button>
        )}
      </div>

      {/* Guest Alert if not signed in */}
      {!currentUser && (
        <div className="mb-8 rounded-2xl krypton-surface p-6 border-amber-500/30 bg-amber-500/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <UserIcon className="h-8 w-8 text-amber-400 shrink-0" />
            <div>
              <h3 className="text-sm font-bold text-amber-200">
                {lang === 'ar'
                  ? 'أنت تتصفح كزائر'
                  : lang === 'fr'
                  ? 'Vous naviguez en tant qu’invité'
                  : 'You are browsing as a guest'}
              </h3>
              <p className="text-xs text-amber-300/80 mt-0.5">
                {lang === 'ar'
                  ? 'سجّل دخولك لحفظ بيانات ملفك الشخصي وصورتك ومعرفك المفضل. يمكنك تغيير اللغة والمظهر بحرية الآن.'
                  : lang === 'fr'
                  ? 'Connectez-vous pour enregistrer votre profil et UID favori. Vous pouvez ajuster la langue et le thème librement.'
                  : 'Sign in to save your custom profile, avatar, and favorite Free Fire UID. You can still adjust language and theme.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onOpenAuth('login')}
            className="shrink-0 rounded-xl bg-[#18B982] px-5 py-2.5 text-xs font-bold text-[#06090D] hover:bg-[#1fd195] transition-colors cursor-pointer"
          >
            {t.nav.signIn}
          </button>
        </div>
      )}

      {/* Global Success / Error Banners */}
      {successMessage && (
        <div className="mb-6 rounded-xl border border-[#18B982]/40 bg-[#18B982]/10 p-4 flex items-center gap-3 text-sm text-[#18B982] animate-in fade-in">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="mb-6 rounded-xl border border-red-500/40 bg-red-500/10 p-4 flex items-center gap-3 text-sm text-red-400 animate-in fade-in">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: Profile Card & Avatar */}
        <div className="lg:col-span-2 space-y-8">
          {/* Profile Section */}
          <section className="rounded-2xl krypton-surface p-6 sm:p-8 space-y-6">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-[#18B982]/15 border border-[#18B982]/30 flex items-center justify-center text-[#18B982]">
                  <UserIcon className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-bold">
                    {t.settings.profileTab}
                  </h2>
                  <p className="text-xs text-[#94A3B8]">
                    {t.settings.profileDesc}
                  </p>
                </div>
              </div>
            </div>

            {/* Avatar Upload Area */}
            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6 pt-2">
              <div className="relative group shrink-0">
                <div className="h-28 w-28 rounded-2xl overflow-hidden border-2 border-[#18B982]/40 bg-[#111820] shadow-lg shadow-[#18B982]/10 flex items-center justify-center">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={fullName || 'Avatar'}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="h-full w-full flex flex-col items-center justify-center bg-gradient-to-br from-[#111820] to-[#1a232f] text-[#18B982]">
                      <UserIcon className="h-12 w-12" />
                      <span className="text-[10px] font-mono-tabular mt-1 text-[#94A3B8]">
                        KRYPTON
                      </span>
                    </div>
                  )}
                </div>

                {/* Upload Trigger Button */}
                {currentUser && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingAvatar}
                    className="absolute -bottom-2 -right-2 h-9 w-9 rounded-xl bg-[#18B982] text-[#06090D] flex items-center justify-center shadow-md hover:bg-[#1fd195] transition-transform hover:scale-105 cursor-pointer disabled:opacity-50"
                    title={t.settings.changeAvatar}
                  >
                    {uploadingAvatar ? (
                      <RefreshCw className="h-4 w-4 animate-spin" />
                    ) : (
                      <Camera className="h-4 w-4" />
                    )}
                  </button>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={handleAvatarFileSelected}
                />
              </div>

              <div className="space-y-2 text-center sm:text-start flex-1">
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                  <h3 className="font-display font-bold text-base">
                    {fullName || currentUser?.username || 'Guest Player'}
                  </h3>
                  {currentUser?.role === 'admin' && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#22D3EE]/40 bg-[#22D3EE]/15 px-2.5 py-0.5 text-[10px] font-bold text-[#22D3EE]">
                      <Shield className="h-3 w-3" />
                      <span>{currentUser.adminRole || 'ADMIN'}</span>
                    </span>
                  )}
                  {currentUser?.emailVerified && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#18B982]/40 bg-[#18B982]/15 px-2.5 py-0.5 text-[10px] font-bold text-[#18B982]">
                      <Check className="h-3 w-3" />
                      <span>{t.settings.verified}</span>
                    </span>
                  )}
                </div>

                <p className="text-xs text-[#94A3B8]">
                  {currentUser
                    ? t.settings.uploadHint
                    : lang === 'ar'
                    ? 'سجّل دخولك لتغيير ورفع صورتك الشخصية.'
                    : 'Sign in to upload your custom avatar image.'}
                </p>

                {currentUser && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingAvatar}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/5 px-3 py-1.5 text-xs font-semibold hover:bg-white/10 transition-colors cursor-pointer mt-1"
                  >
                    <Camera className="h-3.5 w-3.5 text-[#18B982]" />
                    <span>{t.settings.changeAvatar}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Quick Preset Avatars Picker */}
            {currentUser && (
              <div className="pt-2 border-t border-white/10 space-y-3">
                <label className="text-xs font-semibold text-[#94A3B8] block">
                  {t.settings.defaultAvatars}
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
                  {PRESET_AVATARS.map((preset) => {
                    const isSelected = avatarUrl === preset.url;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleSelectPresetAvatar(preset.url)}
                        className={`relative rounded-xl overflow-hidden aspect-square border-2 transition-all cursor-pointer group ${
                          isSelected
                            ? 'border-[#18B982] ring-2 ring-[#18B982]/40 scale-105'
                            : 'border-white/15 hover:border-[#18B982]/60'
                        }`}
                      >
                        <img
                          src={preset.url}
                          alt={preset.name}
                          className="h-full w-full object-cover group-hover:scale-110 transition-transform duration-300"
                        />
                        {isSelected && (
                          <div className="absolute inset-0 bg-[#18B982]/30 flex items-center justify-center">
                            <Check className="h-5 w-5 text-white font-bold" />
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Profile Inputs Form */}
            {currentUser ? (
              <form onSubmit={handleSaveProfile} className="space-y-4 pt-2">
                <div>
                  <label className="block text-xs font-semibold text-[#94A3B8] mb-1.5">
                    {t.settings.displayName}
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={t.settings.displayNamePlaceholder}
                    maxLength={60}
                    className="w-full rounded-xl border border-white/15 bg-[#111820]/90 px-4 py-2.5 text-sm font-medium focus:border-[#18B982] focus:outline-none transition-colors"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold text-[#94A3B8]">
                      {t.settings.email}
                    </label>
                    <span className="text-[11px] font-mono-tabular text-amber-400">
                      🔒 Read-Only
                    </span>
                  </div>
                  <input
                    type="email"
                    value={currentUser.email}
                    readOnly
                    disabled
                    className="w-full rounded-xl border border-white/10 bg-black/40 px-4 py-2.5 text-sm font-mono-tabular text-[#94A3B8] cursor-not-allowed select-all"
                  />
                  <p className="text-[11px] text-[#94A3B8]/80 mt-1">
                    {t.settings.emailReadOnlyNotice}
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#94A3B8] mb-1.5">
                    {t.settings.favoriteUid}
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={favoriteUid}
                      onChange={(e) =>
                        setFavoriteUid(e.target.value.replace(/\D/g, '').slice(0, 12))
                      }
                      placeholder={t.settings.favoriteUidPlaceholder}
                      className="flex-1 rounded-xl border border-white/15 bg-[#111820]/90 px-4 py-2.5 text-sm font-mono-tabular focus:border-[#18B982] focus:outline-none transition-colors"
                    />
                    {favoriteUid && onQuickCheckUid && (
                      <button
                        type="button"
                        onClick={() => onQuickCheckUid(favoriteUid)}
                        className="rounded-xl border border-[#22D3EE]/40 bg-[#22D3EE]/10 px-3 py-2 text-xs font-semibold text-[#22D3EE] hover:bg-[#22D3EE]/20 transition-colors cursor-pointer"
                        title="Test UID in Checker"
                      >
                        {lang === 'ar' ? 'فحص الآن' : 'Test UID'}
                      </button>
                    )}
                  </div>
                </div>

                <div className="pt-4 flex items-center justify-end">
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#18B982] px-6 py-3 text-sm font-bold text-[#06090D] hover:bg-[#1fd195] transition-all hover:scale-[1.02] shadow-lg shadow-[#18B982]/20 cursor-pointer disabled:opacity-50"
                  >
                    {saving ? (
                      <>
                        <RefreshCw className="h-4 w-4 animate-spin" />
                        <span>{t.settings.saving}</span>
                      </>
                    ) : (
                      <>
                        <Save className="h-4 w-4" />
                        <span>{t.settings.saveChanges}</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            ) : (
              <div className="pt-2 text-center py-6 text-xs text-[#94A3B8]">
                {lang === 'ar'
                  ? 'سجّل دخولك لحفظ بيانات ملفك الشخصي.'
                  : 'Please sign in to view and edit your profile.'}
              </div>
            )}
          </section>

          {/* Account Details & Badges */}
          {currentUser && (
            <section className="rounded-2xl krypton-surface p-6 sm:p-8 space-y-4">
              <h3 className="font-display font-bold text-sm tracking-wide uppercase text-[#94A3B8]">
                {lang === 'ar' ? 'بيانات الحساب والنظام' : 'Account System Info'}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="rounded-xl bg-white/5 p-3.5 border border-white/5 space-y-1">
                  <span className="text-[#94A3B8] block">
                    {t.settings.accountStatus}
                  </span>
                  <div className="flex items-center gap-2 font-semibold">
                    <span className="h-2 w-2 rounded-full bg-[#18B982] animate-pulse" />
                    <span>{currentUser.status === 'suspended' ? t.settings.suspended : t.settings.active}</span>
                  </div>
                </div>

                <div className="rounded-xl bg-white/5 p-3.5 border border-white/5 space-y-1">
                  <span className="text-[#94A3B8] block">
                    {t.settings.authProvider}
                  </span>
                  <div className="font-semibold capitalize text-[#22D3EE]">
                    {currentUser.authProvider || 'Firebase / Local'}
                  </div>
                </div>

                <div className="rounded-xl bg-white/5 p-3.5 border border-white/5 space-y-1">
                  <span className="text-[#94A3B8] block">
                    {t.settings.joinedAt}
                  </span>
                  <div className="font-mono-tabular font-medium text-[#F8FAFC]">
                    {currentUser.createdAt
                      ? new Date(currentUser.createdAt).toLocaleDateString(
                          lang === 'ar' ? 'ar-DZ' : 'en-US',
                          { year: 'numeric', month: 'long', day: 'numeric' }
                        )
                      : '—'}
                  </div>
                </div>

                <div className="rounded-xl bg-white/5 p-3.5 border border-white/5 space-y-1">
                  <span className="text-[#94A3B8] block">
                    {lang === 'ar' ? 'آخر تسجيل دخول' : 'Last Login'}
                  </span>
                  <div className="font-mono-tabular font-medium text-[#F8FAFC]">
                    {currentUser.lastLoginAt
                      ? new Date(currentUser.lastLoginAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : '—'}
                  </div>
                </div>
              </div>
            </section>
          )}
        </div>

        {/* Right Column: Language, Appearance & Theme Controls */}
        <div className="space-y-8">
          {/* Language Selection Card */}
          <section className="rounded-2xl krypton-surface p-6 space-y-4">
            <div className="flex items-center gap-3 border-b border-white/10 pb-3">
              <div className="h-9 w-9 rounded-xl bg-[#22D3EE]/15 border border-[#22D3EE]/30 flex items-center justify-center text-[#22D3EE]">
                <Globe className="h-4 w-4" />
              </div>
              <div>
                <h3 className="font-display font-bold text-base">
                  {t.settings.languageTitle}
                </h3>
                <p className="text-[11px] text-[#94A3B8]">
                  {t.settings.languageDesc}
                </p>
              </div>
            </div>

            <div className="space-y-2.5 pt-1">
              {/* Arabic */}
              <button
                type="button"
                onClick={() => handleLanguageChange('ar')}
                className={`w-full flex items-center justify-between p-3.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                  lang === 'ar'
                    ? 'border-[#18B982] bg-[#18B982]/15 text-[#18B982] shadow-sm shadow-[#18B982]/20'
                    : 'border-white/10 bg-white/5 hover:bg-white/10 text-[#F8FAFC]'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span className="text-base">🇸🇦</span>
                  <div className="text-start">
                    <div>{t.settings.arabic}</div>
                    <span className="text-[10px] font-normal text-[#94A3B8]">
                      الاتجاه من اليمين إلى اليسار (RTL)
                    </span>
                  </div>
                </div>
                {lang === 'ar' && <Check className="h-4 w-4 shrink-0" />}
              </button>

              {/* English */}
              <button
                type="button"
                onClick={() => handleLanguageChange('en')}
                className={`w-full flex items-center justify-between p-3.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                  lang === 'en'
                    ? 'border-[#18B982] bg-[#18B982]/15 text-[#18B982] shadow-sm shadow-[#18B982]/20'
                    : 'border-white/10 bg-white/5 hover:bg-white/10 text-[#F8FAFC]'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span className="text-base">🇬🇧</span>
                  <div className="text-start">
                    <div>{t.settings.english}</div>
                    <span className="text-[10px] font-normal text-[#94A3B8]">
                      Left-to-Right layout (LTR)
                    </span>
                  </div>
                </div>
                {lang === 'en' && <Check className="h-4 w-4 shrink-0" />}
              </button>

              {/* French */}
              <button
                type="button"
                onClick={() => handleLanguageChange('fr')}
                className={`w-full flex items-center justify-between p-3.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                  lang === 'fr'
                    ? 'border-[#18B982] bg-[#18B982]/15 text-[#18B982] shadow-sm shadow-[#18B982]/20'
                    : 'border-white/10 bg-white/5 hover:bg-white/10 text-[#F8FAFC]'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span className="text-base">🇫🇷</span>
                  <div className="text-start">
                    <div>{t.settings.french}</div>
                    <span className="text-[10px] font-normal text-[#94A3B8]">
                      Disposition de gauche à droite (LTR)
                    </span>
                  </div>
                </div>
                {lang === 'fr' && <Check className="h-4 w-4 shrink-0" />}
              </button>
            </div>
          </section>

          {/* Appearance & Brightness Selection Card */}
          <section className="rounded-2xl krypton-surface p-6 space-y-4">
            <div className="flex items-center gap-3 border-b border-white/10 pb-3">
              <div className="h-9 w-9 rounded-xl bg-[#9333EA]/15 border border-[#9333EA]/30 flex items-center justify-center text-[#9333EA]">
                <Sun className="h-4 w-4" />
              </div>
              <div>
                <h3 className="font-display font-bold text-base">
                  {t.settings.appearanceTitle}
                </h3>
                <p className="text-[11px] text-[#94A3B8]">
                  {t.settings.appearanceDesc}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              {/* Dark Mode */}
              <button
                type="button"
                onClick={() => handleThemeChange('dark')}
                className={`flex flex-col items-start justify-between p-4 rounded-xl border text-xs transition-all cursor-pointer ${
                  theme === 'dark'
                    ? 'border-[#18B982] bg-[#18B982]/15 text-[#18B982] shadow-md shadow-[#18B982]/15 scale-[1.02]'
                    : 'border-white/10 bg-white/5 hover:bg-white/10 text-[#F8FAFC]'
                }`}
              >
                <div className="flex items-center justify-between w-full mb-3">
                  <div className="h-8 w-8 rounded-lg bg-black/60 flex items-center justify-center text-amber-300">
                    <Moon className="h-4 w-4" />
                  </div>
                  {theme === 'dark' && <Check className="h-4 w-4" />}
                </div>
                <div className="text-start space-y-1">
                  <span className="font-bold block text-sm">
                    {t.settings.darkMode}
                  </span>
                  <p className="text-[10px] text-[#94A3B8] leading-tight">
                    {t.settings.darkModeDesc}
                  </p>
                </div>
              </button>

              {/* Light Mode */}
              <button
                type="button"
                onClick={() => handleThemeChange('light')}
                className={`flex flex-col items-start justify-between p-4 rounded-xl border text-xs transition-all cursor-pointer ${
                  theme === 'light'
                    ? 'border-[#18B982] bg-[#18B982]/15 text-[#18B982] shadow-md shadow-[#18B982]/15 scale-[1.02]'
                    : 'border-white/10 bg-white/5 hover:bg-white/10 text-[#F8FAFC]'
                }`}
              >
                <div className="flex items-center justify-between w-full mb-3">
                  <div className="h-8 w-8 rounded-lg bg-amber-500/20 flex items-center justify-center text-amber-400">
                    <Sun className="h-4 w-4" />
                  </div>
                  {theme === 'light' && <Check className="h-4 w-4" />}
                </div>
                <div className="text-start space-y-1">
                  <span className="font-bold block text-sm">
                    {t.settings.lightMode}
                  </span>
                  <p className="text-[10px] text-[#94A3B8] leading-tight">
                    {t.settings.lightModeDesc}
                  </p>
                </div>
              </button>
            </div>

            {/* Note on 3D Background */}
            <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-3 text-[11px] text-cyan-200 flex items-start gap-2.5">
              <Sparkles className="h-4 w-4 text-cyan-400 shrink-0 mt-0.5" />
              <span>
                {lang === 'ar'
                  ? 'ملاحظة: الخلفية ثلاثية الأبعاد التفاعلية تظل نشطة ومتحركة دائماً في كلا الوضعين دون انقطاع.'
                  : lang === 'fr'
                  ? 'Remarque : L’arrière-plan 3D interactif reste fluide et animé en continu dans les deux modes.'
                  : 'Notice: The interactive 3D animated DNA background continues animating live in both modes.'}
              </span>
            </div>
          </section>
        </div>
      </div>

      {/* Confirmation Sign Out Modal */}
      {showSignOutModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="w-full max-w-sm rounded-2xl krypton-surface p-6 border-red-500/30 space-y-4">
            <div className="flex items-center gap-3 text-red-400">
              <div className="h-10 w-10 rounded-xl bg-red-500/20 flex items-center justify-center">
                <LogOut className="h-5 w-5" />
              </div>
              <h3 className="font-bold text-base">
                {t.nav.signOut}
              </h3>
            </div>
            <p className="text-xs text-[#94A3B8] leading-relaxed">
              {t.settings.signOutConfirm}
            </p>
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowSignOutModal(false)}
                className="flex-1 rounded-xl border border-white/15 py-2.5 text-xs font-semibold hover:bg-white/5 transition-colors cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowSignOutModal(false);
                  onLogout();
                }}
                className="flex-1 rounded-xl bg-red-500 py-2.5 text-xs font-bold text-white hover:bg-red-600 transition-colors cursor-pointer"
              >
                {t.nav.signOut}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
