import {
  Activity,
  AlertTriangle,
  Ban,
  BookOpen,
  Check,
  Code2,
  Copy,
  Eye,
  EyeOff,
  FlaskConical,
  KeyRound,
  Loader2,
  Play,
  Plus,
  Power,
  RefreshCw,
  ShieldCheck,
  Terminal,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiUrl, getAuthHeaders, readJsonSafe } from '../lib/api.ts';
import type {
  GatewayAnalyticsPayload,
  GatewayKeyRow,
  GatewayKeyTestResult,
  GatewayScope,
} from '../types/krypton.ts';

interface AdminApiGatewayPanelProps {
  authToken?: string | null;
  lang: 'ar' | 'en' | 'fr';
}

type LabTabId = 'keys' | 'tester' | 'codegen' | 'docs' | 'logs';
type GatewayEndpointPath = '/api/v1/freefire/account' | '/api/v1/pubg/account' | '/api/v1/health';
type CodeLangId =
  | 'curl'
  | 'javascript'
  | 'typescript'
  | 'nodejs_axios'
  | 'python'
  | 'php'
  | 'go'
  | 'java'
  | 'csharp'
  | 'rust';

const CODE_LANGUAGES: { id: CodeLangId; label: string; ext: string }[] = [
  { id: 'curl', label: 'cURL', ext: 'sh' },
  { id: 'javascript', label: 'JavaScript', ext: 'js' },
  { id: 'typescript', label: 'TypeScript', ext: 'ts' },
  { id: 'nodejs_axios', label: 'Node.js (Axios)', ext: 'mjs' },
  { id: 'python', label: 'Python', ext: 'py' },
  { id: 'php', label: 'PHP', ext: 'php' },
  { id: 'go', label: 'Go', ext: 'go' },
  { id: 'java', label: 'Java', ext: 'java' },
  { id: 'csharp', label: 'C# (.NET)', ext: 'cs' },
  { id: 'rust', label: 'Rust', ext: 'rs' },
];

const ENDPOINT_OPTIONS: {
  path: GatewayEndpointPath;
  scope: GatewayScope;
  label: string;
}[] = [
  { path: '/api/v1/freefire/account', scope: 'freefire:read', label: 'Free Fire Account' },
  { path: '/api/v1/pubg/account', scope: 'pubg:read', label: 'PUBG Account' },
  { path: '/api/v1/health', scope: 'stats:read', label: 'Gateway Health' },
];

const FF_REGIONS = ['AUTO', 'IND', 'BD'];
const PUBG_REGIONS = ['GLOBAL', 'AUTO', 'ME', 'EU', 'ASIA', 'NA', 'KRJP', 'SA', 'TW', 'VN'];

function buildEndpointUrl(
  baseUrl: string,
  endpoint: GatewayEndpointPath,
  uid: string,
  region: string
): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  if (endpoint === '/api/v1/health') {
    return `${cleanBase}/api/v1/health`;
  }
  const params = new URLSearchParams();
  params.set('uid', uid.trim() || (endpoint === '/api/v1/freefire/account' ? '123456789' : '5123456789'));
  params.set(
    'region',
    (region || (endpoint === '/api/v1/freefire/account' ? 'AUTO' : 'GLOBAL')).toUpperCase()
  );
  return `${cleanBase}${endpoint}?${params.toString()}`;
}

function generateSnippet(
  codeLang: CodeLangId,
  fullUrl: string
): string {
  switch (codeLang) {
    case 'curl':
      return `#!/usr/bin/env bash
set -euo pipefail

# Store your key in KRYPTON_API_KEY env var
: "\${KRYPTON_API_KEY:?Set KRYPTON_API_KEY first}"

curl -fsS -i \\
  -H "X-API-Key: \${KRYPTON_API_KEY}" \\
  -H "Accept: application/json" \\
  "${fullUrl}"`;

    case 'javascript':
      return `const apiKey = process.env.KRYPTON_API_KEY || 'YOUR_KRYPTON_API_KEY';
const url = '${fullUrl}';

async function fetchKryptonData() {
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      'X-API-Key': apiKey,
      Accept: 'application/json',
    },
  });

  const payload = await response.json();
  if (!response.ok || !payload.ok) {
    throw new Error(\`HTTP \${response.status} [\${payload.errorCode || 'ERROR'}]: \${payload.error || 'Request failed'}\`);
  }

  console.log('Rate Limit Remaining:', response.headers.get('x-ratelimit-remaining'));
  console.log(payload);
  return payload;
}

fetchKryptonData().catch((err) => {
  console.error('KRYPTON API Error:', err.message);
  process.exitCode = 1;
});`;

    case 'typescript':
      return `interface KryptonGatewayResponse<T = unknown> {
  ok: boolean;
  game?: string;
  data?: T;
  errorCode?: string;
  error?: string;
  meta?: { latencyMs: number; timestamp?: string };
}

const API_KEY = process.env.KRYPTON_API_KEY ?? 'YOUR_KRYPTON_API_KEY';
const ENDPOINT_URL = '${fullUrl}';

export async function queryKryptonApi(): Promise<KryptonGatewayResponse> {
  const res = await fetch(ENDPOINT_URL, {
    method: 'GET',
    headers: {
      'X-API-Key': API_KEY,
      Accept: 'application/json',
    },
  });

  const data = (await res.json()) as KryptonGatewayResponse;
  if (!res.ok || !data.ok) {
    throw new Error(\`Gateway Error (\${res.status}): \${data.errorCode ?? 'UNKNOWN'} - \${data.error ?? res.statusText}\`);
  }

  return data;
}

queryKryptonApi()
  .then((result) => console.log(JSON.stringify(result, null, 2)))
  .catch((error: unknown) => console.error(error instanceof Error ? error.message : error));`;

    case 'nodejs_axios':
      return `import axios from 'axios';

const client = axios.create({
  timeout: 15000,
  headers: {
    'X-API-Key': process.env.KRYPTON_API_KEY || 'YOUR_KRYPTON_API_KEY',
    Accept: 'application/json',
  },
});

async function run() {
  try {
    const res = await client.get('${fullUrl}');
    console.log('Status:', res.status);
    console.log('RateLimit-Remaining:', res.headers['x-ratelimit-remaining']);
    console.log(res.data);
  } catch (err) {
    if (axios.isAxiosError(err) && err.response) {
      console.error('API Rejected:', err.response.status, err.response.data);
    } else {
      console.error('Network Error:', err.message);
    }
  }
}

run();`;

    case 'python':
      return `import os
import sys
import requests

API_KEY = os.environ.get("KRYPTON_API_KEY", "YOUR_KRYPTON_API_KEY")
URL = "${fullUrl}"

try:
    response = requests.get(
        URL,
        headers={
            "X-API-Key": API_KEY,
            "Accept": "application/json",
        },
        timeout=15,
    )
    payload = response.json()
    if not response.ok or not payload.get("ok"):
        print(
            f"Error {response.status_code} [{payload.get('errorCode')}]: {payload.get('error')}",
            file=sys.stderr,
        )
        sys.exit(1)

    print("Remaining:", response.headers.get("X-RateLimit-Remaining"))
    print(payload)
except requests.RequestException as exc:
    print(f"Network error: {exc}", file=sys.stderr)
    sys.exit(1)`;

    case 'php':
      return `<?php
$apiKey = getenv('KRYPTON_API_KEY') ?: 'YOUR_KRYPTON_API_KEY';
$url = '${fullUrl}';

$ch = curl_init($url);
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 15,
    CURLOPT_HTTPHEADER => [
        'X-API-Key: ' . $apiKey,
        'Accept: application/json',
    ],
]);

$body = curl_exec($ch);
$httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
$curlErr = curl_error($ch);
curl_close($ch);

if ($body === false) {
    fwrite(STDERR, "Request failed: {$curlErr}\\n");
    exit(1);
}

$data = json_decode($body, true);
if ($httpCode >= 400 || empty($data['ok'])) {
    $code = $data['errorCode'] ?? 'ERROR';
    $msg = $data['error'] ?? 'Unknown failure';
    fwrite(STDERR, "HTTP {$httpCode} [{$code}]: {$msg}\\n");
    exit(1);
}

echo json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE) . PHP_EOL;`;

    case 'go':
      return `package main

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"time"
)

func main() {
	apiKey := os.Getenv("KRYPTON_API_KEY")
	if apiKey == "" {
		apiKey = "YOUR_KRYPTON_API_KEY"
	}

	req, err := http.NewRequest(http.MethodGet, "${fullUrl}", nil)
	if err != nil {
		panic(err)
	}
	req.Header.Set("X-API-Key", apiKey)
	req.Header.Set("Accept", "application/json")

	client := &http.Client{Timeout: 15 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		fmt.Fprintf(os.Stderr, "request error: %v\\n", err)
		os.Exit(1)
	}
	defer resp.Body.Close()

	raw, _ := io.ReadAll(resp.Body)
	var payload map[string]any
	if err := json.Unmarshal(raw, &payload); err != nil {
		fmt.Fprintf(os.Stderr, "invalid JSON (%d): %s\\n", resp.StatusCode, string(raw))
		os.Exit(1)
	}
	if resp.StatusCode >= 400 {
		fmt.Fprintf(os.Stderr, "API error %d: %v\\n", resp.StatusCode, payload)
		os.Exit(1)
	}
	fmt.Printf("OK (%s remaining): %v\\n", resp.Header.Get("X-RateLimit-Remaining"), payload)
}`;

    case 'java':
      return `import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

public class KryptonApiClient {
    public static void main(String[] args) throws Exception {
        String apiKey = System.getenv("KRYPTON_API_KEY");
        if (apiKey == null || apiKey.isBlank()) {
            apiKey = "YOUR_KRYPTON_API_KEY";
        }

        HttpClient client = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .build();

        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create("${fullUrl}"))
                .timeout(Duration.ofSeconds(15))
                .header("X-API-Key", apiKey)
                .header("Accept", "application/json")
                .GET()
                .build();

        HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() >= 400) {
            System.err.println("API Error (" + response.statusCode() + "): " + response.body());
            System.exit(1);
        }
        System.out.println(response.body());
    }
}`;

    case 'csharp':
      return `using System;
using System.Net.Http;
using System.Text.Json;
using System.Threading.Tasks;

class KryptonApiExample
{
    static async Task Main()
    {
        var apiKey = Environment.GetEnvironmentVariable("KRYPTON_API_KEY") ?? "YOUR_KRYPTON_API_KEY";
        using var client = new HttpClient { Timeout = TimeSpan.FromSeconds(15) };
        client.DefaultRequestHeaders.Add("X-API-Key", apiKey);
        client.DefaultRequestHeaders.Add("Accept", "application/json");

        var response = await client.GetAsync("${fullUrl}");
        var body = await response.Content.ReadAsStringAsync();

        using var doc = JsonDocument.Parse(body);
        if (!response.IsSuccessStatusCode)
        {
            Console.Error.WriteLine($"Error {(int)response.StatusCode}: {body}");
            Environment.Exit(1);
        }

        Console.WriteLine(JsonSerializer.Serialize(doc.RootElement, new JsonSerializerOptions { WriteIndented = true }));
    }
}`;

    case 'rust':
      return `use std::env;
use std::time::Duration;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let api_key = env::var("KRYPTON_API_KEY").unwrap_or_else(|_| "YOUR_KRYPTON_API_KEY".into());
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(15))
        .build()?;

    let resp = client
        .get("${fullUrl}")
        .header("X-API-Key", api_key)
        .header("Accept", "application/json")
        .send()
        .await?;

    let status = resp.status();
    let body: serde_json::Value = resp.json().await?;
    if !status.is_success() {
        eprintln!("Gateway Error ({}): {}", status, body);
        std::process::exit(1);
    }

    println!("{}", serde_json::to_string_pretty(&body)?);
    Ok(())
}`;
  }
}

export function AdminApiGatewayPanel({ authToken, lang }: AdminApiGatewayPanelProps) {
  const isAr = lang === 'ar';
  const [activeTab, setActiveTab] = useState<LabTabId>('keys');
  const [data, setData] = useState<GatewayAnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Key Creation State
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [rateLimit, setRateLimit] = useState(60);
  const [expiresAtLocal, setExpiresAtLocal] = useState('');
  const [scopes, setScopes] = useState<GatewayScope[]>(['freefire:read', 'stats:read']);
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [keyStatusFilter, setKeyStatusFilter] = useState<'all' | 'active' | 'disabled' | 'expired' | 'revoked'>('all');
  const [keySearch, setKeySearch] = useState('');

  // Tester State
  const [testerKey, setTesterKey] = useState('');
  const [showTesterKey, setShowTesterKey] = useState(false);
  const [testEndpoint, setTestEndpoint] = useState<GatewayEndpointPath>('/api/v1/freefire/account');
  const [testUid, setTestUid] = useState('');
  const [testRegion, setTestRegion] = useState('AUTO');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<GatewayKeyTestResult | null>(null);
  const [copiedTestJson, setCopiedTestJson] = useState(false);

  // Code Generator State
  const [codeEndpoint, setCodeEndpoint] = useState<GatewayEndpointPath>('/api/v1/freefire/account');
  const [codeUid, setCodeUid] = useState('123456789');
  const [codeRegion, setCodeRegion] = useState('AUTO');
  const [codeLang, setCodeLang] = useState<CodeLangId>('curl');
  const [copiedCode, setCopiedCode] = useState(false);

  // Usage Logs Filter
  const [logStatusFilter, setLogStatusFilter] = useState<'all' | 'success' | 'errors'>('all');

  const baseUrl = useMemo(() => {
    if (typeof window !== 'undefined' && window.location?.origin) {
      return window.location.origin;
    }
    return 'https://YOUR_DOMAIN';
  }, []);

  const loadGateway = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(apiUrl('/api/admin/gateway'), {
        credentials: 'include',
        headers: getAuthHeaders(authToken),
        cache: 'no-store',
      });
      const parsed = await readJsonSafe<GatewayAnalyticsPayload & { error?: string }>(res);
      if (!res.ok || !parsed.data?.summary) {
        setError(parsed.data?.error || 'Failed to load Developer API Lab data.');
        return;
      }
      setData(parsed.data);
    } catch {
      setError('Network error loading Developer API Lab.');
    } finally {
      setLoading(false);
    }
  }, [authToken]);

  useEffect(() => {
    void loadGateway();
  }, [loadGateway]);

  const toggleScope = (scope: GatewayScope) => {
    setScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || scopes.length === 0) return;
    setCreating(true);
    setError(null);
    try {
      let expiresAtIso: string | null = null;
      if (expiresAtLocal.trim()) {
        const dt = new Date(expiresAtLocal);
        if (Number.isNaN(dt.getTime())) {
          setError(isAr ? 'تاريخ انتهاء الصلاحية غير صالح.' : 'Invalid expiration date.');
          setCreating(false);
          return;
        }
        expiresAtIso = dt.toISOString();
      }
      const res = await fetch(apiUrl('/api/admin/gateway/keys'), {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(authToken),
        },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || undefined,
          scopes,
          rateLimitPerMinute: Number(rateLimit) || 60,
          expiresAt: expiresAtIso,
        }),
      });
      const parsed = await readJsonSafe<{ plaintextKey?: string; error?: string }>(res);
      if (!res.ok || !parsed.data?.plaintextKey) {
        setError(parsed.data?.error || 'Could not create API key.');
        return;
      }
      setRevealedKey(parsed.data.plaintextKey);
      setCopiedKey(false);
      setName('');
      setDescription('');
      setExpiresAtLocal('');
      await loadGateway();
    } catch {
      setError('Network error creating API key.');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleEnabled = async (key: GatewayKeyRow) => {
    const res = await fetch(apiUrl(`/api/admin/gateway/keys/${encodeURIComponent(key.id)}`), {
      method: 'PATCH',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeaders(authToken),
      },
      body: JSON.stringify({ enabled: !key.enabled }),
    });
    if (res.ok) await loadGateway();
  };

  const handleRevoke = async (keyId: string) => {
    const res = await fetch(
      apiUrl(`/api/admin/gateway/keys/${encodeURIComponent(keyId)}/revoke`),
      {
        method: 'POST',
        credentials: 'include',
        headers: getAuthHeaders(authToken),
      }
    );
    if (res.ok) await loadGateway();
  };

  const handleDelete = async (key: GatewayKeyRow) => {
    const res = await fetch(apiUrl(`/api/admin/gateway/keys/${encodeURIComponent(key.id)}`), {
      method: 'DELETE',
      credentials: 'include',
      headers: getAuthHeaders(authToken),
    });
    if (res.ok) await loadGateway();
  };

  const handleCopyPlaintext = async () => {
    if (!revealedKey) return;
    try {
      await navigator.clipboard.writeText(revealedKey);
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleRunTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testerKey.trim()) return;
    setTesting(true);
    setError(null);
    setCopiedTestJson(false);
    try {
      const res = await fetch(apiUrl('/api/admin/gateway/test'), {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(authToken),
        },
        body: JSON.stringify({
          apiKey: testerKey.trim(),
          endpoint: testEndpoint,
          uid: testEndpoint === '/api/v1/health' ? undefined : testUid.trim() || undefined,
          region: testEndpoint === '/api/v1/health' ? undefined : testRegion,
        }),
      });
      const parsed = await readJsonSafe<GatewayKeyTestResult & { error?: string }>(res);
      if (!parsed.data || typeof parsed.data.status !== 'number') {
        setError(parsed.data?.error || 'Failed to run live API test.');
        return;
      }
      setTestResult(parsed.data);
      await loadGateway();
    } catch {
      setError('Network error running API Key test.');
    } finally {
      setTesting(false);
    }
  };

  const filteredKeys = useMemo(() => {
    const list = data?.keys || [];
    const q = keySearch.trim().toLowerCase();
    return list.filter((k) => {
      if (keyStatusFilter !== 'all' && k.status !== keyStatusFilter) return false;
      if (!q) return true;
      return (
        k.name.toLowerCase().includes(q) ||
        (k.description || '').toLowerCase().includes(q) ||
        k.keyPrefix.toLowerCase().includes(q) ||
        k.id.toLowerCase().includes(q)
      );
    });
  }, [data?.keys, keyStatusFilter, keySearch]);

  const filteredLogs = useMemo(() => {
    const logs = data?.recentLogs || [];
    return logs.filter((l) => {
      if (logStatusFilter === 'success') return l.success;
      if (logStatusFilter === 'errors') return !l.success;
      return true;
    });
  }, [data?.recentLogs, logStatusFilter]);

  const codeFullUrl = useMemo(
    () => buildEndpointUrl(baseUrl, codeEndpoint, codeUid, codeRegion),
    [baseUrl, codeEndpoint, codeUid, codeRegion]
  );

  const generatedSnippet = useMemo(
    () => generateSnippet(codeLang, codeFullUrl),
    [codeLang, codeFullUrl]
  );

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(generatedSnippet);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleCopyTestJson = async () => {
    if (!testResult) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(testResult.data, null, 2));
      setCopiedTestJson(true);
      setTimeout(() => setCopiedTestJson(false), 2000);
    } catch {
      // ignore
    }
  };

  const tabs: { id: LabTabId; label: string; icon: typeof KeyRound }[] = [
    { id: 'keys', label: isAr ? 'إدارة المفاتيح' : 'API Keys', icon: KeyRound },
    { id: 'tester', label: isAr ? 'اختبار المفتاح الحي' : 'API Key Tester', icon: FlaskConical },
    { id: 'codegen', label: isAr ? 'مولّد الأكواد (10 لغات)' : 'Code Generator (10)', icon: Code2 },
    { id: 'docs', label: isAr ? 'التوثيق والأمثلة' : 'API Docs', icon: BookOpen },
    { id: 'logs', label: isAr ? 'الاستخدام والأخطاء' : 'Usage & Error Logs', icon: Activity },
  ];

  return (
    <div className="space-y-5">
      {/* Header & Summary */}
      <div className="rounded-2xl border border-white/10 bg-[#0E1326] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#FF8C33]/35 bg-[#FF8C33]/10 text-[#FF8C33]">
              <Terminal className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-[#F8FAFC]">
                {isAr ? 'مختبر API المطورين — KRYPTON Developer API Lab' : 'KRYPTON Developer API Lab'}
              </h3>
              <p className="text-xs text-[#94A3B8]">
                {isAr
                  ? 'إصدار مفاتيح مشفرة (SHA-256)، اختبار حي لنقاط النهاية، ومولّد أكواد بـ 10 لغات مع عزل كامل لمزودي المنصة'
                  : 'SHA-256 hashed developer keys, live endpoint tester, 10-language SDK code generator, and zero upstream provider exposure.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadGateway()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#080B16] px-3 py-1.5 text-xs font-semibold text-[#F8FAFC] hover:border-[#00E5FF]/50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{isAr ? 'تحديث' : 'Refresh'}</span>
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {data && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl border border-white/10 bg-[#080B16] p-3">
              <div className="text-[#94A3B8]">{isAr ? 'المفاتيح النشطة' : 'Active Keys'}</div>
              <div className="mt-1 font-mono-tabular text-lg font-bold text-[#00FF87]">
                {data.summary.activeKeys} / {data.summary.totalKeys}
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#080B16] p-3">
              <div className="text-[#94A3B8]">{isAr ? 'إجمالي الطلبات' : 'Total Requests'}</div>
              <div className="mt-1 font-mono-tabular text-lg font-bold text-[#00E5FF]">
                {data.summary.totalRequests.toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#080B16] p-3">
              <div className="text-[#94A3B8]">{isAr ? 'نسبة النجاح' : 'Success Rate'}</div>
              <div className="mt-1 font-mono-tabular text-lg font-bold text-[#F8FAFC]">
                {data.summary.successRate}%
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#080B16] p-3">
              <div className="text-[#94A3B8]">{isAr ? 'متوسط الاستجابة' : 'Avg Latency'}</div>
              <div className="mt-1 font-mono-tabular text-lg font-bold text-[#FF8C33]">
                {data.summary.avgLatencyMs} ms
              </div>
            </div>
          </div>
        )}

        {/* Lab Workspace Tabs */}
        <div className="flex flex-wrap gap-2 border-t border-white/10 pt-3">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                  active
                    ? 'border-[#FF8C33]/60 bg-[#FF8C33]/15 text-[#FF8C33]'
                    : 'border-white/10 bg-[#080B16] text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: API KEYS MANAGER */}
      {activeTab === 'keys' && (
        <div className="rounded-2xl border border-white/10 bg-[#0E1326] p-5 space-y-4">
          <form onSubmit={(e) => void handleCreate(e)} className="rounded-xl border border-white/10 bg-[#080B16] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-bold text-[#F8FAFC]">
                {isAr ? 'إصدار مفتاح API جديد' : 'Generate New Developer API Key'}
              </div>
              <span className="text-[11px] font-mono-tabular text-[#94A3B8]">SHA-256 Hashed</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={isAr ? 'اسم المفتاح (مثال: Discord Bot)' : 'Key name (e.g. Discord Bot)'}
                className="md:col-span-4 min-h-[40px] rounded-xl border border-white/10 bg-[#0E1326] px-3 text-xs text-[#F8FAFC]"
                required
              />
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={isAr ? 'وصف مختصر (اختياري)' : 'Description (optional)'}
                maxLength={200}
                className="md:col-span-4 min-h-[40px] rounded-xl border border-white/10 bg-[#0E1326] px-3 text-xs text-[#F8FAFC]"
              />
              <input
                type="number"
                min={1}
                max={600}
                value={rateLimit}
                onChange={(e) => setRateLimit(Number(e.target.value))}
                className="md:col-span-2 min-h-[40px] rounded-xl border border-white/10 bg-[#0E1326] px-3 text-xs font-mono-tabular text-[#F8FAFC]"
                title={isAr ? 'الحد الأقصى للطلبات في الدقيقة' : 'Requests per minute'}
              />
              <input
                type="datetime-local"
                value={expiresAtLocal}
                onChange={(e) => setExpiresAtLocal(e.target.value)}
                className="md:col-span-2 min-h-[40px] rounded-xl border border-white/10 bg-[#0E1326] px-2.5 text-[11px] font-mono-tabular text-[#F8FAFC]"
                title={isAr ? 'تاريخ انتهاء الصلاحية (اختياري)' : 'Optional expiration timestamp'}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-[11px] text-[#94A3B8]">{isAr ? 'الصلاحيات:' : 'Scopes:'}</span>
              {(['freefire:read', 'pubg:read', 'stats:read'] as const).map((sc) => (
                <button
                  key={sc}
                  type="button"
                  onClick={() => toggleScope(sc)}
                  className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-mono-tabular cursor-pointer ${
                    scopes.includes(sc)
                      ? 'border-[#00E5FF]/50 bg-[#00E5FF]/15 text-[#00E5FF]'
                      : 'border-white/10 bg-[#0E1326] text-[#94A3B8]'
                  }`}
                >
                  {sc}
                </button>
              ))}
              <button
                type="submit"
                disabled={creating || !name.trim() || scopes.length === 0}
                className="ms-auto inline-flex items-center gap-1.5 rounded-xl bg-[#FF8C33] px-4 py-2 text-xs font-bold text-[#080B16] disabled:opacity-50 cursor-pointer"
              >
                {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                <span>{isAr ? 'إنشاء المفتاح' : 'Generate Key'}</span>
              </button>
            </div>

            {revealedKey && (
              <div className="rounded-xl border border-[#00FF87]/40 bg-[#00FF87]/10 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#00FF87]">
                    {isAr
                      ? 'انسخ المفتاح الآن — يُعرض لمرة واحدة فقط ولا يُخزّن بنصه الصريح:'
                      : 'Copy this key now — shown once only and never stored in plaintext:'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setTesterKey(revealedKey);
                      setActiveTab('tester');
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#00E5FF] px-2.5 py-1 text-[11px] font-bold text-[#080B16] cursor-pointer"
                  >
                    <FlaskConical className="h-3 w-3" />
                    <span>{isAr ? 'اختبره الآن' : 'Use in Tester'}</span>
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <code className="flex-1 truncate rounded-lg bg-black/50 px-2.5 py-1.5 text-xs font-mono-tabular text-[#F8FAFC]">
                    {revealedKey}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopyPlaintext()}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#0E1326] px-2.5 py-1.5 text-xs text-[#F8FAFC] cursor-pointer"
                  >
                    {copiedKey ? <Check className="h-3.5 w-3.5 text-[#00FF87]" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedKey ? (isAr ? 'نُسخ' : 'Copied') : (isAr ? 'نسخ' : 'Copy')}</span>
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
              className="w-full sm:w-64 min-h-[36px] rounded-xl border border-white/10 bg-[#080B16] px-3 text-xs text-[#F8FAFC]"
            />
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'active', 'disabled', 'expired', 'revoked'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setKeyStatusFilter(st)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-mono-tabular cursor-pointer ${
                    keyStatusFilter === st
                      ? 'border-[#00E5FF]/50 bg-[#00E5FF]/15 text-[#00E5FF]'
                      : 'border-white/10 bg-[#080B16] text-[#94A3B8]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {/* Keys Table */}
          <div className="overflow-x-auto rounded-xl border border-white/10">
            <table className="w-full text-start text-xs font-mono-tabular">
              <thead className="bg-[#080B16] text-[#94A3B8]">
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
              <tbody className="divide-y divide-white/5">
                {filteredKeys.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-[#94A3B8] font-sans">
                      {loading
                        ? isAr ? 'جاري التحميل...' : 'Loading...'
                        : isAr ? 'لا توجد مفاتيح مطابقة.' : 'No matching API keys.'}
                    </td>
                  </tr>
                ) : (
                  filteredKeys.map((k) => (
                    <tr key={k.id} className="hover:bg-white/[0.02]">
                      <td className="py-2.5 px-3">
                        <div className="font-sans font-bold text-[#F8FAFC]">{k.name}</div>
                        {k.description && (
                          <div className="font-sans text-[11px] text-[#94A3B8] max-w-[220px] truncate">
                            {k.description}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="text-[#00E5FF]">{k.keyPrefix}•••</div>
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
                          <div className="text-amber-300">Exp: {k.expiresAt.slice(0, 16).replace('T', ' ')}</div>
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
                                onClick={() => void handleToggleEnabled(k)}
                                title={k.enabled ? (isAr ? 'تعطيل' : 'Disable') : (isAr ? 'تفعيل' : 'Enable')}
                                className="rounded-lg border border-white/10 p-1.5 text-[#CBD5E1] hover:border-[#00E5FF]/50 cursor-pointer"
                              >
                                <Power className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleRevoke(k.id)}
                                title={isAr ? 'إلغاء نهائي' : 'Revoke'}
                                className="rounded-lg border border-amber-400/25 p-1.5 text-amber-300 hover:bg-amber-400/10 cursor-pointer"
                              >
                                <Ban className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleDelete(k)}
                            title={isAr ? 'حذف' : 'Delete'}
                            className="rounded-lg border border-red-500/25 p-1.5 text-red-300 hover:bg-red-500/10 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: LIVE API KEY TESTER */}
      {activeTab === 'tester' && (
        <div className="rounded-2xl border border-white/10 bg-[#0E1326] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-[#F8FAFC] flex items-center gap-2">
                <FlaskConical className="h-4 w-4 text-[#00E5FF]" />
                <span>{isAr ? 'مختبر فحص مفتاح API المباشر' : 'Live API Key Verification Console'}</span>
              </h4>
              <p className="text-xs text-[#94A3B8]">
                {isAr
                  ? 'ينفّذ طلباً حقيقياً على بوابة /api/v1/* ويُظهر حالة HTTP، زمن الاستجابة، وترويسات Rate Limit دون تسجيل المفتاح.'
                  : 'Dispatches a real HTTP request to /api/v1/* and reports authentic status, latency, and rate-limit headers without logging plaintext keys.'}
              </p>
            </div>
          </div>

          <form onSubmit={(e) => void handleRunTest(e)} className="rounded-xl border border-white/10 bg-[#080B16] p-4 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-5 relative">
                <input
                  type={showTesterKey ? 'text' : 'password'}
                  value={testerKey}
                  onChange={(e) => setTesterKey(e.target.value)}
                  placeholder="kff_live_..."
                  required
                  className="w-full min-h-[40px] rounded-xl border border-white/10 bg-[#0E1326] px-3 pe-10 text-xs font-mono-tabular text-[#F8FAFC]"
                />
                <button
                  type="button"
                  onClick={() => setShowTesterKey((v) => !v)}
                  className="absolute inset-y-0 end-2.5 flex items-center text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                  aria-label="Toggle key visibility"
                >
                  {showTesterKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              <select
                value={testEndpoint}
                onChange={(e) => {
                  const next = e.target.value as GatewayEndpointPath;
                  setTestEndpoint(next);
                  setTestRegion(next === '/api/v1/pubg/account' ? 'GLOBAL' : 'AUTO');
                }}
                className="md:col-span-3 min-h-[40px] rounded-xl border border-white/10 bg-[#0E1326] px-3 text-xs font-mono-tabular text-[#F8FAFC]"
              >
                {ENDPOINT_OPTIONS.map((ep) => (
                  <option key={ep.path} value={ep.path}>
                    GET {ep.path}
                  </option>
                ))}
              </select>

              {testEndpoint !== '/api/v1/health' && (
                <>
                  <input
                    type="text"
                    value={testUid}
                    onChange={(e) => setTestUid(e.target.value)}
                    placeholder={isAr ? 'Player UID' : 'Player UID'}
                    className="md:col-span-2 min-h-[40px] rounded-xl border border-white/10 bg-[#0E1326] px-3 text-xs font-mono-tabular text-[#F8FAFC]"
                  />
                  <select
                    value={testRegion}
                    onChange={(e) => setTestRegion(e.target.value)}
                    className="md:col-span-2 min-h-[40px] rounded-xl border border-white/10 bg-[#0E1326] px-3 text-xs font-mono-tabular text-[#F8FAFC]"
                  >
                    {(testEndpoint === '/api/v1/freefire/account' ? FF_REGIONS : PUBG_REGIONS).map((reg) => (
                      <option key={reg} value={reg}>
                        {reg}
                      </option>
                    ))}
                  </select>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-mono-tabular text-[#94A3B8]">
                Target: {buildEndpointUrl(baseUrl, testEndpoint, testUid, testRegion)}
              </span>
              <button
                type="submit"
                disabled={testing || !testerKey.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#00E5FF] px-4 py-2 text-xs font-bold text-[#080B16] disabled:opacity-50 cursor-pointer"
              >
                {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                <span>{isAr ? 'تنفيذ الاختبار' : 'Run Live Test'}</span>
              </button>
            </div>
          </form>

          {testResult && (
            <div className="rounded-xl border border-white/10 bg-[#080B16] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono-tabular">
                  <span
                    className={`rounded-lg px-2.5 py-1 font-bold ${
                      testResult.ok
                        ? 'bg-[#00FF87]/15 text-[#00FF87]'
                        : testResult.status >= 500
                        ? 'bg-red-500/20 text-red-300'
                        : 'bg-amber-400/15 text-amber-300'
                    }`}
                  >
                    HTTP {testResult.status} {testResult.statusText}
                  </span>
                  <span className="rounded-lg border border-white/10 bg-[#0E1326] px-2.5 py-1 text-[#FF8C33]">
                    {testResult.latencyMs} ms
                  </span>
                  {testResult.headers.limit && (
                    <span className="rounded-lg border border-white/10 bg-[#0E1326] px-2.5 py-1 text-[#00E5FF]">
                      Limit: {testResult.headers.remaining ?? '?'} / {testResult.headers.limit}
                    </span>
                  )}
                  {testResult.headers.retryAfter && (
                    <span className="rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-red-300">
                      Retry-After: {testResult.headers.retryAfter}s
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyTestJson()}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#0E1326] px-2.5 py-1.5 text-xs text-[#F8FAFC] cursor-pointer"
                >
                  {copiedTestJson ? <Check className="h-3.5 w-3.5 text-[#00FF87]" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedTestJson ? (isAr ? 'نُسخ' : 'Copied') : (isAr ? 'نسخ JSON' : 'Copy JSON')}</span>
                </button>
              </div>
              <pre className="max-h-96 overflow-auto rounded-xl border border-white/10 bg-black/50 p-3 text-[11px] font-mono-tabular text-[#E2E8F0]">
                {typeof testResult.data === 'string'
                  ? testResult.data
                  : JSON.stringify(testResult.data, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: CODE GENERATOR (EXACT 10 LANGUAGES) */}
      {activeTab === 'codegen' && (
        <div className="rounded-2xl border border-white/10 bg-[#0E1326] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-[#F8FAFC] flex items-center gap-2">
                <Code2 className="h-4 w-4 text-[#FF8C33]" />
                <span>{isAr ? 'مولّد أكواد التكامل — 10 لغات برمجة' : 'Integration Code Generator — 10 Languages'}</span>
              </h4>
              <p className="text-xs text-[#94A3B8]">
                {isAr
                  ? 'أكواد جاهزة للإنتاج تستخدم متغيرات البيئة ومعالجة الأخطاء ومتزامنة مع المسار والمعاملات.'
                  : 'Production-ready snippets using environment variables, JSON parsing, and full HTTP error handling.'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 rounded-xl border border-white/10 bg-[#080B16] p-3">
            <select
              value={codeEndpoint}
              onChange={(e) => {
                const next = e.target.value as GatewayEndpointPath;
                setCodeEndpoint(next);
                setCodeRegion(next === '/api/v1/pubg/account' ? 'GLOBAL' : 'AUTO');
              }}
              className="md:col-span-5 min-h-[38px] rounded-xl border border-white/10 bg-[#0E1326] px-3 text-xs font-mono-tabular text-[#F8FAFC]"
            >
              {ENDPOINT_OPTIONS.map((ep) => (
                <option key={ep.path} value={ep.path}>
                  GET {ep.path} ({ep.scope})
                </option>
              ))}
            </select>
            {codeEndpoint !== '/api/v1/health' && (
              <>
                <input
                  type="text"
                  value={codeUid}
                  onChange={(e) => setCodeUid(e.target.value)}
                  placeholder="UID"
                  className="md:col-span-4 min-h-[38px] rounded-xl border border-white/10 bg-[#0E1326] px-3 text-xs font-mono-tabular text-[#F8FAFC]"
                />
                <select
                  value={codeRegion}
                  onChange={(e) => setCodeRegion(e.target.value)}
                  className="md:col-span-3 min-h-[38px] rounded-xl border border-white/10 bg-[#0E1326] px-3 text-xs font-mono-tabular text-[#F8FAFC]"
                >
                  {(codeEndpoint === '/api/v1/freefire/account' ? FF_REGIONS : PUBG_REGIONS).map((reg) => (
                    <option key={reg} value={reg}>
                      {reg}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CODE_LANGUAGES.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => {
                  setCodeLang(l.id);
                  setCopiedCode(false);
                }}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-mono-tabular cursor-pointer ${
                  codeLang === l.id
                    ? 'border-[#00E5FF]/60 bg-[#00E5FF]/15 text-[#00E5FF] font-bold'
                    : 'border-white/10 bg-[#080B16] text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>

          <div className="rounded-xl border border-white/10 bg-[#080B16] overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2 text-xs">
              <span className="font-mono-tabular text-[#94A3B8]">
                {CODE_LANGUAGES.find((x) => x.id === codeLang)?.label} · {codeFullUrl}
              </span>
              <button
                type="button"
                onClick={() => void handleCopySnippet()}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#0E1326] px-2.5 py-1 text-xs text-[#F8FAFC] cursor-pointer"
              >
                {copiedCode ? <Check className="h-3.5 w-3.5 text-[#00FF87]" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedCode ? (isAr ? 'تم النسخ!' : 'Copied!') : (isAr ? 'نسخ الكود' : 'Copy Code')}</span>
              </button>
            </div>
            <pre className="max-h-[420px] overflow-auto p-4 text-xs font-mono-tabular text-[#E2E8F0] leading-relaxed" dir="ltr">
              {generatedSnippet}
            </pre>
          </div>
        </div>
      )}

      {/* TAB 4: API DOCUMENTATION */}
      {activeTab === 'docs' && data?.documentation && (
        <div className="rounded-2xl border border-white/10 bg-[#0E1326] p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-[#F8FAFC]">
            <BookOpen className="h-4 w-4 text-[#00E5FF]" />
            <span>{isAr ? 'التوثيق الرسمي لبوابة KRYPTON API' : 'KRYPTON Gateway API Reference'}</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs font-mono-tabular">
            <div className="rounded-xl border border-white/10 bg-[#080B16] p-3 space-y-1">
              <div className="text-[#94A3B8]">Base URL</div>
              <div className="text-[#00FF87]">{baseUrl}</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#080B16] p-3 space-y-1">
              <div className="text-[#94A3B8]">Authentication</div>
              <div className="text-[#00E5FF]">{data.documentation.authHeader}</div>
            </div>
          </div>

          <div className="space-y-2.5">
            {data.documentation.endpoints.map((ep) => (
              <div key={ep.path} className="rounded-xl border border-white/10 bg-[#080B16] p-3.5 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono-tabular">
                  <span className="rounded bg-[#00FF87]/15 px-1.5 py-0.5 font-bold text-[#00FF87]">{ep.method}</span>
                  <span className="font-bold text-[#F8FAFC]">{ep.path}</span>
                  <span className="rounded border border-white/10 px-1.5 py-0.5 text-[10px] text-[#FF8C33]">
                    scope: {ep.scope}
                  </span>
                </div>
                <div className="text-xs text-[#94A3B8]">{ep.params}</div>
                <code className="block overflow-x-auto rounded-lg bg-black/40 px-2.5 py-1.5 text-[11px] text-[#00E5FF]" dir="ltr">
                  {ep.example.replace('https://YOUR_DOMAIN', baseUrl)}
                </code>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-white/10 bg-[#080B16] p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#F8FAFC]">
              <ShieldCheck className="h-4 w-4 text-[#FF8C33]" />
              <span>{isAr ? 'أكواد الأخطاء وحدود المعدل (Rate Limiting)' : 'Error Codes & Rate-Limit Headers'}</span>
            </div>
            <p className="text-[11px] text-[#94A3B8]">
              {isAr
                ? 'ترسل البوابة ترويسات X-RateLimit-Limit و X-RateLimit-Remaining و X-RateLimit-Reset مع كل استجابة، وتُعيد Retry-After عند تجاوز الحد (429).'
                : 'Every authenticated response includes X-RateLimit-Limit, X-RateLimit-Remaining, and X-RateLimit-Reset headers; 429 responses include Retry-After.'}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1 text-xs font-mono-tabular">
              {data.documentation.errorCodes.map((err) => (
                <div key={err.code} className="flex items-start justify-between gap-2 rounded-lg border border-white/10 bg-[#0E1326] p-2.5">
                  <div>
                    <div className="font-bold text-[#F8FAFC]">{err.code}</div>
                    <div className="font-sans text-[11px] text-[#94A3B8]">{err.desc}</div>
                  </div>
                  <span className="rounded bg-white/5 px-1.5 py-0.5 text-[11px] text-[#FF8C33]">
                    {err.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: USAGE & ERROR LOGS */}
      {activeTab === 'logs' && (
        <div className="rounded-2xl border border-white/10 bg-[#0E1326] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-[#F8FAFC] flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#00FF87]" />
              <span>{isAr ? 'سجل الاستهلاك والأخطاء لكل مفتاح' : 'Per-Key Usage & Error Telemetry'}</span>
            </h4>
            <div className="flex gap-1.5">
              {(['all', 'success', 'errors'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setLogStatusFilter(f)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-mono-tabular cursor-pointer ${
                    logStatusFilter === f
                      ? 'border-[#00E5FF]/50 bg-[#00E5FF]/15 text-[#00E5FF]'
                      : 'border-white/10 bg-[#080B16] text-[#94A3B8]'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-white/10">
            <table className="w-full text-start text-xs font-mono-tabular">
              <thead className="bg-[#080B16] text-[#94A3B8]">
                <tr>
                  <th className="py-2.5 px-3 text-start">Time</th>
                  <th className="py-2.5 px-3 text-start">Key Prefix</th>
                  <th className="py-2.5 px-3 text-start">Endpoint</th>
                  <th className="py-2.5 px-3 text-start">Status</th>
                  <th className="py-2.5 px-3 text-start">Latency</th>
                  <th className="py-2.5 px-3 text-end">Quick Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-[#94A3B8] font-sans">
                      {isAr ? 'لا توجد سجلات طلبات مطابقة بعد.' : 'No matching gateway request logs yet.'}
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((log) => {
                    const keyObj = log.keyId ? data?.keys.find((k) => k.id === log.keyId) : undefined;
                    return (
                      <tr key={log.id} className="hover:bg-white/[0.02]">
                        <td className="py-2 px-3 text-[11px] text-[#94A3B8]">
                          {log.timestamp.slice(0, 19).replace('T', ' ')}
                        </td>
                        <td className="py-2 px-3 text-[#00E5FF]">{log.keyPrefix}•••</td>
                        <td className="py-2 px-3 text-[#F8FAFC]">
                          <span className="text-[#94A3B8] mr-1.5">{log.method}</span>
                          {log.endpoint}
                        </td>
                        <td className="py-2 px-3">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              log.success ? 'bg-[#00FF87]/15 text-[#00FF87]' : 'bg-red-500/15 text-red-300'
                            }`}
                          >
                            {log.status} {log.errorCode ? `· ${log.errorCode}` : ''}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-[#FF8C33]">{log.latencyMs} ms</td>
                        <td className="py-2 px-3 text-end">
                          {keyObj && keyObj.status === 'active' && (
                            <button
                              type="button"
                              onClick={() => void handleRevoke(keyObj.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-400/30 px-2 py-1 text-[10px] text-amber-300 hover:bg-amber-400/10 cursor-pointer"
                            >
                              <Ban className="h-3 w-3" />
                              <span>{isAr ? 'إلغاء' : 'Revoke'}</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
