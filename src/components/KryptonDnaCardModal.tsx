import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Coins,
  Dna,
  Download,
  Loader2,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  AuthUser,
  DnaCardRecord,
  FreeFireAccountProfile,
  GameType,
  PubgAccountProfile,
} from '../types/krypton';
import { apiUrl, getAuthHeaders, getStoredAuthToken, readJsonSafe } from '../lib/api.ts';
import type { SupportedLanguage } from '../lib/i18n.ts';

interface KryptonDnaCardModalProps {
  isOpen: boolean;
  onClose: () => void;
  game: GameType;
  profile: FreeFireAccountProfile | PubgAccountProfile | null;
  user: AuthUser | null;
  authToken?: string | null;
  dnaEnabled: boolean;
  dnaCardCost: number;
  idempotencySeed: string;
  onRequireAuth: () => void;
  onUserWalletUpdated: (ffPoints: number, pubgPoints: number) => void;
  lang: SupportedLanguage;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawDnaHelixAccent(
  ctx: CanvasRenderingContext2D,
  xCenter: number,
  yStart: number,
  height: number,
  primary: string,
  secondary: string
) {
  ctx.save();
  ctx.globalAlpha = 0.24;
  const steps = 18;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = yStart + t * height;
    const wave = Math.sin(t * Math.PI * 3.2) * 32;
    const x1 = xCenter + wave;
    const x2 = xCenter - wave;

    ctx.strokeStyle = primary;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x1, y);
    ctx.lineTo(x2, y);
    ctx.stroke();

    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.arc(x1, y, 4.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = secondary;
    ctx.beginPath();
    ctx.arc(x2, y, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawFreeFireDnaCanvas(
  canvas: HTMLCanvasElement,
  profile: FreeFireAccountProfile,
  certificateCode: string
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const W = 1200;
  const H = 720;
  canvas.width = W;
  canvas.height = H;

  // Obsidian backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, '#070A0F');
  bgGrad.addColorStop(0.55, '#0B1018');
  bgGrad.addColorStop(1, '#11161F');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle amber-gold glow
  const glowAmber = ctx.createRadialGradient(180, 120, 20, 180, 120, 520);
  glowAmber.addColorStop(0, 'rgba(245, 158, 11, 0.22)');
  glowAmber.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = glowAmber;
  ctx.fillRect(0, 0, W, H);

  const glowCyan = ctx.createRadialGradient(1020, 620, 20, 1020, 620, 460);
  glowCyan.addColorStop(0, 'rgba(6, 182, 212, 0.16)');
  glowCyan.addColorStop(1, 'rgba(6, 182, 212, 0)');
  ctx.fillStyle = glowCyan;
  ctx.fillRect(0, 0, W, H);

  // Subtle geometric grid
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
  ctx.lineWidth = 1;
  for (let gx = 40; gx < W; gx += 60) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, H);
    ctx.stroke();
  }
  for (let gy = 40; gy < H; gy += 60) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(W, gy);
    ctx.stroke();
  }
  ctx.restore();

  drawDnaHelixAccent(ctx, 1085, 110, 500, '#F59E0B', '#22D3EE');

  // Main frame
  drawRoundedRect(ctx, 28, 28, W - 56, H - 56, 24);
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.48)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Top Header Bar
  ctx.fillStyle = '#F59E0B';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('KRYPTON // DIGITAL IDENTITY CERTIFICATE', 64, 78);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
  ctx.fillText('FREE FIRE PLAYER DNA', 64, 122);

  // Verification Badge Top Right
  drawRoundedRect(ctx, 845, 58, 290, 56, 12);
  ctx.fillStyle = 'rgba(245, 158, 11, 0.14)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#FCD34D';
  ctx.font = 'bold 15px monospace';
  ctx.fillText(`CERT: ${certificateCode}`, 868, 92);

  // Identity Panel
  drawRoundedRect(ctx, 64, 162, 650, 178, 18);
  ctx.fillStyle = 'rgba(18, 24, 34, 0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 13px monospace';
  ctx.fillText('PLAYER NICKNAME', 92, 198);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 38px system-ui, -apple-system, sans-serif';
  const nick = (profile.nickname || `Player_${profile.uid}`).slice(0, 22);
  ctx.fillText(nick, 92, 246);

  ctx.fillStyle = '#F59E0B';
  ctx.font = 'bold 20px monospace';
  ctx.fillText(`UID: ${profile.uid}`, 92, 296);

  ctx.fillStyle = '#22D3EE';
  ctx.font = 'bold 16px monospace';
  ctx.fillText(
    `SERVER: ${(profile.accountRegion || profile.region || 'AUTO').toUpperCase()}`,
    370,
    296
  );

  // Level & Ban Seal Card
  drawRoundedRect(ctx, 738, 162, 310, 178, 18);
  ctx.fillStyle = 'rgba(18, 24, 34, 0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.stroke();

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 13px monospace';
  ctx.fillText('LEVEL & INTEGRITY', 764, 198);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 46px monospace';
  ctx.fillText(`LV.${profile.level ?? '--'}`, 764, 256);

  const isBanned = profile.banStatus === 'Banned';
  ctx.fillStyle = isBanned ? '#F43F5E' : '#10B981';
  ctx.font = 'bold 18px monospace';
  ctx.fillText(
    isBanned ? 'STATUS: BANNED' : 'STATUS: VERIFIED CLEAN',
    764,
    302
  );

  // 4-Column Stat Grid
  const stats = [
    {
      label: 'BR RANK',
      value: profile.brRank || 'Unranked',
      sub: profile.brPoints ? `${profile.brPoints} RP` : 'Battle Royale',
      accent: '#F59E0B',
    },
    {
      label: 'CS RANK',
      value: profile.csRank || 'Unranked',
      sub:
        typeof profile.csStars === 'number'
          ? `${profile.csStars} Stars`
          : 'Clash Squad',
      accent: '#22D3EE',
    },
    {
      label: 'LIKES / SCORE',
      value:
        typeof profile.likes === 'number'
          ? profile.likes.toLocaleString('en-US')
          : '--',
      sub:
        typeof profile.creditScore === 'number'
          ? `Honor: ${profile.creditScore}`
          : 'Community Likes',
      accent: '#A855F7',
    },
    {
      label: 'GUILD / CLAN',
      value: (profile.guildName || 'No Guild').slice(0, 16),
      sub: profile.guildLevel ? `Level ${profile.guildLevel}` : 'Independent',
      accent: '#10B981',
    },
  ];

  stats.forEach((st, idx) => {
    const x = 64 + idx * 252;
    const y = 372;
    drawRoundedRect(ctx, x, y, 232, 196, 16);
    ctx.fillStyle = 'rgba(15, 21, 31, 0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = st.accent;
    ctx.fillRect(x + 20, y + 20, 38, 4);

    ctx.fillStyle = '#94A3B8';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(st.label, x + 20, y + 54);

    ctx.fillStyle = '#F8FAFC';
    ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
    ctx.fillText(st.value.slice(0, 15), x + 20, y + 106);

    ctx.fillStyle = '#64748B';
    ctx.font = '600 13px monospace';
    ctx.fillText(st.sub.slice(0, 22), x + 20, y + 156);
  });

  // Footer Watermark & Timestamp
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.font = '600 13px monospace';
  ctx.fillText(
    `VERIFIED BY KRYPTON PLATFORM • ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`,
    64,
    654
  );

  ctx.fillStyle = 'rgba(245, 158, 11, 0.72)';
  ctx.font = 'bold 15px monospace';
  ctx.fillText('KRYPTON DNA // FREE FIRE DIVISION', 760, 654);
}

function drawPubgDnaCanvas(
  canvas: HTMLCanvasElement,
  profile: PubgAccountProfile,
  certificateCode: string
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const W = 1200;
  const H = 720;
  canvas.width = W;
  canvas.height = H;

  // Tactical Slate + Steel Dark Canvas
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, '#070B10');
  bgGrad.addColorStop(0.5, '#0C141E');
  bgGrad.addColorStop(1, '#101A26');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  const glowGold = ctx.createRadialGradient(220, 120, 20, 220, 120, 520);
  glowGold.addColorStop(0, 'rgba(234, 179, 8, 0.2)');
  glowGold.addColorStop(1, 'rgba(234, 179, 8, 0)');
  ctx.fillStyle = glowGold;
  ctx.fillRect(0, 0, W, H);

  const glowSteel = ctx.createRadialGradient(980, 590, 20, 980, 590, 480);
  glowSteel.addColorStop(0, 'rgba(56, 189, 248, 0.16)');
  glowSteel.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = glowSteel;
  ctx.fillRect(0, 0, W, H);

  // Tactical HUD crosshair lines
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
  ctx.lineWidth = 1;
  for (let gx = 48; gx < W; gx += 64) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, H);
    ctx.stroke();
  }
  for (let gy = 48; gy < H; gy += 64) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(W, gy);
    ctx.stroke();
  }
  ctx.restore();

  drawDnaHelixAccent(ctx, 1085, 110, 500, '#EAB308', '#38BDF8');

  // Outer frame
  drawRoundedRect(ctx, 28, 28, W - 56, H - 56, 24);
  ctx.strokeStyle = 'rgba(234, 179, 8, 0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Header
  ctx.fillStyle = '#EAB308';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('KRYPTON // TACTICAL OPERATOR IDENTITY', 64, 78);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
  ctx.fillText('PUBG MOBILE PLAYER DNA', 64, 122);

  drawRoundedRect(ctx, 835, 58, 300, 56, 12);
  ctx.fillStyle = 'rgba(234, 179, 8, 0.14)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(234, 179, 8, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#FDE047';
  ctx.font = 'bold 15px monospace';
  ctx.fillText(`CERT: ${certificateCode}`, 858, 92);

  // Operator Card
  drawRoundedRect(ctx, 64, 162, 650, 178, 18);
  ctx.fillStyle = 'rgba(14, 22, 33, 0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 13px monospace';
  ctx.fillText('OPERATOR CALLSIGN', 92, 198);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 38px system-ui, -apple-system, sans-serif';
  const nick = (profile.nickname || `Player_${profile.uid}`).slice(0, 22);
  ctx.fillText(nick, 92, 246);

  ctx.fillStyle = '#EAB308';
  ctx.font = 'bold 20px monospace';
  ctx.fillText(`ID: ${profile.playerId || profile.uid}`, 92, 296);

  ctx.fillStyle = '#38BDF8';
  ctx.font = 'bold 16px monospace';
  ctx.fillText(`REGION: ${(profile.region || 'GLOBAL').toUpperCase()}`, 370, 296);

  // Tier Card
  drawRoundedRect(ctx, 738, 162, 310, 178, 18);
  ctx.fillStyle = 'rgba(14, 22, 33, 0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.stroke();

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 13px monospace';
  ctx.fillText('OPERATOR LEVEL', 764, 198);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 46px monospace';
  ctx.fillText(`LV.${profile.level ?? '--'}`, 764, 256);

  ctx.fillStyle = '#EAB308';
  ctx.font = 'bold 18px monospace';
  ctx.fillText(`TIER: ${(profile.rank || 'Unranked').slice(0, 18)}`, 764, 302);

  // 4 Combat Telemetry Boxes
  const st = profile.statistics;
  const kdValue = st?.kdRatio ?? st?.kd;
  const avgDmg = st?.avgDamage ?? st?.damageAvg;
  const boxes = [
    {
      label: 'RANKING POINTS',
      value:
        typeof profile.rankingPoints === 'number'
          ? profile.rankingPoints.toLocaleString('en-US')
          : '--',
      sub: profile.rank || 'Season Standing',
      accent: '#EAB308',
    },
    {
      label: 'K/D & WIN RATE',
      value: typeof kdValue === 'number' ? kdValue.toFixed(2) : '--',
      sub:
        typeof st?.winRate === 'number'
          ? `Win Rate: ${st.winRate}%`
          : typeof st?.wins === 'number'
          ? `Wins: ${st.wins}`
          : 'Combat Efficiency',
      accent: '#38BDF8',
    },
    {
      label: 'MATCHES / DMG',
      value:
        typeof st?.matches === 'number'
          ? st.matches.toLocaleString('en-US')
          : '--',
      sub:
        typeof avgDmg === 'number'
          ? `Avg DMG: ${Math.round(avgDmg)}`
          : typeof st?.kills === 'number'
          ? `Kills: ${st.kills}`
          : 'Combat Telemetry',
      accent: '#10B981',
    },
    {
      label: 'CLAN SQUAD',
      value: (profile.clan?.name || 'No Clan').slice(0, 16),
      sub: profile.clan?.tag
        ? `[${profile.clan.tag}] Lv.${profile.clan.level ?? '-'}`
        : 'Independent Unit',
      accent: '#F97316',
    },
  ];

  boxes.forEach((box, idx) => {
    const x = 64 + idx * 252;
    const y = 372;
    drawRoundedRect(ctx, x, y, 232, 196, 16);
    ctx.fillStyle = 'rgba(12, 19, 29, 0.94)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = box.accent;
    ctx.fillRect(x + 20, y + 20, 38, 4);

    ctx.fillStyle = '#94A3B8';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(box.label, x + 20, y + 54);

    ctx.fillStyle = '#F8FAFC';
    ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
    ctx.fillText(box.value.slice(0, 15), x + 20, y + 106);

    ctx.fillStyle = '#64748B';
    ctx.font = '600 13px monospace';
    ctx.fillText(box.sub.slice(0, 22), x + 20, y + 156);
  });

  // Footer watermark
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.font = '600 13px monospace';
  ctx.fillText(
    `VERIFIED BY KRYPTON PLATFORM • ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`,
    64,
    654
  );

  ctx.fillStyle = 'rgba(234, 179, 8, 0.78)';
  ctx.font = 'bold 15px monospace';
  ctx.fillText('KRYPTON DNA // PUBG MOBILE DIVISION', 735, 654);
}

async function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png', 1.0);
  });
}

export const KryptonDnaCardModal: React.FC<KryptonDnaCardModalProps> = ({
  isOpen,
  onClose,
  game,
  profile,
  user,
  authToken,
  dnaEnabled,
  dnaCardCost,
  idempotencySeed,
  onRequireAuth,
  onUserWalletUpdated,
  lang,
}) => {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [claimedCard, setClaimedCard] = useState<DnaCardRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const uid = useMemo(() => {
    if (!profile) return '';
    return game === 'pubg'
      ? (profile as PubgAccountProfile).playerId || profile.uid
      : profile.uid;
  }, [game, profile]);

  const idempotencyKey = useMemo(
    () => `dna-${game}-${uid}-${idempotencySeed}`,
    [game, uid, idempotencySeed]
  );

  const matchingBalance = user
    ? game === 'pubg'
      ? user.pubgPoints
      : user.ffPoints
    : 0;

  // Render preview PNG in memory whenever modal opens or card updates
  useEffect(() => {
    if (!isOpen || !profile) return;
    setErrorMsg(null);
    const canvas = document.createElement('canvas');
    const previewCert =
      claimedCard?.certificateCode ||
      (game === 'pubg' ? 'DNA-PUBG-PREVIEW' : 'DNA-FF-PREVIEW');

    if (game === 'pubg') {
      drawPubgDnaCanvas(canvas, profile as PubgAccountProfile, previewCert);
    } else {
      drawFreeFireDnaCanvas(
        canvas,
        profile as FreeFireAccountProfile,
        previewCert
      );
    }

    let revoked = false;
    let url: string | null = null;
    void canvasToPngBlob(canvas).then((blob) => {
      if (!blob || revoked) return;
      url = URL.createObjectURL(blob);
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
    });

    return () => {
      revoked = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [isOpen, profile, game, claimedCard]);

  // Reset claimed state when session seed changes
  useEffect(() => {
    setClaimedCard(null);
    setSuccessMsg(null);
    setErrorMsg(null);
  }, [idempotencySeed, uid, game]);

  if (!isOpen || !profile) return null;

  const isAr = lang === 'ar';

  const handleGenerateAndDownload = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!dnaEnabled) {
      setErrorMsg(
        isAr
          ? 'ميزة بطاقات KRYPTON DNA متوقفة مؤقتاً من قبل الإدارة.'
          : 'KRYPTON DNA cards are temporarily disabled.'
      );
      return;
    }

    if (!user) {
      onRequireAuth();
      return;
    }

    if (!claimedCard && matchingBalance < dnaCardCost) {
      setErrorMsg(
        isAr
          ? `رصيد محفظة ${game === 'pubg' ? 'PUBG' : 'Free Fire'} غير كافٍ (${matchingBalance} / ${dnaCardCost} نقطة). يمكنك ربح +10 نقاط عبر رابط الإحالة.`
          : `Insufficient ${game === 'pubg' ? 'PUBG' : 'Free Fire'} wallet points (${matchingBalance}/${dnaCardCost}). Invite friends to earn points.`
      );
      return;
    }

    setSubmitting(true);
    try {
      // 1. Verify client can render a real PNG image before charging any points
      const verifyCanvas = document.createElement('canvas');
      if (game === 'pubg') {
        drawPubgDnaCanvas(
          verifyCanvas,
          profile as PubgAccountProfile,
          'DNA-PUBG-VERIFY'
        );
      } else {
        drawFreeFireDnaCanvas(
          verifyCanvas,
          profile as FreeFireAccountProfile,
          'DNA-FF-VERIFY'
        );
      }
      const verifyBlob = await canvasToPngBlob(verifyCanvas);
      if (!verifyBlob || verifyBlob.size < 1024) {
        throw new Error(
          isAr
            ? 'تعذّر إنشاء ملف صورة PNG على المتصفح. لم يتم خصم أي نقاط.'
            : 'Failed to generate PNG image. No points were deducted.'
        );
      }

      // 2. Atomically claim DNA card and deduct points from matching wallet (idempotent on replay)
      const nickname =
        profile.nickname || `${game.toUpperCase()}_${uid}`;
      const region =
        game === 'pubg'
          ? (profile as PubgAccountProfile).region || 'GLOBAL'
          : (profile as FreeFireAccountProfile).accountRegion ||
            profile.region ||
            'AUTO';
      const rank =
        game === 'pubg'
          ? (profile as PubgAccountProfile).rank || null
          : (profile as FreeFireAccountProfile).brRank || null;
      const guildOrClan =
        game === 'pubg'
          ? (profile as PubgAccountProfile).clan?.name || null
          : (profile as FreeFireAccountProfile).guildName || null;

      const res = await fetch(apiUrl('/api/dna/claim'), {
        method: 'POST',
        credentials: 'include',
        headers: getAuthHeaders(authToken ?? getStoredAuthToken(), {
          'Content-Type': 'application/json',
        }),
        body: JSON.stringify({
          game,
          uid,
          nickname,
          region,
          level: profile.level ?? null,
          rank,
          guildOrClan,
          idempotencyKey,
          profileSnapshot: {
            nickname,
            region,
            level: profile.level ?? null,
            rank,
            guildOrClan,
          },
        }),
      });
      const parsed = await readJsonSafe<{
        card?: DnaCardRecord;
        ffPoints?: number;
        pubgPoints?: number;
        idempotentReplay?: boolean;
        error?: string;
      }>(res);
      const data = parsed.data;
      if (!parsed.ok || !data?.card) {
        if (
          typeof data?.ffPoints === 'number' &&
          typeof data?.pubgPoints === 'number'
        ) {
          onUserWalletUpdated(data.ffPoints, data.pubgPoints);
        }
        throw new Error(parsed.error || data?.error || 'تعذّر إصدار بطاقة KRYPTON DNA.');
      }

      const issuedCard: DnaCardRecord = data.card;
      setClaimedCard(issuedCard);
      if (typeof data.ffPoints === 'number' && typeof data.pubgPoints === 'number') {
        onUserWalletUpdated(data.ffPoints, data.pubgPoints);
      }

      // 3. Render final PNG stamped with the verified server certificate code and download
      const finalCanvas = document.createElement('canvas');
      if (game === 'pubg') {
        drawPubgDnaCanvas(
          finalCanvas,
          profile as PubgAccountProfile,
          issuedCard.certificateCode
        );
      } else {
        drawFreeFireDnaCanvas(
          finalCanvas,
          profile as FreeFireAccountProfile,
          issuedCard.certificateCode
        );
      }
      const finalBlob = await canvasToPngBlob(finalCanvas);
      if (!finalBlob) {
        throw new Error('Failed to export final DNA PNG.');
      }

      const dlUrl = URL.createObjectURL(finalBlob);
      const a = document.createElement('a');
      a.href = dlUrl;
      a.download = `KRYPTON-DNA-${game.toUpperCase()}-${uid}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(dlUrl), 3000);

      setSuccessMsg(
        data.idempotentReplay
          ? isAr
            ? `تمت إعادة تنزيل البطاقة (${issuedCard.certificateCode}) مجاناً دون خصم إضافي.`
            : `Re-downloaded card (${issuedCard.certificateCode}) with no extra charge.`
          : isAr
          ? `تم إصدار وتنزيل بطاقة KRYPTON DNA (${issuedCard.certificateCode}) وخصم ${dnaCardCost} نقاط من محفظة ${game === 'pubg' ? 'PUBG' : 'Free Fire'}.`
          : `Issued & downloaded DNA card (${issuedCard.certificateCode}). ${dnaCardCost} pts deducted.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'حدث خطأ أثناء إنشاء بطاقة KRYPTON DNA.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative w-full max-w-3xl rounded-2xl border border-amber-500/30 bg-[#0B0F17] text-slate-100 shadow-2xl overflow-hidden">
        {/* Top bar */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-[#0E1420]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-amber-400">
              <Dna className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">
                {isAr ? 'مولّد بطاقة KRYPTON DNA' : 'KRYPTON DNA Card Generator'}
              </h3>
              <p className="text-xs text-slate-400 font-mono">
                {game === 'pubg' ? 'PUBG MOBILE' : 'FREE FIRE'} • ID {uid}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* Wallet & Cost strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
              <div className="text-[11px] uppercase tracking-wider text-slate-400">
                {isAr
                  ? `محفظة ${game === 'pubg' ? 'PUBG' : 'Free Fire'}`
                  : `${game === 'pubg' ? 'PUBG' : 'Free Fire'} Wallet`}
              </div>
              <div className="mt-1 flex items-center gap-2 font-mono text-lg font-bold text-amber-400 tabular-nums">
                <Coins className="w-4 h-4" />
                {user ? `${matchingBalance} pts` : isAr ? 'سجّل الدخول' : 'Sign in'}
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
              <div className="text-[11px] uppercase tracking-wider text-slate-400">
                {isAr ? 'تكلفة البطاقة' : 'Card Cost'}
              </div>
              <div className="mt-1 font-mono text-lg font-bold text-cyan-300 tabular-nums">
                {claimedCard ? (isAr ? 'تم الإصدار (0 pts)' : 'Issued (0 pts)') : `${dnaCardCost} pts`}
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
              <div className="text-[11px] uppercase tracking-wider text-slate-400">
                {isAr ? 'حالة الشهادة' : 'Certificate'}
              </div>
              <div className="mt-1 flex items-center gap-1.5 font-mono text-sm font-semibold text-emerald-400">
                <ShieldCheck className="w-4 h-4" />
                {claimedCard ? claimedCard.certificateCode : isAr ? 'معاينة فورية' : 'Live Preview'}
              </div>
            </div>
          </div>

          {/* Live PNG Canvas Preview */}
          <div className="rounded-xl border border-white/10 bg-black/50 p-2">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt={`KRYPTON DNA ${uid}`}
                className="w-full h-auto rounded-lg block"
              />
            ) : (
              <div className="h-64 flex items-center justify-center text-slate-400 text-sm">
                <Loader2 className="w-5 h-5 animate-spin mr-2" />
                {isAr ? 'جاري تجهيز المعاينة...' : 'Rendering preview...'}
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                {isAr
                  ? 'لا يتم خصم النقاط إلا بعد التحقق من توليد ملف PNG بنجاح. إعادة تنزيل نفس البطاقة مجانية.'
                  : 'Points are only deducted after PNG verification. Re-downloading the same check is free.'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-white/10 text-sm text-slate-300 hover:bg-white/5 transition-colors"
              >
                {isAr ? 'إغلاق' : 'Close'}
              </button>
              <button
                type="button"
                onClick={handleGenerateAndDownload}
                disabled={submitting || !dnaEnabled}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                {claimedCard
                  ? isAr
                    ? 'إعادة تحميل PNG مجاناً'
                    : 'Re-download PNG'
                  : isAr
                  ? `تأكيد وتنزيل DNA (${dnaCardCost} نقاط)`
                  : `Confirm & Download (${dnaCardCost} pts)`}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
