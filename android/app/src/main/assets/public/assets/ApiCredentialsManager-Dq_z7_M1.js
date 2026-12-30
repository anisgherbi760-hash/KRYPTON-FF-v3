import { r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import { At as Eye, D as Sparkles, J as PenLine, L as Search, U as Power, V as RefreshCw, Vt as Copy, W as Plus, _n as require_react, i as X, j as ShieldCheck, jt as EyeOff, lt as LoaderCircle, pt as KeyRound, qt as CircleCheck, r as Zap, v as TriangleAlert, y as Trash2, z as RotateCw } from "./vendor-icons-BDpXabJv.js";
import { A as apiUrl, M as getAuthHeaders, P as readJsonSafe } from "./index-Dlnp3fb6.js";
import { t as require_jsx_runtime } from "./vendor-react-D7WaWjj5.js";
// src/components/ApiCredentialsManager.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
var SERVICE_TYPES = [
	{
		value: "openai",
		label: "OpenAI (ChatGPT)",
		defaultUrl: "https://api.openai.com"
	},
	{
		value: "anthropic",
		label: "Anthropic (Claude)",
		defaultUrl: "https://api.anthropic.com"
	},
	{
		value: "gemini",
		label: "Google Gemini",
		defaultUrl: "https://generativelanguage.googleapis.com"
	},
	{
		value: "freefire",
		label: "Free Fire Provider",
		defaultUrl: "https://"
	},
	{
		value: "pubg",
		label: "PUBG Provider",
		defaultUrl: "https://"
	},
	{
		value: "custom_rest",
		label: "Custom REST API",
		defaultUrl: "https://"
	},
	{
		value: "external_website",
		label: "External Website API",
		defaultUrl: "https://"
	}
];
function emptyDraft() {
	return {
		id: null,
		name: "",
		serviceType: "openai",
		serviceName: "",
		description: "",
		apiKey: "",
		envVarName: "",
		baseUrl: "https://api.openai.com",
		endpoint: "/v1/models",
		httpMethod: "GET",
		authMethod: "bearer",
		authHeader: "Authorization",
		authPrefix: "Bearer ",
		authParamName: "api_key",
		modelName: "gpt-4o-mini",
		headersJson: "{}",
		queryParamsJson: "{}",
		jsonBody: "",
		responseMappingJson: "{\n  \"external_name\": \"nickname\",\n  \"player_level\": \"level\",\n  \"total_likes\": \"likes\"\n}",
		associatedProviderId: "",
		associatedService: "",
		timeoutMs: 8e3,
		maxRetries: 1,
		rateLimitPerMinute: 60,
		enabled: true
	};
}
function recordToDraft(c) {
	return {
		id: c.id,
		name: c.name,
		serviceType: c.serviceType,
		serviceName: c.serviceName,
		description: c.description,
		apiKey: "",
		envVarName: c.envVarName || "",
		baseUrl: c.baseUrl,
		endpoint: c.endpoint,
		httpMethod: c.httpMethod,
		authMethod: c.authMethod,
		authHeader: c.authHeader,
		authPrefix: c.authPrefix,
		authParamName: c.authParamName,
		modelName: c.modelName || "",
		headersJson: JSON.stringify(c.headers || {}, null, 2),
		queryParamsJson: JSON.stringify(c.queryParams || {}, null, 2),
		jsonBody: c.jsonBody || "",
		responseMappingJson: JSON.stringify(c.responseMapping || {}, null, 2),
		associatedProviderId: c.associatedProviderId || "",
		associatedService: c.associatedService || "",
		timeoutMs: c.timeoutMs,
		maxRetries: c.maxRetries,
		rateLimitPerMinute: c.rateLimitPerMinute,
		enabled: c.enabled
	};
}
function parseJsonObject(raw, label) {
	const trimmed = raw.trim();
	if (!trimmed || trimmed === "{}") return {};
	const parsed = JSON.parse(trimmed);
	if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error(`${label} must be a valid JSON object.`);
	const out = {};
	for (const [k, v] of Object.entries(parsed)) if (k.trim()) out[k.trim()] = String(v ?? "");
	return out;
}
function ApiCredentialsManager({ authToken, lang }) {
	const isAr = lang === "ar";
	const [overview, setOverview] = (0, import_react.useState)(null);
	const [loading, setLoading] = (0, import_react.useState)(true);
	const [busy, setBusy] = (0, import_react.useState)(null);
	const [error, setError] = (0, import_react.useState)(null);
	const [notice, setNotice] = (0, import_react.useState)(null);
	const [search, setSearch] = (0, import_react.useState)("");
	const [typeFilter, setTypeFilter] = (0, import_react.useState)("all");
	const [draft, setDraft] = (0, import_react.useState)(null);
	const [showSecretInput, setShowSecretInput] = (0, import_react.useState)(false);
	const [detailTarget, setDetailTarget] = (0, import_react.useState)(null);
	const [deleteTarget, setDeleteTarget] = (0, import_react.useState)(null);
	const [rotateTarget, setRotateTarget] = (0, import_react.useState)(null);
	const [rotateValue, setRotateValue] = (0, import_react.useState)("");
	const [testResults, setTestResults] = (0, import_react.useState)({});
	const [verifying, setVerifying] = (0, import_react.useState)(false);
	const [verifyResult, setVerifyResult] = (0, import_react.useState)(null);
	const [discoveredModels, setDiscoveredModels] = (0, import_react.useState)([]);
	const [showAdvanced, setShowAdvanced] = (0, import_react.useState)(false);
	const loadCredentials = (0, import_react.useCallback)(async () => {
		setLoading(true);
		setError(null);
		try {
			const res = await fetch(apiUrl("/api/admin/credentials"), {
				cache: "no-store",
				credentials: "include",
				headers: getAuthHeaders(authToken)
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !Array.isArray(parsed.data?.credentials)) {
				setError(parsed.data?.error || parsed.error || "Failed to load API credentials.");
				return;
			}
			setOverview(parsed.data);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Network error.");
		} finally {
			setLoading(false);
		}
	}, [authToken]);
	(0, import_react.useEffect)(() => {
		loadCredentials();
	}, [loadCredentials]);
	const filtered = (0, import_react.useMemo)(() => {
		const q = search.trim().toLowerCase();
		return (overview?.credentials || []).filter((c) => {
			if (typeFilter !== "all" && c.serviceType !== typeFilter) return false;
			if (!q) return true;
			return c.name.toLowerCase().includes(q) || c.serviceName.toLowerCase().includes(q) || c.baseUrl.toLowerCase().includes(q) || (c.envVarName || "").toLowerCase().includes(q);
		});
	}, [
		overview,
		search,
		typeFilter
	]);
	const handleVerifyAutoConfigure = async () => {
		if (!draft || !draft.name.trim() || !draft.apiKey.trim()) {
			setError(isAr ? "الرجاء إدخال اسم المزود ومفتاح API للتحقق." : "Please enter provider name and API key to verify.");
			return;
		}
		setError(null);
		setNotice(null);
		setVerifying(true);
		setVerifyResult(null);
		try {
			const res = await fetch(apiUrl("/api/admin/credentials/verify-autoconfig"), {
				method: "POST",
				cache: "no-store",
				credentials: "include",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				body: JSON.stringify({
					name: draft.name.trim(),
					serviceType: draft.serviceType,
					apiKey: draft.apiKey.trim(),
					baseUrl: draft.baseUrl,
					endpoint: draft.endpoint
				})
			});
			const parsed = await readJsonSafe(res);
			const data = parsed.data;
			if (!res.ok || !parsed.ok || !data?.testResult) {
				setError(data?.error || parsed.error || "Verification failed.");
				return;
			}
			setVerifyResult(data.testResult);
			const models = data.models && data.models.length > 0 ? data.models : null;
			if (models) setDiscoveredModels(models);
			const discoveredBaseUrl = data.discoveredBaseUrl;
			const discoveredEndpoint = data.discoveredEndpoint;
			const authMethod = data.authMethod;
			const authHeader = data.authHeader;
			const authParamName = data.authParamName;
			if (models || discoveredBaseUrl) setDraft((prev) => prev ? {
				...prev,
				...models ? { modelName: models[0] } : {},
				...discoveredBaseUrl ? {
					baseUrl: discoveredBaseUrl,
					endpoint: discoveredEndpoint || prev.endpoint,
					authMethod: authMethod || prev.authMethod,
					authHeader: authHeader || prev.authHeader,
					authParamName: authParamName || prev.authParamName
				} : {}
			} : prev);
			if (data.testResult.ok) setNotice(isAr ? "تم التحقق والاكتشاف بنجاح! يمكنك حفظ المزود الآن." : "Verified & auto-configured successfully! You can save the provider now.");
			else setError(data.testResult.error || data.testResult.message);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Network error verifying credentials.");
		} finally {
			setVerifying(false);
		}
	};
	const handleSave = async (e) => {
		e.preventDefault();
		if (!draft) return;
		setError(null);
		setNotice(null);
		let headers;
		let queryParams;
		let responseMapping;
		try {
			headers = parseJsonObject(draft.headersJson, "Headers");
			queryParams = parseJsonObject(draft.queryParamsJson, "Query Params");
			responseMapping = parseJsonObject(draft.responseMappingJson, "Response Mapping");
			if (draft.jsonBody.trim()) JSON.parse(draft.jsonBody);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Invalid JSON field.");
			return;
		}
		const isCreate = !draft.id;
		const payload = {
			name: draft.name.trim(),
			serviceType: draft.serviceType,
			serviceName: draft.serviceName.trim() || draft.serviceType,
			description: draft.description.trim(),
			envVarName: draft.envVarName.trim().toUpperCase() || null,
			baseUrl: draft.baseUrl.trim(),
			endpoint: draft.endpoint.trim() || "/",
			httpMethod: draft.httpMethod,
			authMethod: draft.authMethod,
			authHeader: draft.authHeader.trim(),
			authPrefix: draft.authPrefix,
			authParamName: draft.authParamName.trim() || "api_key",
			modelName: draft.modelName.trim() || null,
			headers,
			queryParams,
			jsonBody: draft.jsonBody.trim() || null,
			responseMapping,
			associatedProviderId: draft.associatedProviderId.trim() || null,
			associatedService: draft.associatedService.trim() || null,
			timeoutMs: Number(draft.timeoutMs) || 8e3,
			maxRetries: Number(draft.maxRetries) || 0,
			rateLimitPerMinute: Number(draft.rateLimitPerMinute) || 60,
			enabled: draft.enabled
		};
		if (draft.apiKey.trim()) payload.apiKey = draft.apiKey.trim();
		setBusy("save");
		try {
			const endpoint = isCreate ? "/api/admin/credentials" : `/api/admin/credentials/${encodeURIComponent(draft.id)}`;
			const res = await fetch(apiUrl(endpoint), {
				method: isCreate ? "POST" : "PUT",
				credentials: "include",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				body: JSON.stringify(payload)
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !Array.isArray(parsed.data?.credentials)) {
				setError([parsed.data?.error || parsed.error, ...parsed.data?.details || []].filter(Boolean).join(" — ") || "Failed to save API credential.");
				return;
			}
			setOverview(parsed.data);
			setDraft(null);
			setShowSecretInput(false);
			setVerifyResult(null);
			setDiscoveredModels([]);
			setShowAdvanced(false);
			setNotice(isAr ? isCreate ? "تم حفظ مفتاح API مشفّراً على الخادم بنجاح." : "تم تحديث إعدادات المفتاح بنجاح." : isCreate ? "API credential saved securely with AES-256-GCM encryption." : "API credential updated successfully.");
		} catch (err) {
			setError(err instanceof Error ? err.message : "Network error.");
		} finally {
			setBusy(null);
		}
	};
	const handleTest = async (id) => {
		setBusy(`test:${id}`);
		setError(null);
		try {
			const res = await fetch(apiUrl(`/api/admin/credentials/${encodeURIComponent(id)}/test`), {
				method: "POST",
				credentials: "include",
				headers: getAuthHeaders(authToken)
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !parsed.data?.test) {
				setError(parsed.data?.error || parsed.error || "Test request failed.");
				return;
			}
			setOverview({
				credentials: parsed.data.credentials,
				encryptionConfigured: parsed.data.encryptionConfigured,
				encryptionSource: parsed.data.encryptionSource
			});
			setTestResults((prev) => ({
				...prev,
				[id]: parsed.data.test
			}));
		} catch (err) {
			setError(err instanceof Error ? err.message : "Network error.");
		} finally {
			setBusy(null);
		}
	};
	const handleToggle = async (c) => {
		setBusy(`toggle:${c.id}`);
		setError(null);
		try {
			const res = await fetch(apiUrl(`/api/admin/credentials/${encodeURIComponent(c.id)}/status`), {
				method: "PATCH",
				credentials: "include",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				body: JSON.stringify({ enabled: !c.enabled })
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !Array.isArray(parsed.data?.credentials)) {
				setError(parsed.data?.error || parsed.error || "Failed to update status.");
				return;
			}
			setOverview(parsed.data);
		} finally {
			setBusy(null);
		}
	};
	const handleDuplicate = async (id) => {
		setBusy(`dup:${id}`);
		setError(null);
		try {
			const res = await fetch(apiUrl(`/api/admin/credentials/${encodeURIComponent(id)}/duplicate`), {
				method: "POST",
				credentials: "include",
				headers: getAuthHeaders(authToken)
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !Array.isArray(parsed.data?.credentials)) {
				setError(parsed.data?.error || parsed.error || "Failed to duplicate credential.");
				return;
			}
			setOverview(parsed.data);
			setNotice(isAr ? "تم إنشاء نسخة مستقلة دون نسخ المفتاح السري." : "Configuration duplicated (secret key was not copied).");
		} finally {
			setBusy(null);
		}
	};
	const handleRotate = async () => {
		if (!rotateTarget || !rotateValue.trim()) return;
		setBusy(`rotate:${rotateTarget.id}`);
		setError(null);
		try {
			const res = await fetch(apiUrl(`/api/admin/credentials/${encodeURIComponent(rotateTarget.id)}/rotate`), {
				method: "POST",
				credentials: "include",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				body: JSON.stringify({ apiKey: rotateValue.trim() })
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !Array.isArray(parsed.data?.credentials)) {
				setError(parsed.data?.error || parsed.error || "Key rotation failed.");
				return;
			}
			setOverview(parsed.data);
			setRotateTarget(null);
			setRotateValue("");
			setNotice(isAr ? "تم تدوير المفتاح وتشفيره بنجاح." : "API key rotated and re-encrypted successfully.");
		} finally {
			setBusy(null);
		}
	};
	const handleDelete = async (id) => {
		setBusy(`del:${id}`);
		setError(null);
		try {
			const res = await fetch(apiUrl(`/api/admin/credentials/${encodeURIComponent(id)}`), {
				method: "DELETE",
				credentials: "include",
				headers: getAuthHeaders(authToken)
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !Array.isArray(parsed.data?.credentials)) {
				setError(parsed.data?.error || parsed.error || "Failed to delete credential.");
				return;
			}
			setOverview(parsed.data);
			setDeleteTarget(null);
			setNotice(isAr ? "تم حذف المفتاح من قاعدة البيانات بنجاح." : "Credential deleted from database.");
		} finally {
			setBusy(null);
		}
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-6",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#0E1326] p-5",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "space-y-1",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-2 text-[#00E5FF]",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KeyRound, { className: "h-5 w-5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
							className: "text-lg font-extrabold text-[#F8FAFC]",
							children: isAr ? "مدير مفاتيح API ومنشئ الربط المخصص" : "API Credentials Manager & Custom REST Builder"
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-xs text-[#94A3B8]",
						children: isAr ? "إدارة مفاتيح OpenAI وAnthropic ومزودي Free Fire وPUBG والـ APIs الخارجية بتشفير AES-256-GCM على الخادم فقط دون كشفها للمتصفح." : "Manage encrypted OpenAI, Anthropic, Free Fire, PUBG, and Custom REST API keys strictly on the server with AES-256-GCM."
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex flex-wrap items-center gap-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => void loadCredentials(),
						className: "inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#080B16] px-3 py-2 text-xs font-semibold text-[#E2E8F0] hover:border-[#00E5FF]/60 cursor-pointer min-h-[40px]",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "تحديث" : "Refresh" })]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => {
							setDraft(emptyDraft());
							setShowSecretInput(false);
							setVerifyResult(null);
							setDiscoveredModels([]);
							setShowAdvanced(false);
						},
						className: "krypton-btn-neon inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold cursor-pointer min-h-[40px]",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, { className: "h-4 w-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "إضافة مفتاح / API" : "Add Credential / API" })]
					})]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid grid-cols-1 sm:grid-cols-3 gap-3",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl border border-white/10 bg-[#0E1326] p-4 flex items-center gap-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, { className: "h-5 w-5 text-[#00FF87] shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "min-w-0",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[11px] text-[#94A3B8]",
								children: isAr ? "تشفير الخادم" : "Server Vault"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-sm font-bold text-[#F8FAFC] truncate",
								children: overview?.encryptionConfigured ? "AES-256-GCM Dedicated" : "AES-256-GCM Active"
							})]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl border border-white/10 bg-[#0E1326] p-4",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "text-[11px] text-[#94A3B8]",
							children: isAr ? "إجمالي المفاتيح" : "Total Credentials"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "text-xl font-black text-[#F8FAFC] font-mono-tabular",
							children: overview?.credentials.length || 0
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl border border-white/10 bg-[#0E1326] p-4",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "text-[11px] text-[#94A3B8]",
							children: isAr ? "المفعّلة" : "Enabled"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "text-xl font-black text-[#00E5FF] font-mono-tabular",
							children: (overview?.credentials || []).filter((c) => c.enabled).length
						})]
					})
				]
			}),
			error && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				role: "alert",
				className: "rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 p-3 text-xs text-[#FCA5A5] flex items-center gap-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "h-4 w-4 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "flex-1",
					children: error
				})]
			}),
			notice && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				role: "status",
				className: "rounded-xl border border-[#00FF87]/40 bg-[#00FF87]/10 p-3 text-xs text-[#86EFAC] flex items-center gap-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-4 w-4 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "flex-1",
					children: notice
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex flex-col sm:flex-row gap-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "relative flex-1",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Search, { className: "h-4 w-4 text-[#94A3B8] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						type: "text",
						value: search,
						onChange: (e) => setSearch(e.target.value),
						placeholder: isAr ? "ابحث باسم المفتاح أو الرابط أو المتغير..." : "Search by name, URL, or env var...",
						className: "w-full rounded-xl border border-white/15 bg-[#080B16] ps-9 pe-3 py-2.5 text-xs text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#00E5FF] focus:outline-none min-h-[42px]"
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
					value: typeFilter,
					onChange: (e) => setTypeFilter(e.target.value),
					className: "rounded-xl border border-white/15 bg-[#080B16] px-3 py-2.5 text-xs text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none min-h-[42px]",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
						value: "all",
						children: isAr ? "جميع الأنواع" : "All Service Types"
					}), SERVICE_TYPES.map((st) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
						value: st.value,
						children: st.label
					}, st.value))]
				})]
			}),
			loading ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex items-center justify-center py-12 text-[#94A3B8] gap-2 text-sm",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-4 w-4 animate-spin" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "جارٍ تحميل المفاتيح..." : "Loading credentials..." })]
			}) : filtered.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-2xl border border-dashed border-white/15 bg-[#080B16]/60 p-10 text-center space-y-2",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KeyRound, { className: "h-8 w-8 mx-auto text-[#64748B]" }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "text-sm font-bold text-[#E2E8F0]",
						children: isAr ? "لا توجد مفاتيح مطابقة" : "No API credentials found"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-xs text-[#94A3B8]",
						children: isAr ? "أضف مفتاح API حقيقي أو رابط REST مخصص لبدء الاختبار والربط." : "Add a real API key or custom REST integration to test and connect."
					})
				]
			}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "grid grid-cols-1 lg:grid-cols-2 gap-4",
				children: filtered.map((c) => {
					const liveTest = testResults[c.id];
					const okState = liveTest ? liveTest.ok : c.lastTestOk;
					return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-2xl border border-white/10 bg-[#0E1326] p-5 space-y-4",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-start justify-between gap-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "min-w-0 space-y-1",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex flex-wrap items-center gap-2",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
												className: "text-sm font-extrabold text-[#F8FAFC] truncate",
												children: c.name
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "rounded-md border border-[#9333EA]/40 bg-[#9333EA]/15 px-2 py-0.5 text-[10px] font-bold uppercase text-[#E9D5FF]",
												children: c.serviceType
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: `rounded-md px-2 py-0.5 text-[10px] font-bold ${c.enabled ? "bg-[#00FF87]/15 text-[#00FF87] border border-[#00FF87]/35" : "bg-white/5 text-[#94A3B8] border border-white/15"}`,
												children: c.enabled ? isAr ? "مفعّل" : "Enabled" : isAr ? "معطّل" : "Disabled"
											})
										]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "text-[11px] font-mono text-[#94A3B8] break-all",
										children: [
											c.httpMethod,
											" ",
											c.baseUrl,
											c.endpoint
										]
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-end shrink-0",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[10px] font-bold text-[#00E5FF]",
										children: c.keySource === "stored_encrypted" ? "Vault Encrypted" : c.keySource === "env" ? `ENV: ${c.envVarName}` : "No Key"
									})
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "rounded-lg bg-[#080B16] border border-white/5 p-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[#64748B]",
											children: isAr ? "الطلبات" : "Requests"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "font-bold text-[#F8FAFC] font-mono-tabular",
											children: c.totalRequests
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "rounded-lg bg-[#080B16] border border-white/5 p-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[#64748B]",
											children: isAr ? "الأخطاء" : "Errors"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "font-bold text-[#FCA5A5] font-mono-tabular",
											children: c.totalErrors
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "rounded-lg bg-[#080B16] border border-white/5 p-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[#64748B]",
											children: isAr ? "متوسط الزمن" : "Avg ms"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "font-bold text-[#00E5FF] font-mono-tabular",
											children: [c.avgLatencyMs, "ms"]
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "rounded-lg bg-[#080B16] border border-white/5 p-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[#64748B]",
											children: isAr ? "آخر اختبار" : "Last Test"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: `font-bold ${okState === true ? "text-[#00FF87]" : okState === false ? "text-[#F87171]" : "text-[#94A3B8]"}`,
											children: liveTest?.classification || c.lastTestStatus || "untested"
										})]
									})
								]
							}),
							(liveTest?.message || c.lastTestMessage) && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[11px] rounded-lg bg-[#080B16] border border-white/10 px-3 py-2 text-[#CBD5E1] break-words",
								children: liveTest?.message || c.lastTestMessage
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex flex-wrap gap-2 pt-1",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										disabled: busy === `test:${c.id}`,
										onClick: () => void handleTest(c.id),
										className: "inline-flex items-center gap-1.5 rounded-lg bg-[#00E5FF]/15 border border-[#00E5FF]/40 px-3 py-1.5 text-xs font-bold text-[#00E5FF] hover:bg-[#00E5FF]/25 cursor-pointer disabled:opacity-50 min-h-[36px]",
										children: [busy === `test:${c.id}` ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3.5 w-3.5 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Zap, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "اختبار المفتاح" : "Test Key" })]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										onClick: () => {
											setDraft(recordToDraft(c));
											setShowSecretInput(false);
											setVerifyResult(null);
											setDiscoveredModels([]);
											setShowAdvanced(false);
										},
										className: "inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-[#E2E8F0] hover:bg-white/5 cursor-pointer min-h-[36px]",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(PenLine, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "تعديل" : "Edit" })]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										onClick: () => {
											setRotateTarget(c);
											setRotateValue("");
										},
										className: "inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-[#E2E8F0] hover:bg-white/5 cursor-pointer min-h-[36px]",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RotateCw, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "تدوير" : "Rotate" })]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										onClick: () => void handleToggle(c),
										disabled: busy === `toggle:${c.id}`,
										className: "inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-[#E2E8F0] hover:bg-white/5 cursor-pointer min-h-[36px]",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Power, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: c.enabled ? isAr ? "تعطيل" : "Disable" : isAr ? "تفعيل" : "Enable" })]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										onClick: () => void handleDuplicate(c.id),
										disabled: busy === `dup:${c.id}`,
										className: "inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-[#E2E8F0] hover:bg-white/5 cursor-pointer min-h-[36px]",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Copy, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "نسخ" : "Duplicate" })]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										onClick: () => setDetailTarget(c),
										className: "inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-[#E2E8F0] hover:bg-white/5 cursor-pointer min-h-[36px]",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Eye, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "تفاصيل" : "Details" })]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										onClick: () => setDeleteTarget(c),
										className: "inline-flex items-center gap-1.5 rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 px-3 py-1.5 text-xs font-bold text-[#FCA5A5] hover:bg-[#EF4444]/20 cursor-pointer min-h-[36px]",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "حذف" : "Delete" })]
									})
								]
							})
						]
					}, c.id);
				})
			}),
			draft && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				role: "dialog",
				"aria-modal": "true",
				className: "fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
					onSubmit: handleSave,
					className: "w-full max-w-2xl rounded-2xl border border-[#00E5FF]/35 bg-[#0B1020] p-6 space-y-4 max-h-[90dvh] overflow-y-auto",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between border-b border-white/10 pb-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "rounded-lg border border-[#00E5FF]/35 bg-[#00E5FF]/10 p-2 text-[#00E5FF]",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sparkles, { className: "h-4 w-4" })
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
									className: "text-base font-extrabold text-[#F8FAFC]",
									children: draft.id ? isAr ? "تعديل مفتاح API" : "Edit API Credential" : isAr ? "إضافة مزود API جديد (اكتشاف تلقائي)" : "Add API Provider (Verify & Auto Configure)"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-[11px] text-[#94A3B8]",
									children: isAr ? "أدخل اسم المزود والمفتاح واضغط على تحقق لاكتشاف الإعدادات والبنود تلقائياً." : "Enter provider name & API key, then click Verify to auto-discover settings and models."
								})] })]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setDraft(null),
								className: "p-1 text-[#94A3B8] hover:text-white cursor-pointer",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "h-5 w-5" })
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "space-y-3 text-xs",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "grid grid-cols-1 sm:grid-cols-2 gap-3",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
										className: "space-y-1",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: "text-[#CBD5E1] font-semibold",
											children: [isAr ? "اسم المزود" : "Provider Name", " *"]
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											required: true,
											value: draft.name,
											onChange: (e) => setDraft({
												...draft,
												name: e.target.value
											}),
											placeholder: "e.g. My OpenAI Production",
											className: "w-full rounded-xl border border-white/15 bg-[#080B16] px-3.5 py-2.5 text-[#F8FAFC]"
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
										className: "space-y-1",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-[#CBD5E1] font-semibold",
											children: isAr ? "نوع المزود" : "Service Type"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
											value: draft.serviceType,
											onChange: (e) => {
												const st = e.target.value;
												const meta = SERVICE_TYPES.find((x) => x.value === st);
												setDraft({
													...draft,
													serviceType: st,
													baseUrl: draft.id ? draft.baseUrl : meta?.defaultUrl || draft.baseUrl,
													authMethod: st === "anthropic" ? "api_key_header" : st === "gemini" ? "query_param" : "bearer",
													authHeader: st === "anthropic" ? "x-api-key" : "Authorization",
													authParamName: st === "gemini" ? "key" : "api_key",
													authPrefix: st === "anthropic" ? "" : "Bearer "
												});
												setDiscoveredModels([]);
												setVerifyResult(null);
											},
											className: "w-full rounded-xl border border-white/15 bg-[#080B16] px-3.5 py-2.5 text-[#F8FAFC]",
											children: SERVICE_TYPES.map((st) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
												value: st.value,
												children: st.label
											}, st.value))
										})]
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
									className: "space-y-1 block",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "text-[#CBD5E1] font-semibold",
										children: [isAr ? "مفتاح API (API Key)" : "API Key", " *"]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "relative",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											type: showSecretInput ? "text" : "password",
											required: !draft.id,
											autoComplete: "new-password",
											value: draft.apiKey,
											onChange: (e) => setDraft({
												...draft,
												apiKey: e.target.value
											}),
											placeholder: draft.id ? "Leave blank to keep existing stored key" : "sk-... or api_key_...",
											className: "w-full rounded-xl border border-white/15 bg-[#080B16] ps-3.5 pe-10 py-2.5 font-mono text-[#F8FAFC]"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											onClick: () => setShowSecretInput((p) => !p),
											className: "absolute top-1/2 -translate-y-1/2 end-3 text-[#94A3B8] hover:text-white cursor-pointer",
											children: showSecretInput ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(EyeOff, { className: "h-4 w-4" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Eye, { className: "h-4 w-4" })
										})]
									})]
								}),
								![
									"openai",
									"anthropic",
									"gemini"
								].includes(draft.serviceType) && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "grid grid-cols-1 sm:grid-cols-2 gap-3",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
										className: "space-y-1",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-[#CBD5E1] font-semibold",
											children: "Base URL (HTTPS) *"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											required: true,
											type: "url",
											value: draft.baseUrl,
											onChange: (e) => setDraft({
												...draft,
												baseUrl: e.target.value
											}),
											placeholder: "https://api.example.com",
											className: "w-full rounded-xl border border-white/15 bg-[#080B16] px-3.5 py-2.5 font-mono text-[#F8FAFC]"
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
										className: "space-y-1",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-[#CBD5E1] font-semibold",
											children: "Endpoint"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											value: draft.endpoint,
											onChange: (e) => setDraft({
												...draft,
												endpoint: e.target.value
											}),
											placeholder: "/v1/check",
											className: "w-full rounded-xl border border-white/15 bg-[#080B16] px-3.5 py-2.5 font-mono text-[#F8FAFC]"
										})]
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "pt-1 flex flex-wrap items-center justify-between gap-3",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										disabled: verifying || !draft.name.trim() || !draft.apiKey.trim(),
										onClick: () => void handleVerifyAutoConfigure(),
										className: "krypton-btn-neon rounded-xl px-4 py-2.5 text-xs font-extrabold cursor-pointer disabled:opacity-50 inline-flex items-center gap-2",
										children: [verifying ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-4 w-4 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sparkles, { className: "h-4 w-4 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "تحقق وإعداد تلقائي (Verify & Auto Configure)" : "Verify & Auto Configure" })]
									}), discoveredModels.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center gap-2 flex-1 min-w-[220px]",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-[11px] text-[#94A3B8] whitespace-nowrap",
											children: isAr ? "النموذج الافتراضي:" : "Default Model:"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
											value: draft.modelName,
											onChange: (e) => setDraft({
												...draft,
												modelName: e.target.value
											}),
											className: "w-full rounded-xl border border-[#00E5FF]/40 bg-[#080B16] px-3 py-1.5 text-xs text-[#00E5FF] font-mono",
											children: discoveredModels.map((m) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
												value: m,
												children: m
											}, m))
										})]
									})]
								}),
								verifyResult && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: `rounded-xl border px-4 py-3 text-xs font-mono-tabular space-y-1 ${verifyResult.ok ? "border-emerald-400/35 bg-emerald-500/10 text-emerald-200" : "border-red-400/35 bg-red-500/10 text-red-200"}`,
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center justify-between font-bold",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: "inline-flex items-center gap-1.5",
											children: [verifyResult.ok ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-4 w-4 text-emerald-400" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "h-4 w-4 text-red-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: verifyResult.ok ? "Connection Verified Successfully" : "Verification Failed" })]
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
											"HTTP ",
											verifyResult.httpStatus ?? "ERR",
											" · ",
											verifyResult.latencyMs,
											"ms"
										] })]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "text-[11px] font-sans opacity-90",
										children: verifyResult.message || verifyResult.error
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "border-t border-white/10 pt-3",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => setShowAdvanced((p) => !p),
										className: "text-xs font-semibold text-[#00E5FF] hover:underline cursor-pointer inline-flex items-center gap-1",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: showAdvanced ? isAr ? "إخفاء الإعدادات المتقدمة" : "Hide Advanced Settings" : isAr ? "عرض الإعدادات المتقدمة (Base URL, Endpoints, Headers)" : "Show Advanced Settings (Base URL, Endpoints, Headers)" })
									}), showAdvanced && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl border border-white/10 bg-[#080B16]",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
												className: "space-y-1",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "text-[#CBD5E1] font-semibold",
													children: "Base URL (HTTPS) *"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													required: true,
													type: "url",
													value: draft.baseUrl,
													onChange: (e) => setDraft({
														...draft,
														baseUrl: e.target.value
													}),
													className: "w-full rounded-xl border border-white/15 bg-[#0B1020] px-3 py-2 font-mono text-[#F8FAFC]"
												})]
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
												className: "space-y-1",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "text-[#CBD5E1] font-semibold",
													children: "Endpoint"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													value: draft.endpoint,
													onChange: (e) => setDraft({
														...draft,
														endpoint: e.target.value
													}),
													className: "w-full rounded-xl border border-white/15 bg-[#0B1020] px-3 py-2 font-mono text-[#F8FAFC]"
												})]
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
												className: "space-y-1",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "text-[#CBD5E1] font-semibold",
													children: "HTTP Method"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
													value: draft.httpMethod,
													onChange: (e) => setDraft({
														...draft,
														httpMethod: e.target.value
													}),
													className: "w-full rounded-xl border border-white/15 bg-[#0B1020] px-3 py-2 text-[#F8FAFC]",
													children: [
														"GET",
														"POST",
														"PUT",
														"PATCH",
														"DELETE"
													].map((m) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
														value: m,
														children: m
													}, m))
												})]
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
												className: "space-y-1",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "text-[#CBD5E1] font-semibold",
													children: "Auth Method"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
													value: draft.authMethod,
													onChange: (e) => setDraft({
														...draft,
														authMethod: e.target.value
													}),
													className: "w-full rounded-xl border border-white/15 bg-[#0B1020] px-3 py-2 text-[#F8FAFC]",
													children: [
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
															value: "bearer",
															children: "Bearer Token"
														}),
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
															value: "api_key_header",
															children: "API Key Header"
														}),
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
															value: "query_param",
															children: "Query Parameter"
														}),
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
															value: "none",
															children: "None"
														})
													]
												})]
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
												className: "space-y-1",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "text-[#CBD5E1] font-semibold",
													children: "Auth Header / Param Name"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													value: draft.authHeader,
													onChange: (e) => setDraft({
														...draft,
														authHeader: e.target.value
													}),
													className: "w-full rounded-xl border border-white/15 bg-[#0B1020] px-3 py-2 font-mono text-[#F8FAFC]"
												})]
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
												className: "space-y-1",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "text-[#CBD5E1] font-semibold",
													children: "Environment Variable Fallback"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													value: draft.envVarName,
													onChange: (e) => setDraft({
														...draft,
														envVarName: e.target.value
													}),
													placeholder: "MY_API_KEY_ENV",
													className: "w-full rounded-xl border border-white/15 bg-[#0B1020] px-3 py-2 font-mono text-[#F8FAFC]"
												})]
											})
										]
									})]
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex justify-end gap-2 pt-3 border-t border-white/10",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setDraft(null),
								className: "rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-[#E2E8F0] cursor-pointer",
								children: isAr ? "إلغاء" : "Cancel"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "submit",
								disabled: busy === "save",
								className: "krypton-btn-neon rounded-xl px-5 py-2.5 text-xs font-extrabold cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5",
								children: [busy === "save" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3.5 w-3.5 animate-spin" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "حفظ مشفر آمن" : "Save Encrypted Securely" })]
							})]
						})
					]
				})
			}),
			detailTarget && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				role: "dialog",
				"aria-modal": "true",
				className: "fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "w-full max-w-lg rounded-2xl border border-white/15 bg-[#0B1020] p-5 space-y-3 text-xs",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between border-b border-white/10 pb-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
								className: "text-sm font-extrabold text-[#F8FAFC]",
								children: detailTarget.name
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setDetailTarget(null),
								className: "text-[#94A3B8] hover:text-white cursor-pointer",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "h-4 w-4" })
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "grid grid-cols-2 gap-2 text-[#CBD5E1]",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[#64748B]",
										children: "Type:"
									}),
									" ",
									detailTarget.serviceType
								] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[#64748B]",
										children: "Key Source:"
									}),
									" ",
									detailTarget.keySource
								] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[#64748B]",
										children: "Requests:"
									}),
									" ",
									detailTarget.totalRequests
								] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[#64748B]",
										children: "Errors:"
									}),
									" ",
									detailTarget.totalErrors
								] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[#64748B]",
										children: "Avg Latency:"
									}),
									" ",
									detailTarget.avgLatencyMs,
									"ms"
								] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[#64748B]",
										children: "Timeout:"
									}),
									" ",
									detailTarget.timeoutMs,
									"ms"
								] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "col-span-2",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-[#64748B]",
											children: "Updated:"
										}),
										" ",
										detailTarget.updatedAt
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "col-span-2",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-[#64748B]",
											children: "Last Error:"
										}),
										" ",
										detailTarget.lastTestError || "—"
									]
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-[11px] text-[#00FF87]",
							children: isAr ? "ملاحظة أمنية: لا تُعرض قيمة المفتاح الخام أبداً بعد الحفظ." : "Security note: Raw API key values are never returned after saving."
						})
					]
				})
			}),
			rotateTarget && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				role: "dialog",
				"aria-modal": "true",
				className: "fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "w-full max-w-md rounded-2xl border border-[#00E5FF]/35 bg-[#0B1020] p-5 space-y-4",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", {
							className: "text-sm font-extrabold text-[#F8FAFC]",
							children: [
								isAr ? "تدوير مفتاح API" : "Rotate API Key",
								": ",
								rotateTarget.name
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "password",
							value: rotateValue,
							onChange: (e) => setRotateValue(e.target.value),
							placeholder: "Enter new secret API key...",
							className: "w-full rounded-xl border border-white/15 bg-[#080B16] px-3 py-2 text-xs font-mono text-[#F8FAFC]"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex justify-end gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setRotateTarget(null),
								className: "rounded-xl border border-white/15 px-4 py-2 text-xs text-[#E2E8F0] cursor-pointer",
								children: isAr ? "إلغاء" : "Cancel"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => void handleRotate(),
								disabled: !rotateValue.trim() || busy === `rotate:${rotateTarget.id}`,
								className: "krypton-btn-neon rounded-xl px-4 py-2 text-xs font-bold cursor-pointer disabled:opacity-50",
								children: isAr ? "حفظ المفتاح الجديد" : "Save New Key"
							})]
						})
					]
				})
			}),
			deleteTarget && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				role: "dialog",
				"aria-modal": "true",
				className: "fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "w-full max-w-md rounded-2xl border border-[#EF4444]/40 bg-[#0B1020] p-5 space-y-4",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
							className: "text-sm font-extrabold text-[#F8FAFC]",
							children: isAr ? "تأكيد حذف المفتاح" : "Confirm Delete Credential"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
							className: "text-xs text-[#CBD5E1]",
							children: [
								isAr ? "هل أنت متأكد من حذف" : "Permanently delete",
								" ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
									className: "text-white",
									children: deleteTarget.name
								}),
								"?",
								(deleteTarget.associatedProviderId || deleteTarget.associatedService) && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "block mt-2 text-[#FCD34D]",
									children: isAr ? "تحذير: هذا المفتاح مرتبط بخدمة وسيتم فك الارتباط تلقائياً." : "Warning: This credential is linked to a service and will be unlinked automatically."
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex justify-end gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setDeleteTarget(null),
								className: "rounded-xl border border-white/15 px-4 py-2 text-xs text-[#E2E8F0] cursor-pointer",
								children: isAr ? "إلغاء" : "Cancel"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => void handleDelete(deleteTarget.id),
								disabled: busy === `del:${deleteTarget.id}`,
								className: "rounded-xl bg-[#EF4444] px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50",
								children: isAr ? "تأكيد الحذف" : "Confirm Delete"
							})]
						})
					]
				})
			})
		]
	});
}
export { ApiCredentialsManager };
