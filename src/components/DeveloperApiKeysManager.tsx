import React, { useMemo, useState } from 'react';
import {
  Ban,
  Check,
  Copy,
  FlaskConical,
  Loader2,
  Plus,
  Power,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { SupportedLanguage } from '../lib/i18n.ts';
import type { GatewayKeyRow, GatewayScope } from '../types/krypton.ts';

export type ApiKeyStatusFilter = 'all' | 'active' | 'disabled' | 'expired' | 'revoked';

export interface CreateApiKeyPayload {
  name: string;
  description?: string;
  scopes: GatewayScope[];
  rateLimitPerMinute: number;
  expiresAt: string | null;
}

export interface DeveloperApiKeysManagerProps {
  keys: GatewayKeyRow[];
  loading: boolean;
  lang: SupportedLanguage;
  maxRateLimit: number;
  maxKeys?: number;
  variant?: 'admin' | 'hacker';
  onCreate: (payload: CreateApiKeyPayload) => Promise<{ plaintextKey?: string } | null>;
  onToggleEnabled: (key: GatewayKeyRow) => Promise<void>;
  onRevoke: (keyId: string) => Promise<void>;
  onDelete: (key: GatewayKeyRow) => Promise<void>;
  onRegenerate?: (key: GatewayKeyRow) => Promise<{ plaintextKey?: string } | null>;
  onUseInTester?: (plaintextKey: string) => void;
  externalRevealedKey?: string | null;
  onClearExternalRevealedKey?: () => void;
}

const ALL_SCOPES: GatewayScope[] = ['freefire:read', 'pubg:read', 'stats:read'];

export function DeveloperApiKeysManager({
  keys,
  loading,
  lang,
  maxRateLimit,
  maxKeys,
  variant = 'admin',
  onCreate,
  onToggleEnabled,
  onRevoke,
  onDelete,
  onRegenerate,
  onUseInTester,
  externalRevealedKey,
  onClearExternalRevealedKey,
}: DeveloperApiKeysManagerProps) {
  const isAr = lang === 'ar';
  const isHacker = variant === 'hacker';

  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [rateLimit, setRateLimit] = useState(Math.min(60, maxRateLimit));
  const [expiresAtLocal, setExpiresAtLocal] = useState('');
  const [scopes, setScopes] = useState<GatewayScope[]>(['freefire:read', 'pubg:read']);
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [busyKeyId, setBusyKeyId] = useState<string | null>(null);

  const [keySearch, setKeySearch] = useState('');
  const [keyStatusFilter, setKeyStatusFilter] = useState<ApiKeyStatusFilter>('all');

  const activeRevealedKey = externalRevealedKey || revealedKey;

  const toggleScope = (sc: GatewayScope) => {
    setScopes((prev) =>
      prev.includes(sc) ? prev.filter((item) => item !== sc) : [...prev, sc]
    );
  };

  const filteredKeys = useMemo(() => {
    const q = keySearch.trim().toLowerCase();
    return keys.filter((k) => {
      if (keyStatusFilter !== 'all' && k.status !== keyStatusFilter) return false;
      if (!q) return true;
      return (
        k.name.toLowerCase().includes(q) ||
        (k.description || '').toLowerCase().includes(q) ||
        k.keyPrefix.toLowerCase().includes(q) ||
        k.id.toLowerCase().includes(q)
      );
    });
  }, [keySearch, keyStatusFilter, keys]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || scopes.length === 0) return;
    setCreating(true);
    setLocalError(null);
    setRevealedKey(null);
    onClearExternalRevealedKey?.();
    try {
      const expiresAtIso = expiresAtLocal ? new Date(expiresAtLocal).toISOString() : null;
      const result = await onCreate({
        name: name.trim(),
        description: description.trim() || undefined,
        scopes,
        rateLimitPerMinute: Math.max(1, Math.min(maxRateLimit, Math.floor(Number(rateLimit) || 60))),
        expiresAt: expiresAtIso,
      });
      if (result?.plaintextKey) {
        setRevealedKey(result.plaintextKey);
        setCopiedKey(false);
        setName('');
        setDescription('');
        setExpiresAtLocal('');
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : isAr ? 'تعذر إنشاء المفتاح.' : 'Unable to create API key.');
    } finally {
      setCreating(false);
    }
  };

  const handleCopyPlaintext = async () => {
    if (!activeRevealedKey) return;
    try {
      await navigator.clipboard.writeText(activeRevealedKey);
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const runRowAction = async (id: string, fn: () => Promise<void>) => {
    setBusyKeyId(id);
    setLocalError(null);
    try {
      await fn();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : isAr ? 'فشل تنفيذ الإجراء.' : 'Action failed.');
    } finally {
      setBusyKeyId(null);
    }
  };

  const limitReached = typeof maxKeys === 'number' && keys.length >= maxKeys;

  // Theme tokens keeping exact OLD layout while adapting cleanly to Cyber Hacker /developers
  const outerCls = isHacker
    ? 'rounded-xl border border-[#00FF87]/25 bg-[#050907]/92 p-4 sm:p-5 space-y-4 shadow-[0_0_40px_rgba(0,255,135,0.04)]'
    : 'rounded-2xl border border-white/10 bg-[#0E1326] p-5 space-y-4';
  const formCls = isHacker
    ? 'rounded-lg border border-[#00FF87]/20 bg-[#030604] p-4 space-y-3'
    : 'rounded-xl border border-white/10 bg-[#080B16] p-4 space-y-3';
  const inputCls = isHacker
    ? 'min-h-[40px] rounded-lg border border-[#00FF87]/20 bg-[#060B08] px-3 text-xs font-mono text-[#E6FFF2] placeholder:text-[#4D7561] focus:border-[#00FF87]/60 focus:outline-none'
    : 'min-h-[40px] rounded-xl border border-white/10 bg-[#0E1326] px-3 text-xs text-[#F8FAFC]';
  const searchCls = isHacker
    ? 'w-full sm:w-64 min-h-[36px] rounded-lg border border-[#00FF87]/20 bg-[#030604] px-3 text-xs font-mono text-[#E6FFF2] placeholder:text-[#4D7561] focus:border-[#00FF87]/60 focus:outline-none'
    : 'w-full sm:w-64 min-h-[36px] rounded-xl border border-white/10 bg-[#080B16] px-3 text-xs text-[#F8FAFC]';
  const tableWrapCls = isHacker
    ? 'overflow-x-auto rounded-lg border border-[#00FF87]/20 bg-[#030604]'
    : 'overflow-x-auto rounded-xl border border-white/10';
  const theadCls = isHacker
    ? 'bg-[#07100B] text-[#6AA885] border-b border-[#00FF87]/15'
    : 'bg-[#080B16] text-[#94A3B8]';
  const activeScopeCls = isHacker
    ? 'border-[#00FF87]/60 bg-[#00FF87]/15 text-[#00FF87]'
    : 'border-[#00E5FF]/50 bg-[#00E5FF]/15 text-[#00E5FF]';
  const inactiveScopeCls = isHacker
    ? 'border-[#00FF87]/15 bg-[#060B08] text-[#6E8F7D] hover:border-[#00FF87]/35'
    : 'border-white/10 bg-[#0E1326] text-[#94A3B8]';
  const activeFilterCls = isHacker
    ? 'border-[#FF6B00]/60 bg-[#FF6B00]/15 text-[#FF8C33]'
    : 'border-[#00E5FF]/50 bg-[#00E5FF]/15 text-[#00E5FF]';
  const inactiveFilterCls = isHacker
    ? 'border-[#00FF87]/15 bg-[#030604] text-[#6E8F7D]'
    : 'border-white/10 bg-[#080B16] text-[#94A3B8]';
  const submitCls = isHacker
    ? 'ms-auto inline-flex items-center gap-1.5 rounded-lg border border-[#FF6B00]/60 bg-[#FF6B00] px-4 py-2 text-xs font-mono font-bold text-[#030604] hover:bg-[#FF8C33] disabled:opacity-50 cursor-pointer transition-colors'
    : 'ms-auto inline-flex items-center gap-1.5 rounded-xl bg-[#FF8C33] px-4 py-2 text-xs font-bold text-[#080B16] disabled:opacity-50 cursor-pointer';

  return (
    <div className={outerCls}>
      <form onSubmit={(e) => void handleSubmit(e)} className={formCls}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold text-[#F8FAFC] flex items-center gap-2">
            {isHacker && <span className="font-mono text-[#00FF87]">$</span>}
            <span>{isAr ? 'إصدار مفتاح API جديد' : 'Generate New Developer API Key'}</span>
            {typeof maxKeys === 'number' && (
              <span className="font-mono text-[10px] text-[#94A3B8]">
                ({keys.length}/{maxKeys})
              </span>
            )}
          </div>
          <span
            className={`text-[11px] font-mono tabular-nums ${
              isHacker ? 'text-[#00FF87]/80' : 'text-[#94A3B8]'
            }`}
          >
            HMAC-SHA256 Hashed
          </span>
        </div>

        {localError && (
          <div className="rounded-lg border border-[#FF4757]/40 bg-[#FF4757]/10 px-3 py-2 text-xs text-[#FF8C96]">
            {localError}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={isAr ? 'اسم المفتاح (مثال: Discord Bot)' : 'Key name (e.g. Discord Bot)'}
            className={`md:col-span-4 ${inputCls}`}
            required
          />
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={isAr ? 'وصف مختصر (اختياري)' : 'Description (optional)'}
            maxLength={200}
            className={`md:col-span-4 ${inputCls}`}
          />
          <input
            type="number"
            min={1}
            max={maxRateLimit}
            value={rateLimit}
            onChange={(e) => setRateLimit(Number(e.target.value))}
            className={`md:col-span-2 font-mono tabular-nums ${inputCls}`}
            title={isAr ? `الحد الأقصى للطلبات في الدقيقة (حتى ${maxRateLimit})` : `Requests per minute (max ${maxRateLimit})`}
          />
          <input
            type="datetime-local"
            dir="ltr"
            value={expiresAtLocal}
            onChange={(e) => setExpiresAtLocal(e.target.value)}
            className={`md:col-span-2 text-[11px] font-mono tabular-nums ${inputCls}`}
            title={isAr ? 'تاريخ انتهاء الصلاحية (اختياري)' : 'Optional expiration timestamp'}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-[11px] text-[#94A3B8]">{isAr ? 'الصلاحيات:' : 'Scopes:'}</span>
          {ALL_SCOPES.map((sc) => (
            <button
              key={sc}
              type="button"
              onClick={() => toggleScope(sc)}
              className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-mono cursor-pointer transition-colors ${
                scopes.includes(sc) ? activeScopeCls : inactiveScopeCls
              }`}
            >
              {sc}
            </button>
          ))}
          <button
            type="submit"
            disabled={creating || limitReached || !name.trim() || scopes.length === 0}
            className={submitCls}
          >
            {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
            <span>{isAr ? 'إنشاء المفتاح' : 'Generate Key'}</span>
          </button>
        </div>

        {limitReached && (
          <div className="text-[11px] font-mono text-[#FFB347]">
            {isAr
              ? `وصلت للحد الأقصى للمفاتيح (${maxKeys}). احذف مفتاحاً قديماً لإنشاء مفتاح جديد.`
              : `Key limit reached (${maxKeys}). Delete an unused key to create a new one.`}
          </div>
        )}

        {activeRevealedKey && (
          <div className="rounded-xl border border-[#00FF87]/40 bg-[#00FF87]/10 p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-[#00FF87]">
                {isAr
                  ? 'انسخ المفتاح الآن — يُعرض لمرة واحدة فقط ولا يُخزّن بنصه الصريح:'
                  : 'Copy this key now — shown once only and never stored in plaintext:'}
              </span>
              {onUseInTester && (
                <button
                  type="button"
                  onClick={() => onUseInTester(activeRevealedKey)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#00E5FF] px-2.5 py-1 text-[11px] font-bold text-[#080B16] cursor-pointer"
                >
                  <FlaskConical className="h-3 w-3" />
                  <span>{isAr ? 'اختبره الآن' : 'Use in Tester'}</span>
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <code
                dir="ltr"
                className="flex-1 min-w-[200px] truncate rounded-lg bg-black/60 border border-[#00FF87]/25 px-2.5 py-1.5 text-xs font-mono text-[#F8FAFC] select-all"
              >
                {activeRevealedKey}
              </code>
              <button
                type="button"
                onClick={() => void handleCopyPlaintext()}
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#0E1326] px-2.5 py-1.5 text-xs text-[#F8FAFC] cursor-pointer"
              >
                {copiedKey ? <Check className="h-3.5 w-3.5 text-[#00FF87]" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedKey ? (isAr ? 'نُسخ' : 'Copied') : isAr ? 'نسخ' : 'Copy'}</span>
              </button>
            </div>
          </div>
        )}
      </form>

      {/* Search & Filter */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <input
          type="text"
          value={keySearch}
          onChange={(e) => setKeySearch(e.target.value)}
          placeholder={isAr ? 'بحث بالاسم، البادئة، أو المعرف...' : 'Search by name, prefix, or ID...'}
          className={searchCls}
        />
        <div className="flex flex-wrap gap-1.5">
          {(['all', 'active', 'disabled', 'expired', 'revoked'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setKeyStatusFilter(st)}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-mono cursor-pointer transition-colors ${
                keyStatusFilter === st ? activeFilterCls : inactiveFilterCls
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Keys Table */}
      <div className={tableWrapCls}>
        <table className="w-full text-start text-xs font-mono tabular-nums">
          <thead className={theadCls}>
            <tr>
              <th className="py-2.5 px-3 text-start">{isAr ? 'المفتاح / الوصف' : 'Key / Description'}</th>
              <th className="py-2.5 px-3 text-start">{isAr ? 'البادئة / المعرف' : 'Prefix / ID'}</th>
              <th className="py-2.5 px-3 text-start">{isAr ? 'الصلاحيات' : 'Scopes'}</th>
              <th className="py-2.5 px-3 text-start">{isAr ? 'الحد / الاستخدام' : 'Limit / Usage'}</th>
              <th className="py-2.5 px-3 text-start">{isAr ? 'التواريخ' : 'Dates'}</th>
              <th className="py-2.5 px-3 text-start">{isAr ? 'الحالة' : 'Status'}</th>
              <th className="py-2.5 px-3 text-end">{isAr ? 'إجراءات' : 'Actions'}</th>
            </tr>
          </thead>
          <tbody className={isHacker ? 'divide-y divide-[#00FF87]/10' : 'divide-y divide-white/5'}>
            {filteredKeys.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-6 text-center text-[#94A3B8] font-sans">
                  {loading
                    ? isAr
                      ? 'جاري التحميل...'
                      : 'Loading...'
                    : isAr
                    ? 'لا توجد مفاتيح مطابقة.'
                    : 'No matching API keys.'}
                </td>
              </tr>
            ) : (
              filteredKeys.map((k) => {
                const isBusy = busyKeyId === k.id;
                return (
                  <tr
                    key={k.id}
                    className={isHacker ? 'hover:bg-[#00FF87]/[0.03]' : 'hover:bg-white/[0.02]'}
                  >
                    <td className="py-2.5 px-3">
                      <div className="font-sans font-bold text-[#F8FAFC]">{k.name}</div>
                      {k.description && (
                        <div className="font-sans text-[11px] text-[#94A3B8] max-w-[220px] truncate">
                          {k.description}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className={isHacker ? 'text-[#00FF87]' : 'text-[#00E5FF]'}>
                        {k.keyPrefix}•••
                      </div>
                      <div className="text-[10px] text-[#64748B]">{k.id.slice(0, 8)}</div>
                    </td>
                    <td className="py-2.5 px-3 text-[11px] text-[#CBD5E1]">
                      {k.scopes.join(', ')}
                    </td>
                    <td className="py-2.5 px-3">
                      <div>{k.rateLimitPerMinute}/min</div>
                      <div className="text-[10px] text-[#94A3B8]">
                        {k.totalRequests} req ({k.successCount} ok / {k.failureCount} err)
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-[10px] text-[#94A3B8]">
                      <div>Created: {k.createdAt.slice(0, 10)}</div>
                      <div>Used: {k.lastUsedAt ? k.lastUsedAt.slice(0, 16).replace('T', ' ') : '—'}</div>
                      {k.expiresAt && (
                        <div className="text-amber-300">
                          Exp: {k.expiresAt.slice(0, 16).replace('T', ' ')}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                          k.status === 'active'
                            ? 'bg-[#00FF87]/15 text-[#00FF87]'
                            : k.status === 'revoked'
                            ? 'bg-red-500/15 text-red-300'
                            : k.status === 'expired'
                            ? 'bg-orange-500/15 text-orange-300'
                            : 'bg-amber-400/15 text-amber-300'
                        }`}
                      >
                        {k.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-end">
                      <div className="inline-flex items-center gap-1.5">
                        {k.status !== 'revoked' && k.status !== 'expired' && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void runRowAction(k.id, () => onToggleEnabled(k))}
                              title={k.enabled ? (isAr ? 'تعطيل' : 'Disable') : isAr ? 'تفعيل' : 'Enable'}
                              className="rounded-lg border border-white/10 p-1.5 text-[#CBD5E1] hover:border-[#00FF87]/50 disabled:opacity-40 cursor-pointer"
                            >
                              <Power className="h-3.5 w-3.5" />
                            </button>
                            {onRegenerate && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void runRowAction(k.id, async () => {
                                    const res = await onRegenerate(k);
                                    if (res?.plaintextKey) {
                                      setRevealedKey(res.plaintextKey);
                                      setCopiedKey(false);
                                    }
                                  })
                                }
                                title={isAr ? 'تجديد المفتاح' : 'Regenerate'}
                                className="rounded-lg border border-[#00FF87]/25 p-1.5 text-[#00FF87] hover:bg-[#00FF87]/10 disabled:opacity-40 cursor-pointer"
                              >
                                <RefreshCw className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void runRowAction(k.id, () => onRevoke(k.id))}
                              title={isAr ? 'إلغاء نهائي' : 'Revoke'}
                              className="rounded-lg border border-amber-400/25 p-1.5 text-amber-300 hover:bg-amber-400/10 disabled:opacity-40 cursor-pointer"
                            >
                              <Ban className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void runRowAction(k.id, () => onDelete(k))}
                          title={isAr ? 'حذف' : 'Delete'}
                          className="rounded-lg border border-red-500/25 p-1.5 text-red-300 hover:bg-red-500/10 disabled:opacity-40 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
