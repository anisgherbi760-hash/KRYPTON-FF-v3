import crypto from 'crypto';
import type { DnaCardRecord, GameType } from '../src/types/krypton.ts';
import { getDb, saveDb } from './store.ts';
import {
  createDnaCardInSupabase,
  findDnaCardByIdempotencyInSupabase,
  isSupabaseConfigured,
  listDnaCardsInSupabase,
} from './supabase.ts';

function generateCertificateCode(): string {
  return `DNA-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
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
  idempotencyKey: string;
  profileSnapshot?: Record<string, unknown>;
}): Promise<{
  ok: boolean;
  status?: number;
  error?: string;
  idempotentReplay?: boolean;
  card?: DnaCardRecord;
}> {
  const cleanKey = params.idempotencyKey.trim();
  if (!cleanKey) {
    return {
      ok: false,
      status: 400,
      error: 'مفتاح الطلب المرجعي (idempotencyKey) مطلوب.',
    };
  }

  if (isSupabaseConfigured()) {
    const existing = await findDnaCardByIdempotencyInSupabase(cleanKey);
    if (existing) {
      return {
        ok: true,
        idempotentReplay: true,
        card: existing,
      };
    }
  } else {
    const db = getDb();
    const existing = db.dnaCards.find((c) => c.idempotencyKey === cleanKey);
    if (existing) {
      return {
        ok: true,
        idempotentReplay: true,
        card: existing,
      };
    }
  }

  const card: DnaCardRecord = {
    id: crypto.randomUUID(),
    certificateCode: generateCertificateCode(),
    userId: params.userId,
    userEmail: params.userEmail,
    game: params.game,
    uid: params.uid.trim(),
    nickname: params.nickname.trim(),
    region: params.region.trim(),
    level: params.level ?? null,
    rank: params.rank ?? null,
    guildOrClan: params.guildOrClan ?? null,
    idempotencyKey: cleanKey,
    profileSnapshot: params.profileSnapshot,
    createdAt: new Date().toISOString(),
  };

  if (isSupabaseConfigured()) {
    const saved = await createDnaCardInSupabase(card);
    if (!saved.ok) {
      return {
        ok: false,
        status: 500,
        error: saved.error || 'تعذّر حفظ بطاقة KRYPTON DNA.',
      };
    }
  } else {
    const db = getDb();
    db.dnaCards.unshift(card);
    if (db.dnaCards.length > 2000) db.dnaCards.length = 2000;
    saveDb();
  }

  return {
    ok: true,
    idempotentReplay: false,
    card,
  };
}

export async function getUserDnaCards(userId: string): Promise<DnaCardRecord[]> {
  if (isSupabaseConfigured()) {
    return listDnaCardsInSupabase({ userId, limit: 100 });
  }
  const db = getDb();
  return db.dnaCards.filter((c) => c.userId === userId).slice(0, 100);
}
