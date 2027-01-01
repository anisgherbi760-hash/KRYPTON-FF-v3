import crypto from 'node:crypto';
import type {
  ApiProviderPublicConfig,
  ApiResponseMapping,
  ProviderCircuitState,
  ProviderDiscoveryFieldCandidate,
  ProviderDiscoveryRequest,
  ProviderDiscoveryResult,
  ProviderQualityBreakdown,
} from '../../src/types/krypton.ts';
import {
  assertSafeExternalHttpsUrl,
  validateExternalHttpsUrlSyntax,
} from '../security.ts';
import type { FetchLike } from './nftoken-provider.ts';
import {
  classifyProviderHealthStatus,
  sanitizeProviderErrorText,
} from './adapter.ts';

const MAX_RESPONSE_BYTES = 1024 * 1024; // 1MB strict cap
const MAX_DISCOVERED_FIELDS = 120;
const MAX_PREVIEW_DEPTH = 4;
const MAX_PREVIEW_KEYS = 25;

const SENSITIVE_KEY_PATTERN =
  /(api[_-]?key|secret|token|password|passwd|authorization|cookie|set-cookie|private[_-]?key|session[_-]?id|auth|sig|signature_key|x-api-key)/i;

const CORE_REQUIRED_FIELDS = [
  'nickname',
  'level',
  'likes',
  'region',
  'rank',
  'csRank',
  'guildName',
  'avatar',
] as const;

export function isSensitiveFieldName(name: string): boolean {
  return SENSITIVE_KEY_PATTERN.test(String(name || ''));
}

export function sanitizeHeaderMap(
  raw: Record<string, string> | undefined
): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw)) {
    const key = String(k || '').trim();
    const val = String(v ?? '').trim();
    if (!key || !val) continue;
    // Block hop-by-hop / smuggling headers
    if (/^(host|content-length|connection|transfer-encoding)$/i.test(key)) {
      continue;
    }
    out[key.slice(0, 80)] = val.slice(0, 500);
  }
  return out;
}

export function redactJsonForPreview(
  value: unknown,
  secret?: string | null,
  depth = 0
): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    const cleaned = sanitizeProviderErrorText(value, secret);
    return cleaned.length > 220 ? `${cleaned.slice(0, 220)}…` : cleaned;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (depth >= MAX_PREVIEW_DEPTH) {
    return Array.isArray(value) ? `[Array(${value.length})]` : '[Object]';
  }
  if (Array.isArray(value)) {
    return value
      .slice(0, 5)
      .map((item) => redactJsonForPreview(item, secret, depth + 1));
  }
  if (typeof value === 'object') {
    const obj: Record<string, unknown> = {};
    const entries = Object.entries(value as Record<string, unknown>).slice(
      0,
      MAX_PREVIEW_KEYS
    );
    for (const [key, val] of entries) {
      if (isSensitiveFieldName(key) && key.toLowerCase() !== 'signature') {
        obj[key] = '[REDACTED]';
      } else {
        obj[key] = redactJsonForPreview(val, secret, depth + 1);
      }
    }
    return obj;
  }
  return String(value);
}

export function extractJsonLeafFields(
  root: unknown,
  secret?: string | null
): ProviderDiscoveryFieldCandidate[] {
  const fields: ProviderDiscoveryFieldCandidate[] = [];

  const visit = (node: unknown, path: string, depth: number) => {
    if (fields.length >= MAX_DISCOVERED_FIELDS || depth > 5) return;
    if (node === null || node === undefined) {
      if (path) fields.push({ path, type: 'null', sample: null });
      return;
    }
    if (Array.isArray(node)) {
      if (path) {
        fields.push({ path, type: 'array', sample: node.length });
      }
      if (node.length > 0 && typeof node[0] === 'object' && node[0] !== null) {
        visit(node[0], path ? `${path}.0` : '0', depth + 1);
      }
      return;
    }
    if (typeof node === 'object') {
      const entries = Object.entries(node as Record<string, unknown>);
      for (const [k, v] of entries) {
        if (fields.length >= MAX_DISCOVERED_FIELDS) break;
        const nextPath = path ? `${path}.${k}` : k;
        if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
          visit(v, nextPath, depth + 1);
        } else if (Array.isArray(v)) {
          visit(v, nextPath, depth + 1);
        } else {
          let safeSample: string | number | boolean | null = null;
          if (isSensitiveFieldName(k) && k.toLowerCase() !== 'signature') {
            safeSample = '[REDACTED]';
          } else if (typeof v === 'string') {
            const clean = sanitizeProviderErrorText(v, secret);
            safeSample = clean.length > 100 ? `${clean.slice(0, 100)}…` : clean;
          } else if (typeof v === 'number' || typeof v === 'boolean') {
            safeSample = v;
          }
          fields.push({
            path: nextPath,
            type:
              v === null
                ? 'null'
                : typeof v === 'number'
                ? 'number'
                : typeof v === 'boolean'
                ? 'boolean'
                : 'string',
            sample: safeSample,
          });
        }
      }
    }
  };

  visit(root, '', 0);
  return fields;
}

export function computeJsonSchemaFingerprint(root: unknown): string | null {
  if (!root || typeof root !== 'object') return null;
  const fields = extractJsonLeafFields(root);
  if (fields.length === 0) return null;
  const normalized = fields
    .map((f) => `${f.path}:${f.type}`)
    .sort()
    .join('|');
  return crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 16);
}

function getByDotPath(obj: unknown, path: string | undefined): unknown {
  if (!obj || !path) return undefined;
  const parts = path.split('.').map((p) => p.trim()).filter(Boolean);
  let cur: unknown = obj;
  for (const part of parts) {
    if (cur === null || cur === undefined || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}

function pickBestPath(
  fields: ProviderDiscoveryFieldCandidate[],
  patterns: RegExp[],
  preferredTypes?: Array<'string' | 'number'>
): string | undefined {
  let bestPath: string | undefined;
  let bestScore = -1;

  for (const f of fields) {
    if (f.type === 'object' || f.type === 'array' || f.type === 'null') continue;
    if (isSensitiveFieldName(f.path.split('.').pop() || '') && !/signature/i.test(f.path)) {
      continue;
    }
    const lowerPath = f.path.toLowerCase();
    const leaf = lowerPath.split('.').pop() || '';
    for (let i = 0; i < patterns.length; i += 1) {
      const re = patterns[i];
      if (!re.test(leaf) && !re.test(lowerPath)) continue;
      let score = (patterns.length - i) * 10;
      if (re.test(leaf)) score += 6;
      if (preferredTypes && preferredTypes.includes(f.type as 'string' | 'number')) {
        score += 4;
      }
      if (/basicinfo|player|account|profile|data/.test(lowerPath)) score += 2;
      if (/(?:^|\.)(pet|pets|guild|clan|weapon|outfit|emote)(?:\.|$)/.test(lowerPath) && !/guild|clan/.test(re.source)) {
        score -= 25;
      }
      if (score > bestScore) {
        bestScore = score;
        bestPath = f.path;
      }
    }
  }
  return bestPath;
}

export function suggestFieldMapping(
  fields: ProviderDiscoveryFieldCandidate[]
): ApiResponseMapping {
  const nicknamePath =
    pickBestPath(
      fields,
      [/^nickname$/i, /^nick$/i, /^player[_-]?name$/i, /^name$/i, /nickname/i, /username/i],
      ['string']
    ) || 'nickname';
  const uidPath = pickBestPath(
    fields,
    [/^accountid$/i, /^uid$/i, /^player[_-]?id$/i, /^id$/i, /account_?id/i],
    ['string', 'number']
  );
  const levelPath = pickBestPath(
    fields,
    [/^level$/i, /^lvl$/i, /^accountlevel$/i, /level/i],
    ['number', 'string']
  );
  const likesPath = pickBestPath(
    fields,
    [/^liked$/i, /^likes$/i, /^likescount$/i, /^like$/i, /likes?/i],
    ['number', 'string']
  );
  const regionPath = pickBestPath(
    fields,
    [/^region$/i, /^server$/i, /^accountregion$/i, /region/i],
    ['string']
  );
  const rankPath = pickBestPath(
    fields,
    [/^brrank$/i, /^rank$/i, /^brtier$/i, /^br_rank$/i, /rank/i],
    ['string', 'number']
  );
  const csRankPath = pickBestPath(
    fields,
    [/^csrank$/i, /^cstier$/i, /^cs_rank$/i, /cs.*rank/i],
    ['string', 'number']
  );
  const guildNamePath = pickBestPath(
    fields,
    [/^clanname$/i, /^guildname$/i, /clan.*name/i, /guild.*name/i, /guild\.title/i, /guild\.name/i],
    ['string']
  );
  const avatarUrlPath = pickBestPath(
    fields,
    [/^avatarurl$/i, /^avatar$/i, /^headpic$/i, /^profilepic$/i, /avatar/i, /head_?pic/i],
    ['string', 'number']
  );
  const bannerUrlPath = pickBestPath(
    fields,
    [/^bannerurl$/i, /^banner$/i, /^bannerid$/i, /banner/i],
    ['string', 'number']
  );
  const banStatusPath = pickBestPath(
    fields,
    [/^is[_-]?banned$/i, /^banned$/i, /^ban[_-]?status$/i, /\bban(?:ned|status|_status)?\b/i],
    ['string', 'number']
  );
  const signaturePath = pickBestPath(
    fields,
    [/^signature$/i, /^bio$/i, /signature/i],
    ['string']
  );

  // Determine a sensible rootDataPath only if everything shares data.player or data
  const prefixes = ['data.player', 'data.result', 'data', 'player', 'result'];
  let rootDataPath = '';
  for (const pref of prefixes) {
    const inside = fields.filter((f) => f.path.startsWith(`${pref}.`));
    if (inside.length >= 4 && fields.length > 0 && inside.length / fields.length >= 0.7) {
      rootDataPath = pref;
      break;
    }
  }

  return {
    rootDataPath,
    nicknamePath,
    uidPath,
    levelPath,
    likesPath,
    regionPath,
    rankPath,
    csRankPath,
    guildNamePath,
    avatarUrlPath,
    bannerUrlPath,
    banStatusPath,
    signaturePath,
  };
}

/**
 * Join a provider base URL and endpoint without duplicating an endpoint path
 * that is already present in the base URL.
 */
function joinProviderEndpoint(baseUrl: string, endpoint: string): URL {
  const base = new URL(baseUrl);
  const endpointUrl = new URL(endpoint || '/', 'https://provider-endpoint.invalid');
  const basePath = base.pathname.replace(/\/+$/, '') || '';
  const endpointPath = endpointUrl.pathname.replace(/^\/+/, '');
  const baseSegments = basePath.split('/').filter(Boolean);
  const endpointSegments = endpointPath.split('/').filter(Boolean);
  let overlap = Math.min(baseSegments.length, endpointSegments.length);
  while (overlap > 0) {
    if (baseSegments.slice(-overlap).join('/') === endpointSegments.slice(0, overlap).join('/')) break;
    overlap -= 1;
  }
  const suffix = endpointSegments.slice(overlap).join('/');
  const joinedPath = [basePath, suffix].filter(Boolean).join('/');
  base.pathname = joinedPath ? (joinedPath.startsWith('/') ? joinedPath : `/${joinedPath}`) : '/';
  for (const [key, value] of endpointUrl.searchParams) base.searchParams.append(key, value);
  return base;
}

function isErrorEnvelopePayload(json: Record<string, unknown>): string | null {
  if (json.success === false) {
    return typeof json.error === 'string'
      ? json.error
      : typeof json.message === 'string'
      ? json.message
      : 'API returned success: false';
  }
  if (typeof json.status === 'string' && /^(error|fail|failed)$/i.test(json.status.trim())) {
    return typeof json.message === 'string'
      ? json.message
      : typeof json.error === 'string'
      ? json.error
      : 'API returned error status envelope';
  }
  if (typeof json.error === 'string' && json.error.trim().length > 0) {
    const hasData = Boolean(json.basicInfo || json.data || json.player || json.nickname);
    if (!hasData) return json.error.trim();
  }
  return null;
}

export async function discoverProviderEndpoint(
  input: ProviderDiscoveryRequest,
  options: { fetchImpl?: FetchLike } = {}
): Promise<ProviderDiscoveryResult> {
  const testedAt = new Date().toISOString();
  const baseUrl = String(input.baseUrl || '').trim().replace(/\/+$/, '');
  const endpoint = String(input.endpoint || '').trim();
  const cleanEndpoint = endpoint ? (endpoint.startsWith('/') ? endpoint : `/${endpoint}`) : '';
  const cleanUid = String(input.testUid || '').trim();
  const region = input.region || 'AUTO';
  const httpMethod = input.httpMethod === 'POST' ? 'POST' : 'GET';
  const timeoutMs = Math.min(15000, Math.max(1500, Math.round(input.timeoutMs || 8000)));
  const uidParam = String(input.uidParam || 'uid').trim() || 'uid';
  const regionParam = input.regionParam ? String(input.regionParam).trim() : '';
  const apiKey = input.apiKey ? String(input.apiKey).trim() : '';
  const doFetch = options.fetchImpl ?? globalThis.fetch;

  if (!/^\d{6,15}$/.test(cleanUid)) {
    return {
      ok: false,
      compatible: false,
      healthStatus: 'invalid_response',
      statusLabel: 'Invalid Test UID',
      httpStatus: 400,
      contentType: 'none',
      latencyMs: 0,
      endpointTested: `${baseUrl}${cleanEndpoint}`,
      message: 'أدخل معرّف لاعب اختباري (UID) صحيح مكون من 6 إلى 15 رقماً.',
      authVerified: false,
      regionSupported: false,
      discoveredFields: [],
      suggestedMapping: { nicknamePath: 'nickname' },
      missingCoreFields: [...CORE_REQUIRED_FIELDS],
      extractedPreview: {},
      sanitizedResponsePreview: null,
      schemaFingerprint: null,
      testedAt,
    };
  }

  // Always check syntax first (blocks localhost, private IPs, metadata IPs, HTTP in prod)
  const syntaxCheck = validateExternalHttpsUrlSyntax(baseUrl);
  if (!syntaxCheck.valid) {
    return {
      ok: false,
      compatible: false,
      healthStatus: 'server_error',
      statusLabel: 'Blocked Provider URL',
      httpStatus: 400,
      contentType: 'none',
      latencyMs: 0,
      endpointTested: baseUrl,
      message: syntaxCheck.error || 'عنوان API غير آمن أو غير مسموح به.',
      diagnosticDetail: syntaxCheck.error || 'Blocked by URL safety policy.',
      authVerified: false,
      regionSupported: false,
      discoveredFields: [],
      suggestedMapping: { nicknamePath: 'nickname' },
      missingCoreFields: [...CORE_REQUIRED_FIELDS],
      extractedPreview: {},
      sanitizedResponsePreview: null,
      schemaFingerprint: null,
      testedAt,
    };
  }

  if (!options.fetchImpl) {
    const dnsCheck = await assertSafeExternalHttpsUrl(baseUrl);
    if (!dnsCheck.valid) {
      return {
        ok: false,
        compatible: false,
        healthStatus: 'server_error',
        statusLabel: 'Blocked Provider URL',
        httpStatus: 400,
        contentType: 'none',
        latencyMs: 0,
        endpointTested: baseUrl,
        message: dnsCheck.error || 'عنوان API محجوب لأسباب أمنية.',
        diagnosticDetail: dnsCheck.error || 'Blocked by DNS safety guard.',
        authVerified: false,
        regionSupported: false,
        discoveredFields: [],
        suggestedMapping: { nicknamePath: 'nickname' },
        missingCoreFields: [...CORE_REQUIRED_FIELDS],
        extractedPreview: {},
        sanitizedResponsePreview: null,
        schemaFingerprint: null,
        testedAt,
      };
    }
  }

  let targetUrl: URL;
  try {
    targetUrl = joinProviderEndpoint(baseUrl, cleanEndpoint);
  } catch {
    return {
      ok: false,
      compatible: false,
      healthStatus: 'server_error',
      statusLabel: 'Invalid URL',
      httpStatus: 400,
      contentType: 'none',
      latencyMs: 0,
      endpointTested: `${baseUrl}${cleanEndpoint}`,
      message: 'صيغة مسار نقطة النهاية غير صحيحة.',
      authVerified: false,
      regionSupported: false,
      discoveredFields: [],
      suggestedMapping: { nicknamePath: 'nickname' },
      missingCoreFields: [...CORE_REQUIRED_FIELDS],
      extractedPreview: {},
      sanitizedResponsePreview: null,
      schemaFingerprint: null,
      testedAt,
    };
  }

  if (input.authType !== 'none' && !apiKey) {
    return {
      ok: false,
      compatible: false,
      healthStatus: 'auth_failed',
      statusLabel: 'Authentication Failed',
      httpStatus: 401,
      contentType: 'none',
      latencyMs: 0,
      endpointTested: targetUrl.toString(),
      message: 'نوع المصادقة يتطلب إدخال API Key أو Bearer Token للاختبار.',
      authVerified: false,
      regionSupported: false,
      discoveredFields: [],
      suggestedMapping: { nicknamePath: 'nickname' },
      missingCoreFields: [...CORE_REQUIRED_FIELDS],
      extractedPreview: {},
      sanitizedResponsePreview: null,
      schemaFingerprint: null,
      testedAt,
    };
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'User-Agent': 'KRYPTON-FF-Discovery/3.0',
    ...sanitizeHeaderMap(input.headers),
  };

  if (input.authType === 'bearer' && apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  } else if (input.authType === 'header' && apiKey) {
    const headerName = String(input.authParamName || 'X-API-Key').trim() || 'X-API-Key';
    headers[headerName] = apiKey;
  }

  const safeExtra = sanitizeHeaderMap(input.extraParams);
  let body: string | undefined;

  if (httpMethod === 'GET') {
    targetUrl.searchParams.set(uidParam, cleanUid);
    if (regionParam && region !== 'AUTO') {
      targetUrl.searchParams.set(regionParam, region);
    }
    for (const [k, v] of Object.entries(safeExtra)) {
      targetUrl.searchParams.set(k, v);
    }
    if (input.authType === 'query' && apiKey) {
      const paramName = String(input.authParamName || 'apikey').trim() || 'apikey';
      targetUrl.searchParams.set(paramName, apiKey);
    }
  } else {
    headers['Content-Type'] = 'application/json';
    const payload: Record<string, string> = {
      [uidParam]: cleanUid,
      ...safeExtra,
    };
    if (regionParam && region !== 'AUTO') {
      payload[regionParam] = region;
    }
    if (input.authType === 'query' && apiKey) {
      const paramName = String(input.authParamName || 'apikey').trim() || 'apikey';
      targetUrl.searchParams.set(paramName, apiKey);
    }
    body = JSON.stringify(payload);
  }

  // Never include secret query parameters in displayed endpoint URL
  const sanitizedEndpointUrl = sanitizeProviderErrorText(targetUrl.toString(), apiKey);
  const startedAt = Date.now();

  let response: Response;
  try {
    response = await doFetch(targetUrl.toString(), {
      method: httpMethod,
      headers,
      body,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    const latencyMs = Math.max(1, Date.now() - startedAt);
    const errMsg = err instanceof Error ? err.message : 'Connection failed';
    const isTimeout =
      err instanceof Error &&
      (err.name === 'TimeoutError' || err.name === 'AbortError' || /timeout|etimedout/i.test(errMsg));
    const classified = classifyProviderHealthStatus({
      ok: false,
      httpStatus: isTimeout ? 504 : 503,
      latencyMs,
      errorCode: isTimeout ? 'TIMEOUT' : 'PROVIDER_UNAVAILABLE',
      error: errMsg,
    });
    return {
      ok: false,
      compatible: false,
      healthStatus: classified.healthStatus,
      statusLabel: classified.statusLabel,
      httpStatus: isTimeout ? 504 : 503,
      contentType: 'none',
      latencyMs,
      endpointTested: sanitizedEndpointUrl,
      message: isTimeout
        ? `انتهت مهلة الاتصال بالخادم (${timeoutMs}ms).`
        : `تعذّر الاتصال بالمزوّد: ${sanitizeProviderErrorText(errMsg, apiKey)}`,
      diagnosticDetail: sanitizeProviderErrorText(errMsg, apiKey),
      authVerified: false,
      regionSupported: false,
      discoveredFields: [],
      suggestedMapping: { nicknamePath: 'nickname' },
      missingCoreFields: [...CORE_REQUIRED_FIELDS],
      extractedPreview: {},
      sanitizedResponsePreview: null,
      schemaFingerprint: null,
      testedAt,
    };
  }

  const latencyMs = Math.max(1, Date.now() - startedAt);
  const contentType = (response.headers.get('content-type') || 'unknown')
    .split(';')[0]
    .trim()
    .toLowerCase();

  // Block unsafe redirects rather than silently following them
  if (response.status >= 300 && response.status < 400) {
    return {
      ok: false,
      compatible: false,
      healthStatus: 'server_error',
      statusLabel: `Blocked Redirect (${response.status})`,
      httpStatus: response.status,
      contentType,
      latencyMs,
      endpointTested: sanitizedEndpointUrl,
      message: `تم إيقاف إعادة التوجيه غير الآمنة (HTTP ${response.status}). أدخل الرابط النهائي مباشرة.`,
      diagnosticDetail: `Redirect responses are blocked by security policy (HTTP ${response.status}).`,
      authVerified: false,
      regionSupported: false,
      discoveredFields: [],
      suggestedMapping: { nicknamePath: 'nickname' },
      missingCoreFields: [...CORE_REQUIRED_FIELDS],
      extractedPreview: {},
      sanitizedResponsePreview: null,
      schemaFingerprint: null,
      testedAt,
    };
  }

  // Enforce strict max body size
  const buf = Buffer.from(await response.arrayBuffer());
  if (buf.byteLength > MAX_RESPONSE_BYTES) {
    return {
      ok: false,
      compatible: false,
      healthStatus: 'invalid_response',
      statusLabel: 'Response Too Large',
      httpStatus: 502,
      contentType,
      latencyMs,
      endpointTested: sanitizedEndpointUrl,
      message: 'تجاوز حجم استجابة المزوّد الحد الأقصى المسموح به (1MB).',
      authVerified: response.status < 400,
      regionSupported: false,
      discoveredFields: [],
      suggestedMapping: { nicknamePath: 'nickname' },
      missingCoreFields: [...CORE_REQUIRED_FIELDS],
      extractedPreview: {},
      sanitizedResponsePreview: null,
      schemaFingerprint: null,
      testedAt,
    };
  }

  const rawText = buf.toString('utf8').trim();
  const isHtml =
    contentType.includes('text/html') ||
    /^<!doctype\s+html/i.test(rawText) ||
    /^<(html|head|body|title|div)/i.test(rawText);

  if (response.status === 401 || response.status === 403) {
    return {
      ok: false,
      compatible: false,
      healthStatus: 'auth_failed',
      statusLabel: 'Authentication Failed',
      httpStatus: response.status,
      contentType,
      latencyMs,
      endpointTested: sanitizedEndpointUrl,
      message: `فشلت المصادقة لدى المزوّد (HTTP ${response.status}). تحقق من API Key أو Header المطلوب.`,
      diagnosticDetail: sanitizeProviderErrorText(rawText.slice(0, 260), apiKey),
      authVerified: false,
      regionSupported: false,
      discoveredFields: [],
      suggestedMapping: { nicknamePath: 'nickname' },
      missingCoreFields: [...CORE_REQUIRED_FIELDS],
      extractedPreview: {},
      sanitizedResponsePreview: sanitizeProviderErrorText(rawText.slice(0, 400), apiKey),
      schemaFingerprint: null,
      testedAt,
    };
  }

  if (!rawText) {
    return {
      ok: false,
      compatible: false,
      healthStatus: 'invalid_response',
      statusLabel: 'Empty Response',
      httpStatus: response.status,
      contentType,
      latencyMs,
      endpointTested: sanitizedEndpointUrl,
      message: 'أعاد المزوّد استجابة فارغة بدون بيانات JSON.',
      authVerified: response.status >= 200 && response.status < 300,
      regionSupported: false,
      discoveredFields: [],
      suggestedMapping: { nicknamePath: 'nickname' },
      missingCoreFields: [...CORE_REQUIRED_FIELDS],
      extractedPreview: {},
      sanitizedResponsePreview: null,
      schemaFingerprint: null,
      testedAt,
    };
  }

  if (isHtml) {
    return {
      ok: false,
      compatible: false,
      healthStatus: 'invalid_response',
      statusLabel: 'Invalid Response (HTML)',
      httpStatus: response.status,
      contentType,
      latencyMs,
      endpointTested: sanitizedEndpointUrl,
      message: 'أعاد المزوّد صفحة HTML بدلاً من استجابة JSON (قد يكون محمياً أو غير متاح).',
      diagnosticDetail: sanitizeProviderErrorText(rawText.slice(0, 240), apiKey),
      authVerified: false,
      regionSupported: false,
      discoveredFields: [],
      suggestedMapping: { nicknamePath: 'nickname' },
      missingCoreFields: [...CORE_REQUIRED_FIELDS],
      extractedPreview: {},
      sanitizedResponsePreview: sanitizeProviderErrorText(rawText.slice(0, 400), apiKey),
      schemaFingerprint: null,
      testedAt,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      compatible: false,
      healthStatus: 'invalid_response',
      statusLabel: 'Invalid JSON',
      httpStatus: response.status,
      contentType,
      latencyMs,
      endpointTested: sanitizedEndpointUrl,
      message: 'الاستجابة ليست بصيغة JSON صالحة.',
      diagnosticDetail: sanitizeProviderErrorText(rawText.slice(0, 240), apiKey),
      authVerified: response.status >= 200 && response.status < 300,
      regionSupported: false,
      discoveredFields: [],
      suggestedMapping: { nicknamePath: 'nickname' },
      missingCoreFields: [...CORE_REQUIRED_FIELDS],
      extractedPreview: {},
      sanitizedResponsePreview: sanitizeProviderErrorText(rawText.slice(0, 400), apiKey),
      schemaFingerprint: null,
      testedAt,
    };
  }

  if (response.status < 200 || response.status >= 300) {
    const classified = classifyProviderHealthStatus({
      ok: false,
      httpStatus: response.status,
      latencyMs,
      contentType,
      error: rawText.slice(0, 240),
    });
    const regionUnsupported = /unsupported region|invalid region/i.test(rawText);
    return {
      ok: false,
      compatible: false,
      healthStatus: classified.healthStatus,
      statusLabel: `${classified.statusLabel} (${response.status})`,
      httpStatus: response.status,
      contentType,
      latencyMs,
      endpointTested: sanitizedEndpointUrl,
      message: regionUnsupported
        ? `المنطقة (${region}) غير مدعومة لدى هذا المزوّد (HTTP ${response.status}).`
        : `أعاد المزوّد خطأ HTTP ${response.status}.`,
      diagnosticDetail: sanitizeProviderErrorText(rawText.slice(0, 300), apiKey),
      authVerified: response.status !== 401 && response.status !== 403,
      regionSupported: !regionUnsupported,
      discoveredFields: extractJsonLeafFields(parsed, apiKey),
      suggestedMapping: { nicknamePath: 'nickname' },
      missingCoreFields: [...CORE_REQUIRED_FIELDS],
      extractedPreview: {},
      sanitizedResponsePreview: redactJsonForPreview(parsed, apiKey) as Record<string, unknown>,
      schemaFingerprint: computeJsonSchemaFingerprint(parsed),
      testedAt,
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      compatible: false,
      healthStatus: 'invalid_response',
      statusLabel: 'Invalid Response Schema',
      httpStatus: response.status,
      contentType,
      latencyMs,
      endpointTested: sanitizedEndpointUrl,
      message: 'استجابة JSON يجب أن تكون كائناً (Object) يحتوي على بيانات اللاعب.',
      authVerified: true,
      regionSupported: false,
      discoveredFields: [],
      suggestedMapping: { nicknamePath: 'nickname' },
      missingCoreFields: [...CORE_REQUIRED_FIELDS],
      extractedPreview: {},
      sanitizedResponsePreview: redactJsonForPreview(parsed, apiKey) as string,
      schemaFingerprint: null,
      testedAt,
    };
  }

  const envelopeErr = isErrorEnvelopePayload(parsed as Record<string, unknown>);
  if (envelopeErr) {
    return {
      ok: false,
      compatible: false,
      healthStatus: 'invalid_response',
      statusLabel: 'Error Payload (HTTP 200)',
      httpStatus: response.status,
      contentType,
      latencyMs,
      endpointTested: sanitizedEndpointUrl,
      message: `أعاد المزوّد HTTP 200 لكن المحتوى يحتوي على خطأ: ${sanitizeProviderErrorText(envelopeErr, apiKey)}`,
      diagnosticDetail: 'HTTP 200 alone is not accepted as healthy when body reports failure.',
      authVerified: true,
      regionSupported: !/unsupported region/i.test(envelopeErr),
      discoveredFields: extractJsonLeafFields(parsed, apiKey),
      suggestedMapping: { nicknamePath: 'nickname' },
      missingCoreFields: [...CORE_REQUIRED_FIELDS],
      extractedPreview: {},
      sanitizedResponsePreview: redactJsonForPreview(parsed, apiKey) as Record<string, unknown>,
      schemaFingerprint: computeJsonSchemaFingerprint(parsed),
      testedAt,
    };
  }

  const discoveredFields = extractJsonLeafFields(parsed, apiKey);
  const suggestedMapping = suggestFieldMapping(discoveredFields);
  const schemaFingerprint = computeJsonSchemaFingerprint(parsed);
  const sanitizedPreview = redactJsonForPreview(parsed, apiKey) as Record<string, unknown>;

  const rawNick = getByDotPath(parsed, suggestedMapping.nicknamePath);
  const rawLevel = getByDotPath(parsed, suggestedMapping.levelPath);
  const rawLikes = getByDotPath(parsed, suggestedMapping.likesPath);
  const rawRegion = getByDotPath(parsed, suggestedMapping.regionPath);
  const rawRank = getByDotPath(parsed, suggestedMapping.rankPath);
  const rawCsRank = getByDotPath(parsed, suggestedMapping.csRankPath);
  const rawGuild = getByDotPath(parsed, suggestedMapping.guildNamePath);
  const rawAvatar = getByDotPath(parsed, suggestedMapping.avatarUrlPath);

  const extractedPreview: Record<string, string | number | null> = {
    nickname: typeof rawNick === 'string' && rawNick.trim() ? rawNick.trim() : null,
    level:
      typeof rawLevel === 'number' || (typeof rawLevel === 'string' && /^\d+$/.test(rawLevel))
        ? Number(rawLevel)
        : null,
    likes:
      typeof rawLikes === 'number' || (typeof rawLikes === 'string' && /^\d+$/.test(rawLikes))
        ? Number(rawLikes)
        : null,
    region: typeof rawRegion === 'string' && rawRegion.trim() ? rawRegion.trim() : null,
    rank:
      typeof rawRank === 'string' || typeof rawRank === 'number'
        ? String(rawRank).trim() || null
        : null,
    csRank:
      typeof rawCsRank === 'string' || typeof rawCsRank === 'number'
        ? String(rawCsRank).trim() || null
        : null,
    guildName: typeof rawGuild === 'string' && rawGuild.trim() ? rawGuild.trim() : null,
    avatar:
      typeof rawAvatar === 'string' || typeof rawAvatar === 'number'
        ? String(rawAvatar).trim() || null
        : null,
  };

  const missingCoreFields = CORE_REQUIRED_FIELDS.filter(
    (key) => extractedPreview[key] === null || extractedPreview[key] === undefined
  );

  // Strict compatibility rule: real nickname AND at least level or likes
  const hasRealPlayer =
    typeof extractedPreview.nickname === 'string' &&
    extractedPreview.nickname.length >= 1 &&
    (extractedPreview.level !== null || extractedPreview.likes !== null);

  if (!hasRealPlayer) {
    return {
      ok: false,
      compatible: false,
      healthStatus: 'invalid_response',
      statusLabel: 'Missing Player Fields',
      httpStatus: response.status,
      contentType,
      latencyMs,
      endpointTested: sanitizedEndpointUrl,
      message:
        'استجاب المزوّد بـ JSON صالح لكن لم يتم العثور على بيانات لاعب حقيقية (الاسم والمستوى/الإعجابات).',
      diagnosticDetail: `Discovered ${discoveredFields.length} fields; missing core player identity fields.`,
      authVerified: true,
      regionSupported: false,
      discoveredFields,
      suggestedMapping,
      missingCoreFields: [...missingCoreFields],
      extractedPreview,
      sanitizedResponsePreview: sanitizedPreview,
      schemaFingerprint,
      testedAt,
    };
  }

  const classified = classifyProviderHealthStatus({
    ok: true,
    httpStatus: response.status,
    latencyMs,
    contentType,
  });

  return {
    ok: true,
    compatible: true,
    healthStatus: classified.healthStatus,
    statusLabel: classified.statusLabel,
    httpStatus: response.status,
    contentType,
    latencyMs,
    endpointTested: sanitizedEndpointUrl,
    message: `تم اكتشاف المزوّد والتحقق من بيانات لاعب حقيقية (${extractedPreview.nickname} · ${latencyMs}ms).`,
    diagnosticDetail: `Discovered ${discoveredFields.length} fields · Schema ${schemaFingerprint}`,
    authVerified: true,
    regionSupported: true,
    discoveredFields,
    suggestedMapping,
    missingCoreFields: [...missingCoreFields],
    extractedPreview,
    sanitizedResponsePreview: sanitizedPreview,
    schemaFingerprint,
    testedAt,
  };
}

/**
 * Computes an internal transparent 0-100 quality score.
 * This score is informational only and NEVER auto-promotes a provider to primary.
 */
export function computeProviderQualityScore(
  provider: Pick<
    ApiProviderPublicConfig,
    | 'successCount'
    | 'failedCount'
    | 'avgLatencyMs'
    | 'lastLatencyMs'
    | 'lastStatus'
    | 'capabilities'
    | 'supportedRegions'
    | 'responseMapping'
  >,
  circuitState: ProviderCircuitState = 'closed'
): { score: number; breakdown: ProviderQualityBreakdown } {
  const okCount = Math.max(0, Number(provider.successCount ?? 0));
  const failCount = Math.max(0, Number(provider.failedCount ?? 0));
  const total = okCount + failCount;

  // 1) Reliability / real check success rate (0..35)
  let reliability = 0;
  if (total > 0) {
    reliability = Math.round((okCount / total) * 35);
  } else if (provider.lastStatus === 'ok') {
    reliability = 28;
  }

  // 2) Data accuracy / mapping completeness (0..25)
  const map = provider.responseMapping || {};
  const mappedCount = [
    map.nicknamePath,
    map.levelPath,
    map.likesPath,
    map.regionPath,
    map.rankPath,
    map.csRankPath,
    map.guildNamePath,
    map.avatarUrlPath,
  ].filter(Boolean).length;
  const capBonus = Math.min(5, Math.floor((provider.capabilities?.length || 0) / 2));
  const dataAccuracy =
    provider.lastStatus === 'ok'
      ? Math.min(25, Math.round((mappedCount / 8) * 20) + capBonus)
      : Math.min(12, Math.round((mappedCount / 8) * 12));

  // 3) Latency (0..15)
  const ms =
    provider.avgLatencyMs && provider.avgLatencyMs > 0
      ? provider.avgLatencyMs
      : provider.lastLatencyMs ?? 0;
  let latency = 0;
  if (ms > 0) {
    if (ms <= 600) latency = 15;
    else if (ms <= 1200) latency = 13;
    else if (ms <= 2000) latency = 10;
    else if (ms <= 2500) latency = 7;
    else if (ms <= 5000) latency = 4;
    else latency = 1;
  }

  // 4) Error rate & circuit stability (0..15)
  let stability = 0;
  if (circuitState === 'open') {
    stability = 0;
  } else if (circuitState === 'half_open') {
    stability = 5;
  } else if (total > 0) {
    const errRate = failCount / total;
    stability = Math.max(0, Math.round((1 - errRate) * 15));
  } else if (provider.lastStatus === 'ok') {
    stability = 12;
  }

  // 5) Region coverage (0..10)
  const regions = Array.isArray(provider.supportedRegions)
    ? provider.supportedRegions.length
    : 0;
  const regionCoverage = Math.min(10, Math.round((regions / 6) * 10));

  const score = Math.max(
    0,
    Math.min(100, reliability + dataAccuracy + latency + stability + regionCoverage)
  );

  return {
    score,
    breakdown: {
      reliability,
      dataAccuracy,
      latency,
      stability,
      regionCoverage,
    },
  };
}
