import fs from 'fs';
import os from 'os';
import path from 'path';
import type {
  AccountCheckLog,
  AiConversationRecord,
  AiSystemSettings,
  ApiProviderPublicConfig,
  Complaint,
  DiamondPackage,
  FreeFireProviderType,
  ServerRegion,
  TopUpOrder,
  UserNotification,
} from '../src/types/krypton.ts';

export interface StoredApiProviderConfig extends ApiProviderPublicConfig {
  apiKey: string | null;
}

export interface StoredUserRecord {
  id: string;
  username: string;
  email: string;
  phone: string;
  favoriteUid?: string;
  role: 'user';
  passwordHash: string;
  emailVerified: boolean;
  verificationToken: string | null;
  verificationExpiresAt: string | null;
  resetToken: string | null;
  resetExpiresAt: string | null;
  authProvider: 'local' | 'supabase' | 'google' | 'tiktok';
  createdAt: string;
}

export interface KryptonDatabase {
  adminPasswordHash: string | null;
  packages: DiamondPackage[];
  users: StoredUserRecord[];
  orders: TopUpOrder[];
  checkLogs: AccountCheckLog[];
  complaints: Complaint[];
  notifications: UserNotification[];
  aiConversations: AiConversationRecord[];
  aiSettings: AiSystemSettings;
  apiProvider: StoredApiProviderConfig;
}

function isProductionRuntime(): boolean {
  return Boolean(
    process.env.NODE_ENV === 'production' ||
      process.env.VERCEL ||
      process.env.NETLIFY
  );
}

function resolveDataDir(): string {
  const customDir = process.env.DATA_DIR?.trim();
  if (customDir) return path.resolve(customDir);
  if (
    process.env.VERCEL ||
    process.env.NETLIFY ||
    process.env.AWS_LAMBDA_FUNCTION_NAME
  ) {
    return path.resolve(os.tmpdir(), 'krypton-ff-data');
  }
  return path.resolve(process.cwd(), 'data');
}

const DATA_DIR = resolveDataDir();
const PROOFS_DIR = path.resolve(DATA_DIR, 'proofs');
const DB_FILE = path.resolve(DATA_DIR, 'krypton-db.json');

export const ALL_REGIONS: ServerRegion[] = ['ME', 'EU', 'BR', 'IND', 'SG', 'ID', 'TH'];

export const DEFAULT_PACKAGES: DiamondPackage[] = [
  {
    id: 'ff-100',
    name: '100 Diamonds',
    category: 'diamonds',
    diamonds: 100,
    bonusDiamonds: 0,
    priceDzd: 270,
    popular: true,
    deliveryEta: 'Manual Verification (5–15 min)',
    active: true,
  },
  {
    id: 'ff-310',
    name: '310 + 31 Diamonds',
    category: 'diamonds',
    diamonds: 310,
    bonusDiamonds: 31,
    priceDzd: 790,
    deliveryEta: 'Manual Verification (5–15 min)',
    active: true,
  },
  {
    id: 'ff-520',
    name: '520 + 52 Diamonds',
    category: 'diamonds',
    diamonds: 520,
    bonusDiamonds: 52,
    priceDzd: 1290,
    popular: true,
    deliveryEta: 'Manual Verification (5–15 min)',
    active: true,
  },
  {
    id: 'ff-1060',
    name: '1,060 + 106 Diamonds',
    category: 'diamonds',
    diamonds: 1060,
    bonusDiamonds: 106,
    priceDzd: 2490,
    deliveryEta: 'Manual Verification (5–20 min)',
    active: true,
  },
  {
    id: 'ff-2180',
    name: '2,180 + 218 Diamonds',
    category: 'diamonds',
    diamonds: 2180,
    bonusDiamonds: 218,
    priceDzd: 4890,
    deliveryEta: 'Manual Verification (5–20 min)',
    active: true,
  },
  {
    id: 'ff-5600',
    name: '5,600 + 560 Diamonds',
    category: 'diamonds',
    diamonds: 5600,
    bonusDiamonds: 560,
    priceDzd: 11900,
    deliveryEta: 'Manual Verification (10–30 min)',
    active: true,
  },
  {
    id: 'ff-weekly',
    name: 'Weekly Membership',
    category: 'membership',
    diamonds: 450,
    bonusDiamonds: 0,
    priceDzd: 430,
    deliveryEta: 'Manual Verification (5–15 min)',
    active: true,
  },
  {
    id: 'ff-monthly',
    name: 'Monthly Membership',
    category: 'membership',
    diamonds: 2600,
    bonusDiamonds: 0,
    priceDzd: 2050,
    deliveryEta: 'Manual Verification (5–20 min)',
    active: true,
  },
  {
    id: 'ff-booyah',
    name: 'Booyah Pass Card',
    category: 'pass',
    diamonds: 500,
    bonusDiamonds: 0,
    priceDzd: 1090,
    deliveryEta: 'Manual Verification (5–15 min)',
    active: true,
  },
];

export const DEFAULT_AI_SETTINGS: AiSystemSettings = {
  autoReplyEnabled: true,
  autoReplyTemplate:
    'مرحباً {name}، استلمنا شكواك حول "{title}" وتم تسجيلها برقم {code}.',
};

export function getEnvProviderConfig(): StoredApiProviderConfig {
  const envUrl = process.env.FREE_FIRE_API_URL?.trim() || '';
  const envKey = process.env.FREE_FIRE_API_KEY?.trim() || null;
  const envUa = process.env.FREE_FIRE_API_USER_AGENT?.trim() || 'KRYPTON-FF/1.0';

  let baseUrl = '';
  let providerType: FreeFireProviderType = 'gex';
  let name = 'Unconfigured';
  let enabled = false;

  if (envUrl) {
    try {
      const parsed = new URL(envUrl);
      if (parsed.protocol === 'https:') {
        const isGex = parsed.hostname.toLowerCase().includes('gex-ff-backend');
        if (isGex) {
          baseUrl = parsed.origin;
          providerType = 'gex';
          name = 'GEX FF API';
        } else {
          baseUrl = envUrl.replace(/\/+$/, '');
          providerType = 'custom';
          name = parsed.hostname;
        }
        enabled = true;
      }
    } catch {
      enabled = false;
    }
  }

  return {
    providerType,
    name,
    baseUrl,
    enabled,
    apiKey: envKey,
    hasApiKey: Boolean(envKey),
    userAgent: envUa,
    supportedRegions: [...ALL_REGIONS],
    timeoutMs: 8000,
    cacheTtlSeconds: 60,
    lastStatus: 'untested',
    lastError: null,
    lastTestedAt: null,
    capabilities: enabled && providerType === 'gex' ? ['playerInfo', 'assets'] : [],
  };
}

export function toPublicProviderConfig(
  cfg: StoredApiProviderConfig
): ApiProviderPublicConfig {
  const { apiKey, ...rest } = cfg;
  return {
    ...rest,
    hasApiKey: Boolean(apiKey || process.env.FREE_FIRE_API_KEY?.trim()),
  };
}

function createInitialDb(): KryptonDatabase {
  return {
    adminPasswordHash: null,
    packages: DEFAULT_PACKAGES,
    users: [],
    orders: [],
    checkLogs: [],
    complaints: [],
    notifications: [],
    aiConversations: [],
    aiSettings: DEFAULT_AI_SETTINGS,
    apiProvider: getEnvProviderConfig(),
  };
}

let dbCache: KryptonDatabase | null = null;

export function ensureDataDirs(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(PROOFS_DIR)) {
    fs.mkdirSync(PROOFS_DIR, { recursive: true });
  }
}

export function getProofsDir(): string {
  ensureDataDirs();
  return PROOFS_DIR;
}

export function getDb(): KryptonDatabase {
  if (dbCache) {
    return dbCache;
  }
  if (isProductionRuntime()) {
    dbCache = createInitialDb();
    return dbCache;
  }

  ensureDataDirs();
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<KryptonDatabase>;

      const existingPackages =
        Array.isArray(parsed.packages) && parsed.packages.length > 0
          ? parsed.packages
          : DEFAULT_PACKAGES;

      const normalizedUsers: StoredUserRecord[] = Array.isArray(parsed.users)
        ? parsed.users.map((u) => ({
            ...u,
            role: 'user' as const,
            emailVerified: Boolean(u.emailVerified ?? true),
            verificationToken: u.verificationToken ?? null,
            verificationExpiresAt: u.verificationExpiresAt ?? null,
            resetToken: u.resetToken ?? null,
            resetExpiresAt: u.resetExpiresAt ?? null,
            authProvider: u.authProvider ?? 'local',
          }))
        : [];

      dbCache = {
        adminPasswordHash: parsed.adminPasswordHash ?? null,
        packages: existingPackages,
        users: normalizedUsers,
        orders: Array.isArray(parsed.orders) ? parsed.orders : [],
        checkLogs: Array.isArray(parsed.checkLogs) ? parsed.checkLogs : [],
        complaints: Array.isArray(parsed.complaints) ? parsed.complaints : [],
        notifications: Array.isArray(parsed.notifications)
          ? parsed.notifications
          : [],
        aiConversations: Array.isArray(parsed.aiConversations)
          ? parsed.aiConversations
          : [],
        aiSettings: parsed.aiSettings ?? DEFAULT_AI_SETTINGS,
        apiProvider: getEnvProviderConfig(),
      };
      return dbCache;
    } catch {
      dbCache = createInitialDb();
      saveDb();
      return dbCache;
    }
  }
  dbCache = createInitialDb();
  saveDb();
  return dbCache;
}

export function saveDb(): void {
  if (!dbCache) return;
  if (isProductionRuntime()) return;
  ensureDataDirs();
  const tmpPath = `${DB_FILE}.tmp`;
  const persistable: KryptonDatabase = {
    ...dbCache,
    users: dbCache.users,
  };
  fs.writeFileSync(tmpPath, JSON.stringify(persistable, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_FILE);
}
