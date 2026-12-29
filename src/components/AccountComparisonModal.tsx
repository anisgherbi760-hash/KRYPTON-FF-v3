import {
  AlertTriangle,
  Award,
  Check,
  GitCompare,
  Globe,
  Heart,
  Loader2,
  RefreshCw,
  Search,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { apiUrl } from '../lib/api.ts';
import type { FreeFireAccountProfile } from '../types/krypton.ts';

interface AccountComparisonModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: 'ar' | 'en' | 'fr';
}

export function AccountComparisonModal({ isOpen, onClose, lang }: AccountComparisonModalProps) {
  const [uid1, setUid1] = useState('');
  const [uid2, setUid2] = useState('');
  const [loading1, setLoading1] = useState(false);
  const [loading2, setLoading2] = useState(false);
  const [profile1, setProfile1] = useState<FreeFireAccountProfile | null>(null);
  const [profile2, setProfile2] = useState<FreeFireAccountProfile | null>(null);
  const [error1, setError1] = useState<string | null>(null);
  const [error2, setError2] = useState<string | null>(null);
  const [hasCompared, setHasCompared] = useState(false);

  if (!isOpen) return null;

  const handleCompare = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean1 = uid1.trim().replace(/[^\d]/g, '');
    const clean2 = uid2.trim().replace(/[^\d]/g, '');

    if (!clean1 || !clean2) {
      return;
    }

    setHasCompared(true);
    setLoading1(true);
    setLoading2(true);
    setError1(null);
    setError2(null);
    setProfile1(null);
    setProfile2(null);

    // Fetch Player 1
    const p1Promise = fetch(apiUrl('/api/freefire/check-account'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ uid: clean1, region: 'AUTO' }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok || !data.success || !data.profile) {
          throw new Error(data.message || (lang === 'ar' ? 'فشل جلب اللاعب الأول' : 'Failed to fetch Player 1'));
        }
        return data.profile as FreeFireAccountProfile;
      })
      .catch((err: Error) => {
        setError1(err.message || (lang === 'ar' ? 'خطأ في جلب حساب اللاعب الأول' : 'Error fetching Player 1'));
        return null;
      })
      .finally(() => setLoading1(false));

    // Fetch Player 2
    const p2Promise = fetch(apiUrl('/api/freefire/check-account'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ uid: clean2, region: 'AUTO' }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok || !data.success || !data.profile) {
          throw new Error(data.message || (lang === 'ar' ? 'فشل جلب اللاعب الثاني' : 'Failed to fetch Player 2'));
        }
        return data.profile as FreeFireAccountProfile;
      })
      .catch((err: Error) => {
        setError2(err.message || (lang === 'ar' ? 'خطأ في جلب حساب اللاعب الثاني' : 'Error fetching Player 2'));
        return null;
      })
      .finally(() => setLoading2(false));

    const [res1, res2] = await Promise.all([p1Promise, p2Promise]);
    if (res1) setProfile1(res1);
    if (res2) setProfile2(res2);
  };

  const handleReset = () => {
    setUid1('');
    setUid2('');
    setProfile1(null);
    setProfile2(null);
    setError1(null);
    setError2(null);
    setHasCompared(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-5xl rounded-3xl border border-[#00E5FF]/30 bg-[#080B16] p-6 shadow-2xl shadow-[#00E5FF]/10 text-[#F8FAFC] my-8">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#00E5FF]/15 border border-[#00E5FF]/4وتن text-[#00E5FF]">
              <GitCompare className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-[#F8FAFC]">
                {lang === 'ar' ? 'مقارنة حسابات Free Fire' : lang === 'fr' ? 'Comparaison de Comptes Free Fire' : 'Free Fire Account Comparison'}
              </h3>
              <p className="text-xs text-[#94A3B8]">
                {lang === 'ar'
                  ? 'قارن بين مستويات وإحصائيات لاعبين اثنين جنباً إلى جنب من مزودي API المباشرين'
                  : lang === 'fr'
                  ? 'Comparez les niveaux et statistiques de deux joueurs côte à côte'
                  : 'Compare two player profiles and stats side by side using direct live API'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Input Form */}
        {!hasCompared || (!profile1 && !profile2 && (loading1 || loading2 || error1 || error2)) ? (
          <form onSubmit={handleCompare} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Player 1 */}
              <div className="rounded-2xl border border-white/10 bg-[#0D1326] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
                    {lang === 'ar' ? 'اللاعب الأول (Player 1)' : lang === 'fr' ? 'Joueur 1' : 'Player 1'}
                  </span>
                  <Users className="h-4 w-4 text-[#00E5FF]" />
                </div>
                <div>
                  <label htmlFor="compare-uid-1" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                    {lang === 'ar' ? 'معرّف UID اللاعب الأول' : lang === 'fr' ? 'UID Joueur 1' : 'Player 1 UID'}
                  </label>
                  <input
                    id="compare-uid-1"
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={uid1}
                    onChange={(e) => setUid1(e.target.value.replace(/[^\d]/g, ''))}
                    placeholder={lang === 'ar' ? 'أدخل UID اللاعب الأول...' : 'Enter 6-12 digit UID...'}
                    className="w-full min-h-[46px] rounded-xl border border-white/10 bg-[#080B16] px-4 py-2.5 text-sm font-mono-tabular text-[#F8FAFC] placeholder:text-[#94A3B8]/50 focus:border-[#00E5FF] focus:outline-none transition-colors"
                    required
                  />
                </div>
              </div>

              {/* Player 2 */}
              <div className="rounded-2xl border border-white/10 bg-[#0D1326] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-purple-400">
                    {lang === 'ar' ? 'اللاعب الثاني (Player 2)' : lang === 'fr' ? 'Joueur 2' : 'Player 2'}
                  </span>
                  <Users className="h-4 w-4 text-purple-400" />
                </div>
                <div>
                  <label htmlFor="compare-uid-2" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
                    {lang === 'ar' ? 'معرّف UID اللاعب الثاني' : lang === 'fr' ? 'UID Joueur 2' : 'Player 2 UID'}
                  </label>
                  <input
                    id="compare-uid-2"
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={uid2}
                    onChange={(e) => setUid2(e.target.value.replace(/[^\d]/g, ''))}
                    placeholder={lang === 'ar' ? 'أدخل UID اللاعب الثاني...' : 'Enter 6-12 digit UID...'}
                    className="w-full min-h-[46px] rounded-xl border border-white/10 bg-[#080B16] px-4 py-2.5 text-sm font-mono-tabular text-[#F8FAFC] placeholder:text-[#94A3B8]/50 focus:border-[#00E5FF] focus:outline-none transition-colors"
                    required
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="submit"
                disabled={loading1 || loading2 || !uid1.trim() || !uid2.trim()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#00E5FF] px-6 py-3 text-sm font-bold text-[#080B16] hover:bg-[#38EEFF] disabled:opacity-50 transition-all cursor-pointer shadow-lg shadow-[#00E5FF]/20"
              >
                {loading1 || loading2 ? <Loader2 className="h-4 w-4 animate-spin" /> : <GitCompare className="h-4 w-4" />}
                <span>
                  {lang === 'ar' ? 'بدء المقارنة الحية' : lang === 'fr' ? 'Lancer la Comparaison' : 'Run Live Comparison'}
                </span>
              </button>
            </div>
          </form>
        ) : null}

        {/* Loading state */}
        {(loading1 || loading2) && (
          <div className="py-16 text-center space-y-3">
            <Loader2 className="h-8 w-8 animate-spin text-[#00E5FF] mx-auto" />
            <p className="text-sm font-medium text-[#94A3B8]">
              {lang === 'ar' ? 'جاري جلب بيانات اللاعبين من مزودي API...' : 'Fetching player data from live API providers...'}
            </p>
          </div>
        )}

        {/* Results / Comparison Table */}
        {!loading1 && !loading2 && hasCompared && (profile1 || profile2 || error1 || error2) && (
          <div className="space-y-6">
            {/* Top Bar with Players Summary & Reset */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#0D1326] p-4">
              <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
                <Shield className="h-4 w-4 text-[#00E5FF]" />
                <span>
                  {lang === 'ar'
                    ? 'تم جلب البيانات الحقيقية من الخادم الآمن'
                    : 'Real live data successfully fetched from secure backend API'}
                </span>
              </div>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-semibold text-[#F8FAFC] hover:bg-white/10 transition-colors cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>{lang === 'ar' ? 'مقارنة جديدة' : lang === 'fr' ? 'Nouvelle comparaison' : 'New Comparison'}</span>
              </button>
            </div>

            {/* Error banners if any */}
            {(error1 || error2) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {error1 && (
                  <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">
                    <span className="font-bold">Player 1 error ({uid1}):</span> {error1}
                  </div>
                )}
                {error2 && (
                  <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">
                    <span className="font-bold">Player 2 error ({uid2}):</span> {error2}
                  </div>
                )}
              </div>
            )}

            {/* Side-by-side comparison table */}
            <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#0B1020]">
              <table className="w-full text-start border-collapse text-sm">
                <thead>
                  <tr className="border-b border-white/10 bg-[#0E1529]/90 text-xs uppercase tracking-wider text-[#94A3B8]">
                    <th className="py-3.5 px-4 text-start font-bold">
                      {lang === 'ar' ? 'الإحصائية' : lang === 'fr' ? 'Statistique' : 'Statistic'}
                    </th>
                    <th className="py-3.5 px-4 text-start font-bold text-[#00E5FF]">
                      {profile1?.nickname ? profile1.nickname : `UID ${uid1}`}
                    </th>
                    <th className="py-3.5 px-4 text-start font-bold text-purple-400">
                      {profile2?.nickname ? profile2.nickname : `UID ${uid2}`}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 font-mono-tabular text-xs sm:text-sm">
                  {/* Avatar & Basic Info Header */}
                  <tr className="bg-white/[0.02]">
                    <td className="py-3 px-4 font-semibold text-[#94A3B8]">
                      {lang === 'ar' ? 'صورة الحساب والاسم' : 'Profile & Nickname'}
                    </td>
                    <td className="py-3 px-4">
                      {profile1 ? (
                        <div className="flex items-center gap-3">
                          <img
                            src={profile1.avatarUrl || '/assets/freefire/ff_hero_bg.jpg'}
                            alt={profile1.nickname}
                            className="h-10 w-10 rounded-xl object-cover border border-[#00E5FF]/30"
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = '/assets/freefire/ff_hero_bg.jpg';
                            }}
                          />
                          <div>
                            <div className="font-bold text-[#F8FAFC] truncate max-w-[160px]">{profile1.nickname}</div>
                            <div className="text-[11px] text-[#00E5FF]">UID: {profile1.uid}</div>
                          </div>
                        </div>
                      ) : (
                        <span className="text-amber-400">N/A</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      {profile2 ? (
                        <div className="flex items-center gap-3">
                          <img
                            src={profile2.avatarUrl || '/assets/freefire/ff_hero_bg.jpg'}
                            alt={profile2.nickname}
                            className="h-10 w-10 rounded-xl object-cover border border-purple-400/30"
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = '/assets/freefire/ff_hero_bg.jpg';
                            }}
                          />
                          <div>
                            <div className="font-bold text-[#F8FAFC] truncate max-w-[160px]">{profile2.nickname}</div>
                            <div className="text-[11px] text-purple-400">UID: {profile2.uid}</div>
                          </div>
                        </div>
                      ) : (
                        <span className="text-amber-400">N/A</span>
                      )}
                    </td>
                  </tr>

                  {/* Level */}
                  <tr>
                    <td className="py-3 px-4 font-semibold text-[#94A3B8]">
                      {lang === 'ar' ? 'المستوى (Level)' : 'Level'}
                    </td>
                    <td className="py-3 px-4 font-bold">
                      {profile1?.level != null ? (
                        <span className={profile1.level >= (profile2?.level || 0) ? 'text-[#00E5FF]' : 'text-[#F8FAFC]'}>
                          {profile1.level} {profile1.level >= (profile2?.level || 0) && profile1.level !== profile2?.level && '👑'}
                        </span>
                      ) : (
                        <span className="text-amber-400">N/A</span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-bold">
                      {profile2?.level != null ? (
                        <span className={profile2.level >= (profile1?.level || 0) ? 'text-purple-400' : 'text-[#F8FAFC]'}>
                          {profile2.level} {profile2.level >= (profile1?.level || 0) && profile2.level !== profile1?.level && '👑'}
                        </span>
                      ) : (
                        <span className="text-amber-400">N/A</span>
                      )}
                    </td>
                  </tr>

                  {/* Likes */}
                  <tr>
                    <td className="py-3 px-4 font-semibold text-[#94A3B8]">
                      {lang === 'ar' ? 'الإعجابات (Likes)' : 'Likes'}
                    </td>
                    <td className="py-3 px-4">
                      {profile1?.likes != null ? (
                        <span className={`inline-flex items-center gap-1 font-bold ${profile1.likes >= (profile2?.likes || 0) ? 'text-[#00E5FF]' : 'text-[#F8FAFC]'}`}>
                          <Heart className="h-3.5 w-3.5 text-red-400 fill-red-400" />
                          {profile1.likes.toLocaleString()}
                        </span>
                      ) : (
                        <span className="text-amber-400">N/A</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      {profile2?.likes != null ? (
                        <span className={`inline-flex items-center gap-1 font-bold ${profile2.likes >= (profile1?.likes || 0) ? 'text-purple-400' : 'text-[#F8FAFC]'}`}>
                          <Heart className="h-3.5 w-3.5 text-red-400 fill-red-400" />
                          {profile2.likes.toLocaleString()}
                        </span>
                      ) : (
                        <span className="text-amber-400">N/A</span>
                      )}
                    </td>
                  </tr>

                  {/* BR Rank */}
                  <tr>
                    <td className="py-3 px-4 font-semibold text-[#94A3B8]">
                      {lang === 'ar' ? 'رتبة باتل رويال (BR Rank)' : 'BR Rank'}
                    </td>
                    <td className="py-3 px-4 font-semibold text-[#F8FAFC]">
                      {profile1?.brRank || profile1?.brMaxRank || <span className="text-amber-400">N/A</span>}
                      {profile1?.brPoints != null && ` (${profile1.brPoints} pts)`}
                    </td>
                    <td className="py-3 px-4 font-semibold text-[#F8FAFC]">
                      {profile2?.brRank || profile2?.brMaxRank || <span className="text-amber-400">N/A</span>}
                      {profile2?.brPoints != null && ` (${profile2.brPoints} pts)`}
                    </td>
                  </tr>

                  {/* CS Rank */}
                  <tr>
                    <td className="py-3 px-4 font-semibold text-[#94A3B8]">
                      {lang === 'ar' ? 'رتبة كلاش سكواد (CS Rank)' : 'CS Rank'}
                    </td>
                    <td className="py-3 px-4 font-semibold text-[#F8FAFC]">
                      {profile1?.csRank || profile1?.csMaxRank || <span className="text-amber-400">N/A</span>}
                      {profile1?.csStars != null && ` (${profile1.csStars} ★)`}
                    </td>
                    <td className="py-3 px-4 font-semibold text-[#F8FAFC]">
                      {profile2?.csRank || profile2?.csMaxRank || <span className="text-amber-400">N/A</span>}
                      {profile2?.csStars != null && ` (${profile2.csStars} ★)`}
                    </td>
                  </tr>

                  {/* Experience */}
                  <tr>
                    <td className="py-3 px-4 font-semibold text-[#94A3B8]">
                      {lang === 'ar' ? 'الخبرة (Experience)' : 'Experience (EXP)'}
                    </td>
                    <td className="py-3 px-4">
                      {profile1?.exp != null ? profile1.exp.toLocaleString() : <span className="text-amber-400">N/A</span>}
                    </td>
                    <td className="py-3 px-4">
                      {profile2?.exp != null ? profile2.exp.toLocaleString() : <span className="text-amber-400">N/A</span>}
                    </td>
                  </tr>

                  {/* Region */}
                  <tr>
                    <td className="py-3 px-4 font-semibold text-[#94A3B8]">
                      {lang === 'ar' ? 'السيرفر / المنطقة (Region)' : 'Region'}
                    </td>
                    <td className="py-3 px-4">
                      {profile1?.accountRegion || profile1?.region || <span className="text-amber-400">N/A</span>}
                    </td>
                    <td className="py-3 px-4">
                      {profile2?.accountRegion || profile2?.region || <span className="text-amber-400">N/A</span>}
                    </td>
                  </tr>

                  {/* Guild Name */}
                  <tr>
                    <td className="py-3 px-4 font-semibold text-[#94A3B8]">
                      {lang === 'ar' ? 'اسم النقابة (Guild Name)' : 'Guild Name'}
                    </td>
                    <td className="py-3 px-4">
                      {profile1?.guildName || <span className="text-amber-400">N/A</span>}
                      {profile1?.guildLevel != null && ` (Lv. ${profile1.guildLevel})`}
                    </td>
                    <td className="py-3 px-4">
                      {profile2?.guildName || <span className="text-amber-400">N/A</span>}
                      {profile2?.guildLevel != null && ` (Lv. ${profile2.guildLevel})`}
                    </td>
                  </tr>

                  {/* Guild Members */}
                  <tr>
                    <td className="py-3 px-4 font-semibold text-[#94A3B8]">
                      {lang === 'ar' ? 'أعضاء النقابة (Guild Members)' : 'Guild Members'}
                    </td>
                    <td className="py-3 px-4">
                      {profile1?.guildMembers != null ? `${profile1.guildMembers} / ${profile1.guildCapacity || 50}` : <span className="text-amber-400">N/A</span>}
                    </td>
                    <td className="py-3 px-4">
                      {profile2?.guildMembers != null ? `${profile2.guildMembers} / ${profile2.guildCapacity || 50}` : <span className="text-amber-400">N/A</span>}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
