import {
  AlertTriangle,
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  Crown,
  Dna,
  Gem,
  Heart,
  Hourglass,
  Layers,
  Shield,
  Sparkles,
  Swords,
  UserCheck,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiUrl } from '../lib/api.ts';
import { formatAlgiersExactParts, formatAlgiersTime } from '../lib/dateTime.ts';
import { isImageUrlFailed, markImageUrlFailed } from '../lib/imageCache.ts';
import { useI18n } from '../lib/i18n.ts';
import type {
  FreeFireAccountProfile,
  FreeFireBrModeStats,
  FreeFireEquippedItem,
} from '../types/krypton.ts';
import { UserAvatar } from './UserAvatar.tsx';

interface AccountResultsDashboardProps {
  profile: FreeFireAccountProfile;
  resolvedBannerSrc: string;
  onBannerError: () => void;
  dnaEnabled: boolean;
  likesEnabled?: boolean;
  onOpenDnaCard?: (profile: FreeFireAccountProfile) => void;
  likesDrawerOpen: boolean;
  onToggleLikesDrawer: () => void;
  likesDrawerNode?: React.ReactNode;
  isAdmin?: boolean;
}

const MISSING_MARKERS = new Set([
  'غير متاح',
  'غير متاح من المصدر',
  'غير محدد',
  'غير مجهز / غير متاح',
  'unavailable',
  'n/a',
  'none',
  'null',
  'undefined',
  '—',
  '-',
]);

function hasPresentValue(val: unknown): boolean {
  if (val === null || val === undefined) return false;
  if (typeof val === 'number') return Number.isFinite(val);
  if (typeof val === 'boolean') return true;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return false;
    return !MISSING_MARKERS.has(trimmed.toLowerCase());
  }
  return true;
}

function sourceLabel(src?: string): string {
  if (!src) return 'Primary';
  return src;
}

function formatExactDateTime(
  iso?: string,
  datePart?: string,
  _timePart?: string,
  _timezone?: string
): { date: string; time: string | null; tz: string; available: boolean } {
  const validIso = hasPresentValue(iso) ? iso : undefined;
  const validDate = hasPresentValue(datePart) ? String(datePart) : undefined;
  if (!validIso && !validDate) {
    return { date: '', time: null, tz: '', available: false };
  }
  // Always convert canonical UTC ISO timestamp to Africa/Algiers time.
  // Never trust pre-sliced UTC date/time fields when ISO is available.
  return formatAlgiersExactParts(validIso, validDate);
}

function getBrStatFields(s: FreeFireBrModeStats): Array<[string, string | number]> {
  return (
    [
      ['Matches', s.matches],
      ['Wins', s.wins],
      ['Kills', s.kills],
      ['Deaths', s.deaths],
      ['Headshots', s.headshots],
      ['HS Kills', s.headshotKills],
      ['Damage', s.damage],
      ['MVPs', s.mvps],
      ['Assists', s.assists],
      ['Rank', s.rank],
      ['Season', s.season],
      ['Marks', s.marks],
      ['Survival', s.survivalTime],
      ['Distance', s.distanceTravelled],
    ] as Array<[string, string | number | undefined]>
  ).filter(([, v]) => hasPresentValue(v)) as Array<[string, string | number]>;
}

function renderBrStatRow(s: FreeFireBrModeStats) {
  const fields = getBrStatFields(s);
  const hasWinRate = typeof s.winRate === 'number' && Number.isFinite(s.winRate);
  if (fields.length === 0 && !hasWinRate) return null;

  return (
    <div key={s.mode} className="rounded-xl border border-white/10 bg-[#0D0D0D] p-4 space-y-2.5">
      <div className="flex items-center justify-between border-b border-white/10 pb-2">
        <span className="font-display text-xs font-bold uppercase tracking-wider text-[#FF851B]">
          {s.mode} Mode
        </span>
        {hasWinRate && (
          <span className="font-mono-tabular text-[11px] text-[#94A3B8]">
            WR: {s.winRate}%
          </span>
        )}
      </div>
      {fields.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono-tabular text-[11px]">
          {fields.map(([label, val]) => (
            <div key={label} className="flex flex-col">
              <span className="text-[#94A3B8] text-[10px]">{label}</span>
              <span className="text-[#F8FAFC] font-bold">
                {typeof val === 'number' ? val.toLocaleString() : val}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ResilientAssetImage({
  src,
  alt,
  width,
  height,
  className,
  onExhausted,
  priority = false,
}: {
  src: string;
  alt: string;
  width: number;
  height: number;
  className: string;
  onExhausted: () => void;
  priority?: boolean;
}) {
  const effectiveSrc = src.startsWith('/api/') ? apiUrl(src) : src;
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (isImageUrlFailed(effectiveSrc)) {
      onExhausted();
      return;
    }
    setLoaded(false);
  }, [effectiveSrc]);

  if (isImageUrlFailed(effectiveSrc)) {
    return null;
  }

  return (
    <div className="relative shrink-0 inline-flex items-center justify-center">
      {!loaded && (
        <div
          aria-hidden="true"
          style={{ width, height }}
          className="absolute inset-0 rounded-lg bg-white/5 animate-pulse border border-white/10"
        />
      )}
      <img
        src={effectiveSrc}
        alt={alt}
        width={width}
        height={height}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        className={`${className} transition-opacity duration-200 ${loaded ? 'opacity-100' : 'opacity-0'}`}
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
        onError={() => {
          markImageUrlFailed(effectiveSrc);
          onExhausted();
        }}
      />
    </div>
  );
}

function ItemGrid({
  items,
  brokenKeys,
  onBreak,
  prefix,
  isAdmin,
}: {
  items: FreeFireEquippedItem[];
  brokenKeys: Record<string, boolean>;
  onBreak: (key: string) => void;
  prefix: string;
  isAdmin?: boolean;
}) {
  if (items.length === 0) {
    return null;
  }
  return (
    <div className="grid grid-cols-1 min-[360px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
      {items.map((item, i) => {
        const key = `${prefix}-${item.id || i}`;
        const resolvedItemSrc = hasPresentValue(item.imageUrl)
          ? item.imageUrl!.startsWith('/api/')
            ? apiUrl(item.imageUrl!)
            : item.imageUrl!
          : '';
        const showImg =
          Boolean(resolvedItemSrc) && !brokenKeys[key] && !isImageUrlFailed(resolvedItemSrc);
        const title = hasPresentValue(item.name)
          ? String(item.name)
          : hasPresentValue(item.id)
          ? `${item.category || 'Item'} #${item.id}`
          : String(item.category || 'Item');
        const sublineParts = [
          hasPresentValue(item.rarity) ? item.rarity : null,
          hasPresentValue(item.category) ? item.category : null,
          isAdmin && item.source ? sourceLabel(item.source) : null,
        ].filter(Boolean);

        return (
          <div
            key={key}
            className="min-w-0 rounded-xl border border-white/10 bg-[#0D0D0D] hover:border-[#FF851B]/45 p-3 flex items-center gap-3 transition-colors"
          >
            {showImg ? (
              <ResilientAssetImage
                src={item.imageUrl!}
                alt={title}
                width={56}
                height={56}
                className="h-14 w-14 object-contain rounded-lg bg-black/50 p-1 shrink-0 border border-white/5"
                onExhausted={() => onBreak(key)}
              />
            ) : (
              <div className="h-14 w-14 rounded-lg bg-[#242424] border border-white/5 flex items-center justify-center text-[10px] font-mono-tabular text-[#94A3B8] shrink-0">
                #{String(item.id || '').slice(-4) || 'ITEM'}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-[#F8FAFC] truncate">{title}</div>
              {sublineParts.length > 0 && (
                <div className="text-[10px] font-mono-tabular text-[#94A3B8] mt-0.5 truncate">
                  {sublineParts.join(' · ')}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function AccountResultsDashboard({
  profile,
  resolvedBannerSrc,
  onBannerError,
  dnaEnabled,
  likesEnabled = true,
  onOpenDnaCard,
  likesDrawerOpen,
  onToggleLikesDrawer,
  likesDrawerNode,
  isAdmin = false,
}: AccountResultsDashboardProps) {
  const { lang } = useI18n();
  const [brokenAssetKeys, setBrokenAssetKeys] = useState<Record<string, boolean>>({});
  const [primeBannerBroken, setPrimeBannerBroken] = useState(false);

  useEffect(() => {
    setBrokenAssetKeys({});
  }, [profile.uid]);

  useEffect(() => {
    setPrimeBannerBroken(false);
  }, [profile.uid, profile.primeBannerUrl]);

  const markBroken = (key: string) =>
    setBrokenAssetKeys((prev) => ({ ...prev, [key]: true }));

  const primeBannerSrc = hasPresentValue(profile.primeBannerUrl)
    ? profile.primeBannerUrl!.startsWith('/api/')
      ? apiUrl(profile.primeBannerUrl!)
      : profile.primeBannerUrl!
    : '';
  const showPrimeBanner =
    Boolean(primeBannerSrc) && !primeBannerBroken && !isImageUrlFailed(primeBannerSrc);

  const created = formatExactDateTime(
    profile.accountCreatedAt,
    profile.accountCreatedDate,
    profile.accountCreatedTime,
    profile.accountCreatedTimezone
  );
  const lastLogin = formatExactDateTime(
    profile.lastLogin,
    profile.lastLoginDate,
    profile.lastLoginTime,
    profile.lastLoginTimezone
  );
  const hasAccountAge = Boolean(profile.accountAge && Number.isFinite(profile.accountAge.totalDays));
  const hasAnyTimelineCard = true;

  const sourcesLine = isAdmin
    ? [
        profile.providerName || 'Primary',
        ...(profile.supplementarySourcesUsed || []).map((s) => sourceLabel(s)),
      ].join(' · ')
    : '';

  const skinsItems = (profile.equippedItems || []).filter(
    (item) => hasPresentValue(item?.name) || hasPresentValue(item?.id) || hasPresentValue(item?.imageUrl)
  );
  const emotesItems = (profile.emotes || []).filter(
    (item) => hasPresentValue(item?.name) || hasPresentValue(item?.id) || hasPresentValue(item?.imageUrl)
  );
  const animItems = (profile.arrivalAnimations || []).filter(
    (item) => hasPresentValue(item?.name) || hasPresentValue(item?.id) || hasPresentValue(item?.imageUrl)
  );
  const emotesAndAnim = [...emotesItems, ...animItems];

  const validBrStats = (profile.brStatistics || []).filter((s) => {
    const hasFields = getBrStatFields(s).length > 0;
    const hasWr = typeof s.winRate === 'number' && Number.isFinite(s.winRate);
    return hasFields || hasWr;
  });

  const csStats = profile.csStatistics;
  const csFields = csStats
    ? (
        [
          ['Matches', csStats.matches],
          ['Wins', csStats.wins],
          ['Kills', csStats.kills],
          ['Deaths', csStats.deaths],
          ['Headshots', csStats.headshots],
          ['HS Kills', csStats.headshotKills],
          ['Damage', csStats.damage],
          ['MVPs', csStats.mvps],
          ['Assists', csStats.assists],
          ['Rank', csStats.rank],
          ['Stars', csStats.stars],
          ['Season', csStats.season],
          ['Marks', csStats.marks],
          ['Survival', csStats.survivalTime],
          ['Distance', csStats.distanceTravelled],
        ] as Array<[string, string | number | undefined]>
      ).filter(([, v]) => hasPresentValue(v)) as Array<[string, string | number]>
    : [];

  // Primary Account Info visibility checks (preserving valid 0 and false!)
  const hasLevel = typeof profile.level === 'number' && Number.isFinite(profile.level);
  const hasExp = typeof profile.exp === 'number' && Number.isFinite(profile.exp);
  const showLevelCard = hasLevel || hasExp;

  const hasLikes = typeof profile.likes === 'number' && Number.isFinite(profile.likes);
  const hasDiamondCost =
    typeof profile.diamondCost === 'number' && Number.isFinite(profile.diamondCost);
  const showLikesCard = hasLikes || hasDiamondCost;

  const regionCode = hasPresentValue(profile.accountRegion)
    ? profile.accountRegion
    : hasPresentValue(profile.region)
    ? profile.region
    : null;
  const regionSub = hasPresentValue(profile.regionName)
    ? profile.regionName
    : hasPresentValue(profile.gender)
    ? profile.gender
    : null;
  const showRegionCard = Boolean(regionCode);

  const hasKnownBanStatus = profile.banStatus === 'Banned' || profile.banStatus === 'Clean';
  const hasCreditScore =
    typeof profile.creditScore === 'number' && Number.isFinite(profile.creditScore);
  const showStatusCard = hasKnownBanStatus || hasCreditScore;

  const titleValue = hasPresentValue(profile.titleName)
    ? String(profile.titleName)
    : hasPresentValue(profile.titleId)
    ? `#${profile.titleId}`
    : null;
  const bpBadgesValue = profile.booyahPassBadges ?? profile.passes?.badges;
  const hasBpBadges = typeof bpBadgesValue === 'number' && Number.isFinite(bpBadgesValue);
  const rarityTier = hasPresentValue(profile.valuation?.rarityTier)
    ? profile.valuation!.rarityTier!
    : null;
  const showTitleCard = Boolean(titleValue || hasBpBadges || rarityTier);

  const validExtraFields = profile.extraFields
    ? Object.entries(profile.extraFields)
        .filter(([, value]) => hasPresentValue(value))
        .slice(0, 8)
    : [];
  const hasPassesInfo =
    typeof profile.passes?.booyahPass === 'boolean' ||
    typeof profile.passes?.elitePass === 'boolean' ||
    (typeof profile.passes?.level === 'number' && Number.isFinite(profile.passes.level));
  const passSummaryParts = [
    typeof profile.passes?.booyahPass === 'boolean'
      ? profile.passes.booyahPass
        ? 'Booyah Pass'
        : 'No Booyah Pass'
      : null,
    typeof profile.passes?.elitePass === 'boolean'
      ? profile.passes.elitePass
        ? 'Elite Pass'
        : 'No Elite Pass'
      : null,
    typeof profile.passes?.level === 'number' && Number.isFinite(profile.passes.level)
      ? `Lv.${profile.passes.level}`
      : null,
  ].filter(Boolean);

  const showSecondaryAccountGrid =
    hasPresentValue(profile.accountType) ||
    hasPresentValue(profile.veteranLabel) ||
    (typeof profile.diamondsSpent === 'number' && Number.isFinite(profile.diamondsSpent)) ||
    typeof profile.isDeleted === 'boolean' ||
    (hasPassesInfo && passSummaryParts.length > 0) ||
    validExtraFields.length > 0;

  const showAccountInfoSection =
    showLevelCard ||
    showLikesCard ||
    showRegionCard ||
    showStatusCard ||
    showTitleCard ||
    showSecondaryAccountGrid;

  // Guild & Rank visibility checks
  const hasGuildName = hasPresentValue(profile.guildName);
  const hasGuildId = hasPresentValue(profile.guildId);
  const hasGuildLevel =
    typeof profile.guildLevel === 'number' && Number.isFinite(profile.guildLevel);
  const hasGuildMembers =
    typeof profile.guildMembers === 'number' && Number.isFinite(profile.guildMembers);
  const hasGuildCaptain = hasPresentValue(profile.guildCaptainId);
  const showGuildSection =
    hasGuildName || hasGuildId || hasGuildLevel || hasGuildMembers || hasGuildCaptain;

  const hasBrRank = hasPresentValue(profile.brRank);
  const hasBrPoints = typeof profile.brPoints === 'number' && Number.isFinite(profile.brPoints);
  const hasBrMaxRank = hasPresentValue(profile.brMaxRank);
  const hasBrImg = hasPresentValue(profile.rankImages?.br) && !brokenAssetKeys['rank-br'];
  const showBrCard = hasBrRank || hasBrPoints || hasBrMaxRank || hasBrImg;

  const hasCsRank = hasPresentValue(profile.csRank);
  const hasCsStars = typeof profile.csStars === 'number' && Number.isFinite(profile.csStars);
  const hasCsMaxRank = hasPresentValue(profile.csMaxRank);
  const hasCsImg = hasPresentValue(profile.rankImages?.cs) && !brokenAssetKeys['rank-cs'];
  const showCsCard = hasCsRank || hasCsStars || hasCsMaxRank || hasCsImg;

  const showRankSection = showBrCard || showCsCard;

  // Character & Pet visibility checks
  const hasCharName = hasPresentValue(profile.characterName);
  const hasCharId = hasPresentValue(profile.characterId);
  const hasCharImg = hasPresentValue(profile.characterImageUrl) && !brokenAssetKeys['char-img'];
  const hasCharSkills = Array.isArray(profile.equippedSkills) && profile.equippedSkills.length > 0;
  const showCharacterCard = hasCharName || hasCharId || hasCharImg || hasCharSkills;

  const hasPetName = hasPresentValue(profile.petName);
  const hasPetId = hasPresentValue(profile.petId);
  const hasPetImg = hasPresentValue(profile.petImageUrl) && !brokenAssetKeys['pet-img'];
  const hasPetLevel = typeof profile.petLevel === 'number' && Number.isFinite(profile.petLevel);
  const hasPetSkinId = hasPresentValue(profile.petSkinId);
  const hasPetExp = typeof profile.petExp === 'number' && Number.isFinite(profile.petExp);
  const showPetCard =
    hasPetName || hasPetId || hasPetImg || hasPetLevel || hasPetSkinId || hasPetExp;

  const showLoadoutSection = showCharacterCard || showPetCard;

  return (
    <div
      data-testid="account-checker-result"
      className="rounded-2xl border border-[#FF851B]/20 bg-[#101010] overflow-hidden shadow-[0_24px_80px_rgba(0,0,0,0.5)] ring-1 ring-white/[0.03] space-y-0"
    >
      {/* 1. Profile Header & 5. Profile Banner */}
      <div className="relative min-h-[220px] sm:min-h-[260px] w-full overflow-hidden border-b border-white/10 bg-[#171717] flex flex-col justify-between gap-5 p-4 sm:p-7">
        <img
          src={resolvedBannerSrc}
          alt={`${profile.nickname} banner`}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={onBannerError}
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#141414] via-[#141414]/65 to-[#141414]/30" />

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tabular">
          <div className="flex flex-wrap items-center gap-2 text-[#E2E8F0]">
            {isAdmin && (
              <span className="text-[#FF851B] font-semibold">Sources: {sourcesLine}</span>
            )}
            {hasPresentValue(profile.releaseVersion) && (
              <span className="text-[#E2E8F0]">
                {isAdmin ? '· ' : ''}
                {profile.releaseVersion}
                {hasPresentValue(profile.seasonId) ? ` S${profile.seasonId}` : ''}
              </span>
            )}
            {profile.cached && (
              <span className="text-[#FF851B]">
                · Cached
                {profile.cachedAt
                  ? ` (${formatAlgiersTime(profile.cachedAt, { includeSeconds: false, includeTz: true })})`
                  : ''}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[#E2E8F0]">
            {(hasPresentValue(profile.accountRegion) || hasPresentValue(profile.regionName)) && (
              <span>
                {profile.regionFlag ? `${profile.regionFlag} ` : ''}
                {hasPresentValue(profile.regionName)
                  ? `${profile.regionName} (${profile.accountRegion || profile.region})`
                  : profile.accountRegion}
              </span>
            )}
            {typeof profile.primeLevel === 'number' && Number.isFinite(profile.primeLevel) && (
              <span className="text-[#FF851B]">· Prime Lv.{profile.primeLevel}</span>
            )}
          </div>
        </div>

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="relative shrink-0">
              <UserAvatar
                src={profile.avatarUrl}
                name={profile.nickname}
                size="lg"
                shape="rounded"
                priority
                className="border-2 border-[#FF851B]/70 bg-[#171717] h-16 w-16 sm:h-20 sm:w-20 shadow-[0_0_24px_rgba(255,133,27,0.16)]"
              />
              {showPrimeBanner && (
                <img
                  src={primeBannerSrc}
                  alt="Prime Banner"
                  data-testid="prime-banner-badge"
                  loading="eager"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => {
                    markImageUrlFailed(primeBannerSrc);
                    setPrimeBannerBroken(true);
                  }}
                  className="pointer-events-none select-none absolute -top-2 -right-2 sm:-top-2.5 sm:-right-2.5 z-20 h-7 w-auto max-w-[76px] sm:h-8 sm:max-w-[92px] object-contain rounded drop-shadow-[0_4px_12px_rgba(0,0,0,0.85)]"
                />
              )}
            </div>
            <div className="min-w-0 space-y-1">
              <div className="text-[11px] font-mono-tabular text-[#CBD5E1] truncate">
                UID {profile.uid}
                {titleValue ? ` · Title: ${titleValue}` : ''}
              </div>
              <h3 className="font-display text-xl sm:text-3xl font-extrabold text-[#F8FAFC] leading-tight break-words">
                {profile.nickname}
              </h3>
              {hasPresentValue(profile.signature) && (
                <p className="text-xs text-[#CBD5E1] line-clamp-2 max-w-xl">
                  {profile.signature}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0 max-w-full">
            {onOpenDnaCard && dnaEnabled && (
              <button
                type="button"
                onClick={() => onOpenDnaCard(profile)}
                className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#FF851B]/60 bg-[#FF851B]/15 px-3.5 sm:px-4 py-2 text-xs font-bold text-[#FF851B] hover:bg-[#FF851B] hover:text-[#0D0D0D] transition-all cursor-pointer text-center"
              >
                <Dna className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {lang === 'ar'
                    ? 'إنشاء بطاقة DNA'
                    : lang === 'fr'
                    ? 'Générer carte DNA'
                    : 'Generate DNA Card'}
                </span>
              </button>
            )}

            {likesEnabled && (
              <button
                type="button"
                data-testid="checker-likes-boost-btn"
                aria-expanded={likesDrawerOpen}
                aria-controls="ff-likes-inline-panel"
                onClick={onToggleLikesDrawer}
                className={`min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl px-3.5 sm:px-4 py-2 text-xs font-bold transition-all cursor-pointer text-center ${
                  likesDrawerOpen
                    ? 'bg-[#FF851B] text-[#0D0D0D] border border-[#FF851B]'
                    : 'border border-rose-400/50 bg-rose-500/15 text-[#F8FAFC] hover:bg-rose-500/25'
                }`}
              >
                <Heart
                  className={`h-3.5 w-3.5 shrink-0 ${
                    likesDrawerOpen
                      ? 'text-[#0D0D0D] fill-[#0D0D0D]'
                      : 'text-rose-400 fill-rose-400'
                  }`}
                />
                <span>زيادة الإعجابات</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {likesDrawerNode}

      <div className="p-4 sm:p-6 lg:p-7 space-y-7 bg-gradient-to-b from-[#111111] to-[#0D0D0D]">
        {/* 2. Account Information */}
        {showAccountInfoSection && (
          <section className="rounded-2xl border border-white/10 bg-[#141414] p-4 sm:p-5 space-y-4 shadow-lg">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <h4 className="font-display text-xs font-bold uppercase tracking-wider text-[#E2E8F0] inline-flex items-center gap-2">
                <Sparkles className="h-3.5 w-3.5 text-[#FF851B]" />
                <span>معلومات الحساب / Account Information</span>
              </h4>
              {isAdmin && (
                <span className="text-[10px] font-mono-tabular text-[#94A3B8]">
                  Source: {sourceLabel(profile.fieldSources?.level || profile.fieldSources?.nickname)}
                </span>
              )}
            </div>

            {(showLevelCard || showLikesCard || showRegionCard || showStatusCard || showTitleCard) && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3">
                {showLevelCard && (
                  <div className="min-w-0 rounded-xl border border-white/10 bg-[#101010] p-3 sm:p-3.5">
                    <div className="text-[10px] text-[#94A3B8]">المستوى / Level</div>
                    {hasLevel && (
                      <div className="mt-1 font-mono-tabular text-base sm:text-lg font-extrabold text-[#F8FAFC] break-words">
                        Lv. {profile.level}
                      </div>
                    )}
                    {hasExp && (
                      <div className="text-[10px] font-mono-tabular text-[#94A3B8] truncate">
                        XP: {profile.exp!.toLocaleString()}
                      </div>
                    )}
                  </div>
                )}

                {showLikesCard && (
                  <div className="min-w-0 rounded-xl border border-white/10 bg-[#101010] p-3 sm:p-3.5">
                    <div className="text-[10px] text-[#94A3B8]">الإعجابات / Likes</div>
                    {hasLikes && (
                      <div className="mt-1 font-mono-tabular text-base sm:text-lg font-extrabold text-[#FF851B] break-words">
                        {profile.likes!.toLocaleString()}
                      </div>
                    )}
                    {hasDiamondCost && (
                      <div className="text-[10px] font-mono-tabular text-[#94A3B8] inline-flex items-center gap-1">
                        <Gem className="h-3 w-3 text-[#FF851B] shrink-0" />
                        <span className="truncate">{profile.diamondCost!.toLocaleString()} Diamonds</span>
                      </div>
                    )}
                  </div>
                )}

                {showRegionCard && (
                  <div className="min-w-0 rounded-xl border border-white/10 bg-[#101010] p-3 sm:p-3.5">
                    <div className="text-[10px] text-[#94A3B8]">المنطقة / Region</div>
                    <div className="mt-1 font-mono-tabular text-sm font-bold text-[#F8FAFC] break-words">
                      {regionCode}
                    </div>
                    {regionSub && (
                      <div className="text-[10px] text-[#94A3B8] truncate">{regionSub}</div>
                    )}
                  </div>
                )}

                {showStatusCard && (
                  <div className="rounded-xl border border-white/10 bg-[#101010] p-3.5">
                    <div className="text-[10px] text-[#94A3B8]">الحظر والشرف / Status</div>
                    {hasKnownBanStatus && (
                      <div
                        className={`mt-1 inline-flex items-center gap-1 text-sm font-bold ${
                          profile.banStatus === 'Banned'
                            ? 'text-red-400'
                            : 'text-emerald-400'
                        }`}
                      >
                        {profile.banStatus === 'Banned' ? (
                          <AlertTriangle className="h-3.5 w-3.5" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        <span>{profile.banStatus === 'Banned' ? 'محظور' : 'سليم'}</span>
                      </div>
                    )}
                    {hasCreditScore && (
                      <div className="text-[10px] font-mono-tabular text-[#94A3B8] mt-1 inline-flex items-center gap-1">
                        {!hasKnownBanStatus && <Shield className="h-3 w-3 text-[#FF851B]" />}
                        <span>Honor: {profile.creditScore}</span>
                      </div>
                    )}
                  </div>
                )}

                {showTitleCard && (
                  <div className="rounded-xl border border-white/10 bg-[#101010] p-3.5">
                    <div className="text-[10px] text-[#94A3B8]">
                      {titleValue ? 'اللقب / Booyah Pass' : 'Booyah Pass'}
                    </div>
                    {titleValue && (
                      <div className="mt-1 text-xs font-bold text-[#F8FAFC] truncate">
                        {titleValue}
                      </div>
                    )}
                    {(hasBpBadges || rarityTier) && (
                      <div className="mt-1 text-[10px] font-mono-tabular text-[#FF851B] inline-flex items-center gap-1">
                        <Crown className="h-3 w-3" />
                        <span>
                          {hasBpBadges ? `${bpBadgesValue} BP Badges` : rarityTier}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {showSecondaryAccountGrid && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 text-xs font-mono-tabular">
                {hasPresentValue(profile.accountType) && (
                  <div className="rounded-xl border border-white/10 bg-[#101010] px-3 py-2.5">
                    <div className="text-[10px] text-[#94A3B8]">نوع الحساب / Account Type</div>
                    <div className="font-bold text-[#F8FAFC] mt-0.5 truncate">{profile.accountType}</div>
                  </div>
                )}
                {hasPresentValue(profile.veteranLabel) && (
                  <div className="rounded-xl border border-white/10 bg-[#101010] px-3 py-2.5">
                    <div className="text-[10px] text-[#94A3B8]">تصنيف القدم / Veteran</div>
                    <div className="font-bold text-[#FF851B] mt-0.5 truncate">{profile.veteranLabel}</div>
                  </div>
                )}
                {typeof profile.diamondsSpent === 'number' && Number.isFinite(profile.diamondsSpent) && (
                  <div className="rounded-xl border border-white/10 bg-[#101010] px-3 py-2.5">
                    <div className="text-[10px] text-[#94A3B8]">إنفاق الجواهر / Diamonds Spent</div>
                    <div className="font-bold text-[#FF851B] mt-0.5">{profile.diamondsSpent.toLocaleString()}</div>
                  </div>
                )}
                {typeof profile.isDeleted === 'boolean' && (
                  <div className="rounded-xl border border-white/10 bg-[#101010] px-3 py-2.5">
                    <div className="text-[10px] text-[#94A3B8]">حالة الحذف / Deleted</div>
                    <div className={`font-bold mt-0.5 ${profile.isDeleted ? 'text-red-400' : 'text-emerald-400'}`}>
                      {profile.isDeleted ? 'Yes' : 'No'}
                    </div>
                  </div>
                )}
                {hasPassesInfo && passSummaryParts.length > 0 && (
                  <div className="rounded-xl border border-white/10 bg-[#101010] px-3 py-2.5">
                    <div className="text-[10px] text-[#94A3B8]">حالة الباس / Passes</div>
                    <div className="font-bold text-[#F8FAFC] mt-0.5 truncate">
                      {passSummaryParts.join(' · ')}
                    </div>
                  </div>
                )}
                {validExtraFields.map(([key, value]) => (
                  <div key={key} className="rounded-xl border border-white/10 bg-[#101010] px-3 py-2.5">
                    <div className="text-[10px] text-[#94A3B8] truncate">{key}</div>
                    <div className="font-bold text-[#F8FAFC] mt-0.5 truncate">{String(value)}</div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* 3. Account Creation Date & Time · 4. Last Login Date & Time · 13. Account Age */}
        {hasAnyTimelineCard && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <section className="rounded-xl border border-white/10 bg-[#151515] p-4 space-y-2 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#E2E8F0] inline-flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-[#FF851B]" />
                  تاريخ ووقت الإنشاء
                </span>
                {isAdmin && created.available && (
                  <span className="text-[10px] font-mono-tabular text-[#94A3B8]">
                    {sourceLabel(profile.fieldSources?.accountCreatedAt)}
                  </span>
                )}
              </div>
              {created.available ? (
                <>
                  <div className="font-mono-tabular text-base font-extrabold text-[#F8FAFC]">
                    {created.date}
                  </div>
                  {created.time ? (
                    <div className="font-mono-tabular text-[11px] text-[#94A3B8]">
                      الوقت: {created.time} · {created.tz}
                    </div>
                  ) : (
                    <div className="font-mono-tabular text-[11px] text-[#94A3B8]">
                      تاريخ فقط من المصدر (الوقت غير متاح)
                    </div>
                  )}
                </>
              ) : (
                <div className="text-xs text-[#94A3B8]">
                  غير متاح من المصدر الحالي
                </div>
              )}
            </section>

            {lastLogin.available && (
              <section className="rounded-xl border border-white/10 bg-[#151515] p-4 space-y-2 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#E2E8F0] inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-[#FF851B]" />
                    آخر تسجيل دخول
                  </span>
                  {isAdmin && (
                    <span className="text-[10px] font-mono-tabular text-[#94A3B8]">
                      {sourceLabel(profile.fieldSources?.lastLogin)}
                    </span>
                  )}
                </div>
                <div className="font-mono-tabular text-base font-extrabold text-[#F8FAFC]">
                  {lastLogin.date}
                </div>
                {lastLogin.time && (
                  <div className="font-mono-tabular text-[11px] text-[#94A3B8]">
                    الوقت: {lastLogin.time} · {lastLogin.tz}
                  </div>
                )}
              </section>
            )}

            {hasAccountAge && profile.accountAge && (
              <section className="rounded-xl border border-[#FF851B]/35 bg-[#17120E] p-4 space-y-2 shadow-[0_8px_28px_rgba(255,133,27,0.07)]">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#FF851B] inline-flex items-center gap-1.5">
                    <Hourglass className="h-3.5 w-3.5" />
                    عمر الحساب / Account Age
                  </span>
                  <span className="text-[10px] font-mono-tabular text-[#94A3B8]">Exact</span>
                </div>
                <div className="font-mono-tabular text-base font-extrabold text-[#F8FAFC]">
                  {profile.accountAge.years}y · {profile.accountAge.months}m · {profile.accountAge.days}d
                </div>
                <div className="font-mono-tabular text-[11px] text-[#94A3B8]">
                  إجمالي: {profile.accountAge.totalDays.toLocaleString()} يوم منذ الإنشاء
                </div>
              </section>
            )}
          </div>
        )}

        {/* 6. Guild Information & 10. Rank Information */}
        {(showGuildSection || showRankSection) && (
          <div className={`grid grid-cols-1 ${showGuildSection && showRankSection ? 'lg:grid-cols-2' : ''} gap-3.5`}>
            {showGuildSection && (
              <section className="rounded-xl border border-white/10 bg-[#151515] p-4 sm:p-5 space-y-3 shadow-sm">
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <h4 className="font-display text-xs font-bold uppercase tracking-wider text-[#E2E8F0] inline-flex items-center gap-2">
                    <Users className="h-3.5 w-3.5 text-[#FF851B]" />
                    <span>معلومات النقابة / Guild Information</span>
                  </h4>
                  {isAdmin && (
                    <span className="text-[10px] font-mono-tabular text-[#94A3B8]">
                      {sourceLabel(profile.fieldSources?.guildName)}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 font-mono-tabular text-xs">
                  {hasGuildName && (
                    <div className="col-span-2 sm:col-span-3 min-w-0">
                      <span className="text-[10px] text-[#94A3B8] block">اسم النقابة</span>
                      <span className="text-sm font-bold text-[#F8FAFC] break-words block">
                        {profile.guildName}
                      </span>
                    </div>
                  )}
                  {hasGuildId && (
                    <div className="min-w-0">
                      <span className="text-[10px] text-[#94A3B8] block">Guild ID</span>
                      <span className="text-[#F8FAFC] font-bold break-all">{profile.guildId}</span>
                    </div>
                  )}
                  {(hasGuildLevel || hasGuildMembers) && (
                    <div className="min-w-0">
                      <span className="text-[10px] text-[#94A3B8] block">Level / Members</span>
                      <span className="text-[#F8FAFC] font-bold break-words">
                        {[
                          hasGuildLevel ? `Lv.${profile.guildLevel}` : null,
                          hasGuildMembers
                            ? `${profile.guildMembers}${
                                typeof profile.guildCapacity === 'number' &&
                                Number.isFinite(profile.guildCapacity)
                                  ? `/${profile.guildCapacity}`
                                  : ''
                              }`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </div>
                  )}
                  {hasGuildCaptain && (
                    <div className="min-w-0 col-span-2 sm:col-span-1">
                      <span className="text-[10px] text-[#94A3B8] block">Captain ID</span>
                      <span className="text-[#FF851B] font-bold break-all">
                        {profile.guildCaptainId}
                      </span>
                      {hasPresentValue(profile.guildCaptainName) && (
                        <span className="block text-[10px] text-[#94A3B8] truncate">
                          {profile.guildCaptainName}
                          {typeof profile.guildCaptainLevel === 'number' &&
                          Number.isFinite(profile.guildCaptainLevel)
                            ? ` (Lv.${profile.guildCaptainLevel})`
                            : ''}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </section>
            )}

            {showRankSection && (
              <section className="min-w-0 rounded-xl border border-white/10 bg-[#151515] p-4 sm:p-5 space-y-3 shadow-sm">
                <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
                  <h4 className="font-display text-xs font-bold uppercase tracking-wider text-[#E2E8F0] inline-flex items-center gap-2 min-w-0">
                    <Award className="h-3.5 w-3.5 text-[#FF851B] shrink-0" />
                    <span className="truncate">الرتب / Rank Information</span>
                  </h4>
                  {(hasPresentValue(profile.seasonId) || isAdmin) && (
                    <span className="text-[10px] font-mono-tabular text-[#94A3B8] shrink-0">
                      {hasPresentValue(profile.seasonId)
                        ? `Season ${profile.seasonId}`
                        : isAdmin
                        ? sourceLabel(profile.fieldSources?.brRank)
                        : null}
                    </span>
                  )}
                </div>
                <div className={`grid grid-cols-1 ${showBrCard && showCsCard ? 'sm:grid-cols-2' : ''} gap-3 font-mono-tabular text-xs`}>
                  {showBrCard && (
                    <div className="min-w-0 rounded-lg border border-white/10 bg-[#0D0D0D] p-3 flex items-center gap-3">
                      {hasBrImg && (
                        <ResilientAssetImage
                          src={profile.rankImages!.br!}
                          alt="BR Rank"
                          width={44}
                          height={44}
                          className="h-11 w-11 object-contain shrink-0"
                          onExhausted={() => markBroken('rank-br')}
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-[10px] text-[#94A3B8]">Battle Royale</div>
                        {(hasBrRank || hasBrPoints) && (
                          <div className="font-bold text-[#F8FAFC] break-words">
                            {[
                              hasBrRank ? `#${profile.brRank}` : null,
                              hasBrPoints ? `${profile.brPoints!.toLocaleString()} pts` : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        )}
                        {hasBrMaxRank && (
                          <div className="text-[10px] text-[#FF851B]">Max: #{profile.brMaxRank}</div>
                        )}
                      </div>
                    </div>
                  )}

                  {showCsCard && (
                    <div className="min-w-0 rounded-lg border border-white/10 bg-[#0D0D0D] p-3 flex items-center gap-3">
                      {hasCsImg && (
                        <ResilientAssetImage
                          src={profile.rankImages!.cs!}
                          alt="CS Rank"
                          width={44}
                          height={44}
                          className="h-11 w-11 object-contain shrink-0"
                          onExhausted={() => markBroken('rank-cs')}
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-[10px] text-[#94A3B8]">Clash Squad</div>
                        {(hasCsRank || hasCsStars) && (
                          <div className="font-bold text-[#F8FAFC] break-words">
                            {[
                              hasCsRank ? `#${profile.csRank}` : null,
                              hasCsStars ? `${profile.csStars} ★` : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        )}
                        {hasCsMaxRank && (
                          <div className="text-[10px] text-[#FF851B]">Max: #{profile.csMaxRank}</div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </section>
            )}
          </div>
        )}

        {/* 7. Character & Loadout */}
        {showLoadoutSection && (
          <section className="rounded-2xl border border-white/10 bg-[#141414] p-4 sm:p-5 space-y-4 shadow-lg">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <h4 className="font-display text-xs font-bold uppercase tracking-wider text-[#E2E8F0] inline-flex items-center gap-2">
                <Swords className="h-3.5 w-3.5 text-[#FF851B]" />
                <span>الشخصية والتجهيزات / Character & Loadout</span>
              </h4>
            </div>
            <div className={`grid grid-cols-1 ${showCharacterCard && showPetCard ? 'md:grid-cols-2' : ''} gap-3`}>
              {showCharacterCard && (
                <div className="rounded-xl border border-white/10 bg-[#101010] p-4 flex items-center gap-3.5">
                  {hasCharImg && (
                    <ResilientAssetImage
                      src={profile.characterImageUrl!}
                      alt={profile.characterName || 'Character'}
                      width={64}
                      height={64}
                      className="h-16 w-16 rounded-lg object-contain bg-black/40 p-1 shrink-0"
                      onExhausted={() => markBroken('char-img')}
                    />
                  )}
                  <div className="space-y-1 min-w-0">
                    <div className="text-[10px] text-[#94A3B8]">الشخصية المجهزة</div>
                    {(hasCharName || hasCharId) && (
                      <div className="text-sm font-bold text-[#F8FAFC] truncate">
                        {hasCharName ? profile.characterName : `Character #${profile.characterId}`}
                      </div>
                    )}
                    {hasCharSkills && (
                      <div className="text-[11px] font-mono-tabular text-[#FF851B]">
                        Skills IDs: {profile.equippedSkills!.join(' · ')}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {showPetCard && (
                <div className="rounded-xl border border-white/10 bg-[#101010] p-4 flex items-center gap-3.5">
                  {hasPetImg && (
                    <ResilientAssetImage
                      src={profile.petImageUrl!}
                      alt={profile.petName || 'Pet'}
                      width={64}
                      height={64}
                      className="h-16 w-16 rounded-lg object-contain bg-black/40 p-1 shrink-0"
                      onExhausted={() => markBroken('pet-img')}
                    />
                  )}
                  <div className="space-y-1 min-w-0">
                    <div className="text-[10px] text-[#94A3B8]">
                      الأليف / Pet {hasPetLevel ? `· Lv.${profile.petLevel}` : ''}
                    </div>
                    {(hasPetName || hasPetId) && (
                      <div className="text-sm font-bold text-[#F8FAFC] truncate">
                        {hasPetName ? profile.petName : `Pet #${profile.petId}`}
                      </div>
                    )}
                    {(hasPetSkinId || hasPetExp) && (
                      <div className="text-[11px] font-mono-tabular text-[#94A3B8]">
                        {[
                          hasPetSkinId ? `Skin: ${profile.petSkinId}` : null,
                          hasPetExp ? `EXP: ${profile.petExp!.toLocaleString()}` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {/* 8. Skins Collection */}
        {skinsItems.length > 0 && (
          <section className="rounded-2xl border border-white/10 bg-[#141414] p-4 sm:p-5 space-y-4 shadow-lg">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <h4 className="font-display text-xs font-bold uppercase tracking-wider text-[#FF851B] inline-flex items-center gap-2">
                <Layers className="h-3.5 w-3.5" />
                <span>مجموعة السكنات والعناصر / Skins Collection</span>
              </h4>
              <span className="text-[11px] font-mono-tabular text-[#94A3B8]">
                {skinsItems.length} عنصر
              </span>
            </div>
            <ItemGrid
              items={skinsItems}
              brokenKeys={brokenAssetKeys}
              onBreak={markBroken}
              prefix="skin"
              isAdmin={isAdmin}
            />
          </section>
        )}

        {/* 9. Emotes & Arrival Animations */}
        {emotesAndAnim.length > 0 && (
          <section className="rounded-2xl border border-white/10 bg-[#141414] p-4 sm:p-5 space-y-4 shadow-lg">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <h4 className="font-display text-xs font-bold uppercase tracking-wider text-[#E2E8F0]">
                الرقصات وحركات الدخول / Emotes & Arrival Animations
              </h4>
              <span className="text-[11px] font-mono-tabular text-[#94A3B8]">
                {emotesAndAnim.length} عنصر
              </span>
            </div>
            <ItemGrid
              items={emotesAndAnim}
              brokenKeys={brokenAssetKeys}
              onBreak={markBroken}
              prefix="emote"
              isAdmin={isAdmin}
            />
          </section>
        )}

        {/* 11. Battle Royale Statistics */}
        {validBrStats.length > 0 && (
          <section className="rounded-2xl border border-white/10 bg-[#141414] p-4 sm:p-5 space-y-4 shadow-lg">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <h4 className="font-display text-xs font-bold uppercase tracking-wider text-[#E2E8F0] inline-flex items-center gap-2">
                <UserCheck className="h-3.5 w-3.5 text-[#FF851B]" />
                <span>إحصائيات Battle Royale (Solo · Duo · Squad)</span>
              </h4>
              {isAdmin && (
                <span className="text-[10px] font-mono-tabular text-[#94A3B8]">
                  {sourceLabel(profile.fieldSources?.brStatistics)}
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {validBrStats.map(renderBrStatRow)}
            </div>
          </section>
        )}

        {/* 12. Clash Squad Statistics */}
        {csFields.length > 0 && (
          <section className="rounded-2xl border border-white/10 bg-[#141414] p-4 sm:p-5 space-y-4 shadow-lg">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <h4 className="font-display text-xs font-bold uppercase tracking-wider text-[#E2E8F0]">
                إحصائيات Clash Squad
              </h4>
              {isAdmin && (
                <span className="text-[10px] font-mono-tabular text-[#94A3B8]">
                  {sourceLabel(profile.fieldSources?.csStatistics)}
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 rounded-xl border border-white/10 bg-[#101010] p-4 font-mono-tabular text-xs">
              {csFields.map(([label, val]) => (
                <div key={label}>
                  <div className="text-[10px] text-[#94A3B8]">{label}</div>
                  <div className="font-bold text-[#F8FAFC] mt-0.5">
                    {typeof val === 'number' ? val.toLocaleString() : val}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
