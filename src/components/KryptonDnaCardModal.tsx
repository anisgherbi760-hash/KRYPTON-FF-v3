import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Dna,
  Download,
  Heart,
  Loader2,
  ShieldCheck,
  Sparkles,
  Swords,
  Trophy,
  Users,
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
import { getTodayAlgiersDateKey } from '../lib/dateTime.ts';
import {
  getNetworkOfflineMessage,
  getServiceUnavailableMessage,
  markServerOnline,
  probeServerReachability,
} from '../lib/connectivity.ts';
import type { SupportedLanguage } from '../lib/i18n.ts';

interface KryptonDnaCardModalProps {
  isOpen: boolean;
  onClose: () => void;
  game: GameType;
  profile: FreeFireAccountProfile | PubgAccountProfile | null;
  user: AuthUser | null;
  authToken?: string | null;
  dnaEnabled: boolean;
  idempotencySeed: string;
  onRequireAuth: () => void;
  lang: SupportedLanguage;
}

const MODAL_COPY: Record<
  SupportedLanguage,
  {
    modalTitle: string;
    freeBadge: string;
    generateBtn: string;
    generatingBtn: string;
    downloadHdBtn: string;
    closeBtn: string;
    previewTag: string;
    verifiedTag: string;
    signInHint: string;
    freeNote: string;
    disabledErr: string;
    renderErr: string;
    issuedSuccess: string;
    replaySuccess: string;
    levelLabel: string;
    regionLabel: string;
    likesLabel: string;
    brRankLabel: string;
    csRankLabel: string;
    guildLabel: string;
    creditScoreLabel: string;
    loadoutTitle: string;
    noLoadoutText: string;
    rankingPtsLabel: string;
    kdRatioLabel: string;
    matchesLabel: string;
    clanLabel: string;
    tierLabel: string;
    statusClean: string;
    statusBanned: string;
    statusUnknown: string;
    winsPrefix: string;
    winRatePrefix: string;
    avgDmgPrefix: string;
    killsPrefix: string;
    starsSuffix: string;
    independentGuild: string;
    noClan: string;
    unranked: string;
  }
> = {
  ar: {
    modalTitle: 'بطاقة KRYPTON DNA الأسطورية',
    freeBadge: 'مجانية 100%',
    generateBtn: 'إنشاء بطاقة DNA',
    generatingBtn: 'جاري التوليد...',
    downloadHdBtn: 'تحميل PNG عالية الدقة',
    closeBtn: 'إغلاق',
    previewTag: 'معاينة حية',
    verifiedTag: 'موثّقة',
    signInHint: 'يتطلب إصدار الشهادة الرسمية وحفظها في حسابك تسجيل الدخول (مجاناً بالكامل).',
    freeNote: 'بطاقات KRYPTON DNA مجانية بالكامل — لا تحتاج إلى أي نقاط أو إحالات.',
    disabledErr: 'ميزة بطاقات KRYPTON DNA متوقفة مؤقتاً من قبل الإدارة.',
    renderErr: 'تعذّر تجهيز ملف صورة PNG عالية الدقة على المتصفح.',
    issuedSuccess: 'تم إصدار وتنزيل بطاقة KRYPTON DNA المجانية بنجاح',
    replaySuccess: 'تمت إعادة تنزيل بطاقة KRYPTON DNA بنجاح',
    levelLabel: 'المستوى',
    regionLabel: 'السيرفر',
    likesLabel: 'الإعجابات',
    brRankLabel: 'تصنيف BR',
    csRankLabel: 'تصنيف CS',
    guildLabel: 'الكلان / النقابة',
    creditScoreLabel: 'نقاط السلوك',
    loadoutTitle: 'الأزياء والعناصر المجهزة',
    noLoadoutText: 'لم يُرجع المزود عناصر مجهزة لهذا الحساب',
    rankingPtsLabel: 'نقاط التصنيف',
    kdRatioLabel: 'معدل K/D',
    matchesLabel: 'المباريات',
    clanLabel: 'الكلان',
    tierLabel: 'التصنيف',
    statusClean: 'سليم',
    statusBanned: 'محظور',
    statusUnknown: 'غير محدد',
    winsPrefix: 'انتصارات',
    winRatePrefix: 'نسبة الفوز',
    avgDmgPrefix: 'متوسط الضرر',
    killsPrefix: 'الإقصاءات',
    starsSuffix: 'نجمة',
    independentGuild: 'بدون نقابة',
    noClan: 'بدون كلان',
    unranked: 'غير مصنف',
  },
  en: {
    modalTitle: 'KRYPTON DNA Collectible Card',
    freeBadge: '100% FREE',
    generateBtn: 'Generate DNA Card',
    generatingBtn: 'Minting Card...',
    downloadHdBtn: 'Download HD PNG',
    closeBtn: 'Close',
    previewTag: 'LIVE PREVIEW',
    verifiedTag: 'VERIFIED',
    signInHint: 'Sign in when ready to mint & save your verified DNA certificate (100% free).',
    freeNote: 'KRYPTON DNA Cards are completely free — no points, wallets, or referrals required.',
    disabledErr: 'KRYPTON DNA cards are temporarily disabled by the administrator.',
    renderErr: 'Failed to render high-resolution PNG card on this browser.',
    issuedSuccess: 'Issued & downloaded your free KRYPTON DNA Card',
    replaySuccess: 'Re-downloaded your verified KRYPTON DNA Card',
    levelLabel: 'LEVEL',
    regionLabel: 'REGION',
    likesLabel: 'LIKES',
    brRankLabel: 'BR RANK',
    csRankLabel: 'CS RANK',
    guildLabel: 'GUILD',
    creditScoreLabel: 'HONOR SCORE',
    loadoutTitle: 'EQUIPPED OUTFITS & COLLECTION',
    noLoadoutText: 'No equipped items returned by the live API for this account',
    rankingPtsLabel: 'RANK POINTS',
    kdRatioLabel: 'K/D RATIO',
    matchesLabel: 'MATCHES',
    clanLabel: 'CLAN SQUAD',
    tierLabel: 'TIER',
    statusClean: 'CLEAN',
    statusBanned: 'BANNED',
    statusUnknown: 'VERIFIED',
    winsPrefix: 'Wins',
    winRatePrefix: 'Win Rate',
    avgDmgPrefix: 'Avg DMG',
    killsPrefix: 'Kills',
    starsSuffix: 'Stars',
    independentGuild: 'No Guild',
    noClan: 'No Clan',
    unranked: 'Unranked',
  },
  fr: {
    modalTitle: 'Carte KRYPTON DNA Légendaire',
    freeBadge: '100% GRATUIT',
    generateBtn: 'Générer carte DNA',
    generatingBtn: 'Génération...',
    downloadHdBtn: 'Télécharger PNG HD',
    closeBtn: 'Fermer',
    previewTag: 'APERÇU DIRECT',
    verifiedTag: 'VÉRIFIÉE',
    signInHint: 'Connectez-vous pour enregistrer votre certificat DNA officiel (100% gratuit).',
    freeNote: 'Les cartes KRYPTON DNA sont entièrement gratuites — aucun point ni parrainage requis.',
    disabledErr: 'Les cartes KRYPTON DNA sont temporairement désactivées.',
    renderErr: 'Impossible de générer le fichier PNG haute définition.',
    issuedSuccess: 'Carte KRYPTON DNA gratuite générée et téléchargée',
    replaySuccess: 'Carte KRYPTON DNA téléchargée à nouveau',
    levelLabel: 'NIVEAU',
    regionLabel: 'SERVEUR',
    likesLabel: 'J’AIME',
    brRankLabel: 'RANG BR',
    csRankLabel: 'RANG CS',
    guildLabel: 'GUILDE',
    creditScoreLabel: 'SCORE HONNEUR',
    loadoutTitle: 'TENUES & ÉQUIPEMENT',
    noLoadoutText: 'Aucun équipement renvoyé par l’API pour ce compte',
    rankingPtsLabel: 'POINTS CLASSEMENT',
    kdRatioLabel: 'RATIO K/D',
    matchesLabel: 'PARTIES',
    clanLabel: 'CLAN',
    tierLabel: 'PALIER',
    statusClean: 'SAIN',
    statusBanned: 'BANNI',
    statusUnknown: 'VÉRIFIÉ',
    winsPrefix: 'Victoires',
    winRatePrefix: 'Taux victoire',
    avgDmgPrefix: 'Dégâts moy.',
    killsPrefix: 'Éliminations',
    starsSuffix: 'Étoiles',
    independentGuild: 'Sans guilde',
    noClan: 'Sans clan',
    unranked: 'Non classé',
  },
};

function KryptonDnaEmblem({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M24 3L42 12.5V28.5C42 37.2 33.8 43.2 24 46C14.2 43.2 6 37.2 6 28.5V12.5L24 3Z"
        stroke="url(#kryptonShieldStroke)"
        strokeWidth="2.2"
        fill="rgba(8, 11, 22, 0.85)"
      />
      <path
        d="M17 13C21.5 16.5 26.5 16.5 31 13M17 35C21.5 31.5 26.5 31.5 31 35M17 13C17 20 31 20 31 27C31 31 27 33 24 35M31 13C31 20 17 20 17 27C17 31 21 33 24 35"
        stroke="url(#kryptonHelixStroke)"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="24" cy="24" r="2.6" fill="#00E5FF" />
      <defs>
        <linearGradient id="kryptonShieldStroke" x1="6" y1="3" x2="42" y2="46" gradientUnits="userSpaceOnUse">
          <stop stopColor="#00E5FF" />
          <stop offset="0.52" stopColor="#E2E8F0" />
          <stop offset="1" stopColor="#FBBF24" />
        </linearGradient>
        <linearGradient id="kryptonHelixStroke" x1="17" y1="13" x2="31" y2="35" gradientUnits="userSpaceOnUse">
          <stop stopColor="#00E5FF" />
          <stop offset="1" stopColor="#FBBF24" />
        </linearGradient>
      </defs>
    </svg>
  );
}

function drawCutCornerPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  cut: number
) {
  const c = Math.min(cut, w / 3, h / 3);
  ctx.beginPath();
  ctx.moveTo(x + c, y);
  ctx.lineTo(x + w - c, y);
  ctx.lineTo(x + w, y + c);
  ctx.lineTo(x + w, y + h - c);
  ctx.lineTo(x + w - c, y + h);
  ctx.lineTo(x + c, y + h);
  ctx.lineTo(x, y + h - c);
  ctx.lineTo(x, y + c);
  ctx.closePath();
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

function drawCanvasEmblem(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number) {
  ctx.save();
  ctx.translate(cx, cy);
  const s = size / 48;
  ctx.scale(s, s);
  ctx.translate(-24, -24);

  ctx.beginPath();
  ctx.moveTo(24, 3);
  ctx.lineTo(42, 12.5);
  ctx.lineTo(42, 28.5);
  ctx.bezierCurveTo(42, 37.2, 33.8, 43.2, 24, 46);
  ctx.bezierCurveTo(14.2, 43.2, 6, 37.2, 6, 28.5);
  ctx.lineTo(6, 12.5);
  ctx.closePath();
  ctx.fillStyle = 'rgba(8, 11, 22, 0.92)';
  ctx.fill();
  const shieldGrad = ctx.createLinearGradient(6, 3, 42, 46);
  shieldGrad.addColorStop(0, '#00E5FF');
  shieldGrad.addColorStop(0.55, '#E2E8F0');
  shieldGrad.addColorStop(1, '#FBBF24');
  ctx.strokeStyle = shieldGrad;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.strokeStyle = '#00E5FF';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(17, 14);
  ctx.bezierCurveTo(17, 21, 31, 21, 31, 28);
  ctx.stroke();

  ctx.strokeStyle = '#FBBF24';
  ctx.beginPath();
  ctx.moveTo(31, 14);
  ctx.bezierCurveTo(31, 21, 17, 21, 17, 28);
  ctx.stroke();

  ctx.fillStyle = '#00E5FF';
  ctx.beginPath();
  ctx.arc(24, 24, 2.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawDnaHelixWatermark(
  ctx: CanvasRenderingContext2D,
  xCenter: number,
  yStart: number,
  height: number,
  primary: string,
  secondary: string
) {
  ctx.save();
  ctx.globalAlpha = 0.2;
  const steps = 20;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = yStart + t * height;
    const wave = Math.sin(t * Math.PI * 3.4) * 34;
    const x1 = xCenter + wave;
    const x2 = xCenter - wave;

    ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x1, y);
    ctx.lineTo(x2, y);
    ctx.stroke();

    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.arc(x1, y, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = secondary;
    ctx.beginPath();
    ctx.arc(x2, y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function loadImage(src?: string | null): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src || typeof src !== 'string' || !src.trim()) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(null), 5000);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

function drawCommonOuterShell(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  accentHex: string,
  secondaryHex: string,
  bannerImg: HTMLImageElement | null
) {
  ctx.fillStyle = '#080B16';
  ctx.fillRect(0, 0, W, H);

  if (bannerImg) {
    ctx.save();
    drawCutCornerPath(ctx, 20, 20, W - 40, H - 40, 32);
    ctx.clip();
    const scale = Math.max(W / bannerImg.width, H / bannerImg.height);
    const drawW = bannerImg.width * scale;
    const drawH = bannerImg.height * scale;
    ctx.globalAlpha = 0.42;
    ctx.drawImage(bannerImg, (W - drawW) / 2, (H - drawH) / 2, drawW, drawH);
    ctx.globalAlpha = 1;
    const scrim = ctx.createLinearGradient(0, 0, W, H);
    scrim.addColorStop(0, 'rgba(8, 11, 22, 0.90)');
    scrim.addColorStop(0.45, 'rgba(14, 19, 38, 0.72)');
    scrim.addColorStop(1, 'rgba(8, 11, 22, 0.94)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  // Ambient cyan & gold/amber glows
  const glowA = ctx.createRadialGradient(220, 140, 24, 220, 140, 620);
  glowA.addColorStop(0, 'rgba(0,229,255, 0.18)');
  glowA.addColorStop(1, 'rgba(0,229,255, 0)');
  ctx.fillStyle = glowA;
  ctx.fillRect(0, 0, W, H);

  const glowB = ctx.createRadialGradient(W - 220, H - 120, 20, W - 220, H - 120, 560);
  glowB.addColorStop(0, 'rgba(251, 191, 36, 0.12)');
  glowB.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = glowB;
  ctx.fillRect(0, 0, W, H);

  // Subtle tactical micro-grid
  ctx.save();
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.035)';
  ctx.lineWidth = 1;
  for (let gx = 44; gx < W; gx += 56) {
    ctx.beginPath();
    ctx.moveTo(gx, 24);
    ctx.lineTo(gx, H - 24);
    ctx.stroke();
  }
  for (let gy = 44; gy < H; gy += 56) {
    ctx.beginPath();
    ctx.moveTo(24, gy);
    ctx.lineTo(W - 24, gy);
    ctx.stroke();
  }
  ctx.restore();

  // Subtle diagonal light gleam sweep
  ctx.save();
  drawCutCornerPath(ctx, 20, 20, W - 40, H - 40, 32);
  ctx.clip();
  const gleam = ctx.createLinearGradient(0, 0, W, H);
  gleam.addColorStop(0, 'rgba(255, 255, 255, 0)');
  gleam.addColorStop(0.46, 'rgba(255, 255, 255, 0)');
  gleam.addColorStop(0.5, 'rgba(255, 255, 255, 0.045)');
  gleam.addColorStop(0.54, 'rgba(255, 255, 255, 0)');
  gleam.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = gleam;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  drawDnaHelixWatermark(ctx, W - 92, 145, 550, accentHex, secondaryHex);

  // Outer angular metallic cut-corner frame
  const frameGrad = ctx.createLinearGradient(20, 20, W - 20, H - 20);
  frameGrad.addColorStop(0, accentHex);
  frameGrad.addColorStop(0.5, 'rgba(226, 232, 240, 0.65)');
  frameGrad.addColorStop(1, secondaryHex);
  drawCutCornerPath(ctx, 20, 20, W - 40, H - 40, 32);
  ctx.strokeStyle = frameGrad;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Inner bezel hairline
  drawCutCornerPath(ctx, 30, 30, W - 60, H - 60, 26);
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

async function drawFreeFireDnaCanvas(
  canvas: HTMLCanvasElement,
  profile: FreeFireAccountProfile,
  certificateCode: string
): Promise<void> {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const W = 1400;
  const H = 840;
  canvas.width = W;
  canvas.height = H;

  const bannerImg = profile.bannerUrl ? await loadImage(profile.bannerUrl) : null;
  drawCommonOuterShell(ctx, W, H, '#00E5FF', '#FBBF24', bannerImg);

  // Top Header Strip
  drawCanvasEmblem(ctx, 86, 86, 48);

  ctx.fillStyle = '#00E5FF';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('KRYPTON FF // COLLECTIBLE PLAYER DNA', 124, 76);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
  ctx.fillText('DNA CARD · FREE FIRE DIVISION', 124, 114);

  // Top Right Certificate Pill
  drawCutCornerPath(ctx, W - 420, 56, 356, 62, 14);
  ctx.fillStyle = 'rgba(14, 19, 38, 0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,229,255, 0.55)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.fillStyle = '#94A3B8';
  ctx.font = 'bold 11px monospace';
  ctx.fillText('OFFICIAL CERTIFICATE', W - 396, 78);

  ctx.fillStyle = '#00E5FF';
  ctx.font = 'bold 18px monospace';
  ctx.fillText(certificateCode, W - 396, 104);

  // Main Left Identity Panel
  drawCutCornerPath(ctx, 64, 152, 816, 224, 20);
  ctx.fillStyle = 'rgba(14, 19, 38, 0.86)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.2)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  const portraitSrc = profile.avatarUrl || profile.characterImageUrl;
  const avatarImg = portraitSrc ? await loadImage(portraitSrc) : null;

  if (avatarImg) {
    ctx.save();
    drawCutCornerPath(ctx, 92, 180, 168, 168, 18);
    ctx.clip();
    ctx.drawImage(avatarImg, 92, 180, 168, 168);
    ctx.restore();

    drawCutCornerPath(ctx, 92, 180, 168, 168, 18);
    ctx.strokeStyle = '#00E5FF';
    ctx.lineWidth = 2.4;
    ctx.stroke();
  } else {
    drawCutCornerPath(ctx, 92, 180, 168, 168, 18);
    ctx.fillStyle = 'rgba(8, 11, 22, 0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,229,255, 0.4)';
    ctx.lineWidth = 2;
    ctx.stroke();
    drawCanvasEmblem(ctx, 176, 264, 72);
  }

  const ix = 290;
  ctx.fillStyle = '#94A3B8';
  ctx.font = 'bold 13px monospace';
  ctx.fillText('VERIFIED SURVIVOR IDENTITY', ix, 204);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 42px system-ui, -apple-system, sans-serif';
  ctx.fillText((profile.nickname || `Player_${profile.uid}`).slice(0, 20), ix, 256);

  ctx.fillStyle = '#00E5FF';
  ctx.font = 'bold 22px monospace';
  ctx.fillText(`UID: ${profile.uid}`, ix, 302);

  ctx.fillStyle = '#E2E8F0';
  ctx.font = 'bold 15px monospace';
  const regionStr = (profile.accountRegion || profile.region || 'AUTO').toUpperCase();
  ctx.fillText(`SERVER: ${regionStr}`, ix, 342);

  if (profile.characterName) {
    ctx.fillStyle = '#FBBF24';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(`CHARACTER: ${profile.characterName.slice(0, 16)}`, ix + 190, 342);
  }

  // Right Level & Integrity Panel
  drawCutCornerPath(ctx, 902, 152, 434, 224, 20);
  ctx.fillStyle = 'rgba(14, 19, 38, 0.86)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.32)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.fillStyle = '#94A3B8';
  ctx.font = 'bold 13px monospace';
  ctx.fillText('LEVEL & INTEGRITY', 932, 192);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 54px monospace';
  ctx.fillText(
    typeof profile.level === 'number' ? `LV. ${profile.level}` : 'LV. --',
    932,
    258
  );

  const isBanned = profile.banStatus === 'Banned';
  ctx.fillStyle = isBanned ? '#FB7185' : '#00E5FF';
  ctx.font = 'bold 17px monospace';
  ctx.fillText(
    isBanned
      ? 'STATUS: BANNED'
      : profile.banStatus === 'Clean'
      ? 'STATUS: CLEAN ACCOUNT'
      : 'STATUS: VERIFIED',
    932,
    302
  );

  ctx.fillStyle = '#FBBF24';
  ctx.font = 'bold 16px monospace';
  const likesStr =
    typeof profile.likes === 'number' ? profile.likes.toLocaleString('en-US') : '--';
  ctx.fillText(`LIKES: ${likesStr}`, 932, 342);

  // 4 Stat Telemetry Modules
  const stats = [
    {
      label: 'BR RANK',
      value: profile.brRank || 'Unranked',
      sub: typeof profile.brPoints === 'number' ? `${profile.brPoints.toLocaleString('en-US')} PTS` : 'Battle Royale',
      accent: '#00E5FF',
    },
    {
      label: 'CS RANK',
      value: profile.csRank || 'Unranked',
      sub: typeof profile.csStars === 'number' ? `${profile.csStars} Stars` : 'Clash Squad',
      accent: '#FBBF24',
    },
    {
      label: 'GUILD / CLAN',
      value: (profile.guildName || 'No Guild').slice(0, 16),
      sub: profile.guildLevel ? `Level ${profile.guildLevel}` : 'Independent',
      accent: '#E2E8F0',
    },
    {
      label: 'HONOR / SCORE',
      value:
        typeof profile.creditScore === 'number'
          ? `${profile.creditScore}`
          : typeof profile.booyahPassBadges === 'number'
          ? `${profile.booyahPassBadges} BP`
          : '--',
      sub:
        typeof profile.creditScore === 'number'
          ? 'Integrity Rating'
          : typeof profile.booyahPassBadges === 'number'
          ? 'Booyah Pass Badges'
          : 'Live Telemetry',
      accent: '#00E5FF',
    },
  ];

  stats.forEach((st, idx) => {
    const x = 64 + idx * 324;
    const y = 400;
    drawCutCornerPath(ctx, x, y, 300, 174, 16);
    ctx.fillStyle = 'rgba(14, 19, 38, 0.88)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.14)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = st.accent;
    ctx.fillRect(x + 22, y + 22, 42, 3.5);

    ctx.fillStyle = '#94A3B8';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(st.label, x + 22, y + 54);

    ctx.fillStyle = '#F8FAFC';
    ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
    ctx.fillText(st.value.slice(0, 16), x + 22, y + 104);

    ctx.fillStyle = st.accent;
    ctx.font = '600 13px monospace';
    ctx.fillText(st.sub.slice(0, 22), x + 22, y + 146);
  });

  // Equipped Loadout Strip
  const items = profile.equippedItems || [];
  drawCutCornerPath(ctx, 64, 598, 1272, 146, 16);
  ctx.fillStyle = 'rgba(8, 11, 22, 0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,229,255, 0.25)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = '#00E5FF';
  ctx.font = 'bold 12px monospace';
  ctx.fillText('EQUIPPED OUTFITS & COLLECTION // LIVE LOADOUT', 88, 626);

  if (items.length > 0) {
    const maxItems = Math.min(items.length, 6);
    for (let i = 0; i < maxItems; i++) {
      const item = items[i];
      const ix = 88 + i * 204;
      const iy = 642;
      drawRoundedRect(ctx, ix, iy, 190, 80, 12);
      ctx.fillStyle = 'rgba(19, 26, 53, 0.9)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.14)';
      ctx.lineWidth = 1;
      ctx.stroke();

      if (item.imageUrl) {
        const itemImg = await loadImage(item.imageUrl);
        if (itemImg) {
          ctx.save();
          drawRoundedRect(ctx, ix + 10, iy + 10, 60, 60, 8);
          ctx.clip();
          ctx.drawImage(itemImg, ix + 10, iy + 10, 60, 60);
          ctx.restore();
        }
      }

      ctx.fillStyle = '#F8FAFC';
      ctx.font = 'bold 13px system-ui, -apple-system, sans-serif';
      ctx.fillText((item.name || item.category || 'Item').slice(0, 12), ix + 80, iy + 36);

      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 11px monospace';
      ctx.fillText((item.rarity || item.category || 'Equipped').slice(0, 13), ix + 80, iy + 58);
    }
  } else {
    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 14px monospace';
    ctx.fillText('NO EQUIPPED OUTFITS RETURNED BY LIVE LOOKUP', 88, 686);
  }

  // Footer Signature
  ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
  ctx.font = '600 13px monospace';
  ctx.fillText(
    `VERIFIED BY KRYPTON FF ENGINE • ${getTodayAlgiersDateKey()}`,
    64,
    784
  );
  ctx.fillStyle = '#00E5FF';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('KRYPTON FF // FREE LEGENDARY DNA ARCHIVE', W - 445, 784);
}

async function drawPubgDnaCanvas(
  canvas: HTMLCanvasElement,
  profile: PubgAccountProfile,
  certificateCode: string
): Promise<void> {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const W = 1400;
  const H = 840;
  canvas.width = W;
  canvas.height = H;

  drawCommonOuterShell(ctx, W, H, '#FBBF24', '#00E5FF', null);

  drawCanvasEmblem(ctx, 86, 86, 48);

  ctx.fillStyle = '#FBBF24';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('KRYPTON // TACTICAL PUBG DNA', 124, 76);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
  ctx.fillText('DNA CARD · PUBG MOBILE DIVISION', 124, 114);

  drawCutCornerPath(ctx, W - 420, 56, 356, 62, 14);
  ctx.fillStyle = 'rgba(14, 19, 38, 0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.fillStyle = '#94A3B8';
  ctx.font = 'bold 11px monospace';
  ctx.fillText('OFFICIAL CERTIFICATE', W - 396, 78);

  ctx.fillStyle = '#FBBF24';
  ctx.font = 'bold 18px monospace';
  ctx.fillText(certificateCode, W - 396, 104);

  // Operator Identity Panel
  drawCutCornerPath(ctx, 64, 152, 816, 224, 20);
  ctx.fillStyle = 'rgba(14, 19, 38, 0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.2)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  const avatarImg = profile.avatarUrl ? await loadImage(profile.avatarUrl) : null;
  if (avatarImg) {
    ctx.save();
    drawCutCornerPath(ctx, 92, 180, 168, 168, 18);
    ctx.clip();
    ctx.drawImage(avatarImg, 92, 180, 168, 168);
    ctx.restore();
    drawCutCornerPath(ctx, 92, 180, 168, 168, 18);
    ctx.strokeStyle = '#FBBF24';
    ctx.lineWidth = 2.4;
    ctx.stroke();
  } else {
    drawCutCornerPath(ctx, 92, 180, 168, 168, 18);
    ctx.fillStyle = 'rgba(8, 11, 22, 0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.4)';
    ctx.lineWidth = 2;
    ctx.stroke();
    drawCanvasEmblem(ctx, 176, 264, 72);
  }

  const ix = 290;
  ctx.fillStyle = '#94A3B8';
  ctx.font = 'bold 13px monospace';
  ctx.fillText('TACTICAL OPERATOR CALLSIGN', ix, 204);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 42px system-ui, -apple-system, sans-serif';
  ctx.fillText((profile.nickname || `Player_${profile.uid}`).slice(0, 20), ix, 256);

  ctx.fillStyle = '#FBBF24';
  ctx.font = 'bold 22px monospace';
  ctx.fillText(`PLAYER ID: ${profile.playerId || profile.uid}`, ix, 302);

  ctx.fillStyle = '#00E5FF';
  ctx.font = 'bold 15px monospace';
  ctx.fillText(`REGION: ${(profile.region || 'GLOBAL').toUpperCase()}`, ix, 342);

  // Right Tier & Level Panel
  drawCutCornerPath(ctx, 902, 152, 434, 224, 20);
  ctx.fillStyle = 'rgba(14, 19, 38, 0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,229,255, 0.35)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.fillStyle = '#94A3B8';
  ctx.font = 'bold 13px monospace';
  ctx.fillText('OPERATOR LEVEL & TIER', 932, 192);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 54px monospace';
  ctx.fillText(
    typeof profile.level === 'number' ? `LV. ${profile.level}` : 'LV. --',
    932,
    258
  );

  ctx.fillStyle = '#FBBF24';
  ctx.font = 'bold 18px monospace';
  ctx.fillText(`TIER: ${(profile.rank || 'Unranked').slice(0, 20)}`, 932, 314);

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
      accent: '#FBBF24',
    },
    {
      label: 'K/D & WIN RATE',
      value: typeof kdValue === 'number' ? kdValue.toFixed(2) : '--',
      sub:
        typeof st?.winRate === 'number'
          ? `Win Rate: ${st.winRate}%`
          : typeof st?.wins === 'number'
          ? `Wins: ${st.wins}`
          : 'Combat Telemetry',
      accent: '#00E5FF',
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
          : 'Career Record',
      accent: '#E2E8F0',
    },
    {
      label: 'CLAN SQUAD',
      value: (profile.clan?.name || 'No Clan').slice(0, 16),
      sub: profile.clan?.tag
        ? `[${profile.clan.tag}] Lv.${profile.clan.level ?? '-'}`
        : 'Independent Unit',
      accent: '#FBBF24',
    },
  ];

  boxes.forEach((box, idx) => {
    const x = 64 + idx * 324;
    const y = 416;
    drawCutCornerPath(ctx, x, y, 300, 248, 16);
    ctx.fillStyle = 'rgba(14, 19, 38, 0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.14)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = box.accent;
    ctx.fillRect(x + 22, y + 24, 42, 4);

    ctx.fillStyle = '#94A3B8';
    ctx.font = 'bold 13px monospace';
    ctx.fillText(box.label, x + 22, y + 66);

    ctx.fillStyle = '#F8FAFC';
    ctx.font = 'bold 30px system-ui, -apple-system, sans-serif';
    ctx.fillText(box.value.slice(0, 15), x + 22, y + 132);

    ctx.fillStyle = box.accent;
    ctx.font = '600 14px monospace';
    ctx.fillText(box.sub.slice(0, 22), x + 22, y + 200);
  });

  ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
  ctx.font = '600 13px monospace';
  ctx.fillText(
    `VERIFIED BY KRYPTON PLATFORM • ${getTodayAlgiersDateKey()}`,
    64,
    784
  );
  ctx.fillStyle = '#FBBF24';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('KRYPTON FF // FREE LEGENDARY DNA ARCHIVE', W - 445, 784);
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
  idempotencySeed,
  onRequireAuth,
  lang,
}) => {
  const [claimedCard, setClaimedCard] = useState<DnaCardRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [avatarBroken, setAvatarBroken] = useState(false);
  const [bannerBroken, setBannerBroken] = useState(false);
  const [tilt, setTilt] = useState<{ rx: number; ry: number; gx: number; gy: number }>({
    rx: 0,
    ry: 0,
    gx: 50,
    gy: 35,
  });
  const [canHoverTilt, setCanHoverTilt] = useState(false);

  const cardRef = useRef<HTMLDivElement | null>(null);

  const copy = MODAL_COPY[lang] || MODAL_COPY.en;
  const isRtl = lang === 'ar';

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

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => {
      setCanHoverTilt(finePointer.matches && !reducedMotion.matches);
    };
    update();
    finePointer.addEventListener?.('change', update);
    reducedMotion.addEventListener?.('change', update);
    return () => {
      finePointer.removeEventListener?.('change', update);
      reducedMotion.removeEventListener?.('change', update);
    };
  }, []);

  useEffect(() => {
    setClaimedCard(null);
    setSuccessMsg(null);
    setErrorMsg(null);
    setAvatarBroken(false);
    setBannerBroken(false);
  }, [idempotencySeed, uid, game]);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!canHoverTilt || !cardRef.current) return;
      const rect = cardRef.current.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = (e.clientX - rect.left) / rect.width;
      const ny = (e.clientY - rect.top) / rect.height;
      const ry = (nx - 0.5) * 9;
      const rx = (0.5 - ny) * 7;
      setTilt({
        rx,
        ry,
        gx: Math.round(nx * 100),
        gy: Math.round(ny * 100),
      });
    },
    [canHoverTilt]
  );

  const handlePointerLeave = useCallback(() => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 35 });
  }, []);

  const exportCardPng = useCallback(
    async (certificateCode: string) => {
      if (!profile) return;
      const canvas = document.createElement('canvas');
      if (game === 'pubg') {
        await drawPubgDnaCanvas(
          canvas,
          profile as PubgAccountProfile,
          certificateCode
        );
      } else {
        await drawFreeFireDnaCanvas(
          canvas,
          profile as FreeFireAccountProfile,
          certificateCode
        );
      }
      const blob = await canvasToPngBlob(canvas);
      if (!blob || blob.size < 1024) {
        throw new Error(copy.renderErr);
      }
      const dlUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = dlUrl;
      anchor.download = `KRYPTON-DNA-${game.toUpperCase()}-${uid}.png`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(dlUrl), 3000);
    },
    [profile, game, uid, copy.renderErr]
  );

  if (!isOpen || !profile) return null;

  const isPubg = game === 'pubg';
  const ffProfile = !isPubg ? (profile as FreeFireAccountProfile) : null;
  const pubgProfile = isPubg ? (profile as PubgAccountProfile) : null;

  const certificateCode = claimedCard?.certificateCode || `DNA-${game.toUpperCase()}-PREVIEW`;
  const portraitUrl = !avatarBroken
    ? ffProfile
      ? ffProfile.avatarUrl || ffProfile.characterImageUrl || null
      : pubgProfile?.avatarUrl || null
    : null;
  const bannerUrl = !bannerBroken && ffProfile?.bannerUrl ? ffProfile.bannerUrl : null;

  const handleGenerateCard = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!dnaEnabled) {
      setErrorMsg(copy.disabledErr);
      return;
    }

    if (!user) {
      onRequireAuth();
      return;
    }

    if (claimedCard) {
      setDownloading(true);
      try {
        await exportCardPng(claimedCard.certificateCode);
        setSuccessMsg(`${copy.replaySuccess} (${claimedCard.certificateCode}).`);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : copy.renderErr);
      } finally {
        setDownloading(false);
      }
      return;
    }

    setSubmitting(true);
    try {
      const nickname = profile.nickname || `${game.toUpperCase()}_${uid}`;
      const region = pubgProfile
        ? pubgProfile.region || 'GLOBAL'
        : ffProfile?.accountRegion || ffProfile?.region || 'AUTO';
      const rank = pubgProfile
        ? pubgProfile.rank || null
        : ffProfile?.brRank || null;
      const guildOrClan = pubgProfile
        ? pubgProfile.clan?.name || null
        : ffProfile?.guildName || null;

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
        idempotentReplay?: boolean;
        error?: string;
      }>(res);
      const data = parsed.data;
      if (!parsed.ok || !data?.card) {
        throw new Error(parsed.error || data?.error || copy.renderErr);
      }

      const issuedCard: DnaCardRecord = data.card;
      setClaimedCard(issuedCard);
      markServerOnline();

      await exportCardPng(issuedCard.certificateCode);

      setSuccessMsg(
        `${data.idempotentReplay ? copy.replaySuccess : copy.issuedSuccess} (${issuedCard.certificateCode}).`
      );
    } catch (err) {
      if (err instanceof TypeError) {
        const reachable = await probeServerReachability({ force: true });
        setErrorMsg(
          reachable
            ? getServiceUnavailableMessage('dna', lang)
            : getNetworkOfflineMessage('dna', lang)
        );
      } else {
        setErrorMsg(err instanceof Error ? err.message : copy.renderErr);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const regionText = (
    pubgProfile
      ? pubgProfile.region || 'GLOBAL'
      : ffProfile?.accountRegion || ffProfile?.region || 'AUTO'
  ).toUpperCase();

  const equippedItems = ffProfile?.equippedItems?.slice(0, 6) ?? [];

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-[#04060E]/88 backdrop-blur-md overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={copy.modalTitle}
    >
      <div className="relative my-auto w-full max-w-4xl rounded-3xl border border-[#00E5FF]/30 bg-[#080B16]/95 text-[#F8FAFC] shadow-[0_28px_90px_-18px_rgba(0,229,255,0.28)] overflow-hidden krypton-hero-enter">
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-6 sm:py-4 border-b border-white/10 bg-gradient-to-r from-[#0E1326] via-[#0B1022] to-[#0E1326]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#00E5FF]/20 to-[#FBBF24]/15 border border-[#00E5FF]/40 flex items-center justify-center shrink-0">
              <KryptonDnaEmblem className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-sm sm:text-base font-extrabold text-[#F8FAFC] truncate">
                  {copy.modalTitle}
                </h3>
                <span className="rounded-md border border-[#00E5FF]/45 bg-[#00E5FF]/12 px-2 py-0.5 text-[10px] font-mono-tabular font-bold text-[#00E5FF]">
                  {copy.freeBadge}
                </span>
              </div>
              <p className="text-[11px] text-[#94A3B8] font-mono-tabular truncate">
                KRYPTON FF · {isPubg ? 'PUBG MOBILE' : 'FREE FIRE'} · ID {uid}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-[#94A3B8] hover:text-white hover:border-[#00E5FF]/45 transition-colors shrink-0 cursor-pointer"
            aria-label={copy.closeBtn}
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-3.5 sm:p-6 space-y-4 sm:space-y-5 max-h-[84dvh] overflow-y-auto">
          {/* AAA Collectible Card Showcase */}
          <div
            ref={cardRef}
            onPointerMove={handlePointerMove}
            onPointerLeave={handlePointerLeave}
            style={
              canHoverTilt
                ? {
                    transform: `perspective(1200px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
                    transition: 'transform 160ms ease-out',
                  }
                : undefined
            }
            className="relative mx-auto w-full select-none will-change-transform"
          >
            {/* Outer Metallic Cut-Corner Bezel */}
            <div
              className="relative p-[1.5px]"
              style={{
                clipPath:
                  'polygon(22px 0%, calc(100% - 22px) 0%, 100% 22px, 100% calc(100% - 22px), calc(100% - 22px) 100%, 22px 100%, 0% calc(100% - 22px), 0% 22px)',
                background: isPubg
                  ? 'linear-gradient(135deg, #FBBF24 0%, rgba(226,232,240,0.65) 48%, #00E5FF 100%)'
                  : 'linear-gradient(135deg, #00E5FF 0%, rgba(226,232,240,0.65) 50%, #FBBF24 100%)',
              }}
            >
              {/* Card Inner Surface */}
              <div
                className="krypton-no-select relative overflow-hidden bg-[#080B16]"
                style={{
                  clipPath:
                    'polygon(21px 0%, calc(100% - 21px) 0%, 100% 21px, 100% calc(100% - 21px), calc(100% - 21px) 100%, 21px 100%, 0% calc(100% - 21px), 0% 21px)',
                }}
              >
                {/* Real Player Banner Atmospheric Backdrop */}
                {bannerUrl && (
                  <img
                    src={bannerUrl}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    data-protect-media="true"
                    referrerPolicy="no-referrer"
                    onError={() => setBannerBroken(true)}
                    className="krypton-protect-media pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-35"
                  />
                )}
                <div
                  aria-hidden="true"
                  className="pointer-events-none select-none absolute bottom-3 end-5 z-10 font-display text-[10px] font-bold tracking-[0.28em] text-[#FF8C33]/35 uppercase"
                >
                  KRYPTON FF VERIFIED
                </div>

                {/* Dynamic High-Contrast Obsidian & Cosmic Scrim */}
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(145deg, rgba(8,11,22,0.92) 0%, rgba(14,19,38,0.74) 48%, rgba(8,11,22,0.96) 100%)',
                  }}
                />

                {/* Micro Tactical Grid Overlay */}
                <div className="pointer-events-none absolute inset-0 krypton-grid-overlay opacity-75" />

                {/* Interactive Holographic Specular Reflection */}
                <div
                  className="pointer-events-none absolute inset-0 transition-opacity duration-300"
                  style={{
                    background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(0,229,255, 0.16) 0%, rgba(251, 191, 36, 0.06) 28%, transparent 62%)`,
                  }}
                />

                {/* Subtle Ambient Energy Glows */}
                <div className="pointer-events-none absolute -top-20 -start-20 h-56 w-56 rounded-full bg-[#00E5FF]/15 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-24 -end-16 h-56 w-56 rounded-full bg-[#FBBF24]/12 blur-3xl" />

                {/* Card Content Stack */}
                <div className="relative z-10 p-4 sm:p-6 space-y-4">
                  {/* Card Top Bar: Branding, DNA CARD badge, Emblem & Certificate */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-white/10">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <KryptonDnaEmblem className="w-7 h-7 sm:w-8 sm:h-8 shrink-0" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display text-xs sm:text-sm font-black tracking-wider text-[#F8FAFC]">
                            KRYPTON FF
                          </span>
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-mono-tabular font-bold tracking-wider border ${
                              isPubg
                                ? 'border-[#FBBF24]/45 bg-[#FBBF24]/15 text-[#FBBF24]'
                                : 'border-[#00E5FF]/45 bg-[#00E5FF]/15 text-[#00E5FF]'
                            }`}
                          >
                            DNA CARD
                          </span>
                        </div>
                        <div className="text-[10px] font-mono-tabular text-[#94A3B8] tracking-widest uppercase truncate">
                          {isPubg ? 'PUBG MOBILE DIVISION' : 'FREE FIRE ELITE DIVISION'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#080B16]/85 px-3 py-1.5 backdrop-blur-md">
                      <ShieldCheck
                        className={`h-3.5 w-3.5 shrink-0 ${
                          claimedCard ? 'text-[#00FF87]' : 'text-[#00E5FF]'
                        }`}
                      />
                      <div className="text-start">
                        <div className="text-[9px] font-mono-tabular uppercase tracking-wider text-[#94A3B8]">
                          {claimedCard ? copy.verifiedTag : copy.previewTag}
                        </div>
                        <div
                          data-allow-copy="true"
                          className="allow-copy text-[11px] font-mono-tabular font-bold text-[#F8FAFC] select-text"
                        >
                          {certificateCode}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Hero Player Showcase */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-stretch">
                    {/* Player Portrait + Nickname + UID + Server */}
                    <div className="md:col-span-8 rounded-2xl border border-white/12 bg-[#0E1326]/75 backdrop-blur-md p-3.5 sm:p-4 flex flex-col sm:flex-row items-center sm:items-stretch gap-4">
                      <div className="relative shrink-0">
                        <div
                          className={`p-[2px] rounded-2xl bg-gradient-to-br ${
                            isPubg
                              ? 'from-[#FBBF24] via-[#E2E8F0] to-[#00E5FF]'
                              : 'from-[#00E5FF] via-[#E2E8F0] to-[#FBBF24]'
                          }`}
                        >
                          <div className="h-24 w-24 sm:h-28 sm:w-28 overflow-hidden rounded-[14px] bg-[#080B16] flex items-center justify-center">
                            {portraitUrl ? (
                              <img
                                src={portraitUrl}
                                alt={profile.nickname || uid}
                                width={112}
                                height={112}
                                decoding="async"
                                draggable={false}
                                data-protect-media="true"
                                referrerPolicy="no-referrer"
                                onError={() => setAvatarBroken(true)}
                                className="krypton-protect-media h-full w-full object-cover"
                              />
                            ) : (
                              <KryptonDnaEmblem className="w-12 h-12 opacity-90" />
                            )}
                          </div>
                        </div>
                        {typeof profile.level === 'number' && (
                          <div className="absolute -bottom-2 inset-x-2 rounded-md border border-[#00E5FF]/50 bg-[#080B16] px-2 py-0.5 text-center font-mono-tabular text-[10px] font-extrabold text-[#00E5FF] shadow-md">
                            LV.{profile.level}
                          </div>
                        )}
                      </div>

                      <div className="flex-1 min-w-0 flex flex-col justify-between text-center sm:text-start space-y-2">
                        <div>
                          <div className="text-[10px] font-mono-tabular uppercase tracking-widest text-[#94A3B8]">
                            {isPubg ? 'PUBG OPERATOR' : 'FREE FIRE SURVIVOR'}
                          </div>
                          <h4 className="font-display text-xl sm:text-2xl font-black text-white truncate mt-0.5">
                            {profile.nickname || `Player_${uid}`}
                          </h4>
                          <div className="mt-1 flex flex-wrap items-center justify-center sm:justify-start gap-2 font-mono-tabular text-xs">
                            <span
                              data-allow-copy="true"
                              className="allow-copy rounded-md border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-2.5 py-0.5 font-bold text-[#00E5FF] select-text"
                            >
                              UID {uid}
                            </span>
                            <span className="rounded-md border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[#E2E8F0]">
                              {copy.regionLabel}: {regionText}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 text-[11px] font-mono-tabular">
                          {ffProfile?.characterName && (
                            <span className="rounded-md border border-[#FBBF24]/30 bg-[#FBBF24]/10 px-2 py-0.5 text-[#FBBF24]">
                              {ffProfile.characterName}
                            </span>
                          )}
                          {ffProfile && (
                            <span
                              className={`rounded-md border px-2 py-0.5 font-bold ${
                                ffProfile.banStatus === 'Banned'
                                  ? 'border-rose-400/40 bg-rose-500/15 text-rose-300'
                                  : 'border-[#00FF87]/35 bg-[#00FF87]/10 text-[#00FF87]'
                              }`}
                            >
                              {ffProfile.banStatus === 'Banned'
                                ? copy.statusBanned
                                : ffProfile.banStatus === 'Clean'
                                ? copy.statusClean
                                : copy.statusUnknown}
                            </span>
                          )}
                          {pubgProfile?.rank && (
                            <span className="rounded-md border border-[#FBBF24]/35 bg-[#FBBF24]/12 px-2 py-0.5 font-bold text-[#FBBF24]">
                              {copy.tierLabel}: {pubgProfile.rank}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Level & Likes / Tier Highlight Box */}
                    <div className="md:col-span-4 rounded-2xl border border-[#FBBF24]/25 bg-[#0E1326]/75 backdrop-blur-md p-3.5 sm:p-4 flex flex-col justify-between gap-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono-tabular uppercase tracking-widest text-[#94A3B8]">
                          {copy.levelLabel}
                        </span>
                        <Trophy className="h-4 w-4 text-[#FBBF24]" />
                      </div>
                      <div className="font-mono-tabular text-3xl sm:text-4xl font-black text-[#F8FAFC]">
                        {typeof profile.level === 'number' ? `LV. ${profile.level}` : 'LV. --'}
                      </div>
                      {ffProfile ? (
                        <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#080B16]/75 px-3 py-2 text-xs">
                          <span className="inline-flex items-center gap-1.5 text-[#94A3B8]">
                            <Heart className="h-3.5 w-3.5 text-rose-400 fill-rose-400/80" />
                            <span>{copy.likesLabel}</span>
                          </span>
                          <span className="font-mono-tabular font-bold text-[#F8FAFC]">
                            {typeof ffProfile.likes === 'number'
                              ? ffProfile.likes.toLocaleString('en-US')
                              : '--'}
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#080B16]/75 px-3 py-2 text-xs">
                          <span className="text-[#94A3B8]">{copy.tierLabel}</span>
                          <span className="font-mono-tabular font-bold text-[#FBBF24] truncate">
                            {pubgProfile?.rank || copy.unranked}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Stats Matrix */}
                  {ffProfile ? (
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                      <div className="rounded-xl border border-white/12 bg-[#0E1326]/80 p-3 backdrop-blur-sm">
                        <div className="h-0.5 w-8 bg-[#00E5FF] mb-2" />
                        <div className="text-[10px] font-mono-tabular uppercase tracking-wider text-[#94A3B8]">
                          {copy.brRankLabel}
                        </div>
                        <div className="mt-1 font-display text-sm sm:text-base font-bold text-white truncate">
                          {ffProfile.brRank || copy.unranked}
                        </div>
                        <div className="mt-0.5 text-[11px] font-mono-tabular text-[#00E5FF] truncate">
                          {typeof ffProfile.brPoints === 'number'
                            ? `${ffProfile.brPoints.toLocaleString('en-US')} PTS`
                            : 'Battle Royale'}
                        </div>
                      </div>

                      <div className="rounded-xl border border-white/12 bg-[#0E1326]/80 p-3 backdrop-blur-sm">
                        <div className="h-0.5 w-8 bg-[#FBBF24] mb-2" />
                        <div className="text-[10px] font-mono-tabular uppercase tracking-wider text-[#94A3B8]">
                          {copy.csRankLabel}
                        </div>
                        <div className="mt-1 font-display text-sm sm:text-base font-bold text-white truncate">
                          {ffProfile.csRank || copy.unranked}
                        </div>
                        <div className="mt-0.5 text-[11px] font-mono-tabular text-[#FBBF24] truncate">
                          {typeof ffProfile.csStars === 'number'
                            ? `${ffProfile.csStars} ${copy.starsSuffix}`
                            : 'Clash Squad'}
                        </div>
                      </div>

                      <div className="rounded-xl border border-white/12 bg-[#0E1326]/80 p-3 backdrop-blur-sm">
                        <div className="h-0.5 w-8 bg-[#E2E8F0] mb-2" />
                        <div className="text-[10px] font-mono-tabular uppercase tracking-wider text-[#94A3B8] flex items-center gap-1">
                          <Users className="h-3 w-3" />
                          <span>{copy.guildLabel}</span>
                        </div>
                        <div className="mt-1 font-display text-sm sm:text-base font-bold text-white truncate">
                          {ffProfile.guildName || copy.independentGuild}
                        </div>
                        <div className="mt-0.5 text-[11px] font-mono-tabular text-[#94A3B8] truncate">
                          {ffProfile.guildLevel ? `Lv.${ffProfile.guildLevel}` : '—'}
                        </div>
                      </div>

                      <div className="rounded-xl border border-white/12 bg-[#0E1326]/80 p-3 backdrop-blur-sm">
                        <div className="h-0.5 w-8 bg-[#00E5FF] mb-2" />
                        <div className="text-[10px] font-mono-tabular uppercase tracking-wider text-[#94A3B8] flex items-center gap-1">
                          <Swords className="h-3 w-3" />
                          <span>{copy.creditScoreLabel}</span>
                        </div>
                        <div className="mt-1 font-display text-sm sm:text-base font-bold text-white truncate">
                          {typeof ffProfile.creditScore === 'number'
                            ? ffProfile.creditScore
                            : typeof ffProfile.booyahPassBadges === 'number'
                            ? `${ffProfile.booyahPassBadges}`
                            : '—'}
                        </div>
                        <div className="mt-0.5 text-[11px] font-mono-tabular text-[#00E5FF] truncate">
                          {typeof ffProfile.creditScore === 'number'
                            ? 'Honor'
                            : typeof ffProfile.booyahPassBadges === 'number'
                            ? 'Booyah Pass'
                            : '—'}
                        </div>
                      </div>
                    </div>
                  ) : pubgProfile ? (
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                      <div className="rounded-xl border border-white/12 bg-[#0E1326]/80 p-3 backdrop-blur-sm">
                        <div className="h-0.5 w-8 bg-[#FBBF24] mb-2" />
                        <div className="text-[10px] font-mono-tabular uppercase tracking-wider text-[#94A3B8]">
                          {copy.rankingPtsLabel}
                        </div>
                        <div className="mt-1 font-mono-tabular text-base sm:text-lg font-bold text-white truncate">
                          {typeof pubgProfile.rankingPoints === 'number'
                            ? pubgProfile.rankingPoints.toLocaleString('en-US')
                            : '--'}
                        </div>
                        <div className="mt-0.5 text-[11px] font-mono-tabular text-[#FBBF24] truncate">
                          {pubgProfile.rank || copy.unranked}
                        </div>
                      </div>

                      <div className="rounded-xl border border-white/12 bg-[#0E1326]/80 p-3 backdrop-blur-sm">
                        <div className="h-0.5 w-8 bg-[#00E5FF] mb-2" />
                        <div className="text-[10px] font-mono-tabular uppercase tracking-wider text-[#94A3B8]">
                          {copy.kdRatioLabel}
                        </div>
                        <div className="mt-1 font-mono-tabular text-base sm:text-lg font-bold text-white truncate">
                          {typeof (pubgProfile.statistics?.kdRatio ?? pubgProfile.statistics?.kd) === 'number'
                            ? Number(pubgProfile.statistics?.kdRatio ?? pubgProfile.statistics?.kd).toFixed(2)
                            : '--'}
                        </div>
                        <div className="mt-0.5 text-[11px] font-mono-tabular text-[#00E5FF] truncate">
                          {typeof pubgProfile.statistics?.winRate === 'number'
                            ? `${copy.winRatePrefix}: ${pubgProfile.statistics.winRate}%`
                            : typeof pubgProfile.statistics?.wins === 'number'
                            ? `${copy.winsPrefix}: ${pubgProfile.statistics.wins}`
                            : '—'}
                        </div>
                      </div>

                      <div className="rounded-xl border border-white/12 bg-[#0E1326]/80 p-3 backdrop-blur-sm">
                        <div className="h-0.5 w-8 bg-[#E2E8F0] mb-2" />
                        <div className="text-[10px] font-mono-tabular uppercase tracking-wider text-[#94A3B8]">
                          {copy.matchesLabel}
                        </div>
                        <div className="mt-1 font-mono-tabular text-base sm:text-lg font-bold text-white truncate">
                          {typeof pubgProfile.statistics?.matches === 'number'
                            ? pubgProfile.statistics.matches.toLocaleString('en-US')
                            : '--'}
                        </div>
                        <div className="mt-0.5 text-[11px] font-mono-tabular text-[#94A3B8] truncate">
                          {typeof (pubgProfile.statistics?.avgDamage ?? pubgProfile.statistics?.damageAvg) === 'number'
                            ? `${copy.avgDmgPrefix}: ${Math.round(Number(pubgProfile.statistics?.avgDamage ?? pubgProfile.statistics?.damageAvg))}`
                            : typeof pubgProfile.statistics?.kills === 'number'
                            ? `${copy.killsPrefix}: ${pubgProfile.statistics.kills}`
                            : '—'}
                        </div>
                      </div>

                      <div className="rounded-xl border border-white/12 bg-[#0E1326]/80 p-3 backdrop-blur-sm">
                        <div className="h-0.5 w-8 bg-[#FBBF24] mb-2" />
                        <div className="text-[10px] font-mono-tabular uppercase tracking-wider text-[#94A3B8]">
                          {copy.clanLabel}
                        </div>
                        <div className="mt-1 font-display text-sm sm:text-base font-bold text-white truncate">
                          {pubgProfile.clan?.name || copy.noClan}
                        </div>
                        <div className="mt-0.5 text-[11px] font-mono-tabular text-[#FBBF24] truncate">
                          {pubgProfile.clan?.tag
                            ? `[${pubgProfile.clan.tag}] Lv.${pubgProfile.clan.level ?? '-'}`
                            : '—'}
                        </div>
                      </div>
                    </div>
                  ) : null}

                  {/* Real Equipped Outfits / Collection (Free Fire) */}
                  {ffProfile && (
                    <div className="rounded-2xl border border-[#00E5FF]/20 bg-[#080B16]/85 p-3 sm:p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono-tabular font-bold uppercase tracking-wider text-[#00E5FF]">
                          {copy.loadoutTitle}
                        </span>
                        {equippedItems.length > 0 && (
                          <span className="text-[10px] font-mono-tabular text-[#94A3B8]">
                            {equippedItems.length}
                          </span>
                        )}
                      </div>
                      {equippedItems.length > 0 ? (
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                          {equippedItems.map((item, idx) => (
                            <div
                              key={`${item.id}-${idx}`}
                              className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#0E1326]/90 p-2 min-w-0"
                            >
                              {item.imageUrl ? (
                                <img
                                  src={item.imageUrl}
                                  alt={item.name || item.category}
                                  draggable={false}
                                  data-protect-media="true"
                                  referrerPolicy="no-referrer"
                                  className="krypton-protect-media h-9 w-9 rounded-lg object-cover bg-[#080B16] shrink-0"
                                />
                              ) : (
                                <div className="h-9 w-9 rounded-lg bg-[#080B16] border border-white/10 flex items-center justify-center shrink-0">
                                  <Dna className="h-4 w-4 text-[#00E5FF]" />
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="text-[11px] font-semibold text-[#F8FAFC] truncate">
                                  {item.name || item.category}
                                </div>
                                <div className="text-[9px] font-mono-tabular text-[#94A3B8] truncate">
                                  {item.rarity || item.category}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[11px] text-[#94A3B8]">{copy.noLoadoutText}</p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs sm:text-sm text-emerald-200">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Action Footer */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div className="flex items-start gap-2 text-xs text-[#94A3B8]">
              <Sparkles className="w-4 h-4 text-[#00E5FF] shrink-0 mt-0.5" />
              <span>{user ? copy.freeNote : copy.signInHint}</span>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 w-full sm:w-auto shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-white/10 bg-white/[0.03] text-xs sm:text-sm font-semibold text-[#CBD5E1] hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
              >
                {copy.closeBtn}
              </button>
              <button
                type="button"
                onClick={() => void handleGenerateCard()}
                disabled={submitting || downloading || !dnaEnabled}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 sm:px-6 py-2.5 rounded-xl bg-[#00E5FF] hover:brightness-110 disabled:opacity-50 text-[#060913] font-extrabold text-xs sm:text-sm transition-all cursor-pointer"
              >
                {submitting || downloading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : claimedCard ? (
                  <Download className="w-4 h-4" />
                ) : (
                  <Dna className="w-4 h-4" />
                )}
                <span>
                  {submitting
                    ? copy.generatingBtn
                    : claimedCard
                    ? copy.downloadHdBtn
                    : copy.generateBtn}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
