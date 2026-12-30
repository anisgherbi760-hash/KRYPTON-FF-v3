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
import { useState } from 'react';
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
  onOpenDnaCard?: (profile: FreeFireAccountProfile) => void;
  likesDrawerOpen: boolean;
  onToggleLikesDrawer: () => void;
  likesDrawerNode?: React.ReactNode;
  isAdmin?: boolean;
}

function sourceLabel(src?: string): string {
  if (src === 'mobileverso') return 'MobileVerso';
  if (src === 'nexff') return 'NexFF';
  if (src === 'fallback') return 'Fallback';
  return 'AuraFFX';
}

function formatExactDateTime(
  iso?: string,
  datePart?: string,
  timePart?: string,
  timezone?: string
): { date: string; time: string; tz: string; available: boolean } {
  if (!iso && !datePart) {
    return { date: 'غير متاح من المصدر', time: '—', tz: '', available: false };
  }
  if (datePart) {
    return {
      date: datePart,
      time: timePart || 'غير متاح',
      tz: timezone || 'UTC',
      available: true,
    };
  }
  const d = new Date(iso!);
  if (Number.isNaN(d.getTime())) {
    return { date: 'غير متاح من المصدر', time: '—', tz: '', available: false };
  }
  const [date, timeFull] = d.toISOString().split('T');
  return {
    date,
    time: timeFull.slice(0, 8),
    tz: timezone || 'UTC',
    available: true,
  };
}

function renderBrStatRow(s: FreeFireBrModeStats) {
  const fields: Array<[string, string | number | undefined]> = [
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
  ].filter(([, v]) => v !== undefined && v !== null && v !== '') as Array<
    [string, string | number]
  >;

  return (
    <div key={s.mode} className="rounded-xl border border-white/10 bg-[#080B16] p-4 space-y-2.5">
      <div className="flex items-center justify-between border-b border-white/10 pb-2">
        <span className="font-display text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
          {s.mode} Mode
        </span>
        {typeof s.winRate === 'number' && (
          <span className="font-mono-tabular text-[11px] text-[#94A3B8]">
            WR: {s.winRate}%
          </span>
        )}
      </div>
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
    </div>
  );
}

function ItemGrid({
  items,
  emptyText,
  brokenKeys,
  onBreak,
  prefix,
  isAdmin,
}: {
  items: FreeFireEquippedItem[];
  emptyText: string;
  brokenKeys: Record<string, boolean>;
  onBreak: (key: string) => void;
  prefix: string;
  isAdmin?: boolean;
}) {
  if (items.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-white/10 bg-[#080B16]/60 px-4 py-3 text-xs text-[#94A3B8]">
        {emptyText}
      </div>
    );
  }
  return (
    <div className="grid grid-cols-1 min-[360px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
      {items.map((item, i) => {
        const key = `${prefix}-${item.id || i}`;
        const showImg = Boolean(item.imageUrl) && !brokenKeys[key];
        return (
          <div
            key={key}
            className="min-w-0 rounded-xl border border-white/10 bg-[#080B16] hover:border-[#00E5FF]/45 p-3 flex items-center gap-3 transition-colors"
          >
            {showImg ? (
              <img
                src={item.imageUrl}
                alt={item.name || item.category}
                width={56}
                height={56}
                loading="lazy"
                decoding="async"
                className="h-14 w-14 object-contain rounded-lg bg-black/50 p-1 shrink-0 border border-white/5"
                referrerPolicy="no-referrer"
                onError={() => onBreak(key)}
              />
            ) : (
              <div className="h-14 w-14 rounded-lg bg-[#242424] border border-white/5 flex items-center justify-center text-[10px] font-mono-tabular text-[#94A3B8] shrink-0">
                #{String(item.id || '').slice(-4) || 'ITEM'}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-[#F8FAFC] truncate">
                {item.name || `${item.category} #${item.id}`}
              </div>
              <div className="text-[10px] font-mono-tabular text-[#94A3B8] mt-0.5 truncate">
                {[item.rarity, item.category, isAdmin && item.source ? sourceLabel(item.source) : null]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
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
  onOpenDnaCard,
  likesDrawerOpen,
  onToggleLikesDrawer,
  likesDrawerNode,
  isAdmin = false,
}: AccountResultsDashboardProps) {
  const { lang } = useI18n();
  const [brokenAssetKeys, setBrokenAssetKeys] = useState<Record<string, boolean>>({});
  const markBroken = (key: string) =>
    setBrokenAssetKeys((prev) => ({ ...prev, [key]: true }));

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

  const sourcesLine = [
    profile.providerName || 'AuraFFX',
    ...(profile.supplementarySourcesUsed || []).map((s) => sourceLabel(s)),
  ].join(' · ');

  const skinsItems = profile.equippedItems || [];
  const emotesItems = profile.emotes || [];
  const animItems = profile.arrivalAnimations || [];
  const brStats = profile.brStatistics || [];
  const csStats = profile.csStatistics;

  const csFields = csStats
    ? ([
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
      ].filter(([, v]) => v !== undefined && v !== null && v !== '') as Array<
        [string, string | number]
      >)
    : [];

  return (
    <div
      data-testid="account-checker-result"
      className="rounded-xl border border-white/10 bg-[#141414] overflow-hidden shadow-2xl space-y-0"
    >
      {/* 1. Profile Header & 5. Profile Banner */}
      <div className="relative min-h-[200px] sm:min-h-[236px] w-full overflow-hidden border-b border-white/10 bg-[#0E1326] flex flex-col justify-between gap-4 p-4 sm:p-7">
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
              <span className="text-[#00E5FF] font-semibold">Sources: {sourcesLine}</span>
            )}
            {profile.releaseVersion && (
              <span className="text-[#E2E8F0]">
                {isAdmin ? '· ' : ''}{profile.releaseVersion}
                {profile.seasonId ? ` S${profile.seasonId}` : ''}
              </span>
            )}
            {profile.cached && (
              <span className="text-[#00E5FF]">
                · Cached{profile.cachedAt ? ` (${profile.cachedAt.slice(11, 16)} UTC)` : ''}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[#E2E8F0]">
            {(profile.accountRegion || profile.regionName) && (
              <span>
                {profile.regionFlag ? `${profile.regionFlag} ` : ''}
                {profile.regionName
                  ? `${profile.regionName} (${profile.accountRegion || profile.region})`
                  : profile.accountRegion}
              </span>
            )}
            {typeof profile.primeLevel === 'number' && (
              <span className="text-[#00E5FF]">· Prime Lv.{profile.primeLevel}</span>
            )}
          </div>
        </div>

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <UserAvatar
              src={profile.avatarUrl}
              name={profile.nickname}
              size="lg"
              shape="rounded"
              className="border-white/25 bg-[#0E1326] h-16 w-16 sm:h-20 sm:w-20"
            />
            <div className="min-w-0 space-y-1">
              <div className="text-[11px] font-mono-tabular text-[#CBD5E1] truncate">
                UID {profile.uid}
                {profile.titleName || profile.titleId
                  ? ` · Title: ${profile.titleName || `#${profile.titleId}`}`
                  : ''}
              </div>
              <h3 className="font-display text-xl sm:text-3xl font-extrabold text-[#F8FAFC] leading-tight break-words">
                {profile.nickname}
              </h3>
              {profile.signature && (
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
                className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#00E5FF]/60 bg-[#00E5FF]/15 px-3.5 sm:px-4 py-2 text-xs font-bold text-[#00E5FF] hover:bg-[#00E5FF] hover:text-[#080B16] transition-all cursor-pointer text-center"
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

            <button
              type="button"
              data-testid="checker-likes-boost-btn"
              aria-expanded={likesDrawerOpen}
              aria-controls="ff-likes-inline-panel"
              onClick={onToggleLikesDrawer}
              className={`min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl px-3.5 sm:px-4 py-2 text-xs font-bold transition-all cursor-pointer text-center ${
                likesDrawerOpen
                  ? 'bg-[#00E5FF] text-[#080B16] border border-[#00E5FF]'
                  : 'border border-rose-400/50 bg-rose-500/15 text-[#F8FAFC] hover:bg-rose-500/25'
              }`}
            >
              <Heart
                className={`h-3.5 w-3.5 shrink-0 ${
                  likesDrawerOpen
                    ? 'text-[#080B16] fill-[#080B16]'
                    : 'text-rose-400 fill-rose-400'
                }`}
              />
              <span>زيادة الإعجابات</span>
            </button>
          </div>
        </div>
      </div>

      {likesDrawerNode}

      <div className="p-4 sm:p-6 space-y-6">
        {/* 2. Account Information */}
        <section className="space-y-3">
          <div className="flex items-center justify-between border-b border-white/10 pb-2">
            <h4 className="font-display text-xs font-bold uppercase tracking-wider text-[#E2E8F0] inline-flex items-center gap-2">
              <Sparkles className="h-3.5 w-3.5 text-[#00E5FF]" />
              <span>معلومات الحساب / Account Information</span>
            </h4>
            {isAdmin && (
              <span className="text-[10px] font-mono-tabular text-[#94A3B8]">
                Source: {sourceLabel(profile.fieldSources?.level || profile.fieldSources?.nickname)}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3">
            <div className="min-w-0 rounded-xl border border-white/10 bg-[#0C1124] p-3 sm:p-3.5">
              <div className="text-[10px] text-[#94A3B8]">المستوى / Level</div>
              <div className="mt-1 font-mono-tabular text-base sm:text-lg font-extrabold text-[#F8FAFC] break-words">
                {typeof profile.level === 'number' && profile.level > 0
                  ? `Lv. ${profile.level}`
                  : 'غير متاح'}
              </div>
              {typeof profile.exp === 'number' && (
                <div className="text-[10px] font-mono-tabular text-[#94A3B8] truncate">
                  XP: {profile.exp.toLocaleString()}
                </div>
              )}
            </div>

            <div className="min-w-0 rounded-xl border border-white/10 bg-[#0C1124] p-3 sm:p-3.5">
              <div className="text-[10px] text-[#94A3B8]">الإعجابات / Likes</div>
              <div className="mt-1 font-mono-tabular text-base sm:text-lg font-extrabold text-[#00E5FF] break-words">
                {typeof profile.likes === 'number' ? profile.likes.toLocaleString() : 'غير متاح'}
              </div>
              {typeof profile.diamondCost === 'number' && (
                <div className="text-[10px] font-mono-tabular text-[#94A3B8] inline-flex items-center gap-1">
                  <Gem className="h-3 w-3 text-[#00E5FF] shrink-0" />
                  <span className="truncate">{profile.diamondCost.toLocaleString()} Diamonds</span>
                </div>
              )}
            </div>

            <div className="min-w-0 rounded-xl border border-white/10 bg-[#0C1124] p-3 sm:p-3.5">
              <div className="text-[10px] text-[#94A3B8]">المنطقة / Region</div>
              <div className="mt-1 font-mono-tabular text-sm font-bold text-[#F8FAFC] break-words">
                {profile.accountRegion || profile.region}
              </div>
              <div className="text-[10px] text-[#94A3B8] truncate">
                {profile.regionName || profile.gender || '—'}
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#0C1124] p-3.5">
              <div className="text-[10px] text-[#94A3B8]">الحظر والشرف / Status</div>
              <div
                className={`mt-1 inline-flex items-center gap-1 text-sm font-bold ${
                  profile.banStatus === 'Banned'
                    ? 'text-red-400'
                    : profile.banStatus === 'Clean'
                    ? 'text-emerald-400'
                    : 'text-[#E2E8F0]'
                }`}
              >
                {profile.banStatus === 'Banned' ? (
                  <AlertTriangle className="h-3.5 w-3.5" />
                ) : profile.banStatus === 'Clean' ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : (
                  <Shield className="h-3.5 w-3.5 text-[#00E5FF]" />
                )}
                <span>
                  {profile.banStatus === 'Banned'
                    ? 'محظور'
                    : profile.banStatus === 'Clean'
                    ? 'سليم'
                    : 'غير محدد'}
                </span>
              </div>
              {typeof profile.creditScore === 'number' && (
                <div className="text-[10px] font-mono-tabular text-[#94A3B8]">
                  Honor: {profile.creditScore}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-white/10 bg-[#0C1124] p-3.5">
              <div className="text-[10px] text-[#94A3B8]">اللقب / Booyah Pass</div>
              <div className="mt-1 text-xs font-bold text-[#F8FAFC] truncate">
                {profile.titleName || (profile.titleId ? `#${profile.titleId}` : 'غير متاح')}
              </div>
              <div className="text-[10px] font-mono-tabular text-[#00E5FF] inline-flex items-center gap-1">
                <Crown className="h-3 w-3" />
                <span>
                  {typeof (profile.booyahPassBadges ?? profile.passes?.badges) === 'number'
                    ? `${profile.booyahPassBadges ?? profile.passes?.badges} BP Badges`
                    : profile.valuation?.rarityTier || '—'}
                </span>
              </div>
            </div>
          </div>

          {(profile.accountType ||
            profile.veteranLabel ||
            typeof (profile.diamondsSpent ?? profile.diamondCost) === 'number' ||
            profile.passes?.booyahPass ||
            profile.passes?.elitePass ||
            profile.isDeleted ||
            (profile.extraFields && Object.keys(profile.extraFields).length > 0)) && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 text-xs font-mono-tabular">
              {profile.accountType && (
                <div className="rounded-xl border border-white/10 bg-[#0C1124] px-3 py-2.5">
                  <div className="text-[10px] text-[#94A3B8]">نوع الحساب / Account Type</div>
                  <div className="font-bold text-[#F8FAFC] mt-0.5 truncate">{profile.accountType}</div>
                </div>
              )}
              {profile.veteranLabel && (
                <div className="rounded-xl border border-white/10 bg-[#0C1124] px-3 py-2.5">
                  <div className="text-[10px] text-[#94A3B8]">تصنيف القدم / Veteran</div>
                  <div className="font-bold text-[#00E5FF] mt-0.5 truncate">{profile.veteranLabel}</div>
                </div>
              )}
              {typeof profile.diamondsSpent === 'number' && (
                <div className="rounded-xl border border-white/10 bg-[#0C1124] px-3 py-2.5">
                  <div className="text-[10px] text-[#94A3B8]">إنفاق الجواهر / Diamonds Spent</div>
                  <div className="font-bold text-[#00E5FF] mt-0.5">{profile.diamondsSpent.toLocaleString()}</div>
                </div>
              )}
              {(profile.passes?.booyahPass !== undefined || profile.passes?.elitePass !== undefined || typeof profile.passes?.level === 'number') && (
                <div className="rounded-xl border border-white/10 bg-[#0C1124] px-3 py-2.5">
                  <div className="text-[10px] text-[#94A3B8]">حالة الباس / Passes</div>
                  <div className="font-bold text-[#F8FAFC] mt-0.5 truncate">
                    {[
                      profile.passes?.booyahPass ? 'Booyah Pass' : null,
                      profile.passes?.elitePass ? 'Elite Pass' : null,
                      typeof profile.passes?.level === 'number' ? `Lv.${profile.passes.level}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || '—'}
                  </div>
                </div>
              )}
              {profile.extraFields &&
                Object.entries(profile.extraFields)
                  .slice(0, 8)
                  .map(([key, value]) => (
                    <div key={key} className="rounded-xl border border-white/10 bg-[#0C1124] px-3 py-2.5">
                      <div className="text-[10px] text-[#94A3B8] truncate">{key}</div>
                      <div className="font-bold text-[#F8FAFC] mt-0.5 truncate">{String(value)}</div>
                    </div>
                  ))}
            </div>
          )}
        </section>

        {/* 3. Account Creation Date & Time · 4. Last Login Date & Time · 13. Account Age */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <section className="rounded-xl border border-white/10 bg-[#0C1124] p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#E2E8F0] inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-[#00E5FF]" />
                تاريخ ووقت الإنشاء
              </span>
              {isAdmin && (
                <span className="text-[10px] font-mono-tabular text-[#94A3B8]">
                  {sourceLabel(profile.fieldSources?.accountCreatedAt)}
                </span>
              )}
            </div>
            <div className="font-mono-tabular text-base font-extrabold text-[#F8FAFC]">
              {created.date}
            </div>
            {created.available && (
              <div className="font-mono-tabular text-[11px] text-[#94A3B8]">
                الوقت: {created.time} · المنطقة الزمنية: {created.tz}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-white/10 bg-[#0C1124] p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#E2E8F0] inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-[#00E5FF]" />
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
            {lastLogin.available && (
              <div className="font-mono-tabular text-[11px] text-[#94A3B8]">
                الوقت: {lastLogin.time} · المنطقة الزمنية: {lastLogin.tz}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-[#00E5FF]/30 bg-[#0C1124] p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#00E5FF] inline-flex items-center gap-1.5">
                <Hourglass className="h-3.5 w-3.5" />
                عمر الحساب / Account Age
              </span>
              <span className="text-[10px] font-mono-tabular text-[#94A3B8]">Exact</span>
            </div>
            {profile.accountAge ? (
              <>
                <div className="font-mono-tabular text-base font-extrabold text-[#F8FAFC]">
                  {profile.accountAge.years}y · {profile.accountAge.months}m · {profile.accountAge.days}d
                </div>
                <div className="font-mono-tabular text-[11px] text-[#94A3B8]">
                  إجمالي: {profile.accountAge.totalDays.toLocaleString()} يوم منذ الإنشاء (UTC)
                </div>
              </>
            ) : (
              <div className="text-xs text-[#94A3B8]">
                غير متاح (لا يوجد تاريخ إنشاء موثّق)
              </div>
            )}
          </section>
        </div>

        {/* 6. Guild Information & 10. Rank Information */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          <section className="rounded-xl border border-white/10 bg-[#0C1124] p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <h4 className="font-display text-xs font-bold uppercase tracking-wider text-[#E2E8F0] inline-flex items-center gap-2">
                <Users className="h-3.5 w-3.5 text-[#00E5FF]" />
                <span>معلومات النقابة / Guild Information</span>
              </h4>
              {isAdmin && (
                <span className="text-[10px] font-mono-tabular text-[#94A3B8]">
                  {sourceLabel(profile.fieldSources?.guildName)}
                </span>
              )}
            </div>
            {profile.guildName || profile.guildId ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 font-mono-tabular text-xs">
                <div className="col-span-2 sm:col-span-3 min-w-0">
                  <span className="text-[10px] text-[#94A3B8] block">اسم النقابة</span>
                  <span className="text-sm font-bold text-[#F8FAFC] break-words block">
                    {profile.guildName || 'غير متاح'}
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] text-[#94A3B8] block">Guild ID</span>
                  <span className="text-[#F8FAFC] font-bold break-all">{profile.guildId || '—'}</span>
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] text-[#94A3B8] block">Level / Members</span>
                  <span className="text-[#F8FAFC] font-bold break-words">
                    {profile.guildLevel ? `Lv.${profile.guildLevel}` : '—'}
                    {typeof profile.guildMembers === 'number'
                      ? ` · ${profile.guildMembers}${profile.guildCapacity ? `/${profile.guildCapacity}` : ''}`
                      : ''}
                  </span>
                </div>
                <div className="min-w-0 col-span-2 sm:col-span-1">
                  <span className="text-[10px] text-[#94A3B8] block">Captain ID</span>
                  <span className="text-[#00E5FF] font-bold break-all">
                    {profile.guildCaptainId || 'غير متاح'}
                  </span>
                  {profile.guildCaptainName && (
                    <span className="block text-[10px] text-[#94A3B8] truncate">
                      {profile.guildCaptainName}
                      {profile.guildCaptainLevel ? ` (Lv.${profile.guildCaptainLevel})` : ''}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div className="text-xs text-[#94A3B8]">اللاعب غير منضم لنقابة أو البيانات غير متاحة.</div>
            )}
          </section>

          <section className="min-w-0 rounded-xl border border-white/10 bg-[#0C1124] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
              <h4 className="font-display text-xs font-bold uppercase tracking-wider text-[#E2E8F0] inline-flex items-center gap-2 min-w-0">
                <Award className="h-3.5 w-3.5 text-[#00E5FF] shrink-0" />
                <span className="truncate">الرتب / Rank Information</span>
              </h4>
              <span className="text-[10px] font-mono-tabular text-[#94A3B8] shrink-0">
                {profile.seasonId ? `Season ${profile.seasonId}` : isAdmin ? sourceLabel(profile.fieldSources?.brRank) : null}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono-tabular text-xs">
              <div className="min-w-0 rounded-lg border border-white/10 bg-[#080B16] p-3 flex items-center gap-3">
                {profile.rankImages?.br && !brokenAssetKeys['rank-br'] && (
                  <img
                    src={profile.rankImages.br}
                    alt="BR Rank"
                    width={44}
                    height={44}
                    loading="lazy"
                    decoding="async"
                    className="h-11 w-11 object-contain shrink-0"
                    referrerPolicy="no-referrer"
                    onError={() => markBroken('rank-br')}
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] text-[#94A3B8]">Battle Royale</div>
                  <div className="font-bold text-[#F8FAFC] break-words">
                    {profile.brRank ? `#${profile.brRank}` : 'غير متاح'}
                    {typeof profile.brPoints === 'number'
                      ? ` · ${profile.brPoints.toLocaleString()} pts`
                      : ''}
                  </div>
                  {profile.brMaxRank && (
                    <div className="text-[10px] text-[#00E5FF]">Max: #{profile.brMaxRank}</div>
                  )}
                </div>
              </div>
              <div className="min-w-0 rounded-lg border border-white/10 bg-[#080B16] p-3 flex items-center gap-3">
                {profile.rankImages?.cs && !brokenAssetKeys['rank-cs'] && (
                  <img
                    src={profile.rankImages.cs}
                    alt="CS Rank"
                    width={44}
                    height={44}
                    loading="lazy"
                    decoding="async"
                    className="h-11 w-11 object-contain shrink-0"
                    referrerPolicy="no-referrer"
                    onError={() => markBroken('rank-cs')}
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] text-[#94A3B8]">Clash Squad</div>
                  <div className="font-bold text-[#F8FAFC] break-words">
                    {profile.csRank ? `#${profile.csRank}` : 'غير متاح'}
                    {typeof profile.csStars === 'number' ? ` · ${profile.csStars} pts` : ''}
                  </div>
                  {profile.csMaxRank && (
                    <div className="text-[10px] text-[#00E5FF]">Max: #{profile.csMaxRank}</div>
                  )}
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* 7. Character & Loadout */}
        <section className="space-y-3">
          <div className="flex items-center justify-between border-b border-white/10 pb-2">
            <h4 className="font-display text-xs font-bold uppercase tracking-wider text-[#E2E8F0] inline-flex items-center gap-2">
              <Swords className="h-3.5 w-3.5 text-[#00E5FF]" />
              <span>الشخصية والتجهيزات / Character & Loadout</span>
            </h4>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-xl border border-white/10 bg-[#0C1124] p-4 flex items-center gap-3.5">
              {profile.characterImageUrl && !brokenAssetKeys['char-img'] && (
                <img
                  src={profile.characterImageUrl}
                  alt={profile.characterName || 'Character'}
                  width={64}
                  height={64}
                  loading="lazy"
                  decoding="async"
                  className="h-16 w-16 rounded-lg object-contain bg-black/40 p-1 shrink-0"
                  referrerPolicy="no-referrer"
                  onError={() => markBroken('char-img')}
                />
              )}
              <div className="space-y-1 min-w-0">
                <div className="text-[10px] text-[#94A3B8]">الشخصية المجهزة</div>
                <div className="text-sm font-bold text-[#F8FAFC] truncate">
                  {profile.characterName ||
                    (profile.characterId ? `Character #${profile.characterId}` : 'غير متاح')}
                </div>
                {profile.equippedSkills && profile.equippedSkills.length > 0 && (
                  <div className="text-[11px] font-mono-tabular text-[#00E5FF]">
                    Skills IDs: {profile.equippedSkills.join(' · ')}
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#0C1124] p-4 flex items-center gap-3.5">
              {profile.petImageUrl && !brokenAssetKeys['pet-img'] && (
                <img
                  src={profile.petImageUrl}
                  alt={profile.petName || 'Pet'}
                  width={64}
                  height={64}
                  loading="lazy"
                  decoding="async"
                  className="h-16 w-16 rounded-lg object-contain bg-black/40 p-1 shrink-0"
                  referrerPolicy="no-referrer"
                  onError={() => markBroken('pet-img')}
                />
              )}
              <div className="space-y-1 min-w-0">
                <div className="text-[10px] text-[#94A3B8]">
                  الأليف / Pet {profile.petLevel ? `· Lv.${profile.petLevel}` : ''}
                </div>
                <div className="text-sm font-bold text-[#F8FAFC] truncate">
                  {profile.petName || (profile.petId ? `Pet #${profile.petId}` : 'غير مجهز / غير متاح')}
                </div>
                {(profile.petSkinId || profile.petExp !== undefined) && (
                  <div className="text-[11px] font-mono-tabular text-[#94A3B8]">
                    {[
                      profile.petSkinId ? `Skin: ${profile.petSkinId}` : null,
                      typeof profile.petExp === 'number'
                        ? `EXP: ${profile.petExp.toLocaleString()}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* 8. Skins Collection */}
        <section className="space-y-3">
          <div className="flex items-center justify-between border-b border-white/10 pb-2">
            <h4 className="font-display text-xs font-bold uppercase tracking-wider text-[#00E5FF] inline-flex items-center gap-2">
              <Layers className="h-3.5 w-3.5" />
              <span>مجموعة السكنات والعناصر / Skins Collection</span>
            </h4>
            <span className="text-[11px] font-mono-tabular text-[#94A3B8]">
              {skinsItems.length} عنصر
            </span>
          </div>
          <ItemGrid
            items={skinsItems}
            emptyText="لم يتم العثور على سكنات أو أزياء مجهزة لهذا الحساب."
            brokenKeys={brokenAssetKeys}
            onBreak={markBroken}
            prefix="skin"
            isAdmin={isAdmin}
          />
        </section>

        {/* 9. Emotes & Arrival Animations */}
        <section className="space-y-3">
          <div className="flex items-center justify-between border-b border-white/10 pb-2">
            <h4 className="font-display text-xs font-bold uppercase tracking-wider text-[#E2E8F0]">
              الرقصات وحركات الدخول / Emotes & Arrival Animations
            </h4>
            <span className="text-[11px] font-mono-tabular text-[#94A3B8]">
              {emotesItems.length + animItems.length} عنصر
            </span>
          </div>
          <ItemGrid
            items={[...emotesItems, ...animItems]}
            emptyText="بيانات الرقصات وحركات الدخول غير متاحة حالياً لهذا الحساب."
            brokenKeys={brokenAssetKeys}
            onBreak={markBroken}
            prefix="emote"
            isAdmin={isAdmin}
          />
        </section>

        {/* 11. Battle Royale Statistics */}
        <section className="space-y-3">
          <div className="flex items-center justify-between border-b border-white/10 pb-2">
            <h4 className="font-display text-xs font-bold uppercase tracking-wider text-[#E2E8F0] inline-flex items-center gap-2">
              <UserCheck className="h-3.5 w-3.5 text-[#00E5FF]" />
              <span>إحصائيات Battle Royale (Solo · Duo · Squad)</span>
            </h4>
            {isAdmin && (
              <span className="text-[10px] font-mono-tabular text-[#94A3B8]">
                {brStats.length > 0 ? sourceLabel(profile.fieldSources?.brStatistics) : 'Unavailable'}
              </span>
            )}
          </div>
          {brStats.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {brStats.map(renderBrStatRow)}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-white/10 bg-[#080B16]/60 px-4 py-3 text-xs text-[#94A3B8]">
              إحصائيات المباريات التفصيلية (Solo / Duo / Squad) غير متاحة حالياً؛ لا يتم عرض أرقام تقريبية أو وهمية.
            </div>
          )}
        </section>

        {/* 12. Clash Squad Statistics */}
        <section className="space-y-3">
          <div className="flex items-center justify-between border-b border-white/10 pb-2">
            <h4 className="font-display text-xs font-bold uppercase tracking-wider text-[#E2E8F0]">
              إحصائيات Clash Squad
            </h4>
            {isAdmin && (
              <span className="text-[10px] font-mono-tabular text-[#94A3B8]">
                {csFields.length > 0 ? sourceLabel(profile.fieldSources?.csStatistics) : 'Unavailable'}
              </span>
            )}
          </div>
          {csFields.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 rounded-xl border border-white/10 bg-[#0C1124] p-4 font-mono-tabular text-xs">
              {csFields.map(([label, val]) => (
                <div key={label}>
                  <div className="text-[10px] text-[#94A3B8]">{label}</div>
                  <div className="font-bold text-[#F8FAFC] mt-0.5">
                    {typeof val === 'number' ? val.toLocaleString() : val}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-white/10 bg-[#080B16]/60 px-4 py-3 text-xs text-[#94A3B8]">
              إحصائيات Clash Squad التفصيلية غير متاحة حالياً.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
