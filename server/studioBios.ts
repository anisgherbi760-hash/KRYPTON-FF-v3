/**
 * External Free Fire Bio Fetcher (KRYPTON STUDIO)
 *
 * Fetches real bios on demand from strictly allowlisted public external sources.
 * Security & Integrity guarantees:
 *   - ZERO hardcoded/mock fallback bios.
 *   - Strictly allowlisted HTTPS URLs (no SSRF via user-supplied URLs).
 *   - Zero eval() / new Function(); pure JSON/regex parsing with bounded payloads.
 *   - Timeout per source + in-memory TTL cache + honest stale/error reporting.
 *   - Full provenance (sourceId, sourceName, sourceUrl) attached to every bio.
 */

import {
  containsArabicScript,
  parseFreeFireColorBio,
  type BioLibraryCategory,
  type BioLibraryItem,
} from '../src/lib/kryptonStudioData.ts';

export type ExternalBioSourceId = 'pal-stu' | 'freefirestylecode' | 'github-ffbio';

export interface ExternalBioSourceDef {
  id: ExternalBioSourceId;
  name: string;
  url: string;
  displayUrl: string;
  primaryLang: 'ar' | 'en';
  description: { ar: string; en: string; fr: string };
}

export interface ExternalBioSourceStatus {
  id: ExternalBioSourceId;
  name: string;
  url: string;
  enabled: boolean;
  ok: boolean;
  count: number;
  latencyMs?: number;
  lastCheckedAt?: string;
  error?: string;
}

export interface ExternalBiosPayload {
  items: BioLibraryItem[];
  sources: ExternalBioSourceStatus[];
  fetchedAt: string;
  cached: boolean;
  stale: boolean;
}

export const EXTERNAL_BIO_SOURCES: readonly ExternalBioSourceDef[] = [
  {
    id: 'pal-stu',
    name: 'Pal-Stu',
    url: 'https://www.pal-stu.com/alwan-color.htm',
    displayUrl: 'https://www.pal-stu.com/alwan-color.htm',
    primaryLang: 'ar',
    description: {
      ar: 'بايوهات عربية ملوّنة بصيغة HEX',
      en: 'Arabic colored Free Fire bios',
      fr: 'Bios Free Fire colorées en arabe',
    },
  },
  {
    id: 'freefirestylecode',
    name: 'FreeFireStyleCode',
    url: 'https://freefirestylecode.com/script.js',
    displayUrl: 'https://freefirestylecode.com/',
    primaryLang: 'en',
    description: {
      ar: 'بايوهات إنجليزية ملوّنة واحترافية وEsports',
      en: 'English pro, esports & stylish colored bios',
      fr: 'Bios colorées pro et esports en anglais',
    },
  },
  {
    id: 'github-ffbio',
    name: 'GitHub Community',
    url: 'https://raw.githubusercontent.com/freefirebiocodestylishname/freefirebiocodestylishname/HEAD/index.html',
    displayUrl: 'https://github.com/freefirebiocodestylishname/freefirebiocodestylishname',
    primaryLang: 'en',
    description: {
      ar: 'مجموعة بايوهات مجتمعية مفتوحة المصدر من GitHub',
      en: 'Open-source community bio codes from GitHub',
      fr: 'Codes bio communautaires open-source sur GitHub',
    },
  },
] as const;

const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const FORCE_REFRESH_COOLDOWN_MS = 10 * 1000; // 10 seconds
const FETCH_TIMEOUT_MS = 7500;
const MAX_RESPONSE_BYTES = 512 * 1024; // 512 KB cap per external source

const HTML_ENTITY_MAP: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  '#39': "'",
};

function decodeHtmlEntities(raw: string): string {
  return raw.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z0-9]+);/g, (full, entity: string) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const code = Number.parseInt(entity.slice(2), 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : full;
    }
    if (entity.startsWith('#')) {
      const code = Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : full;
    }
    return HTML_ENTITY_MAP[entity] ?? full;
  });
}

/** Normalize stylized math Unicode letters to ASCII only for keyword classification */
function foldForClassification(text: string): string {
  return text.normalize('NFKD').toLowerCase();
}

export function classifyBioCategory(
  plainText: string,
  lang: 'ar' | 'en'
): Exclude<BioLibraryCategory, 'all'> {
  const folded = foldForClassification(plainText);
  const visibleLen = Array.from(plainText.trim()).length;

  if (/esport|scrim|tournament|conqueror|grandmaster|heroic|esl|igl|roster|rank\s*push|top\s*100|جراند\s*ماستر|بطول/.test(folded)) {
    return 'esports';
  }
  if (/guild|clan|squad|team|army|recruit|member|كلان|سكواد|فريق|كتيب|صداقة|تجنيد|جماعي/.test(folded)) {
    return 'clan';
  }
  if (/queen|king|emperor|royal|princess|luxury|legend|diva|glitter|angel|boss|crown|♛|♔|👑|💎|ملك|أسطورة|اسطورة|فخم|نخبة|هيبة/.test(folded)) {
    return 'luxury';
  }
  if (visibleLen > 0 && visibleLen <= (lang === 'ar' ? 28 : 30)) {
    return 'short';
  }
  return 'pro';
}

function buildBioTitle(plainText: string, lang: 'ar' | 'en', fallbackIndex: number): string {
  const cleaned = plainText
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[꧁꧂༺༻༒☬𓊈𓊉𒆜╔╗╚╝══❖•ೋ°╭╮╰╯︱┃║█▓▒░▄▀■●○★☆✦✿❀⚡☠⚔🎯🔥👑💎💖🌸🎀🦋✨💫😎😈💀💣🚀🎮🎧🏅🏆]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) {
    return lang === 'ar' ? `بايو خارجي #${fallbackIndex}` : `External Bio #${fallbackIndex}`;
  }
  const words = cleaned.split(' ').filter((w) => w.length > 0);
  const picked = words.slice(0, 4).join(' ');
  return picked.length > 36 ? `${picked.slice(0, 35).trim()}…` : picked;
}

function normalizeForDedupe(codeOrText: string): string {
  return codeOrText.replace(/\s+/g, ' ').trim().toLowerCase();
}

function makeBioItem(
  source: ExternalBioSourceDef,
  rawCode: string,
  index: number,
  forcedLang?: 'ar' | 'en'
): BioLibraryItem | null {
  const trimmed = rawCode.replace(/\r\n/g, '\n').trim();
  if (trimmed.length < 6 || trimmed.length > 320) return null;

  const parsed = parseFreeFireColorBio(trimmed);
  const plainText = parsed.plainText.replace(/[ \t]+/g, ' ').trim();
  if (plainText.length < 4) return null;

  // Reject HTML injection/markup or script artifacts from external pages
  if (/<\/?(script|style|iframe|object|embed|svg|img|a|div|span|font)\b/i.test(trimmed)) {
    return null;
  }

  const lang: 'ar' | 'en' = forcedLang ?? (containsArabicScript(plainText) ? 'ar' : 'en');
  const hasColorTag = /\[[0-9A-Fa-f]{6}\]/.test(trimmed);

  return {
    id: `${source.id}-${index + 1}`,
    category: classifyBioCategory(plainText, lang),
    lang,
    title: buildBioTitle(plainText, lang, index + 1),
    text: plainText,
    colorCode: hasColorTag ? trimmed : undefined,
    isColorBio: hasColorTag,
    sourceId: source.id,
    sourceName: source.name,
    sourceUrl: source.displayUrl,
  };
}

/** Safe parser for Pal-Stu Arabic colored bio HTML page */
export function parsePalStuBios(html: string, source: ExternalBioSourceDef): BioLibraryItem[] {
  const items: BioLibraryItem[] = [];
  const seen = new Set<string>();
  const attrRegex = /data-code=(?:"([^"]+)"|'([^']+)')/gi;
  let match: RegExpExecArray | null;

  while ((match = attrRegex.exec(html)) !== null) {
    const raw = decodeHtmlEntities((match[1] ?? match[2] ?? '').trim());
    // Skip standalone color swatches, CSS examples, or pure symbol bars
    if (!raw || raw.length < 14) continue;
    if (!/\[[0-9A-Fa-f]{6}\]/.test(raw)) continue;
    if (/^\[[0-9A-Fa-f]{6}\]$/.test(raw)) continue;
    if (/كار باركينج|color:|rgb\(|#[0-9a-f]{3,6}\b/i.test(raw)) continue;
    // Skip items that don't actually contain Arabic letters
    if (!containsArabicScript(raw)) continue;

    const dedupeKey = normalizeForDedupe(raw);
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const item = makeBioItem(source, raw, items.length, 'ar');
    if (item) items.push(item);
  }
  return items;
}

/** Safe JSON array parser for FreeFireStyleCode script.js (zero eval) */
function extractJsonStringArray(script: string, variableName: string): string[] {
  const pattern = new RegExp(`const\\s+${variableName}\\s*=\\s*(\\[[\\s\\S]*?\\]);`);
  const match = script.match(pattern);
  if (!match?.[1]) return [];

  // Normalize trailing comma before closing bracket so strict JSON.parse succeeds
  const candidate = match[1].replace(/,\s*]/g, ']');
  try {
    const parsed = JSON.parse(candidate);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is string => typeof entry === 'string');
  } catch {
    // Safe fallback: extract double-quoted string literals inside array body
    const body = match[1].slice(1, -1);
    const results: string[] = [];
    const strRegex = /"((?:\\.|[^"\\])*)"/g;
    let sm: RegExpExecArray | null;
    while ((sm = strRegex.exec(body)) !== null) {
      try {
        results.push(JSON.parse(`"${sm[1]}"`));
      } catch {
        // skip malformed entry
      }
    }
    return results;
  }
}

export function parseFreeFireStyleCodeBios(script: string, source: ExternalBioSourceDef): BioLibraryItem[] {
  const rawBoys = extractJsonStringArray(script, 'boyBioData');
  const rawGirls = extractJsonStringArray(script, 'girlBioData');
  const combined = [...rawBoys, ...rawGirls];
  const items: BioLibraryItem[] = [];
  const seen = new Set<string>();

  for (const raw of combined) {
    const cleaned = raw.trim();
    if (!cleaned) continue;
    // Skip entries containing unconfirmed external spam links or emails
    if (/https?:\/\/|www\.|@[a-z0-9._-]+\.[a-z]{2,}/i.test(cleaned)) continue;

    const dedupeKey = normalizeForDedupe(cleaned);
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const item = makeBioItem(source, cleaned, items.length, 'en');
    if (item) items.push(item);
  }
  return items;
}

/** Safe parser for GitHub community HTML `const bios = [...]` backtick array (zero eval) */
export function parseGitHubCommunityBios(html: string, source: ExternalBioSourceDef): BioLibraryItem[] {
  const match = html.match(/const\s+bios\s*=\s*\[([\s\S]*?)\]\s*(?:function|let|const|var|;|\n\s*loadBio)/);
  if (!match?.[1]) return [];

  const body = match[1];
  const items: BioLibraryItem[] = [];
  const seen = new Set<string>();
  const backtickRegex = /`([^`]+)`/g;
  let bm: RegExpExecArray | null;

  while ((bm = backtickRegex.exec(body)) !== null) {
    const raw = bm[1].trim();
    if (!raw || raw.length < 10) continue;
    if (/https?:\/\/|www\.|script|iframe/i.test(raw)) continue;

    const dedupeKey = normalizeForDedupe(raw);
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const item = makeBioItem(source, raw, items.length);
    if (item) items.push(item);
  }
  return items;
}

function parseSourcePayload(source: ExternalBioSourceDef, body: string): BioLibraryItem[] {
  switch (source.id) {
    case 'pal-stu':
      return parsePalStuBios(body, source);
    case 'freefirestylecode':
      return parseFreeFireStyleCodeBios(body, source);
    case 'github-ffbio':
      return parseGitHubCommunityBios(body, source);
  }
}

async function readBoundedText(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) {
    const text = await response.text();
    if (Buffer.byteLength(text, 'utf8') > maxBytes) {
      throw new Error('response_too_large');
    }
    return text;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error('response_too_large');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
}

export type ExternalBioFetcherFn = (
  url: string,
  init?: RequestInit
) => Promise<Response>;

interface CacheEntry {
  payload: ExternalBiosPayload;
  timestampMs: number;
}

let cachedBios: CacheEntry | null = null;
let inFlightFetch: Promise<ExternalBiosPayload> | null = null;
const enabledSourceMap: Record<ExternalBioSourceId, boolean> = {
  'pal-stu': true,
  freefirestylecode: true,
  'github-ffbio': true,
};
const lastSourceStatusMap = new Map<ExternalBioSourceId, ExternalBioSourceStatus>();

export function getExternalBioEnabledMap(): Record<ExternalBioSourceId, boolean> {
  return { ...enabledSourceMap };
}

export function hydrateExternalBioEnabledMap(
  overrides: Partial<Record<ExternalBioSourceId, boolean>> | null | undefined
): void {
  if (!overrides || typeof overrides !== 'object') return;
  for (const src of EXTERNAL_BIO_SOURCES) {
    if (typeof overrides[src.id] === 'boolean') {
      enabledSourceMap[src.id] = overrides[src.id] as boolean;
    }
  }
}

export function setExternalBioSourceEnabled(
  id: ExternalBioSourceId,
  enabled: boolean
): Record<ExternalBioSourceId, boolean> {
  enabledSourceMap[id] = Boolean(enabled);
  clearExternalBiosCache();
  return getExternalBioEnabledMap();
}

export function getExternalBioAdminSources(): {
  sources: Array<ExternalBioSourceStatus & { primaryLang: 'ar' | 'en'; description: { ar: string; en: string; fr: string } }>;
  fetchedAt: string | null;
  cachedCount: number;
} {
  return {
    sources: EXTERNAL_BIO_SOURCES.map((def) => {
      const enabled = enabledSourceMap[def.id] !== false;
      const prev = lastSourceStatusMap.get(def.id);
      return {
        id: def.id,
        name: def.name,
        url: def.displayUrl,
        primaryLang: def.primaryLang,
        description: def.description,
        enabled,
        ok: enabled ? Boolean(prev?.ok) : false,
        count: enabled ? prev?.count ?? 0 : 0,
        latencyMs: prev?.latencyMs,
        lastCheckedAt: prev?.lastCheckedAt,
        error: enabled ? prev?.error : undefined,
      };
    }),
    fetchedAt: cachedBios?.payload.fetchedAt ?? null,
    cachedCount: cachedBios?.payload.items.length ?? 0,
  };
}

export function clearExternalBiosCache(): void {
  cachedBios = null;
  inFlightFetch = null;
}

export interface FetchExternalBiosOptions {
  forceRefresh?: boolean;
  fetcher?: ExternalBioFetcherFn;
  sources?: readonly ExternalBioSourceDef[];
  nowMs?: number;
  bypassCache?: boolean;
}

export async function fetchExternalBios(
  options: FetchExternalBiosOptions = {}
): Promise<ExternalBiosPayload> {
  const fetcher: ExternalBioFetcherFn = options.fetcher ?? fetch;
  const sources = options.sources ?? EXTERNAL_BIO_SOURCES;
  const now = options.nowMs ?? Date.now();
  const useCache = !options.bypassCache;

  if (useCache && cachedBios) {
    const age = now - cachedBios.timestampMs;
    if (!options.forceRefresh && age < CACHE_TTL_MS) {
      return { ...cachedBios.payload, cached: true, stale: false };
    }
    if (options.forceRefresh && age < FORCE_REFRESH_COOLDOWN_MS) {
      return { ...cachedBios.payload, cached: true, stale: false };
    }
  }

  if (useCache && inFlightFetch) {
    return inFlightFetch;
  }

  const runFetch = async (): Promise<ExternalBiosPayload> => {
    const settled = await Promise.all(
      sources.map(async (source): Promise<{ status: ExternalBioSourceStatus; items: BioLibraryItem[] }> => {
        const isEnabled = options.sources ? true : enabledSourceMap[source.id] !== false;
        const checkedAt = new Date(now).toISOString();
        if (!isEnabled) {
          const disabledStatus: ExternalBioSourceStatus = {
            id: source.id,
            name: source.name,
            url: source.displayUrl,
            enabled: false,
            ok: false,
            count: 0,
            lastCheckedAt: checkedAt,
          };
          lastSourceStatusMap.set(source.id, disabledStatus);
          return { status: disabledStatus, items: [] };
        }
        const startedAt = Date.now();
        try {
          if (!source.url.startsWith('https://')) {
            throw new Error('insecure_url');
          }
          const response = await fetcher(source.url, {
            method: 'GET',
            headers: {
              'User-Agent': 'KryptonFF-Studio/1.0 (+https://krypton-ff.vercel.app)',
              Accept: 'text/html,application/javascript,text/plain;q=0.9,*/*;q=0.5',
            },
            signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
          });
          if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
          }
          const body = await readBoundedText(response, MAX_RESPONSE_BYTES);
          const items = parseSourcePayload(source, body);
          const latencyMs = Math.max(1, Date.now() - startedAt);
          const okStatus: ExternalBioSourceStatus = {
            id: source.id,
            name: source.name,
            url: source.displayUrl,
            enabled: true,
            ok: items.length > 0,
            count: items.length,
            latencyMs,
            lastCheckedAt: checkedAt,
            ...(items.length === 0 ? { error: 'no_bios_extracted' } : {}),
          };
          if (!options.sources) lastSourceStatusMap.set(source.id, okStatus);
          return { status: okStatus, items };
        } catch (err) {
          const message = err instanceof Error ? err.message : 'fetch_failed';
          const latencyMs = Math.max(1, Date.now() - startedAt);
          const errStatus: ExternalBioSourceStatus = {
            id: source.id,
            name: source.name,
            url: source.displayUrl,
            enabled: true,
            ok: false,
            count: 0,
            latencyMs,
            lastCheckedAt: checkedAt,
            error: message.slice(0, 80),
          };
          if (!options.sources) lastSourceStatusMap.set(source.id, errStatus);
          return { status: errStatus, items: [] };
        }
      })
    );

    // Deduplicate across all external sources globally by normalized code/text
    const globalSeen = new Set<string>();
    const combinedItems: BioLibraryItem[] = [];
    for (const result of settled) {
      for (const item of result.items) {
        const key = normalizeForDedupe(item.colorCode ?? item.text);
        if (globalSeen.has(key)) continue;
        globalSeen.add(key);
        combinedItems.push(item);
      }
    }

    const sourcesStatus = settled.map((r) => r.status);
    const freshPayload: ExternalBiosPayload = {
      items: combinedItems,
      sources: sourcesStatus,
      fetchedAt: new Date(now).toISOString(),
      cached: false,
      stale: false,
    };

    if (useCache) {
      if (combinedItems.length > 0) {
        cachedBios = { payload: freshPayload, timestampMs: now };
      } else if (cachedBios && cachedBios.payload.items.length > 0) {
        // Honest stale-if-error fallback to last genuinely fetched external data
        return {
          ...cachedBios.payload,
          sources: sourcesStatus,
          cached: true,
          stale: true,
        };
      }
    }

    return freshPayload;
  };

  if (useCache) {
    inFlightFetch = runFetch().finally(() => {
      inFlightFetch = null;
    });
    return inFlightFetch;
  }

  return runFetch();
}
