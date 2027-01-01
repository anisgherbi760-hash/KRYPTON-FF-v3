import {
  Ban,
  CheckCircle2,
  Database,
  Globe,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { apiUrl, getAuthHeaders, readJsonSafe } from '../lib/api.ts';
import { formatAlgiersDateTime } from '../lib/dateTime.ts';
import type {
  VpnCheckResult,
  VpnDetectionProvider,
  VpnProtectionOverview,
  VpnReasonCode,
} from '../types/krypton.ts';
import { AdminVpnBansSection } from './AdminVpnBansSection.tsx';

interface AdminVpnProtectionPanelProps {
  authToken: string | null;
}

const PROVIDER_OPTIONS: Array<{
  id: VpnDetectionProvider;
  label: string;
  hint: string;
}> = [
  { id: 'proxycheck', label: 'ProxyCheck.io (v2)', hint: 'VPN, Proxy, Tor & Risk' },
  { id: 'vpnapi', label: 'VPNAPI.io', hint: 'VPN, Proxy, Tor & Relay' },
  { id: 'iphub', label: 'IPHub (v2)', hint: 'Hosting & Residential Classifier' },
  { id: 'ipinfo', label: 'IPInfo.io Privacy', hint: 'VPN, Proxy, Tor & Hosting' },
  { id: 'ipapi_is', label: 'IPAPI.is', hint: 'Datacenter, VPN, Proxy & Tor' },
];

function getReasonBadgeClass(reason: VpnReasonCode): string {
  switch (reason) {
    case 'VPN':
      return 'border-[#00FF87]/45 bg-[#00FF87]/15 text-[#00FF87]';
    case 'PROXY':
      return 'border-[#00E5FF]/45 bg-[#00E5FF]/15 text-[#00FF87]';
    case 'TOR':
      return 'border-red-400/50 bg-red-500/15 text-red-300';
    case 'DATACENTER':
      return 'border-amber-400/45 bg-amber-500/15 text-amber-300';
    case 'ANONYMIZER':
      return 'border-fuchsia-400/45 bg-fuchsia-500/15 text-fuchsia-300';
    case 'MANUAL_BLOCK':
      return 'border-red-500/50 bg-red-600/20 text-red-200';
    case 'WHITELISTED':
      return 'border-[#00FF87]/45 bg-[#00FF87]/15 text-[#00FF87]';
    case 'ERROR_FAIL_OPEN':
      return 'border-amber-400/40 bg-amber-500/10 text-amber-200';
    case 'PRIVATE_IP':
    case 'ALLOWED':
    default:
      return 'border-[#00E5FF]/40 bg-[#00E5FF]/15 text-[#00E5FF]';
  }
}

export function AdminVpnProtectionPanel({ authToken }: AdminVpnProtectionPanelProps) {
  const [overview, setOverview] = useState<VpnProtectionOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Editable config draft
  const [enabled, setEnabled] = useState(false);
  const [blockVpn, setBlockVpn] = useState(true);
  const [blockProxy, setBlockProxy] = useState(true);
  const [blockTor, setBlockTor] = useState(true);
  const [blockDatacenter, setBlockDatacenter] = useState(true);
  const [blockAnonymizer, setBlockAnonymizer] = useState(true);
  const [provider, setProvider] = useState<VpnDetectionProvider>('proxycheck');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [timeoutMs, setTimeoutMs] = useState(3500);
  const [cacheTtlSeconds, setCacheTtlSeconds] = useState(1800);
  const [maxVpnStrikes, setMaxVpnStrikes] = useState(3);
  const [strikeCooldownMinutes, setStrikeCooldownMinutes] = useState(15);

  // Whitelist & manual blocklist forms
  const [whitelistIp, setWhitelistIp] = useState('');
  const [manualBlockIp, setManualBlockIp] = useState('');
  const [manualBlockReason, setManualBlockReason] = useState('');

  // Live IP test tool
  const [testIpInput, setTestIpInput] = useState('');
  const [testingIp, setTestingIp] = useState(false);
  const [testResult, setTestResult] = useState<VpnCheckResult | null>(null);
  const [clearingCache, setClearingCache] = useState(false);

  const syncDraft = useCallback((data: VpnProtectionOverview) => {
    setEnabled(data.config.enabled);
    setBlockVpn(data.config.blockVpn);
    setBlockProxy(data.config.blockProxy);
    setBlockTor(data.config.blockTor);
    setBlockDatacenter(data.config.blockDatacenter);
    setBlockAnonymizer(data.config.blockAnonymizer);
    setProvider(data.config.provider);
    setTimeoutMs(data.config.timeoutMs);
    setCacheTtlSeconds(data.config.cacheTtlSeconds);
    setMaxVpnStrikes(data.config.maxVpnStrikes ?? 3);
    setStrikeCooldownMinutes(data.config.strikeCooldownMinutes ?? 15);
  }, []);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(apiUrl('/api/admin/vpn-protection'), {
        cache: 'no-store',
        credentials: 'include',
        headers: getAuthHeaders(authToken),
      });
      const json = await readJsonSafe<{
        vpnProtection?: VpnProtectionOverview;
        error?: string;
      }>(res);
      if (!res.ok || !json.data?.vpnProtection) {
        setError(json.data?.error || json.error || 'Failed to load VPN & Proxy protection settings.');
        return;
      }
      setOverview(json.data.vpnProtection);
      syncDraft(json.data.vpnProtection);
    } catch {
      setError('Network error while loading VPN & Proxy protection.');
    } finally {
      setLoading(false);
    }
  }, [authToken, syncDraft]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const showTempNotice = (msg: string) => {
    setNotice(msg);
    setError(null);
    setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 4500);
  };

  const handleSaveConfig = async (overrides?: {
    enabled?: boolean;
    clearApiKey?: boolean;
  }) => {
    setSaving(true);
    setError(null);
    try {
      const body: Record<string, unknown> = {
        enabled: overrides?.enabled ?? enabled,
        blockVpn,
        blockProxy,
        blockTor,
        blockDatacenter,
        blockAnonymizer,
        provider,
        timeoutMs: Math.min(Math.max(Number(timeoutMs) || 3500, 1500), 6000),
        cacheTtlSeconds: Math.min(Math.max(Number(cacheTtlSeconds) || 1800, 60), 86400),
        maxVpnStrikes: Math.min(Math.max(Math.floor(Number(maxVpnStrikes) || 3), 2), 10),
        strikeCooldownMinutes: Math.min(Math.max(Math.floor(Number(strikeCooldownMinutes) || 15), 1), 120),
      };
      if (overrides?.clearApiKey) {
        body.clearApiKey = true;
      } else if (apiKeyInput.trim()) {
        body.apiKey = apiKeyInput.trim();
      }

      const res = await fetch(apiUrl('/api/admin/vpn-protection/config'), {
        method: 'PUT',
        cache: 'no-store',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(authToken),
        },
        body: JSON.stringify(body),
      });
      const json = await readJsonSafe<{
        vpnProtection?: VpnProtectionOverview;
        error?: string;
      }>(res);
      if (!res.ok || !json.data?.vpnProtection) {
        setError(json.data?.error || json.error || 'Could not save VPN protection configuration.');
        return;
      }
      setOverview(json.data.vpnProtection);
      syncDraft(json.data.vpnProtection);
      setApiKeyInput('');
      showTempNotice(
        overrides?.clearApiKey
          ? 'Stored API key cleared and cache flushed.'
          : 'VPN & Proxy protection configuration saved.'
      );
    } catch {
      setError('Failed to save VPN protection settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddWhitelist = async () => {
    const ip = whitelistIp.trim();
    if (!ip) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(apiUrl('/api/admin/vpn-protection/whitelist'), {
        method: 'POST',
        cache: 'no-store',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders(authToken) },
        body: JSON.stringify({ ip }),
      });
      const json = await readJsonSafe<{
        vpnProtection?: VpnProtectionOverview;
        error?: string;
      }>(res);
      if (!res.ok || !json.data?.vpnProtection) {
        setError(json.data?.error || json.error || 'Could not add IP to whitelist.');
        return;
      }
      setOverview(json.data.vpnProtection);
      setWhitelistIp('');
      showTempNotice(`Whitelisted ${ip}.`);
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveWhitelist = async (ip: string) => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(
        apiUrl(`/api/admin/vpn-protection/whitelist/${encodeURIComponent(ip)}`),
        {
          method: 'DELETE',
          cache: 'no-store',
          credentials: 'include',
          headers: getAuthHeaders(authToken),
        }
      );
      const json = await readJsonSafe<{
        vpnProtection?: VpnProtectionOverview;
        error?: string;
      }>(res);
      if (!res.ok || !json.data?.vpnProtection) {
        setError(json.data?.error || json.error || 'Could not remove IP from whitelist.');
        return;
      }
      setOverview(json.data.vpnProtection);
      showTempNotice(`Removed ${ip} from whitelist.`);
    } finally {
      setSaving(false);
    }
  };

  const handleAddManualBlock = async () => {
    const ip = manualBlockIp.trim();
    if (!ip) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(apiUrl('/api/admin/vpn-protection/blocklist'), {
        method: 'POST',
        cache: 'no-store',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders(authToken) },
        body: JSON.stringify({
          ip,
          reason: manualBlockReason.trim() || 'Manually blocked by administrator',
        }),
      });
      const json = await readJsonSafe<{
        vpnProtection?: VpnProtectionOverview;
        error?: string;
      }>(res);
      if (!res.ok || !json.data?.vpnProtection) {
        setError(json.data?.error || json.error || 'Could not block IP address.');
        return;
      }
      setOverview(json.data.vpnProtection);
      setManualBlockIp('');
      setManualBlockReason('');
      showTempNotice(`Manually blocked ${ip} (HTTP 403).`);
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveManualBlock = async (ip: string) => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(
        apiUrl(`/api/admin/vpn-protection/blocklist/${encodeURIComponent(ip)}`),
        {
          method: 'DELETE',
          cache: 'no-store',
          credentials: 'include',
          headers: getAuthHeaders(authToken),
        }
      );
      const json = await readJsonSafe<{
        vpnProtection?: VpnProtectionOverview;
        error?: string;
      }>(res);
      if (!res.ok || !json.data?.vpnProtection) {
        setError(json.data?.error || json.error || 'Could not unblock IP address.');
        return;
      }
      setOverview(json.data.vpnProtection);
      showTempNotice(`Unblocked ${ip}.`);
    } finally {
      setSaving(false);
    }
  };

  const handleTestIp = async () => {
    const ip = testIpInput.trim();
    if (!ip) return;
    setTestingIp(true);
    setTestResult(null);
    setError(null);
    try {
      const res = await fetch(apiUrl('/api/admin/vpn-protection/test-ip'), {
        method: 'POST',
        cache: 'no-store',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders(authToken) },
        body: JSON.stringify({ ip }),
      });
      const json = await readJsonSafe<{ result?: VpnCheckResult; error?: string }>(res);
      if (!res.ok || !json.data?.result) {
        setError(json.data?.error || json.error || 'Failed to test IP address.');
        return;
      }
      setTestResult(json.data.result);
    } catch {
      setError('Network error while testing IP address.');
    } finally {
      setTestingIp(false);
    }
  };

  const handleClearCache = async () => {
    setClearingCache(true);
    setError(null);
    try {
      const res = await fetch(apiUrl('/api/admin/vpn-protection/cache/clear'), {
        method: 'POST',
        cache: 'no-store',
        credentials: 'include',
        headers: getAuthHeaders(authToken),
      });
      const json = await readJsonSafe<{
        clearedEntries?: number;
        vpnProtection?: VpnProtectionOverview;
        error?: string;
      }>(res);
      if (!res.ok) {
        setError(json.data?.error || json.error || 'Failed to clear IP intelligence cache.');
        return;
      }
      if (json.data?.vpnProtection) setOverview(json.data.vpnProtection);
      showTempNotice(`Cleared ${json.data?.clearedEntries ?? 0} cached IP verdicts.`);
    } finally {
      setClearingCache(false);
    }
  };

  const stats = overview?.stats;
  const cfg = overview?.config;

  return (
    <div className="rounded-2xl border border-[#00E5FF]/35 bg-[#0E1326] p-5 space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-white/10 pb-4">
        <div className="flex items-start gap-3">
          <div
            className={`h-12 w-12 shrink-0 rounded-xl border flex items-center justify-center ${
              enabled
                ? 'border-[#00FF87]/45 bg-[#00FF87]/12 text-[#00FF87]'
                : 'border-[#00FF87]/40 bg-[#00FF87]/12 text-[#00FF87]'
            }`}
          >
            {enabled ? (
              <ShieldCheck className="h-6 w-6" />
            ) : (
              <ShieldAlert className="h-6 w-6" />
            )}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-base font-bold text-[#F8FAFC]">
                VPN &amp; Proxy Protection Shield
              </h3>
              <span
                className={`rounded-md border px-2 py-0.5 font-mono-tabular text-[10px] font-bold uppercase ${
                  enabled
                    ? 'border-[#00FF87]/45 bg-[#00FF87]/15 text-[#00FF87]'
                    : 'border-white/10 bg-white/5 text-[#94A3B8]'
                }`}
              >
                {enabled ? 'ENFORCING HTTP 403' : 'STANDBY (OFF)'}
              </span>
              {cfg && !cfg.hasApiKey && (
                <span className="rounded-md border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 font-mono-tabular text-[10px] font-bold text-amber-300">
                  API KEY NEEDED (FAIL-OPEN)
                </span>
              )}
            </div>
            <p className="text-xs text-[#94A3B8] mt-1">
              Server-side middleware protecting homepage, login, UID lookup, dashboard, and all API routes.
              Returns HTTP 403 immediately for blocked connections.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadOverview()}
            className="min-h-[38px] rounded-xl border border-white/10 bg-[#080B16] px-3.5 py-1.5 text-xs font-medium text-[#F8FAFC] hover:border-[#00E5FF] flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            disabled={clearingCache}
            onClick={() => void handleClearCache()}
            className="min-h-[38px] rounded-xl border border-[#00E5FF]/40 bg-[#00E5FF]/15 px-3.5 py-1.5 text-xs font-medium text-[#93C5FD] hover:border-[#00E5FF] flex items-center gap-1.5 cursor-pointer"
          >
            <Database className="h-3.5 w-3.5" />
            Clear Cache ({overview?.cacheSize ?? 0})
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveConfig({ enabled: !enabled })}
            className={`min-h-[38px] rounded-xl px-4 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              enabled
                ? 'border border-[#00FF87]/50 bg-[#00FF87]/20 text-[#00FF87] hover:bg-[#00FF87]/30'
                : 'bg-gradient-to-r from-[#00FF87] via-[#00E5FF] to-[#00E5FF] text-[#080B16]'
            }`}
          >
            <Shield className="h-3.5 w-3.5" />
            {enabled ? 'Disable Shield' : 'Enable Shield'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-400/40 bg-red-500/12 px-4 py-2.5 text-xs text-red-200 flex items-center gap-2">
          <XCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-[#00FF87]/40 bg-[#00FF87]/12 px-4 py-2.5 text-xs text-[#00FF87] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* KPI Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Total Checks', value: stats?.totalChecks ?? 0, color: 'text-[#00E5FF]' },
          { label: 'Total Blocked', value: stats?.totalBlocked ?? 0, color: 'text-[#00FF87]' },
          { label: 'VPN / Proxy', value: (stats?.vpnBlocked ?? 0) + (stats?.proxyBlocked ?? 0), color: 'text-[#00FF87]' },
          { label: 'Tor Exit Nodes', value: stats?.torBlocked ?? 0, color: 'text-red-300' },
          { label: 'Datacenter IPs', value: stats?.datacenterBlocked ?? 0, color: 'text-amber-300' },
          { label: 'Cache Hits', value: stats?.cacheHits ?? 0, color: 'text-[#00FF87]' },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-xl border border-white/10 bg-[#080B16]/85 p-3"
          >
            <div className="text-[10px] uppercase tracking-wider text-[#94A3B8]">
              {kpi.label}
            </div>
            <div className={`font-mono-tabular text-lg font-bold mt-1 ${kpi.color}`}>
              {kpi.value.toLocaleString()}
            </div>
          </div>
        ))}
      </div>

      {/* Detection Rules & Provider Configuration */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Toggles */}
        <div className="rounded-xl border border-white/10 bg-[#080B16]/75 p-4 space-y-3">
          <div className="font-display text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
            Network Blocking Rules
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            {[
              { label: 'Block Commercial VPNs', checked: blockVpn, set: setBlockVpn },
              { label: 'Block HTTP/SOCKS Proxies', checked: blockProxy, set: setBlockProxy },
              { label: 'Block Tor Exit Nodes', checked: blockTor, set: setBlockTor },
              { label: 'Block Datacenter / Hosting IPs', checked: blockDatacenter, set: setBlockDatacenter },
              { label: 'Block Anonymizers / Relays', checked: blockAnonymizer, set: setBlockAnonymizer },
            ].map((rule) => (
              <label
                key={rule.label}
                className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#0E1326] px-3 py-2.5 cursor-pointer hover:border-[#00E5FF]/40"
              >
                <span className="text-[#E2E8F0]">{rule.label}</span>
                <input
                  type="checkbox"
                  checked={rule.checked}
                  onChange={(e) => rule.set(e.target.checked)}
                  className="h-4 w-4 accent-[#00E5FF]"
                />
              </label>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2 text-xs">
            <div>
              <label className="block text-[#94A3B8] mb-1">Timeout (ms)</label>
              <input
                type="number"
                min={1500}
                max={6000}
                step={250}
                value={timeoutMs}
                onChange={(e) => setTimeoutMs(Number(e.target.value) || 3500)}
                className="w-full rounded-lg border border-white/10 bg-[#0E1326] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
              />
            </div>
            <div>
              <label className="block text-[#94A3B8] mb-1">Cache TTL (sec)</label>
              <input
                type="number"
                min={60}
                max={86400}
                step={60}
                value={cacheTtlSeconds}
                onChange={(e) => setCacheTtlSeconds(Number(e.target.value) || 1800)}
                className="w-full rounded-lg border border-white/10 bg-[#0E1326] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
              />
            </div>
            <div>
              <label className="block text-[#94A3B8] mb-1">حد المحاولات قبل الحظر التلقائي</label>
              <input
                type="number"
                min={2}
                max={10}
                step={1}
                value={maxVpnStrikes}
                onChange={(e) => setMaxVpnStrikes(Number(e.target.value) || 3)}
                className="w-full rounded-lg border border-white/10 bg-[#0E1326] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
              />
            </div>
            <div>
              <label className="block text-[#94A3B8] mb-1">مهلة منع تكرار العد (دقائق)</label>
              <input
                type="number"
                min={1}
                max={120}
                step={1}
                value={strikeCooldownMinutes}
                onChange={(e) => setStrikeCooldownMinutes(Number(e.target.value) || 15)}
                className="w-full rounded-lg border border-white/10 bg-[#0E1326] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
              />
            </div>
          </div>
          <div className="text-[11px] text-[#94A3B8]">
            Trusted reverse-proxy hops: <span className="font-mono-tabular text-[#F8FAFC]">{overview?.trustedProxyHops ?? 1}</span>
            {' · '}Fail-open API errors: <span className="font-mono-tabular text-amber-300">{stats?.apiErrors ?? 0}</span>
          </div>
        </div>

        {/* Provider & Write-Only Encrypted API Key */}
        <div className="rounded-xl border border-white/10 bg-[#080B16]/75 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="font-display text-xs font-bold uppercase tracking-wider text-[#00FF87] flex items-center gap-1.5">
              <Globe className="h-3.5 w-3.5" />
              IP Intelligence Provider
            </div>
            <span className="font-mono-tabular text-[10px] text-[#94A3B8]">
              Key:{' '}
              {cfg?.hasApiKey
                ? `Configured (${cfg.apiKeySource === 'env' ? 'ENV' : 'ENCRYPTED'} ····${cfg.apiKeyLast4 || '****'})`
                : 'Not configured'}
            </span>
          </div>

          <div className="text-xs space-y-3">
            <div>
              <label className="block text-[#94A3B8] mb-1">Detection Provider</label>
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value as VpnDetectionProvider)}
                className="w-full rounded-lg border border-white/10 bg-[#0E1326] px-3 py-2 text-[#F8FAFC]"
              >
                {PROVIDER_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label} — {opt.hint}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[#94A3B8] mb-1 flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5 text-[#00E5FF]" />
                Provider API Key (write-only, encrypted at rest)
              </label>
              <div className="flex gap-2">
                <input
                  type="password"
                  autoComplete="new-password"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder={cfg?.hasApiKey ? 'Enter new key to replace...' : 'Paste provider API key...'}
                  className="flex-1 min-w-0 rounded-lg border border-white/10 bg-[#0E1326] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
                />
                {cfg?.apiKeySource === 'encrypted_db' && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveConfig({ clearApiKey: true })}
                    className="rounded-lg border border-red-400/40 bg-red-500/15 px-3 py-2 text-red-300 hover:bg-red-500/25 cursor-pointer shrink-0"
                    title="Clear stored API key"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <p className="text-[10px] text-[#94A3B8] mt-1">
                Keys are AES-256-GCM encrypted on the server and never sent back to the browser. You can also set{' '}
                <code className="text-[#00E5FF]">VPN_DETECTION_API_KEY</code> in environment variables.
              </p>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveConfig()}
                className="min-h-[40px] rounded-lg bg-[#00E5FF] hover:bg-[#00FF87] px-5 py-2 text-xs font-bold text-[#080B16] flex items-center gap-2 cursor-pointer transition-colors"
              >
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Save VPN Protection Settings
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Live IP Test Tool */}
      <div className="rounded-xl border border-[#00E5FF]/25 bg-[#080B16]/75 p-4 space-y-3">
        <div className="font-display text-xs font-bold uppercase tracking-wider text-[#00E5FF] flex items-center gap-1.5">
          <Search className="h-3.5 w-3.5" />
          Live IP Reputation Test (Dry Run)
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            value={testIpInput}
            onChange={(e) => setTestIpInput(e.target.value)}
            placeholder="Enter IPv4 or IPv6 address (e.g. 1.1.1.1 or 8.8.8.8)..."
            className="flex-1 min-w-0 rounded-lg border border-white/10 bg-[#0E1326] px-3 py-2 font-mono-tabular text-xs text-[#F8FAFC] min-h-[40px]"
          />
          <button
            type="button"
            disabled={testingIp || !testIpInput.trim()}
            onClick={() => void handleTestIp()}
            className="min-h-[40px] rounded-xl bg-[#00E5FF] px-4 py-2 text-xs font-bold text-[#080B16] flex items-center justify-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
          >
            {testingIp ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
            Test IP
          </button>
        </div>
        {testResult && (
          <div
            className={`rounded-lg border p-3 text-xs flex flex-wrap items-center justify-between gap-2 ${
              testResult.blocked
                ? 'border-[#00FF87]/45 bg-[#00FF87]/10 text-[#F8FAFC]'
                : 'border-[#00FF87]/40 bg-[#00FF87]/10 text-[#F8FAFC]'
            }`}
          >
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2 font-mono-tabular">
                <span className="font-bold">{testResult.ip}</span>
                <span className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${getReasonBadgeClass(testResult.reason)}`}>
                  {testResult.blocked ? `BLOCKED · ${testResult.reason}` : testResult.reason}
                </span>
                <span className="text-[#94A3B8]">via {testResult.provider}</span>
                {testResult.country && <span className="text-[#00E5FF]">{testResult.country}</span>}
                {testResult.asn && <span className="text-[#94A3B8]">{testResult.asn}</span>}
              </div>
              <div className="text-[#CBD5E1]">{testResult.detail}</div>
            </div>
          </div>
        )}
      </div>

      {/* Whitelist & Manual Blocklist */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Whitelist */}
        <div className="rounded-xl border border-white/10 bg-[#080B16]/75 p-4 space-y-3 text-xs">
          <div className="font-display text-xs font-bold uppercase tracking-wider text-[#00FF87] flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5" />
            Trusted IP Whitelist ({cfg?.whitelistedIps.length ?? 0})
          </div>
          <div className="flex gap-2">
            <input
              value={whitelistIp}
              onChange={(e) => setWhitelistIp(e.target.value)}
              placeholder="Trusted IPv4 / IPv6..."
              className="flex-1 min-w-0 rounded-lg border border-white/10 bg-[#0E1326] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
            />
            <button
              type="button"
              disabled={saving || !whitelistIp.trim()}
              onClick={() => void handleAddWhitelist()}
              className="rounded-lg border border-[#00FF87]/40 bg-[#00FF87]/15 px-3 py-2 font-bold text-[#00FF87] flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>
          <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto">
            {cfg?.whitelistedIps.length === 0 && (
              <span className="text-[#94A3B8]">No whitelisted IPs yet.</span>
            )}
            {cfg?.whitelistedIps.map((ip) => (
              <button
                key={ip}
                type="button"
                onClick={() => void handleRemoveWhitelist(ip)}
                className="rounded-lg border border-[#00FF87]/35 bg-[#00FF87]/10 px-2.5 py-1 font-mono-tabular text-[#00FF87] hover:bg-red-500/20 hover:border-red-400/40 hover:text-red-200 cursor-pointer"
                title="Remove from whitelist"
              >
                {ip} ×
              </button>
            ))}
          </div>
        </div>

        {/* Manual Blocklist */}
        <div className="rounded-xl border border-white/10 bg-[#080B16]/75 p-4 space-y-3 text-xs">
          <div className="font-display text-xs font-bold uppercase tracking-wider text-[#00FF87] flex items-center gap-1.5">
            <Ban className="h-3.5 w-3.5" />
            Manual IP Blocklist ({cfg?.manualBlockedIps.length ?? 0})
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              value={manualBlockIp}
              onChange={(e) => setManualBlockIp(e.target.value)}
              placeholder="IP to block..."
              className="sm:w-40 rounded-lg border border-white/10 bg-[#0E1326] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
            />
            <input
              value={manualBlockReason}
              onChange={(e) => setManualBlockReason(e.target.value)}
              placeholder="Reason (e.g. Abuse / Proxy)..."
              className="flex-1 min-w-0 rounded-lg border border-white/10 bg-[#0E1326] px-3 py-2 text-[#F8FAFC]"
            />
            <button
              type="button"
              disabled={saving || !manualBlockIp.trim()}
              onClick={() => void handleAddManualBlock()}
              className="rounded-lg border border-[#00FF87]/45 bg-[#00FF87]/20 px-3 py-2 font-bold text-[#00FF87] flex items-center justify-center gap-1 cursor-pointer shrink-0 disabled:opacity-50"
            >
              <Ban className="h-3.5 w-3.5" />
              Block
            </button>
          </div>
          <div className="space-y-1.5 max-h-36 overflow-y-auto">
            {cfg?.manualBlockedIps.length === 0 && (
              <span className="text-[#94A3B8]">No manually blocked IPs.</span>
            )}
            {cfg?.manualBlockedIps.map((entry) => (
              <div
                key={entry.ip}
                className="flex items-center justify-between gap-2 rounded-lg border border-[#00FF87]/30 bg-[#00FF87]/10 px-2.5 py-1.5"
              >
                <div className="min-w-0">
                  <span className="font-mono-tabular font-bold text-[#00FF87]">{entry.ip}</span>
                  <span className="text-[#CBD5E1] ml-2 truncate">{entry.reason}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRemoveManualBlock(entry.ip)}
                  className="text-[11px] font-semibold text-[#94A3B8] hover:text-[#00FF87] cursor-pointer shrink-0"
                >
                  Unblock
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Blocked IPs Table */}
      <div className="rounded-xl border border-white/10 bg-[#080B16]/75 overflow-hidden">
        <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
          <span className="font-display text-xs font-bold uppercase tracking-wider text-[#F8FAFC]">
            Recent Blocked Connections
          </span>
          <span className="font-mono-tabular text-[11px] text-[#94A3B8]">
            Showing {overview?.recentLogs.length ?? 0} latest events
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#0E1326] text-[#94A3B8] border-b border-white/10">
              <tr>
                <th className="px-4 py-2.5">Time (DZ)</th>
                <th className="px-4 py-2.5">Masked IP</th>
                <th className="px-4 py-2.5">Reason</th>
                <th className="px-4 py-2.5">Provider / Origin</th>
                <th className="px-4 py-2.5">Route</th>
                <th className="px-4 py-2.5">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {(overview?.recentLogs.length ?? 0) === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-[#94A3B8]">
                    No blocked VPN or Proxy attempts recorded yet.
                  </td>
                </tr>
              ) : (
                overview!.recentLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-2.5 font-mono-tabular text-[#94A3B8] whitespace-nowrap">
                      {formatAlgiersDateTime(log.createdAt)}
                    </td>
                    <td className="px-4 py-2.5 font-mono-tabular text-[#F8FAFC] whitespace-nowrap">
                      {log.ipMasked}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span
                        className={`rounded border px-2 py-0.5 font-mono-tabular text-[10px] font-bold ${getReasonBadgeClass(log.reason)}`}
                      >
                        {log.reason}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-[#CBD5E1] whitespace-nowrap">
                      {log.provider}
                      {log.country ? ` · ${log.country}` : ''}
                      {log.asn ? ` (${log.asn})` : ''}
                    </td>
                    <td className="px-4 py-2.5 font-mono-tabular text-[#00E5FF] max-w-[180px] truncate">
                      {log.method ? `${log.method} ` : ''}
                      {log.path || '-'}
                    </td>
                    <td className="px-4 py-2.5 text-[#94A3B8] max-w-[260px] truncate">
                      {log.detail}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      {/* Account VPN Strikes & Ban Management */}
      <AdminVpnBansSection
        authToken={authToken}
        maxVpnStrikes={overview?.config.maxVpnStrikes ?? maxVpnStrikes}
        onChanged={() => void loadOverview()}
      />
    </div>
  );
}
