import { r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import { F as Server, Gt as CircleX, J as PenLine, Rt as Crosshair, U as Power, V as RefreshCw, W as Plus, _n as require_react, gn as Activity, j as ShieldCheck, lt as LoaderCircle, pt as KeyRound, qt as CircleCheck, r as Zap, v as TriangleAlert, y as Trash2 } from "./vendor-icons-BDpXabJv.js";
import { A as apiUrl, M as getAuthHeaders, P as readJsonSafe } from "./index-Dlnp3fb6.js";
import { t as require_jsx_runtime } from "./vendor-react-D7WaWjj5.js";
// src/components/AdminPubgProvidersPanel.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
var PUBG_REGIONS = [
	"AUTO",
	"GLOBAL",
	"ME",
	"EU",
	"NA",
	"ASIA",
	"KRJP",
	"TW",
	"VN"
];
var DEFAULT_PUBG_MAPPING_DRAFT = {
	rootDataPath: "",
	nicknamePath: "nickname",
	playerIdPath: "playerId",
	levelPath: "level",
	rankPath: "rank",
	rankingPointsPath: "rankingPoints",
	regionPath: "region",
	avatarUrlPath: "avatarUrl",
	clanNamePath: "clan.name",
	clanIdPath: "clan.id",
	clanTagPath: "clan.tag",
	clanLevelPath: "clan.level",
	clanRolePath: "clan.role",
	matchesPath: "statistics.matches",
	winsPath: "statistics.wins",
	top10Path: "statistics.top10",
	killsPath: "statistics.kills",
	kdRatioPath: "statistics.kdRatio",
	winRatePath: "statistics.winRate",
	headshotRatePath: "statistics.headshotRate",
	avgDamagePath: "statistics.avgDamage"
};
function emptyPubgDraft() {
	return {
		id: null,
		name: "",
		baseUrl: "https://",
		endpoint: "/player",
		apiKey: "",
		clearApiKey: false,
		hasExistingKey: false,
		existingKeyLast4: null,
		httpMethod: "GET",
		authType: "header",
		authParamName: "X-API-Key",
		headersJson: "{}",
		uidParam: "uid",
		regionParam: "region",
		extraParamsJson: "{}",
		responseMapping: { ...DEFAULT_PUBG_MAPPING_DRAFT },
		timeoutMs: 8e3,
		cacheTtlSeconds: 300,
		rateLimitPerMinute: 30,
		supportedRegions: [
			"AUTO",
			"GLOBAL",
			"ME",
			"EU",
			"NA",
			"ASIA"
		],
		status: "active",
		testUid: "5123456789"
	};
}
function draftFromPubgProvider(p) {
	return {
		id: p.id,
		name: p.name,
		baseUrl: p.baseUrl,
		endpoint: p.endpoint || "/player",
		apiKey: "",
		clearApiKey: false,
		hasExistingKey: p.hasApiKey,
		existingKeyLast4: p.apiKeyLast4 || null,
		httpMethod: p.httpMethod || "GET",
		authType: p.authType || "none",
		authParamName: p.authParamName || (p.authType === "query" ? "apikey" : "X-API-Key"),
		headersJson: JSON.stringify(p.headers || {}, null, 2),
		uidParam: p.requestParams?.uidParam || "uid",
		regionParam: p.requestParams?.regionParam ?? "region",
		extraParamsJson: JSON.stringify(p.requestParams?.extraParams || {}, null, 2),
		responseMapping: {
			...DEFAULT_PUBG_MAPPING_DRAFT,
			...p.responseMapping || {}
		},
		timeoutMs: p.timeoutMs || 8e3,
		cacheTtlSeconds: typeof p.cacheTtlSeconds === "number" ? p.cacheTtlSeconds : 300,
		rateLimitPerMinute: p.rateLimitPerMinute || 30,
		supportedRegions: Array.isArray(p.supportedRegions) && p.supportedRegions.length > 0 ? p.supportedRegions : ["AUTO", "GLOBAL"],
		status: p.status || (p.enabled ? "active" : "disabled"),
		testUid: p.testUid || "5123456789"
	};
}
function parseRecordJson(raw, fieldLabel) {
	const trimmed = raw.trim();
	if (!trimmed) return {};
	const parsed = JSON.parse(trimmed);
	if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error(`${fieldLabel} must be a valid JSON key-value object.`);
	const out = {};
	for (const [k, v] of Object.entries(parsed)) if (k.trim() && v !== void 0 && v !== null) out[k.trim()] = String(v);
	return out;
}
var MAPPING_FIELD_META = [
	{
		key: "rootDataPath",
		label: "Root Data Path (optional)",
		placeholder: "data"
	},
	{
		key: "nicknamePath",
		label: "Nickname Path *",
		placeholder: "nickname"
	},
	{
		key: "playerIdPath",
		label: "Player ID Path",
		placeholder: "playerId"
	},
	{
		key: "levelPath",
		label: "Level Path",
		placeholder: "level"
	},
	{
		key: "rankPath",
		label: "Rank / Tier Path",
		placeholder: "rank"
	},
	{
		key: "rankingPointsPath",
		label: "Ranking Points Path",
		placeholder: "rankingPoints"
	},
	{
		key: "regionPath",
		label: "Region Path",
		placeholder: "region"
	},
	{
		key: "avatarUrlPath",
		label: "Avatar URL Path",
		placeholder: "avatarUrl"
	},
	{
		key: "clanNamePath",
		label: "Clan Name Path",
		placeholder: "clan.name"
	},
	{
		key: "clanTagPath",
		label: "Clan Tag Path",
		placeholder: "clan.tag"
	},
	{
		key: "clanIdPath",
		label: "Clan ID Path",
		placeholder: "clan.id"
	},
	{
		key: "clanLevelPath",
		label: "Clan Level Path",
		placeholder: "clan.level"
	},
	{
		key: "clanRolePath",
		label: "Clan Role Path",
		placeholder: "clan.role"
	},
	{
		key: "matchesPath",
		label: "Stats Matches Path",
		placeholder: "statistics.matches"
	},
	{
		key: "winsPath",
		label: "Stats Wins Path",
		placeholder: "statistics.wins"
	},
	{
		key: "top10Path",
		label: "Stats Top 10 Path",
		placeholder: "statistics.top10"
	},
	{
		key: "killsPath",
		label: "Stats Kills Path",
		placeholder: "statistics.kills"
	},
	{
		key: "kdRatioPath",
		label: "Stats K/D Ratio Path",
		placeholder: "statistics.kdRatio"
	},
	{
		key: "winRatePath",
		label: "Stats Win Rate Path",
		placeholder: "statistics.winRate"
	},
	{
		key: "headshotRatePath",
		label: "Stats Headshot % Path",
		placeholder: "statistics.headshotRate"
	},
	{
		key: "avgDamagePath",
		label: "Stats Avg Damage Path",
		placeholder: "statistics.avgDamage"
	}
];
function AdminPubgProvidersPanel({ authToken, onProviderChanged, onNotice, onError }) {
	const [manager, setManager] = (0, import_react.useState)(null);
	const [loading, setLoading] = (0, import_react.useState)(false);
	const [busyAction, setBusyAction] = (0, import_react.useState)(null);
	const [editorDraft, setEditorDraft] = (0, import_react.useState)(null);
	const [confirmDeleteTarget, setConfirmDeleteTarget] = (0, import_react.useState)(null);
	const [localError, setLocalError] = (0, import_react.useState)(null);
	const [localNotice, setLocalNotice] = (0, import_react.useState)(null);
	const reportError = (0, import_react.useCallback)((msg) => {
		setLocalError(msg);
		if (msg) setLocalNotice(null);
		onError(msg);
	}, [onError]);
	const reportNotice = (0, import_react.useCallback)((msg) => {
		setLocalNotice(msg);
		setLocalError(null);
		onNotice(msg);
	}, [onNotice]);
	const [diagProviderName, setDiagProviderName] = (0, import_react.useState)(null);
	const [diagResult, setDiagResult] = (0, import_react.useState)(null);
	const [selectedTestProviderId, setSelectedTestProviderId] = (0, import_react.useState)("");
	const [accountTestUid, setAccountTestUid] = (0, import_react.useState)("5123456789");
	const [accountTestRegion, setAccountTestRegion] = (0, import_react.useState)("AUTO");
	const [accountTestLoading, setAccountTestLoading] = (0, import_react.useState)(false);
	const [accountTestProfile, setAccountTestProfile] = (0, import_react.useState)(null);
	const [accountTestError, setAccountTestError] = (0, import_react.useState)(null);
	const [accountTestMeta, setAccountTestMeta] = (0, import_react.useState)(null);
	const loadManager = (0, import_react.useCallback)(async () => {
		setLoading(true);
		try {
			const res = await fetch(apiUrl("/api/admin/pubg-providers"), {
				cache: "no-store",
				headers: getAuthHeaders(authToken),
				credentials: "include"
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !parsed.data?.manager) {
				onError(parsed.error || "تعذّر تحميل مزودي PUBG API.");
				return;
			}
			setManager(parsed.data.manager);
			setSelectedTestProviderId((prev) => prev && parsed.data.manager.providers.some((p) => p.id === prev) ? prev : parsed.data.manager.activeProviderId || parsed.data.manager.providers[0]?.id || "");
		} finally {
			setLoading(false);
		}
	}, [authToken, onError]);
	(0, import_react.useEffect)(() => {
		loadManager();
	}, [loadManager]);
	const activeProvider = (0, import_react.useMemo)(() => manager?.providers.find((p) => p.id === manager.activeProviderId) || null, [manager]);
	const buildPayloadFromDraft = (draft) => {
		const headers = parseRecordJson(draft.headersJson, "Headers");
		const extraParams = parseRecordJson(draft.extraParamsJson, "Extra Params");
		return {
			name: draft.name.trim(),
			baseUrl: draft.baseUrl.trim(),
			endpoint: draft.endpoint.trim() || "/",
			apiKey: draft.apiKey.trim() || void 0,
			clearApiKey: draft.clearApiKey || void 0,
			httpMethod: draft.httpMethod,
			authType: draft.authType,
			authParamName: draft.authParamName.trim() || void 0,
			headers,
			requestParams: {
				uidParam: draft.uidParam.trim() || "uid",
				regionParam: draft.regionParam.trim(),
				extraParams
			},
			responseMapping: {
				...draft.responseMapping,
				nicknamePath: draft.responseMapping.nicknamePath.trim() || "nickname"
			},
			supportedRegions: draft.supportedRegions,
			timeoutMs: Math.min(3e4, Math.max(1500, Number(draft.timeoutMs) || 8e3)),
			cacheTtlSeconds: Math.min(3600, Math.max(0, Number(draft.cacheTtlSeconds) || 0)),
			rateLimitPerMinute: Math.min(300, Math.max(1, Number(draft.rateLimitPerMinute) || 30)),
			status: draft.status,
			enabled: draft.status === "active",
			testUid: /^\d{5,15}$/.test(draft.testUid.trim()) ? draft.testUid.trim() : "5123456789"
		};
	};
	const handleSaveDraft = async (e) => {
		e.preventDefault();
		if (!editorDraft) return;
		onError(null);
		let payload;
		try {
			payload = buildPayloadFromDraft(editorDraft);
		} catch (err) {
			onError(err instanceof Error ? err.message : "Invalid JSON in Headers or Extra Params.");
			return;
		}
		setBusyAction("save-draft");
		try {
			const isCreate = !editorDraft.id;
			const endpoint = isCreate ? "/api/admin/pubg-providers" : `/api/admin/pubg-providers/${encodeURIComponent(editorDraft.id)}`;
			const res = await fetch(apiUrl(endpoint), {
				method: isCreate ? "POST" : "PUT",
				cache: "no-store",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				credentials: "include",
				body: JSON.stringify(payload)
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !parsed.data?.manager) {
				onError(parsed.error || "تعذّر حفظ إعدادات مزود PUBG API.");
				return;
			}
			setManager(parsed.data.manager);
			setEditorDraft(null);
			if (parsed.data.provider?.id) setSelectedTestProviderId(parsed.data.provider.id);
			onProviderChanged();
			onNotice(isCreate ? `تمت إضافة مزود PUBG (${parsed.data.provider?.name}). شغّل اختبار الاتصال ثم قم بالتفعيل.` : `تم تحديث مزود PUBG (${parsed.data.provider?.name}) بنجاح.`);
		} finally {
			setBusyAction(null);
		}
	};
	const handleTestProvider = async (providerId, providerName, draftOverrides) => {
		onError(null);
		setBusyAction(`test:${providerId}`);
		try {
			let body = {};
			if (draftOverrides) body = {
				draft: buildPayloadFromDraft(draftOverrides),
				testUid: draftOverrides.testUid,
				region: draftOverrides.supportedRegions[0] || "AUTO"
			};
			const res = await fetch(apiUrl(`/api/admin/pubg-providers/${encodeURIComponent(providerId)}/test`), {
				method: "POST",
				cache: "no-store",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				credentials: "include",
				body: JSON.stringify(body)
			});
			const parsed = await readJsonSafe(res);
			if (parsed.data?.manager) setManager(parsed.data.manager);
			if (parsed.data?.test) {
				setDiagProviderName(providerName);
				setDiagResult(parsed.data.test);
				if (parsed.data.test.ok) onNotice(`نجح اختبار الاتصال بمزود PUBG ${providerName} (${parsed.data.test.latencyMs}ms).`);
				else onError(`فشل اختبار ${providerName}: ${parsed.data.test.message}`);
			} else onError(parsed.error || "تعذّر إتمام اختبار الاتصال.");
		} catch (err) {
			onError(err instanceof Error ? err.message : "Test request error.");
		} finally {
			setBusyAction(null);
		}
	};
	const handleActivateProvider = async (p) => {
		onError(null);
		setBusyAction(`activate:${p.id}`);
		try {
			const res = await fetch(apiUrl(`/api/admin/pubg-providers/${encodeURIComponent(p.id)}/activate`), {
				method: "POST",
				cache: "no-store",
				headers: getAuthHeaders(authToken),
				credentials: "include"
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !parsed.data?.manager) {
				onError(parsed.error || "تعذّر تفعيل مزود PUBG.");
				return;
			}
			setManager(parsed.data.manager);
			onProviderChanged();
			onNotice(`تم تفعيل مزود PUBG Mobile الأساسي: ${p.name}.`);
		} finally {
			setBusyAction(null);
		}
	};
	const handleToggleStatus = async (p) => {
		const nextStatus = p.status === "active" ? "disabled" : "active";
		onError(null);
		setBusyAction(`status:${p.id}`);
		try {
			const res = await fetch(apiUrl(`/api/admin/pubg-providers/${encodeURIComponent(p.id)}/status`), {
				method: "POST",
				cache: "no-store",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				credentials: "include",
				body: JSON.stringify({ status: nextStatus })
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !parsed.data?.manager) {
				onError(parsed.error || "تعذّر تغيير حالة مزود PUBG.");
				return;
			}
			setManager(parsed.data.manager);
			onProviderChanged();
			onNotice(nextStatus === "disabled" ? `تم تعطيل مزود PUBG: ${p.name}.` : `تم تمكين مزود PUBG: ${p.name}.`);
		} finally {
			setBusyAction(null);
		}
	};
	const handleDeleteProvider = async (id, name) => {
		reportError(null);
		setConfirmDeleteTarget(null);
		setBusyAction(`delete:${id}`);
		try {
			const res = await fetch(apiUrl(`/api/admin/pubg-providers/${encodeURIComponent(id)}`), {
				method: "DELETE",
				cache: "no-store",
				headers: getAuthHeaders(authToken),
				credentials: "include"
			});
			const parsed = await readJsonSafe(res);
			if (!res.ok || !parsed.ok || !parsed.data?.manager) {
				reportError(parsed.data?.error || parsed.error || `تعذّر حذف مزود PUBG (${name}).`);
				return;
			}
			setManager(parsed.data.manager);
			onProviderChanged();
			reportNotice(`تم حذف مزود PUBG (${name}) من قاعدة البيانات بنجاح.`);
		} catch (err) {
			reportError(err instanceof Error ? err.message : "تعذّر الاتصال بالخادم لحذف مزود PUBG.");
		} finally {
			setBusyAction(null);
		}
	};
	const handleRunAccountTest = async (e) => {
		e.preventDefault();
		const targetId = selectedTestProviderId || activeProvider?.id;
		if (!targetId) {
			setAccountTestError("أضف مزود PUBG أولاً لتشغيل اختبار الفحص.");
			return;
		}
		const cleanUid = accountTestUid.trim();
		if (!/^\d{5,15}$/.test(cleanUid)) {
			setAccountTestError("أدخل معرف PUBG Player ID صحيح (5 إلى 15 رقماً).");
			return;
		}
		setAccountTestLoading(true);
		setAccountTestError(null);
		setAccountTestProfile(null);
		setAccountTestMeta(null);
		try {
			const res = await fetch(apiUrl(`/api/admin/pubg-providers/${encodeURIComponent(targetId)}/test-account`), {
				method: "POST",
				cache: "no-store",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				credentials: "include",
				body: JSON.stringify({
					uid: cleanUid,
					region: accountTestRegion
				})
			});
			const parsed = await readJsonSafe(res);
			setAccountTestMeta({
				httpStatus: parsed.data?.httpStatus ?? res.status,
				contentType: parsed.data?.contentType || "unknown",
				latencyMs: parsed.data?.latencyMs ?? 0
			});
			if (!res.ok || !parsed.data?.profile) {
				setAccountTestError(parsed.data?.error || parsed.error || "فشل اختبار فحص حساب PUBG.");
				return;
			}
			setAccountTestProfile(parsed.data.profile);
		} catch (err) {
			setAccountTestError(err instanceof Error ? err.message : "Network error.");
		} finally {
			setAccountTestLoading(false);
		}
	};
	const toggleRegionInDraft = (code) => {
		if (!editorDraft) return;
		const next = editorDraft.supportedRegions.includes(code) ? editorDraft.supportedRegions.filter((r) => r !== code) : [...editorDraft.supportedRegions, code];
		if (next.length === 0) return;
		setEditorDraft({
			...editorDraft,
			supportedRegions: next
		});
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-6 text-xs",
		children: [
			localError && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				role: "alert",
				className: "rounded-xl border border-red-400/40 bg-red-500/12 px-4 py-3 text-xs text-red-200 flex items-start justify-between gap-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-start gap-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "h-4 w-4 text-red-400 shrink-0 mt-0.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "break-words",
						children: localError
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					onClick: () => setLocalError(null),
					className: "text-red-300 hover:text-white text-[11px] shrink-0 cursor-pointer",
					children: "Dismiss"
				})]
			}),
			localNotice && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				role: "status",
				className: "rounded-xl border border-emerald-400/35 bg-emerald-500/12 px-4 py-3 text-xs text-emerald-200 flex items-start justify-between gap-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-start gap-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-4 w-4 text-emerald-400 shrink-0 mt-0.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "break-words",
						children: localNotice
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					onClick: () => setLocalNotice(null),
					className: "text-emerald-300 hover:text-white text-[11px] shrink-0 cursor-pointer",
					children: "OK"
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-xl border border-amber-400/25 bg-[#0E1326] p-5 flex flex-wrap items-center justify-between gap-4",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "space-y-1",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-2",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Crosshair, { className: "h-4 w-4 text-amber-300" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
								className: "font-display text-base font-bold text-[#F8FAFC]",
								children: "PUBG API PROVIDERS"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "rounded-md border border-amber-400/35 bg-amber-500/10 px-2 py-0.5 text-[10px] font-mono text-amber-300",
								children: "ISOLATED FROM FREE FIRE"
							})
						]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-[11px] text-[#94A3B8]",
						children: "إدارة مزودي API لفحص حسابات PUBG Mobile (/pubg). تُشفَّر مفاتيح API على الخادم ولا تُرسل للمتصفح، ولا يتم تفعيل أي مزود قبل نجاح اختبار الاتصال."
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex flex-wrap items-center gap-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => void loadManager(),
						disabled: loading,
						className: "min-h-[38px] rounded-lg border border-white/10 bg-[#0E1326] px-3 py-1.5 text-xs text-[#E2E8F0] hover:border-amber-400/60 inline-flex items-center gap-1.5 cursor-pointer",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: `h-3.5 w-3.5 ${loading ? "animate-spin" : ""}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Refresh" })]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => setEditorDraft(emptyPubgDraft()),
						className: "min-h-[38px] rounded-lg bg-amber-400 px-3.5 py-1.5 text-xs font-bold text-[#080B16] hover:bg-amber-300 inline-flex items-center gap-1.5 cursor-pointer",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Add PUBG Provider" })]
					})]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid grid-cols-1 md:grid-cols-3 gap-3",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl border border-white/10 bg-[#0E1326] p-4 space-y-1",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[11px] text-[#94A3B8]",
								children: "Active PUBG Provider"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "font-display text-sm font-bold text-[#F8FAFC]",
								children: activeProvider ? activeProvider.name : "Not Configured"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[11px] font-mono-tabular text-[#94A3B8] truncate",
								children: activeProvider ? `${activeProvider.httpMethod} ${activeProvider.baseUrl}${activeProvider.endpoint}` : "Configure, test & activate a provider below"
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl border border-white/10 bg-[#0E1326] p-4 space-y-1",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[11px] text-[#94A3B8]",
								children: "Configured Providers"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "font-mono-tabular text-xl font-bold text-amber-300",
								children: manager?.providers.length ?? 0
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[11px] text-[#94A3B8]",
								children: "Stored under isolated key pubg_api_providers_registry"
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl border border-white/10 bg-[#0E1326] p-4 space-y-1",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[11px] text-[#94A3B8]",
								children: "Key Encryption Status"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center gap-1.5 font-mono-tabular text-sm font-bold text-[#00E5FF]",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, { className: "h-4 w-4 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: manager?.encryptionConfigured ? `Active (${manager.encryptionSource})` : "Server Secret Active" })]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[11px] text-[#94A3B8]",
								children: "Secret keys never returned to frontend"
							})
						]
					})
				]
			}),
			diagResult && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: `rounded-xl border p-4 space-y-2 ${diagResult.ok ? "border-[#00E5FF]/40 bg-[#00E5FF]/10" : "border-red-400/40 bg-red-500/10"}`,
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap items-center justify-between gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2 font-bold text-[#F8FAFC]",
							children: [diagResult.ok ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-4 w-4 text-[#00E5FF]" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleX, { className: "h-4 w-4 text-red-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
								"Connection Test (",
								diagProviderName,
								"): ",
								diagResult.statusLabel
							] })]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "font-mono-tabular text-[11px] text-[#CBD5E1]",
							children: [
								"HTTP ",
								diagResult.httpStatus ?? 0,
								" · ",
								diagResult.latencyMs,
								"ms ·",
								" ",
								diagResult.contentType
							]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-xs text-[#E2E8F0]",
						children: diagResult.message
					}),
					diagResult.diagnosticDetail && !diagResult.ok && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "text-[11px] font-mono text-red-200 bg-black/30 rounded-lg p-2 break-all",
						children: diagResult.diagnosticDetail
					}),
					diagResult.sampleMappedFields && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "text-[11px] font-mono-tabular text-[#CBD5E1] bg-black/30 rounded-lg p-2.5",
						children: [
							"Mapped Preview: Nickname=",
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: diagResult.sampleMappedFields.nickname }),
							" · PlayerID=",
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: diagResult.sampleMappedFields.uid }),
							diagResult.sampleMappedFields.level !== void 0 && ` · Level=${diagResult.sampleMappedFields.level}`,
							diagResult.sampleMappedFields.rank && ` · Rank=${diagResult.sampleMappedFields.rank}`,
							diagResult.sampleMappedFields.region && ` · Region=${diagResult.sampleMappedFields.region}`
						]
					})
				]
			}),
			editorDraft && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
				onSubmit: handleSaveDraft,
				className: "rounded-xl border border-amber-400/40 bg-[#0E1326] p-5 space-y-5",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center justify-between gap-3 border-b border-white/10 pb-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
							className: "font-display text-sm font-bold text-[#F8FAFC]",
							children: editorDraft.id ? `Edit PUBG Provider: ${editorDraft.name}` : "Add New PUBG Mobile API Provider"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => setEditorDraft(null),
							className: "rounded-lg border border-white/10 px-3 py-1.5 text-xs text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer",
							children: "Cancel"
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-1 md:grid-cols-3 gap-3",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[11px] text-[#94A3B8] mb-1",
								children: "Provider Name *"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								required: true,
								value: editorDraft.name,
								onChange: (e) => setEditorDraft({
									...editorDraft,
									name: e.target.value
								}),
								placeholder: "e.g. PUBG Official Stats API",
								className: "w-full min-h-[40px] rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs text-[#F8FAFC]"
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[11px] text-[#94A3B8] mb-1",
								children: "API Base URL (HTTPS) *"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "url",
								required: true,
								value: editorDraft.baseUrl,
								onChange: (e) => setEditorDraft({
									...editorDraft,
									baseUrl: e.target.value
								}),
								placeholder: "https://api.example.com",
								className: "w-full min-h-[40px] rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs font-mono text-[#F8FAFC]"
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[11px] text-[#94A3B8] mb-1",
								children: "API Endpoint Path"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								value: editorDraft.endpoint,
								onChange: (e) => setEditorDraft({
									...editorDraft,
									endpoint: e.target.value
								}),
								placeholder: "/v1/player/{uid}",
								className: "w-full min-h-[40px] rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs font-mono text-[#F8FAFC]"
							})] })
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[11px] text-[#94A3B8] mb-1",
								children: "HTTP Method"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
								value: editorDraft.httpMethod,
								onChange: (e) => setEditorDraft({
									...editorDraft,
									httpMethod: e.target.value === "POST" ? "POST" : "GET"
								}),
								className: "w-full min-h-[40px] rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs text-[#F8FAFC]",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "GET",
									children: "GET"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "POST",
									children: "POST"
								})]
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[11px] text-[#94A3B8] mb-1",
								children: "Authentication Type"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
								value: editorDraft.authType,
								onChange: (e) => setEditorDraft({
									...editorDraft,
									authType: e.target.value
								}),
								className: "w-full min-h-[40px] rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs text-[#F8FAFC]",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "none",
										children: "None"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "bearer",
										children: "Bearer Token"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "header",
										children: "Header API Key"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "query",
										children: "Query Parameter"
									})
								]
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[11px] text-[#94A3B8] mb-1",
								children: "Auth Header / Query Param"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								disabled: editorDraft.authType === "none" || editorDraft.authType === "bearer",
								value: editorDraft.authParamName,
								onChange: (e) => setEditorDraft({
									...editorDraft,
									authParamName: e.target.value
								}),
								placeholder: "X-API-Key",
								className: "w-full min-h-[40px] rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs font-mono text-[#F8FAFC] disabled:opacity-50"
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "block text-[11px] text-[#94A3B8] mb-1",
									children: "API Key (Encrypted Server-Side)"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "password",
									autoComplete: "new-password",
									value: editorDraft.apiKey,
									onChange: (e) => setEditorDraft({
										...editorDraft,
										apiKey: e.target.value,
										clearApiKey: false
									}),
									placeholder: editorDraft.hasExistingKey ? `Stored (••••${editorDraft.existingKeyLast4 || "****"}) — leave blank to keep` : "Enter secret API key",
									className: "w-full min-h-[40px] rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs font-mono text-[#F8FAFC]"
								}),
								editorDraft.hasExistingKey && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
									className: "mt-1 inline-flex items-center gap-1.5 text-[11px] text-[#94A3B8] cursor-pointer",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "checkbox",
										checked: editorDraft.clearApiKey,
										onChange: (e) => setEditorDraft({
											...editorDraft,
											clearApiKey: e.target.checked,
											apiKey: e.target.checked ? "" : editorDraft.apiKey
										})
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Clear stored API key" })]
								})
							] })
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[11px] text-[#94A3B8] mb-1",
								children: "UID Parameter Name"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								value: editorDraft.uidParam,
								onChange: (e) => setEditorDraft({
									...editorDraft,
									uidParam: e.target.value
								}),
								placeholder: "uid",
								className: "w-full min-h-[40px] rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs font-mono text-[#F8FAFC]"
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[11px] text-[#94A3B8] mb-1",
								children: "Region Parameter Name"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								value: editorDraft.regionParam,
								onChange: (e) => setEditorDraft({
									...editorDraft,
									regionParam: e.target.value
								}),
								placeholder: "region (optional)",
								className: "w-full min-h-[40px] rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs font-mono text-[#F8FAFC]"
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[11px] text-[#94A3B8] mb-1",
								children: "Timeout (ms)"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "number",
								min: 1500,
								max: 3e4,
								value: editorDraft.timeoutMs,
								onChange: (e) => setEditorDraft({
									...editorDraft,
									timeoutMs: Number(e.target.value) || 8e3
								}),
								className: "w-full min-h-[40px] rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs font-mono-tabular text-[#F8FAFC]"
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[11px] text-[#94A3B8] mb-1",
								children: "Cache TTL (s) / Rate Limit (/min)"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "grid grid-cols-2 gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "number",
									min: 0,
									max: 3600,
									value: editorDraft.cacheTtlSeconds,
									onChange: (e) => setEditorDraft({
										...editorDraft,
										cacheTtlSeconds: Number(e.target.value) || 0
									}),
									title: "Cache TTL Seconds",
									className: "w-full min-h-[40px] rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-2 text-xs font-mono-tabular text-[#F8FAFC]"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "number",
									min: 1,
									max: 300,
									value: editorDraft.rateLimitPerMinute,
									onChange: (e) => setEditorDraft({
										...editorDraft,
										rateLimitPerMinute: Number(e.target.value) || 30
									}),
									title: "Rate Limit Per Minute",
									className: "w-full min-h-[40px] rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-2 text-xs font-mono-tabular text-[#F8FAFC]"
								})]
							})] })
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-1 md:grid-cols-3 gap-3",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[11px] text-[#94A3B8] mb-1",
								children: "Custom Headers (JSON)"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", {
								rows: 3,
								value: editorDraft.headersJson,
								onChange: (e) => setEditorDraft({
									...editorDraft,
									headersJson: e.target.value
								}),
								className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs font-mono text-[#F8FAFC]"
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[11px] text-[#94A3B8] mb-1",
								children: "Extra Query / Body Params (JSON)"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", {
								rows: 3,
								value: editorDraft.extraParamsJson,
								onChange: (e) => setEditorDraft({
									...editorDraft,
									extraParamsJson: e.target.value
								}),
								className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs font-mono text-[#F8FAFC]"
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "space-y-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "block text-[11px] text-[#94A3B8] mb-1",
									children: "Test Player ID (5–15 digits)"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "text",
									value: editorDraft.testUid,
									onChange: (e) => setEditorDraft({
										...editorDraft,
										testUid: e.target.value.replace(/[^\d]/g, "").slice(0, 15)
									}),
									className: "w-full min-h-[40px] rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs font-mono-tabular text-[#F8FAFC]"
								})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "block text-[11px] text-[#94A3B8] mb-1",
									children: "Provider Status"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
									value: editorDraft.status,
									onChange: (e) => setEditorDraft({
										...editorDraft,
										status: e.target.value === "disabled" ? "disabled" : "active"
									}),
									className: "w-full min-h-[40px] rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs text-[#F8FAFC]",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "active",
										children: "Enabled"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "disabled",
										children: "Disabled"
									})]
								})] })]
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "text-[11px] text-[#94A3B8] mb-1.5",
						children: "Supported PUBG Regions"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "flex flex-wrap gap-2",
						children: PUBG_REGIONS.map((code) => {
							const selected = editorDraft.supportedRegions.includes(code);
							return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => toggleRegionInDraft(code),
								className: `rounded-lg border px-2.5 py-1 text-[11px] font-mono font-semibold cursor-pointer ${selected ? "border-amber-400 bg-amber-400/20 text-amber-200" : "border-white/10 bg-[#080B16] text-[#94A3B8]"}`,
								children: code
							}, code);
						})
					})] }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl border border-white/10 bg-[#080B16] p-4 space-y-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "text-xs font-bold text-[#F8FAFC]",
							children: "PUBG Response Field Mapping (Dot-Notation JSON Paths)"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5",
							children: MAPPING_FIELD_META.map((field) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[10px] text-[#94A3B8] mb-1",
								children: field.label
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								value: editorDraft.responseMapping[field.key] ?? "",
								onChange: (e) => setEditorDraft({
									...editorDraft,
									responseMapping: {
										...editorDraft.responseMapping,
										[field.key]: e.target.value
									}
								}),
								placeholder: field.placeholder,
								className: "w-full min-h-[34px] rounded-lg border border-white/10 bg-[#0E1326] px-2.5 py-1 text-[11px] font-mono text-[#F8FAFC]"
							})] }, field.key))
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap items-center justify-end gap-2.5",
						children: [editorDraft.id && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							disabled: busyAction !== null,
							onClick: () => void handleTestProvider(editorDraft.id, editorDraft.name || "Draft", editorDraft),
							className: "min-h-[40px] rounded-lg border border-cyan-400/40 bg-cyan-500/10 px-4 py-2 text-xs font-semibold text-cyan-200 hover:border-cyan-400 inline-flex items-center gap-1.5 cursor-pointer",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Zap, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Test Draft Connection" })]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "submit",
							disabled: busyAction === "save-draft",
							className: "min-h-[40px] rounded-lg bg-amber-400 px-5 py-2 text-xs font-bold text-[#080B16] hover:bg-amber-300 inline-flex items-center gap-1.5 cursor-pointer",
							children: [busyAction === "save-draft" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3.5 w-3.5 animate-spin" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: editorDraft.id ? "Save Provider Changes" : "Create PUBG Provider" })]
						})]
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "space-y-3",
				children: (manager?.providers || []).length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "rounded-xl border border-white/10 bg-[#0E1326] p-8 text-center space-y-2",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Server, { className: "h-8 w-8 mx-auto text-amber-300/70" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "text-sm font-bold text-[#F8FAFC]",
							children: "No PUBG API Providers Configured"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-xs text-[#94A3B8] max-w-md mx-auto",
							children: "Add a PUBG Mobile API provider, run Test Connection to verify JSON response mapping, and then click Activate."
						})
					]
				}) : (manager?.providers || []).map((p) => {
					const isActive = manager?.activeProviderId === p.id;
					const isBusy = busyAction?.endsWith(`:${p.id}`) ?? false;
					return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: `rounded-xl border p-4 space-y-3 ${isActive ? "border-amber-400/60 bg-[#0D141C]" : "border-white/10 bg-[#0E1326]"}`,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap items-start justify-between gap-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "space-y-1 min-w-0",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex flex-wrap items-center gap-2",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "font-display text-sm font-bold text-[#F8FAFC]",
												children: p.name
											}),
											isActive && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "rounded-md bg-amber-400 px-2 py-0.5 text-[10px] font-extrabold text-[#080B16]",
												children: "ACTIVE"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: `rounded-md px-2 py-0.5 text-[10px] font-semibold ${p.status === "active" ? "bg-[#00E5FF]/15 text-[#00E5FF]" : "bg-red-500/15 text-red-300"}`,
												children: p.status === "active" ? "Enabled" : "Disabled"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
												className: `rounded-md px-2 py-0.5 text-[10px] font-mono ${p.lastStatus === "ok" ? "bg-emerald-500/15 text-emerald-300" : p.lastStatus === "error" ? "bg-red-500/15 text-red-300" : "bg-white/10 text-[#94A3B8]"}`,
												children: ["Test: ", p.lastStatus]
											})
										]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "text-[11px] font-mono text-[#CBD5E1] break-all",
										children: [
											p.httpMethod,
											" ",
											p.baseUrl,
											p.endpoint
										]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex flex-wrap items-center gap-3 text-[11px] font-mono-tabular text-[#94A3B8]",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: ["Auth: ", p.authType] }),
											p.hasApiKey && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
												className: "inline-flex items-center gap-1 text-amber-200",
												children: [
													/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KeyRound, { className: "h-3 w-3" }),
													"••••",
													p.apiKeyLast4 || "****"
												]
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
												"Timeout: ",
												p.timeoutMs,
												"ms"
											] }),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
												"Cache: ",
												p.cacheTtlSeconds,
												"s"
											] }),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
												"Rate: ",
												p.rateLimitPerMinute,
												"/m"
											] }),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: ["Req: ", p.requestsTotal] })
										]
									})
								]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex flex-wrap items-center gap-2",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										disabled: isBusy,
										onClick: () => void handleTestProvider(p.id, p.name),
										className: "min-h-[36px] rounded-lg border border-cyan-400/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:border-cyan-400 inline-flex items-center gap-1.5 cursor-pointer",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Zap, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Test Connection" })]
									}),
									!isActive && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										disabled: isBusy || p.status === "disabled" || p.lastStatus !== "ok",
										title: p.lastStatus !== "ok" ? "Run passing Test Connection before activating" : "Activate as primary PUBG API provider",
										onClick: () => void handleActivateProvider(p),
										className: "min-h-[36px] rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-bold text-[#080B16] hover:bg-amber-300 disabled:opacity-45 cursor-pointer",
										children: "Activate"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										disabled: isBusy,
										onClick: () => void handleToggleStatus(p),
										className: "min-h-[36px] rounded-lg border border-white/10 bg-[#0E1326] px-2.5 py-1.5 text-xs text-[#E2E8F0] hover:border-white/30 inline-flex items-center gap-1 cursor-pointer",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Power, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: p.status === "active" ? "Disable" : "Enable" })]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										onClick: () => setEditorDraft(draftFromPubgProvider(p)),
										className: "min-h-[36px] rounded-lg border border-white/10 bg-[#0E1326] px-2.5 py-1.5 text-xs text-[#E2E8F0] hover:border-amber-400/60 inline-flex items-center gap-1 cursor-pointer",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(PenLine, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Edit" })]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										disabled: isBusy,
										onClick: () => setConfirmDeleteTarget(p),
										"aria-label": `Delete ${p.name}`,
										className: "min-h-[36px] rounded-lg border border-red-400/30 bg-red-500/10 px-2.5 py-1.5 text-xs text-red-300 hover:border-red-400 disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Delete" })]
									})
								]
							})]
						}), p.lastError && p.lastStatus === "error" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "rounded-lg border border-red-400/25 bg-red-500/10 px-3 py-2 text-[11px] text-red-200 flex items-center gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "h-3.5 w-3.5 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "truncate",
								children: p.lastError
							})]
						})]
					}, p.id);
				})
			}),
			(manager?.providers.length || 0) > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-4",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-2 font-display text-sm font-bold text-[#F8FAFC]",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Activity, { className: "h-4 w-4 text-amber-300" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Live PUBG Mobile Player Lookup Console" })]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
						onSubmit: handleRunAccountTest,
						className: "grid grid-cols-1 sm:grid-cols-12 gap-3 items-end",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "sm:col-span-4",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "block text-[11px] text-[#94A3B8] mb-1",
									children: "Provider"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
									value: selectedTestProviderId,
									onChange: (e) => setSelectedTestProviderId(e.target.value),
									className: "w-full min-h-[40px] rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs text-[#F8FAFC]",
									children: (manager?.providers || []).map((p) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: p.id,
										children: p.name
									}, p.id))
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "sm:col-span-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "block text-[11px] text-[#94A3B8] mb-1",
									children: "Player ID (UID)"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "text",
									value: accountTestUid,
									onChange: (e) => setAccountTestUid(e.target.value.replace(/[^\d]/g, "").slice(0, 15)),
									className: "w-full min-h-[40px] rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs font-mono-tabular text-[#F8FAFC]"
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "sm:col-span-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "block text-[11px] text-[#94A3B8] mb-1",
									children: "Region"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
									value: accountTestRegion,
									onChange: (e) => setAccountTestRegion(e.target.value),
									className: "w-full min-h-[40px] rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs text-[#F8FAFC]",
									children: PUBG_REGIONS.map((code) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: code,
										children: code
									}, code))
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "sm:col-span-3",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "submit",
									disabled: accountTestLoading,
									className: "w-full min-h-[40px] rounded-lg bg-amber-400 px-4 py-2 text-xs font-bold text-[#080B16] hover:bg-amber-300 inline-flex items-center justify-center gap-1.5 cursor-pointer",
									children: [accountTestLoading && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3.5 w-3.5 animate-spin" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Test Account Lookup" })]
								})
							})
						]
					}),
					accountTestMeta && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "text-[11px] font-mono-tabular text-[#94A3B8]",
						children: [
							"HTTP ",
							accountTestMeta.httpStatus,
							" · ",
							accountTestMeta.latencyMs,
							"ms ·",
							" ",
							accountTestMeta.contentType
						]
					}),
					accountTestError && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "rounded-lg border border-red-400/35 bg-red-500/10 p-3 text-xs text-red-200",
						children: accountTestError
					}),
					accountTestProfile && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-lg border border-[#00E5FF]/35 bg-[#080B16] p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono-tabular",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[10px] text-[#94A3B8]",
								children: "Nickname"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "font-bold text-[#F8FAFC]",
								children: accountTestProfile.nickname
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[10px] text-[#94A3B8]",
								children: "Player ID"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "font-bold text-[#F8FAFC]",
								children: accountTestProfile.uid
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[10px] text-[#94A3B8]",
								children: "Level / Rank"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "font-bold text-amber-300",
								children: [
									accountTestProfile.level ?? "N/A",
									" /",
									" ",
									accountTestProfile.rank ?? "N/A"
								]
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[10px] text-[#94A3B8]",
								children: "Clan / Region"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "font-bold text-[#00E5FF]",
								children: [
									accountTestProfile.clan?.name ?? "N/A",
									" /",
									" ",
									accountTestProfile.region ?? "N/A"
								]
							})] })
						]
					})
				]
			}),
			(manager?.changeLogs.length || 0) > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-xl border border-white/10 bg-[#0E1326] p-4 space-y-2.5",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "text-xs font-bold text-[#F8FAFC]",
					children: "PUBG Provider Activity Log"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "space-y-1.5 max-h-52 overflow-y-auto",
					children: (manager?.changeLogs || []).slice(0, 15).map((entry) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/5 bg-[#080B16] px-3 py-2 text-[11px]",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "min-w-0",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "font-mono font-bold text-amber-300",
									children: entry.action
								}),
								" ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "text-[#F8FAFC]",
									children: [
										"(",
										entry.providerName,
										")"
									]
								}),
								" ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "text-[#94A3B8]",
									children: ["— ", entry.details]
								})
							]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "font-mono-tabular text-[10px] text-[#94A3B8]",
							children: new Date(entry.createdAt).toLocaleString()
						})]
					}, entry.id))
				})]
			}),
			confirmDeleteTarget && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				role: "dialog",
				"aria-modal": "true",
				"aria-labelledby": "delete-pubg-provider-title",
				className: "fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "w-full max-w-md rounded-2xl border border-red-400/35 bg-[#0E1326] p-5 space-y-4 shadow-2xl",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-start gap-2.5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "h-5 w-5 text-red-400 shrink-0 mt-0.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", {
							id: "delete-pubg-provider-title",
							className: "font-display text-sm font-bold text-[#F8FAFC]",
							children: "Confirm PUBG Provider Deletion"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
							className: "mt-1 text-xs leading-relaxed text-[#CBD5E1]",
							children: [
								"Are you sure you want to permanently delete",
								" ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
									className: "text-white",
									children: confirmDeleteTarget.name
								}),
								" from the database?"
							]
						})] })]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-2 gap-2.5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => setConfirmDeleteTarget(null),
							className: "min-h-[40px] rounded-xl border border-white/15 px-4 py-2 text-xs text-[#CBD5E1] cursor-pointer",
							children: "Cancel"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							disabled: busyAction === `delete:${confirmDeleteTarget.id}`,
							onClick: () => void handleDeleteProvider(confirmDeleteTarget.id, confirmDeleteTarget.name),
							className: "min-h-[40px] rounded-xl bg-red-500 px-4 py-2 text-xs font-bold text-white hover:bg-red-400 disabled:opacity-50 cursor-pointer",
							children: busyAction === `delete:${confirmDeleteTarget.id}` ? "Deleting..." : "Confirm Delete"
						})]
					})]
				})
			})
		]
	});
}
export { AdminPubgProvidersPanel };
