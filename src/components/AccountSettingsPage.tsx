import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  Dna,
  Gift,
  Globe,
  LogOut,
  Moon,
  Music,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  Shield,
  Sparkles,
  Sun,
  User as UserIcon,
  Volume2,
  Wand2,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { apiUrl, getAuthHeaders, readJsonSafe } from '../lib/api.ts';
import {
  MUSIC_TRACKS,
  kryptonAudioEngine,
  loadMusicSettings,
  saveMusicSettings,
} from '../lib/audioEngine.ts';
import {
  useI18n,
  type SupportedLanguage,
  type SupportedTheme,
} from '../lib/i18n.ts';
import type {
  AuthUser,
  AvatarPresetItem,
  DnaCardRecord,
  GameType,
  MusicSettings,
  MusicTrackId,
  PointTransaction,
  PublicAppConfig,
} from '../types/krypton.ts';
import { resolveAvatarSrc, UserAvatar } from './UserAvatar.tsx';

interface AccountSettingsPageProps {
  currentUser: AuthUser | null;
  authToken: string | null;
  avatarPresets?: AvatarPresetItem[];
  publicConfig?: PublicAppConfig | null;
  musicSettings?: MusicSettings;
  onMusicSettingsChange?: (next: MusicSettings) => void;
  onUserWalletUpdated?: (ffPoints: number, pubgPoints: number) => void;
  onBackToHome: () => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onLogout: () => void;
  onUserUpdated: (updatedUser: AuthUser) => void;
  onQuickCheckUid?: (uid: string) => void;
}

export type AvatarStyleCategory = 'all' | '3d_cartoon' | 'anime' | 'gaming';

export interface PresetAvatar {
  id: string;
  name: string;
  category: '3d_cartoon' | 'anime' | 'gaming';
  badge: string;
  url: string;
}

// Preset gamer avatars categorized by style
const PRESET_AVATARS: PresetAvatar[] = [
  // 3D Cartoon (Pixar / Overwatch 3D animation style)
  {
    id: 'phoenix',
    name: 'Phoenix Neon',
    category: '3d_cartoon',
    badge: '3D Cartoon',
    url: '/assets/cartoon/cartoon_phoenix_avatar.jpg',
  },
  {
    id: 'cyberblade',
    name: 'Cyber Blade',
    category: '3d_cartoon',
    badge: '3D Cartoon',
    url: '/assets/cartoon/cartoon_cyberblade_avatar.jpg',
  },
  {
    id: 'ghost',
    name: 'Elite Ghost',
    category: '3d_cartoon',
    badge: '3D Cartoon',
    url: '/assets/cartoon/cartoon_ghost_avatar.jpg',
  },
  {
    id: 'viper',
    name: 'Viper SpecOps',
    category: '3d_cartoon',
    badge: '3D Cartoon',
    url: '/assets/cartoon/cartoon_viper_avatar.jpg',
  },
  {
    id: 'valkyrie',
    name: 'Valkyrie Striker',
    category: '3d_cartoon',
    badge: '3D Cartoon',
    url: '/assets/cartoon/cartoon_valkyrie_avatar.jpg',
  },
  {
    id: 'booyah',
    name: 'Booyah Champion',
    category: '3d_cartoon',
    badge: '3D Cartoon',
    url: '/assets/cartoon/cartoon_booyah_avatar.jpg',
  },
  // Anime Style (Japanese cel-shaded battle royale anime art)
  {
    id: 'anime_ninja',
    name: 'Shinobi Flame',
    category: 'anime',
    badge: 'Anime',
    url: '/assets/cartoon/anime_ninja_avatar.jpg',
  },
  {
    id: 'anime_cyber',
    name: 'Cyber Valkyrie',
    category: 'anime',
    badge: 'Anime',
    url: '/assets/cartoon/anime_cyber_avatar.jpg',
  },
  // Gaming Avatar (Cyberpunk esports neon operative)
  {
    id: 'gaming_mecha',
    name: 'Mecha Cyborg',
    category: 'gaming',
    badge: 'Gaming',
    url: '/assets/cartoon/gaming_mecha_avatar.jpg',
  },
];

export function AccountSettingsPage({
  currentUser,
  authToken,
  avatarPresets,
  publicConfig,
  musicSettings,
  onMusicSettingsChange,
  onUserWalletUpdated,
  onBackToHome,
  onOpenAuth,
  onLogout,
  onUserUpdated,
  onQuickCheckUid,
}: AccountSettingsPageProps) {
  const { lang, setLang, theme, setTheme, dir, t } = useI18n();

  const activePresetAvatars: PresetAvatar[] = React.useMemo(() => {
    if (avatarPresets && avatarPresets.length > 0) {
      const enabled = avatarPresets.filter((p) => p.active !== false);
      if (enabled.length > 0) {
        return enabled.map((p) => ({
          id: p.id,
          name: p.name,
          category: p.category,
          badge: p.badge,
          url: p.url,
        }));
      }
    }
    return PRESET_AVATARS;
  }, [avatarPresets]);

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

  // Dual Wallets, Referrals & DNA Cards
  const [walletTransactions, setWalletTransactions] = useState<PointTransaction[]>([]);
  const [invitedCount, setInvitedCount] = useState<number>(currentUser?.referredCount ?? 0);
  const [dnaCards, setDnaCards] = useState<DnaCardRecord[]>([]);
  const [loadingWallet, setLoadingWallet] = useState(false);
  const [redeemCodeInput, setRedeemCodeInput] = useState('');
  const [redeemGameChoice, setRedeemGameChoice] = useState<GameType>('freefire');
  const [redeemingCode, setRedeemingCode] = useState(false);
  const [redeemError, setRedeemError] = useState<string | null>(null);
  const [redeemSuccess, setRedeemSuccess] = useState<string | null>(null);
  const [copiedReferral, setCopiedReferral] = useState(false);

  // Background Music Settings (strictly inside Settings)
  const [localMusicSettings, setLocalMusicSettings] = useState<MusicSettings>(() =>
    loadMusicSettings()
  );
  const effectiveMusicSettings = musicSettings || localMusicSettings;

  const updateMusicSettings = (patch: Partial<MusicSettings>) => {
    const next: MusicSettings = {
      ...effectiveMusicSettings,
      ...patch,
    };
    setLocalMusicSettings(next);
    saveMusicSettings(next);
    kryptonAudioEngine.apply(next, publicConfig?.musicEnabled !== false);
    if (onMusicSettingsChange) {
      onMusicSettingsChange(next);
    }
  };

  // Status feedback
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [savingAvatarUrl, setSavingAvatarUrl] = useState<string | null>(null);
  const [presetLoadedMap, setPresetLoadedMap] = useState<Record<string, boolean>>({});
  const [presetErrorMap, setPresetErrorMap] = useState<Record<string, boolean>>({});
  const [selectedCategory, setSelectedCategory] =
    useState<AvatarStyleCategory>('all');
  const [stylizeOptionsOpen, setStylizeOptionsOpen] = useState<boolean>(false);
  const [selectedStyle, setSelectedStyle] = useState<
    '3d_cartoon' | 'anime' | 'gaming'
  >('3d_cartoon');
  const [stylizing, setStylizing] = useState<boolean>(false);
  const [reverting, setReverting] = useState<boolean>(false);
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

  const onUserWalletUpdatedRef = useRef(onUserWalletUpdated);
  onUserWalletUpdatedRef.current = onUserWalletUpdated;

  const currentUserId = currentUser?.id ?? null;

  const loadMyWalletData = React.useCallback(async () => {
    if (!currentUserId) return;
    setLoadingWallet(true);
    try {
      const res = await fetch(apiUrl('/api/wallets/me'), {
        credentials: 'include',
        headers: getAuthHeaders(authToken),
      });
      const parsed = await readJsonSafe<{
        ffPoints?: number;
        pubgPoints?: number;
        invitedCount?: number;
        transactions?: PointTransaction[];
        dnaCards?: DnaCardRecord[];
      }>(res);
      if (parsed.ok && parsed.data) {
        if (parsed.data.transactions) setWalletTransactions(parsed.data.transactions);
        if (typeof parsed.data.invitedCount === 'number') {
          setInvitedCount(parsed.data.invitedCount);
        }
        if (parsed.data.dnaCards) setDnaCards(parsed.data.dnaCards);
        if (
          typeof parsed.data.ffPoints === 'number' &&
          typeof parsed.data.pubgPoints === 'number' &&
          onUserWalletUpdatedRef.current
        ) {
          onUserWalletUpdatedRef.current(
            parsed.data.ffPoints,
            parsed.data.pubgPoints
          );
        }
      }
    } catch {
      // ignore offline
    } finally {
      setLoadingWallet(false);
    }
  }, [currentUserId, authToken]);

  useEffect(() => {
    if (currentUserId) {
      void loadMyWalletData();
    }
  }, [currentUserId, loadMyWalletData]);

  const handleCopyReferralLink = async () => {
    if (!currentUser?.referralCode) return;
    const shareUrl = `${window.location.origin}/?ref=${encodeURIComponent(
      currentUser.referralCode
    )}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedReferral(true);
      setTimeout(() => setCopiedReferral(false), 2500);
    } catch {
      // ignore clipboard restriction
    }
  };

  const handleRedeemReferral = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    const cleanCode = redeemCodeInput.trim().toUpperCase();
    if (!cleanCode) {
      setRedeemError(
        lang === 'ar' ? 'أدخل رمز الدعوة أولاً.' : 'Please enter a referral code.'
      );
      return;
    }
    setRedeemingCode(true);
    setRedeemError(null);
    setRedeemSuccess(null);
    try {
      const res = await fetch(apiUrl('/api/referrals/redeem'), {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(authToken),
        },
        body: JSON.stringify({
          referralCode: cleanCode,
          gameContext: redeemGameChoice,
        }),
      });
      const parsed = await readJsonSafe<{
        ok?: boolean;
        game?: GameType;
        bonusPoints?: number;
        ffPoints?: number;
        pubgPoints?: number;
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data) {
        setRedeemError(
          parsed.error ||
            (lang === 'ar'
              ? 'تعذر تفعيل رمز الدعوة.'
              : 'Failed to redeem referral code.')
        );
        return;
      }
      const nextFf =
        typeof parsed.data.ffPoints === 'number'
          ? parsed.data.ffPoints
          : currentUser.ffPoints ?? 0;
      const nextPubg =
        typeof parsed.data.pubgPoints === 'number'
          ? parsed.data.pubgPoints
          : currentUser.pubgPoints ?? 0;
      onUserUpdated({
        ...currentUser,
        ffPoints: nextFf,
        pubgPoints: nextPubg,
        referredByUserId: currentUser.referredByUserId || 'redeemed',
        referralContext: parsed.data.game ?? redeemGameChoice,
      });
      const bonus = parsed.data.bonusPoints ?? publicConfig?.referralBonusPoints ?? 10;
      const targetWalletLabel =
        (parsed.data.game ?? redeemGameChoice) === 'pubg' ? 'PUBG Mobile' : 'Free Fire';
      setRedeemSuccess(
        lang === 'ar'
          ? `تم تفعيل الدعوة وإضافة +${bonus} نقطة إلى محفظة ${targetWalletLabel}!`
          : `Referral redeemed! +${bonus} points credited to your ${targetWalletLabel} wallet.`
      );
      setRedeemCodeInput('');
      void loadMyWalletData();
    } catch {
      setRedeemError(
        lang === 'ar' ? 'تعذر الاتصال بالخادم.' : 'Network connection failed.'
      );
    } finally {
      setRedeemingCode(false);
    }
  };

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
              ? 'تم رفع وحفظ صورتك الشخصية بنجاح!'
              : lang === 'fr'
              ? 'Photo de profil téléversée avec succès !'
              : 'Profile picture uploaded successfully!'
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

  const handleSelectPresetAvatar = async (presetUrl: string) => {
    if (savingAvatarUrl || uploadingAvatar || stylizing || reverting) return;
    if (!currentUser) {
      setAvatarUrl(presetUrl);
      return;
    }

    const previousLocalAvatar = avatarUrl;
    setSavingAvatarUrl(presetUrl);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const res = await fetch(apiUrl('/api/user/profile'), {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(authToken),
        },
        body: JSON.stringify({ avatarUrl: presetUrl }),
      });

      const parsed = await readJsonSafe<{ user?: AuthUser; error?: string }>(
        res
      );

      if (!parsed.ok || !parsed.data?.user) {
        throw new Error(
          parsed.error ||
            parsed.data?.error ||
            (lang === 'ar'
              ? 'تعذّر حفظ الصورة الرمزية في قاعدة البيانات.'
              : 'Failed to save avatar to database.')
        );
      }

      const persistedUser = parsed.data.user;
      setAvatarUrl(persistedUser.avatarUrl || presetUrl);
      onUserUpdated(persistedUser);

      setSuccessMessage(
        lang === 'ar'
          ? 'تم اختيار وحفظ الصورة الرمزية في حسابك بنجاح!'
          : lang === 'fr'
          ? 'Avatar sélectionné et enregistré avec succès !'
          : 'Avatar selected and saved to your profile!'
      );
      setTimeout(() => setSuccessMessage(null), 3500);
    } catch (err: unknown) {
      setAvatarUrl(previousLocalAvatar);
      setErrorMessage(
        err instanceof Error
          ? err.message
          : lang === 'ar'
          ? 'تعذّر حفظ الصورة الرمزية.'
          : 'Failed to save selected avatar.'
      );
    } finally {
      setSavingAvatarUrl(null);
    }
  };

  const handleStylizeAvatar = async (style: '3d_cartoon' | 'anime' | 'gaming') => {
    if (!currentUser) return;
    setStylizing(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const res = await fetch(apiUrl('/api/user/avatar/stylize'), {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(authToken),
        },
        body: JSON.stringify({ style }),
      });

      const parsed = await readJsonSafe<{
        avatarUrl?: string;
        user?: AuthUser;
        error?: string;
      }>(res);

      if (!parsed.ok || !parsed.data) {
        throw new Error(parsed.error || 'Failed to stylize avatar');
      }

      if (parsed.data.avatarUrl) {
        setAvatarUrl(parsed.data.avatarUrl);
      }
      if (parsed.data.user) {
        onUserUpdated(parsed.data.user);
      }

      const styleNames: Record<string, string> = {
        '3d_cartoon': lang === 'ar' ? '3D كرتوني' : '3D Cartoon',
        'anime': lang === 'ar' ? 'أنمي ياباني' : 'Anime',
        'gaming': lang === 'ar' ? 'أفاتار سيبراني' : 'Gaming Avatar',
      };

      setSuccessMessage(
        lang === 'ar'
          ? `تم تحويل الصورة بنجاح إلى نمط ${styleNames[style]}!`
          : lang === 'fr'
          ? 'Photo transformée avec succès !'
          : `Avatar transformed to ${styleNames[style]} successfully!`
      );
      setStylizeOptionsOpen(false);
      setTimeout(() => setSuccessMessage(null), 5000);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Error converting avatar.'
      );
    } finally {
      setStylizing(false);
    }
  };

  const handleRevertAvatar = async () => {
    if (!currentUser || !currentUser.previousAvatarUrl) return;
    setReverting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const res = await fetch(apiUrl('/api/user/avatar/revert'), {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(authToken),
        },
      });

      const parsed = await readJsonSafe<{
        avatarUrl?: string;
        user?: AuthUser;
        error?: string;
      }>(res);

      if (!parsed.ok || !parsed.data) {
        throw new Error(parsed.error || 'Failed to revert avatar');
      }

      if (parsed.data.avatarUrl) {
        setAvatarUrl(parsed.data.avatarUrl);
      }
      if (parsed.data.user) {
        onUserUpdated(parsed.data.user);
      }

      setSuccessMessage(
        lang === 'ar'
          ? 'تمت استعادة الصورة السابقة بنجاح!'
          : lang === 'fr'
          ? 'Photo précédente restaurée avec succès !'
          : 'Previous avatar restored successfully!'
      );
      setTimeout(() => setSuccessMessage(null), 4000);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Error reverting avatar.'
      );
    } finally {
      setReverting(false);
    }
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
        setAvatarUrl(parsed.data.user.avatarUrl || '');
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
    <div className="relative z-10 py-6 sm:py-8 px-3 sm:px-6 lg:px-8 max-w-5xl mx-auto w-full">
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-8">
        {/* Left Column: Profile Card & Avatar */}
        <div className="lg:col-span-2 min-w-0 space-y-6 sm:space-y-8">
          {/* Profile Section */}
          <section className="rounded-2xl krypton-surface p-4 sm:p-6 lg:p-8 space-y-6">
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
            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5 sm:gap-6 pt-2">
              <div className="relative group shrink-0">
                <div className="relative">
                  <UserAvatar
                    src={avatarUrl}
                    fallbackSrc={currentUser?.previousAvatarUrl || undefined}
                    name={fullName || currentUser?.username || 'Player'}
                    size="xl"
                    shape="rounded"
                    className="border-2 border-[#18B982]/40 bg-[#111820] shadow-lg shadow-[#18B982]/10"
                  />
                  {(uploadingAvatar || Boolean(savingAvatarUrl) || stylizing || reverting) && (
                    <div className="absolute inset-0 z-20 rounded-2xl bg-black/60 backdrop-blur-[1px] flex items-center justify-center">
                      <RefreshCw className="h-6 w-6 animate-spin text-[#18B982]" />
                    </div>
                  )}
                </div>

                {/* Upload Trigger Button */}
                {currentUser && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingAvatar || Boolean(savingAvatarUrl)}
                    className="absolute -bottom-2 -end-2 z-30 h-10 w-10 rounded-xl bg-[#18B982] text-[#06090D] flex items-center justify-center shadow-md hover:bg-[#1fd195] transition-transform hover:scale-105 cursor-pointer disabled:opacity-50"
                    title={t.settings.changeAvatar}
                    aria-label={t.settings.changeAvatar}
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
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                    {/* Upload button */}
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploadingAvatar || Boolean(savingAvatarUrl)}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/5 px-3 py-2 text-xs font-semibold hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Camera className="h-3.5 w-3.5 text-[#18B982]" />
                      <span>{t.settings.changeAvatar}</span>
                    </button>

                    {/* AI Cartoon Stylizer trigger */}
                    <button
                      type="button"
                      onClick={() => setStylizeOptionsOpen((prev) => !prev)}
                      className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                        stylizeOptionsOpen
                          ? 'border-[#22D3EE] bg-[#22D3EE]/20 text-[#22D3EE]'
                          : 'border-[#22D3EE]/30 bg-[#22D3EE]/10 text-[#22D3EE] hover:bg-[#22D3EE]/15'
                      }`}
                    >
                      <Wand2 className="h-3.5 w-3.5 text-[#22D3EE]" />
                      <span>
                        {lang === 'ar'
                          ? 'تحويل لكرتون (AI)'
                          : lang === 'fr'
                          ? 'Cartooniser (IA)'
                          : 'Cartoonize (AI)'}
                      </span>
                    </button>

                    {/* Revert to previous photo button */}
                    {currentUser.previousAvatarUrl && (
                      <button
                        type="button"
                        onClick={handleRevertAvatar}
                        disabled={reverting || Boolean(savingAvatarUrl)}
                        className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 transition-colors cursor-pointer disabled:opacity-50"
                        title={
                          lang === 'ar'
                            ? 'استعادة صورتك الشخصية السابقة'
                            : 'Revert to previous avatar'
                        }
                      >
                        {reverting ? (
                          <RefreshCw className="h-3.5 w-3.5 animate-spin text-amber-400" />
                        ) : (
                          <RotateCcw className="h-3.5 w-3.5 text-amber-400" />
                        )}
                        <span>
                          {lang === 'ar'
                            ? 'إعادة الصورة السابقة'
                            : lang === 'fr'
                            ? 'Restaurer précédente'
                            : 'Restore Previous'}
                        </span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* AI Cartoon Stylizer Expandable Panel */}
            {currentUser && stylizeOptionsOpen && (
              <div className="rounded-xl border border-[#22D3EE]/30 bg-[#22D3EE]/5 p-4 space-y-3 animate-in fade-in duration-200">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#22D3EE]">
                    <Sparkles className="h-4 w-4" />
                    <span>
                      {lang === 'ar'
                        ? 'تحويل صورتك الشخصية إلى نمط كرتوني احترافي'
                        : 'Transform Your Photo into a Cartoon Gamer Avatar'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStylizeOptionsOpen(false)}
                    className="text-xs text-[#94A3B8] hover:text-white cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
                <p className="text-[11px] text-[#94A3B8]">
                  {lang === 'ar'
                    ? 'اختر النمط المطلوب لتحويل صورتك الشخصية الحالية باستخدام الذكاء الاصطناعي مع حفظ ملامحك وهويتك:'
                    : 'Choose your desired aesthetic to transform your portrait into a stylized gamer avatar:'}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                  {/* 3D Cartoon */}
                  <button
                    type="button"
                    onClick={() => setSelectedStyle('3d_cartoon')}
                    className={`p-3 rounded-xl border text-start transition-all cursor-pointer ${
                      selectedStyle === '3d_cartoon'
                        ? 'border-[#18B982] bg-[#18B982]/15 text-[#18B982] ring-1 ring-[#18B982]'
                        : 'border-white/10 bg-white/5 hover:bg-white/10 text-[#F8FAFC]'
                    }`}
                  >
                    <div className="font-bold text-xs flex items-center justify-between mb-1">
                      <span>🎨 3D Cartoon</span>
                      {selectedStyle === '3d_cartoon' && <Check className="h-3.5 w-3.5" />}
                    </div>
                    <p className="text-[10px] text-[#94A3B8] leading-tight">
                      {lang === 'ar'
                        ? 'أسلوب ثلاثي الأبعاد مجسم مثل ألعاب Overwatch و Pixar'
                        : 'Pixar / Overwatch 3D animation video game style'}
                    </p>
                  </button>

                  {/* Anime */}
                  <button
                    type="button"
                    onClick={() => setSelectedStyle('anime')}
                    className={`p-3 rounded-xl border text-start transition-all cursor-pointer ${
                      selectedStyle === 'anime'
                        ? 'border-[#22D3EE] bg-[#22D3EE]/15 text-[#22D3EE] ring-1 ring-[#22D3EE]'
                        : 'border-white/10 bg-white/5 hover:bg-white/10 text-[#F8FAFC]'
                    }`}
                  >
                    <div className="font-bold text-xs flex items-center justify-between mb-1">
                      <span>⚡ Anime</span>
                      {selectedStyle === 'anime' && <Check className="h-3.5 w-3.5" />}
                    </div>
                    <p className="text-[10px] text-[#94A3B8] leading-tight">
                      {lang === 'ar'
                        ? 'رسوم أنمي يابانية حادة ومظللة بألوان حيوية'
                        : 'Japanese cel-shaded anime battle royale art style'}
                    </p>
                  </button>

                  {/* Gaming */}
                  <button
                    type="button"
                    onClick={() => setSelectedStyle('gaming')}
                    className={`p-3 rounded-xl border text-start transition-all cursor-pointer ${
                      selectedStyle === 'gaming'
                        ? 'border-[#9333EA] bg-[#9333EA]/15 text-[#9333EA] ring-1 ring-[#9333EA]'
                        : 'border-white/10 bg-white/5 hover:bg-white/10 text-[#F8FAFC]'
                    }`}
                  >
                    <div className="font-bold text-xs flex items-center justify-between mb-1">
                      <span>🎮 Gaming Avatar</span>
                      {selectedStyle === 'gaming' && <Check className="h-3.5 w-3.5" />}
                    </div>
                    <p className="text-[10px] text-[#94A3B8] leading-tight">
                      {lang === 'ar'
                        ? 'أفاتار سيبراني متطور مع خوّذة وعتاد إلكتروني'
                        : 'Futuristic cyberpunk tactical esports gamer avatar'}
                    </p>
                  </button>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="button"
                    disabled={stylizing}
                    onClick={() => handleStylizeAvatar(selectedStyle)}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#18B982] to-[#22D3EE] px-4 py-2 text-xs font-bold text-[#06090D] hover:opacity-95 transition-opacity cursor-pointer disabled:opacity-50"
                  >
                    {stylizing ? (
                      <>
                        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                        <span>
                          {lang === 'ar' ? 'جاري التحويل الكرتوني...' : 'Processing cartoon conversion...'}
                        </span>
                      </>
                    ) : (
                      <>
                        <Wand2 className="h-3.5 w-3.5" />
                        <span>
                          {lang === 'ar' ? 'تطبيق التحويل وحفظ الصورة' : 'Apply Cartoon Transformation'}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* Quick Preset Avatars Picker with Category Filtering */}
            {currentUser && (
              <div className="pt-2 border-t border-white/10 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <label className="text-xs font-semibold text-[#94A3B8] block">
                      {lang === 'ar' ? 'الصور الرمزية الكرتونية الجاهزة للاختيار:' : t.settings.defaultAvatars}
                    </label>
                    <span className="text-[11px] text-[#94A3B8]/70">
                      {lang === 'ar'
                        ? 'اختر صورة جاهزة فوراً لحسابك، محفوظة بشكل مستقل'
                        : 'Pick a ready-made avatar, saved independently to your account'}
                    </span>
                  </div>

                  {/* Style Category Filter Pills */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {[
                      { id: 'all', label: lang === 'ar' ? 'الكل' : 'All' },
                      { id: '3d_cartoon', label: '3D Cartoon' },
                      { id: 'anime', label: 'Anime' },
                      { id: 'gaming', label: 'Gaming' },
                    ].map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedCategory(cat.id as AvatarStyleCategory)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                          selectedCategory === cat.id
                            ? 'bg-[#18B982] text-[#06090D]'
                            : 'bg-white/5 text-[#94A3B8] hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 min-[380px]:grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5 sm:gap-3">
                  {activePresetAvatars.filter(
                    (p) => selectedCategory === 'all' || p.category === selectedCategory
                  ).map((preset) => {
                    const resolvedPresetSrc = resolveAvatarSrc(preset.url);
                    const isSelected =
                      avatarUrl === preset.url ||
                      (Boolean(avatarUrl) && resolveAvatarSrc(avatarUrl) === resolvedPresetSrc);
                    const isSavingThis = savingAvatarUrl === preset.url;
                    const isLoaded = Boolean(presetLoadedMap[preset.id]);
                    const isBroken = Boolean(presetErrorMap[preset.id]);

                    return (
                      <button
                        key={preset.id}
                        type="button"
                        disabled={Boolean(savingAvatarUrl) || uploadingAvatar}
                        onClick={() => void handleSelectPresetAvatar(preset.url)}
                        className={`relative rounded-xl overflow-hidden aspect-square border-2 transition-all cursor-pointer group flex flex-col justify-end bg-[#0B1117] disabled:opacity-70 ${
                          isSelected
                            ? 'border-[#18B982] ring-2 ring-[#18B982]/40 scale-[1.03]'
                            : 'border-white/15 hover:border-[#18B982]/60'
                        }`}
                        title={preset.name}
                      >
                        {!isLoaded && !isBroken && resolvedPresetSrc && (
                          <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#0B1117]">
                            <RefreshCw className="h-4 w-4 animate-spin text-[#18B982]/80" />
                          </div>
                        )}
                        {resolvedPresetSrc && !isBroken ? (
                          <img
                            src={resolvedPresetSrc}
                            alt={preset.name}
                            onLoad={() =>
                              setPresetLoadedMap((prev) => ({
                                ...prev,
                                [preset.id]: true,
                              }))
                            }
                            onError={() =>
                              setPresetErrorMap((prev) => ({
                                ...prev,
                                [preset.id]: true,
                              }))
                            }
                            className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300 absolute inset-0"
                          />
                        ) : (
                          <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#111820] to-[#1a232f] text-[#18B982] font-bold text-lg">
                            {preset.name.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent p-1 z-10">
                          <span className="block text-[9px] font-bold text-white truncate text-center">
                            {preset.name}
                          </span>
                        </div>
                        {isSavingThis ? (
                          <div className="absolute inset-0 bg-black/60 flex items-center justify-center z-20">
                            <RefreshCw className="h-5 w-5 animate-spin text-[#18B982]" />
                          </div>
                        ) : isSelected ? (
                          <div className="absolute inset-0 bg-[#18B982]/30 flex items-center justify-center z-20">
                            <Check className="h-5 w-5 text-white font-bold" />
                          </div>
                        ) : null}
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
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={favoriteUid}
                      onChange={(e) =>
                        setFavoriteUid(e.target.value.replace(/\D/g, '').slice(0, 12))
                      }
                      placeholder={t.settings.favoriteUidPlaceholder}
                      className="flex-1 min-w-0 min-h-[44px] rounded-xl border border-white/15 bg-[#111820]/90 px-4 py-2.5 text-sm font-mono-tabular focus:border-[#18B982] focus:outline-none transition-colors"
                    />
                    {favoriteUid && onQuickCheckUid && (
                      <button
                        type="button"
                        onClick={() => onQuickCheckUid(favoriteUid)}
                        className="min-h-[44px] rounded-xl border border-[#22D3EE]/40 bg-[#22D3EE]/10 px-4 py-2 text-xs font-semibold text-[#22D3EE] hover:bg-[#22D3EE]/20 transition-colors cursor-pointer whitespace-nowrap"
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
                    className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#18B982] px-6 py-3 text-sm font-bold text-[#06090D] hover:bg-[#1fd195] transition-all hover:scale-[1.02] shadow-lg shadow-[#18B982]/20 cursor-pointer disabled:opacity-50"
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

          {/* Isolated Dual Wallets, Referrals & DNA Cards */}
          {currentUser && (
            <section className="rounded-2xl krypton-surface p-4 sm:p-6 lg:p-8 space-y-5">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
                    <Coins className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="font-display font-bold text-base">
                      {lang === 'ar'
                        ? 'المحافظ المستقلة والدعوات وبطاقات DNA'
                        : lang === 'fr'
                        ? 'Portefeuilles isolés, Parrainage & DNA'
                        : 'Isolated Wallets, Referrals & DNA'}
                    </h3>
                    <p className="text-[11px] text-[#94A3B8]">
                      {lang === 'ar'
                        ? 'رصيد Free Fire ورصيد PUBG منفصلان تماماً ولا يمكن تحويل النقاط بينهما.'
                        : 'Free Fire and PUBG Mobile point wallets are strictly isolated and non-transferable.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void loadMyWalletData()}
                  disabled={loadingWallet}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] text-[#94A3B8] hover:text-white cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingWallet ? 'animate-spin' : ''}`} />
                  <span>{lang === 'ar' ? 'تحديث' : 'Refresh'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-[#18B982]/30 bg-[#18B982]/10 p-4 space-y-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#18B982]">
                    Free Fire Wallet
                  </span>
                  <div className="font-mono-tabular text-2xl font-extrabold text-[#F8FAFC]">
                    {currentUser.ffPoints ?? 0}{' '}
                    <span className="text-xs font-semibold text-[#18B982]">pts</span>
                  </div>
                </div>
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                    PUBG Mobile Wallet
                  </span>
                  <div className="font-mono-tabular text-2xl font-extrabold text-[#F8FAFC]">
                    {currentUser.pubgPoints ?? 0}{' '}
                    <span className="text-xs font-semibold text-amber-300">pts</span>
                  </div>
                </div>
              </div>

              {/* Referral Link & Stats */}
              <div className="rounded-xl border border-white/10 bg-black/25 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#F8FAFC]">
                    <Gift className="h-4 w-4 text-[#22D3EE]" />
                    <span>
                      {lang === 'ar'
                        ? `رابط الدعوة الخاص بك (+${publicConfig?.referralBonusPoints ?? 10} نقاط لكل دعوة)`
                        : `Your Referral Link (+${publicConfig?.referralBonusPoints ?? 10} pts / invite)`}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono-tabular text-[#94A3B8]">
                    {lang === 'ar' ? 'المدعوون:' : 'Invited:'}{' '}
                    <strong className="text-[#F8FAFC]">
                      {invitedCount}
                    </strong>
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    readOnly
                    value={`${window.location.origin}/?ref=${currentUser.referralCode || ''}`}
                    className="flex-1 min-w-0 rounded-xl border border-white/10 bg-[#111820] px-3 py-2 text-xs font-mono-tabular text-[#22D3EE]"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopyReferralLink()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#22D3EE] px-4 py-2 text-xs font-bold text-[#06090D] hover:bg-[#38e0fa] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>
                      {copiedReferral
                        ? lang === 'ar'
                          ? 'تم النسخ!'
                          : 'Copied!'
                        : lang === 'ar'
                        ? 'نسخ الرابط'
                        : 'Copy Link'}
                    </span>
                  </button>
                </div>

                {!currentUser.referredByUserId &&
                  publicConfig?.referralsEnabled !== false && (
                    <form
                      onSubmit={handleRedeemReferral}
                      className="pt-2 border-t border-white/10 space-y-2"
                    >
                      <div className="text-[11px] font-semibold text-[#94A3B8]">
                        {lang === 'ar'
                          ? 'هل لديك رمز دعوة من صديق؟ فعّله لمرة واحدة:'
                          : 'Have a referral code? Redeem once:'}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={redeemCodeInput}
                          onChange={(e) =>
                            setRedeemCodeInput(e.target.value.toUpperCase())
                          }
                          placeholder="KRP-XXXXXX"
                          className="rounded-xl border border-white/15 bg-[#111820] px-3 py-2 text-xs font-mono-tabular text-[#F8FAFC] focus:border-[#18B982] focus:outline-none"
                        />
                        <select
                          value={redeemGameChoice}
                          onChange={(e) =>
                            setRedeemGameChoice(e.target.value as GameType)
                          }
                          className="rounded-xl border border-white/15 bg-[#111820] px-3 py-2 text-xs text-[#F8FAFC] focus:border-[#18B982] focus:outline-none"
                        >
                          <option value="freefire">Free Fire Wallet</option>
                          <option value="pubg">PUBG Mobile Wallet</option>
                        </select>
                        <button
                          type="submit"
                          disabled={redeemingCode}
                          className="rounded-xl bg-[#18B982] px-4 py-2 text-xs font-bold text-[#06090D] hover:bg-[#1fd195] transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {redeemingCode
                            ? lang === 'ar'
                              ? 'جارٍ التفعيل...'
                              : 'Redeeming...'
                            : lang === 'ar'
                            ? 'تفعيل الرمز'
                            : 'Redeem Code'}
                        </button>
                      </div>
                      {redeemError && (
                        <p className="text-[11px] text-red-400">{redeemError}</p>
                      )}
                      {redeemSuccess && (
                        <p className="text-[11px] text-[#18B982]">{redeemSuccess}</p>
                      )}
                    </form>
                  )}
              </div>

              {/* Recent DNA Cards & Transactions Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-white/10 bg-white/5 p-3.5 space-y-2">
                  <div className="flex items-center justify-between font-bold text-[#F8FAFC]">
                    <span className="inline-flex items-center gap-1.5">
                      <Dna className="h-3.5 w-3.5 text-[#22D3EE]" />
                      {lang === 'ar' ? 'بطاقات DNA المنشأة' : 'Generated DNA Cards'}
                    </span>
                    <span className="font-mono-tabular text-[#22D3EE]">
                      {dnaCards.length}
                    </span>
                  </div>
                  {dnaCards.length === 0 ? (
                    <p className="text-[11px] text-[#94A3B8]">
                      {lang === 'ar'
                        ? 'افحص حساب Free Fire أو PUBG ثم أنشئ بطاقة KRYPTON DNA.'
                        : 'Check a Free Fire or PUBG profile to mint your DNA card.'}
                    </p>
                  ) : (
                    <div className="space-y-1.5 max-h-28 overflow-y-auto">
                      {dnaCards.slice(0, 4).map((card) => (
                        <div
                          key={card.id}
                          className="flex items-center justify-between rounded-lg bg-black/30 px-2.5 py-1.5 text-[11px]"
                        >
                          <span className="truncate font-semibold text-[#F8FAFC]">
                            {card.nickname} ({card.game === 'pubg' ? 'PUBG' : 'FF'})
                          </span>
                          <span className="font-mono-tabular text-[#94A3B8]">
                            -{card.pointsCost} pts
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-white/10 bg-white/5 p-3.5 space-y-2">
                  <div className="flex items-center justify-between font-bold text-[#F8FAFC]">
                    <span>{lang === 'ar' ? 'سجل النقاط الأخير' : 'Recent Point Ledger'}</span>
                    <span className="font-mono-tabular text-[#18B982]">
                      {walletTransactions.length}
                    </span>
                  </div>
                  {walletTransactions.length === 0 ? (
                    <p className="text-[11px] text-[#94A3B8]">
                      {lang === 'ar'
                        ? 'لا توجد معاملات نقاط مسجلة بعد.'
                        : 'No point transactions recorded yet.'}
                    </p>
                  ) : (
                    <div className="space-y-1.5 max-h-28 overflow-y-auto">
                      {walletTransactions.slice(0, 4).map((tx) => (
                        <div
                          key={tx.id}
                          className="flex items-center justify-between rounded-lg bg-black/30 px-2.5 py-1.5 text-[11px]"
                        >
                          <span className="truncate text-[#94A3B8]">
                            [{tx.game === 'pubg' ? 'PUBG' : 'FF'}] {tx.description}
                          </span>
                          <span
                            className={`font-mono-tabular font-bold ${
                              tx.amount >= 0 ? 'text-[#18B982]' : 'text-amber-300'
                            }`}
                          >
                            {tx.amount >= 0 ? `+${tx.amount}` : tx.amount}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* Account Details & Badges */}
          {currentUser && (
            <section className="rounded-2xl krypton-surface p-4 sm:p-6 lg:p-8 space-y-4">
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

          {/* Background Music Settings (Strictly inside Settings only) */}
          <section className="rounded-2xl krypton-surface p-6 space-y-4">
            <div className="flex items-center gap-3 border-b border-white/10 pb-3">
              <div className="h-9 w-9 rounded-xl bg-[#18B982]/15 border border-[#18B982]/30 flex items-center justify-center text-[#18B982]">
                <Music className="h-4 w-4" />
              </div>
              <div>
                <h3 className="font-display font-bold text-base">
                  {lang === 'ar'
                    ? 'الموسيقى الخلفية'
                    : lang === 'fr'
                    ? 'Musique de fond'
                    : 'Background Music'}
                </h3>
                <p className="text-[11px] text-[#94A3B8]">
                  {lang === 'ar'
                    ? 'تشغيل وإدارة موسيقى الجلسة من الإعدادات فقط.'
                    : 'Ambient synth playback controlled from Settings only.'}
                </p>
              </div>
            </div>

            {publicConfig?.musicEnabled === false ? (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
                {lang === 'ar'
                  ? 'تم إيقاف نظام الموسيقى الخلفية مؤقتاً من قبل الإدارة.'
                  : 'Background music is currently disabled by an administrator.'}
              </div>
            ) : (
              <div className="space-y-4 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    updateMusicSettings({
                      enabled: !effectiveMusicSettings.enabled,
                    })
                  }
                  className={`w-full flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-bold transition-all cursor-pointer ${
                    effectiveMusicSettings.enabled
                      ? 'border-[#18B982] bg-[#18B982]/15 text-[#18B982]'
                      : 'border-white/10 bg-white/5 text-[#F8FAFC] hover:bg-white/10'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    {effectiveMusicSettings.enabled ? (
                      <Pause className="h-4 w-4" />
                    ) : (
                      <Play className="h-4 w-4" />
                    )}
                    <span>
                      {effectiveMusicSettings.enabled
                        ? lang === 'ar'
                          ? 'إيقاف الموسيقى مؤقتاً'
                          : 'Pause Music'
                        : lang === 'ar'
                        ? 'تشغيل الموسيقى الخلفية'
                        : 'Play Background Music'}
                    </span>
                  </span>
                  <span className="text-[10px] font-mono-tabular uppercase">
                    {effectiveMusicSettings.enabled ? 'ON' : 'OFF'}
                  </span>
                </button>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-semibold text-[#94A3B8]">
                    {lang === 'ar' ? 'المقطع الموسيقي' : 'Ambient Track'}
                  </label>
                  <select
                    value={effectiveMusicSettings.trackId}
                    onChange={(e) =>
                      updateMusicSettings({
                        trackId: e.target.value as MusicTrackId,
                      })
                    }
                    className="w-full rounded-xl border border-white/15 bg-[#111820] px-3 py-2.5 text-xs text-[#F8FAFC] focus:border-[#18B982] focus:outline-none"
                  >
                    {MUSIC_TRACKS.map((track) => (
                      <option key={track.id} value={track.id}>
                        {track.label[lang]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
                    <span className="inline-flex items-center gap-1.5">
                      <Volume2 className="h-3.5 w-3.5 text-[#22D3EE]" />
                      <span>{lang === 'ar' ? 'مستوى الصوت' : 'Volume'}</span>
                    </span>
                    <span className="font-mono-tabular text-[#F8FAFC]">
                      {Math.round(effectiveMusicSettings.volume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={effectiveMusicSettings.volume}
                    onChange={(e) =>
                      updateMusicSettings({
                        volume: Number(e.target.value),
                      })
                    }
                    className="w-full accent-[#18B982] cursor-pointer"
                  />
                </div>
              </div>
            )}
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
                className="flex-1 min-h-[44px] rounded-xl border border-white/15 py-2.5 text-xs font-semibold hover:bg-white/5 transition-colors cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowSignOutModal(false);
                  onLogout();
                }}
                className="flex-1 min-h-[44px] rounded-xl bg-red-500 py-2.5 text-xs font-bold text-white hover:bg-red-600 transition-colors cursor-pointer"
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
