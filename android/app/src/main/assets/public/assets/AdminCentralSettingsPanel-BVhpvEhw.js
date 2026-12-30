import { r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import { B as RotateCcw, F as Server, It as Database, L as Search, R as Save, Rt as Crosshair, S as Timer, St as HardDrive, V as RefreshCw, _n as require_react, in as Bot, j as ShieldCheck, lt as LoaderCircle, qt as CircleCheck, r as Zap, st as Lock, v as TriangleAlert, wt as Globe } from "./vendor-icons-BDpXabJv.js";
import { A as apiUrl, M as getAuthHeaders, P as readJsonSafe } from "./index-Dlnp3fb6.js";
import { t as require_jsx_runtime } from "./vendor-react-D7WaWjj5.js";
// src/components/AdminCentralSettingsPanel.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
var NUMERIC_FIELDS = [
	"freeFireTimeoutMs",
	"freeFireCacheTtlSeconds",
	"freeFireRateLimitPerMin",
	"pubgTimeoutMs",
	"pubgCacheTtlSeconds",
	"pubgRateLimitPerMin",
	"globalApiTimeoutMs",
	"providerCircuitThreshold",
	"maxConcurrentChecks",
	"aiMaxTokens",
	"aiTimeoutMs",
	"defaultMusicVolume"
];
function serializeComparable(s) {
	if (!s) return "";
	const { updatedAt: _u, ...rest } = s;
	return JSON.stringify(rest);
}
function AdminCentralSettingsPanel({ authToken, lang, initialSettings, supabaseConnected, supabaseDiag, supabaseHealthMsg, onRunSupabaseCheck, onSettingsSaved, onToggleMaintenance, onNavigateSection, onNotice, onError }) {
	const isAr = lang === "ar";
	const [saved, setSaved] = (0, import_react.useState)(initialSettings);
	const [draft, setDraft] = (0, import_react.useState)(initialSettings);
	const [supabaseConfigured, setSupabaseConfigured] = (0, import_react.useState)(supabaseConnected);
	const [activeTab, setActiveTab] = (0, import_react.useState)("general");
	const [loading, setLoading] = (0, import_react.useState)(false);
	const [saving, setSaving] = (0, import_react.useState)(false);
	const [resetting, setResetting] = (0, import_react.useState)(false);
	const [togglingMaintenance, setTogglingMaintenance] = (0, import_react.useState)(false);
	const [checkingDb, setCheckingDb] = (0, import_react.useState)(false);
	const [saveError, setSaveError] = (0, import_react.useState)(null);
	const [confirmResetOpen, setConfirmResetOpen] = (0, import_react.useState)(false);
	const loadAbortRef = (0, import_react.useRef)(null);
	const saveAbortRef = (0, import_react.useRef)(null);
	const onSettingsSavedRef = (0, import_react.useRef)(onSettingsSaved);
	(0, import_react.useEffect)(() => {
		onSettingsSavedRef.current = onSettingsSaved;
	}, [onSettingsSaved]);
	(0, import_react.useEffect)(() => {
		if (initialSettings && !saved) {
			setSaved(initialSettings);
			setDraft(initialSettings);
		}
	}, [initialSettings, saved]);
	(0, import_react.useEffect)(() => {
		return () => {
			loadAbortRef.current?.abort();
			saveAbortRef.current?.abort();
		};
	}, []);
	const isDirty = (0, import_react.useMemo)(() => Boolean(saved && draft && serializeComparable(saved) !== serializeComparable(draft)), [saved, draft]);
	const loadSettings = (0, import_react.useCallback)(async () => {
		loadAbortRef.current?.abort();
		const controller = new AbortController();
		loadAbortRef.current = controller;
		setLoading(true);
		setSaveError(null);
		try {
			const res = await fetch(apiUrl("/api/admin/settings/system"), {
				cache: "no-store",
				credentials: "include",
				headers: getAuthHeaders(authToken),
				signal: controller.signal
			});
			const parsed = await readJsonSafe(res);
			if (controller.signal.aborted) return;
			if (!res.ok || !parsed.ok || !parsed.data?.system) {
				const msg = parsed.data?.error || parsed.error || `Failed to load settings (HTTP ${res.status}).`;
				setSaveError(msg);
				return;
			}
			setSaved(parsed.data.system);
			setDraft(parsed.data.system);
			if (typeof parsed.data.supabaseConfigured === "boolean") setSupabaseConfigured(parsed.data.supabaseConfigured);
		} catch (err) {
			if (err instanceof Error && err.name === "AbortError") return;
			setSaveError(err instanceof Error ? err.message : "Network error loading settings.");
		} finally {
			if (loadAbortRef.current === controller) setLoading(false);
		}
	}, [authToken]);
	(0, import_react.useEffect)(() => {
		loadSettings();
	}, [loadSettings]);
	const updateField = (key, value) => {
		setSaveError(null);
		setDraft((prev) => prev ? {
			...prev,
			[key]: value
		} : prev);
	};
	const handleSave = async () => {
		if (!draft || saving || resetting) return;
		saveAbortRef.current?.abort();
		const controller = new AbortController();
		saveAbortRef.current = controller;
		setSaving(true);
		setSaveError(null);
		try {
			const payload = { ...draft };
			for (const k of NUMERIC_FIELDS) if (payload[k] !== void 0) payload[k] = Number(payload[k]);
			const res = await fetch(apiUrl("/api/admin/settings/system"), {
				method: "PUT",
				cache: "no-store",
				credentials: "include",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				body: JSON.stringify({ system: payload }),
				signal: controller.signal
			});
			const parsed = await readJsonSafe(res);
			if (controller.signal.aborted) return;
			if (!res.ok || !parsed.ok || !parsed.data?.system) {
				const detail = parsed.data?.details?.length ? ` (${parsed.data.details.join(", ")})` : "";
				const msg = (parsed.data?.error || parsed.error || `Save failed (HTTP ${res.status}).`) + detail;
				setSaveError(msg);
				onError(msg);
				return;
			}
			setSaved(parsed.data.system);
			setDraft(parsed.data.system);
			if (typeof parsed.data.supabaseConfigured === "boolean") setSupabaseConfigured(parsed.data.supabaseConfigured);
			onSettingsSavedRef.current(parsed.data.system);
			onNotice(isAr ? "تم حفظ جميع الإعدادات في قاعدة البيانات بنجاح." : "Central settings saved to the database.");
		} catch (err) {
			if (err instanceof Error && err.name === "AbortError") return;
			const msg = err instanceof Error ? err.message : "Failed to save settings.";
			setSaveError(msg);
			onError(msg);
		} finally {
			if (saveAbortRef.current === controller) setSaving(false);
		}
	};
	const handleReset = async () => {
		if (resetting || saving) return;
		saveAbortRef.current?.abort();
		const controller = new AbortController();
		saveAbortRef.current = controller;
		setResetting(true);
		setSaveError(null);
		try {
			const res = await fetch(apiUrl("/api/admin/settings/system/reset"), {
				method: "POST",
				cache: "no-store",
				credentials: "include",
				headers: getAuthHeaders(authToken),
				signal: controller.signal
			});
			const parsed = await readJsonSafe(res);
			if (controller.signal.aborted) return;
			if (!res.ok || !parsed.ok || !parsed.data?.system) {
				const msg = parsed.data?.error || parsed.error || `Reset failed (HTTP ${res.status}).`;
				setSaveError(msg);
				onError(msg);
				return;
			}
			setSaved(parsed.data.system);
			setDraft(parsed.data.system);
			setConfirmResetOpen(false);
			onSettingsSavedRef.current(parsed.data.system);
			onNotice(isAr ? "تمت استعادة الإعدادات الافتراضية وحفظها بنجاح." : "Default settings restored and persisted.");
		} catch (err) {
			if (err instanceof Error && err.name === "AbortError") return;
			const msg = err instanceof Error ? err.message : "Failed to reset settings.";
			setSaveError(msg);
			onError(msg);
		} finally {
			if (saveAbortRef.current === controller) setResetting(false);
		}
	};
	const handleMaintenanceClick = async (enable) => {
		setTogglingMaintenance(true);
		setSaveError(null);
		try {
			await onToggleMaintenance(enable);
			await loadSettings();
		} finally {
			setTogglingMaintenance(false);
		}
	};
	const handleDbCheckClick = async () => {
		setCheckingDb(true);
		try {
			await onRunSupabaseCheck();
		} finally {
			setCheckingDb(false);
		}
	};
	if (!draft) return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "rounded-xl border border-white/10 bg-[#0E1326] p-8 flex items-center justify-center gap-2 text-xs text-[#94A3B8]",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-4 w-4 animate-spin text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "جاري تحميل الإعدادات..." : "Loading central settings..." })]
	});
	const tabs = [
		{
			id: "general",
			label: isAr ? "عام والموقع" : "General & Site",
			icon: Globe
		},
		{
			id: "games",
			label: isAr ? "Free Fire وPUBG" : "Free Fire & PUBG",
			icon: Crosshair
		},
		{
			id: "api_performance",
			label: isAr ? "المزودون والأداء" : "APIs, Cache & Limits",
			icon: Server
		},
		{
			id: "ai_security",
			label: isAr ? "الذكاء والأمان" : "AI & Security",
			icon: Bot
		},
		{
			id: "maintenance",
			label: isAr ? "الصيانة وقاعدة البيانات" : "Maintenance & DB",
			icon: Database
		},
		{
			id: "display",
			label: isAr ? "اللغة والعرض" : "Language & Display",
			icon: Zap
		}
	];
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-5 text-xs max-w-5xl",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-xl border border-white/10 bg-[#0E1326] px-4 py-3.5 flex flex-wrap items-center justify-between gap-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex flex-wrap items-center gap-3 text-[11px] font-mono-tabular",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: supabaseConfigured ? "text-emerald-300" : "text-amber-300",
							children: supabaseConfigured ? isAr ? "Supabase متصل ومفعّل" : "Supabase configured" : isAr ? "وضع التخزين المحلي (Local fallback)" : "Local store fallback"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "text-[#475569]",
							"aria-hidden": "true",
							children: "·"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: "text-[#94A3B8]",
							children: [
								isAr ? "آخر تحديث:" : "Updated:",
								" ",
								saved?.updatedAt ? saved.updatedAt.slice(0, 19).replace("T", " ") : isAr ? "الافتراضي" : "Default"
							]
						}),
						isDirty && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "text-[#475569]",
							"aria-hidden": "true",
							children: "·"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "text-amber-300 font-semibold",
							children: isAr ? "تغييرات غير محفوظة" : "Unsaved changes"
						})] })
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex flex-wrap items-center gap-2",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							disabled: loading || saving,
							onClick: () => void loadSettings(),
							className: "min-h-[38px] rounded-lg border border-white/10 bg-[#080B16] px-3 py-1.5 text-xs text-[#E2E8F0] hover:border-white/25 inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer whitespace-nowrap",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: `h-3.5 w-3.5 ${loading ? "animate-spin" : ""}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "إعادة تحميل" : "Reload" })]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							disabled: resetting || saving,
							onClick: () => setConfirmResetOpen(true),
							className: "min-h-[38px] rounded-lg border border-white/10 bg-[#080B16] px-3 py-1.5 text-xs text-[#CBD5E1] hover:border-amber-400/50 hover:text-amber-200 inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer whitespace-nowrap",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RotateCcw, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "استعادة الافتراضي" : "Reset Defaults" })]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							disabled: saving || !isDirty,
							onClick: () => void handleSave(),
							className: "min-h-[38px] rounded-lg bg-[#00E5FF] px-4 py-1.5 text-xs font-bold text-[#080B16] hover:bg-[#33ECFF] disabled:opacity-45 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap",
							children: [saving ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3.5 w-3.5 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Save, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: saving ? isAr ? "جاري الحفظ..." : "Saving..." : isAr ? "حفظ الإعدادات" : "Save Settings" })]
						})
					]
				})]
			}),
			saveError && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				role: "alert",
				className: "rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-red-200",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center gap-2 min-w-0",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "h-4 w-4 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "break-words",
						children: saveError
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					onClick: () => void (isDirty ? handleSave() : loadSettings()),
					className: "min-h-[34px] rounded-lg border border-red-300/40 px-3 py-1 text-xs font-semibold hover:bg-red-500/20 cursor-pointer whitespace-nowrap",
					children: isAr ? "إعادة المحاولة" : "Retry"
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "flex items-center gap-1 overflow-x-auto pb-1 border-b border-white/10",
				children: tabs.map((tab) => {
					const Icon = tab.icon;
					const active = activeTab === tab.id;
					return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => setActiveTab(tab.id),
						className: `min-h-[38px] px-3.5 py-2 rounded-t-lg text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${active ? "bg-[#0E1326] text-[#00E5FF] border-b-2 border-[#00E5FF]" : "text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.03]"}`,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icon, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: tab.label })]
					}, tab.id);
				})
			}),
			activeTab === "general" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-5",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "grid grid-cols-1 md:grid-cols-2 gap-4",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: "space-y-1.5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "block font-semibold text-[#E2E8F0]",
							children: isAr ? "اسم المنصة" : "Site Name"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							value: draft.siteName || "",
							onChange: (e) => updateField("siteName", e.target.value),
							maxLength: 80,
							className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-3.5 py-2.5 text-xs text-[#F8FAFC] focus:border-[#00E5FF]/60 focus:outline-none"
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: "space-y-1.5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "block font-semibold text-[#E2E8F0]",
							children: isAr ? "الوصف المختصر للموقع" : "Site Tagline"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							value: draft.siteTagline || "",
							onChange: (e) => updateField("siteTagline", e.target.value),
							maxLength: 160,
							className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-3.5 py-2.5 text-xs text-[#F8FAFC] focus:border-[#00E5FF]/60 focus:outline-none"
						})]
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "pt-3 border-t border-white/10 space-y-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", {
						className: "font-semibold text-[#F8FAFC]",
						children: isAr ? "تفعيل الأقسام العامة" : "Public Section Visibility"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3",
						children: [
							{
								key: "registrationEnabled",
								label: isAr ? "تسجيل المستخدمين الجدد" : "User Registration"
							},
							{
								key: "freeFireEnabled",
								label: isAr ? "فاحص Free Fire" : "Free Fire Checker"
							},
							{
								key: "pubgEnabled",
								label: isAr ? "فاحص PUBG Mobile" : "PUBG Mobile Checker"
							},
							{
								key: "dnaEnabled",
								label: isAr ? "مولّد بطاقات DNA" : "DNA Card Generator"
							},
							{
								key: "aiEnabled",
								label: isAr ? "الذكاء الاصطناعي" : "KRYPTON AI"
							},
							{
								key: "complaintsEnabled",
								label: isAr ? "الشكاوى والدعم" : "Complaints & Support"
							}
						].map((item) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
							className: "flex items-center gap-3 rounded-lg border border-white/10 bg-[#080B16] p-3 cursor-pointer hover:border-[#00E5FF]/45",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "checkbox",
								checked: Boolean(draft[item.key]),
								onChange: (e) => updateField(item.key, e.target.checked),
								className: "h-4 w-4 accent-[#00E5FF]"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-[#F8FAFC]",
								children: item.label
							})]
						}, item.key))
					})]
				})]
			}),
			activeTab === "games" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid grid-cols-1 lg:grid-cols-2 gap-4",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-4",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center justify-between gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Search, { className: "h-4 w-4 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", {
								className: "font-semibold text-[#F8FAFC]",
								children: isAr ? "إعدادات فاحص Free Fire" : "Free Fire Checker Settings"
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => onNavigateSection("providers"),
							className: "text-[11px] text-[#00E5FF] hover:underline cursor-pointer whitespace-nowrap",
							children: isAr ? "إدارة المزودين" : "Manage Providers"
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "space-y-3",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: "block space-y-1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[#CBD5E1]",
									children: isAr ? "مهلة الفحص (ms)" : "Request Timeout (ms)"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "number",
									min: 1500,
									max: 3e4,
									step: 500,
									value: draft.freeFireTimeoutMs ?? 8e3,
									onChange: (e) => updateField("freeFireTimeoutMs", Number(e.target.value)),
									className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: "block space-y-1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[#CBD5E1]",
									children: isAr ? "مدة التخزين المؤقت (ثانية)" : "Cache TTL (seconds)"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "number",
									min: 0,
									max: 3600,
									step: 30,
									value: draft.freeFireCacheTtlSeconds ?? 300,
									onChange: (e) => updateField("freeFireCacheTtlSeconds", Number(e.target.value)),
									className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: "block space-y-1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[#CBD5E1]",
									children: isAr ? "حد الطلبات في الدقيقة" : "Rate Limit (req/min)"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "number",
									min: 5,
									max: 300,
									value: draft.freeFireRateLimitPerMin ?? 30,
									onChange: (e) => updateField("freeFireRateLimitPerMin", Number(e.target.value)),
									className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
								})]
							})
						]
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-4",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center justify-between gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Crosshair, { className: "h-4 w-4 text-amber-300" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", {
								className: "font-semibold text-[#F8FAFC]",
								children: isAr ? "إعدادات فاحص PUBG (منفصل)" : "PUBG Checker Settings (Isolated)"
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => onNavigateSection("pubg_providers"),
							className: "text-[11px] text-[#00E5FF] hover:underline cursor-pointer whitespace-nowrap",
							children: isAr ? "مزودو PUBG" : "PUBG Providers"
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "space-y-3",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: "block space-y-1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[#CBD5E1]",
									children: isAr ? "مهلة الفحص (ms)" : "Request Timeout (ms)"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "number",
									min: 1500,
									max: 3e4,
									step: 500,
									value: draft.pubgTimeoutMs ?? 8e3,
									onChange: (e) => updateField("pubgTimeoutMs", Number(e.target.value)),
									className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: "block space-y-1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[#CBD5E1]",
									children: isAr ? "مدة التخزين المؤقت (ثانية)" : "Cache TTL (seconds)"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "number",
									min: 0,
									max: 3600,
									step: 30,
									value: draft.pubgCacheTtlSeconds ?? 300,
									onChange: (e) => updateField("pubgCacheTtlSeconds", Number(e.target.value)),
									className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: "block space-y-1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[#CBD5E1]",
									children: isAr ? "حد الطلبات في الدقيقة" : "Rate Limit (req/min)"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "number",
									min: 5,
									max: 300,
									value: draft.pubgRateLimitPerMin ?? 30,
									onChange: (e) => updateField("pubgRateLimitPerMin", Number(e.target.value)),
									className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
								})]
							})
						]
					})]
				})]
			}),
			activeTab === "api_performance" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-5",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
							className: "block space-y-1",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "text-[#CBD5E1] flex items-center gap-1.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Timer, { className: "h-3.5 w-3.5 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "المهلة الكلية للـ API (ms)" : "Global API Timeout (ms)" })]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "number",
								min: 2e3,
								max: 45e3,
								step: 500,
								value: draft.globalApiTimeoutMs ?? 12e3,
								onChange: (e) => updateField("globalApiTimeoutMs", Number(e.target.value)),
								className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
							className: "block space-y-1",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-[#CBD5E1]",
								children: isAr ? "عتبة قاطع الدائرة (Circuit Threshold)" : "Circuit Breaker Threshold"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "number",
								min: 1,
								max: 20,
								value: draft.providerCircuitThreshold ?? 3,
								onChange: (e) => updateField("providerCircuitThreshold", Number(e.target.value)),
								className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
							className: "block space-y-1",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-[#CBD5E1]",
								children: isAr ? "الحد الأقصى للفحوصات المتزامنة" : "Max Concurrent Checks"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "number",
								min: 1,
								max: 25,
								value: draft.maxConcurrentChecks ?? 5,
								onChange: (e) => updateField("maxConcurrentChecks", Number(e.target.value)),
								className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
							})]
						})
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-white/10",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
							className: "flex items-center gap-3 rounded-lg border border-white/10 bg-[#080B16] p-3 cursor-pointer",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "checkbox",
								checked: Boolean(draft.providerFailoverEnabled),
								onChange: (e) => updateField("providerFailoverEnabled", e.target.checked),
								className: "h-4 w-4 accent-[#00E5FF]"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-[#F8FAFC]",
								children: isAr ? "تفعيل التبديل التلقائي (Failover)" : "Automatic Failover"
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
							className: "flex items-center gap-3 rounded-lg border border-white/10 bg-[#080B16] p-3 cursor-pointer",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "checkbox",
								checked: Boolean(draft.cacheEnabled),
								onChange: (e) => updateField("cacheEnabled", e.target.checked),
								className: "h-4 w-4 accent-[#00E5FF]"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "text-[#F8FAFC] flex items-center gap-1.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(HardDrive, { className: "h-3.5 w-3.5 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "تفعيل التخزين المؤقت" : "Enable Caching" })]
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
							className: "flex items-center gap-3 rounded-lg border border-white/10 bg-[#080B16] p-3 cursor-pointer",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "checkbox",
								checked: Boolean(draft.lazyLoadAdminPanels),
								onChange: (e) => updateField("lazyLoadAdminPanels", e.target.checked),
								className: "h-4 w-4 accent-[#00E5FF]"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-[#F8FAFC]",
								children: isAr ? "التحميل الكسول لأقسام الإدارة" : "Lazy Load Admin Panels"
							})]
						})
					]
				})]
			}),
			activeTab === "ai_security" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid grid-cols-1 lg:grid-cols-2 gap-4",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-4",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h4", {
								className: "font-semibold text-[#F8FAFC] flex items-center gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Bot, { className: "h-4 w-4 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "إعدادات الذكاء الاصطناعي (للمدير فقط)" : "AI Settings (Admin Only)" })]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => onNavigateSection("ai_integrations"),
								className: "text-[11px] text-[#00E5FF] hover:underline cursor-pointer",
								children: isAr ? "تكاملات AI" : "AI Integrations"
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
							className: "flex items-center gap-3 rounded-lg border border-white/10 bg-[#080B16] p-3 cursor-pointer",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "checkbox",
								checked: Boolean(draft.aiEnabled),
								onChange: (e) => updateField("aiEnabled", e.target.checked),
								className: "h-4 w-4 accent-[#00E5FF]"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-[#F8FAFC]",
								children: isAr ? "تفعيل مساعد الذكاء الاصطناعي" : "Enable AI Assistant"
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "grid grid-cols-2 gap-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: "block space-y-1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[#CBD5E1]",
									children: isAr ? "أقصى Tokens" : "Max Tokens"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "number",
									min: 128,
									max: 4096,
									step: 64,
									value: draft.aiMaxTokens ?? 1024,
									onChange: (e) => updateField("aiMaxTokens", Number(e.target.value)),
									className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: "block space-y-1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[#CBD5E1]",
									children: isAr ? "مهلة AI (ms)" : "AI Timeout (ms)"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "number",
									min: 3e3,
									max: 6e4,
									step: 1e3,
									value: draft.aiTimeoutMs ?? 15e3,
									onChange: (e) => updateField("aiTimeoutMs", Number(e.target.value)),
									className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
								})]
							})]
						})
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-4",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h4", {
							className: "font-semibold text-[#F8FAFC] flex items-center gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Lock, { className: "h-4 w-4 text-emerald-300" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "الأمان والحماية" : "Security & Protection" })]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-[#94A3B8] leading-relaxed",
							children: isAr ? "تُدار مفاتيح API وservice_role حصرياً على الخادم عبر AES-256-GCM. تم فصل إعدادات حظر VPN وحدود الطلبات وسجلات الأمان في مركز الأمان لمنع التكرار." : "API keys and service_role stay strictly server-side with AES-256-GCM encryption. VPN blocking, IP bans, and security audits live in the Security Center."
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => onNavigateSection("security"),
							className: "min-h-[38px] rounded-lg border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-4 py-2 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/20 cursor-pointer",
							children: isAr ? "فتح مركز الأمان والحماية" : "Open Security Center"
						})
					]
				})]
			}),
			activeTab === "maintenance" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "space-y-4",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: `rounded-xl border p-5 space-y-4 ${draft.maintenanceMode ? "border-amber-400/50 bg-amber-950/20" : "border-emerald-400/35 bg-emerald-950/10"}`,
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-col sm:flex-row sm:items-center justify-between gap-4",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-start gap-3",
							children: [draft.maintenanceMode ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "h-5 w-5 text-amber-300 shrink-0 mt-0.5" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, { className: "h-5 w-5 text-emerald-300 shrink-0 mt-0.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", {
								className: "font-semibold text-sm text-[#F8FAFC]",
								children: draft.maintenanceMode ? isAr ? "وضع الصيانة نشط حالياً" : "Maintenance Mode is ACTIVE" : isAr ? "المنصة متاحة للزوار" : "Platform is Live"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-[#94A3B8] mt-1",
								children: draft.maintenanceMode ? isAr ? "الزوار يرون رسالة الصيانة، والمشرفون فقط يدخلون." : "Public visitors see the maintenance notice; admins retain access." : isAr ? "جميع الخدمات المفعّلة متاحة للزوار بشكل طبيعي." : "All enabled services are accessible to public users."
							})] })]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							disabled: togglingMaintenance,
							onClick: () => void handleMaintenanceClick(!draft.maintenanceMode),
							className: `min-h-[40px] rounded-lg px-4 py-2 text-xs font-bold inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer whitespace-nowrap ${draft.maintenanceMode ? "bg-emerald-500 text-black hover:bg-emerald-400" : "bg-amber-500 text-black hover:bg-amber-400"}`,
							children: [togglingMaintenance && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3.5 w-3.5 animate-spin" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: draft.maintenanceMode ? isAr ? "تعطيل الصيانة (تشغيل الموقع)" : "Disable Maintenance" : isAr ? "تفعيل وضع الصيانة" : "Enable Maintenance" })]
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: "block space-y-1.5 pt-2 border-t border-white/10",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "text-[#CBD5E1]",
							children: isAr ? "رسالة الصيانة للزوار" : "Public Maintenance Message"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							value: draft.maintenanceMessage,
							onChange: (e) => updateField("maintenanceMessage", e.target.value),
							maxLength: 500,
							className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-3.5 py-2.5 text-xs text-[#F8FAFC]"
						})]
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap items-center justify-between gap-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Database, { className: "h-5 w-5 text-[#E2E8F0]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "font-semibold text-[#F8FAFC]",
								children: isAr ? "تشخيص اتصال Supabase والجداول (قراءة فقط)" : "Supabase Connection & Schema Diagnostics"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[#94A3B8] font-mono-tabular",
								children: supabaseHealthMsg || (supabaseConfigured ? isAr ? "مُهيّأ — اضغط للفحص الحي" : "Configured — click to run live check" : isAr ? "يعمل على التخزين المحلي الاحتياطي" : "Running on local fallback")
							})] })]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							disabled: checkingDb,
							onClick: () => void handleDbCheckClick(),
							className: "min-h-[38px] rounded-lg border border-white/20 px-4 py-2 text-[#E2E8F0] hover:border-[#00E5FF] inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer",
							children: [checkingDb && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3.5 w-3.5 animate-spin" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "فحص الاتصال" : "Run Check" })]
						})]
					}), supabaseDiag && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-lg border border-white/10 bg-[#080B16] p-3 space-y-1.5 font-mono-tabular text-[11px]",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
								"Status: ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
									className: "text-[#E2E8F0]",
									children: supabaseDiag.status
								}),
								" · Latency:",
								" ",
								supabaseDiag.latencyMs ?? "-",
								"ms · Storage Bucket:",
								" ",
								supabaseDiag.storageBucketOk === null ? "N/A" : supabaseDiag.storageBucketOk ? "OK" : "Missing/Inaccessible"
							] }),
							supabaseDiag.missingEnvVars.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "text-amber-300",
								children: ["Missing Env: ", supabaseDiag.missingEnvVars.join(", ")]
							}),
							supabaseDiag.missingTables.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "text-red-300",
								children: ["Missing Tables: ", supabaseDiag.missingTables.join(", ")]
							}),
							supabaseDiag.details && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[#94A3B8]",
								children: supabaseDiag.details
							})
						]
					})]
				})]
			}),
			activeTab === "display" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-4",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
							className: "block space-y-1.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-[#CBD5E1]",
								children: isAr ? "اللغة الافتراضية" : "Default Language"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
								value: draft.defaultLanguage || "ar",
								onChange: (e) => updateField("defaultLanguage", e.target.value),
								className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2.5 text-[#F8FAFC]",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "ar",
										children: "العربية (AR)"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "en",
										children: "English (EN)"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "fr",
										children: "Français (FR)"
									})
								]
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
							className: "block space-y-1.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-[#CBD5E1]",
								children: isAr ? "المظهر الافتراضي" : "Default Theme"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
								value: draft.defaultTheme || "dark",
								onChange: (e) => updateField("defaultTheme", e.target.value),
								className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2.5 text-[#F8FAFC]",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "dark",
									children: isAr ? "داكن (Dark)" : "Dark"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "light",
									children: isAr ? "فاتح (Light)" : "Light"
								})]
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
							className: "block space-y-1.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-[#CBD5E1]",
								children: isAr ? "المقطع الموسيقي الافتراضي" : "Default Audio Track"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
								value: draft.defaultMusicTrack,
								onChange: (e) => updateField("defaultMusicTrack", e.target.value),
								className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2.5 text-[#F8FAFC]",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "cyber_pulse",
										children: "Cyber Pulse"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "tactical_night",
										children: "Tactical Night"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "obsidian_chill",
										children: "Obsidian Chill"
									})
								]
							})]
						})
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-white/10",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: "flex items-center gap-3 rounded-lg border border-white/10 bg-[#080B16] p-3 cursor-pointer",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "checkbox",
							checked: Boolean(draft.reducedMotionDefault),
							onChange: (e) => updateField("reducedMotionDefault", e.target.checked),
							className: "h-4 w-4 accent-[#00E5FF]"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "text-[#F8FAFC]",
							children: isAr ? "تقليل الحركات افتراضياً (أداء أعلى)" : "Reduced Motion Default"
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: "flex items-center gap-3 rounded-lg border border-white/10 bg-[#080B16] p-3 cursor-pointer",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "checkbox",
							checked: Boolean(draft.musicEnabled),
							onChange: (e) => updateField("musicEnabled", e.target.checked),
							className: "h-4 w-4 accent-[#00E5FF]"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "text-[#F8FAFC]",
							children: isAr ? "تفعيل الموسيقى الخلفية" : "Enable Background Music"
						})]
					})]
				})]
			}),
			confirmResetOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				role: "dialog",
				"aria-modal": "true",
				className: "fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "w-full max-w-md rounded-2xl border border-amber-400/35 bg-[#0E1326] p-5 space-y-4",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-start gap-2.5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "h-5 w-5 text-amber-300 shrink-0 mt-0.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", {
							className: "font-display text-sm font-bold text-[#F8FAFC]",
							children: isAr ? "تأكيد استعادة الإعدادات الافتراضية" : "Confirm Reset to Defaults"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-1 text-xs text-[#CBD5E1] leading-relaxed",
							children: isAr ? "سيتم إعادة ضبط قيم الإعدادات العامة والمهل والحدود إلى القيم الافتراضية دون حذف أي مستخدمين أو مزودين أو سجلات." : "This resets general settings, timeouts, and limits to safe defaults without deleting users, providers, or logs."
						})] })]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-2 gap-2.5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							disabled: resetting,
							onClick: () => setConfirmResetOpen(false),
							className: "min-h-[40px] rounded-xl border border-white/15 px-4 py-2 text-xs text-[#CBD5E1] disabled:opacity-50 cursor-pointer",
							children: isAr ? "إلغاء" : "Cancel"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							disabled: resetting,
							onClick: () => void handleReset(),
							className: "min-h-[40px] rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-black hover:bg-amber-400 disabled:opacity-50 cursor-pointer inline-flex items-center justify-center gap-1.5",
							children: [resetting ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3.5 w-3.5 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: resetting ? isAr ? "جاري الاستعادة..." : "Resetting..." : isAr ? "نعم، استعادة" : "Confirm Reset" })]
						})]
					})]
				})
			})
		]
	});
}
export { AdminCentralSettingsPanel };
