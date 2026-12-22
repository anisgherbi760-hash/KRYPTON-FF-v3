import crypto from 'crypto';
import type {
  DnaCardRecord,
  GameType,
  PointTransaction,
  PointTransactionType,
  ReferralRecord,
  ReferralSummary,
  UserNotification,
} from '../src/types/krypton.ts';
import {
  generateDeterministicReferralCode,
  getDb,
  saveDb,
  type StoredUserRecord,
} from './store.ts';
import {
  applyPointTransactionInSupabase,
  createDnaCardInSupabase,
  findDnaCardByIdempotencyInSupabase,
  findUserByReferralCodeInSupabase,
  isSupabaseConfigured,
  listDnaCardsInSupabase,
  listPointTransactionsInSupabase,
  listReferralsInSupabase,
  lookupUserByIdInSupabase,
  persistNotificationToSupabase,
  redeemReferralInSupabase,
} from './supabase.ts';

// Per-user async mutex queue for atomic local-JSON mutations (prevents race conditions)
const userLockChains = new Map<string, Promise<void>>();

async function withUserLock<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  const previous = userLockChains.get(userId) || Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  userLockChains.set(
    userId,
    previous.then(() => current, () => current)
  );
  await previous.catch(() => {});
  try {
    return await fn();
  } finally {
    release();
    if (userLockChains.get(userId) === current) {
      userLockChains.delete(userId);
    }
  }
}

export async function applyPointTransaction(params: {
  userId: string;
  game: GameType;
  amount: number;
  type: PointTransactionType;
  description: string;
  referenceId?: string | null;
  idempotencyKey?: string;
  createdBy?: string | null;
}): Promise<{
  ok: boolean;
  error?: string;
  status?: number;
  idempotentReplay?: boolean;
  transaction?: PointTransaction;
  ffPoints: number;
  pubgPoints: number;
}> {
  const game: GameType = params.game === 'pubg' ? 'pubg' : 'freefire';
  const amount = Math.round(params.amount);
  const idempotencyKey =
    params.idempotencyKey?.trim() || `tx:${crypto.randomUUID()}`;

  if (!Number.isFinite(amount) || amount === 0) {
    return {
      ok: false,
      status: 400,
      error: 'قيمة النقاط غير صالحة.',
      ffPoints: 0,
      pubgPoints: 0,
    };
  }

  if (isSupabaseConfigured()) {
    const res = await applyPointTransactionInSupabase({
      userId: params.userId,
      game,
      amount,
      type: params.type,
      description: params.description,
      referenceId: params.referenceId ?? null,
      idempotencyKey,
      createdBy: params.createdBy ?? null,
    });
    if (!res.ok) {
      const code = res.error || 'TRANSACTION_FAILED';
      const status =
        code === 'INSUFFICIENT_POINTS'
          ? 400
          : code === 'USER_NOT_FOUND'
          ? 404
          : 400;
      return {
        ok: false,
        status,
        error:
          code === 'INSUFFICIENT_POINTS'
            ? game === 'pubg'
              ? 'رصيد نقاط PUBG غير كافٍ لإتمام هذه العملية.'
              : 'رصيد نقاط Free Fire غير كافٍ لإتمام هذه العملية.'
            : res.error || 'تعذّر تنفيذ معاملة النقاط.',
        ffPoints: res.ffPoints ?? 0,
        pubgPoints: res.pubgPoints ?? 0,
      };
    }
    return {
      ok: true,
      idempotentReplay: res.idempotentReplay,
      ffPoints: res.ffPoints ?? 0,
      pubgPoints: res.pubgPoints ?? 0,
    };
  }

  return withUserLock(params.userId, async () => {
    const db = getDb();
    const user = db.users.find((u) => u.id === params.userId);
    if (!user) {
      return {
        ok: false,
        status: 404,
        error: 'المستخدم غير موجود.',
        ffPoints: 0,
        pubgPoints: 0,
      };
    }

    const existing = db.pointTransactions.find(
      (t) => t.idempotencyKey === idempotencyKey
    );
    if (existing) {
      return {
        ok: true,
        idempotentReplay: true,
        transaction: existing,
        ffPoints: user.ffPoints,
        pubgPoints: user.pubgPoints,
      };
    }

    const currentBalance = game === 'pubg' ? user.pubgPoints : user.ffPoints;
    const nextBalance = currentBalance + amount;
    if (nextBalance < 0) {
      return {
        ok: false,
        status: 400,
        error:
          game === 'pubg'
            ? 'رصيد نقاط PUBG غير كافٍ لإتمام هذه العملية.'
            : 'رصيد نقاط Free Fire غير كافٍ لإتمام هذه العملية.',
        ffPoints: user.ffPoints,
        pubgPoints: user.pubgPoints,
      };
    }

    if (game === 'pubg') {
      user.pubgPoints = nextBalance;
    } else {
      user.ffPoints = nextBalance;
    }

    const tx: PointTransaction = {
      id: crypto.randomUUID(),
      userId: user.id,
      userEmail: user.email,
      game,
      amount,
      balanceAfter: nextBalance,
      type: params.type,
      description: params.description,
      referenceId: params.referenceId ?? null,
      idempotencyKey,
      createdBy: params.createdBy ?? null,
      createdAt: new Date().toISOString(),
    };
    db.pointTransactions.unshift(tx);
    if (db.pointTransactions.length > 5000) {
      db.pointTransactions.length = 5000;
    }
    saveDb();

    return {
      ok: true,
      idempotentReplay: false,
      transaction: tx,
      ffPoints: user.ffPoints,
      pubgPoints: user.pubgPoints,
    };
  });
}

export async function redeemReferralCode(params: {
  userId: string;
  referralCode: string;
  gameContext: GameType;
  bonusPoints: number;
}): Promise<{
  ok: boolean;
  status?: number;
  error?: string;
  game: GameType;
  bonusPoints: number;
  ffPoints: number;
  pubgPoints: number;
  referrerUserId?: string;
}> {
  const code = params.referralCode.trim().toUpperCase();
  const game: GameType = params.gameContext === 'pubg' ? 'pubg' : 'freefire';
  const bonusPoints = Math.max(1, Math.round(params.bonusPoints || 10));

  if (!code || code.length < 4 || code.length > 32) {
    return {
      ok: false,
      status: 400,
      error: 'رمز الإحالة غير صالح.',
      game,
      bonusPoints: 0,
      ffPoints: 0,
      pubgPoints: 0,
    };
  }

  if (isSupabaseConfigured()) {
    const res = await redeemReferralInSupabase({
      referredUserId: params.userId,
      referralCode: code,
      gameContext: game,
      bonusPoints,
    });
    if (!res.ok) {
      const errMap: Record<string, { status: number; msg: string }> = {
        ALREADY_REFERRED: {
          status: 409,
          msg: 'تم تفعيل مكافأة الإحالة مسبقاً على هذا الحساب (مرة واحدة لكل حساب).',
        },
        REFERRAL_CODE_NOT_FOUND: {
          status: 404,
          msg: 'رمز الإحالة غير موجود.',
        },
        SELF_REFERRAL_BLOCKED: {
          status: 400,
          msg: 'لا يمكنك استخدام رمز الإحالة الخاص بك.',
        },
        USER_NOT_FOUND: { status: 404, msg: 'الحساب غير موجود.' },
      };
      const mapped = errMap[res.error || ''] || {
        status: 400,
        msg: res.error || 'تعذّر تفعيل رمز الإحالة.',
      };
      return {
        ok: false,
        status: mapped.status,
        error: mapped.msg,
        game,
        bonusPoints: 0,
        ffPoints: 0,
        pubgPoints: 0,
      };
    }

    const notif: UserNotification = {
      id: crypto.randomUUID(),
      userId: params.userId,
      type: 'referral_bonus',
      title: `تمت إضافة +${bonusPoints} نقطة (${game === 'pubg' ? 'PUBG' : 'Free Fire'})`,
      body: `تم تفعيل رمز الإحالة ${code} بنجاح وإضافة +${bonusPoints} نقطة إلى محفظة ${game === 'pubg' ? 'PUBG' : 'Free Fire'}.`,
      game,
      read: false,
      createdAt: new Date().toISOString(),
    };
    await persistNotificationToSupabase(notif).catch(() => {});

    return {
      ok: true,
      game,
      bonusPoints: res.bonusPoints ?? bonusPoints,
      ffPoints: res.ffPoints ?? 0,
      pubgPoints: res.pubgPoints ?? 0,
      referrerUserId: res.referrerUserId,
    };
  }

  return withUserLock(params.userId, async () => {
    const db = getDb();
    const referred = db.users.find((u) => u.id === params.userId);
    if (!referred) {
      return {
        ok: false,
        status: 404,
        error: 'الحساب غير موجود.',
        game,
        bonusPoints: 0,
        ffPoints: 0,
        pubgPoints: 0,
      };
    }

    if (
      referred.referredByUserId ||
      db.referrals.some((r) => r.referredUserId === referred.id)
    ) {
      return {
        ok: false,
        status: 409,
        error: 'تم تفعيل مكافأة الإحالة مسبقاً على هذا الحساب (مرة واحدة لكل حساب).',
        game,
        bonusPoints: 0,
        ffPoints: referred.ffPoints,
        pubgPoints: referred.pubgPoints,
      };
    }

    const referrer = db.users.find(
      (u) => (u.referralCode || '').trim().toUpperCase() === code
    );
    if (!referrer) {
      return {
        ok: false,
        status: 404,
        error: 'رمز الإحالة غير موجود.',
        game,
        bonusPoints: 0,
        ffPoints: referred.ffPoints,
        pubgPoints: referred.pubgPoints,
      };
    }

    if (referrer.id === referred.id) {
      return {
        ok: false,
        status: 400,
        error: 'لا يمكنك استخدام رمز الإحالة الخاص بك.',
        game,
        bonusPoints: 0,
        ffPoints: referred.ffPoints,
        pubgPoints: referred.pubgPoints,
      };
    }

    const now = new Date().toISOString();
    const referralId = crypto.randomUUID();
    if (game === 'pubg') {
      referred.pubgPoints += bonusPoints;
    } else {
      referred.ffPoints += bonusPoints;
    }
    referred.referredByUserId = referrer.id;
    referred.referralContext = game;
    referred.referralRedeemedAt = now;

    const nextBal = game === 'pubg' ? referred.pubgPoints : referred.ffPoints;

    const refRecord: ReferralRecord = {
      id: referralId,
      referrerUserId: referrer.id,
      referrerEmail: referrer.email,
      referredUserId: referred.id,
      referredEmail: referred.email,
      referredName: referred.fullName || referred.username,
      referralCode: referrer.referralCode,
      gameContext: game,
      bonusPoints,
      createdAt: now,
    };
    db.referrals.unshift(refRecord);

    const tx: PointTransaction = {
      id: crypto.randomUUID(),
      userId: referred.id,
      userEmail: referred.email,
      game,
      amount: bonusPoints,
      balanceAfter: nextBal,
      type: 'referral_bonus',
      description: `مكافأة إحالة (${referrer.referralCode})`,
      referenceId: referralId,
      idempotencyKey: `referral:${referred.id}`,
      createdBy: referrer.email,
      createdAt: now,
    };
    db.pointTransactions.unshift(tx);

    db.notifications.unshift({
      id: crypto.randomUUID(),
      userId: referred.id,
      type: 'referral_bonus',
      title: `تمت إضافة +${bonusPoints} نقطة (${game === 'pubg' ? 'PUBG' : 'Free Fire'})`,
      body: `تم تفعيل رمز الإحالة ${referrer.referralCode} بنجاح وإضافة +${bonusPoints} نقطة.`,
      game,
      read: false,
      createdAt: now,
    });

    saveDb();

    return {
      ok: true,
      game,
      bonusPoints,
      ffPoints: referred.ffPoints,
      pubgPoints: referred.pubgPoints,
      referrerUserId: referrer.id,
    };
  });
}

export async function claimDnaCard(params: {
  userId: string;
  userEmail: string;
  game: GameType;
  uid: string;
  nickname: string;
  region: string;
  level?: number | null;
  rank?: string | null;
  guildOrClan?: string | null;
  pointsCost: number;
  idempotencyKey: string;
  profileSnapshot?: Record<string, unknown>;
}): Promise<{
  ok: boolean;
  status?: number;
  error?: string;
  idempotentReplay?: boolean;
  card?: DnaCardRecord;
  ffPoints: number;
  pubgPoints: number;
}> {
  const game: GameType = params.game === 'pubg' ? 'pubg' : 'freefire';
  const pointsCost = Math.max(0, Math.round(params.pointsCost));
  const idempotencyKey = params.idempotencyKey.trim();

  if (!idempotencyKey || idempotencyKey.length < 8) {
    return {
      ok: false,
      status: 400,
      error: 'مفتاح منع التكرار (idempotencyKey) مفقود.',
      ffPoints: 0,
      pubgPoints: 0,
    };
  }

  // 1. Check idempotent replay first — never double-charge on retries or same card claim
  if (isSupabaseConfigured()) {
    const existing = await findDnaCardByIdempotencyInSupabase(idempotencyKey);
    if (existing) {
      const lookup = await lookupUserByIdInSupabase(params.userId);
      const u = lookup.ok ? lookup.user : null;
      return {
        ok: true,
        idempotentReplay: true,
        card: existing,
        ffPoints: u?.ffPoints ?? 0,
        pubgPoints: u?.pubgPoints ?? 0,
      };
    }
  } else {
    const db = getDb();
    const existing = db.dnaCards.find((c) => c.idempotencyKey === idempotencyKey);
    if (existing) {
      const u = db.users.find((x) => x.id === params.userId);
      return {
        ok: true,
        idempotentReplay: true,
        card: existing,
        ffPoints: u?.ffPoints ?? 0,
        pubgPoints: u?.pubgPoints ?? 0,
      };
    }
  }

  const cardId = crypto.randomUUID();
  const certPrefix = game === 'pubg' ? 'DNA-PUBG' : 'DNA-FF';
  const certificateCode = `${certPrefix}-${crypto
    .randomBytes(3)
    .toString('hex')
    .toUpperCase()}`;

  let ffPoints = 0;
  let pubgPoints = 0;

  if (pointsCost > 0) {
    const txRes = await applyPointTransaction({
      userId: params.userId,
      game,
      amount: -pointsCost,
      type: 'dna_generation',
      description: `توليد بطاقة KRYPTON DNA (${game === 'pubg' ? 'PUBG' : 'Free Fire'} UID: ${params.uid})`,
      referenceId: certificateCode,
      idempotencyKey: `dna:${params.userId}:${idempotencyKey}`,
      createdBy: params.userEmail,
    });
    if (!txRes.ok) {
      return {
        ok: false,
        status: txRes.status ?? 400,
        error: txRes.error,
        ffPoints: txRes.ffPoints,
        pubgPoints: txRes.pubgPoints,
      };
    }
    ffPoints = txRes.ffPoints;
    pubgPoints = txRes.pubgPoints;
  } else if (isSupabaseConfigured()) {
    const lookup = await lookupUserByIdInSupabase(params.userId);
    ffPoints = lookup.ok && lookup.user ? lookup.user.ffPoints : 0;
    pubgPoints = lookup.ok && lookup.user ? lookup.user.pubgPoints : 0;
  } else {
    const u = getDb().users.find((x) => x.id === params.userId);
    ffPoints = u?.ffPoints ?? 0;
    pubgPoints = u?.pubgPoints ?? 0;
  }

  const card: DnaCardRecord = {
    id: cardId,
    certificateCode,
    userId: params.userId,
    userEmail: params.userEmail,
    game,
    uid: params.uid,
    nickname: params.nickname,
    region: params.region,
    level: params.level ?? null,
    rank: params.rank ?? null,
    guildOrClan: params.guildOrClan ?? null,
    pointsCost,
    idempotencyKey,
    profileSnapshot: params.profileSnapshot,
    createdAt: new Date().toISOString(),
  };

  if (isSupabaseConfigured()) {
    await createDnaCardInSupabase(card).catch(() => {});
  } else {
    const db = getDb();
    db.dnaCards.unshift(card);
    if (db.dnaCards.length > 3000) {
      db.dnaCards.length = 3000;
    }
    saveDb();
  }

  return {
    ok: true,
    idempotentReplay: false,
    card,
    ffPoints,
    pubgPoints,
  };
}

export async function getUserReferralSummary(
  userId: string,
  referralBonusPoints: number,
  knownUser?: StoredUserRecord | null
): Promise<ReferralSummary> {
  if (isSupabaseConfigured()) {
    const [u, refs] = await Promise.all([
      knownUser !== undefined
        ? Promise.resolve(knownUser)
        : lookupUserByIdInSupabase(userId).then((r) => (r.ok ? r.user : null)),
      listReferralsInSupabase({ referrerUserId: userId, limit: 100 }),
    ]);
    return {
      referralCode:
        u?.referralCode || generateDeterministicReferralCode(userId),
      referredByUserId: u?.referredByUserId ?? null,
      referralContext: u?.referralContext ?? null,
      referralRedeemedAt: u?.referralRedeemedAt ?? null,
      invitedCount: refs.length,
      totalBonusReceived: u?.referredByUserId ? referralBonusPoints : 0,
      referralBonusPoints,
      recentReferrals: refs.slice(0, 30),
    };
  }

  const db = getDb();
  const u = db.users.find((x) => x.id === userId);
  const refs = db.referrals.filter((r) => r.referrerUserId === userId);
  return {
    referralCode:
      u?.referralCode || generateDeterministicReferralCode(userId),
    referredByUserId: u?.referredByUserId ?? null,
    referralContext: u?.referralContext ?? null,
    referralRedeemedAt: u?.referralRedeemedAt ?? null,
    invitedCount: refs.length,
    totalBonusReceived: u?.referredByUserId ? referralBonusPoints : 0,
    referralBonusPoints,
    recentReferrals: refs.slice(0, 30),
  };
}

export async function getUserTransactionsAndCards(userId: string): Promise<{
  transactions: PointTransaction[];
  dnaCards: DnaCardRecord[];
}> {
  if (isSupabaseConfigured()) {
    const [transactions, dnaCards] = await Promise.all([
      listPointTransactionsInSupabase({ userId, limit: 100 }),
      listDnaCardsInSupabase({ userId, limit: 100 }),
    ]);
    return { transactions, dnaCards };
  }
  const db = getDb();
  return {
    transactions: db.pointTransactions
      .filter((t) => t.userId === userId)
      .slice(0, 100),
    dnaCards: db.dnaCards.filter((c) => c.userId === userId).slice(0, 100),
  };
}

export async function validateReferralCodeExists(code: string): Promise<boolean> {
  const clean = code.trim().toUpperCase();
  if (!clean) return false;
  if (isSupabaseConfigured()) {
    const found = await findUserByReferralCodeInSupabase(clean);
    return Boolean(found);
  }
  return getDb().users.some(
    (u) => (u.referralCode || '').trim().toUpperCase() === clean
  );
}
