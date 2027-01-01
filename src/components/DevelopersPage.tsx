import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Clock,
  Code2,
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  FileJson2,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Play,
  Plus,
  RefreshCw,
  ScrollText,
  Search,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Trash2,
  Zap,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiUrl, getAuthHeaders, readJsonSafe } from '../lib/api.ts';
import {
  buildDeveloperRequestUrl,
  CODEGEN_LANGUAGES,
  generateDeveloperCodeSnippet,
  type CodegenAuthMethod,
  type CodegenLanguageId,
} from '../lib/developerCodegen.ts';
import { useI18n, type SupportedLanguage } from '../lib/i18n.ts';
import type {
  AuthUser,
  DeveloperPortalPayload,
  GatewayKeyRow,
  GatewayScope,
} from '../types/krypton.ts';
import {
  DeveloperApiKeysManager,
  type CreateApiKeyPayload,
} from './DeveloperApiKeysManager.tsx';
import {
  DEV_GATE_SESSION_STORAGE_KEY,
  DeveloperGateScreen,
  type DeveloperGateStatusPayload,
} from './DeveloperGateScreen.tsx';
import { DeveloperHackerBackdrop } from './DeveloperHackerBackdrop.tsx';

interface DevelopersPageProps {
  currentUser: AuthUser | null;
  authToken: string | null;
  onRequireAuth: (mode: 'login' | 'register', notice?: string) => void;
  onBackToHome: () => void;
}

type DevSectionId =
  | 'overview'
  | 'keys'
  | 'docs'
  | 'auth'
  | 'playground'
  | 'codegen'
  | 'specs'
  | 'logs'
  | 'status';

type LogStatusFilter = 'all' | 'success' | 'errors';
type PlaygroundEndpoint = '/api/v1/health' | '/api/v1/freefire/account' | '/api/v1/pubg/account';

interface LiveTestOutput {
  ok: boolean;
  status: number;
  statusText: string;
  endpoint: string;
  authMethod: CodegenAuthMethod;
  latencyMs: number;
  headers: {
    limit: string | null;
    remaining: string | null;
    reset: string | null;
    retryAfter: string | null;
  };
  body: unknown;
}

interface DocsResponsePayload {
  documentation: DeveloperPortalPayload['documentation'];
  baseUrl?: string;
  storage?: DeveloperPortalPayload['storage'];
  apiAccessMode?: 'api_key_required' | 'open';
  serviceHealth?: {
    freefire: 'operational' | 'degraded';
    pubg: 'operational' | 'provider_unavailable';
    pubgNote?: string;
  };
  limits: DeveloperPortalPayload['limits'];
}

interface ServiceStatusEntry {
  status: 'operational' | 'degraded' | 'provider_unavailable';
  note: string;
}

interface DeveloperStatusPayload {
  ok: boolean;
  baseUrl: string;
  checkedAt: string;
  latencyMs: number;
  apiAccessPolicy: {
    mode: 'api_key_required' | 'open';
    globalIpRateLimitEnabled: boolean;
    globalIpRateLimitMax: number;
    globalIpRateLimitWindowSec: number;
  };
  storage: NonNullable<DeveloperPortalPayload['storage']>;
  services: {
    apiGateway: ServiceStatusEntry;
    freefireApi: ServiceStatusEntry;
    pubgApi: ServiceStatusEntry;
    authentication: ServiceStatusEntry;
    rateLimiting: ServiceStatusEntry;
    database: ServiceStatusEntry;
  };
}

interface CustomQueryParam {
  id: string;
  key: string;
  value: string;
}

const DEFAULT_BASE_URL = 'https://krypton-ff.vercel.app/api/v1';

const FF_REGIONS = ['AUTO', 'MENA', 'EU', 'IND', 'ID', 'BR', 'VN', 'TH', 'SG', 'RU', 'US', 'NA', 'SAC'];
const PUBG_REGIONS = ['GLOBAL', 'NA', 'EU', 'ASIA', 'KRJP', 'SA', 'ME'];

function formatDateTime(iso: string | null | undefined, lang: SupportedLanguage): string {
  if (!iso) {
    return lang === 'ar' ? 'لا يوجد' : lang === 'fr' ? 'Aucun' : 'Never';
  }
  try {
    const locale = lang === 'ar' ? 'ar-EG' : lang === 'fr' ? 'fr-FR' : 'en-US';
    return new Date(iso).toLocaleString(locale, {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function getStorageLabel(mode: string | undefined, isAr: boolean): string {
  switch (mode) {
    case 'supabase_pg':
      return isAr ? 'Supabase PostgreSQL (جداول دائمة)' : 'Supabase PostgreSQL (persistent tables)';
    case 'supabase_settings':
      return isAr ? 'Supabase app_settings (تخزين دائم)' : 'Supabase app_settings (persistent JSON)';
    case 'local_json':
      return isAr ? 'ملف محلي data/api-gateway.json' : 'Local JSON (data/api-gateway.json)';
    case 'memory_only':
      return isAr ? 'الذاكرة المؤقتة فقط (غير دائم)' : 'In-memory only (ephemeral)';
    default:
      return isAr ? 'غير محدد' : 'Unknown';
  }
}

function downloadJsonFile(filename: string, payload: unknown): void {
  try {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  } catch {
    // Ignore download errors in restricted iframes
  }
}

function getStoredDeveloperGateToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const token = window.sessionStorage.getItem(DEV_GATE_SESSION_STORAGE_KEY);
    return token && token.trim() ? token.trim() : null;
  } catch {
    return null;
  }
}

function getDeveloperGateHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...(extra || {}) };
  const token = getStoredDeveloperGateToken();
  if (token) {
    headers['X-Developer-Gate-Token'] = token;
  }
  return headers;
}

function clearDeveloperGateToken(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(DEV_GATE_SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function DevelopersPage({
  currentUser,
  authToken,
  onRequireAuth,
  onBackToHome,
}: DevelopersPageProps) {
  const { lang, dir } = useI18n();
  const isAr = lang === 'ar';

  // Fail-closed gate state
  const [gateChecking, setGateChecking] = useState(true);
  const [gateStatus, setGateStatus] = useState<DeveloperGateStatusPayload | null>(null);
  const [gateUnlocked, setGateUnlocked] = useState(false);

  // Navigation section
  const [activeSection, setActiveSection] = useState<DevSectionId>('overview');

  // Real data states
  const [portal, setPortal] = useState<DeveloperPortalPayload | null>(null);
  const [docsPayload, setDocsPayload] = useState<DocsResponsePayload | null>(null);
  const [statusPayload, setStatusPayload] = useState<DeveloperStatusPayload | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [externalRevealedKey, setExternalRevealedKey] = useState<string | null>(null);

  // Specs state
  const [activeSpecTab, setActiveSpecTab] = useState<'openapi' | 'postman'>('openapi');
  const [openApiSpec, setOpenApiSpec] = useState<unknown | null>(null);
  const [postmanSpec, setPostmanSpec] = useState<unknown | null>(null);
  const [specsLoading, setSpecsLoading] = useState(false);

  // Shared playground / codegen parameters
  const [endpoint, setEndpoint] = useState<PlaygroundEndpoint>('/api/v1/freefire/account');
  const [authMethod, setAuthMethod] = useState<CodegenAuthMethod>('x-api-key');
  const [uid, setUid] = useState('');
  const [region, setRegion] = useState('AUTO');
  const [extraParams, setExtraParams] = useState<CustomQueryParam[]>([]);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testOutput, setTestOutput] = useState<LiveTestOutput | null>(null);

  // Codegen language state
  const [codegenLang, setCodegenLang] = useState<CodegenLanguageId>('curl');

  // Logs filter state
  const [logSearch, setLogSearch] = useState('');
  const [logStatusFilter, setLogStatusFilter] = useState<LogStatusFilter>('all');
  const [logEndpointFilter, setLogEndpointFilter] = useState('all');
  const [logDateFilter, setLogDateFilter] = useState('');

  // Clipboard feedback
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = useCallback(async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // Ignore clipboard failures
    }
  }, []);

  const forceLockIfGateError = useCallback((status: number, errorCode?: string): boolean => {
    if (
      status === 403 &&
      (errorCode === 'DEV_GATE_REQUIRED' || errorCode === 'DEV_GATE_DISABLED_LOCKED')
    ) {
      clearDeveloperGateToken();
      setGateUnlocked(false);
      setPortal(null);
      setDocsPayload(null);
      setStatusPayload(null);
      setOpenApiSpec(null);
      setPostmanSpec(null);
      return true;
    }
    return false;
  }, []);

  const checkGateStatus = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) {
      setGateChecking(true);
    }
    try {
      const res = await fetch(apiUrl('/api/developer/gate/status'), {
        headers: getDeveloperGateHeaders(),
        credentials: 'include',
        cache: 'no-store',
      });
      const { data } = await readJsonSafe<DeveloperGateStatusPayload>(res);
      if (res.ok && data) {
        setGateStatus(data);
        const unlocked = data.authenticated === true && !data.lockedClosed;
        if (!unlocked) {
          clearDeveloperGateToken();
        }
        // STRICT FAIL-CLOSED: unlock only if backend explicitly confirms authenticated && !lockedClosed
        setGateUnlocked(unlocked);
      } else if (res.status === 401 || res.status === 403) {
        clearDeveloperGateToken();
        setGateUnlocked(false);
        if (data) setGateStatus(data);
      }
    } catch {
      // Don't flip gateUnlocked on transient network errors
    } finally {
      if (!opts?.silent) {
        setGateChecking(false);
      }
    }
  }, []);

  useEffect(() => {
    void checkGateStatus();
  }, [checkGateStatus]);

  const handleGateLogout = useCallback(async () => {
    try {
      await fetch(apiUrl('/api/developer/gate/logout'), {
        method: 'POST',
        headers: getDeveloperGateHeaders(),
        credentials: 'include',
      });
    } finally {
      clearDeveloperGateToken();
      setGateUnlocked(false);
      setPortal(null);
      setDocsPayload(null);
      setStatusPayload(null);
      setOpenApiSpec(null);
      setPostmanSpec(null);
      setTestOutput(null);
      setApiKeyInput('');
      setExternalRevealedKey(null);
      await checkGateStatus();
    }
  }, [checkGateStatus]);

  const loadDocsAndOverview = useCallback(async () => {
    if (!gateUnlocked) return;
    setLoading(true);
    setError(null);
    try {
      const docsRes = await fetch(apiUrl('/api/developer/docs'), {
        headers: getDeveloperGateHeaders(),
        credentials: 'include',
        cache: 'no-store',
      });
      const docsRead = await readJsonSafe<DocsResponsePayload & { errorCode?: string; error?: string }>(
        docsRes
      );
      if (forceLockIfGateError(docsRes.status, docsRead.data?.errorCode)) return;
      if (docsRes.ok && docsRead.data?.documentation) {
        setDocsPayload(docsRead.data);
      }

      if (!currentUser) {
        setPortal(null);
        return;
      }
      const ovRes = await fetch(apiUrl('/api/developer/overview'), {
        headers: getDeveloperGateHeaders(getAuthHeaders(authToken)),
        credentials: 'include',
        cache: 'no-store',
      });
      const ovRead = await readJsonSafe<DeveloperPortalPayload & { errorCode?: string; error?: string }>(
        ovRes
      );
      if (forceLockIfGateError(ovRes.status, ovRead.data?.errorCode)) return;
      if (!ovRes.ok) {
        setError(ovRead.data?.error || (isAr ? 'تعذر تحميل بيانات المطور.' : 'Failed to load developer data.'));
        return;
      }
      if (ovRead.data) setPortal(ovRead.data);
    } catch {
      setError(isAr ? 'تعذر الاتصال بالخادم.' : 'Network error loading developer portal.');
    } finally {
      setLoading(false);
    }
  }, [authToken, currentUser, forceLockIfGateError, gateUnlocked, isAr]);

  useEffect(() => {
    if (gateUnlocked) {
      void loadDocsAndOverview();
    }
  }, [gateUnlocked, loadDocsAndOverview]);

  const loadLiveStatus = useCallback(async () => {
    if (!gateUnlocked) return;
    setStatusLoading(true);
    try {
      const res = await fetch(apiUrl('/api/developer/status'), {
        headers: getDeveloperGateHeaders(),
        credentials: 'include',
        cache: 'no-store',
      });
      const { data } = await readJsonSafe<DeveloperStatusPayload & { errorCode?: string }>(res);
      if (forceLockIfGateError(res.status, data?.errorCode)) return;
      if (res.ok && data?.services) setStatusPayload(data);
    } finally {
      setStatusLoading(false);
    }
  }, [forceLockIfGateError, gateUnlocked]);

  const loadSpecs = useCallback(async () => {
    if (!gateUnlocked) return;
    setSpecsLoading(true);
    try {
      const gateHeaders = getDeveloperGateHeaders();
      const [oaRes, pmRes] = await Promise.all([
        fetch(apiUrl('/api/developer/openapi.json'), { headers: gateHeaders, credentials: 'include', cache: 'no-store' }),
        fetch(apiUrl('/api/developer/postman.json'), { headers: gateHeaders, credentials: 'include', cache: 'no-store' }),
      ]);
      const [oaRead, pmRead] = await Promise.all([
        readJsonSafe<Record<string, unknown> & { errorCode?: string }>(oaRes),
        readJsonSafe<Record<string, unknown> & { errorCode?: string }>(pmRes),
      ]);
      if (
        forceLockIfGateError(oaRes.status, oaRead.data?.errorCode) ||
        forceLockIfGateError(pmRes.status, pmRead.data?.errorCode)
      ) {
        return;
      }
      if (oaRes.ok && oaRead.data) setOpenApiSpec(oaRead.data);
      if (pmRes.ok && pmRead.data) setPostmanSpec(pmRead.data);
    } finally {
      setSpecsLoading(false);
    }
  }, [forceLockIfGateError, gateUnlocked]);

  useEffect(() => {
    if (!gateUnlocked) return;
    if (activeSection === 'status' && !statusPayload) void loadLiveStatus();
    if (activeSection === 'specs' && (!openApiSpec || !postmanSpec)) void loadSpecs();
  }, [activeSection, gateUnlocked, loadLiveStatus, loadSpecs, openApiSpec, postmanSpec, statusPayload]);

  // Unified key manager handlers
  const handleCreateKey = async (payload: CreateApiKeyPayload) => {
    setError(null);
    setNotice(null);
    const res = await fetch(apiUrl('/api/developer/keys'), {
      method: 'POST',
      headers: getDeveloperGateHeaders(
        getAuthHeaders(authToken, { 'Content-Type': 'application/json' })
      ),
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const { data } = await readJsonSafe<{
      key?: GatewayKeyRow;
      plaintextKey?: string;
      error?: string;
      errorCode?: string;
      issues?: Array<{ path?: string; message?: string }>;
    }>(res);
    if (forceLockIfGateError(res.status, data?.errorCode)) return null;
    if (!res.ok || !data?.plaintextKey) {
      const issueDetail = Array.isArray(data?.issues) && data.issues.length > 0
        ? data.issues
            .map((i) => (i.path ? `${i.path}: ${i.message || 'invalid'}` : i.message || ''))
            .filter(Boolean)
            .join(' | ')
        : '';
      const baseError = data?.error || (isAr ? 'تعذر إنشاء مفتاح API.' : 'Unable to create API key.');
      throw new Error(issueDetail && !baseError.includes(issueDetail) ? `${baseError} (${issueDetail})` : baseError);
    }
    setNotice(
      isAr
        ? 'تم إنشاء المفتاح بنجاح. انسخه الآن فلن يُعرض مجدداً.'
        : 'API key created. Copy it now — it will not be shown again.'
    );
    await loadDocsAndOverview();
    return { plaintextKey: data.plaintextKey };
  };

  const handleToggleKey = async (key: GatewayKeyRow) => {
    setError(null);
    const res = await fetch(apiUrl(`/api/developer/keys/${encodeURIComponent(key.id)}`), {
      method: 'PATCH',
      headers: getDeveloperGateHeaders(
        getAuthHeaders(authToken, { 'Content-Type': 'application/json' })
      ),
      credentials: 'include',
      body: JSON.stringify({ enabled: !key.enabled }),
    });
    const { data } = await readJsonSafe<{ error?: string; errorCode?: string }>(res);
    if (forceLockIfGateError(res.status, data?.errorCode)) return;
    if (!res.ok) {
      setError(data?.error || (isAr ? 'تعذر تحديث المفتاح.' : 'Failed to update key.'));
      return;
    }
    await loadDocsAndOverview();
  };

  const handleRevokeKey = async (keyId: string) => {
    setError(null);
    const res = await fetch(apiUrl(`/api/developer/keys/${encodeURIComponent(keyId)}/revoke`), {
      method: 'POST',
      headers: getDeveloperGateHeaders(getAuthHeaders(authToken)),
      credentials: 'include',
    });
    const { data } = await readJsonSafe<{ error?: string; errorCode?: string }>(res);
    if (forceLockIfGateError(res.status, data?.errorCode)) return;
    if (!res.ok) {
      setError(data?.error || (isAr ? 'تعذر إلغاء المفتاح.' : 'Failed to revoke key.'));
      return;
    }
    await loadDocsAndOverview();
  };

  const handleDeleteKey = async (key: GatewayKeyRow) => {
    setError(null);
    const res = await fetch(apiUrl(`/api/developer/keys/${encodeURIComponent(key.id)}`), {
      method: 'DELETE',
      headers: getDeveloperGateHeaders(getAuthHeaders(authToken)),
      credentials: 'include',
    });
    const { data } = await readJsonSafe<{ error?: string; errorCode?: string }>(res);
    if (forceLockIfGateError(res.status, data?.errorCode)) return;
    if (!res.ok) {
      setError(data?.error || (isAr ? 'تعذر حذف المفتاح.' : 'Failed to delete key.'));
      return;
    }
    await loadDocsAndOverview();
  };

  const handleRegenerateKey = async (key: GatewayKeyRow) => {
    setError(null);
    const res = await fetch(
      apiUrl(`/api/developer/keys/${encodeURIComponent(key.id)}/regenerate`),
      {
        method: 'POST',
        headers: getDeveloperGateHeaders(getAuthHeaders(authToken)),
        credentials: 'include',
      }
    );
    const { data } = await readJsonSafe<{
      plaintextKey?: string;
      error?: string;
      errorCode?: string;
    }>(res);
    if (forceLockIfGateError(res.status, data?.errorCode)) return null;
    if (!res.ok) {
      setError(data?.error || (isAr ? 'تعذر تجديد المفتاح.' : 'Failed to regenerate key.'));
      return null;
    }
    if (data?.plaintextKey) {
      setExternalRevealedKey(data.plaintextKey);
    }
    await loadDocsAndOverview();
    return { plaintextKey: data?.plaintextKey };
  };

  const baseUrl = docsPayload?.baseUrl || portal?.documentation.baseUrl || DEFAULT_BASE_URL;
  const docs = portal?.documentation || docsPayload?.documentation || null;
  const storageInfo = portal?.storage || docsPayload?.storage || statusPayload?.storage || null;
  const serviceHealth = portal?.serviceHealth || docsPayload?.serviceHealth;
  const apiAccessMode = statusPayload?.apiAccessPolicy.mode || docsPayload?.apiAccessMode || 'api_key_required';

  const extraParamsMap = useMemo(() => {
    const out: Record<string, string> = {};
    for (const row of extraParams) {
      const k = row.key.trim();
      const v = row.value.trim();
      if (k && v) out[k] = v;
    }
    return out;
  }, [extraParams]);

  const requestUrlPreview = useMemo(
    () =>
      buildDeveloperRequestUrl({
        baseUrl,
        endpoint,
        authMethod,
        uid,
        region,
        extraParams: extraParamsMap,
      }),
    [authMethod, baseUrl, endpoint, extraParamsMap, region, uid]
  );

  const codegenSnippet = useMemo(
    () =>
      generateDeveloperCodeSnippet(codegenLang, {
        baseUrl,
        endpoint,
        authMethod,
        uid,
        region,
        extraParams: extraParamsMap,
      }),
    [authMethod, baseUrl, codegenLang, endpoint, extraParamsMap, region, uid]
  );

  const curlForPlayground = useMemo(
    () =>
      generateDeveloperCodeSnippet('curl', {
        baseUrl,
        endpoint,
        authMethod,
        uid,
        region,
        extraParams: extraParamsMap,
      }),
    [authMethod, baseUrl, endpoint, extraParamsMap, region, uid]
  );

  const handleRunPlayground = async (e: React.FormEvent) => {
    e.preventDefault();
    if (testing) return;
    setTesting(true);
    setError(null);
    setTestOutput(null);
    try {
      const res = await fetch(apiUrl('/api/developer/test'), {
        method: 'POST',
        credentials: 'include',
        headers: getDeveloperGateHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          apiKey: apiKeyInput.trim() || undefined,
          authMethod,
          endpoint,
          uid: uid.trim() || undefined,
          region: region.trim() || undefined,
          queryParams: Object.keys(extraParamsMap).length > 0 ? extraParamsMap : undefined,
        }),
      });
      const { data } = await readJsonSafe<{
        ok?: boolean;
        status?: number;
        statusText?: string;
        endpoint?: string;
        authMethod?: CodegenAuthMethod;
        latencyMs?: number;
        headers?: LiveTestOutput['headers'];
        data?: unknown;
        error?: string;
        errorCode?: string;
      }>(res);
      if (forceLockIfGateError(res.status, data?.errorCode)) return;
      if (!res.ok && !data?.headers) {
        setError(data?.error || (isAr ? 'فشل تنفيذ الطلب التجريبي.' : 'Live test request failed.'));
        return;
      }
      setTestOutput({
        ok: Boolean(data?.ok),
        status: data?.status ?? res.status,
        statusText: data?.statusText ?? res.statusText,
        endpoint: data?.endpoint ?? endpoint,
        authMethod: data?.authMethod ?? authMethod,
        latencyMs: data?.latencyMs ?? 0,
        headers: data?.headers ?? { limit: null, remaining: null, reset: null, retryAfter: null },
        body: data?.data ?? data,
      });
      if (currentUser) void loadDocsAndOverview();
    } catch {
      setError(isAr ? 'تعذر الاتصال بخادم الاختبار.' : 'Unable to reach live tester.');
    } finally {
      setTesting(false);
    }
  };

  const filteredLogs = useMemo(() => {
    const logs = portal?.recentLogs || [];
    const q = logSearch.trim().toLowerCase();
    return logs.filter((log) => {
      if (logStatusFilter === 'success' && !log.success) return false;
      if (logStatusFilter === 'errors' && log.success) return false;
      if (logEndpointFilter !== 'all' && log.endpoint !== logEndpointFilter) return false;
      if (logDateFilter && !log.timestamp.startsWith(logDateFilter)) return false;
      if (!q) return true;
      return (
        log.endpoint.toLowerCase().includes(q) ||
        log.keyPrefix.toLowerCase().includes(q) ||
        (log.errorCode || '').toLowerCase().includes(q) ||
        String(log.status).includes(q)
      );
    });
  }, [logDateFilter, logEndpointFilter, logSearch, logStatusFilter, portal?.recentLogs]);

  const navItems: Array<{ id: DevSectionId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: isAr ? 'نظرة عامة' : 'Overview', icon: LayoutDashboard },
    { id: 'keys', label: isAr ? 'مفاتيح API' : 'API Keys', icon: KeyRound },
    { id: 'docs', label: isAr ? 'التوثيق' : 'API Docs', icon: BookOpen },
    { id: 'auth', label: isAr ? 'المصادقة' : 'Authentication', icon: Lock },
    { id: 'playground', label: isAr ? 'المختبر الحي' : 'Playground', icon: Play },
    { id: 'codegen', label: isAr ? 'أكواد 14 لغة' : 'Code Gen (14)', icon: Code2 },
    { id: 'specs', label: 'OpenAPI / Postman', icon: FileJson2 },
    { id: 'logs', label: isAr ? 'السجلات' : 'Usage & Logs', icon: ScrollText },
    { id: 'status', label: isAr ? 'حالة الخدمات' : 'API Status', icon: Activity },
  ];

  // Gate checking splash
  if (gateChecking) {
    return (
      <div className="relative min-h-[calc(100vh-4rem)] w-full flex items-center justify-center bg-[#030504] text-[#00FF87]">
        <DeveloperHackerBackdrop />
        <div className="relative z-10 flex items-center gap-3 rounded-xl border border-[#00FF87]/30 bg-[#050907]/90 px-5 py-4 font-mono text-xs">
          <RefreshCw className="h-4 w-4 animate-spin" />
          <span>{isAr ? 'جاري التحقق من بوابة الحماية...' : 'VERIFYING_DEV_GATE...'}</span>
        </div>
      </div>
    );
  }

  // Strictly lock UI when not authenticated or lockedClosed
  if (!gateUnlocked) {
    return (
      <DeveloperGateScreen
        lang={lang}
        status={gateStatus}
        onAuthenticated={(payload) => {
          setGateUnlocked(true);
          setGateChecking(false);
          setGateStatus((prev) =>
            prev
              ? { ...prev, authenticated: true, lockedClosed: false }
              : {
                  ok: true,
                  enabled: true,
                  lockedClosed: false,
                  configured: true,
                  expired: false,
                  revoked: false,
                  consumed: false,
                  authenticated: true,
                  usageMode: 'multi',
                  expiresAt: null,
                  sessionTtlMinutes: payload?.expiresInSeconds
                    ? Math.round(payload.expiresInSeconds / 60)
                    : 120,
                  maxAttempts: 5,
                  lockoutMinutes: 15,
                }
          );
        }}
        onBackHome={onBackToHome}
        onRefreshStatus={() => {
          void checkGateStatus();
        }}
      />
    );
  }

  const renderStatusBadge = (status: ServiceStatusEntry['status'] | undefined) => {
    if (status === 'operational') {
      return (
        <span className="inline-flex items-center gap-1 rounded border border-[#00FF87]/40 bg-[#00FF87]/10 px-2 py-0.5 font-mono text-[10px] font-bold text-[#00FF87]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#00FF87]" />
          OPERATIONAL
        </span>
      );
    }
    if (status === 'provider_unavailable') {
      return (
        <span className="inline-flex items-center gap-1 rounded border border-[#FFB347]/40 bg-[#FFB347]/10 px-2 py-0.5 font-mono text-[10px] font-bold text-[#FFB347]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#FFB347]" />
          503 UNAVAILABLE
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded border border-[#FF4757]/40 bg-[#FF4757]/10 px-2 py-0.5 font-mono text-[10px] font-bold text-[#FF8C96]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#FF4757]" />
        DEGRADED
      </span>
    );
  };

  const regionOptions = endpoint === '/api/v1/pubg/account' ? PUBG_REGIONS : FF_REGIONS;
  const activeSpecObj = activeSpecTab === 'openapi' ? openApiSpec : postmanSpec;

  return (
    <div
      dir={dir}
      className="relative min-h-[calc(100vh-4rem)] w-full bg-[#030504] text-[#E6FFF2] overflow-x-clip"
    >
      <DeveloperHackerBackdrop />

      <div className="relative z-10 mx-auto max-w-[1440px] px-3 sm:px-6 py-5 sm:py-7">
        {/* Top Terminal Bar */}
        <header className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#00FF87]/25 bg-[#050907]/90 px-4 py-3 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#00FF87]/40 bg-[#00FF87]/10 text-[#00FF87]">
              <Terminal className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-mono text-base sm:text-lg font-black tracking-tight text-[#00FF87]">
                  KRYPTON_DEV_CENTER
                </h1>
                <span className="rounded border border-[#FF6B00]/45 bg-[#FF6B00]/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#FF8C33]">
                  v1.0 REST
                </span>
                {gateStatus?.enabled && (
                  <span className="inline-flex items-center gap-1 rounded border border-[#00FF87]/30 bg-[#00FF87]/10 px-1.5 py-0.5 font-mono text-[10px] text-[#00FF87]">
                    <ShieldCheck className="h-3 w-3" />
                    GATE LOCKED
                  </span>
                )}
              </div>
              <div dir="ltr" className="truncate font-mono text-[11px] text-[#6AA885]">
                {baseUrl}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadDocsAndOverview()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#00FF87]/25 bg-[#030604] px-3 py-1.5 font-mono text-[11px] text-[#A2DFBD] hover:border-[#00FF87] hover:text-[#00FF87] disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{isAr ? 'تحديث' : 'SYNC'}</span>
            </button>
            {gateStatus?.enabled && (
              <button
                type="button"
                onClick={() => void handleGateLogout()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#FF4757]/40 bg-[#FF4757]/10 px-3 py-1.5 font-mono text-[11px] text-[#FF8C96] hover:bg-[#FF4757]/20 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{isAr ? 'قفل البوابة' : 'LOCK'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onBackToHome}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#030604] px-3 py-1.5 font-mono text-[11px] text-[#CBD5E1] hover:border-[#FF6B00]/60 hover:text-[#FF8C33] cursor-pointer"
            >
              {isAr ? <ArrowRight className="h-3.5 w-3.5" /> : <ArrowLeft className="h-3.5 w-3.5" />}
              <span>{isAr ? 'الرئيسية' : 'HOME'}</span>
            </button>
          </div>
        </header>

        {/* Alerts */}
        {error && (
          <div className="mb-4 flex items-center gap-2 rounded-lg border border-[#FF4757]/45 bg-[#FF4757]/10 px-4 py-2.5 font-mono text-xs text-[#FF9BA3]">
            <ShieldAlert className="h-4 w-4 shrink-0 text-[#FF4757]" />
            <span>{error}</span>
          </div>
        )}
        {notice && (
          <div className="mb-4 flex items-center gap-2 rounded-lg border border-[#00FF87]/40 bg-[#00FF87]/10 px-4 py-2.5 font-mono text-xs text-[#00FF87]">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {/* Mobile Horizontal Tabs */}
        <nav
          aria-label="Developer Center Navigation"
          className="mb-4 flex lg:hidden gap-1.5 overflow-x-auto pb-2"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'border-[#00FF87] bg-[#00FF87]/15 text-[#00FF87]'
                    : 'border-[#00FF87]/15 bg-[#050907]/85 text-[#82BDA0] hover:border-[#00FF87]/45'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Main Workspace Grid (Sidebar + Active Panel) */}
        <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-5 items-start">
          {/* Desktop Sidebar */}
          <aside className="hidden lg:block sticky top-20 rounded-xl border border-[#00FF87]/25 bg-[#050907]/92 p-3 backdrop-blur-md space-y-1">
            <div className="px-2.5 pb-2 font-mono text-[10px] uppercase tracking-[0.2em] text-[#4D7561]">
              {isAr ? 'أقسام المركز' : 'MODULES'}
            </div>
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveSection(item.id)}
                  className={`w-full flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left font-mono text-xs transition-all cursor-pointer ${
                    active
                      ? 'border-[#00FF87]/60 bg-[#00FF87]/12 text-[#00FF87] shadow-[0_0_20px_rgba(0,255,135,0.08)]'
                      : 'border-transparent text-[#82BDA0] hover:border-[#00FF87]/20 hover:bg-white/[0.03] hover:text-[#E6FFF2]'
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#FF8C33]' : ''}`} />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}

            <div className="mt-3 pt-3 border-t border-[#00FF87]/15 px-2.5 space-y-2 font-mono text-[10px] text-[#6AA885]">
              <div className="flex items-center justify-between">
                <span>POLICY</span>
                <span className={apiAccessMode === 'open' ? 'text-[#FFB347]' : 'text-[#00FF87]'}>
                  {apiAccessMode === 'open' ? 'OPEN' : 'KEY_REQ'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>STORE</span>
                <span className="text-[#E6FFF2]">{storageInfo?.mode || '...'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>PUBG</span>
                <span className={serviceHealth?.pubg === 'operational' ? 'text-[#00FF87]' : 'text-[#FFB347]'}>
                  {serviceHealth?.pubg === 'operational' ? 'ONLINE' : '503'}
                </span>
              </div>
            </div>
          </aside>

          {/* Active Section Panel */}
          <main className="min-w-0 space-y-5">
            {/* 1. OVERVIEW */}
            {activeSection === 'overview' && (
              <section className="space-y-4">
                <div className="rounded-xl border border-[#00FF87]/30 bg-[#050907]/90 p-5 sm:p-6">
                  <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#FF8C33]">
                    {isAr ? 'بوابة KRYPTON API الإنتاجية' : 'KRYPTON PRODUCTION REST GATEWAY'}
                  </div>
                  <h2 className="mt-1 font-mono text-xl sm:text-2xl font-black text-[#E6FFF2]">
                    {isAr ? 'مركز المطورين والـ API' : 'API Developer Center'}
                  </h2>
                  <p className="mt-2 max-w-3xl text-sm text-[#91C4A9]">
                    {isAr
                      ? 'اربط بوتاتك وتطبيقاتك بخدمات فحص Free Fire وPUBG Mobile عبر بوابة REST JSON محمية بمفاتيح مشفرة وحدود طلبات دقيقة.'
                      : 'Connect your bots, apps, and dashboards to KRYPTON account lookup APIs with HMAC-hashed keys, strict scopes, and real-time rate limiting.'}
                  </p>

                  {/* Base URL Copy Box */}
                  <div className="mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-[#00FF87]/25 bg-[#030604] p-3">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#6AA885]">
                      BASE URL
                    </span>
                    <code dir="ltr" className="flex-1 min-w-[200px] font-mono text-xs sm:text-sm text-[#00FF87] select-all">
                      {baseUrl}
                    </code>
                    <button
                      type="button"
                      onClick={() => void handleCopy('base-url', baseUrl)}
                      className="inline-flex items-center gap-1 rounded-md border border-[#00FF87]/35 bg-[#00FF87]/10 px-2.5 py-1.5 font-mono text-[11px] text-[#00FF87] hover:bg-[#00FF87]/20 cursor-pointer"
                    >
                      {copiedId === 'base-url' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedId === 'base-url' ? (isAr ? 'تم النسخ' : 'Copied') : isAr ? 'نسخ' : 'Copy'}
                    </button>
                  </div>
                </div>

                {/* Real DB Stats Grid */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="rounded-xl border border-[#00FF87]/25 bg-[#050907]/90 p-4">
                    <div className="font-mono text-[10px] uppercase text-[#6AA885]">
                      {isAr ? 'المفاتيح النشطة' : 'Active Keys'}
                    </div>
                    <div className="mt-1 font-mono text-2xl font-black text-[#00FF87] tabular-nums">
                      {portal ? portal.summary.activeKeys : currentUser ? '0' : '—'}
                    </div>
                    <div className="mt-1 font-mono text-[10px] text-[#4D7561]">
                      {portal ? `${portal.summary.totalKeys} total` : isAr ? 'سجّل الدخول لعرض مفاتيحك' : 'Sign in for keys'}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#00FF87]/25 bg-[#050907]/90 p-4">
                    <div className="font-mono text-[10px] uppercase text-[#6AA885]">
                      {isAr ? 'إجمالي الطلبات' : 'Total Requests'}
                    </div>
                    <div className="mt-1 font-mono text-2xl font-black text-[#FF8C33] tabular-nums">
                      {portal ? portal.summary.totalRequests : '—'}
                    </div>
                    <div className="mt-1 font-mono text-[10px] text-[#4D7561]">
                      {portal ? `${portal.summary.requestsToday} today` : 'Real DB counter'}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#00FF87]/25 bg-[#050907]/90 p-4">
                    <div className="font-mono text-[10px] uppercase text-[#6AA885]">
                      {isAr ? 'نسبة النجاح' : 'Success Rate'}
                    </div>
                    <div className="mt-1 font-mono text-2xl font-black text-[#E6FFF2] tabular-nums">
                      {portal ? `${portal.summary.successRate}%` : '—'}
                    </div>
                    <div className="mt-1 font-mono text-[10px] text-[#4D7561]">
                      {portal ? `${portal.summary.totalFailures} failed` : 'HTTP 2xx ratio'}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#00FF87]/25 bg-[#050907]/90 p-4">
                    <div className="font-mono text-[10px] uppercase text-[#6AA885]">
                      {isAr ? 'متوسط الاستجابة' : 'Avg Latency'}
                    </div>
                    <div className="mt-1 font-mono text-2xl font-black text-[#00FF87] tabular-nums">
                      {portal ? `${portal.summary.avgLatencyMs}ms` : '—'}
                    </div>
                    <div className="mt-1 font-mono text-[10px] text-[#4D7561]">
                      {storageInfo ? storageInfo.mode : 'backend'}
                    </div>
                  </div>
                </div>

                {/* Quick Storage & Access Summary */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="rounded-xl border border-[#00FF87]/20 bg-[#050907]/90 p-4 space-y-2">
                    <div className="flex items-center gap-2 font-mono text-xs font-bold text-[#FF8C33]">
                      <Database className="h-4 w-4" />
                      <span>{isAr ? 'تخزين البيانات الفعلي' : 'Real Storage Backend'}</span>
                    </div>
                    <div className="font-mono text-xs text-[#E6FFF2]">
                      {getStorageLabel(storageInfo?.mode, isAr)}
                    </div>
                    <div className="font-mono text-[11px] text-[#6AA885]">
                      {storageInfo?.hashingScheme || 'HMAC-SHA256 (hmac_v1) + legacy SHA-256 verification'}
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#00FF87]/20 bg-[#050907]/90 p-4 space-y-2">
                    <div className="flex items-center gap-2 font-mono text-xs font-bold text-[#00FF87]">
                      <Zap className="h-4 w-4" />
                      <span>{isAr ? 'انتقال سريع' : 'Quick Actions'}</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveSection('keys')}
                        className="rounded-lg bg-[#FF6B00] px-3 py-1.5 font-mono text-[11px] font-bold text-[#030504] hover:bg-[#FF8C33] cursor-pointer"
                      >
                        {isAr ? 'إدارة المفاتيح' : 'Manage API Keys'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveSection('playground')}
                        className="rounded-lg border border-[#00FF87]/40 bg-[#00FF87]/10 px-3 py-1.5 font-mono text-[11px] font-bold text-[#00FF87] hover:bg-[#00FF87]/20 cursor-pointer"
                      >
                        {isAr ? 'تشغيل المختبر' : 'Open Playground'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveSection('codegen')}
                        className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 font-mono text-[11px] text-[#CBD5E1] hover:border-[#00FF87]/40 cursor-pointer"
                      >
                        {isAr ? 'توليد كود (14 لغة)' : '14-Lang Code Gen'}
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* 2. API KEYS (Unified Component) */}
            {activeSection === 'keys' && (
              <section className="space-y-4">
                {portal && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                    {[
                      { label: isAr ? 'الإجمالي' : 'Total', val: portal.summary.totalKeys, tone: 'text-[#E6FFF2]' },
                      { label: isAr ? 'نشط' : 'Active', val: portal.summary.activeKeys, tone: 'text-[#00FF87]' },
                      { label: isAr ? 'معطل' : 'Disabled', val: portal.summary.disabledKeys, tone: 'text-[#FFB347]' },
                      { label: isAr ? 'ملغى' : 'Revoked', val: portal.summary.revokedKeys, tone: 'text-[#FF8C96]' },
                      { label: isAr ? 'منتهي' : 'Expired', val: portal.summary.expiredKeys, tone: 'text-[#94A3B8]' },
                      { label: isAr ? 'متوسط التأخير' : 'Avg Latency', val: `${portal.summary.avgLatencyMs}ms`, tone: 'text-[#FF8C33]' },
                    ].map((card) => (
                      <div key={card.label} className="rounded-lg border border-[#00FF87]/20 bg-[#050907]/90 p-3">
                        <div className="font-mono text-[10px] text-[#6AA885]">{card.label}</div>
                        <div className={`mt-1 font-mono text-lg font-bold tabular-nums ${card.tone}`}>{card.val}</div>
                      </div>
                    ))}
                  </div>
                )}

                {!currentUser ? (
                  <div className="rounded-xl border border-[#FF6B00]/40 bg-[#050907]/92 p-6 text-center space-y-3">
                    <KeyRound className="mx-auto h-9 w-9 text-[#FF8C33]" />
                    <h3 className="font-mono text-base font-bold text-[#E6FFF2]">
                      {isAr ? 'سجّل الدخول لإدارة مفاتيح API الخاصة بك' : 'Sign In to Manage Your API Keys'}
                    </h3>
                    <p className="mx-auto max-w-md text-xs text-[#91C4A9]">
                      {isAr
                        ? 'يتم ربط كل مفتاح API بحسابك الشخصي وتطبيق عزل صارم للبيانات (IDOR-Safe) مع حدود استخدام دقيقة.'
                        : 'Each API key is strictly scoped to your authenticated user account with per-key rate limits and revocation controls.'}
                    </p>
                    <div className="flex flex-wrap justify-center gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => onRequireAuth('login')}
                        className="rounded-lg bg-[#FF6B00] px-4 py-2 font-mono text-xs font-bold text-[#030504] hover:bg-[#FF8C33] cursor-pointer"
                      >
                        {isAr ? 'تسجيل الدخول' : 'Sign In'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onRequireAuth('register')}
                        className="rounded-lg border border-[#00FF87]/40 bg-[#00FF87]/10 px-4 py-2 font-mono text-xs font-bold text-[#00FF87] hover:bg-[#00FF87]/20 cursor-pointer"
                      >
                        {isAr ? 'إنشاء حساب' : 'Register'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <DeveloperApiKeysManager
                      keys={portal?.keys || []}
                      loading={loading}
                      lang={lang}
                      maxRateLimit={portal?.limits.maxRateLimitPerMinute || 60}
                      maxKeys={portal?.limits.maxKeysPerUser || 10}
                      variant="hacker"
                      onCreate={handleCreateKey}
                      onToggleEnabled={handleToggleKey}
                      onRevoke={handleRevokeKey}
                      onDelete={handleDeleteKey}
                      onRegenerate={handleRegenerateKey}
                      externalRevealedKey={externalRevealedKey}
                      onClearExternalRevealedKey={() => setExternalRevealedKey(null)}
                      onUseInTester={(plainKey) => {
                        setApiKeyInput(plainKey);
                        setActiveSection('playground');
                      }}
                    />
                  </div>
                )}
              </section>
            )}

            {/* 3. API DOCUMENTATION */}
            {activeSection === 'docs' && (
              <section className="space-y-4">
                <div className="rounded-xl border border-[#00FF87]/25 bg-[#050907]/92 p-5 space-y-3">
                  <h2 className="font-mono text-lg font-bold text-[#00FF87]">
                    {isAr ? 'توثيق نقاط النهاية الحقيقية' : 'REST API Documentation'}
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 font-mono text-xs">
                    <div className="rounded-lg border border-[#00FF87]/15 bg-[#030604] p-3">
                      <div className="text-[10px] text-[#6AA885]">PROTOCOL / FORMAT</div>
                      <div className="mt-1 text-[#E6FFF2]">HTTPS · JSON</div>
                    </div>
                    <div className="rounded-lg border border-[#00FF87]/15 bg-[#030604] p-3">
                      <div className="text-[10px] text-[#6AA885]">AUTH HEADERS</div>
                      <div className="mt-1 text-[#00FF87]">X-API-Key / Bearer</div>
                    </div>
                    <div className="rounded-lg border border-[#00FF87]/15 bg-[#030604] p-3">
                      <div className="text-[10px] text-[#6AA885]">CACHE / CORS</div>
                      <div className="mt-1 text-[#E6FFF2]">Provider TTL · JSON</div>
                    </div>
                    <div className="rounded-lg border border-[#00FF87]/15 bg-[#030604] p-3">
                      <div className="text-[10px] text-[#6AA885]">SCOPES</div>
                      <div className="mt-1 text-[#FF8C33]">lookup · stats · pubg</div>
                    </div>
                  </div>
                </div>

                {/* Free Fire Endpoint Card */}
                <div className="rounded-xl border border-[#00FF87]/30 bg-[#050907]/92 p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-mono text-xs sm:text-sm">
                      <span className="rounded bg-[#00FF87]/20 px-2 py-0.5 font-bold text-[#00FF87]">GET</span>
                      <code dir="ltr" className="text-[#E6FFF2] font-bold">/api/v1/freefire/account</code>
                    </div>
                    {renderStatusBadge(serviceHealth?.freefire || 'operational')}
                  </div>
                  <p className="text-xs text-[#91C4A9]">
                    {isAr
                      ? 'استرجاع بيانات حساب Free Fire (الاسم، المستوى، الإعجابات، الرتب، العشيرة) عبر UID والمنطقة.'
                      : 'Fetch Free Fire player profile, level, likes, rank, and guild metadata by UID and region.'}
                  </p>
                  <div className="font-mono text-[11px] text-[#CBD5E1] space-y-1">
                    <div>
                      <span className="text-[#6AA885]">Scope:</span> <span className="text-[#FF8C33]">lookup</span>{' '}
                      <span className="text-[#6AA885]">(alias: freefire:read)</span>
                    </div>
                    <div>
                      <span className="text-[#6AA885]">Query:</span> <code>uid</code> (required, 6–12 digits), <code>region</code> (optional, default <code>AUTO</code>)
                    </div>
                  </div>
                </div>

                {/* PUBG Mobile Endpoint Card */}
                <div className="rounded-xl border border-[#FFB347]/35 bg-[#050907]/92 p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-mono text-xs sm:text-sm">
                      <span className="rounded bg-[#00FF87]/20 px-2 py-0.5 font-bold text-[#00FF87]">GET</span>
                      <code dir="ltr" className="text-[#E6FFF2] font-bold">/api/v1/pubg/account</code>
                    </div>
                    {renderStatusBadge(serviceHealth?.pubg || 'provider_unavailable')}
                  </div>
                  <p className="text-xs text-[#91C4A9]">
                    {isAr
                      ? 'استعلام حساب PUBG Mobile عبر معرف اللاعب والمنطقة.'
                      : 'Lookup PUBG Mobile player account data by UID/ID and region.'}
                  </p>
                  {serviceHealth?.pubg !== 'operational' && (
                    <div className="rounded-lg border border-[#FFB347]/40 bg-[#FFB347]/10 px-3 py-2 font-mono text-[11px] text-[#FFD1A1]">
                      {serviceHealth?.pubgNote ||
                        (isAr
                          ? 'ملاحظة: يرجع هذا المسار HTTP 503 PROVIDER_UNAVAILABLE طالما لم يتم تفعيل مزوّد PUBG في لوحة الإدارة.'
                          : 'Note: Returns HTTP 503 PROVIDER_UNAVAILABLE until an active PUBG Mobile provider is configured in Admin.')}
                    </div>
                  )}
                  <div className="font-mono text-[11px] text-[#CBD5E1] space-y-1">
                    <div>
                      <span className="text-[#6AA885]">Scope:</span> <span className="text-[#FF8C33]">pubg</span>{' '}
                      <span className="text-[#6AA885]">(alias: pubg:read)</span>
                    </div>
                    <div>
                      <span className="text-[#6AA885]">Query:</span> <code>uid</code> (required, 2–32 chars), <code>region</code> (optional, default <code>GLOBAL</code>)
                    </div>
                  </div>
                </div>

                {/* Health Endpoint Card */}
                <div className="rounded-xl border border-[#00FF87]/25 bg-[#050907]/92 p-5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-mono text-xs sm:text-sm">
                      <span className="rounded bg-[#00FF87]/20 px-2 py-0.5 font-bold text-[#00FF87]">GET</span>
                      <code dir="ltr" className="text-[#E6FFF2] font-bold">/api/v1/health</code>
                    </div>
                    {renderStatusBadge('operational')}
                  </div>
                  <div className="font-mono text-[11px] text-[#CBD5E1]">
                    <span className="text-[#6AA885]">Scope:</span> <span className="text-[#FF8C33]">stats</span>{' '}
                    <span className="text-[#6AA885]">(alias: stats:read)</span> ·{' '}
                    {isAr ? 'التحقق من حالة البوابة وحدود المفتاح.' : 'Verify gateway availability and key rate-limit headers.'}
                  </div>
                </div>

                {/* Error Codes Table */}
                {docs?.errorCodes && docs.errorCodes.length > 0 && (
                  <div className="rounded-xl border border-[#00FF87]/25 bg-[#050907]/92 overflow-hidden">
                    <div className="border-b border-[#00FF87]/15 px-4 py-3 font-mono text-xs font-bold text-[#E6FFF2]">
                      {isAr ? 'رموز أخطاء HTTP' : 'HTTP Error Codes'}
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left font-mono text-[11px]">
                        <thead className="bg-[#030604] text-[#6AA885]">
                          <tr>
                            <th className="px-4 py-2.5">HTTP</th>
                            <th className="px-4 py-2.5">Error Code</th>
                            <th className="px-4 py-2.5">Description</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#00FF87]/10">
                          {docs.errorCodes.map((err) => (
                            <tr key={`${err.status}-${err.code}`}>
                              <td className="px-4 py-2 text-[#FF8C33] font-bold">{err.status}</td>
                              <td className="px-4 py-2 text-[#00FF87]">{err.code}</td>
                              <td className="px-4 py-2 text-[#CBD5E1]">{err.desc}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Real Response Examples */}
                {docs?.responseExamples && docs.responseExamples.length > 0 && (
                  <div className="space-y-3">
                    {docs.responseExamples.map((ex) => (
                      <div key={`${ex.path}-${ex.status}`} className="rounded-xl border border-[#00FF87]/20 bg-[#050907]/92 overflow-hidden">
                        <div className="flex items-center justify-between border-b border-[#00FF87]/15 px-4 py-2.5 font-mono text-[11px]">
                          <span className="text-[#E6FFF2]">{ex.path}</span>
                          <span className={ex.status < 300 ? 'text-[#00FF87]' : 'text-[#FFB347]'}>
                            HTTP {ex.status}
                          </span>
                        </div>
                        <pre dir="ltr" className="overflow-x-auto bg-[#030504] p-4 font-mono text-[11px] text-[#A2DFBD]">
                          {JSON.stringify(ex.body, null, 2)}
                        </pre>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* 4. AUTHENTICATION */}
            {activeSection === 'auth' && (
              <section className="rounded-xl border border-[#00FF87]/25 bg-[#050907]/92 p-5 space-y-4">
                <h2 className="font-mono text-lg font-bold text-[#00FF87]">
                  {isAr ? 'آلية المصادقة للـ API' : 'API Authentication'}
                </h2>
                <p className="text-sm text-[#91C4A9]">
                  {isAr
                    ? 'يدعم KRYPTON API Gateway طريقتين آمنتين فقط عبر ترويسات HTTP. يتم رفض المفاتيح داخل روابط Query String لمنع تسربها في السجلات والمتصفح.'
                    : 'KRYPTON API Gateway accepts two secure HTTP header authentication methods. Query-string API keys are intentionally rejected to prevent leakage in browser histories and access logs.'}
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="rounded-lg border border-[#00FF87]/25 bg-[#030604] p-4 space-y-2">
                    <div className="font-mono text-xs font-bold text-[#00FF87]">1. X-API-Key Header</div>
                    <pre dir="ltr" className="rounded bg-[#050907] p-3 font-mono text-[11px] text-[#E6FFF2] overflow-x-auto">
                      X-API-Key: YOUR_API_KEY
                    </pre>
                  </div>
                  <div className="rounded-lg border border-[#FF6B00]/30 bg-[#030604] p-4 space-y-2">
                    <div className="font-mono text-xs font-bold text-[#FF8C33]">2. Authorization Bearer Header</div>
                    <pre dir="ltr" className="rounded bg-[#050907] p-3 font-mono text-[11px] text-[#E6FFF2] overflow-x-auto">
                      Authorization: Bearer YOUR_API_KEY
                    </pre>
                  </div>
                </div>

                <div className="rounded-lg border border-[#FFB347]/35 bg-[#FFB347]/10 p-3.5 text-xs text-[#FFD1A1] space-y-1">
                  <div className="font-mono font-bold">
                    {isAr ? 'فصل أمني صارم:' : 'Strict Security Separation:'}
                  </div>
                  <p>
                    {isAr
                      ? 'كود الدخول الخاص بصفحة /developers (Developer Access Code) لا يُقبل أبداً كمفتاح API في مسارات /api/v1/*. والطلبات الخارجية بمفتاح API صالح لا تتطلب كود البوابة.'
                      : 'The /developers portal access code is NEVER accepted as an API key on /api/v1/*. External API requests with a valid API key NEVER require the portal gate cookie.'}
                  </p>
                </div>
              </section>
            )}

            {/* 5. LIVE PLAYGROUND */}
            {activeSection === 'playground' && (
              <section className="space-y-4">
                <form
                  onSubmit={(e) => void handleRunPlayground(e)}
                  className="rounded-xl border border-[#00FF87]/30 bg-[#050907]/92 p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-mono text-lg font-bold text-[#00FF87]">
                      {isAr ? 'مختبر الطلبات المباشر (Live Playground)' : 'Live API Playground'}
                    </h2>
                    <span className="rounded border border-[#00FF87]/30 bg-[#00FF87]/10 px-2 py-0.5 font-mono text-[10px] text-[#00FF87]">
                      METHOD: GET
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <label className="space-y-1 text-[11px] font-mono text-[#82BDA0]">
                      <span>ENDPOINT</span>
                      <select
                        value={endpoint}
                        onChange={(e) => {
                          const next = e.target.value as PlaygroundEndpoint;
                          setEndpoint(next);
                          setRegion(next === '/api/v1/pubg/account' ? 'GLOBAL' : 'AUTO');
                        }}
                        className="w-full rounded-lg border border-[#00FF87]/30 bg-[#030604] px-3 py-2 text-xs text-[#E6FFF2]"
                      >
                        <option value="/api/v1/freefire/account">/api/v1/freefire/account</option>
                        <option value="/api/v1/pubg/account">/api/v1/pubg/account</option>
                        <option value="/api/v1/health">/api/v1/health</option>
                      </select>
                    </label>

                    <label className="space-y-1 text-[11px] font-mono text-[#82BDA0]">
                      <span>AUTH METHOD</span>
                      <select
                        value={authMethod}
                        onChange={(e) => setAuthMethod(e.target.value as CodegenAuthMethod)}
                        className="w-full rounded-lg border border-[#00FF87]/30 bg-[#030604] px-3 py-2 text-xs text-[#E6FFF2]"
                      >
                        <option value="x-api-key">X-API-Key</option>
                        <option value="bearer">Authorization: Bearer</option>
                      </select>
                    </label>

                    <label className="space-y-1 text-[11px] font-mono text-[#82BDA0]">
                      <span>REGION</span>
                      <select
                        disabled={endpoint === '/api/v1/health'}
                        value={region}
                        onChange={(e) => setRegion(e.target.value)}
                        className="w-full rounded-lg border border-[#00FF87]/30 bg-[#030604] px-3 py-2 text-xs text-[#E6FFF2] disabled:opacity-45"
                      >
                        {regionOptions.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <label className="space-y-1 text-[11px] font-mono text-[#82BDA0]">
                      <span>UID</span>
                      <input
                        dir="ltr"
                        disabled={endpoint === '/api/v1/health'}
                        value={uid}
                        onChange={(e) => setUid(e.target.value)}
                        placeholder={endpoint === '/api/v1/pubg/account' ? 'PUBG Player ID' : '123456789'}
                        className="w-full rounded-lg border border-[#00FF87]/30 bg-[#030604] px-3 py-2 font-mono text-xs text-[#E6FFF2] disabled:opacity-45"
                      />
                    </label>

                    <label className="space-y-1 text-[11px] font-mono text-[#82BDA0]">
                      <span>
                        API KEY {apiAccessMode === 'open' ? '(optional in open mode)' : '(required)'}
                      </span>
                      <div className="relative">
                        <input
                          dir="ltr"
                          type={showKeyInput ? 'text' : 'password'}
                          value={apiKeyInput}
                          onChange={(e) => setApiKeyInput(e.target.value)}
                          placeholder="krp_live_..."
                          autoComplete="off"
                          className="w-full rounded-lg border border-[#00FF87]/30 bg-[#030604] py-2 pl-3 pr-9 font-mono text-xs text-[#00FF87]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowKeyInput((v) => !v)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6AA885] hover:text-[#00FF87] cursor-pointer"
                          aria-label="Toggle API key visibility"
                        >
                          {showKeyInput ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </label>
                  </div>

                  {/* Optional Custom Query Params */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[11px] text-[#6AA885]">
                        {isAr ? 'معلمات استعلام إضافية (اختياري)' : 'Custom Query Params (optional)'}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setExtraParams((prev) => [
                            ...prev,
                            { id: `p_${Date.now()}_${prev.length}`, key: '', value: '' },
                          ])
                        }
                        className="inline-flex items-center gap-1 rounded border border-[#00FF87]/25 px-2 py-1 font-mono text-[10px] text-[#00FF87] hover:bg-[#00FF87]/10 cursor-pointer"
                      >
                        <Plus className="h-3 w-3" />
                        Add
                      </button>
                    </div>
                    {extraParams.map((row) => (
                      <div key={row.id} className="flex items-center gap-2">
                        <input
                          dir="ltr"
                          value={row.key}
                          onChange={(e) =>
                            setExtraParams((prev) =>
                              prev.map((p) => (p.id === row.id ? { ...p, key: e.target.value } : p))
                            )
                          }
                          placeholder="key"
                          className="flex-1 rounded border border-[#00FF87]/20 bg-[#030604] px-2.5 py-1.5 font-mono text-xs text-[#E6FFF2]"
                        />
                        <input
                          dir="ltr"
                          value={row.value}
                          onChange={(e) =>
                            setExtraParams((prev) =>
                              prev.map((p) => (p.id === row.id ? { ...p, value: e.target.value } : p))
                            )
                          }
                          placeholder="value"
                          className="flex-1 rounded border border-[#00FF87]/20 bg-[#030604] px-2.5 py-1.5 font-mono text-xs text-[#E6FFF2]"
                        />
                        <button
                          type="button"
                          onClick={() => setExtraParams((prev) => prev.filter((p) => p.id !== row.id))}
                          className="rounded border border-[#FF4757]/30 p-1.5 text-[#FF8C96] hover:bg-[#FF4757]/10 cursor-pointer"
                          aria-label="Remove param"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* URL preview + Actions */}
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[#00FF87]/20 bg-[#030604] p-2.5">
                    <code dir="ltr" className="flex-1 min-w-[200px] truncate font-mono text-[11px] text-[#A2DFBD]">
                      {requestUrlPreview}
                    </code>
                    <button
                      type="button"
                      onClick={() => void handleCopy('pg-url', requestUrlPreview)}
                      className="inline-flex items-center gap-1 rounded border border-white/15 px-2.5 py-1 font-mono text-[10px] text-[#CBD5E1] hover:border-[#00FF87]/50 cursor-pointer"
                    >
                      {copiedId === 'pg-url' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      URL
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopy('pg-curl', curlForPlayground)}
                      className="inline-flex items-center gap-1 rounded border border-white/15 px-2.5 py-1 font-mono text-[10px] text-[#CBD5E1] hover:border-[#00FF87]/50 cursor-pointer"
                    >
                      {copiedId === 'pg-curl' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      cURL
                    </button>
                    <button
                      type="submit"
                      disabled={testing}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF6B00] px-4 py-1.5 font-mono text-xs font-black text-[#030504] hover:bg-[#FF8C33] disabled:opacity-50 cursor-pointer"
                    >
                      {testing ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                      {testing ? (isAr ? 'جاري التنفيذ...' : 'SENDING...') : isAr ? 'إرسال الطلب' : 'SEND'}
                    </button>
                  </div>
                </form>

                {/* Response Output */}
                {testOutput && (
                  <div className="rounded-xl border border-[#00FF87]/30 bg-[#050907]/92 overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#00FF87]/15 px-4 py-3 font-mono text-xs">
                      <div className="flex flex-wrap items-center gap-3">
                        <span
                          className={`rounded px-2 py-0.5 font-bold ${
                            testOutput.ok
                              ? 'bg-[#00FF87]/15 text-[#00FF87]'
                              : 'bg-[#FF4757]/15 text-[#FF8C96]'
                          }`}
                        >
                          HTTP {testOutput.status} {testOutput.statusText}
                        </span>
                        <span className="text-[#FF8C33] tabular-nums">{testOutput.latencyMs}ms</span>
                        <span className="text-[#6AA885]">{testOutput.authMethod}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopy('pg-json', JSON.stringify(testOutput.body, null, 2))}
                        className="inline-flex items-center gap-1 rounded border border-[#00FF87]/35 px-2.5 py-1 text-[10px] text-[#00FF87] hover:bg-[#00FF87]/10 cursor-pointer"
                      >
                        {copiedId === 'pg-json' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                        JSON
                      </button>
                    </div>
                    <div dir="ltr" className="grid grid-cols-2 sm:grid-cols-4 gap-2 border-b border-[#00FF87]/10 bg-[#030604] px-4 py-2 font-mono text-[10px] text-[#6AA885]">
                      <div>X-RateLimit-Limit: <span className="text-[#E6FFF2]">{testOutput.headers.limit ?? '—'}</span></div>
                      <div>X-RateLimit-Remaining: <span className="text-[#00FF87]">{testOutput.headers.remaining ?? '—'}</span></div>
                      <div>X-RateLimit-Reset: <span className="text-[#E6FFF2]">{testOutput.headers.reset ?? '—'}</span></div>
                      <div>Retry-After: <span className="text-[#FFB347]">{testOutput.headers.retryAfter ?? '—'}</span></div>
                    </div>
                    <pre dir="ltr" className="max-h-[420px] overflow-auto bg-[#030504] p-4 font-mono text-[11px] text-[#A2DFBD]">
                      {JSON.stringify(testOutput.body, null, 2)}
                    </pre>
                  </div>
                )}
              </section>
            )}

            {/* 6. 14-LANGUAGE CODE GENERATOR */}
            {activeSection === 'codegen' && (
              <section className="rounded-xl border border-[#00FF87]/25 bg-[#050907]/92 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-mono text-lg font-bold text-[#00FF87]">
                      {isAr ? 'مولّد الأكواد التفاعلي (14 لغة)' : '14-Language Code Generator'}
                    </h2>
                    <p className="text-xs text-[#91C4A9]">
                      {isAr
                        ? 'يتحدث تلقائياً مع Endpoint وطريقة المصادقة وUID والمنطقة — يستخدم عناصر نائبة فقط (YOUR_API_KEY).'
                        : 'Auto-syncs with your endpoint, auth header, UID, and region. Always uses safe YOUR_API_KEY placeholders.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopy('codegen', codegenSnippet)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#00FF87] px-3.5 py-2 font-mono text-xs font-bold text-[#030504] hover:bg-[#33FF9F] cursor-pointer"
                  >
                    {copiedId === 'codegen' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedId === 'codegen' ? (isAr ? 'تم النسخ' : 'Copied') : isAr ? 'نسخ الكود' : 'Copy Code'}
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
                  <select
                    value={endpoint}
                    onChange={(e) => {
                      const next = e.target.value as PlaygroundEndpoint;
                      setEndpoint(next);
                      setRegion(next === '/api/v1/pubg/account' ? 'GLOBAL' : 'AUTO');
                    }}
                    className="rounded-lg border border-[#00FF87]/25 bg-[#030604] px-3 py-2 font-mono text-xs text-[#E6FFF2]"
                  >
                    <option value="/api/v1/freefire/account">Free Fire Account</option>
                    <option value="/api/v1/pubg/account">PUBG Mobile Account</option>
                    <option value="/api/v1/health">Gateway Health</option>
                  </select>
                  <select
                    value={authMethod}
                    onChange={(e) => setAuthMethod(e.target.value as CodegenAuthMethod)}
                    className="rounded-lg border border-[#00FF87]/25 bg-[#030604] px-3 py-2 font-mono text-xs text-[#E6FFF2]"
                  >
                    <option value="x-api-key">X-API-Key</option>
                    <option value="bearer">Authorization: Bearer</option>
                  </select>
                  <input
                    dir="ltr"
                    disabled={endpoint === '/api/v1/health'}
                    value={uid}
                    onChange={(e) => setUid(e.target.value)}
                    placeholder="YOUR_UID"
                    className="rounded-lg border border-[#00FF87]/25 bg-[#030604] px-3 py-2 font-mono text-xs text-[#E6FFF2] disabled:opacity-45"
                  />
                  <select
                    disabled={endpoint === '/api/v1/health'}
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                    className="rounded-lg border border-[#00FF87]/25 bg-[#030604] px-3 py-2 font-mono text-xs text-[#E6FFF2] disabled:opacity-45"
                  >
                    {regionOptions.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {CODEGEN_LANGUAGES.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setCodegenLang(item.id)}
                      className={`rounded-md border px-2.5 py-1.5 font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                        codegenLang === item.id
                          ? 'border-[#FF6B00] bg-[#FF6B00]/20 text-[#FF8C33]'
                          : 'border-[#00FF87]/15 bg-[#030604] text-[#82BDA0] hover:border-[#00FF87]/45'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <pre dir="ltr" className="max-h-[460px] overflow-auto rounded-lg border border-[#00FF87]/25 bg-[#030504] p-4 font-mono text-xs leading-relaxed text-[#00FF87]">
                  {codegenSnippet}
                </pre>
              </section>
            )}

            {/* 7. OPENAPI 3.0.3 & POSTMAN v2.1 */}
            {activeSection === 'specs' && (
              <section className="rounded-xl border border-[#00FF87]/25 bg-[#050907]/92 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveSpecTab('openapi')}
                      className={`rounded-lg border px-3 py-2 font-mono text-xs font-bold cursor-pointer ${
                        activeSpecTab === 'openapi'
                          ? 'border-[#00FF87] bg-[#00FF87]/15 text-[#00FF87]'
                          : 'border-white/10 text-[#82BDA0]'
                      }`}
                    >
                      OpenAPI 3.0.3
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveSpecTab('postman')}
                      className={`rounded-lg border px-3 py-2 font-mono text-xs font-bold cursor-pointer ${
                        activeSpecTab === 'postman'
                          ? 'border-[#FF6B00] bg-[#FF6B00]/15 text-[#FF8C33]'
                          : 'border-white/10 text-[#82BDA0]'
                      }`}
                    >
                      Postman v2.1
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!activeSpecObj}
                      onClick={() =>
                        activeSpecObj &&
                        void handleCopy('spec', JSON.stringify(activeSpecObj, null, 2))
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-[#00FF87]/35 px-3 py-1.5 font-mono text-xs text-[#00FF87] hover:bg-[#00FF87]/10 disabled:opacity-45 cursor-pointer"
                    >
                      {copiedId === 'spec' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      Copy
                    </button>
                    <button
                      type="button"
                      disabled={!activeSpecObj}
                      onClick={() =>
                        activeSpecObj &&
                        downloadJsonFile(
                          activeSpecTab === 'openapi'
                            ? 'krypton-openapi-3.0.3.json'
                            : 'krypton-postman-v2.1.json',
                          activeSpecObj
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-[#FF6B00] px-3 py-1.5 font-mono text-xs font-bold text-[#030504] hover:bg-[#FF8C33] disabled:opacity-45 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download
                    </button>
                  </div>
                </div>

                {specsLoading ? (
                  <div className="flex items-center justify-center py-12 font-mono text-xs text-[#00FF87]">
                    <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                    Loading schema from backend...
                  </div>
                ) : (
                  <pre dir="ltr" className="max-h-[500px] overflow-auto rounded-lg border border-[#00FF87]/20 bg-[#030504] p-4 font-mono text-[11px] text-[#A2DFBD]">
                    {activeSpecObj ? JSON.stringify(activeSpecObj, null, 2) : '{}'}
                  </pre>
                )}
              </section>
            )}

            {/* 8. USAGE & LOGS (Last 150) */}
            {activeSection === 'logs' && (
              <section className="rounded-xl border border-[#00FF87]/25 bg-[#050907]/92 overflow-hidden">
                <div className="border-b border-[#00FF87]/15 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-mono text-base font-bold text-[#00FF87]">
                      {isAr ? 'سجل الطلبات والاستخدام (آخر 150)' : 'Usage & Request Logs (Last 150)'}
                    </h2>
                    <span className="font-mono text-[11px] text-[#6AA885]">
                      {filteredLogs.length} / {portal?.recentLogs.length || 0}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#4D7561]" />
                      <input
                        dir="ltr"
                        value={logSearch}
                        onChange={(e) => setLogSearch(e.target.value)}
                        placeholder="Search prefix / error..."
                        className="w-full rounded-lg border border-[#00FF87]/20 bg-[#030604] py-2 pl-8 pr-3 font-mono text-xs text-[#E6FFF2]"
                      />
                    </div>
                    <select
                      value={logEndpointFilter}
                      onChange={(e) => setLogEndpointFilter(e.target.value)}
                      className="rounded-lg border border-[#00FF87]/20 bg-[#030604] px-3 py-2 font-mono text-xs text-[#E6FFF2]"
                    >
                      <option value="all">{isAr ? 'كل المسارات' : 'All Endpoints'}</option>
                      <option value="/api/v1/freefire/account">/api/v1/freefire/account</option>
                      <option value="/api/v1/pubg/account">/api/v1/pubg/account</option>
                      <option value="/api/v1/health">/api/v1/health</option>
                    </select>
                    <select
                      value={logStatusFilter}
                      onChange={(e) => setLogStatusFilter(e.target.value as LogStatusFilter)}
                      className="rounded-lg border border-[#00FF87]/20 bg-[#030604] px-3 py-2 font-mono text-xs text-[#E6FFF2]"
                    >
                      <option value="all">{isAr ? 'كل الحالات' : 'All Status'}</option>
                      <option value="success">{isAr ? 'ناجح (2xx)' : 'Success (2xx)'}</option>
                      <option value="errors">{isAr ? 'أخطاء (4xx/5xx)' : 'Errors (4xx/5xx)'}</option>
                    </select>
                    <input
                      type="date"
                      dir="ltr"
                      value={logDateFilter}
                      onChange={(e) => setLogDateFilter(e.target.value)}
                      className="rounded-lg border border-[#00FF87]/20 bg-[#030604] px-3 py-2 font-mono text-xs text-[#E6FFF2]"
                    />
                  </div>
                </div>

                {!currentUser ? (
                  <div className="p-8 text-center font-mono text-xs text-[#82BDA0]">
                    {isAr
                      ? 'سجّل الدخول لعرض سجل الطلبات الخاص بمفاتيحك.'
                      : 'Sign in to inspect request logs for your API keys.'}
                  </div>
                ) : (
                  <div className="overflow-x-auto max-h-[520px]">
                    <table className="w-full text-left font-mono text-[11px]">
                      <thead className="sticky top-0 bg-[#030604] text-[#6AA885] border-b border-[#00FF87]/15">
                        <tr>
                          <th className="px-4 py-2.5">Time</th>
                          <th className="px-4 py-2.5">Key Prefix</th>
                          <th className="px-4 py-2.5">Endpoint</th>
                          <th className="px-4 py-2.5">Status</th>
                          <th className="px-4 py-2.5">Latency</th>
                          <th className="px-4 py-2.5">Error</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#00FF87]/10">
                        {filteredLogs.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="px-4 py-8 text-center text-[#4D7561]">
                              {isAr ? 'لا توجد سجلات مطابقة.' : 'No matching request logs.'}
                            </td>
                          </tr>
                        ) : (
                          filteredLogs.map((log) => (
                            <tr key={log.id} className="hover:bg-white/[0.02]">
                              <td className="px-4 py-2 text-[#82BDA0] whitespace-nowrap">
                                {formatDateTime(log.timestamp, lang)}
                              </td>
                              <td className="px-4 py-2 text-[#E6FFF2] whitespace-nowrap">{log.keyPrefix}</td>
                              <td className="px-4 py-2 text-[#CBD5E1] whitespace-nowrap">{log.endpoint}</td>
                              <td className="px-4 py-2 whitespace-nowrap">
                                <span className={log.success ? 'text-[#00FF87] font-bold' : 'text-[#FF8C96] font-bold'}>
                                  {log.status}
                                </span>
                              </td>
                              <td className="px-4 py-2 text-[#FF8C33] whitespace-nowrap tabular-nums">{log.latencyMs}ms</td>
                              <td className="px-4 py-2 text-[#FFB347] whitespace-nowrap">{log.errorCode || '—'}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {/* 9. LIVE API STATUS */}
            {activeSection === 'status' && (
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#00FF87]/25 bg-[#050907]/92 p-4">
                  <div>
                    <h2 className="font-mono text-lg font-bold text-[#00FF87]">
                      {isAr ? 'الحالة الحية للخدمات' : 'Live API Status'}
                    </h2>
                    <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-[#6AA885]">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {statusPayload ? formatDateTime(statusPayload.checkedAt, lang) : '—'}
                      </span>
                      {statusPayload && <span>Check latency: {statusPayload.latencyMs}ms</span>}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={statusLoading}
                    onClick={() => void loadLiveStatus()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#00FF87]/35 bg-[#00FF87]/10 px-3 py-2 font-mono text-xs text-[#00FF87] hover:bg-[#00FF87]/20 disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${statusLoading ? 'animate-spin' : ''}`} />
                    {isAr ? 'فحص الآن' : 'Refresh'}
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {[
                    { name: 'API Gateway', data: statusPayload?.services.apiGateway },
                    { name: 'Free Fire API', data: statusPayload?.services.freefireApi },
                    { name: 'PUBG Mobile API', data: statusPayload?.services.pubgApi },
                    { name: 'Authentication', data: statusPayload?.services.authentication },
                    { name: 'Rate Limiting', data: statusPayload?.services.rateLimiting },
                    { name: 'Database / Storage', data: statusPayload?.services.database },
                  ].map((svc) => (
                    <div key={svc.name} className="rounded-xl border border-[#00FF87]/20 bg-[#050907]/92 p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-sm font-bold text-[#E6FFF2]">{svc.name}</span>
                        {svc.data ? renderStatusBadge(svc.data.status) : <span className="font-mono text-[10px] text-[#4D7561]">...</span>}
                      </div>
                      <p className="font-mono text-[11px] text-[#82BDA0]">
                        {svc.data?.note || (statusLoading ? 'Checking...' : 'Click Refresh to check')}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
