import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  Dna,
  Eye,
  EyeOff,
  Flame,
  Gift,
  Globe,
  Heart,
  Image as ImageIcon,
  Layers,
  Loader2,
  LogOut,
  Palette,
  RefreshCw,
  RotateCcw,
  Save,
  Settings,
  Shield,
  Sparkles,
  Trash2,
  Trophy,
  Upload,
  User as UserIcon,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiUrl, getAuthHeaders, readJsonSafe } from '../lib/api.ts';
import {
  getNetworkOfflineMessage,
  getServiceUnavailableMessage,
  markServerOnline,
  probeServerReachability,
} from '../lib/connectivity.ts';
import {
  useI18n,
  type SupportedLanguage,
} from '../lib/i18n.ts';
import {
  getWalletsCache,
  isCacheFresh,
  setWalletsCache,
} from '../lib/viewCache.ts';
import type {
  AuthUser,
  AvatarPresetItem,
  BannerPresetItem,
  DnaCardRecord,
  GameType,
  PointTransaction,
  ProfileBackgroundId,
  ProfileFavoriteItem,
  ProfilePrivacySettings,
  ProfileSystemSettings,
  ProfileThemeId,
  PublicAppConfig,
} from '../types/krypton.ts';
import { ImageCropModal, type CropMode } from './ImageCropModal.tsx';
import { resolveAvatarSrc, UserAvatar } from './UserAvatar.tsx';

interface AccountSettingsPageProps {
  currentUser: AuthUser | null;
  authToken: string | null;
  avatarPresets?: AvatarPresetItem[];
  bannerPresets?: BannerPresetItem[];
  profileSettings?: ProfileSystemSettings;
  publicConfig?: PublicAppConfig | null;
  onUserWalletUpdated?: (ffPoints: number, pubgPoints: number) => void;
  onBackToHome: () => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onLogout: () => void;
  onUserUpdated: (updatedUser: AuthUser) => void;
  onQuickCheckUid?: (uid: string) => void;
  onFeatureDisabled?: (info?: { title?: string; message?: string; featureLabel?: string }) => void;
}

type ProfileTab = 'overview' | 'library' | 'wallets' | 'favorites' | 'settings';
type LibraryFilter = 'all' | 'freefire' | 'pubg' | 'anime' | 'gaming';
type LibraryMediaType = 'avatars' | 'banners';

const FALLBACK_AVATAR = '/assets/aistudio/Game_Streamer_9920a294.jpeg';
const FALLBACK_BANNER = '/assets/freefire/ff_hero_bg.jpg';

const LEGACY_REPLACED_AVATAR_IDS = new Set([
  'ff_char_1',
  'ff_char_2',
  'ff_char_3',
  'ff_char_4',
  'ff_icon',
  'pubg_icon',
  'pubg_keyart',
]);

const DEFAULT_AVATARS_FALLBACK: AvatarPresetItem[] = [
  { id: 'pubg_helmet', name: 'PUBG Level 3 Helmet', category: 'pubg', badge: 'PUBG Mobile', url: '/assets/aistudio/6226f295-a2d7-4c88-8900-aaa2e7f466c5_64910f75.jpeg', active: true },
  { id: 'pubg_lion_hero', name: 'PUBG Mobile Lion Hero', category: 'pubg', badge: 'PUBG Mobile', url: '/assets/aistudio/8c4de604-fef3-46a8-8a20-c4d8edd2075b_c7c26f3b.jpeg', active: true },
  { id: 'pubg_shinobi_collab', name: 'PUBG Mobile x Shinobi', category: 'pubg', badge: 'PUBG Mobile', url: '/assets/aistudio/a44dc621-22ef-45a5-85c1-97ea35424b4f_658b4056.jpeg', active: true },
  { id: 'anime_itachi', name: 'Itachi Uchiha', category: 'anime', badge: 'Anime', url: '/assets/aistudio/Itachi_bb1e8553.jpeg', active: true },
  { id: 'anime_gojo', name: 'Satoru Gojo', category: 'anime', badge: 'Anime', url: '/assets/aistudio/Satoru_Gojo_a52b09f9.jpeg', active: true },
  { id: 'anime_minato', name: 'Minato Namikaze', category: 'anime', badge: 'Anime', url: '/assets/aistudio/Minato_105ca85e.jpeg', active: true },
  { id: 'krypton_ai_bot', name: 'KRYPTON Red Bot', category: 'gaming', badge: 'KRYPTON AI', url: '/assets/aistudio/Game_Streamer_9920a294.jpeg', active: true },
  { id: 'region_brazil', name: 'Brazil Server (BR)', category: 'gaming', badge: 'BR Region', url: '/assets/aistudio/Brazil_7485a678.jpeg', active: true },
];

const DEFAULT_BANNERS_FALLBACK: BannerPresetItem[] = [
  { id: 'ff-banner-hero', name: 'Free Fire Arena', category: 'freefire', badge: 'Free Fire', url: '/assets/freefire/ff_hero_bg.jpg', active: true },
  { id: 'ff-banner-esports', name: 'FF Esports Stage', category: 'freefire', badge: 'Free Fire', url: '/assets/freefire/ff_esports_bg.jpg', active: true },
  { id: 'ff-banner-event-1', name: 'World Series Drop', category: 'freefire', badge: 'Free Fire', url: '/assets/freefire/ff_event_1.jpg', active: true },
  { id: 'ff-banner-event-3', name: 'Booyah Day', category: 'freefire', badge: 'Free Fire', url: '/assets/freefire/ff_event_3.jpg', active: true },
  { id: 'ff-banner-event-4', name: 'Squad Tactical Assault', category: 'freefire', badge: 'Free Fire', url: '/assets/freefire/ff_event_4.jpg', active: true },
  { id: 'ff-banner-promo', name: 'Free Fire Reloaded', category: 'freefire', badge: 'Free Fire', url: '/assets/freefire/ff_promo_2025.jpg', active: true },
  { id: 'pubg-banner-1', name: 'Erangel Frontline', category: 'pubg', badge: 'PUBG Mobile', url: '/assets/pubg/pubg_official_1.jpg', active: true },
  { id: 'pubg-banner-2', name: 'PUBG Squad Drop', category: 'pubg', badge: 'PUBG Mobile', url: '/assets/pubg/pubg_official_2.jpg', active: true },
  { id: 'pubg-banner-keyart', name: 'PUBG Battlegrounds Key Art', category: 'pubg', badge: 'PUBG Mobile', url: '/assets/pubg/pubg_official_keyart.jpg', active: true },
];

const THEME_ACCENTS: Record<
  ProfileThemeId,
  { labelAr: string; labelEn: string; labelFr: string; primary: string; ring: string; gradient: string; softBg: string }
> = {
  cyber_cyan: {
    labelAr: 'سيان سايبر',
    labelEn: 'Cyber Cyan',
    labelFr: 'Cyan Cyber',
    primary: '#00E5FF',
    ring: 'ring-[#00E5FF]/60',
    gradient: 'from-[#00E5FF] to-[#2563EB]',
    softBg: 'bg-[#00E5FF]/12 text-[#00E5FF] border-[#00E5FF]/35',
  },
  neon_purple: {
    labelAr: 'بنفسجي نيون',
    labelEn: 'Neon Purple',
    labelFr: 'Violet Néon',
    primary: '#A855F7',
    ring: 'ring-[#A855F7]/60',
    gradient: 'from-[#A855F7] to-[#6366F1]',
    softBg: 'bg-[#A855F7]/12 text-[#C084FC] border-[#A855F7]/35',
  },
  emerald_core: {
    labelAr: 'زمردي كريبتون',
    labelEn: 'Emerald Core',
    labelFr: 'Émeraude',
    primary: '#00FF87',
    ring: 'ring-[#00FF87]/60',
    gradient: 'from-[#00FF87] to-[#059669]',
    softBg: 'bg-[#00FF87]/12 text-[#00FF87] border-[#00FF87]/35',
  },
  solar_gold: {
    labelAr: 'ذهبي ملكي',
    labelEn: 'Solar Gold',
    labelFr: 'Or Solaire',
    primary: '#FBBF24',
    ring: 'ring-[#FBBF24]/60',
    gradient: 'from-[#FBBF24] to-[#D97706]',
    softBg: 'bg-[#FBBF24]/12 text-[#FBBF24] border-[#FBBF24]/35',
  },
  crimson_edge: {
    labelAr: 'قرمزي ناري',
    labelEn: 'Crimson Edge',
    labelFr: 'Carmin',
    primary: '#F43F5E',
    ring: 'ring-[#F43F5E]/60',
    gradient: 'from-[#F43F5E] to-[#9333EA]',
    softBg: 'bg-[#F43F5E]/12 text-[#FB7185] border-[#F43F5E]/35',
  },
};

const PROFILE_BACKGROUNDS: Record<
  ProfileBackgroundId,
  { labelAr: string; labelEn: string; labelFr: string; className: string }
> = {
  obsidian_grid: {
    labelAr: 'أوبسيديان',
    labelEn: 'Obsidian',
    labelFr: 'Obsidienne',
    className: 'bg-[#0E1326]/95',
  },
  cyber_aurora: {
    labelAr: 'أورورا سايبر',
    labelEn: 'Cyber Aurora',
    labelFr: 'Aurore Cyber',
    className: 'bg-[radial-gradient(ellipse_at_top_right,rgba(0,229,255,0.16),transparent_55%),radial-gradient(ellipse_at_bottom_left,rgba(147,51,234,0.16),transparent_55%),#0E1326]',
  },
  emerald_matrix: {
    labelAr: 'زمردي تكتيكي',
    labelEn: 'Emerald Matrix',
    labelFr: 'Matrice Émeraude',
    className: 'bg-[radial-gradient(ellipse_at_top,rgba(0,255,135,0.13),transparent_60%),#0B1419]',
  },
  midnight_nebula: {
    labelAr: 'سديم الليل',
    labelEn: 'Midnight Nebula',
    labelFr: 'Nébuleuse',
    className: 'bg-[radial-gradient(ellipse_at_top_left,rgba(168,85,247,0.2),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(37,99,235,0.18),transparent_55%),#0A0D1C]',
  },
  carbon_stealth: {
    labelAr: 'كاربون داكن',
    labelEn: 'Carbon Stealth',
    labelFr: 'Carbone',
    className: 'bg-gradient-to-br from-[#0F172A] via-[#0B1120] to-[#060913]',
  },
};

const DEFAULT_PRIVACY: ProfilePrivacySettings = {
  showUid: true,
  showActivity: true,
  showFavorites: true,
  showWallets: true,
};

export const AccountSettingsPage: React.FC<AccountSettingsPageProps> = ({
  currentUser,
  authToken,
  avatarPresets,
  bannerPresets,
  profileSettings,
  publicConfig,
  onUserWalletUpdated,
  onBackToHome,
  onOpenAuth,
  onLogout,
  onUserUpdated,
  onQuickCheckUid,
  onFeatureDisabled,
}) => {
  const { lang, setLang } = useI18n();
  const isAr = lang === 'ar';
  const isFr = lang === 'fr';
  const BackIcon = isAr ? ArrowRight : ArrowLeft;

  const [activeTab, setActiveTab] = useState<ProfileTab>('overview');
  const [libraryFilter, setLibraryFilter] = useState<LibraryFilter>('all');
  const [libraryMediaType, setLibraryMediaType] = useState<LibraryMediaType>('avatars');

  // Form states synced with currentUser
  const [username, setUsername] = useState(currentUser?.username || '');
  const [fullName, setFullName] = useState(currentUser?.fullName || currentUser?.username || '');
  const [bio, setBio] = useState(currentUser?.bio || '');
  const [favoriteUid, setFavoriteUid] = useState(currentUser?.favoriteUid || '');
  const [profileTheme, setProfileTheme] = useState<ProfileThemeId>(
    currentUser?.profileTheme || profileSettings?.defaultTheme || 'cyber_cyan'
  );
  const [profileBackground, setProfileBackground] = useState<ProfileBackgroundId>(
    currentUser?.profileBackground || profileSettings?.defaultBackground || 'obsidian_grid'
  );
  const [privacy, setPrivacy] = useState<ProfilePrivacySettings>(
    currentUser?.privacy || DEFAULT_PRIVACY
  );
  const [favorites, setFavorites] = useState<ProfileFavoriteItem[]>(
    currentUser?.favorites || []
  );

  // Preview modal before applying a library image
  const [previewItem, setPreviewItem] = useState<{
    type: 'avatar' | 'banner';
    id: string;
    name: string;
    category: 'freefire' | 'pubg' | 'anime' | 'gaming';
    url: string;
  } | null>(null);

  // Crop modal state for uploads
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [cropMode, setCropMode] = useState<CropMode>('avatar');
  const [cropOpen, setCropOpen] = useState(false);

  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const bannerInputRef = useRef<HTMLInputElement | null>(null);

  // Status / toast feedback
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [revertingAvatar, setRevertingAvatar] = useState(false);
  const [revertingBanner, setRevertingBanner] = useState(false);
  const [resettingProfile, setResettingProfile] = useState(false);
  const [copiedId, setCopiedId] = useState<'uid' | 'ref' | 'userid' | null>(null);
  const [bannerError, setBannerError] = useState(false);

  // Wallets & DNA cards
  const currentUserId = currentUser?.id ?? null;
  const [loadingEconomy, setLoadingEconomy] = useState(false);
  const [economyError, setEconomyError] = useState<string | null>(null);
  const [transactions, setTransactions] = useState<PointTransaction[]>(
    () => getWalletsCache(currentUserId)?.transactions ?? []
  );
  const [dnaCards, setDnaCards] = useState<DnaCardRecord[]>(
    () => getWalletsCache(currentUserId)?.dnaCards ?? []
  );
  const [redeemCode, setRedeemCode] = useState('');
  const [redeemGame, setRedeemGame] = useState<GameType>('freefire');
  const [redeemingRef, setRedeemingRef] = useState(false);
  const economyAbortRef = useRef<AbortController | null>(null);
  const loadedEconomyForUserRef = useRef<string | null>(
    isCacheFresh(getWalletsCache(currentUserId)) ? currentUserId : null
  );

  // Keep form synced whenever user profile identity/fields refresh (without wiping edits on wallet updates)
  useEffect(() => {
    if (!currentUser) return;
    setUsername(currentUser.username || '');
    setFullName(currentUser.fullName || currentUser.username || '');
    setBio(currentUser.bio || '');
    setFavoriteUid(currentUser.favoriteUid || '');
    if (currentUser.profileTheme) setProfileTheme(currentUser.profileTheme);
    if (currentUser.profileBackground) setProfileBackground(currentUser.profileBackground);
    if (currentUser.privacy) setPrivacy(currentUser.privacy);
    if (Array.isArray(currentUser.favorites)) setFavorites(currentUser.favorites);
    setBannerError(false);
  }, [
    currentUser?.id,
    currentUser?.username,
    currentUser?.fullName,
    currentUser?.bio,
    currentUser?.favoriteUid,
    currentUser?.profileTheme,
    currentUser?.profileBackground,
    currentUser?.bannerUrl,
    currentUser?.privacy,
    currentUser?.favorites,
  ]);

  // Auto-dismiss toast
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(t);
  }, [toast]);

  const showSuccess = useCallback((text: string) => setToast({ type: 'success', text }), []);
  const showError = useCallback((text: string) => setToast({ type: 'error', text }), []);

  // Load economy data once per user when opening wallets/overview (with viewCache & force option)
  const loadEconomyData = useCallback(
    async (options?: { force?: boolean }) => {
      if (!currentUserId) return;
      const cached = getWalletsCache(currentUserId);
      if (cached) {
        setTransactions(cached.transactions);
        setDnaCards(cached.dnaCards);
      }
      if (
        !options?.force &&
        (loadedEconomyForUserRef.current === currentUserId || isCacheFresh(cached))
      ) {
        loadedEconomyForUserRef.current = currentUserId;
        return;
      }
      economyAbortRef.current?.abort();
      const controller = new AbortController();
      economyAbortRef.current = controller;

      setLoadingEconomy(true);
      setEconomyError(null);
      try {
        const res = await fetch(apiUrl('/api/wallets/me'), {
          credentials: 'include',
          cache: 'no-store',
          signal: controller.signal,
          headers: getAuthHeaders(authToken),
        });
        const parsed = await readJsonSafe<{
          transactions?: PointTransaction[];
          dnaCards?: DnaCardRecord[];
          ffPoints?: number;
          pubgPoints?: number;
          error?: string;
        }>(res);
        if (controller.signal.aborted) return;

        if (!parsed.ok || !parsed.data) {
          setEconomyError(
            parsed.error ||
              parsed.data?.error ||
              (isAr ? 'تعذّر تحميل بيانات المحفظة وسجل النقاط.' : 'Failed to load wallet history.')
          );
          return;
        }
        loadedEconomyForUserRef.current = currentUserId;
        markServerOnline();
        const nextTxs = Array.isArray(parsed.data.transactions)
          ? parsed.data.transactions
          : [];
        const nextCards = Array.isArray(parsed.data.dnaCards)
          ? parsed.data.dnaCards
          : [];
        setTransactions(nextTxs);
        setDnaCards(nextCards);
        const ff =
          typeof parsed.data.ffPoints === 'number' ? parsed.data.ffPoints : 0;
        const pubg =
          typeof parsed.data.pubgPoints === 'number' ? parsed.data.pubgPoints : 0;
        setWalletsCache(currentUserId, {
          transactions: nextTxs,
          dnaCards: nextCards,
          ffPoints: ff,
          pubgPoints: pubg,
        });
        if (
          typeof parsed.data.ffPoints === 'number' &&
          typeof parsed.data.pubgPoints === 'number' &&
          onUserWalletUpdated
        ) {
          onUserWalletUpdated(parsed.data.ffPoints, parsed.data.pubgPoints);
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        const reachable = await probeServerReachability({ force: true });
        setEconomyError(
          reachable
            ? getServiceUnavailableMessage('wallets', lang)
            : getNetworkOfflineMessage('wallets', lang)
        );
      } finally {
        if (economyAbortRef.current === controller) {
          economyAbortRef.current = null;
          setLoadingEconomy(false);
        }
      }
    },
    [currentUserId, authToken, onUserWalletUpdated, isAr, lang]
  );

  useEffect(() => {
    if (!currentUserId) {
      loadedEconomyForUserRef.current = null;
      setTransactions([]);
      setDnaCards([]);
      setEconomyError(null);
      return;
    }
    if (activeTab === 'wallets' || activeTab === 'overview') {
      void loadEconomyData();
    }
  }, [currentUserId, activeTab, loadEconomyData]);

  useEffect(() => {
    return () => {
      economyAbortRef.current?.abort();
    };
  }, []);

  // Normalized real library lists
  const normalizedAvatars = useMemo(() => {
    const source =
      Array.isArray(avatarPresets) && avatarPresets.length > 0
        ? avatarPresets.filter(
            (a) =>
              a.active !== false &&
              !a.url.includes('/assets/cartoon/') &&
              !LEGACY_REPLACED_AVATAR_IDS.has(a.id)
          )
        : DEFAULT_AVATARS_FALLBACK;
    const effective = source.length > 0 ? source : DEFAULT_AVATARS_FALLBACK;
    return effective.map((item) => ({
      ...item,
      normCategory: (item.category === 'pubg'
        ? 'pubg'
        : item.category === 'anime'
        ? 'anime'
        : item.category === 'gaming'
        ? 'gaming'
        : 'freefire') as 'freefire' | 'pubg' | 'anime' | 'gaming',
    }));
  }, [avatarPresets]);

  const normalizedBanners = useMemo(() => {
    const source =
      Array.isArray(bannerPresets) && bannerPresets.length > 0
        ? bannerPresets.filter((b) => b.active !== false)
        : DEFAULT_BANNERS_FALLBACK;
    return source;
  }, [bannerPresets]);

  const filteredAvatars = useMemo(() => {
    if (libraryFilter === 'all') return normalizedAvatars;
    return normalizedAvatars.filter((a) => a.normCategory === libraryFilter);
  }, [normalizedAvatars, libraryFilter]);

  const filteredBanners = useMemo(() => {
    if (libraryFilter === 'all') return normalizedBanners;
    return normalizedBanners.filter((b) => b.category === libraryFilter);
  }, [normalizedBanners, libraryFilter]);

  const activeAccent = THEME_ACCENTS[profileTheme] || THEME_ACCENTS.cyber_cyan;
  const activeBg = PROFILE_BACKGROUNDS[profileBackground] || PROFILE_BACKGROUNDS.obsidian_grid;

  const copyText = (value: string, key: 'uid' | 'ref' | 'userid') => {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedId(key);
    window.setTimeout(() => setCopiedId(null), 1800);
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>, mode: CropMode) => {
    const file = e.target.files?.[0] || null;
    e.target.value = '';
    if (!file) return;
    setCropMode(mode);
    setCropFile(file);
    setCropOpen(true);
  };

  const handleCropConfirmed = async (dataUrl: string) => {
    setUploadingMedia(true);
    try {
      const endpoint = cropMode === 'avatar' ? '/api/user/avatar' : '/api/user/banner';
      const res = await fetch(apiUrl(endpoint), {
        method: 'POST',
        credentials: 'include',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ dataUrl }),
      });
      const parsed = await readJsonSafe<{ ok?: boolean; user?: AuthUser; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.user) {
        showError(
          parsed.error ||
            (isAr ? 'فشل رفع الصورة. تأكد من الصيغة والحجم.' : 'Image upload failed.')
        );
        return;
      }
      onUserUpdated(parsed.data.user);
      setBannerError(false);
      setCropOpen(false);
      setCropFile(null);
      showSuccess(
        cropMode === 'avatar'
          ? isAr
            ? 'تم قص وحفظ الصورة الشخصية بنجاح!'
            : isFr
            ? 'Avatar recadré et enregistré !'
            : 'Avatar cropped and saved successfully!'
          : isAr
          ? 'تم قص وحفظ صورة الغلاف بنجاح!'
          : isFr
          ? 'Bannière recadrée et enregistrée !'
          : 'Banner cropped and saved successfully!'
      );
    } catch {
      showError(isAr ? 'تعذّر الاتصال بالخادم أثناء رفع الصورة.' : 'Network error uploading image.');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleApplyPreset = async (
    type: 'avatar' | 'banner',
    url: string,
    label: string
  ) => {
    setSavingProfile(true);
    try {
      const body = type === 'avatar' ? { avatarUrl: url } : { bannerUrl: url };
      const res = await fetch(apiUrl('/api/user/profile'), {
        method: 'PUT',
        credentials: 'include',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify(body),
      });
      const parsed = await readJsonSafe<{ ok?: boolean; user?: AuthUser; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.user) {
        showError(parsed.error || (isAr ? 'تعذّر حفظ الصورة المختارة.' : 'Failed to apply image.'));
        return;
      }
      onUserUpdated(parsed.data.user);
      setBannerError(false);
      setPreviewItem(null);
      showSuccess(
        isAr
          ? `تم اعتماد "${label}" بنجاح!`
          : isFr
          ? `"${label}" appliqué avec succès !`
          : `"${label}" applied successfully!`
      );
    } catch {
      showError(isAr ? 'حدث خطأ أثناء الاتصال بالخادم.' : 'Network error.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleRevertMedia = async (type: 'avatar' | 'banner') => {
    if (type === 'avatar') setRevertingAvatar(true);
    else setRevertingBanner(true);
    try {
      const endpoint = type === 'avatar' ? '/api/user/avatar/revert' : '/api/user/banner/revert';
      const res = await fetch(apiUrl(endpoint), {
        method: 'POST',
        credentials: 'include',
        headers: getAuthHeaders(authToken),
      });
      const parsed = await readJsonSafe<{ user?: AuthUser; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.user) {
        showError(parsed.error || (isAr ? 'لا توجد صورة سابقة.' : 'No previous image found.'));
        return;
      }
      onUserUpdated(parsed.data.user);
      setBannerError(false);
      showSuccess(
        isAr
          ? type === 'avatar'
            ? 'تمت استعادة الصورة الشخصية السابقة.'
            : 'تمت استعادة صورة الغلاف السابقة.'
          : 'Previous image restored.'
      );
    } catch {
      showError(isAr ? 'خطأ أثناء الاستعادة.' : 'Failed to revert.');
    } finally {
      setRevertingAvatar(false);
      setRevertingBanner(false);
    }
  };

  const handleSaveProfileSettings = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setSavingProfile(true);
    try {
      const payload: Record<string, unknown> = {
        username: username.trim(),
        fullName: fullName.trim() || username.trim(),
        bio: bio.trim(),
        favoriteUid: favoriteUid.trim(),
        profileTheme,
        profileBackground,
        privacy,
        preferredLanguage: lang,
      };
      const res = await fetch(apiUrl('/api/user/profile'), {
        method: 'PUT',
        credentials: 'include',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      });
      const parsed = await readJsonSafe<{ user?: AuthUser; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.user) {
        showError(parsed.error || (isAr ? 'تعذّر حفظ الإعدادات.' : 'Failed to save settings.'));
        return;
      }
      onUserUpdated(parsed.data.user);
      showSuccess(
        isAr
          ? 'تم حفظ إعدادات ملفك الشخصي بنجاح!'
          : isFr
          ? 'Paramètres enregistrés !'
          : 'Profile settings saved successfully!'
      );
    } catch {
      showError(isAr ? 'خطأ أثناء الاتصال بالخادم.' : 'Network error saving profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleToggleFavorite = async (item: {
    id: string;
    title: string;
    category: 'freefire' | 'pubg' | 'anime' | 'avatar' | 'banner';
    url: string;
  }) => {
    const exists = favorites.some((f) => f.url === item.url);
    const next = exists
      ? favorites.filter((f) => f.url !== item.url)
      : [
          {
            id: item.id,
            title: item.title,
            category: item.category,
            url: item.url,
            addedAt: new Date().toISOString(),
          },
          ...favorites,
        ].slice(0, 24);
    setFavorites(next);
    try {
      const res = await fetch(apiUrl('/api/user/profile'), {
        method: 'PUT',
        credentials: 'include',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ favorites: next }),
      });
      const parsed = await readJsonSafe<{ user?: AuthUser }>(res);
      if (parsed.ok && parsed.data?.user) {
        onUserUpdated(parsed.data.user);
      }
      showSuccess(
        exists
          ? isAr
            ? 'تمت الإزالة من المفضلة.'
            : 'Removed from favorites.'
          : isAr
          ? 'تمت الإضافة إلى المفضلة!'
          : 'Added to favorites!'
      );
    } catch {
      setFavorites(favorites);
      showError(isAr ? 'تعذّر تحديث المفضلة.' : 'Could not update favorites.');
    }
  };

  const handleResetDefaults = async () => {
    setResettingProfile(true);
    try {
      const res = await fetch(apiUrl('/api/user/profile/reset'), {
        method: 'POST',
        credentials: 'include',
        headers: getAuthHeaders(authToken),
      });
      const parsed = await readJsonSafe<{ user?: AuthUser; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.user) {
        showError(parsed.error || (isAr ? 'تعذّرت إعادة الضبط.' : 'Failed to reset profile.'));
        return;
      }
      onUserUpdated(parsed.data.user);
      showSuccess(
        isAr
          ? 'تمت إعادة مظهر الملف الشخصي إلى الإعدادات الافتراضية.'
          : 'Profile appearance reset to defaults.'
      );
    } catch {
      showError(isAr ? 'خطأ في الشبكة.' : 'Network error.');
    } finally {
      setResettingProfile(false);
    }
  };

  const handleRedeemReferral = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!redeemCode.trim()) return;
    setRedeemingRef(true);
    try {
      const res = await fetch(apiUrl('/api/referrals/redeem'), {
        method: 'POST',
        credentials: 'include',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          referralCode: redeemCode.trim().toUpperCase(),
          gameContext: redeemGame,
        }),
      });
      const parsed = await readJsonSafe<{
        ffPoints?: number;
        pubgPoints?: number;
        error?: string;
        featureDisabled?: boolean;
        alertTitle?: string;
        alertMessage?: string;
      }>(res);
      if (parsed.data?.featureDisabled && onFeatureDisabled) {
        onFeatureDisabled({
          title: parsed.data.alertTitle,
          message: parsed.data.alertMessage,
          featureLabel: isAr ? 'الإحالة والمحافظ' : 'Referrals & Wallets',
        });
        return;
      }
      if (!parsed.ok) {
        showError(parsed.error || parsed.data?.error || (isAr ? 'رمز الدعوة غير صالح.' : 'Invalid referral code.'));
        return;
      }
      setRedeemCode('');
      if (
        typeof parsed.data?.ffPoints === 'number' &&
        typeof parsed.data?.pubgPoints === 'number' &&
        onUserWalletUpdated
      ) {
        onUserWalletUpdated(parsed.data.ffPoints, parsed.data.pubgPoints);
      }
      showSuccess(isAr ? 'تم تفعيل رمز الدعوة وإضافة النقاط!' : 'Referral code redeemed!');
      void loadEconomyData({ force: true });
    } catch {
      showError(isAr ? 'تعذّر تفعيل الرمز.' : 'Network error.');
    } finally {
      setRedeemingRef(false);
    }
  };

  // Unauthenticated view
  if (!currentUser) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <div className="rounded-3xl border border-white/10 bg-[#0E1326]/90 backdrop-blur-xl p-8 sm:p-10 text-center space-y-5 shadow-2xl">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#00E5FF]/15 text-[#00E5FF] border border-[#00E5FF]/30">
            <UserIcon className="h-8 w-8" />
          </div>
          <h2 className="font-display text-2xl font-bold text-[#F8FAFC]">
            {isAr ? 'ملفك الشخصي الاحترافي' : isFr ? 'Votre Profil Gaming' : 'Your Gaming Profile'}
          </h2>
          <p className="text-sm text-[#94A3B8] max-w-md mx-auto leading-relaxed">
            {isAr
              ? 'سجّل الدخول لتخصيص صورتك الشخصية، الغلاف، مكتبة صور Free Fire وPUBG والأنمي، وإدارة محافظ النقاط وبطاقات DNA.'
              : 'Sign in to customize your avatar, banner, Free Fire / PUBG / Anime image library, wallets, and DNA cards.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="min-h-[44px] rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#2563EB] px-6 py-2.5 text-sm font-bold text-[#080B16] cursor-pointer"
            >
              {isAr ? 'تسجيل الدخول' : isFr ? 'Connexion' : 'Sign In'}
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('register')}
              className="min-h-[44px] rounded-xl border border-white/15 bg-white/5 px-6 py-2.5 text-sm font-semibold text-[#F8FAFC] hover:bg-white/10 cursor-pointer"
            >
              {isAr ? 'إنشاء حساب' : isFr ? 'Créer un compte' : 'Create Account'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const resolvedBanner =
    bannerError || !currentUser.bannerUrl
      ? profileSettings?.defaultBannerUrl || FALLBACK_BANNER
      : resolveAvatarSrc(currentUser.bannerUrl) || FALLBACK_BANNER;

  const stats = currentUser.activityStats;
  const joinedFormatted = currentUser.createdAt
    ? new Date(currentUser.createdAt).toLocaleDateString(
        isAr ? 'ar-EG' : isFr ? 'fr-FR' : 'en-US',
        { year: 'numeric', month: 'short', day: 'numeric' }
      )
    : '—';

  const referralUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?ref=${encodeURIComponent(currentUser.referralCode)}`
      : `/?ref=${currentUser.referralCode}`;

  const tabs: Array<{ id: ProfileTab; icon: React.ReactNode; label: string }> = [
    { id: 'overview', icon: <UserIcon className="h-4 w-4" />, label: isAr ? 'نظرة عامة' : isFr ? 'Aperçu' : 'Overview' },
    { id: 'library', icon: <ImageIcon className="h-4 w-4" />, label: isAr ? 'مكتبة الصور' : isFr ? 'Bibliothèque' : 'Media Library' },
    { id: 'wallets', icon: <Coins className="h-4 w-4" />, label: isAr ? 'المحافظ وDNA' : isFr ? 'Portefeuilles' : 'Wallets & DNA' },
    { id: 'favorites', icon: <Heart className="h-4 w-4" />, label: isAr ? `المفضلة (${favorites.length})` : `Favorites (${favorites.length})` },
    { id: 'settings', icon: <Settings className="h-4 w-4" />, label: isAr ? 'الإعدادات' : isFr ? 'Paramètres' : 'Settings' },
  ];

  const isFavoriteUrl = (url: string) => favorites.some((f) => f.url === url);

  return (
    <div className="mx-auto w-full max-w-5xl px-3.5 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-5 sm:space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={onBackToHome}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-white/10 bg-[#0E1326]/80 px-4 py-2 text-xs font-semibold text-[#CBD5E1] hover:text-white hover:border-white/20 transition cursor-pointer shrink-0"
        >
          <BackIcon className="h-4 w-4" />
          <span>{isAr ? 'العودة للرئيسية' : isFr ? 'Accueil' : 'Back Home'}</span>
        </button>

        {toast && (
          <div
            role="status"
            className={`max-w-full inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold shadow-lg backdrop-blur-md ${
              toast.type === 'success'
                ? 'border-[#00FF87]/40 bg-[#00FF87]/12 text-[#00FF87]'
                : 'border-red-400/40 bg-red-500/15 text-red-200'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span className="break-words">{toast.text}</span>
          </div>
        )}
      </div>

      {/* Hidden File Inputs */}
      <input
        ref={avatarInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif"
        onChange={(e) => handleFileSelected(e, 'avatar')}
        className="sr-only"
      />
      <input
        ref={bannerInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        onChange={(e) => handleFileSelected(e, 'banner')}
        className="sr-only"
      />

      {/* Discord / Steam / Free Fire Inspired Hero Profile Card */}
      <section
        className={`relative overflow-hidden rounded-3xl border border-white/10 shadow-2xl backdrop-blur-xl ${activeBg.className}`}
      >
        {/* Banner */}
        <div className="relative h-44 sm:h-56 w-full overflow-hidden bg-[#080B16]">
          <img
            src={resolvedBanner}
            alt="Profile banner"
            loading="eager"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setBannerError(true)}
            className="h-full w-full object-cover object-center transition-transform duration-700 hover:scale-[1.02]"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#080B16] via-[#080B16]/40 to-transparent" />

          {/* Banner quick actions */}
          <div className="absolute top-3 end-3 flex items-center gap-2">
            {currentUser.previousBannerUrl && (
              <button
                type="button"
                disabled={revertingBanner}
                onClick={() => void handleRevertMedia('banner')}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/20 bg-black/55 backdrop-blur-md px-3 py-1.5 text-xs font-semibold text-white hover:bg-black/75 cursor-pointer"
                title={isAr ? 'استعادة الغلاف السابق' : 'Revert banner'}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{isAr ? 'الغلاف السابق' : 'Revert'}</span>
              </button>
            )}
            {profileSettings?.allowCustomBannerUpload !== false && (
              <button
                type="button"
                onClick={() => bannerInputRef.current?.click()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/25 bg-black/55 backdrop-blur-md px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-black/75 transition cursor-pointer"
              >
                <Camera className="h-3.5 w-3.5 text-[#00E5FF]" />
                <span>{isAr ? 'تغيير الغلاف' : isFr ? 'Bannière' : 'Edit Banner'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Identity Row */}
        <div className="px-5 sm:px-8 pb-6 -mt-14 sm:-mt-16 relative z-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="flex flex-col sm:flex-row sm:items-end gap-4 min-w-0">
              {/* Oversized Avatar with camera trigger */}
              <div className="relative group w-fit">
                <div className={`rounded-3xl p-1 bg-gradient-to-br ${activeAccent.gradient} shadow-xl`}>
                  <UserAvatar
                    src={currentUser.avatarUrl || profileSettings?.defaultAvatarUrl || FALLBACK_AVATAR}
                    fallbackSrc={FALLBACK_AVATAR}
                    name={currentUser.username}
                    size="xl"
                    shape="rounded"
                    className="!h-24 !w-24 sm:!h-28 sm:!w-28 !border-4 !border-[#080B16] !rounded-[20px]"
                  />
                </div>
                {profileSettings?.allowCustomAvatarUpload !== false && (
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    aria-label={isAr ? 'رفع صورة شخصية' : 'Upload avatar'}
                    className="absolute -bottom-1 -end-1 flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#080B16] bg-[#00E5FF] text-[#080B16] shadow-lg transition hover:scale-105 cursor-pointer"
                  >
                    <Camera className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="min-w-0 space-y-1.5 pb-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#F8FAFC] truncate">
                    {currentUser.fullName || currentUser.username}
                  </h1>
                  <span
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-0.5 text-[11px] font-bold ${
                      currentUser.role === 'admin'
                        ? 'border-[#FBBF24]/45 bg-[#FBBF24]/15 text-[#FBBF24]'
                        : activeAccent.softBg
                    }`}
                  >
                    {currentUser.role === 'admin' ? (
                      <Shield className="h-3 w-3" />
                    ) : (
                      <Sparkles className="h-3 w-3" />
                    )}
                    <span>
                      {currentUser.role === 'admin'
                        ? isAr
                          ? 'إدارة KRYPTON'
                          : 'Admin'
                        : isAr
                        ? 'عضو موثّق'
                        : 'Verified Player'}
                    </span>
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#94A3B8]">
                  <span className="font-mono-tabular text-[#CBD5E1]">@{currentUser.username}</span>
                  <button
                    type="button"
                    onClick={() => copyText(currentUser.id, 'userid')}
                    className="inline-flex items-center gap-1 font-mono-tabular hover:text-white transition cursor-pointer"
                    title={isAr ? 'نسخ معرّف المستخدم' : 'Copy User ID'}
                  >
                    <span>ID: {currentUser.id.slice(0, 8)}</span>
                    {copiedId === 'userid' ? (
                      <Check className="h-3 w-3 text-[#00FF87]" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                  </button>
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" />
                    {joinedFormatted}
                  </span>
                </div>

                {bio && (
                  <p className="text-xs sm:text-sm text-[#CBD5E1] max-w-xl leading-relaxed pt-0.5">
                    {bio}
                  </p>
                )}
              </div>
            </div>

            {/* Action Cluster */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {currentUser.previousAvatarUrl && (
                <button
                  type="button"
                  disabled={revertingAvatar}
                  onClick={() => void handleRevertMedia('avatar')}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-[#CBD5E1] hover:text-white hover:bg-white/10 transition cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{isAr ? 'الصورة السابقة' : 'Revert Avatar'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveTab('library')}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r ${activeAccent.gradient} px-4 py-2 text-xs font-bold text-[#080B16] shadow-lg transition hover:opacity-95 cursor-pointer`}
              >
                <ImageIcon className="h-4 w-4" />
                <span>{isAr ? 'تغيير الصورة / الغلاف' : 'Change Look'}</span>
              </button>
            </div>
          </div>

          {/* Activity KPI Strip */}
          {privacy.showActivity && (
            <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3 pt-5 border-t border-white/10">
              <div className="min-w-0 rounded-2xl border border-white/10 bg-[#080B16]/55 p-3 sm:p-3.5">
                <div className="flex items-center justify-between gap-1 text-[11px] text-[#94A3B8]">
                  <span className="truncate">{isAr ? 'نقاط Free Fire' : 'Free Fire Pts'}</span>
                  <Flame className="h-3.5 w-3.5 text-[#00E5FF] shrink-0" />
                </div>
                <div className="mt-1 font-mono-tabular text-lg sm:text-xl font-bold text-[#F8FAFC] truncate">
                  {privacy.showWallets ? currentUser.ffPoints : '•••'}
                </div>
              </div>
              <div className="min-w-0 rounded-2xl border border-white/10 bg-[#080B16]/55 p-3 sm:p-3.5">
                <div className="flex items-center justify-between gap-1 text-[11px] text-[#94A3B8]">
                  <span className="truncate">{isAr ? 'نقاط PUBG' : 'PUBG Pts'}</span>
                  <Trophy className="h-3.5 w-3.5 text-[#FBBF24] shrink-0" />
                </div>
                <div className="mt-1 font-mono-tabular text-lg sm:text-xl font-bold text-[#F8FAFC] truncate">
                  {privacy.showWallets ? currentUser.pubgPoints : '•••'}
                </div>
              </div>
              <div className="min-w-0 rounded-2xl border border-white/10 bg-[#080B16]/55 p-3 sm:p-3.5">
                <div className="flex items-center justify-between gap-1 text-[11px] text-[#94A3B8]">
                  <span className="truncate">{isAr ? 'عمليات الفحص' : 'Total Checks'}</span>
                  <Layers className="h-3.5 w-3.5 text-[#A855F7] shrink-0" />
                </div>
                <div className="mt-1 font-mono-tabular text-lg sm:text-xl font-bold text-[#F8FAFC] truncate">
                  {stats?.totalChecks ?? 0}
                </div>
              </div>
              <div className="min-w-0 rounded-2xl border border-white/10 bg-[#080B16]/55 p-3 sm:p-3.5">
                <div className="flex items-center justify-between gap-1 text-[11px] text-[#94A3B8]">
                  <span className="truncate">{isAr ? 'بطاقات DNA' : 'DNA Cards'}</span>
                  <Dna className="h-3.5 w-3.5 text-[#00FF87] shrink-0" />
                </div>
                <div className="mt-1 font-mono-tabular text-lg sm:text-xl font-bold text-[#F8FAFC] truncate">
                  {stats?.dnaCardsCount ?? dnaCards.length}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Navigation Tabs */}
      <nav
        aria-label="Profile sections"
        className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar"
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex shrink-0 min-h-[42px] items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold transition cursor-pointer ${
                active
                  ? activeAccent.softBg
                  : 'border-white/10 bg-[#0E1326]/70 text-[#94A3B8] hover:text-white hover:border-white/20'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* TAB: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-5">
            {/* Player Info Card */}
            <div className="rounded-2xl border border-white/10 bg-[#0E1326]/90 p-5 sm:p-6 space-y-4">
              <h2 className="font-display text-base font-bold text-[#F8FAFC]">
                {isAr ? 'معلومات اللاعب' : isFr ? 'Informations Joueur' : 'Player Information'}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="min-w-0 rounded-xl border border-white/10 bg-[#080B16]/60 p-3.5">
                  <div className="text-[#94A3B8]">{isAr ? 'البريد الإلكتروني' : 'Email'}</div>
                  <div className="mt-1 font-mono-tabular text-[#F8FAFC] truncate">{currentUser.email}</div>
                </div>
                <div className="min-w-0 rounded-xl border border-white/10 bg-[#080B16]/60 p-3.5">
                  <div className="text-[#94A3B8]">{isAr ? 'رمز الإحالة الخاص بك' : 'Referral Code'}</div>
                  <div className="mt-1 flex items-center justify-between gap-2 min-w-0">
                    <span className="font-mono-tabular font-bold text-[#00E5FF] truncate">{currentUser.referralCode}</span>
                    <button
                      type="button"
                      onClick={() => copyText(referralUrl, 'ref')}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/10 px-2 py-1 text-[11px] text-[#CBD5E1] hover:text-white cursor-pointer"
                    >
                      {copiedId === 'ref' ? <Check className="h-3 w-3 text-[#00FF87]" /> : <Copy className="h-3 w-3" />}
                      <span>{isAr ? 'نسخ الرابط' : 'Copy'}</span>
                    </button>
                  </div>
                </div>
                {privacy.showUid && (
                  <div className="min-w-0 rounded-xl border border-white/10 bg-[#080B16]/60 p-3.5">
                    <div className="text-[#94A3B8]">{isAr ? 'UID المفضّل (Free Fire)' : 'Favorite Free Fire UID'}</div>
                    <div className="mt-1 flex items-center justify-between gap-2 min-w-0">
                      <span className="font-mono-tabular text-[#F8FAFC] truncate">
                        {currentUser.favoriteUid || (isAr ? 'غير محدد' : 'Not set')}
                      </span>
                      {currentUser.favoriteUid && onQuickCheckUid && (
                        <button
                          type="button"
                          onClick={() => onQuickCheckUid(currentUser.favoriteUid!)}
                          className="shrink-0 rounded-lg bg-[#00E5FF]/15 border border-[#00E5FF]/35 px-2.5 py-1 text-[11px] font-bold text-[#00E5FF] cursor-pointer"
                        >
                          {isAr ? 'فحص سريع' : 'Quick Check'}
                        </button>
                      )}
                    </div>
                  </div>
                )}
                <div className="min-w-0 rounded-xl border border-white/10 bg-[#080B16]/60 p-3.5">
                  <div className="text-[#94A3B8]">{isAr ? 'الدعوات الناجحة' : 'Referrals'}</div>
                  <div className="mt-1 font-mono-tabular font-bold text-[#00FF87]">
                    {stats?.referralsCount ?? currentUser.referredCount ?? 0}
                  </div>
                </div>
              </div>
            </div>

            {/* Favorites Preview */}
            {privacy.showFavorites && (
              <div className="rounded-2xl border border-white/10 bg-[#0E1326]/90 p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-bold text-[#F8FAFC]">
                    {isAr ? 'الأعمال والصور المفضلة' : 'Favorite Artworks'}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('library')}
                    className="text-xs font-semibold text-[#00E5FF] hover:underline cursor-pointer"
                  >
                    {isAr ? 'تصفح المكتبة' : 'Browse Library'}
                  </button>
                </div>
                {favorites.length === 0 ? (
                  <p className="text-xs text-[#94A3B8] py-4">
                    {isAr
                      ? 'لم تقم بإضافة أي صور إلى المفضلة بعد. تصفح مكتبة Free Fire وPUBG والأنمي لحفظ صورك المفضلة.'
                      : 'No favorites saved yet. Explore the Free Fire, PUBG & Anime library to bookmark your favorites.'}
                  </p>
                ) : (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                    {favorites.slice(0, 4).map((fav) => (
                      <div key={fav.url} className="group relative aspect-square overflow-hidden rounded-xl border border-white/10 bg-[#080B16]">
                        <img
                          src={resolveAvatarSrc(fav.url) || FALLBACK_AVATAR}
                          alt={fav.title}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover transition group-hover:scale-105"
                        />
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-2">
                          <div className="text-[10px] font-bold text-white truncate">{fav.title}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Quick Actions Card */}
          <div className="rounded-2xl border border-white/10 bg-[#0E1326]/90 p-5 sm:p-6 space-y-4 h-fit">
            <h2 className="font-display text-base font-bold text-[#F8FAFC]">
              {isAr ? 'تخصيص سريع' : 'Quick Actions'}
            </h2>
            <div className="space-y-2.5">
              {profileSettings?.allowCustomAvatarUpload !== false && (
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  className="w-full min-h-[44px] flex items-center gap-3 rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-4 py-2.5 text-xs font-bold text-[#00E5FF] hover:bg-[#00E5FF]/15 transition cursor-pointer"
                >
                  <Upload className="h-4 w-4" />
                  <span>{isAr ? 'رفع وقص صورة شخصية جديدة' : 'Upload & Crop Avatar'}</span>
                </button>
              )}
              {profileSettings?.allowCustomBannerUpload !== false && (
                <button
                  type="button"
                  onClick={() => bannerInputRef.current?.click()}
                  className="w-full min-h-[44px] flex items-center gap-3 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-[#F8FAFC] hover:bg-white/10 transition cursor-pointer"
                >
                  <Camera className="h-4 w-4 text-[#A855F7]" />
                  <span>{isAr ? 'رفع وقص غلاف الحساب' : 'Upload & Crop Banner'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="w-full min-h-[44px] flex items-center gap-3 rounded-xl border border-white/10 bg-[#080B16]/60 px-4 py-2.5 text-xs font-semibold text-[#CBD5E1] hover:text-white transition cursor-pointer"
              >
                <Palette className="h-4 w-4 text-[#00FF87]" />
                <span>{isAr ? 'تخصيص الألوان والخصوصية' : 'Customize Theme & Privacy'}</span>
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="w-full min-h-[44px] flex items-center gap-3 rounded-xl border border-red-400/25 bg-red-500/10 px-4 py-2.5 text-xs font-semibold text-red-300 hover:bg-red-500/15 transition cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                <span>{isAr ? 'تسجيل الخروج' : 'Sign Out'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB: GAMING & ANIME IMAGE LIBRARY */}
      {activeTab === 'library' && (
        <div className="rounded-2xl border border-white/10 bg-[#0E1326]/90 p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-bold text-[#F8FAFC]">
                {isAr ? 'مكتبة صور الألعاب والأنمي' : 'Gaming & Anime Media Library'}
              </h2>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                {isAr
                  ? 'اختر صورة Free Fire أو PUBG Mobile أو Anime، أو ارفع صورتك الخاصة مع القص والتكبير.'
                  : 'Choose curated Free Fire, PUBG Mobile, or Anime visuals, or upload & crop your own.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setLibraryMediaType('avatars')}
                className={`min-h-[38px] rounded-xl border px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
                  libraryMediaType === 'avatars'
                    ? activeAccent.softBg
                    : 'border-white/10 bg-white/5 text-[#94A3B8]'
                }`}
              >
                {isAr ? `الصور الشخصية (${normalizedAvatars.length})` : `Avatars (${normalizedAvatars.length})`}
              </button>
              <button
                type="button"
                onClick={() => {
                  setLibraryMediaType('banners');
                  if (libraryFilter === 'anime' || libraryFilter === 'gaming') {
                    setLibraryFilter('all');
                  }
                }}
                className={`min-h-[38px] rounded-xl border px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
                  libraryMediaType === 'banners'
                    ? activeAccent.softBg
                    : 'border-white/10 bg-white/5 text-[#94A3B8]'
                }`}
              >
                {isAr ? `الأغلفة (${normalizedBanners.length})` : `Banners (${normalizedBanners.length})`}
              </button>
            </div>
          </div>

          {/* Category Filter + Upload Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'all', label: isAr ? 'الكل' : 'All' },
                  ...(libraryMediaType === 'banners' ||
                  normalizedAvatars.some((a) => a.normCategory === 'freefire')
                    ? [{ id: 'freefire' as LibraryFilter, label: 'Free Fire' }]
                    : []),
                  { id: 'pubg', label: 'PUBG Mobile' },
                  ...(libraryMediaType === 'avatars'
                    ? [
                        { id: 'anime' as LibraryFilter, label: 'Anime' },
                        { id: 'gaming' as LibraryFilter, label: 'KRYPTON AI & BR' },
                      ]
                    : []),
                ] as Array<{ id: LibraryFilter; label: string }>
              ).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setLibraryFilter(cat.id)}
                  className={`min-h-[36px] rounded-lg border px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                    libraryFilter === cat.id
                      ? 'border-[#00E5FF]/50 bg-[#00E5FF]/15 text-[#00E5FF]'
                      : 'border-white/10 bg-[#080B16]/60 text-[#94A3B8] hover:text-white'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() =>
                libraryMediaType === 'avatars'
                  ? avatarInputRef.current?.click()
                  : bannerInputRef.current?.click()
              }
              className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-[#00FF87]/40 bg-[#00FF87]/12 px-4 py-1.5 text-xs font-bold text-[#00FF87] hover:bg-[#00FF87]/20 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>
                {libraryMediaType === 'avatars'
                  ? isAr
                    ? 'رفع صورة من جهازك'
                    : 'Upload Custom Avatar'
                  : isAr
                  ? 'رفع غلاف من جهازك'
                  : 'Upload Custom Banner'}
              </span>
            </button>
          </div>

          {/* Grid */}
          {libraryMediaType === 'avatars' ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
              {filteredAvatars.map((item) => {
                const isSelected = currentUser.avatarUrl === item.url;
                const fav = isFavoriteUrl(item.url);
                return (
                  <div
                    key={item.id}
                    className={`group relative overflow-hidden rounded-2xl border transition ${
                      isSelected
                        ? 'border-[#00E5FF] ring-2 ring-[#00E5FF]/40 bg-[#00E5FF]/10'
                        : 'border-white/10 bg-[#080B16]/70 hover:border-white/25'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewItem({
                          type: 'avatar',
                          id: item.id,
                          name: item.name,
                          category: item.normCategory,
                          url: item.url,
                        })
                      }
                      className="block w-full aspect-square overflow-hidden cursor-pointer"
                    >
                      <img
                        src={resolveAvatarSrc(item.url) || FALLBACK_AVATAR}
                        alt={item.name}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.src = FALLBACK_AVATAR;
                        }}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleToggleFavorite({
                          id: item.id,
                          title: item.name,
                          category: item.normCategory === 'gaming' ? 'avatar' : item.normCategory,
                          url: item.url,
                        })
                      }
                      aria-label="Toggle favorite"
                      className="absolute top-2 end-2 flex h-8 w-8 items-center justify-center rounded-lg bg-black/60 backdrop-blur-sm border border-white/15 text-white hover:scale-105 transition cursor-pointer"
                    >
                      <Heart className={`h-3.5 w-3.5 ${fav ? 'fill-rose-500 text-rose-500' : ''}`} />
                    </button>
                    <div className="p-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#F8FAFC] truncate">{item.name}</div>
                        <div className="text-[10px] text-[#94A3B8]">{item.badge}</div>
                      </div>
                      {isSelected && <CheckCircle2 className="h-4 w-4 shrink-0 text-[#00E5FF]" />}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredBanners.map((item) => {
                const isSelected = currentUser.bannerUrl === item.url;
                const fav = isFavoriteUrl(item.url);
                return (
                  <div
                    key={item.id}
                    className={`group relative overflow-hidden rounded-2xl border transition ${
                      isSelected
                        ? 'border-[#00E5FF] ring-2 ring-[#00E5FF]/40 bg-[#00E5FF]/10'
                        : 'border-white/10 bg-[#080B16]/70 hover:border-white/25'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewItem({
                          type: 'banner',
                          id: item.id,
                          name: item.name,
                          category: item.category,
                          url: item.url,
                        })
                      }
                      className="block w-full aspect-[16/9] overflow-hidden cursor-pointer bg-[#080B16]"
                    >
                      <img
                        src={resolveAvatarSrc(item.url) || FALLBACK_BANNER}
                        alt={item.name}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.src = FALLBACK_BANNER;
                        }}
                        className="h-full w-full object-cover object-[center_22%] transition duration-300 group-hover:scale-105"
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleToggleFavorite({
                          id: item.id,
                          title: item.name,
                          category: item.category,
                          url: item.url,
                        })
                      }
                      aria-label="Toggle favorite"
                      className="absolute top-2 end-2 flex h-8 w-8 items-center justify-center rounded-lg bg-black/60 backdrop-blur-sm border border-white/15 text-white cursor-pointer"
                    >
                      <Heart className={`h-3.5 w-3.5 ${fav ? 'fill-rose-500 text-rose-500' : ''}`} />
                    </button>
                    <div className="p-3 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#F8FAFC] truncate">{item.name}</div>
                        <div className="text-[10px] text-[#94A3B8]">{item.badge}</div>
                      </div>
                      {isSelected && <CheckCircle2 className="h-4 w-4 shrink-0 text-[#00E5FF]" />}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB: WALLETS & DNA */}
      {activeTab === 'wallets' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="min-w-0 rounded-2xl border border-[#00E5FF]/25 bg-[#0E1326]/90 p-5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs text-[#94A3B8] truncate">{isAr ? 'محفظة Free Fire' : 'Free Fire Wallet'}</div>
                <div className="font-mono-tabular text-2xl sm:text-3xl font-extrabold text-[#00E5FF] mt-1 truncate">
                  {currentUser.ffPoints}
                </div>
              </div>
              <Flame className="h-9 w-9 sm:h-10 sm:w-10 text-[#00E5FF]/70 shrink-0" />
            </div>
            <div className="min-w-0 rounded-2xl border border-[#FBBF24]/25 bg-[#0E1326]/90 p-5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs text-[#94A3B8] truncate">{isAr ? 'محفظة PUBG Mobile' : 'PUBG Mobile Wallet'}</div>
                <div className="font-mono-tabular text-2xl sm:text-3xl font-extrabold text-[#FBBF24] mt-1 truncate">
                  {currentUser.pubgPoints}
                </div>
              </div>
              <Trophy className="h-9 w-9 sm:h-10 sm:w-10 text-[#FBBF24]/70 shrink-0" />
            </div>
          </div>

          {/* Redeem Referral */}
          <form
            onSubmit={(e) => void handleRedeemReferral(e)}
            className="rounded-2xl border border-white/10 bg-[#0E1326]/90 p-5 flex flex-col sm:flex-row items-stretch sm:items-end gap-3"
          >
            <div className="flex-1 space-y-1.5">
              <label className="text-xs font-semibold text-[#CBD5E1] flex items-center gap-1.5">
                <Gift className="h-4 w-4 text-[#00FF87]" />
                <span>{isAr ? 'تفعيل رمز دعوة صديق' : 'Redeem Referral Code'}</span>
              </label>
              <input
                value={redeemCode}
                onChange={(e) => setRedeemCode(e.target.value)}
                placeholder="KRP-XXXXXX"
                className="w-full min-h-[42px] rounded-xl border border-white/15 bg-[#080B16] px-3.5 py-2 text-xs font-mono-tabular text-white"
              />
            </div>
            <select
              value={redeemGame}
              onChange={(e) => setRedeemGame(e.target.value as GameType)}
              className="min-h-[42px] rounded-xl border border-white/15 bg-[#080B16] px-3 py-2 text-xs text-white"
            >
              <option value="freefire">Free Fire</option>
              <option value="pubg">PUBG Mobile</option>
            </select>
            <button
              type="submit"
              disabled={redeemingRef || !redeemCode.trim()}
              className="min-h-[42px] rounded-xl bg-[#00FF87] px-5 py-2 text-xs font-bold text-[#080B16] disabled:opacity-50 cursor-pointer"
            >
              {redeemingRef ? <Loader2 className="h-4 w-4 animate-spin mx-auto" /> : isAr ? 'تفعيل' : 'Redeem'}
            </button>
          </form>

          {economyError && (
            <div className="rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 flex items-center justify-between gap-3 text-xs text-red-200">
              <div className="flex items-center gap-2 min-w-0">
                <AlertCircle className="h-4 w-4 shrink-0 text-red-300" />
                <span className="truncate">{economyError}</span>
              </div>
              <button
                type="button"
                onClick={() => void loadEconomyData({ force: true })}
                className="shrink-0 rounded-lg border border-red-400/40 bg-red-500/20 px-3 py-1.5 font-semibold text-red-100 hover:bg-red-500/30 cursor-pointer"
              >
                {isAr ? 'إعادة المحاولة' : 'Retry'}
              </button>
            </div>
          )}

          {/* Economy & DNA History */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-white/10 bg-[#0E1326]/90 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-[#F8FAFC]">
                  {isAr ? `سجل النقاط (${transactions.length})` : `Point History (${transactions.length})`}
                </h3>
                <button
                  type="button"
                  onClick={() => void loadEconomyData({ force: true })}
                  className="rounded-lg border border-white/10 p-1.5 text-[#94A3B8] hover:text-white cursor-pointer"
                  aria-label="Refresh"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingEconomy ? 'animate-spin' : ''}`} />
                </button>
              </div>
              {loadingEconomy ? (
                <div className="space-y-2 animate-pulse">
                  <div className="h-12 rounded-xl bg-white/5" />
                  <div className="h-12 rounded-xl bg-white/5" />
                </div>
              ) : transactions.length === 0 ? (
                <p className="text-xs text-[#94A3B8] py-4">{isAr ? 'لا توجد حركات نقاط بعد.' : 'No transactions yet.'}</p>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {transactions.slice(0, 12).map((tx) => (
                    <div key={tx.id} className="rounded-xl border border-white/10 bg-[#080B16]/60 px-3.5 py-2.5 flex items-center justify-between text-xs">
                      <div className="min-w-0">
                        <div className="font-semibold text-[#F8FAFC] truncate">{tx.description}</div>
                        <div className="text-[10px] text-[#94A3B8]">{tx.game.toUpperCase()}</div>
                      </div>
                      <span className={`font-mono-tabular font-bold ${tx.amount >= 0 ? 'text-[#00FF87]' : 'text-red-300'}`}>
                        {tx.amount >= 0 ? `+${tx.amount}` : tx.amount}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#0E1326]/90 p-5 space-y-3">
              <h3 className="font-display text-sm font-bold text-[#F8FAFC]">
                {isAr ? `بطاقات DNA (${dnaCards.length})` : `DNA Cards (${dnaCards.length})`}
              </h3>
              {loadingEconomy ? (
                <div className="space-y-2 animate-pulse">
                  <div className="h-12 rounded-xl bg-white/5" />
                  <div className="h-12 rounded-xl bg-white/5" />
                </div>
              ) : dnaCards.length === 0 ? (
                <p className="text-xs text-[#94A3B8] py-4">{isAr ? 'لم تنشئ أي بطاقة DNA بعد.' : 'No DNA cards generated yet.'}</p>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {dnaCards.slice(0, 12).map((card) => (
                    <div key={card.id} className="rounded-xl border border-white/10 bg-[#080B16]/60 px-3.5 py-2.5 flex items-center justify-between text-xs">
                      <div className="min-w-0">
                        <div className="font-semibold text-[#F8FAFC] truncate">{card.nickname}</div>
                        <div className="text-[10px] text-[#94A3B8] font-mono-tabular">
                          {card.game.toUpperCase()} · UID {card.uid}
                        </div>
                      </div>
                      <span className="rounded-lg border border-[#00FF87]/30 bg-[#00FF87]/10 px-2 py-0.5 text-[10px] font-bold text-[#00FF87]">
                        DNA
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          {publicConfig?.dnaCardCost != null && (
            <p className="text-[11px] text-[#94A3B8] text-center">
              {isAr
                ? `تكلفة توليد بطاقة DNA: ${publicConfig.dnaCardCost} نقاط من محفظة اللعبة.`
                : `DNA card generation cost: ${publicConfig.dnaCardCost} points per card.`}
            </p>
          )}
        </div>
      )}

      {/* TAB: FAVORITES */}
      {activeTab === 'favorites' && (
        <div className="rounded-2xl border border-white/10 bg-[#0E1326]/90 p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#F8FAFC] flex items-center gap-2">
              <Bookmark className="h-5 w-5 text-[#00E5FF]" />
              <span>{isAr ? 'الصور والأعمال المفضلة' : 'Saved Favorites'}</span>
            </h2>
            <button
              type="button"
              onClick={() => setActiveTab('library')}
              className="rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-3.5 py-1.5 text-xs font-bold text-[#00E5FF] cursor-pointer"
            >
              {isAr ? 'إضافة المزيد' : 'Add More'}
            </button>
          </div>
          {favorites.length === 0 ? (
            <div className="py-10 text-center space-y-2 text-xs text-[#94A3B8]">
              <Heart className="h-8 w-8 mx-auto text-[#475569]" />
              <p>{isAr ? 'مفضلتك فارغة حالياً.' : 'Your favorites collection is empty.'}</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
              {favorites.map((fav) => (
                <div key={fav.url} className="group relative overflow-hidden rounded-2xl border border-white/10 bg-[#080B16]">
                  <img
                    src={resolveAvatarSrc(fav.url) || FALLBACK_AVATAR}
                    alt={fav.title}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.src = FALLBACK_AVATAR;
                    }}
                    className="aspect-square w-full object-cover"
                  />
                  <div className="p-2.5 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white truncate">{fav.title}</span>
                    <button
                      type="button"
                      onClick={() => void handleToggleFavorite(fav)}
                      className="rounded-lg border border-red-400/30 p-1.5 text-red-300 hover:bg-red-500/15 cursor-pointer"
                      aria-label="Remove favorite"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: SETTINGS & PRIVACY */}
      {activeTab === 'settings' && (
        <form onSubmit={(e) => void handleSaveProfileSettings(e)} className="space-y-5">
          <div className="rounded-2xl border border-white/10 bg-[#0E1326]/90 p-5 sm:p-6 space-y-5">
            <h2 className="font-display text-lg font-bold text-[#F8FAFC]">
              {isAr ? 'تعديل الملف الشخصي' : 'Edit Profile Details'}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="space-y-1.5">
                <label className="font-semibold text-[#CBD5E1]">
                  {isAr ? 'اسم المستخدم (Username)' : 'Username'}
                </label>
                <input
                  value={username}
                  disabled={profileSettings?.allowUsernameChange === false}
                  onChange={(e) => setUsername(e.target.value)}
                  maxLength={24}
                  className="w-full min-h-[42px] rounded-xl border border-white/15 bg-[#080B16] px-3.5 py-2 text-white disabled:opacity-60"
                />
              </div>
              <div className="space-y-1.5">
                <label className="font-semibold text-[#CBD5E1]">
                  {isAr ? 'الاسم المعروض' : 'Display Name'}
                </label>
                <input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  maxLength={60}
                  className="w-full min-h-[42px] rounded-xl border border-white/15 bg-[#080B16] px-3.5 py-2 text-white"
                />
              </div>
              <div className="space-y-1.5 md:col-span-2">
                <label className="font-semibold text-[#CBD5E1]">
                  {isAr ? 'الوصف الشخصي (Bio)' : 'Bio'}
                </label>
                <textarea
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  maxLength={240}
                  rows={3}
                  placeholder={isAr ? 'اكتب نبذة قصيرة عنك كلاعب...' : 'Tell players about your squad, rank, or style...'}
                  className="w-full rounded-xl border border-white/15 bg-[#080B16] px-3.5 py-2.5 text-white resize-none"
                />
                <div className="text-end text-[10px] text-[#64748B] font-mono-tabular">{bio.length}/240</div>
              </div>
              <div className="space-y-1.5">
                <label className="font-semibold text-[#CBD5E1]">
                  {isAr ? 'معرّف Free Fire المفضل (UID)' : 'Favorite Free Fire UID'}
                </label>
                <input
                  value={favoriteUid}
                  onChange={(e) => setFavoriteUid(e.target.value.replace(/\D/g, '').slice(0, 12))}
                  placeholder="123456789"
                  className="w-full min-h-[42px] rounded-xl border border-white/15 bg-[#080B16] px-3.5 py-2 font-mono-tabular text-white"
                />
              </div>
            </div>

            {/* Theme Accent Picker */}
            <div className="space-y-2.5 pt-3 border-t border-white/10">
              <div className="text-xs font-semibold text-[#CBD5E1]">
                {isAr ? 'الثيم اللوني للملف الشخصي' : 'Profile Accent Theme'}
              </div>
              <div className="flex flex-wrap gap-2">
                {(Object.keys(THEME_ACCENTS) as ProfileThemeId[]).map((id) => {
                  const accent = THEME_ACCENTS[id];
                  const selected = profileTheme === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setProfileTheme(id)}
                      className={`inline-flex min-h-[38px] items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                        selected
                          ? 'border-white/50 bg-white/10 text-white'
                          : 'border-white/10 bg-[#080B16]/70 text-[#94A3B8]'
                      }`}
                    >
                      <span
                        className="h-3.5 w-3.5 rounded-full"
                        style={{ backgroundColor: accent.primary }}
                      />
                      <span>{isAr ? accent.labelAr : isFr ? accent.labelFr : accent.labelEn}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Background Picker */}
            <div className="space-y-2.5 pt-3 border-t border-white/10">
              <div className="text-xs font-semibold text-[#CBD5E1]">
                {isAr ? 'خلفية بطاقة الملف الشخصي' : 'Profile Card Background'}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {(Object.keys(PROFILE_BACKGROUNDS) as ProfileBackgroundId[]).map((id) => {
                  const bg = PROFILE_BACKGROUNDS[id];
                  const selected = profileBackground === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setProfileBackground(id)}
                      className={`rounded-xl border p-3 text-center text-[11px] font-semibold transition cursor-pointer ${bg.className} ${
                        selected ? 'border-[#00E5FF] ring-2 ring-[#00E5FF]/40 text-white' : 'border-white/10 text-[#94A3B8]'
                      }`}
                    >
                      {isAr ? bg.labelAr : isFr ? bg.labelFr : bg.labelEn}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Privacy Controls */}
            <div className="space-y-3 pt-3 border-t border-white/10">
              <div className="text-xs font-semibold text-[#CBD5E1]">
                {isAr ? 'إعدادات الخصوصية' : 'Privacy Settings'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {(
                  [
                    { key: 'showUid', labelAr: 'إظهار UID المفضل', labelEn: 'Show Favorite UID' },
                    { key: 'showActivity', labelAr: 'إظهار إحصائيات النشاط', labelEn: 'Show Activity Stats' },
                    { key: 'showFavorites', labelAr: 'إظهار قسم المفضلة', labelEn: 'Show Favorites' },
                    { key: 'showWallets', labelAr: 'إظهار رصيد النقاط', labelEn: 'Show Point Balances' },
                  ] as const
                ).map((item) => {
                  const on = privacy[item.key];
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setPrivacy((p) => ({ ...p, [item.key]: !p[item.key] }))}
                      className={`min-h-[42px] flex items-center justify-between rounded-xl border px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                        on
                          ? 'border-[#00FF87]/35 bg-[#00FF87]/10 text-[#F8FAFC]'
                          : 'border-white/10 bg-[#080B16]/70 text-[#94A3B8]'
                      }`}
                    >
                      <span>{isAr ? item.labelAr : item.labelEn}</span>
                      {on ? (
                        <Eye className="h-4 w-4 text-[#00FF87]" />
                      ) : (
                        <EyeOff className="h-4 w-4 text-[#64748B]" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Language Selection */}
            <div className="pt-3 border-t border-white/10">
              <div className="space-y-2 max-w-xs">
                <div className="text-xs font-semibold text-[#CBD5E1] flex items-center gap-1.5">
                  <Globe className="h-3.5 w-3.5 text-[#00E5FF]" />
                  <span>{isAr ? 'اللغة' : 'Language'}</span>
                </div>
                <div className="flex gap-2">
                  {(['ar', 'en', 'fr'] as SupportedLanguage[]).map((l) => (
                    <button
                      key={l}
                      type="button"
                      onClick={() => setLang(l)}
                      className={`flex-1 min-h-[38px] rounded-xl border text-xs font-bold uppercase cursor-pointer ${
                        lang === l
                          ? 'border-[#00E5FF]/50 bg-[#00E5FF]/15 text-[#00E5FF]'
                          : 'border-white/10 bg-[#080B16] text-[#94A3B8]'
                      }`}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Save & Reset Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/10">
              <button
                type="button"
                disabled={resettingProfile}
                onClick={() => void handleResetDefaults()}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-[#CBD5E1] hover:text-white cursor-pointer"
              >
                <RotateCcw className={`h-4 w-4 ${resettingProfile ? 'animate-spin' : ''}`} />
                <span>{isAr ? 'إعادة الإعدادات الافتراضية' : 'Reset Defaults'}</span>
              </button>
              <button
                type="submit"
                disabled={savingProfile}
                className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-gradient-to-r ${activeAccent.gradient} px-6 py-2 text-xs font-bold text-[#080B16] shadow-lg disabled:opacity-50 cursor-pointer`}
              >
                {savingProfile ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                <span>{isAr ? 'حفظ التغييرات' : 'Save Changes'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Preview Modal before applying Library Image */}
      {previewItem && (
        <div
          className="fixed inset-0 z-[85] flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-3xl border border-white/15 bg-[#0E1326] overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
              <div>
                <h3 className="font-display text-sm font-bold text-[#F8FAFC]">{previewItem.name}</h3>
                <p className="text-[11px] text-[#94A3B8] uppercase">{previewItem.category}</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-[#94A3B8] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 flex flex-col items-center gap-4">
              <img
                src={resolveAvatarSrc(previewItem.url) || FALLBACK_AVATAR}
                alt={previewItem.name}
                referrerPolicy="no-referrer"
                className={`border-2 border-[#00E5FF]/50 ${
                  previewItem.type === 'avatar'
                    ? 'h-56 w-56 rounded-3xl object-cover'
                    : 'w-full max-h-60 object-contain rounded-2xl bg-[#080B16]'
                }`}
              />
              <div className="flex w-full items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  className="min-h-[42px] rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-[#CBD5E1] cursor-pointer"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="button"
                  disabled={savingProfile}
                  onClick={() =>
                    void handleApplyPreset(previewItem.type, previewItem.url, previewItem.name)
                  }
                  className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#2563EB] px-5 py-2 text-xs font-bold text-[#080B16] cursor-pointer"
                >
                  {savingProfile ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                  <span>
                    {previewItem.type === 'avatar'
                      ? isAr
                        ? 'اعتماد كصورة شخصية'
                        : 'Set as Avatar'
                      : isAr
                      ? 'اعتماد كغلاف'
                      : 'Set as Banner'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Crop / Zoom / Pan Modal for Custom Uploads */}
      <ImageCropModal
        isOpen={cropOpen}
        file={cropFile}
        mode={cropMode}
        lang={lang}
        isSaving={uploadingMedia}
        onClose={() => {
          if (uploadingMedia) return;
          setCropOpen(false);
          setCropFile(null);
        }}
        onConfirm={(dataUrl) => void handleCropConfirmed(dataUrl)}
      />
    </div>
  );
};
