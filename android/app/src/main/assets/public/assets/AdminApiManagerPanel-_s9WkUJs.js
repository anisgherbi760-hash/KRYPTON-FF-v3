import { r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import { B as RotateCcw, F as Server, G as Play, Gt as CircleX, Ht as Compass, J as PenLine, M as ShieldAlert, Ot as Funnel, U as Power, V as RefreshCw, Vt as Copy, W as Plus, _n as require_react, cn as Bell, fn as ArrowUp, ft as Layers, gn as Activity, gt as Image, hn as ArrowDown, j as ShieldCheck, lt as LoaderCircle, pt as KeyRound, qt as CircleCheck, r as Zap, ut as Link2, v as TriangleAlert, y as Trash2 } from "./vendor-icons-BDpXabJv.js";
import { A as apiUrl, M as getAuthHeaders, P as readJsonSafe, w as useI18n } from "./index-Dlnp3fb6.js";
import { t as require_jsx_runtime } from "./vendor-react-D7WaWjj5.js";
// src/components/ProviderDiscoverySection.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
var REGIONS = [
	"AUTO",
	"ME",
	"IND",
	"BD",
	"BR",
	"EU",
	"ID",
	"SG",
	"TH"
];
var LABELS = {
	ar: {
		discoveryTitle: "محرك اكتشاف مزوّدي Free Fire API",
		discoverySub: "افحص أي رابط API حقيقي بأمان، حلّل استجابة JSON، واكتشف حقول اللاعب تلقائياً قبل إضافته.",
		discoverBtn: "فحص واكتشاف المزوّد",
		discovering: "جارٍ الاكتشاف...",
		compatible: "متوافق — بيانات لاعب حقيقية",
		incompatible: "غير متوافق",
		importBtn: "تحويل إلى مزوّد جديد",
		mappingTitle: "تعيين الحقول الأساسية المكتشفة",
		previewTitle: "معاينة الاستجابة المنقّاة من الأسرار",
		monitoringTitle: "المراقبة التلقائية على الخادم والتنبيهات",
		monitoringSub: "تعمل المراقبة على الخادم فقط بفاصل آمن (5–180 دقيقة) لاكتشاف التوقف والبطء وتغيّر بنية JSON.",
		enableMon: "تفعيل المراقبة الدورية",
		intervalLabel: "الفاصل (دقيقة)",
		uidLabel: "UID الاختباري",
		saveMon: "حفظ الإعدادات",
		runNow: "فحص الآن",
		running: "جارٍ الفحص...",
		lastRun: "آخر فحص",
		nextRun: "الفحص القادم",
		alertsTitle: "تنبيهات المزوّدين",
		ackBtn: "إقرار",
		noAlerts: "لا توجد تنبيهات غير مقروءة حالياً.",
		authOk: "مصادقة صالحة",
		authFail: "فشل المصادقة",
		regionOk: "منطقة مدعومة",
		regionFail: "منطقة غير مدعومة"
	},
	en: {
		discoveryTitle: "Free Fire API Provider Discovery Engine",
		discoverySub: "Safely probe any external API endpoint, analyze JSON structure, and auto-map real player fields before adding.",
		discoverBtn: "Discover & Analyze",
		discovering: "Discovering...",
		compatible: "Compatible — Real Player Data",
		incompatible: "Not Compatible",
		importBtn: "Create Provider From Discovery",
		mappingTitle: "Discovered Core Field Mapping",
		previewTitle: "Sanitized Response Preview (Secrets Redacted)",
		monitoringTitle: "Server-Side Monitoring & Alerts",
		monitoringSub: "Runs exclusively on the server with safe intervals (5–180 min) to detect outages, slowness, and JSON drift.",
		enableMon: "Enable Periodic Monitoring",
		intervalLabel: "Interval (min)",
		uidLabel: "Test UID",
		saveMon: "Save Monitor",
		runNow: "Run Check Now",
		running: "Checking...",
		lastRun: "Last Run",
		nextRun: "Next Run",
		alertsTitle: "Provider Alerts",
		ackBtn: "Acknowledge",
		noAlerts: "No unacknowledged alerts.",
		authOk: "Auth Verified",
		authFail: "Auth Failed",
		regionOk: "Region Supported",
		regionFail: "Region Unsupported"
	},
	fr: {
		discoveryTitle: "Moteur de découverte de fournisseurs API Free Fire",
		discoverySub: "Testez en toute sécurité une API externe, analysez le JSON et associez automatiquement les champs joueur.",
		discoverBtn: "Découvrir et analyser",
		discovering: "Analyse...",
		compatible: "Compatible — Données joueur réelles",
		incompatible: "Incompatible",
		importBtn: "Ajouter ce fournisseur",
		mappingTitle: "Correspondance des champs détectés",
		previewTitle: "Aperçu JSON nettoyé (secrets masqués)",
		monitoringTitle: "Surveillance serveur et alertes",
		monitoringSub: "Exécutée sur le serveur (5–180 min) pour détecter pannes, lenteurs et dérives JSON.",
		enableMon: "Activer la surveillance",
		intervalLabel: "Intervalle (min)",
		uidLabel: "UID de test",
		saveMon: "Enregistrer",
		runNow: "Vérifier maintenant",
		running: "Vérification...",
		lastRun: "Dernière vérif.",
		nextRun: "Prochaine vérif.",
		alertsTitle: "Alertes fournisseurs",
		ackBtn: "Acquitter",
		noAlerts: "Aucune alerte active.",
		authOk: "Auth vérifiée",
		authFail: "Échec Auth",
		regionOk: "Région supportée",
		regionFail: "Région non supportée"
	}
};
var CORE_MAP_KEYS = [
	{
		key: "nicknamePath",
		label: "nickname"
	},
	{
		key: "levelPath",
		label: "level"
	},
	{
		key: "likesPath",
		label: "likes"
	},
	{
		key: "regionPath",
		label: "region"
	},
	{
		key: "rankPath",
		label: "rank"
	},
	{
		key: "csRankPath",
		label: "csRank"
	},
	{
		key: "guildNamePath",
		label: "guildName"
	},
	{
		key: "avatarUrlPath",
		label: "avatar"
	}
];
function ProviderDiscoverySection({ authToken, monitoring, alerts = [], onManagerUpdated, onNotice, onError, onImportDiscovered }) {
	const { lang } = useI18n();
	const L = LABELS[lang] || LABELS.en;
	const cardCls = "rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-4 text-[#F8FAFC]";
	const inputCls = "w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs text-[#F8FAFC]";
	const mutedCls = "text-[#94A3B8]";
	const [openDiscovery, setOpenDiscovery] = (0, import_react.useState)(false);
	const [baseUrl, setBaseUrl] = (0, import_react.useState)("");
	const [endpoint, setEndpoint] = (0, import_react.useState)("/api/player");
	const [httpMethod, setHttpMethod] = (0, import_react.useState)("GET");
	const [authType, setAuthType] = (0, import_react.useState)("none");
	const [authParamName, setAuthParamName] = (0, import_react.useState)("X-API-Key");
	const [apiKey, setApiKey] = (0, import_react.useState)("");
	const [headersJson, setHeadersJson] = (0, import_react.useState)("");
	const [uidParam, setUidParam] = (0, import_react.useState)("uid");
	const [regionParam, setRegionParam] = (0, import_react.useState)("region");
	const [extraParamsJson, setExtraParamsJson] = (0, import_react.useState)("");
	const [testUid, setTestUid] = (0, import_react.useState)("1633864660");
	const [region, setRegion] = (0, import_react.useState)("IND");
	const [discovering, setDiscovering] = (0, import_react.useState)(false);
	const [result, setResult] = (0, import_react.useState)(null);
	const [customMapping, setCustomMapping] = (0, import_react.useState)({ nicknamePath: "nickname" });
	const [monEnabled, setMonEnabled] = (0, import_react.useState)(Boolean(monitoring?.enabled));
	const [monInterval, setMonInterval] = (0, import_react.useState)(monitoring?.intervalMinutes ?? 15);
	const [monUid, setMonUid] = (0, import_react.useState)(monitoring?.testUid || "1633864660");
	const [monBusy, setMonBusy] = (0, import_react.useState)(null);
	const handleDiscover = async (e) => {
		e.preventDefault();
		onError(null);
		let parsedHeaders = {};
		let parsedExtra = {};
		try {
			if (headersJson.trim()) parsedHeaders = JSON.parse(headersJson);
			if (extraParamsJson.trim()) parsedExtra = JSON.parse(extraParamsJson);
		} catch {
			onError("صيغة JSON الخاصة بالـ Headers أو Extra Params غير صحيحة.");
			return;
		}
		setDiscovering(true);
		try {
			const res = await fetch(apiUrl("/api/admin/api-manager/discover"), {
				method: "POST",
				cache: "no-store",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				credentials: "include",
				body: JSON.stringify({
					baseUrl: baseUrl.trim(),
					endpoint: endpoint.trim(),
					httpMethod,
					authType,
					authParamName: authParamName.trim() || void 0,
					apiKey: apiKey.trim() || void 0,
					headers: parsedHeaders,
					uidParam: uidParam.trim() || "uid",
					regionParam: regionParam.trim() || void 0,
					extraParams: parsedExtra,
					testUid: testUid.trim(),
					region,
					timeoutMs: 8e3
				})
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.data?.discovery) {
				onError(parsed.error || "تعذّر تنفيذ اكتشاف المزوّد.");
				return;
			}
			setResult(parsed.data.discovery);
			setCustomMapping(parsed.data.discovery.suggestedMapping || { nicknamePath: "nickname" });
			if (parsed.data.discovery.compatible) onNotice(parsed.data.discovery.message);
			else onError(parsed.data.discovery.message);
		} finally {
			setDiscovering(false);
		}
	};
	const handleSaveMonitoring = async () => {
		onError(null);
		setMonBusy("save");
		try {
			const res = await fetch(apiUrl("/api/admin/api-manager/monitoring"), {
				method: "PUT",
				cache: "no-store",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				credentials: "include",
				body: JSON.stringify({
					enabled: monEnabled,
					intervalMinutes: Math.min(180, Math.max(5, Number(monInterval) || 15)),
					testUid: monUid.trim()
				})
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !parsed.data?.manager) {
				onError(parsed.error || "تعذّر حفظ إعدادات المراقبة.");
				return;
			}
			onManagerUpdated(parsed.data.manager);
			onNotice("تم حفظ إعدادات المراقبة على الخادم.");
		} finally {
			setMonBusy(null);
		}
	};
	const handleRunMonitoringNow = async () => {
		onError(null);
		setMonBusy("run");
		try {
			const res = await fetch(apiUrl("/api/admin/api-manager/monitoring/run"), {
				method: "POST",
				cache: "no-store",
				headers: getAuthHeaders(authToken),
				credentials: "include"
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !parsed.data?.manager) {
				onError(parsed.error || "تعذّر تشغيل الفحص الدوري.");
				return;
			}
			onManagerUpdated(parsed.data.manager);
			onNotice(`اكتمل الفحص الدوري على الخادم (${parsed.data.checkedCount ?? 0} مزوّد).`);
		} finally {
			setMonBusy(null);
		}
	};
	const handleAckAlert = async (alertId) => {
		setMonBusy(`ack:${alertId}`);
		try {
			const res = await fetch(apiUrl(`/api/admin/api-manager/alerts/${encodeURIComponent(alertId)}/ack`), {
				method: "POST",
				cache: "no-store",
				headers: getAuthHeaders(authToken),
				credentials: "include"
			});
			const parsed = await readJsonSafe(res);
			if (parsed.ok && parsed.data?.manager) onManagerUpdated(parsed.data.manager);
		} finally {
			setMonBusy(null);
		}
	};
	const activeAlerts = alerts.filter((a) => !a.acknowledged);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-4",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: cardCls,
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex flex-wrap items-center justify-between gap-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-start gap-2.5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Activity, { className: "h-4 w-4 text-[#00E5FF] mt-0.5 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", {
							className: "font-display text-sm font-bold",
							children: L.monitoringTitle
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: `text-[11px] ${mutedCls}`,
							children: L.monitoringSub
						})] })]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "flex flex-wrap items-center gap-2 font-mono-tabular",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							disabled: monBusy === "run",
							onClick: () => void handleRunMonitoringNow(),
							className: "inline-flex items-center gap-1.5 rounded-lg border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-3 py-1.5 text-[11px] font-bold text-[#00E5FF] hover:bg-[#00E5FF]/20 disabled:opacity-50 cursor-pointer",
							children: [monBusy === "run" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3.5 w-3.5 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Play, { className: "h-3.5 w-3.5" }), monBusy === "run" ? L.running : L.runNow]
						})
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "grid grid-cols-1 sm:grid-cols-4 gap-3 items-end font-mono-tabular",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
							className: "flex items-center gap-2 cursor-pointer py-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "checkbox",
								checked: monEnabled,
								onChange: (e) => setMonEnabled(e.target.checked),
								className: "h-4 w-4 accent-[#00E5FF]"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-xs font-semibold",
								children: L.enableMon
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: `block text-[10px] mb-1 ${mutedCls}`,
							children: L.intervalLabel
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "number",
							min: 5,
							max: 180,
							value: monInterval,
							onChange: (e) => setMonInterval(Number(e.target.value)),
							className: inputCls
						})] }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: `block text-[10px] mb-1 ${mutedCls}`,
							children: L.uidLabel
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "text",
							value: monUid,
							onChange: (e) => setMonUid(e.target.value.replace(/\D/g, "").slice(0, 15)),
							className: inputCls
						})] }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							disabled: monBusy === "save",
							onClick: () => void handleSaveMonitoring(),
							className: "rounded-lg bg-[#00E5FF] px-4 py-2 text-xs font-bold text-[#080B16] hover:bg-[#38EEFF] disabled:opacity-50 cursor-pointer",
							children: monBusy === "save" ? "..." : L.saveMon
						})
					]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: `flex flex-wrap gap-4 text-[11px] font-mono-tabular ${mutedCls}`,
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
						L.lastRun,
						":",
						" ",
						monitoring?.lastRunAt ? monitoring.lastRunAt.slice(0, 19).replace("T", " ") : "—"
					] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
						L.nextRun,
						":",
						" ",
						monitoring?.nextRunAt ? monitoring.nextRunAt.slice(0, 19).replace("T", " ") : "—"
					] })]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "space-y-2 border-t border-white/10 pt-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-1.5 text-[11px] font-bold",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Bell, { className: "h-3.5 w-3.5 text-amber-300" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
							L.alertsTitle,
							" (",
							activeAlerts.length,
							")"
						] })]
					}), activeAlerts.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: `text-[11px] ${mutedCls}`,
						children: L.noAlerts
					}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "space-y-1.5 max-h-44 overflow-y-auto",
						children: activeAlerts.slice(0, 10).map((alert) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: `flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-[11px] font-mono-tabular ${alert.severity === "critical" ? "border-red-400/40 bg-red-500/10 text-red-200" : alert.severity === "warning" ? "border-amber-400/35 bg-amber-500/10 text-amber-200" : "border-cyan-400/35 bg-cyan-500/10 text-cyan-200"}`,
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center gap-2 min-w-0",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "h-3.5 w-3.5 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "truncate",
									children: alert.message
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								disabled: monBusy === `ack:${alert.id}`,
								onClick: () => void handleAckAlert(alert.id),
								className: "rounded border border-white/20 px-2 py-0.5 text-[10px] hover:bg-white/10 cursor-pointer shrink-0",
								children: L.ackBtn
							})]
						}, alert.id))
					})]
				})
			]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: cardCls,
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex flex-wrap items-center justify-between gap-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-start gap-2.5",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Compass, { className: "h-4 w-4 text-[#00E5FF] mt-0.5 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", {
						className: "font-display text-sm font-bold",
						children: L.discoveryTitle
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: `text-[11px] ${mutedCls}`,
						children: L.discoverySub
					})] })]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					onClick: () => setOpenDiscovery((v) => !v),
					className: "inline-flex items-center gap-1.5 rounded-lg border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-3 py-1.5 text-[11px] font-bold text-[#00E5FF] hover:bg-[#00E5FF]/20 cursor-pointer",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Compass, { className: "h-3.5 w-3.5" }),
						openDiscovery ? "−" : "+",
						" ",
						L.discoverBtn
					]
				})]
			}), openDiscovery && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
				onSubmit: (e) => void handleDiscover(e),
				className: "space-y-3 border-t border-white/10 pt-4 font-mono-tabular",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-1 sm:grid-cols-3 gap-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "sm:col-span-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: `block text-[10px] mb-1 ${mutedCls}`,
								children: "Base URL (HTTPS)"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "url",
								required: true,
								value: baseUrl,
								onChange: (e) => setBaseUrl(e.target.value),
								placeholder: "https://example-ff-api.com",
								className: inputCls
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: `block text-[10px] mb-1 ${mutedCls}`,
							children: "Endpoint Path"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "text",
							value: endpoint,
							onChange: (e) => setEndpoint(e.target.value),
							placeholder: "/api/player",
							className: inputCls
						})] })]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-1 sm:grid-cols-4 gap-3",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: `block text-[10px] mb-1 ${mutedCls}`,
								children: "HTTP Method"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
								value: httpMethod,
								onChange: (e) => setHttpMethod(e.target.value),
								className: inputCls,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "GET",
									children: "GET"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "POST",
									children: "POST"
								})]
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: `block text-[10px] mb-1 ${mutedCls}`,
								children: "Auth Type"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
								value: authType,
								onChange: (e) => setAuthType(e.target.value),
								className: inputCls,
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
										children: "Custom Header"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "query",
										children: "Query API Key"
									})
								]
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: `block text-[10px] mb-1 ${mutedCls}`,
								children: "Test UID"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								required: true,
								value: testUid,
								onChange: (e) => setTestUid(e.target.value.replace(/\D/g, "").slice(0, 15)),
								className: inputCls
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: `block text-[10px] mb-1 ${mutedCls}`,
								children: "Region"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
								value: region,
								onChange: (e) => setRegion(e.target.value),
								className: inputCls,
								children: REGIONS.map((r) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: r,
									children: r
								}, r))
							})] })
						]
					}),
					authType !== "none" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-1 sm:grid-cols-2 gap-3",
						children: [(authType === "header" || authType === "query") && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: `block text-[10px] mb-1 ${mutedCls}`,
							children: authType === "header" ? "Header Name" : "Query Param Name"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "text",
							value: authParamName,
							onChange: (e) => setAuthParamName(e.target.value),
							className: inputCls
						})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: `block text-[10px] mb-1 ${mutedCls}`,
							children: "API Key / Bearer Token"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "password",
							autoComplete: "off",
							value: apiKey,
							onChange: (e) => setApiKey(e.target.value),
							placeholder: "••••••",
							className: inputCls
						})] })]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-1 sm:grid-cols-4 gap-3",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: `block text-[10px] mb-1 ${mutedCls}`,
								children: "UID Param"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								value: uidParam,
								onChange: (e) => setUidParam(e.target.value),
								className: inputCls
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: `block text-[10px] mb-1 ${mutedCls}`,
								children: "Region Param"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								value: regionParam,
								onChange: (e) => setRegionParam(e.target.value),
								className: inputCls
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: `block text-[10px] mb-1 ${mutedCls}`,
								children: "Custom Headers (JSON)"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								value: headersJson,
								onChange: (e) => setHeadersJson(e.target.value),
								placeholder: "{\"x-custom\":\"val\"}",
								className: inputCls
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: `block text-[10px] mb-1 ${mutedCls}`,
								children: "Extra Params (JSON)"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								value: extraParamsJson,
								onChange: (e) => setExtraParamsJson(e.target.value),
								placeholder: "{\"lang\":\"en\"}",
								className: inputCls
							})] })
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap items-center gap-2 pt-1",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "submit",
							disabled: discovering,
							className: "inline-flex items-center gap-1.5 rounded-lg bg-[#00E5FF] px-4 py-2 text-xs font-bold text-[#080B16] hover:bg-[#38EEFF] disabled:opacity-50 cursor-pointer",
							children: [discovering ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3.5 w-3.5 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Compass, { className: "h-3.5 w-3.5" }), discovering ? L.discovering : L.discoverBtn]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: `inline-flex items-center gap-1 text-[10px] ${mutedCls}`,
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, { className: "h-3.5 w-3.5 text-[#00E5FF]" }), "HTTPS & safe outbound checks enforced"]
						})]
					}),
					result && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "space-y-3 rounded-xl border border-white/10 bg-[#080B16]/70 p-4",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex flex-wrap items-center justify-between gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center gap-2 font-bold",
									children: [result.compatible ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-4 w-4 text-emerald-400" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleX, { className: "h-4 w-4 text-red-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: result.compatible ? "text-emerald-300" : "text-red-300",
										children: [
											result.compatible ? L.compatible : L.incompatible,
											" · ",
											result.statusLabel
										]
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: `flex flex-wrap gap-2 text-[10px] ${mutedCls}`,
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: ["HTTP ", result.httpStatus] }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [result.latencyMs, "ms"] }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: result.authVerified ? L.authOk : L.authFail }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: result.regionSupported ? L.regionOk : L.regionFail })
									]
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-[11px]",
								children: result.message
							}),
							result.discoveredFields.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "space-y-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-[11px] font-bold text-[#00E5FF]",
									children: L.mappingTitle
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2",
									children: CORE_MAP_KEYS.map(({ key, label }) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: `block text-[10px] mb-0.5 ${mutedCls}`,
										children: label
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
										value: customMapping[key] || "",
										onChange: (e) => setCustomMapping((prev) => ({
											...prev,
											[key]: e.target.value || void 0
										})),
										className: inputCls,
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
											value: "",
											children: "—"
										}), result.discoveredFields.map((f) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("option", {
											value: f.path,
											children: [
												f.path,
												" (",
												f.type,
												")"
											]
										}, f.path))]
									})] }, key))
								})]
							}),
							result.sanitizedResponsePreview && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "space-y-1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: `text-[10px] font-bold ${mutedCls}`,
									children: L.previewTitle
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("pre", {
									className: "max-h-48 overflow-auto rounded-lg border border-white/10 bg-black/40 p-3 text-[10px] text-emerald-200 whitespace-pre-wrap break-all",
									children: typeof result.sanitizedResponsePreview === "string" ? result.sanitizedResponsePreview : JSON.stringify(result.sanitizedResponsePreview, null, 2)
								})]
							}),
							result.compatible && onImportDiscovered && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => onImportDiscovered({
									baseUrl: baseUrl.trim(),
									endpoint: endpoint.trim(),
									httpMethod,
									authType,
									authParamName: authParamName.trim(),
									apiKey,
									headersJson,
									uidParam: uidParam.trim() || "uid",
									regionParam: regionParam.trim(),
									extraParamsJson,
									testUid: testUid.trim(),
									region,
									mapping: customMapping
								}),
								className: "inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-bold text-[#080B16] hover:bg-emerald-400 cursor-pointer",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, { className: "h-3.5 w-3.5" }), L.importBtn]
							})
						]
					})
				]
			})]
		})]
	});
}
// src/components/AdminApiManagerPanel.tsx
var SEMANTIC_STATUS_META = {
	WORKING: {
		label: "WORKING",
		className: "border-emerald-400/40 bg-emerald-500/15 text-emerald-300"
	},
	DEGRADED: {
		label: "DEGRADED",
		className: "border-amber-400/40 bg-amber-500/15 text-amber-200"
	},
	DOWN: {
		label: "DOWN",
		className: "border-red-400/45 bg-red-500/15 text-red-300"
	},
	NOT_CONFIGURED: {
		label: "NOT CONFIGURED",
		className: "border-orange-400/45 bg-orange-500/15 text-orange-200"
	},
	NOT_VERIFIED: {
		label: "NOT VERIFIED",
		className: "border-slate-500/35 bg-slate-500/15 text-slate-300"
	}
};
var HEALTH_STATUS_META = {
	connected: {
		label: "WORKING",
		className: "border-emerald-400/40 bg-emerald-500/15 text-emerald-300"
	},
	healthy: {
		label: "WORKING",
		className: "border-emerald-400/40 bg-emerald-500/15 text-emerald-300"
	},
	slow: {
		label: "DEGRADED (Slow)",
		className: "border-amber-400/40 bg-amber-500/15 text-amber-200"
	},
	auth_failed: {
		label: "DOWN (Auth Failed)",
		className: "border-red-400/45 bg-red-500/15 text-red-300"
	},
	invalid_response: {
		label: "DOWN (Invalid JSON)",
		className: "border-orange-400/45 bg-orange-500/15 text-orange-200"
	},
	timeout: {
		label: "DOWN (Timeout)",
		className: "border-amber-400/45 bg-amber-500/15 text-amber-200"
	},
	server_error: {
		label: "DOWN (Server Error)",
		className: "border-red-400/45 bg-red-500/15 text-red-300"
	},
	disabled: {
		label: "Disabled",
		className: "border-white/15 bg-white/5 text-[#94A3B8]"
	},
	untested: {
		label: "NOT VERIFIED",
		className: "border-slate-500/30 bg-slate-500/10 text-slate-300"
	}
};
function resolveHealthBadge(prov) {
	if (prov.status === "disabled" || !prov.enabled) return HEALTH_STATUS_META.disabled;
	if (prov.semanticStatus && SEMANTIC_STATUS_META[prov.semanticStatus]) {
		const sem = SEMANTIC_STATUS_META[prov.semanticStatus];
		if (prov.semanticStatus === "DOWN" && prov.healthStatus && HEALTH_STATUS_META[prov.healthStatus]) return HEALTH_STATUS_META[prov.healthStatus];
		return sem;
	}
	const key = prov.healthStatus;
	if (key && HEALTH_STATUS_META[key]) return HEALTH_STATUS_META[key];
	if (prov.lastStatus === "ok") return HEALTH_STATUS_META.healthy;
	if (prov.lastStatus === "error") return HEALTH_STATUS_META.server_error;
	return HEALTH_STATUS_META.untested;
}
var REGION_OPTIONS = [
	{
		code: "AUTO",
		label: "AUTO"
	},
	{
		code: "IND",
		label: "IND"
	},
	{
		code: "BD",
		label: "BD"
	},
	{
		code: "ME",
		label: "ME"
	},
	{
		code: "EU",
		label: "EU"
	},
	{
		code: "BR",
		label: "BR"
	},
	{
		code: "SG",
		label: "SG"
	},
	{
		code: "ID",
		label: "ID"
	},
	{
		code: "TH",
		label: "TH"
	}
];
var DEFAULT_MAPPING_DRAFT = {
	rootDataPath: "",
	nicknamePath: "basicInfo.nickname",
	uidPath: "basicInfo.accountId",
	levelPath: "basicInfo.level",
	likesPath: "basicInfo.liked",
	regionPath: "basicInfo.region",
	rankPath: "basicInfo.rank",
	csRankPath: "basicInfo.csRank",
	guildNamePath: "clanBasicInfo.clanName",
	banStatusPath: "isBanned",
	avatarUrlPath: "mediaInfo.avatarUrl",
	bannerUrlPath: "mediaInfo.bannerUrl"
};
function emptyDraft() {
	return {
		id: null,
		name: "",
		baseUrl: "https://",
		endpoint: "/player-info",
		apiKeyEnvVar: "",
		envKeyConfigured: false,
		httpMethod: "GET",
		authType: "none",
		authParamName: "X-API-Key",
		headersJson: "{}",
		uidParam: "uid",
		regionParam: "region",
		extraParamsJson: "{}",
		responseMapping: { ...DEFAULT_MAPPING_DRAFT },
		timeoutMs: 8e3,
		cacheTtlSeconds: 300,
		rateLimitPerMinute: 30,
		supportedRegions: [
			"AUTO",
			"IND",
			"BD"
		],
		status: "active",
		testUid: "338277714"
	};
}
function draftFromProvider(p) {
	return {
		id: p.id,
		name: p.name,
		baseUrl: p.baseUrl,
		endpoint: p.endpoint || "/player-info",
		apiKeyEnvVar: p.apiKeyEnvVar || "",
		envKeyConfigured: Boolean(p.envKeyConfigured),
		httpMethod: p.httpMethod || "GET",
		authType: p.authType || "none",
		authParamName: p.authParamName || (p.authType === "query" ? "apikey" : "X-API-Key"),
		headersJson: JSON.stringify(p.headers || {}, null, 2),
		uidParam: p.requestParams?.uidParam || "uid",
		regionParam: p.requestParams?.regionParam ?? "region",
		extraParamsJson: JSON.stringify(p.requestParams?.extraParams || {}, null, 2),
		responseMapping: {
			...DEFAULT_MAPPING_DRAFT,
			...p.responseMapping || {}
		},
		timeoutMs: Math.min(8e3, p.timeoutMs || 8e3),
		cacheTtlSeconds: typeof p.cacheTtlSeconds === "number" ? p.cacheTtlSeconds : 300,
		rateLimitPerMinute: p.rateLimitPerMinute || 30,
		supportedRegions: Array.isArray(p.supportedRegions) && p.supportedRegions.length > 0 ? p.supportedRegions : [
			"AUTO",
			"IND",
			"BD"
		],
		status: p.status || (p.enabled ? "active" : "disabled"),
		testUid: p.testUid || "338277714"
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
function AdminApiManagerPanel({ authToken, onProviderChanged, onNotice, onError }) {
	const [manager, setManager] = (0, import_react.useState)(null);
	const [loading, setLoading] = (0, import_react.useState)(false);
	const [busyAction, setBusyAction] = (0, import_react.useState)(null);
	const [editorDraft, setEditorDraft] = (0, import_react.useState)(null);
	const [confirmDeleteTarget, setConfirmDeleteTarget] = (0, import_react.useState)(null);
	const [deleteModalError, setDeleteModalError] = (0, import_react.useState)(null);
	const [confirmResetDefault, setConfirmResetDefault] = (0, import_react.useState)(false);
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
	const [providerSearch, setProviderSearch] = (0, import_react.useState)("");
	const [providerFilter, setProviderFilter] = (0, import_react.useState)("all");
	const [providerSort, setProviderSort] = (0, import_react.useState)("priority");
	const [testingAllProgress, setTestingAllProgress] = (0, import_react.useState)(null);
	const [testAllResults, setTestAllResults] = (0, import_react.useState)([]);
	const [nexffDraft, setNexffDraft] = (0, import_react.useState)({
		baseUrl: "https://nexff.vercel.app",
		endpoint: "/api/freefire/get",
		bannerEndpoint: "/api/banner",
		healthEndpoint: "/api/health",
		timeoutMs: 5500,
		cacheTtlSeconds: 300
	});
	const [nexffTestUid, setNexffTestUid] = (0, import_react.useState)("608823917");
	const [nexffTestRegion, setNexffTestRegion] = (0, import_react.useState)("ME");
	const [confirmRemoveNexff, setConfirmRemoveNexff] = (0, import_react.useState)(false);
	const [mvDraft, setMvDraft] = (0, import_react.useState)({
		baseUrl: "https://mobileverso.com.br",
		playerPathTemplate: "/en/freefire/player/{uid}",
		timeoutMs: 6e3,
		cacheTtlSeconds: 600
	});
	const [mvTestUid, setMvTestUid] = (0, import_react.useState)("3969086595");
	const [confirmRemoveMv, setConfirmRemoveMv] = (0, import_react.useState)(false);
	const [selectedTestProviderId, setSelectedTestProviderId] = (0, import_react.useState)("");
	const [accountTestUid, setAccountTestUid] = (0, import_react.useState)("338277714");
	const [accountTestRegion, setAccountTestRegion] = (0, import_react.useState)("AUTO");
	const [aggregateOpen, setAggregateOpen] = (0, import_react.useState)(false);
	const [aggregateBusy, setAggregateBusy] = (0, import_react.useState)(false);
	const [aggregateError, setAggregateError] = (0, import_react.useState)(null);
	const [aggregateResult, setAggregateResult] = (0, import_react.useState)(null);
	const [accountTestLoading, setAccountTestLoading] = (0, import_react.useState)(false);
	const [accountTestProfile, setAccountTestProfile] = (0, import_react.useState)(null);
	const [accountTestError, setAccountTestError] = (0, import_react.useState)(null);
	const [accountTestMeta, setAccountTestMeta] = (0, import_react.useState)(null);
	const [bannerImgErr, setBannerImgErr] = (0, import_react.useState)(false);
	const [failureLogs, setFailureLogs] = (0, import_react.useState)([]);
	const [failureFilterProvider, setFailureFilterProvider] = (0, import_react.useState)("");
	const [failureFilterStatus, setFailureFilterStatus] = (0, import_react.useState)("");
	const [failureFilterResolved, setFailureFilterResolved] = (0, import_react.useState)("all");
	const [failureSearch, setFailureSearch] = (0, import_react.useState)("");
	const [failureFilterFrom, setFailureFilterFrom] = (0, import_react.useState)("");
	const [failureFilterTo, setFailureFilterTo] = (0, import_react.useState)("");
	const [failureNextCursor, setFailureNextCursor] = (0, import_react.useState)(null);
	const [failureHasMore, setFailureHasMore] = (0, import_react.useState)(false);
	const [failureTotal, setFailureTotal] = (0, import_react.useState)(null);
	const [failuresLoading, setFailuresLoading] = (0, import_react.useState)(false);
	const [resolvingFailureId, setResolvingFailureId] = (0, import_react.useState)(null);
	const failureAbortRef = (0, import_react.useRef)(null);
	(0, import_react.useEffect)(() => {
		return () => {
			failureAbortRef.current?.abort();
		};
	}, []);
	const loadFailureLogs = (0, import_react.useCallback)(async (overrides) => {
		failureAbortRef.current?.abort();
		const controller = new AbortController();
		failureAbortRef.current = controller;
		setFailuresLoading(true);
		try {
			const params = new URLSearchParams();
			const pId = overrides?.providerId ?? failureFilterProvider;
			const st = overrides?.status ?? failureFilterStatus;
			const resFilter = overrides?.resolved ?? failureFilterResolved;
			const q = overrides?.search ?? failureSearch;
			const from = overrides?.from ?? failureFilterFrom;
			const to = overrides?.to ?? failureFilterTo;
			if (pId) params.set("providerId", pId);
			if (st) params.set("status", st);
			if (resFilter && resFilter !== "all") params.set("resolved", resFilter);
			if (q.trim()) params.set("search", q.trim());
			if (from) params.set("from", from);
			if (to) params.set("to", to);
			if (overrides?.cursor) params.set("cursor", overrides.cursor);
			params.set("limit", "25");
			const res = await fetch(apiUrl(`/api/admin/api-manager/failures?${params.toString()}`), {
				cache: "no-store",
				headers: getAuthHeaders(authToken),
				credentials: "include",
				signal: controller.signal
			});
			const parsed = await readJsonSafe(res);
			if (parsed.ok) {
				const list = parsed.data?.items || parsed.data?.failures || [];
				setFailureLogs((prev) => overrides?.append ? [...prev, ...list] : list);
				setFailureNextCursor(parsed.data?.nextCursor ?? null);
				setFailureHasMore(Boolean(parsed.data?.hasMore));
				setFailureTotal(typeof parsed.data?.total === "number" ? parsed.data.total : list.length);
			}
		} catch (err) {
			if (err instanceof Error && err.name === "AbortError") return;
		} finally {
			if (failureAbortRef.current === controller) setFailuresLoading(false);
		}
	}, [
		authToken,
		failureFilterProvider,
		failureFilterStatus,
		failureFilterResolved,
		failureSearch,
		failureFilterFrom,
		failureFilterTo
	]);
	const loadManager = (0, import_react.useCallback)(async () => {
		setLoading(true);
		try {
			const res = await fetch(apiUrl("/api/admin/api-manager"), {
				cache: "no-store",
				headers: getAuthHeaders(authToken),
				credentials: "include"
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !parsed.data?.manager) {
				onError(parsed.error || "تعذّر تحميل إعدادات إدارة مزودي API.");
				return;
			}
			setManager(parsed.data.manager);
			if (Array.isArray(parsed.data.manager.failureLogs)) {
				setFailureLogs(parsed.data.manager.failureLogs.slice(0, 25));
				setFailureTotal(parsed.data.manager.failureLogs.length);
				setFailureHasMore(parsed.data.manager.failureLogs.length > 25);
				setFailureNextCursor(parsed.data.manager.failureLogs.length > 25 ? parsed.data.manager.failureLogs[24]?.id ?? null : null);
			}
			if (parsed.data.manager.supplementaryMobileVerso) {
				const mv = parsed.data.manager.supplementaryMobileVerso;
				setMvDraft({
					baseUrl: mv.baseUrl || "https://mobileverso.com.br",
					playerPathTemplate: mv.playerPathTemplate || "/en/freefire/player/{uid}",
					timeoutMs: mv.timeoutMs || 6e3,
					cacheTtlSeconds: typeof mv.cacheTtlSeconds === "number" ? mv.cacheTtlSeconds : 600
				});
			}
			if (parsed.data.manager.supplementaryNexff) {
				const nx = parsed.data.manager.supplementaryNexff;
				setNexffDraft({
					baseUrl: nx.baseUrl || "https://nexff.vercel.app",
					endpoint: nx.endpoint || "/api/freefire/get",
					bannerEndpoint: nx.bannerEndpoint || "/api/banner",
					healthEndpoint: nx.healthEndpoint || "/api/health",
					timeoutMs: nx.timeoutMs || 5500,
					cacheTtlSeconds: typeof nx.cacheTtlSeconds === "number" ? nx.cacheTtlSeconds : 300
				});
			}
			setSelectedTestProviderId((prev) => prev && parsed.data.manager.providers.some((p) => p.id === prev) ? prev : parsed.data.manager.activeProviderId);
		} finally {
			setLoading(false);
		}
	}, [authToken, onError]);
	(0, import_react.useEffect)(() => {
		loadManager();
	}, [loadManager]);
	const activeProvider = (0, import_react.useMemo)(() => manager?.providers.find((p) => p.id === manager.activeProviderId) || manager?.providers[0] || null, [manager]);
	const fallbackProvider = (0, import_react.useMemo)(() => manager?.fallbackProviderId ? manager.providers.find((p) => p.id === manager.fallbackProviderId) || null : null, [manager]);
	const eligibleFallbacks = (0, import_react.useMemo)(() => (manager?.providers || []).filter((p) => p.id !== manager?.activeProviderId && p.status === "active" && p.lastStatus === "ok"), [manager]);
	const buildPayloadFromDraft = (draft) => {
		const headers = parseRecordJson(draft.headersJson, "Headers");
		const extraParams = parseRecordJson(draft.extraParamsJson, "Extra Params");
		const envVar = draft.apiKeyEnvVar.trim().toUpperCase();
		return {
			name: draft.name.trim(),
			baseUrl: draft.baseUrl.trim(),
			endpoint: draft.endpoint.trim() || "/",
			apiKeyEnvVar: envVar || null,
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
				nicknamePath: draft.responseMapping.nicknamePath.trim() || "basicInfo.nickname"
			},
			supportedRegions: draft.supportedRegions,
			timeoutMs: Math.min(8e3, Math.max(1500, Number(draft.timeoutMs) || 8e3)),
			cacheTtlSeconds: Math.min(3600, Math.max(0, Number(draft.cacheTtlSeconds) || 0)),
			rateLimitPerMinute: Math.min(300, Math.max(1, Number(draft.rateLimitPerMinute) || 30)),
			status: draft.status,
			enabled: draft.status === "active",
			testUid: /^\d{6,12}$/.test(draft.testUid.trim()) ? draft.testUid.trim() : "338277714"
		};
	};
	const handleSaveDraft = async (e) => {
		e.preventDefault();
		if (!editorDraft) return;
		reportError(null);
		let payload;
		try {
			payload = buildPayloadFromDraft(editorDraft);
		} catch (err) {
			reportError(err instanceof Error ? err.message : "Invalid JSON in Headers or Params.");
			return;
		}
		setBusyAction("save-draft");
		try {
			const isCreate = !editorDraft.id;
			const endpoint = isCreate ? "/api/admin/api-manager/providers" : `/api/admin/api-manager/providers/${encodeURIComponent(editorDraft.id)}`;
			const res = await fetch(apiUrl(endpoint), {
				method: isCreate ? "POST" : "PUT",
				cache: "no-store",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				credentials: "include",
				body: JSON.stringify(payload)
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !parsed.data?.manager) {
				reportError(parsed.data?.error || parsed.error || "تعذّر حفظ إعدادات المزود.");
				return;
			}
			setManager(parsed.data.manager);
			setEditorDraft(null);
			onProviderChanged();
			reportNotice(isCreate ? `تمت إضافة المزود (${parsed.data.provider?.name}) بنجاح. شغّل Test Connection قبل تفعيله.` : `تم تحديث إعدادات (${parsed.data.provider?.name}) بنجاح.`);
		} catch (err) {
			reportError(err instanceof Error ? err.message : "تعذّر الاتصال بالخادم لحفظ المزود.");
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
			const res = await fetch(apiUrl(`/api/admin/api-manager/providers/${encodeURIComponent(providerId)}/test`), {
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
				if (parsed.data.test.ok) onNotice(`نجح اختبار الاتصال بمزود ${providerName} (${parsed.data.test.latencyMs}ms).`);
				else onError(`فشل اختبار ${providerName}: ${parsed.data.test.message}`);
			} else onError(parsed.error || "تعذّر إتمام اختبار الاتصال.");
		} catch (err) {
			onError(err instanceof Error ? err.message : "Test request error.");
		} finally {
			setBusyAction(null);
		}
	};
	const handleTestAllProviders = async () => {
		const list = manager?.providers || [];
		if (list.length === 0 || testingAllProgress) return;
		onError(null);
		setBusyAction("test-all");
		setTestAllResults([]);
		let okCount = 0;
		let failCount = 0;
		const collected = [];
		try {
			for (let i = 0; i < list.length; i += 1) {
				const p = list[i];
				setTestingAllProgress(`${i + 1}/${list.length}: ${p.name}`);
				try {
					const res = await fetch(apiUrl(`/api/admin/api-manager/providers/${encodeURIComponent(p.id)}/test`), {
						method: "POST",
						cache: "no-store",
						headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
						credentials: "include",
						body: JSON.stringify({})
					});
					const parsed = await readJsonSafe(res);
					if (parsed.data?.manager) setManager(parsed.data.manager);
					const t = parsed.data?.test;
					const ok = Boolean(t?.ok);
					if (ok) okCount += 1;
					else failCount += 1;
					collected.push({
						id: p.id,
						name: p.name,
						ok,
						httpStatus: typeof t?.httpStatus === "number" ? t.httpStatus : res.status || null,
						latencyMs: typeof t?.latencyMs === "number" ? t.latencyMs : null,
						message: t?.message || parsed.data?.error || parsed.error || (ok ? "OK" : "Test failed")
					});
					setTestAllResults([...collected]);
				} catch (err) {
					failCount += 1;
					collected.push({
						id: p.id,
						name: p.name,
						ok: false,
						httpStatus: null,
						latencyMs: null,
						message: err instanceof Error ? err.message : "Network error"
					});
					setTestAllResults([...collected]);
				}
			}
			onNotice(`اكتمل اختبار جميع المزودين: ${okCount} يعمل فعلياً · ${failCount} يحتاج مراجعة أو مفتاح API.`);
		} finally {
			setTestingAllProgress(null);
			setBusyAction(null);
		}
	};
	const handleActivateProvider = async (p) => {
		onError(null);
		setBusyAction(`activate:${p.id}`);
		try {
			const res = await fetch(apiUrl(`/api/admin/api-manager/providers/${encodeURIComponent(p.id)}/activate`), {
				method: "POST",
				cache: "no-store",
				headers: getAuthHeaders(authToken),
				credentials: "include"
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !parsed.data?.manager) {
				onError(parsed.error || "تعذّر تفعيل المزود.");
				return;
			}
			setManager(parsed.data.manager);
			onProviderChanged();
			onNotice(`تم التبديل الفوري إلى المزود الأساسي: ${p.name}.`);
		} catch (err) {
			onError(err instanceof Error ? err.message : "تعذّر الاتصال بالخادم لتفعيل المزود.");
		} finally {
			setBusyAction(null);
		}
	};
	const handleToggleStatus = async (p) => {
		const nextStatus = p.status === "active" ? "disabled" : "active";
		onError(null);
		setBusyAction(`status:${p.id}`);
		try {
			const res = await fetch(apiUrl(`/api/admin/api-manager/providers/${encodeURIComponent(p.id)}/status`), {
				method: "POST",
				cache: "no-store",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				credentials: "include",
				body: JSON.stringify({ status: nextStatus })
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !parsed.data?.manager) {
				onError(parsed.error || "تعذّر تحديث حالة المزود.");
				return;
			}
			setManager(parsed.data.manager);
			onProviderChanged();
			onNotice(nextStatus === "disabled" ? `تم تعطيل المزود ${p.name}.` : `تم تمكين المزود ${p.name}.`);
		} catch (err) {
			onError(err instanceof Error ? err.message : "تعذّر الاتصال بالخادم لتحديث الحالة.");
		} finally {
			setBusyAction(null);
		}
	};
	const handleDeleteProvider = async (id, name) => {
		reportError(null);
		setDeleteModalError(null);
		setBusyAction(`delete:${id}`);
		try {
			const res = await fetch(apiUrl(`/api/admin/api-manager/providers/${encodeURIComponent(id)}`), {
				method: "DELETE",
				cache: "no-store",
				headers: getAuthHeaders(authToken),
				credentials: "include"
			});
			const parsed = await readJsonSafe(res);
			if (!res.ok || !parsed.ok || !parsed.data?.manager) {
				const msg = parsed.data?.error || parsed.error || `تعذّر حذف المزود ${name} (HTTP ${res.status}).`;
				setDeleteModalError(msg);
				reportError(msg);
				return;
			}
			setConfirmDeleteTarget(null);
			setDeleteModalError(null);
			setManager(parsed.data.manager);
			onProviderChanged();
			reportNotice(parsed.data.clearedFallback ? `تم حذف المزود الاحتياطي (${name}) من قاعدة البيانات بنجاح وتم تفريغ خانة الاحتياطي تلقائياً.` : `تم حذف المزود (${name}) من قاعدة البيانات بنجاح.`);
		} catch (err) {
			const msg = err instanceof Error ? err.message : "تعذّر الاتصال بالخادم لحذف المزود.";
			setDeleteModalError(msg);
			reportError(msg);
		} finally {
			setBusyAction(null);
		}
	};
	const handleDuplicateProvider = async (prov) => {
		reportError(null);
		setBusyAction(`duplicate:${prov.id}`);
		try {
			const res = await fetch(apiUrl(`/api/admin/api-manager/providers/${encodeURIComponent(prov.id)}/duplicate`), {
				method: "POST",
				cache: "no-store",
				headers: getAuthHeaders(authToken),
				credentials: "include"
			});
			const parsed = await readJsonSafe(res);
			if (!res.ok || !parsed.ok || !parsed.data?.manager) {
				reportError(parsed.data?.error || parsed.error || `تعذّر نسخ المزود ${prov.name}.`);
				return;
			}
			setManager(parsed.data.manager);
			onProviderChanged();
			reportNotice(`تم إنشاء نسخة معطّلة من المزود (${prov.name}) باسم (${parsed.data.provider?.name || "Copy"}).`);
		} catch (err) {
			reportError(err instanceof Error ? err.message : "تعذّر الاتصال بالخادم لنسخ المزود.");
		} finally {
			setBusyAction(null);
		}
	};
	const handleRunAggregateTest = async () => {
		setAggregateOpen(true);
		setAggregateBusy(true);
		setAggregateError(null);
		try {
			const cleanUid = (accountTestUid || "338277714").replace(/\D/g, "").slice(0, 12);
			const res = await fetch(apiUrl("/api/admin/api-manager/aggregate-test"), {
				method: "POST",
				cache: "no-store",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				credentials: "include",
				body: JSON.stringify({
					uid: cleanUid.length >= 6 ? cleanUid : "338277714",
					region: accountTestRegion || "AUTO"
				})
			});
			const parsed = await readJsonSafe(res);
			if (!res.ok || !parsed.ok || !parsed.data) {
				setAggregateError(parsed.data?.error || parsed.error || "تعذّر تنفيذ اختبار التجميع.");
				setAggregateResult(null);
				return;
			}
			setAggregateResult(parsed.data);
		} catch (err) {
			setAggregateError(err instanceof Error ? err.message : "تعذّر الاتصال بالخادم لاختبار التجميع.");
		} finally {
			setAggregateBusy(false);
		}
	};
	const handleSetFallback = async (fallbackProviderId) => {
		onError(null);
		setBusyAction("fallback");
		try {
			const res = await fetch(apiUrl("/api/admin/api-manager/fallback"), {
				method: "PUT",
				cache: "no-store",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				credentials: "include",
				body: JSON.stringify({ fallbackProviderId })
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !parsed.data?.manager) {
				onError(parsed.error || "تعذّر تعيين المزود الاحتياطي.");
				return;
			}
			setManager(parsed.data.manager);
			onProviderChanged();
			onNotice(fallbackProviderId ? "تم تعيين المزود الاحتياطي (Fallback) التلقائي بنجاح." : "تم إلغاء المزود الاحتياطي.");
		} catch (err) {
			onError(err instanceof Error ? err.message : "تعذّر الاتصال بالخادم لتعيين الاحتياطي.");
		} finally {
			setBusyAction(null);
		}
	};
	const handleResetDefault = async () => {
		setConfirmResetDefault(false);
		setBusyAction("reset");
		onError(null);
		try {
			const res = await fetch(apiUrl("/api/admin/provider/reset"), {
				method: "POST",
				cache: "no-store",
				headers: getAuthHeaders(authToken),
				credentials: "include"
			});
			if (!res.ok) {
				onError((await readJsonSafe(res)).error || "تعذّر إعادة تعيين المزودات.");
				return;
			}
			await loadManager();
			onProviderChanged();
			onNotice("تمت إعادة تعيين نظام المزودات إلى الإعداد الافتراضي بنجاح.");
		} catch (err) {
			onError(err instanceof Error ? err.message : "تعذّر الاتصال بالخادم لإعادة التعيين.");
		} finally {
			setBusyAction(null);
		}
	};
	const handleMovePriority = async (providerId, direction) => {
		if (!manager) return;
		const list = [...manager.providers];
		const idx = list.findIndex((p) => p.id === providerId);
		if (idx === -1) return;
		const swapIdx = direction === "up" ? idx - 1 : idx + 1;
		if (swapIdx < 0 || swapIdx >= list.length) return;
		const temp = list[idx];
		list[idx] = list[swapIdx];
		list[swapIdx] = temp;
		const orderedIds = list.map((p) => p.id);
		onError(null);
		setBusyAction(`priority:${providerId}`);
		try {
			const res = await fetch(apiUrl("/api/admin/api-manager/priority"), {
				method: "PUT",
				cache: "no-store",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				credentials: "include",
				body: JSON.stringify({ orderedIds })
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !parsed.data?.manager) {
				onError(parsed.error || "تعذّر تحديث ترتيب أولويات المزودين.");
				return;
			}
			setManager(parsed.data.manager);
			onNotice("تم تحديث ترتيب أولوية المزودين بنجاح.");
		} finally {
			setBusyAction(null);
		}
	};
	const handleResetCircuit = async (p) => {
		onError(null);
		setBusyAction(`circuit:${p.id}`);
		try {
			const res = await fetch(apiUrl(`/api/admin/api-manager/providers/${encodeURIComponent(p.id)}/reset-circuit`), {
				method: "POST",
				cache: "no-store",
				headers: getAuthHeaders(authToken),
				credentials: "include"
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !parsed.data?.manager) {
				onError(parsed.error || "تعذّر إعادة ضبط حماية المزود.");
				return;
			}
			setManager(parsed.data.manager);
			onNotice(`تم إعادة ضبط حالة الاتصال المؤقتة للمزود (${p.name}).`);
		} finally {
			setBusyAction(null);
		}
	};
	const handleToggleResolveFailure = async (entry) => {
		onError(null);
		setResolvingFailureId(entry.id);
		try {
			const nextResolved = !entry.resolved;
			const res = await fetch(apiUrl(`/api/admin/api-manager/failures/${encodeURIComponent(entry.id)}/resolve`), {
				method: "PATCH",
				cache: "no-store",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				credentials: "include",
				body: JSON.stringify({ resolved: nextResolved })
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !parsed.data?.entry) {
				onError(parsed.error || "تعذّر تحديث حالة الخطأ.");
				return;
			}
			setFailureLogs((prev) => prev.map((item) => item.id === entry.id ? parsed.data.entry : item));
			if (parsed.data.manager) setManager(parsed.data.manager);
			onNotice(nextResolved ? "تم تعليم السجل كـ (تم الحل)." : "تمت إعادة فتح سجل الخطأ.");
		} finally {
			setResolvingFailureId(null);
		}
	};
	const handleClearFailureLogs = async () => {
		onError(null);
		setBusyAction("clear-failures");
		try {
			const res = await fetch(apiUrl("/api/admin/api-manager/failures"), {
				method: "DELETE",
				cache: "no-store",
				headers: getAuthHeaders(authToken),
				credentials: "include"
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !parsed.data?.manager) {
				onError(parsed.error || "تعذّر مسح سجلات الأخطاء.");
				return;
			}
			setManager(parsed.data.manager);
			setFailureLogs([]);
			setFailureNextCursor(null);
			setFailureHasMore(false);
			setFailureTotal(0);
			onNotice("تم مسح سجلات أخطاء المزودين بنجاح.");
		} finally {
			setBusyAction(null);
		}
	};
	const supplementaryNexff = manager?.supplementaryNexff || null;
	const handleSaveNexffConfig = async (e) => {
		e.preventDefault();
		onError(null);
		setBusyAction("nexff-save");
		try {
			const res = await fetch(apiUrl("/api/admin/api-manager/nexff"), {
				method: "PUT",
				cache: "no-store",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				credentials: "include",
				body: JSON.stringify({
					baseUrl: nexffDraft.baseUrl.trim(),
					endpoint: nexffDraft.endpoint.trim(),
					bannerEndpoint: nexffDraft.bannerEndpoint.trim(),
					healthEndpoint: nexffDraft.healthEndpoint.trim(),
					timeoutMs: Math.min(2e4, Math.max(1500, Number(nexffDraft.timeoutMs) || 5500)),
					cacheTtlSeconds: Math.min(3600, Math.max(0, Number(nexffDraft.cacheTtlSeconds) || 0))
				})
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !parsed.data?.manager) {
				onError(parsed.error || "تعذّر حفظ إعدادات NexFF الإضافية.");
				return;
			}
			setManager(parsed.data.manager);
			onProviderChanged();
			onNotice("تم حفظ إعدادات مزود NexFF الإضافي بنجاح.");
		} finally {
			setBusyAction(null);
		}
	};
	const handleToggleNexffStatus = async (enabled) => {
		onError(null);
		setBusyAction("nexff-status");
		try {
			const res = await fetch(apiUrl("/api/admin/api-manager/nexff/status"), {
				method: "POST",
				cache: "no-store",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				credentials: "include",
				body: JSON.stringify({ enabled })
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !parsed.data?.manager) {
				onError(parsed.error || "تعذّر تغيير حالة NexFF.");
				return;
			}
			setManager(parsed.data.manager);
			onProviderChanged();
			onNotice(enabled ? "تم تفعيل الإثراء الاختياري عبر NexFF." : "تم تعطيل NexFF — لن يتم إرسال أي طلبات إليه.");
		} finally {
			setBusyAction(null);
		}
	};
	const handleTestNexff = async () => {
		onError(null);
		setBusyAction("nexff-test");
		try {
			const res = await fetch(apiUrl("/api/admin/api-manager/nexff/test"), {
				method: "POST",
				cache: "no-store",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				credentials: "include",
				body: JSON.stringify({
					testUid: /^\d{6,12}$/.test(nexffTestUid.trim()) ? nexffTestUid.trim() : void 0,
					region: nexffTestRegion
				})
			});
			const parsed = await readJsonSafe(res);
			if (parsed.data?.manager) setManager(parsed.data.manager);
			if (parsed.data?.test) {
				setDiagProviderName("NexFF Supplementary");
				setDiagResult(parsed.data.test);
				if (parsed.data.test.ok) onNotice(`نجح اختبار الاتصال بمزود NexFF الإضافي (${parsed.data.test.latencyMs}ms).`);
				else onError(`فشل اختبار NexFF الإضافي: ${parsed.data.test.message}`);
			} else onError(parsed.error || "تعذّر اختبار NexFF.");
		} finally {
			setBusyAction(null);
		}
	};
	const handleRemoveNexff = async () => {
		setConfirmRemoveNexff(false);
		onError(null);
		setBusyAction("nexff-remove");
		try {
			const res = await fetch(apiUrl("/api/admin/api-manager/nexff"), {
				method: "DELETE",
				cache: "no-store",
				headers: getAuthHeaders(authToken),
				credentials: "include"
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !parsed.data?.manager) {
				onError(parsed.error || "تعذّر إزالة مزود NexFF.");
				return;
			}
			setManager(parsed.data.manager);
			onProviderChanged();
			onNotice("تمت إزالة مزود NexFF بالكامل دون التأثير على AuraFFX أو سجلات قاعدة البيانات.");
		} finally {
			setBusyAction(null);
		}
	};
	const handleReconnectNexff = async () => {
		onError(null);
		setBusyAction("nexff-reconnect");
		try {
			const res = await fetch(apiUrl("/api/admin/api-manager/nexff/reconnect"), {
				method: "POST",
				cache: "no-store",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				credentials: "include",
				body: JSON.stringify({
					baseUrl: nexffDraft.baseUrl.trim() || "https://nexff.vercel.app",
					enabled: true
				})
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !parsed.data?.manager) {
				onError(parsed.error || "تعذّر إعادة ربط NexFF.");
				return;
			}
			setManager(parsed.data.manager);
			onProviderChanged();
			onNotice("تمت إعادة ربط مزود NexFF الإضافي بنجاح.");
		} finally {
			setBusyAction(null);
		}
	};
	const supplementaryMv = manager?.supplementaryMobileVerso || null;
	const handleSaveMvConfig = async (e) => {
		e.preventDefault();
		onError(null);
		setBusyAction("mv-save");
		try {
			const res = await fetch(apiUrl("/api/admin/api-manager/mobileverso"), {
				method: "PUT",
				cache: "no-store",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				credentials: "include",
				body: JSON.stringify({
					baseUrl: mvDraft.baseUrl.trim(),
					playerPathTemplate: mvDraft.playerPathTemplate.trim(),
					timeoutMs: Math.min(2e4, Math.max(1500, Number(mvDraft.timeoutMs) || 6e3)),
					cacheTtlSeconds: Math.min(7200, Math.max(0, Number(mvDraft.cacheTtlSeconds) || 0))
				})
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !parsed.data?.manager) {
				onError(parsed.error || "تعذّر حفظ إعدادات MobileVerso.");
				return;
			}
			setManager(parsed.data.manager);
			onProviderChanged();
			onNotice("تم حفظ إعدادات مزود MobileVerso الإضافي بنجاح.");
		} finally {
			setBusyAction(null);
		}
	};
	const handleToggleMvStatus = async (enabled) => {
		onError(null);
		setBusyAction("mv-status");
		try {
			const res = await fetch(apiUrl("/api/admin/api-manager/mobileverso/status"), {
				method: "POST",
				cache: "no-store",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				credentials: "include",
				body: JSON.stringify({ enabled })
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !parsed.data?.manager) {
				onError(parsed.error || "تعذّر تغيير حالة MobileVerso.");
				return;
			}
			setManager(parsed.data.manager);
			onProviderChanged();
			onNotice(enabled ? "تم تفعيل مزود MobileVerso الإضافي." : "تم تعطيل MobileVerso — يظل AuraFFX يعمل بشكل مستقل.");
		} finally {
			setBusyAction(null);
		}
	};
	const handleTestMvLookup = async () => {
		onError(null);
		setBusyAction("mv-test");
		try {
			const res = await fetch(apiUrl("/api/admin/api-manager/mobileverso/test"), {
				method: "POST",
				cache: "no-store",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				credentials: "include",
				body: JSON.stringify({ testUid: /^\d{6,12}$/.test(mvTestUid.trim()) ? mvTestUid.trim() : void 0 })
			});
			const parsed = await readJsonSafe(res);
			if (parsed.data?.manager) setManager(parsed.data.manager);
			if (parsed.data?.test) {
				setDiagProviderName("MobileVerso Supplementary");
				setDiagResult(parsed.data.test);
				if (parsed.data.test.ok) onNotice(`نجح اختبار Lookup لمزود MobileVerso (${parsed.data.test.latencyMs}ms).`);
				else onError(`فشل اختبار MobileVerso: ${parsed.data.test.message}`);
			} else onError(parsed.error || "تعذّر اختبار MobileVerso.");
		} finally {
			setBusyAction(null);
		}
	};
	const handleTestMvImages = async () => {
		onError(null);
		setBusyAction("mv-img-test");
		try {
			const res = await fetch(apiUrl("/api/admin/api-manager/mobileverso/test-image"), {
				method: "POST",
				cache: "no-store",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				credentials: "include",
				body: JSON.stringify({ testUid: /^\d{6,12}$/.test(mvTestUid.trim()) ? mvTestUid.trim() : void 0 })
			});
			const parsed = await readJsonSafe(res);
			if (parsed.data?.manager) setManager(parsed.data.manager);
			if (parsed.data?.imageTest) {
				if (parsed.data.imageTest.ok) onNotice(parsed.data.imageTest.message);
				else onError(`اختبار صور MobileVerso: ${parsed.data.imageTest.message}`);
			} else onError(parsed.error || "تعذّر اختبار صور MobileVerso.");
		} finally {
			setBusyAction(null);
		}
	};
	const handleRemoveMv = async () => {
		setConfirmRemoveMv(false);
		onError(null);
		setBusyAction("mv-remove");
		try {
			const res = await fetch(apiUrl("/api/admin/api-manager/mobileverso"), {
				method: "DELETE",
				cache: "no-store",
				headers: getAuthHeaders(authToken),
				credentials: "include"
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !parsed.data?.manager) {
				onError(parsed.error || "تعذّر إزالة MobileVerso.");
				return;
			}
			setManager(parsed.data.manager);
			onProviderChanged();
			onNotice("تمت إزالة MobileVerso بالكامل دون التأثير على AuraFFX أو قاعدة البيانات.");
		} finally {
			setBusyAction(null);
		}
	};
	const handleReconnectMv = async () => {
		onError(null);
		setBusyAction("mv-reconnect");
		try {
			const res = await fetch(apiUrl("/api/admin/api-manager/mobileverso/reconnect"), {
				method: "POST",
				cache: "no-store",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				credentials: "include",
				body: JSON.stringify({
					baseUrl: mvDraft.baseUrl.trim() || "https://mobileverso.com.br",
					enabled: true
				})
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !parsed.data?.manager) {
				onError(parsed.error || "تعذّر إعادة ربط MobileVerso.");
				return;
			}
			setManager(parsed.data.manager);
			onProviderChanged();
			onNotice("تمت إعادة ربط مزود MobileVerso بنجاح.");
		} finally {
			setBusyAction(null);
		}
	};
	const handleRunAccountTest = async (e) => {
		e.preventDefault();
		const targetId = selectedTestProviderId || activeProvider?.id;
		if (!targetId) return;
		const cleanUid = accountTestUid.trim();
		if (!/^\d{6,12}$/.test(cleanUid)) {
			setAccountTestError("أدخل معرف Free Fire UID صحيح (6 إلى 12 رقماً).");
			return;
		}
		setAccountTestLoading(true);
		setAccountTestProfile(null);
		setAccountTestError(null);
		setAccountTestMeta(null);
		setBannerImgErr(false);
		try {
			const res = await fetch(apiUrl(`/api/admin/api-manager/providers/${encodeURIComponent(targetId)}/test-account`), {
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
				contentType: parsed.data?.contentType ?? "unknown",
				latencyMs: parsed.data?.latencyMs ?? 0
			});
			if (!parsed.ok || !parsed.data?.profile) {
				setAccountTestError(parsed.data?.error || parsed.error || "فشل اختبار فحص الحساب.");
				return;
			}
			setAccountTestProfile(parsed.data.profile);
			loadManager();
		} finally {
			setAccountTestLoading(false);
		}
	};
	const toggleRegionInDraft = (code) => {
		if (!editorDraft) return;
		const exists = editorDraft.supportedRegions.includes(code);
		if (exists && editorDraft.supportedRegions.length === 1) return;
		setEditorDraft({
			...editorDraft,
			supportedRegions: exists ? editorDraft.supportedRegions.filter((r) => r !== code) : [...editorDraft.supportedRegions, code]
		});
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-5 text-xs",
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
			manager && !manager.encryptionConfigured && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				role: "alert",
				className: "rounded-xl border border-amber-400/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-100 flex items-start gap-2.5",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldAlert, { className: "h-4 w-4 text-amber-300 shrink-0 mt-0.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "space-y-0.5",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "font-bold text-amber-200",
						children: "تنبيه أمان الإنتاج: متغير PROVIDER_ENCRYPTION_SECRET غير مضبوط"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
						className: "text-[11px] text-amber-100/90 leading-relaxed",
						children: [
							"يعتمد النظام حالياً على مفتاح جلسة مؤقت لتشفير مفاتيح API. في بيئات Serverless مثل Vercel قد لا تبقى المفاتيح المحفوظة في قاعدة البيانات صالحة بعد إعادة تشغيل السيرفر ما لم يتم ضبط ",
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
								className: "font-mono-tabular",
								children: "PROVIDER_ENCRYPTION_SECRET"
							}),
							" أو استخدام ",
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
								className: "font-mono-tabular",
								children: "env var"
							}),
							"."
						]
					})]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 font-mono-tabular",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl border border-white/10 bg-[#0E1326] p-4 space-y-1",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "text-[#94A3B8] flex items-center justify-between",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Active Primary Provider" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Zap, { className: "h-3.5 w-3.5 text-[#00E5FF]" })]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "font-bold text-sm text-[#F8FAFC] truncate",
								children: activeProvider?.name || "Loading..."
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[11px] text-[#E2E8F0] truncate",
								children: activeProvider ? `${activeProvider.httpMethod} ${activeProvider.baseUrl}${activeProvider.endpoint || ""}` : "—"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[10px] text-[#94A3B8] pt-0.5",
								children: activeProvider?.lastStatus === "ok" ? `Online · HTTP ${activeProvider.lastHttpStatus ?? 200} · ${activeProvider.lastLatencyMs ?? 0}ms` : activeProvider?.lastStatus === "error" ? `Error · HTTP ${activeProvider.lastHttpStatus ?? "ERR"}` : "Untested"
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl border border-white/10 bg-[#0E1326] p-4 space-y-1.5",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "text-[#94A3B8] flex items-center justify-between",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Automatic Fallback Provider" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Activity, { className: "h-3.5 w-3.5 text-[#E2E8F0]" })]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
								"aria-label": "Fallback Provider Selector",
								disabled: busyAction === "fallback",
								value: manager?.fallbackProviderId || "",
								onChange: (e) => void handleSetFallback(e.target.value || null),
								className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-1.5 text-xs text-[#F8FAFC]",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "",
									children: "None (No automatic failover)"
								}), eligibleFallbacks.map((p) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("option", {
									value: p.id,
									children: [
										p.name,
										" (",
										p.lastLatencyMs ?? "?",
										"ms)"
									]
								}, p.id))]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[10px] text-[#94A3B8]",
								children: fallbackProvider ? `Ready: ${fallbackProvider.name}` : eligibleFallbacks.length === 0 ? "Add & test a 2nd provider to enable failover." : "Failover triggers automatically on upstream outage."
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl border border-white/10 bg-[#0E1326] p-4 space-y-1",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "text-[#94A3B8] flex items-center justify-between",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Server-Side Key Vault" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, { className: "h-3.5 w-3.5 text-[#00E5FF]" })]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "font-bold text-[#F8FAFC]",
								children: "AES-256-GCM Encrypted"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[11px] text-[#00E5FF]",
								children: manager?.encryptionConfigured ? "PROVIDER_ENCRYPTION_SECRET Active" : "Session Key Fallback Active"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[10px] text-[#94A3B8]",
								children: "Secrets stay strictly on server · Never exposed to browser"
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl border border-white/10 bg-[#0E1326] p-4 space-y-1",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "text-[#94A3B8] flex items-center justify-between",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Registry & Traffic" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Server, { className: "h-3.5 w-3.5 text-[#94A3B8]" })]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "font-bold text-sm text-[#F8FAFC]",
								children: [manager?.providers.length ?? 0, " Providers Configured"]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "text-[11px]",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "text-[#00E5FF]",
										children: [activeProvider?.successCount ?? 0, " OK"]
									}),
									" · ",
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "text-red-400",
										children: [activeProvider?.failedCount ?? 0, " Failed"]
									}),
									" · ",
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "text-[#94A3B8]",
										children: [
											"Avg ",
											activeProvider?.avgLatencyMs ?? 0,
											"ms"
										]
									})
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[10px] text-[#94A3B8]",
								children: "Hot-swap active without Vercel redeploy"
							})
						]
					})
				]
			}),
			(() => {
				const list = manager?.providers || [];
				const workingCount = list.filter((p) => p.status === "active" && p.lastStatus === "ok").length;
				const downCount = list.filter((p) => p.status === "active" && (p.lastStatus === "error" || p.lastStatus === "degraded" || p.circuitState === "open")).length;
				const disabledCount = list.filter((p) => p.status === "disabled" || !p.enabled).length;
				const totalOk = list.reduce((acc, p) => acc + (p.successCount || 0), 0);
				const totalFail = list.reduce((acc, p) => acc + (p.failedCount || 0), 0);
				const overallRate = totalOk + totalFail > 0 ? Math.round(totalOk / (totalOk + totalFail) * 100) : 0;
				const latencySamples = list.map((p) => p.avgLatencyMs || 0).filter((v) => v > 0);
				const fleetAvgLatency = latencySamples.length > 0 ? Math.round(latencySamples.reduce((a, b) => a + b, 0) / latencySamples.length) : 0;
				const em = manager?.engineMetrics;
				return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "space-y-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs font-mono-tabular",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-xl border border-[#00FF87]/25 bg-[#0E1326] p-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-[10px] uppercase text-[#94A3B8]",
									children: "Working"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "mt-1 text-lg font-bold text-[#00FF87]",
									children: workingCount
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-xl border border-red-500/25 bg-[#0E1326] p-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-[10px] uppercase text-[#94A3B8]",
									children: "Down / Error"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "mt-1 text-lg font-bold text-red-400",
									children: downCount
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-xl border border-amber-400/25 bg-[#0E1326] p-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-[10px] uppercase text-[#94A3B8]",
									children: "Admin Disabled"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "mt-1 text-lg font-bold text-amber-300",
									children: disabledCount
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-xl border border-[#00E5FF]/25 bg-[#0E1326] p-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-[10px] uppercase text-[#94A3B8]",
									children: "Success Rate"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "mt-1 text-lg font-bold text-[#00E5FF]",
									children: [overallRate, "%"]
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-xl border border-white/10 bg-[#0E1326] p-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-[10px] uppercase text-[#94A3B8]",
									children: "Avg Latency"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "mt-1 text-lg font-bold text-[#F8FAFC]",
									children: [fleetAvgLatency, "ms"]
								})]
							})
						]
					}), em && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl border border-white/10 bg-[#0E1326] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-[11px] font-mono-tabular text-[#94A3B8]",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "font-bold text-[#00E5FF]",
							children: "KRYPTON Intelligent Engine"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap items-center gap-x-4 gap-y-1",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
									"Cache: ",
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
										className: "text-[#F8FAFC]",
										children: em.cacheEntries
									}),
									" entries (",
									em.cacheHits,
									" hits / ",
									em.cacheMisses,
									" misses)"
								] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: ["Dedup Coalesced: ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
									className: "text-[#F8FAFC]",
									children: em.dedupHits
								})] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: ["Auto Failovers: ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
									className: "text-amber-300",
									children: em.failoversTriggered
								})] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
									"Queue: ",
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
										className: "text-[#F8FAFC]",
										children: em.activeRequests
									}),
									" active · ",
									em.queuedRequests,
									" waiting (peak ",
									em.peakConcurrency,
									")"
								] })
							]
						})]
					})]
				});
			})(),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-xl border border-white/10 bg-[#0E1326] p-4 flex flex-wrap items-center justify-between gap-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
					className: "font-display text-sm font-bold text-[#F8FAFC]",
					children: "API Manager · Multi-Provider Switching & Health Control"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "mt-0.5 text-[11px] text-[#94A3B8]",
					children: "إدارة مزودي فحص Free Fire UID، تشفير المفاتيح في الخادم، اختبار الاتصال الحقيقي، والتبديل الفوري دون إعادة نشر."
				})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex flex-wrap items-center gap-2",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							disabled: Boolean(testingAllProgress) || loading || (manager?.providers || []).length === 0,
							onClick: () => void handleTestAllProviders(),
							className: "inline-flex items-center gap-1.5 rounded-xl border border-[#00FF87]/40 bg-[#00FF87]/12 px-3.5 py-2 font-bold text-[#00FF87] hover:bg-[#00FF87]/20 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0",
							children: [testingAllProgress ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3.5 w-3.5 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Activity, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: testingAllProgress ? testingAllProgress : "Test All Providers" })]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							disabled: aggregateBusy || loading || (manager?.providers || []).length === 0,
							onClick: () => void handleRunAggregateTest(),
							className: "inline-flex items-center gap-1.5 rounded-xl border border-[#00E5FF]/40 bg-[#00E5FF]/12 px-3.5 py-2 font-bold text-[#00E5FF] hover:bg-[#00E5FF]/20 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0",
							children: [aggregateBusy ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3.5 w-3.5 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Layers, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Aggregate Test" })]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => setEditorDraft(emptyDraft()),
							className: "inline-flex items-center gap-1.5 rounded-xl bg-[#00E5FF] px-3.5 py-2 font-bold text-[#080B16] hover:bg-[#38EEFF] cursor-pointer whitespace-nowrap shrink-0",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Add API Provider" })]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							disabled: loading,
							onClick: () => void loadManager(),
							className: "inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-[#F8FAFC] hover:bg-white/5 cursor-pointer whitespace-nowrap shrink-0",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: `h-3.5 w-3.5 ${loading ? "animate-spin" : ""}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Refresh" })]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => setConfirmResetDefault(true),
							className: "inline-flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-amber-200 hover:bg-amber-500/20 cursor-pointer whitespace-nowrap shrink-0",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RotateCcw, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Reset Default" })]
						})
					]
				})]
			}),
			aggregateOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-xl border border-[#00E5FF]/35 bg-[#0E1326] p-4 space-y-3",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap items-center justify-between gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Layers, { className: "h-4 w-4 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", {
								className: "font-display text-xs sm:text-sm font-bold text-[#F8FAFC]",
								children: "Multi-Provider Aggregate Test Result"
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => setAggregateOpen(false),
							className: "rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-[#94A3B8] hover:text-white cursor-pointer",
							children: "Close"
						})]
					}),
					aggregateBusy && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-2 text-xs text-[#94A3B8] py-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-4 w-4 animate-spin text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Querying all enabled region-compatible providers in parallel..." })]
					}),
					aggregateError && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "rounded-lg border border-red-400/35 bg-red-500/10 px-3 py-2 text-xs text-red-200",
						children: aggregateError
					}),
					aggregateResult && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "space-y-3 text-[11px]",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono-tabular",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "rounded-lg border border-white/10 bg-[#080B16] p-2.5",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[#94A3B8]",
											children: "Confidence"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "text-sm font-bold text-[#00E5FF]",
											children: [
												aggregateResult.meta.confidenceScore,
												"% (",
												aggregateResult.meta.confidenceLevel,
												")"
											]
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "rounded-lg border border-white/10 bg-[#080B16] p-2.5",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[#94A3B8]",
											children: "Succeeded"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "text-sm font-bold text-emerald-400",
											children: [
												aggregateResult.meta.providersSucceeded.length,
												" / ",
												aggregateResult.meta.providersAttempted
											]
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "rounded-lg border border-white/10 bg-[#080B16] p-2.5",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[#94A3B8]",
											children: "Failed"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-sm font-bold text-red-300",
											children: aggregateResult.meta.providersFailed.length
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "rounded-lg border border-white/10 bg-[#080B16] p-2.5",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[#94A3B8]",
											children: "Conflicts Resolved"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-sm font-bold text-amber-300",
											children: aggregateResult.meta.conflictsResolved.length
										})]
									})
								]
							}),
							aggregateResult.profile && Object.keys(aggregateResult.meta.fieldSources).length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-lg border border-white/10 bg-[#080B16] p-3 space-y-1.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "font-bold text-[#F8FAFC] mb-1",
									children: "Merged Fields & Source Attribution"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5",
									children: Object.entries(aggregateResult.meta.fieldSources).map(([field, src]) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center justify-between gap-2 rounded border border-white/10 bg-[#0E1326] px-2.5 py-1 font-mono-tabular",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-[#CBD5E1] truncate",
											children: field
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "rounded bg-[#00E5FF]/15 px-1.5 py-0.5 text-[10px] text-[#00E5FF] shrink-0",
											children: src.providerName
										})]
									}, field))
								})]
							}),
							aggregateResult.meta.conflictsResolved.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-lg border border-amber-400/25 bg-amber-500/10 p-3 space-y-1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "font-bold text-amber-200",
									children: "Resolved Field Conflicts"
								}), aggregateResult.meta.conflictsResolved.map((c, idx) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "text-[11px] font-mono-tabular text-amber-100/90 break-words",
									children: [
										c.field,
										": kept ",
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-white font-bold",
											children: String(c.chosenValue)
										}),
										" (",
										c.chosenProviderId,
										") — ",
										c.reason
									]
								}, `${c.field}-${idx}`))]
							})
						]
					})
				]
			}),
			testAllResults.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-xl border border-[#00E5FF]/25 bg-[#0E1326] p-4 space-y-2.5",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex flex-wrap items-center justify-between gap-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", {
						className: "font-display text-xs font-bold text-[#F8FAFC]",
						children: "Live Bulk Test Results (HTTP & Latency)"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => setTestAllResults([]),
						className: "rounded-lg border border-white/10 px-2 py-1 text-[10px] text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer",
						children: "Clear Results"
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "overflow-x-auto",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", {
						className: "w-full text-start border-collapse text-[11px] font-mono-tabular",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", {
							className: "border-b border-white/10 text-[#94A3B8]",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-1.5 pe-3 text-start",
									children: "Provider"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-1.5 px-2 text-start",
									children: "Result"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-1.5 px-2 text-start",
									children: "HTTP"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-1.5 px-2 text-start",
									children: "Latency"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-1.5 ps-2 text-start",
									children: "Details"
								})
							]
						}) }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", {
							className: "divide-y divide-white/5",
							children: testAllResults.map((r) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
									className: "py-1.5 pe-3 text-[#F8FAFC] font-sans font-semibold",
									children: r.name
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
									className: "py-1.5 px-2",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: `rounded px-1.5 py-0.5 font-bold ${r.ok ? "bg-[#00FF87]/15 text-[#00FF87]" : "bg-red-500/15 text-red-300"}`,
										children: r.ok ? "OK" : "FAIL"
									})
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
									className: "py-1.5 px-2 text-[#E2E8F0]",
									children: r.httpStatus ?? "ERR"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
									className: "py-1.5 px-2 text-[#00E5FF]",
									children: r.latencyMs != null ? `${r.latencyMs}ms` : "—"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
									className: "py-1.5 ps-2 text-[#94A3B8] break-words",
									children: r.message
								})
							] }, r.id))
						})]
					})
				})]
			}),
			confirmResetDefault && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-xl border border-amber-400/40 bg-amber-500/10 p-3.5 flex flex-wrap items-center justify-between gap-3 text-amber-100",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "هل تريد إعادة تعيين سجل المزودات بالكامل إلى الإعداد الافتراضي؟ سيتم استعادة جميع المزودات الافتراضية ويمكنك بعدها اختيار أي مزود أساسي أو احتياطي بحرية." }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex gap-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						disabled: busyAction === "reset",
						onClick: () => void handleResetDefault(),
						className: "rounded-lg bg-amber-400 px-3 py-1.5 font-bold text-[#080B16] cursor-pointer",
						children: "تأكيد إعادة التعيين"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => setConfirmResetDefault(false),
						className: "rounded-lg border border-white/10 px-3 py-1.5 text-[#F8FAFC] cursor-pointer",
						children: "إلغاء"
					})]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				"data-testid": "garena-official-status-card",
				className: "rounded-xl border border-amber-400/35 bg-amber-500/5 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "space-y-1",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap items-center gap-2",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldAlert, { className: "h-4 w-4 text-amber-300 shrink-0" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", {
								className: "font-display text-sm font-bold text-[#F8FAFC]",
								children: "Garena Official API Integration"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "rounded border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-200 font-mono-tabular",
								children: "OFFICIAL PUBLIC API UNAVAILABLE"
							})
						]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-xs text-[#CBD5E1] leading-relaxed",
						children: "غير متاح حالياً للعامة: لا توفر Garena واجهة REST API عامة رسمية للاستعلام عن ملفات لاعبي Free Fire عبر UID. يقتصر الوصول الرسمي على الشركاء المعتمدين فقط، ولن يتم اختراع مسارات غير موثّقة أو استخدام نقاط نهاية داخلية، ولا يمكن تعيينه كمزود أساسي."
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "shrink-0 self-start sm:self-center rounded-lg border border-white/10 bg-[#080B16] px-3 py-1.5 text-[11px] font-mono-tabular text-[#94A3B8]",
					children: "Primary Eligible: No"
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "space-y-4",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Layers, { className: "h-4 w-4 text-[#00E5FF]" }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", {
									className: "font-display text-sm font-bold text-[#F8FAFC]",
									children: "Supplementary Providers"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "text-[11px] font-mono-tabular text-[#94A3B8]",
									children: [
										"· Priority Order: 1. ",
										activeProvider?.name || "Primary Provider",
										" → 2. MobileVerso → 3. NexFF"
									]
								})
							]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "text-[11px] text-[#94A3B8]",
							children: "فشل أي مزوّد إضافي لا يؤثر إطلاقاً على المزوّد الأساسي النشط"
						})]
					}),
					supplementaryMv && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						"data-testid": "mobileverso-supplementary-panel",
						className: "rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-4",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-white/10 pb-3.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "space-y-1",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex flex-wrap items-center gap-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h5", {
											className: "font-display text-sm font-bold text-[#F8FAFC]",
											children: supplementaryMv.name
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-[11px] font-mono-tabular text-[#00E5FF]",
											children: "· Priority 2 (Profile · Images · BR/CS Stats)"
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: "text-[11px] text-[#94A3B8]",
										children: "مصدر تكميلي اختياري مستقل لصور العناصر والإحصائيات الإضافية مع احترام سياسة الوصول وعدم تجاوز Cloudflare 403 أو حدود الطلبات."
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "flex flex-wrap items-center gap-2 shrink-0",
									children: !supplementaryMv.installed ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										disabled: busyAction === "mv-reconnect",
										onClick: () => void handleReconnectMv(),
										className: "inline-flex items-center gap-1.5 rounded-lg bg-[#00E5FF] px-3.5 py-2 font-bold text-[#080B16] hover:bg-[#38EEFF] disabled:opacity-60 cursor-pointer whitespace-nowrap",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link2, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: busyAction === "mv-reconnect" ? "Reconnecting..." : "Reconnect MobileVerso" })]
									}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											disabled: busyAction === "mv-status",
											onClick: () => void handleToggleMvStatus(!supplementaryMv.enabled),
											className: `inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-semibold cursor-pointer whitespace-nowrap ${supplementaryMv.enabled ? "border-[#00E5FF]/50 bg-[#00E5FF]/15 text-[#00E5FF]" : "border-white/10 bg-[#080B16] text-[#94A3B8]"}`,
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Power, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: supplementaryMv.enabled ? "Enabled" : "Disabled" })]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											disabled: busyAction === "mv-test",
											onClick: () => void handleTestMvLookup(),
											className: "inline-flex items-center gap-1.5 rounded-lg bg-[#E2E8F0] px-3 py-1.5 font-bold text-[#080B16] hover:bg-[#FFFDF9] disabled:opacity-60 cursor-pointer whitespace-nowrap",
											children: [busyAction === "mv-test" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3.5 w-3.5 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Activity, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Lookup Test" })]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											disabled: busyAction === "mv-img-test",
											onClick: () => void handleTestMvImages(),
											className: "inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#080B16] px-3 py-1.5 font-semibold text-[#F8FAFC] hover:border-[#00E5FF]/50 disabled:opacity-60 cursor-pointer whitespace-nowrap",
											children: [busyAction === "mv-img-test" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3.5 w-3.5 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Image, { className: "h-3.5 w-3.5 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Image Test" })]
										}),
										confirmRemoveMv ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "inline-flex items-center gap-1.5",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												disabled: busyAction === "mv-remove",
												onClick: () => void handleRemoveMv(),
												className: "rounded-lg bg-red-500 px-3 py-1.5 font-bold text-white cursor-pointer whitespace-nowrap",
												children: "Confirm Remove"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												onClick: () => setConfirmRemoveMv(false),
												className: "rounded-lg border border-white/10 px-2.5 py-1.5 text-[#94A3B8] cursor-pointer",
												children: "Cancel"
											})]
										}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											onClick: () => setConfirmRemoveMv(true),
											className: "inline-flex items-center gap-1.5 rounded-lg border border-red-400/35 px-3 py-1.5 text-red-300 hover:bg-red-500/10 cursor-pointer whitespace-nowrap",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Remove" })]
										})
									] })
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 font-mono-tabular text-[11px]",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "rounded-lg border border-white/10 bg-[#080B16] p-3",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[#94A3B8]",
											children: "Health / Policy Status"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: `mt-1 font-bold ${!supplementaryMv.installed ? "text-[#94A3B8]" : !supplementaryMv.enabled ? "text-amber-300" : supplementaryMv.lastStatus === "ok" ? "text-emerald-400" : supplementaryMv.accessPolicyStatus === "blocked_cloudflare_403" ? "text-amber-300" : supplementaryMv.lastStatus === "error" ? "text-red-400" : "text-[#E2E8F0]"}`,
											children: !supplementaryMv.installed ? "Removed" : !supplementaryMv.enabled ? "Disabled" : supplementaryMv.lastStatus === "ok" ? `Online · HTTP ${supplementaryMv.lastHttpStatus ?? 200}` : supplementaryMv.accessPolicyStatus === "blocked_cloudflare_403" ? "Blocked (Cloudflare 403)" : supplementaryMv.lastStatus === "error" ? `Error · HTTP ${supplementaryMv.lastHttpStatus ?? "ERR"}` : "Untested"
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "rounded-lg border border-white/10 bg-[#080B16] p-3",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[#94A3B8]",
											children: "Response Time"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "mt-1 font-bold text-[#F8FAFC]",
											children: [
												"Last: ",
												supplementaryMv.lastLatencyMs ?? "—",
												"ms · Avg: ",
												supplementaryMv.avgLatencyMs,
												"ms"
											]
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "rounded-lg border border-white/10 bg-[#080B16] p-3",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[#94A3B8]",
											children: "Last Success / Sync"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "mt-1 font-bold text-[#00E5FF] truncate",
											children: supplementaryMv.lastSyncAt ? supplementaryMv.lastSyncAt.slice(0, 19).replace("T", " ") : supplementaryMv.lastSuccessAt ? supplementaryMv.lastSuccessAt.slice(0, 19).replace("T", " ") : "Never"
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "rounded-lg border border-white/10 bg-[#080B16] p-3",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[#94A3B8]",
											children: "Checks & Errors"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "mt-1 font-bold",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "text-emerald-400",
													children: [supplementaryMv.successCount, " OK"]
												}),
												" · ",
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "text-red-400",
													children: [supplementaryMv.errorsTotal, " Err"]
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "text-[#94A3B8]",
													children: [
														" ",
														"· Img: ",
														supplementaryMv.lastImageOk === true ? "OK" : supplementaryMv.lastImageOk === false ? "Fail" : "—"
													]
												})
											]
										})]
									})
								]
							}),
							supplementaryMv.lastError && supplementaryMv.installed && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-[11px] font-mono-tabular text-amber-100 break-words",
								children: ["Last MobileVerso Error (Non-blocking — AuraFFX unaffected): ", supplementaryMv.lastError]
							}),
							supplementaryMv.installed ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
								onSubmit: (e) => void handleSaveMvConfig(e),
								className: "space-y-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "lg:col-span-2",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
												className: "block text-[10px] text-[#94A3B8] mb-1",
												children: "Base URL (HTTPS)"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
												type: "url",
												required: true,
												value: mvDraft.baseUrl,
												onChange: (e) => setMvDraft({
													...mvDraft,
													baseUrl: e.target.value
												}),
												className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-1.5 font-mono-tabular text-[#E2E8F0]"
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
											className: "block text-[10px] text-[#94A3B8] mb-1",
											children: "Player Path Template"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											type: "text",
											required: true,
											value: mvDraft.playerPathTemplate,
											onChange: (e) => setMvDraft({
												...mvDraft,
												playerPathTemplate: e.target.value
											}),
											className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-1.5 font-mono-tabular text-[#F8FAFC]"
										})] }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
											className: "block text-[10px] text-[#94A3B8] mb-1",
											children: "Timeout (ms)"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											type: "number",
											min: 1500,
											max: 2e4,
											value: mvDraft.timeoutMs,
											onChange: (e) => setMvDraft({
												...mvDraft,
												timeoutMs: Number(e.target.value) || 6e3
											}),
											className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-1.5 font-mono-tabular text-[#F8FAFC]"
										})] }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
											className: "block text-[10px] text-[#94A3B8] mb-1",
											children: "Cache Duration (sec)"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											type: "number",
											min: 0,
											max: 7200,
											value: mvDraft.cacheTtlSeconds,
											onChange: (e) => setMvDraft({
												...mvDraft,
												cacheTtlSeconds: Number(e.target.value) || 0
											}),
											className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-1.5 font-mono-tabular text-[#F8FAFC]"
										})] })
									]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex flex-wrap items-center justify-between gap-2.5",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center gap-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-[11px] text-[#94A3B8]",
											children: "Test UID:"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											type: "text",
											value: mvTestUid,
											onChange: (e) => setMvTestUid(e.target.value.replace(/\D/g, "").slice(0, 12)),
											placeholder: "3969086595",
											className: "w-32 rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-1 font-mono-tabular text-[11px] text-[#F8FAFC]"
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "submit",
										disabled: busyAction === "mv-save",
										className: "rounded-lg bg-[#00E5FF] px-4 py-1.5 font-bold text-[#080B16] hover:bg-[#38EEFF] disabled:opacity-60 cursor-pointer",
										children: busyAction === "mv-save" ? "Saving..." : "Save MobileVerso"
									})]
								})]
							}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-lg border border-white/10 bg-[#080B16] p-3 text-[11px] text-[#94A3B8]",
								children: [
									"تمت إزالة مزود MobileVerso بالكامل. يستمر فحص الحسابات عبر",
									" ",
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
										className: "text-[#F8FAFC]",
										children: activeProvider?.name || "AuraFFX"
									}),
									" دون أي فقدان للبيانات."
								]
							})
						]
					}),
					supplementaryNexff && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						"data-testid": "nexff-supplementary-panel",
						className: "rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-4",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-white/10 pb-3.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "space-y-1",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex flex-wrap items-center gap-2.5",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h5", {
											className: "font-display text-sm font-bold text-[#F8FAFC]",
											children: supplementaryNexff.name
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-[11px] font-mono-tabular text-[#94A3B8]",
											children: "· Priority 3 (Optional · Never Primary)"
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
										className: "text-[11px] text-[#94A3B8]",
										children: [
											"يعمل بالتكامل مع ",
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
												className: "text-[#F8FAFC]",
												children: activeProvider?.name || "AuraFFX"
											}),
											" لإثراء أسماء الأزياء والأسلحة والأيقونات الموثقة عند نقصها فقط. حالة Health OK لا تُعدّ دليلاً على نجاح Lookup."
										]
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "flex flex-wrap items-center gap-2 shrink-0",
									children: !supplementaryNexff.installed ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										disabled: busyAction === "nexff-reconnect",
										onClick: () => void handleReconnectNexff(),
										className: "inline-flex items-center gap-1.5 rounded-lg bg-[#00E5FF] px-3.5 py-2 font-bold text-[#080B16] hover:bg-[#38EEFF] disabled:opacity-60 cursor-pointer whitespace-nowrap",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Link2, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: busyAction === "nexff-reconnect" ? "Reconnecting..." : "Reconnect NexFF" })]
									}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											disabled: busyAction === "nexff-status",
											onClick: () => void handleToggleNexffStatus(!supplementaryNexff.enabled),
											className: `inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-semibold cursor-pointer whitespace-nowrap ${supplementaryNexff.enabled ? "border-[#00E5FF]/50 bg-[#00E5FF]/15 text-[#00E5FF]" : "border-white/10 bg-[#080B16] text-[#94A3B8]"}`,
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Power, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: supplementaryNexff.enabled ? "Enabled (Active)" : "Disabled" })]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											disabled: busyAction === "nexff-test",
											onClick: () => void handleTestNexff(),
											className: "inline-flex items-center gap-1.5 rounded-lg bg-[#E2E8F0] px-3 py-1.5 font-bold text-[#080B16] hover:bg-[#FFFDF9] disabled:opacity-60 cursor-pointer whitespace-nowrap",
											children: [busyAction === "nexff-test" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3.5 w-3.5 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Activity, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Lookup Test" })]
										}),
										confirmRemoveNexff ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "inline-flex items-center gap-1.5",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												disabled: busyAction === "nexff-remove",
												onClick: () => void handleRemoveNexff(),
												className: "rounded-lg bg-red-500 px-3 py-1.5 font-bold text-white cursor-pointer whitespace-nowrap",
												children: "Confirm Remove"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												onClick: () => setConfirmRemoveNexff(false),
												className: "rounded-lg border border-white/10 px-2.5 py-1.5 text-[#94A3B8] cursor-pointer",
												children: "Cancel"
											})]
										}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											onClick: () => setConfirmRemoveNexff(true),
											className: "inline-flex items-center gap-1.5 rounded-lg border border-red-400/35 px-3 py-1.5 text-red-300 hover:bg-red-500/10 cursor-pointer whitespace-nowrap",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Remove Provider" })]
										})
									] })
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 font-mono-tabular text-[11px]",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "rounded-lg border border-white/10 bg-[#080B16] p-3",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[#94A3B8]",
											children: "Health vs Lookup"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "mt-1 space-y-0.5 font-bold",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: supplementaryNexff.healthStatus === "ok" ? "text-emerald-400" : supplementaryNexff.healthStatus === "error" ? "text-red-400" : "text-[#94A3B8]",
												children: ["Health: ", supplementaryNexff.healthStatus || "untested"]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: supplementaryNexff.lookupStatus === "ok" ? "text-emerald-400" : supplementaryNexff.lookupStatus === "timeout" ? "text-amber-300" : supplementaryNexff.lookupStatus === "error" ? "text-red-400" : "text-[#94A3B8]",
												children: [
													"Lookup:",
													" ",
													supplementaryNexff.lookupStatus === "timeout" ? "Timeout (504)" : supplementaryNexff.lookupStatus || "untested"
												]
											})]
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "rounded-lg border border-white/10 bg-[#080B16] p-3",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "text-[#94A3B8]",
												children: "Response Time & Cooldown"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "mt-1 font-bold text-[#F8FAFC]",
												children: [
													"Last: ",
													supplementaryNexff.lastLatencyMs ?? "—",
													"ms · Avg: ",
													supplementaryNexff.avgLatencyMs,
													"ms"
												]
											}),
											supplementaryNexff.cooldownUntil && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "mt-0.5 text-[10px] text-amber-300",
												children: [
													"Cooldown active until ",
													supplementaryNexff.cooldownUntil.slice(11, 19),
													" UTC"
												]
											})
										]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "rounded-lg border border-white/10 bg-[#080B16] p-3",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[#94A3B8]",
											children: "Last Success / Sync"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "mt-1 font-bold text-[#00E5FF] truncate",
											children: supplementaryNexff.lastSuccessAt ? supplementaryNexff.lastSuccessAt.slice(0, 19).replace("T", " ") : "Never"
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "rounded-lg border border-white/10 bg-[#080B16] p-3",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[#94A3B8]",
											children: "Error Statistics"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "mt-1 font-bold",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "text-emerald-400",
													children: [supplementaryNexff.successCount, " OK"]
												}),
												" · ",
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "text-red-400",
													children: [supplementaryNexff.errorsTotal, " Errors"]
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "text-[#94A3B8]",
													children: [
														" (",
														supplementaryNexff.requestsTotal,
														" Total)"
													]
												})
											]
										})]
									})
								]
							}),
							supplementaryNexff.lastError && supplementaryNexff.installed && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-[11px] font-mono-tabular text-red-200 break-words",
								children: ["Last NexFF Diagnostic (Non-blocking — AuraFFX unaffected): ", supplementaryNexff.lastError]
							}),
							supplementaryNexff.installed ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
								onSubmit: (e) => void handleSaveNexffConfig(e),
								className: "space-y-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "lg:col-span-2",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
												className: "block text-[10px] text-[#94A3B8] mb-1",
												children: "NexFF Base URL (HTTPS)"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
												type: "url",
												required: true,
												value: nexffDraft.baseUrl,
												onChange: (e) => setNexffDraft({
													...nexffDraft,
													baseUrl: e.target.value
												}),
												className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-1.5 font-mono-tabular text-[#E2E8F0]"
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
											className: "block text-[10px] text-[#94A3B8] mb-1",
											children: "Items Endpoint"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											type: "text",
											required: true,
											value: nexffDraft.endpoint,
											onChange: (e) => setNexffDraft({
												...nexffDraft,
												endpoint: e.target.value
											}),
											className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-1.5 font-mono-tabular text-[#F8FAFC]"
										})] }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
											className: "block text-[10px] text-[#94A3B8] mb-1",
											children: "Banner Endpoint"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											type: "text",
											value: nexffDraft.bannerEndpoint,
											onChange: (e) => setNexffDraft({
												...nexffDraft,
												bannerEndpoint: e.target.value
											}),
											className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-1.5 font-mono-tabular text-[#F8FAFC]"
										})] }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
											className: "block text-[10px] text-[#94A3B8] mb-1",
											children: "Timeout (ms)"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											type: "number",
											min: 1500,
											max: 2e4,
											value: nexffDraft.timeoutMs,
											onChange: (e) => setNexffDraft({
												...nexffDraft,
												timeoutMs: Number(e.target.value) || 5500
											}),
											className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-1.5 font-mono-tabular text-[#F8FAFC]"
										})] }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
											className: "block text-[10px] text-[#94A3B8] mb-1",
											children: "Cache TTL (sec)"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											type: "number",
											min: 0,
											max: 3600,
											value: nexffDraft.cacheTtlSeconds,
											onChange: (e) => setNexffDraft({
												...nexffDraft,
												cacheTtlSeconds: Number(e.target.value) || 0
											}),
											className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-1.5 font-mono-tabular text-[#F8FAFC]"
										})] })
									]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex flex-wrap items-center justify-between gap-2.5 pt-1",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex flex-wrap items-center gap-2",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "text-[11px] text-[#94A3B8]",
												children: "Test UID & Region:"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
												type: "text",
												value: nexffTestUid,
												onChange: (e) => setNexffTestUid(e.target.value.replace(/\D/g, "").slice(0, 12)),
												placeholder: "608823917",
												className: "w-28 rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-1 font-mono-tabular text-[11px] text-[#F8FAFC]"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
												value: nexffTestRegion,
												onChange: (e) => setNexffTestRegion(e.target.value),
												className: "rounded-lg border border-white/10 bg-[#080B16] px-2 py-1 text-[11px] text-[#F8FAFC]",
												children: REGION_OPTIONS.filter((r) => r.code !== "AUTO").map((r) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
													value: r.code,
													children: r.label
												}, r.code))
											})
										]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "submit",
										disabled: busyAction === "nexff-save",
										className: "rounded-lg bg-[#00E5FF] px-4 py-1.5 font-bold text-[#080B16] hover:bg-[#38EEFF] disabled:opacity-60 cursor-pointer",
										children: busyAction === "nexff-save" ? "Saving..." : "Save Configuration"
									})]
								})]
							}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-lg border border-white/10 bg-[#080B16] p-3 text-[11px] text-[#94A3B8]",
								children: [
									"تمت إزالة مزوّد NexFF الإضافي بالكامل. يستمر فحص حسابات Free Fire عبر",
									" ",
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
										className: "text-[#F8FAFC]",
										children: activeProvider?.name || "AuraFFX"
									}),
									" مع الحفاظ الكامل على جميع سجلات قاعدة البيانات."
								]
							})
						]
					})
				]
			}),
			diagResult && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: `rounded-xl border p-4 space-y-2 font-mono-tabular ${diagResult.ok ? "border-[#00E5FF]/40 bg-[#080B16] text-[#00E5FF]" : "border-red-400/40 bg-red-500/10 text-red-200"}`,
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap items-center justify-between gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2 font-bold",
							children: [diagResult.ok ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-4 w-4 text-[#00E5FF]" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleX, { className: "h-4 w-4 text-red-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
								diagProviderName || "Provider",
								" · ",
								diagResult.statusLabel
							] })]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap items-center gap-3 text-[11px]",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: ["HTTP: ", diagResult.httpStatus] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
									"Time: ",
									diagResult.latencyMs,
									"ms"
								] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: ["Content-Type: ", diagResult.contentType] })
							]
						})]
					}),
					diagResult.endpointTested && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "text-[11px] text-[#94A3B8] break-all",
						children: ["Endpoint Tested: ", diagResult.endpointTested]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "text-xs break-words",
						children: diagResult.message
					}),
					diagResult.diagnosticDetail && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "text-[11px] opacity-85 break-words",
						children: ["Diagnostics: ", diagResult.diagnosticDetail]
					}),
					diagResult.sampleMappedFields && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-lg border border-white/10 bg-[#0E1326] p-2.5 text-[11px] text-[#F8FAFC]",
						children: [
							"JSON Validation Passed · Mapped Sample:",
							" ",
							Object.entries(diagResult.sampleMappedFields).filter(([, v]) => v !== null && v !== void 0).map(([k, v]) => `${k}=${v}`).join(" · ")
						]
					}),
					diagResult.sanitizedResponsePreview && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "space-y-1",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "text-[10px] text-[#94A3B8]",
							children: "Sanitized Response Preview (Secrets Redacted)"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("pre", {
							className: "max-h-40 overflow-auto rounded-lg border border-white/10 bg-black/40 p-2.5 text-[10px] text-emerald-200 whitespace-pre-wrap break-all",
							children: typeof diagResult.sanitizedResponsePreview === "string" ? diagResult.sanitizedResponsePreview : JSON.stringify(diagResult.sanitizedResponsePreview, null, 2)
						})]
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ProviderDiscoverySection, {
				authToken,
				monitoring: manager?.monitoring,
				alerts: manager?.alerts,
				onManagerUpdated: (next) => {
					setManager(next);
					onProviderChanged();
				},
				onNotice,
				onError,
				onImportDiscovered: (discovered) => {
					setEditorDraft({
						id: null,
						name: "",
						baseUrl: discovered.baseUrl,
						endpoint: discovered.endpoint,
						apiKeyEnvVar: "",
						envKeyConfigured: false,
						httpMethod: discovered.httpMethod,
						authType: discovered.authType,
						authParamName: discovered.authParamName || "X-API-Key",
						headersJson: discovered.headersJson,
						uidParam: discovered.uidParam || "uid",
						regionParam: discovered.regionParam,
						extraParamsJson: discovered.extraParamsJson,
						responseMapping: {
							...DEFAULT_MAPPING_DRAFT,
							...discovered.mapping
						},
						timeoutMs: 8e3,
						cacheTtlSeconds: 300,
						rateLimitPerMinute: 30,
						supportedRegions: discovered.region === "AUTO" ? ["AUTO"] : [discovered.region, "AUTO"],
						status: "disabled",
						testUid: discovered.testUid || "1633864660"
					});
					onNotice("تم استيراد بيانات المزوّد المكتشف إلى نموذج الإنشاء. راجع الاسم واضغط حفظ.");
				}
			}),
			editorDraft && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
				onSubmit: (e) => void handleSaveDraft(e),
				className: "rounded-xl border border-[#E2E8F0]/40 bg-[#0E1326] p-5 space-y-5",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", {
							className: "font-display text-sm font-bold text-[#E2E8F0]",
							children: editorDraft.id ? `Edit API Provider: ${editorDraft.name}` : "Add New API Provider"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-[11px] text-[#94A3B8]",
							children: "يدعم طلبات HTTPS الخارجية مع حماية SSRF، تشفير AES-256-GCM للمفاتيح، وربط حقول JSON."
						})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => setEditorDraft(null),
							className: "rounded-lg border border-white/10 px-3 py-1.5 text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer",
							children: "Close"
						})]
					}),
					!editorDraft.id && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-lg border border-[#00E5FF]/25 bg-[#080B16] p-3 space-y-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap items-center justify-between gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "text-xs font-bold text-[#00E5FF]",
								children: "Quick Provider Setup (Auto-Configures Base URL & Endpoint)"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-[10px] text-[#94A3B8]",
								children: "اختر مزوداً معروفاً لملء الإعدادات تلقائياً"
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "flex flex-wrap gap-2",
							children: [
								{
									label: "AuraFFX (DevYasinX)",
									name: "AuraFFX (DevYasinX) FF API",
									baseUrl: "https://auraffxserverinfocheckerapi.onrender.com",
									endpoint: "/api/player",
									httpMethod: "GET",
									authType: "none",
									regionParam: "",
									regions: [
										"AUTO",
										"IND",
										"BD",
										"ME",
										"BR",
										"SG",
										"ID",
										"TH",
										"EU"
									]
								},
								{
									label: "NFTOKEN",
									name: "NFTOKEN API",
									baseUrl: "https://api2.nftoken.info",
									endpoint: "/player-info",
									httpMethod: "GET",
									authType: "none",
									regionParam: "region",
									regions: [
										"AUTO",
										"IND",
										"BD"
									]
								},
								{
									label: "mobileVerso",
									name: "mobileVerso",
									baseUrl: "https://mobileverso.com.br",
									endpoint: "/en/freefire/player/{uid}",
									httpMethod: "GET",
									authType: "none",
									regionParam: "",
									regions: [
										"AUTO",
										"BR",
										"ME",
										"IND",
										"EU",
										"SG",
										"ID",
										"TH"
									]
								},
								{
									label: "Supplementary (NexFF)",
									name: "Supplementary Provider",
									baseUrl: "https://nexff.vercel.app",
									endpoint: "/api/freefire/get",
									httpMethod: "GET",
									authType: "none",
									regionParam: "region",
									regions: [
										"AUTO",
										"ME",
										"IND",
										"BD",
										"BR",
										"SG",
										"ID",
										"TH",
										"EU"
									]
								}
							].map((preset) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setEditorDraft({
									...editorDraft,
									name: preset.name,
									baseUrl: preset.baseUrl,
									endpoint: preset.endpoint,
									httpMethod: preset.httpMethod,
									authType: preset.authType,
									regionParam: preset.regionParam,
									supportedRegions: preset.regions,
									timeoutMs: 8e3
								}),
								className: "rounded-lg border border-white/15 bg-[#0E1326] px-2.5 py-1.5 text-[11px] font-semibold text-[#F8FAFC] hover:border-[#00E5FF]/60 hover:text-[#00E5FF] cursor-pointer transition-colors",
								children: preset.label
							}, preset.label))
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[#94A3B8] mb-1",
								children: "Provider Name *"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								required: true,
								value: editorDraft.name,
								onChange: (e) => setEditorDraft({
									...editorDraft,
									name: e.target.value
								}),
								placeholder: "e.g. Primary FF Node",
								className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-[#F8FAFC]"
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[#94A3B8] mb-1",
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
								className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-[#E2E8F0]"
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[#94A3B8] mb-1",
								children: "API Endpoint *"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								required: true,
								value: editorDraft.endpoint,
								onChange: (e) => setEditorDraft({
									...editorDraft,
									endpoint: e.target.value
								}),
								placeholder: "/player-info",
								className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[#94A3B8] mb-1",
								children: "HTTP Method"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
								value: editorDraft.httpMethod,
								onChange: (e) => setEditorDraft({
									...editorDraft,
									httpMethod: e.target.value
								}),
								className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-[#F8FAFC]",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "GET",
									children: "GET"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "POST",
									children: "POST (JSON Body)"
								})]
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[#94A3B8] mb-1",
								children: "Authentication Type"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
								value: editorDraft.authType,
								onChange: (e) => {
									const nextAuth = e.target.value;
									setEditorDraft({
										...editorDraft,
										authType: nextAuth,
										authParamName: nextAuth === "query" ? editorDraft.authParamName || "apikey" : nextAuth === "header" ? editorDraft.authParamName || "X-API-Key" : editorDraft.authParamName
									});
								},
								className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-[#F8FAFC]",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "none",
										children: "None (Keyless)"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "bearer",
										children: "Bearer Token (Authorization Header)"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "header",
										children: "Custom Header (e.g. X-API-Key)"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "query",
										children: "Query Parameter (e.g. ?apikey=...)"
									})
								]
							})] }),
							(editorDraft.authType === "header" || editorDraft.authType === "query") && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[#94A3B8] mb-1",
								children: editorDraft.authType === "header" ? "Auth Header Name" : "Auth Query Param Name"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								value: editorDraft.authParamName,
								onChange: (e) => setEditorDraft({
									...editorDraft,
									authParamName: e.target.value
								}),
								placeholder: editorDraft.authType === "header" ? "X-API-Key" : "apikey",
								className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "sm:col-span-2 lg:col-span-2",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
										className: "block text-[#94A3B8] mb-1",
										children: [
											"API Key Env Variable Name (Server ",
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
												className: "text-[#00E5FF]",
												children: "process.env"
											}),
											" Only)"
										]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex flex-wrap items-center gap-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											type: "text",
											disabled: editorDraft.authType === "none",
											value: editorDraft.apiKeyEnvVar,
											onChange: (e) => setEditorDraft({
												...editorDraft,
												apiKeyEnvVar: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, "")
											}),
											placeholder: editorDraft.authType === "none" ? "Authentication set to None" : "e.g. CUSTOM_FF_API_KEY",
											className: "w-full sm:w-auto sm:flex-1 sm:min-w-[200px] min-w-0 rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-[#F8FAFC] disabled:opacity-50 min-h-[40px]"
										}), editorDraft.authType !== "none" && editorDraft.apiKeyEnvVar && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: `rounded-lg border px-2.5 py-1.5 text-[10px] font-bold ${editorDraft.envKeyConfigured ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-300" : "border-amber-400/40 bg-amber-500/15 text-amber-200"}`,
											children: editorDraft.envKeyConfigured ? "Configured on Server" : "Not Set in Env"
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: "mt-1 text-[10px] text-[#94A3B8]",
										children: "لا تُخزّن أو تُعرض المفاتيح السرية في الواجهة؛ يُقرأ المفتاح مباشرة من متغير البيئة على الخادم."
									})
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[#94A3B8] mb-1",
								children: "Provider Status"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
								value: editorDraft.status,
								onChange: (e) => setEditorDraft({
									...editorDraft,
									status: e.target.value
								}),
								className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-[#F8FAFC]",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "active",
									children: "Active (Enabled)"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "disabled",
									children: "Disabled"
								})]
							})] })
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-1 sm:grid-cols-4 gap-3",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[#94A3B8] mb-1",
								children: "Timeout (ms · Max 8000)"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "number",
								min: 1500,
								max: 8e3,
								value: editorDraft.timeoutMs,
								onChange: (e) => setEditorDraft({
									...editorDraft,
									timeoutMs: Math.min(8e3, Number(e.target.value) || 8e3)
								}),
								className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[#94A3B8] mb-1",
								children: "Cache TTL (sec)"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "number",
								min: 0,
								max: 3600,
								value: editorDraft.cacheTtlSeconds,
								onChange: (e) => setEditorDraft({
									...editorDraft,
									cacheTtlSeconds: Number(e.target.value) || 0
								}),
								className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[#94A3B8] mb-1",
								children: "Rate Limit / Min"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "number",
								min: 1,
								max: 300,
								value: editorDraft.rateLimitPerMinute,
								onChange: (e) => setEditorDraft({
									...editorDraft,
									rateLimitPerMinute: Number(e.target.value) || 30
								}),
								className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[#94A3B8] mb-1",
								children: "Probe Test UID"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								value: editorDraft.testUid,
								onChange: (e) => setEditorDraft({
									...editorDraft,
									testUid: e.target.value.replace(/\D/g, "").slice(0, 12)
								}),
								placeholder: "338277714",
								className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
							})] })
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
						className: "block text-[#94A3B8] mb-1.5",
						children: "Supported Regions"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "flex flex-wrap gap-2",
						children: REGION_OPTIONS.map((r) => {
							const checked = editorDraft.supportedRegions.includes(r.code);
							return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => toggleRegionInDraft(r.code),
								className: `rounded-lg border px-2.5 py-1 font-mono-tabular text-[11px] cursor-pointer ${checked ? "border-[#00E5FF]/60 bg-[#00E5FF]/15 text-[#00E5FF] font-bold" : "border-white/10 bg-[#080B16] text-[#94A3B8]"}`,
								children: r.label
							}, r.code);
						})
					})] }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-1 lg:grid-cols-2 gap-4",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "rounded-lg border border-white/10 bg-[#080B16] p-3.5 space-y-3",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "font-bold text-[#F8FAFC]",
									children: "Request Parameters"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "grid grid-cols-1 sm:grid-cols-2 gap-2.5",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "block text-[#94A3B8] mb-1",
										children: "UID Param Name"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "text",
										value: editorDraft.uidParam,
										onChange: (e) => setEditorDraft({
											...editorDraft,
											uidParam: e.target.value
										}),
										placeholder: "uid",
										className: "w-full rounded-lg border border-white/10 bg-[#0E1326] px-2.5 py-1.5 font-mono-tabular text-[#F8FAFC]"
									})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "block text-[#94A3B8] mb-1",
										children: "Region Param Name"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "text",
										value: editorDraft.regionParam,
										onChange: (e) => setEditorDraft({
											...editorDraft,
											regionParam: e.target.value
										}),
										placeholder: "region (optional)",
										className: "w-full rounded-lg border border-white/10 bg-[#0E1326] px-2.5 py-1.5 font-mono-tabular text-[#F8FAFC]"
									})] })]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "block text-[#94A3B8] mb-1",
									children: "Extra Parameters (JSON Object)"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", {
									rows: 3,
									value: editorDraft.extraParamsJson,
									onChange: (e) => setEditorDraft({
										...editorDraft,
										extraParamsJson: e.target.value
									}),
									className: "w-full rounded-lg border border-white/10 bg-[#0E1326] p-2 font-mono-tabular text-[11px] text-[#F8FAFC]"
								})] })
							]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "rounded-lg border border-white/10 bg-[#080B16] p-3.5 space-y-3",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "font-bold text-[#F8FAFC]",
									children: "Custom HTTP Headers (JSON)"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-[10px] text-[#94A3B8]",
									children: "لا تضع المفاتيح السرية هنا؛ استخدم حقل API Key + Authentication Type أعلاه لضمان تشفيرها."
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", {
									rows: 5,
									value: editorDraft.headersJson,
									onChange: (e) => setEditorDraft({
										...editorDraft,
										headersJson: e.target.value
									}),
									className: "w-full rounded-lg border border-white/10 bg-[#0E1326] p-2 font-mono-tabular text-[11px] text-[#F8FAFC]"
								})
							]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-lg border border-white/10 bg-[#080B16] p-3.5 space-y-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "font-bold text-[#F8FAFC]",
							children: "Response Mapping (Dot-Paths)"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-[10px] text-[#94A3B8]",
							children: "حدد مسارات JSON المرجعة من المزود (مثل basicInfo.nickname أو data.player.name). حقل Nickname إلزامي للتحقق."
						})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5",
							children: [
								["rootDataPath", "Root Data Path (optional)"],
								["nicknamePath", "Nickname Path *"],
								["uidPath", "UID Path"],
								["levelPath", "Level Path"],
								["likesPath", "Likes Path"],
								["regionPath", "Account Region Path"],
								["rankPath", "BR Rank Path"],
								["csRankPath", "CS Rank Path"],
								["guildNamePath", "Guild Name Path"],
								["banStatusPath", "Ban Status Path"],
								["avatarUrlPath", "Avatar URL Path"],
								["bannerUrlPath", "Banner URL Path"]
							].map(([field, label]) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[#94A3B8] mb-1 text-[10px]",
								children: label
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								required: field === "nicknamePath",
								value: editorDraft.responseMapping[field] || "",
								onChange: (e) => setEditorDraft({
									...editorDraft,
									responseMapping: {
										...editorDraft.responseMapping,
										[field]: e.target.value
									}
								}),
								className: "w-full rounded-lg border border-white/10 bg-[#0E1326] px-2.5 py-1.5 font-mono-tabular text-[11px] text-[#F8FAFC]"
							})] }, field))
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap items-center justify-between gap-3 pt-1",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap items-center gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "submit",
								disabled: busyAction === "save-draft",
								className: "rounded-xl bg-[#00E5FF] px-5 py-2.5 font-bold text-[#080B16] hover:bg-[#38EEFF] disabled:opacity-60 cursor-pointer",
								children: busyAction === "save-draft" ? "Saving..." : editorDraft.id ? "Save Provider Changes" : "Create API Provider"
							}), editorDraft.id && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								disabled: busyAction === `test:${editorDraft.id}`,
								onClick: () => void handleTestProvider(editorDraft.id, editorDraft.name || "Draft", editorDraft),
								className: "rounded-xl bg-[#E2E8F0] px-4 py-2.5 font-bold text-[#080B16] hover:bg-[#FFFDF9] disabled:opacity-60 cursor-pointer",
								children: busyAction === `test:${editorDraft.id}` ? "Testing Draft..." : "Test Draft Connection"
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => setEditorDraft(null),
							className: "rounded-xl border border-white/10 px-4 py-2 text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer",
							children: "Cancel"
						})]
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-xl border border-white/10 bg-[#0E1326] p-3 flex flex-wrap items-center gap-2.5 text-xs",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						type: "text",
						value: providerSearch,
						onChange: (e) => setProviderSearch(e.target.value),
						placeholder: "Search provider name or endpoint...",
						className: "flex-1 min-w-[180px] rounded-lg border border-white/10 bg-[#080B16] px-3 py-1.5 text-xs text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#00E5FF] focus:outline-none"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
						value: providerFilter,
						onChange: (e) => setProviderFilter(e.target.value),
						className: "rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-1.5 text-xs text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
								value: "all",
								children: "All Status"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
								value: "working",
								children: "Working Only"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
								value: "down",
								children: "Down / Error"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
								value: "disabled",
								children: "Admin Disabled"
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
						value: providerSort,
						onChange: (e) => setProviderSort(e.target.value),
						className: "rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-1.5 text-xs text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
								value: "priority",
								children: "Sort: Priority"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
								value: "latency",
								children: "Sort: Latency"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
								value: "name",
								children: "Sort: Name"
							})
						]
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "space-y-3",
				children: (() => {
					const isFilteredOrCustomSort = Boolean(providerSearch.trim()) || providerFilter !== "all" || providerSort !== "priority";
					const visibleProviders = (manager?.providers || []).filter((p) => {
						const q = providerSearch.trim().toLowerCase();
						if (q && !p.name.toLowerCase().includes(q) && !p.baseUrl.toLowerCase().includes(q) && !(p.endpoint || "").toLowerCase().includes(q)) return false;
						if (providerFilter === "working") return p.status === "active" && p.lastStatus === "ok";
						if (providerFilter === "down") return p.status === "active" && (p.lastStatus === "error" || p.lastStatus === "degraded" || p.circuitState === "open");
						if (providerFilter === "disabled") return p.status === "disabled" || !p.enabled;
						return true;
					}).slice().sort((a, b) => {
						if (providerSort === "latency") return (a.avgLatencyMs || 999999) - (b.avgLatencyMs || 999999);
						if (providerSort === "name") return a.name.localeCompare(b.name);
						return (a.priority ?? 99) - (b.priority ?? 99);
					});
					if (visibleProviders.length === 0) return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl border border-white/10 bg-[#0E1326] p-6 text-center space-y-2.5 text-xs text-[#94A3B8]",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "No providers match your current search or filter." }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => {
								setProviderSearch("");
								setProviderFilter("all");
								setProviderSort("priority");
							},
							className: "rounded-lg border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-3 py-1.5 font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/20 cursor-pointer",
							children: "Reset Filters"
						})]
					});
					return visibleProviders.map((prov, index, allProvs) => {
						const isActive = prov.id === manager?.activeProviderId;
						const isFallback = prov.id === manager?.fallbackProviderId;
						const canActivate = !isActive && prov.status === "active" && prov.lastStatus === "ok";
						const canSetFallback = !isActive && !isFallback && prov.status === "active" && prov.lastStatus === "ok";
						const badge = resolveHealthBadge(prov);
						const isCircuitOpen = prov.circuitState === "open" || prov.circuitState === "half_open";
						const lastFailureEntry = (manager?.failureLogs || []).find((entry) => entry.providerId === prov.id);
						return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: `rounded-xl border p-4 space-y-3 transition-colors ${isActive ? "border-[#00E5FF]/45 bg-[#0E1326]" : isFallback ? "border-[#E2E8F0]/35 bg-[#0E1326]" : "border-white/10 bg-[#0E1326]"}`,
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex flex-col lg:flex-row lg:items-center justify-between gap-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "space-y-1.5 min-w-0 flex-1",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex flex-wrap items-center gap-2 font-mono-tabular",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "rounded border border-white/15 bg-[#080B16] px-1.5 py-0.5 text-[10px] font-bold text-[#94A3B8]",
													children: ["#", prov.priority ?? index + 1]
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "font-display text-sm font-bold text-[#F8FAFC]",
													children: prov.name
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "text-[10px] text-[#94A3B8]",
													children: [
														"·",
														" ",
														prov.providerType === "nftoken" ? "NFTOKEN Native" : prov.providerType === "mobileverso" ? "mobileVerso Native" : prov.providerType === "supplementary" ? "Supplementary (NexFF)" : "Custom REST"
													]
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: `rounded border px-2 py-0.5 text-[10px] font-bold ${badge.className}`,
													children: badge.label
												}),
												isActive && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "rounded bg-[#00E5FF]/15 px-2 py-0.5 text-[10px] font-bold text-[#00E5FF]",
													children: "PRIMARY"
												}),
												isFallback && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "rounded bg-[#E2E8F0]/15 px-2 py-0.5 text-[10px] font-bold text-[#E2E8F0]",
													children: "FALLBACK"
												}),
												isCircuitOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "rounded border border-amber-400/45 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-200",
													children: [prov.circuitState === "open" ? "CIRCUIT OPEN" : "HALF-OPEN", prov.consecutiveFailures ? ` (${prov.consecutiveFailures} fails)` : ""]
												}),
												typeof prov.qualityScore === "number" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													title: prov.qualityBreakdown ? `Reliability ${prov.qualityBreakdown.reliability}/35 · Data ${prov.qualityBreakdown.dataAccuracy}/25 · Latency ${prov.qualityBreakdown.latency}/15 · Stability ${prov.qualityBreakdown.stability}/15 · Regions ${prov.qualityBreakdown.regionCoverage}/10` : "Quality Score (informational only)",
													className: `rounded border px-2 py-0.5 text-[10px] font-bold ${prov.qualityScore >= 75 ? "border-emerald-400/40 bg-emerald-500/10 text-emerald-300" : prov.qualityScore >= 45 ? "border-amber-400/40 bg-amber-500/10 text-amber-200" : "border-red-400/40 bg-red-500/10 text-red-300"}`,
													children: [
														"Q: ",
														prov.qualityScore,
														"/100"
													]
												})
											]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex flex-wrap items-center gap-x-4 gap-y-1 font-mono-tabular text-[11px] text-[#94A3B8]",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "text-[#E2E8F0] break-all min-w-0",
													children: [
														prov.httpMethod,
														" ",
														prov.baseUrl,
														prov.endpoint || ""
													]
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "inline-flex items-center gap-1",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KeyRound, { className: "h-3 w-3" }), prov.authType === "none" ? "Auth: None (Keyless)" : `Auth: ${prov.authType.toUpperCase()} · ${prov.apiKeyEnvVar ? `Env: ${prov.apiKeyEnvVar} (${prov.envKeyConfigured ? "Set" : "Missing"})` : prov.hasApiKey ? "Server Secret Configured" : "Missing Env Var"}`]
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: ["Regions: ", prov.supportedRegions.join(", ")] }),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
													"Timeout: ",
													prov.timeoutMs,
													"ms"
												] }),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
													"Rate: ",
													prov.rateLimitPerMinute,
													"/min"
												] })
											]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex flex-wrap items-center gap-x-4 gap-y-1 font-mono-tabular text-[11px]",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "text-[#E2E8F0]",
													children: [
														"Latency: ",
														/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("strong", { children: [prov.lastLatencyMs ?? "—", "ms"] }),
														" (Avg ",
														prov.avgLatencyMs ?? 0,
														"ms)"
													]
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "text-emerald-300",
													children: ["OK: ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: prov.successCount ?? 0 })]
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "text-red-300",
													children: ["Failed: ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: prov.failedCount ?? 0 })]
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "text-[#00E5FF]",
													children: ["Success Rate: ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: typeof prov.successRate === "number" ? `${prov.successRate}%` : (prov.successCount || 0) + (prov.failedCount || 0) > 0 ? `${Math.round((prov.successCount || 0) / ((prov.successCount || 0) + (prov.failedCount || 0)) * 100)}%` : "—" })]
												}),
												prov.lastHttpStatus ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "text-[#94A3B8]",
													children: ["HTTP: ", prov.lastHttpStatus]
												}) : null,
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "text-[#64748B]",
													children: [
														"Last Check:",
														" ",
														prov.lastTestedAt ? prov.lastTestedAt.slice(0, 19).replace("T", " ") : "Never"
													]
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "text-emerald-300/90",
													children: [
														"Last Success:",
														" ",
														prov.lastSuccessAt ? prov.lastSuccessAt.slice(0, 19).replace("T", " ") : "Never"
													]
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "text-red-300/90",
													children: [
														"Last Failure:",
														" ",
														lastFailureEntry?.timestamp ? lastFailureEntry.timestamp.slice(0, 19).replace("T", " ") : prov.lastError && prov.lastTestedAt ? prov.lastTestedAt.slice(0, 19).replace("T", " ") : "None"
													]
												})
											]
										}),
										isCircuitOpen && prov.circuitCooldownUntil && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "text-[11px] font-mono-tabular text-amber-200",
											children: [
												"Cooldown until ",
												prov.circuitCooldownUntil.slice(11, 19),
												" UTC"
											]
										}),
										(prov.lastError || lastFailureEntry?.errorMessage) && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "rounded-lg border border-red-400/25 bg-red-500/10 px-2.5 py-1.5 text-[11px] font-mono-tabular text-red-200 break-words",
											children: ["Last Error: ", prov.lastError || lastFailureEntry?.errorMessage]
										})
									]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex flex-wrap items-center gap-1.5 shrink-0",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "inline-flex items-center rounded-lg border border-white/10 bg-[#080B16] overflow-hidden",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												disabled: isFilteredOrCustomSort || index === 0 || busyAction === `priority:${prov.id}` || Boolean(testingAllProgress),
												onClick: () => void handleMovePriority(prov.id, "up"),
												title: isFilteredOrCustomSort ? "Clear filter & sort by Priority to reorder" : "Move priority up",
												"aria-label": `Move ${prov.name} priority up`,
												className: "px-2 py-1.5 text-[#94A3B8] hover:text-[#00E5FF] disabled:opacity-30 cursor-pointer",
												children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ArrowUp, { className: "h-3.5 w-3.5" })
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												disabled: isFilteredOrCustomSort || index === allProvs.length - 1 || busyAction === `priority:${prov.id}` || Boolean(testingAllProgress),
												onClick: () => void handleMovePriority(prov.id, "down"),
												title: isFilteredOrCustomSort ? "Clear filter & sort by Priority to reorder" : "Move priority down",
												"aria-label": `Move ${prov.name} priority down`,
												className: "px-2 py-1.5 text-[#94A3B8] hover:text-[#00E5FF] disabled:opacity-30 border-s border-white/10 cursor-pointer",
												children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ArrowDown, { className: "h-3.5 w-3.5" })
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											disabled: busyAction === `test:${prov.id}` || Boolean(testingAllProgress),
											onClick: () => void handleTestProvider(prov.id, prov.name),
											className: "inline-flex items-center gap-1.5 rounded-lg bg-[#E2E8F0] px-3 py-1.5 font-bold text-[#080B16] hover:bg-[#FFFDF9] disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0",
											children: [busyAction === `test:${prov.id}` ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3.5 w-3.5 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Activity, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Test Provider" })]
										}),
										isCircuitOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											disabled: busyAction === `circuit:${prov.id}`,
											onClick: () => void handleResetCircuit(prov),
											className: "inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/10 px-2.5 py-1.5 font-semibold text-amber-200 hover:bg-amber-500/20 disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RotateCcw, { className: "h-3 w-3" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Reset Circuit" })]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											onClick: () => setEditorDraft(draftFromProvider(prov)),
											className: "inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-1.5 text-[#F8FAFC] hover:bg-white/5 cursor-pointer whitespace-nowrap shrink-0",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(PenLine, { className: "h-3 w-3" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Edit" })]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											disabled: busyAction === `duplicate:${prov.id}`,
											onClick: () => void handleDuplicateProvider(prov),
											"aria-label": `Duplicate ${prov.name}`,
											className: "inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-1.5 text-[#CBD5E1] hover:border-[#00E5FF]/50 hover:text-white disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0",
											children: [busyAction === `duplicate:${prov.id}` ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3 w-3 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Copy, { className: "h-3 w-3" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Duplicate" })]
										}),
										!isActive && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											disabled: !canActivate || busyAction === `activate:${prov.id}`,
											title: canActivate ? "Set this provider as Primary immediately" : "Run & pass Test Provider while enabled first",
											onClick: () => void handleActivateProvider(prov),
											className: "inline-flex items-center gap-1 rounded-lg bg-[#00E5FF] px-3 py-1.5 font-bold text-[#080B16] hover:bg-[#38EEFF] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Zap, { className: "h-3 w-3" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Set as Primary" })]
										}),
										!isActive && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											disabled: !canSetFallback || busyAction === "fallback",
											title: canSetFallback ? "Set as automatic Fallback Provider" : "Test Provider must pass before assigning fallback",
											onClick: () => void handleSetFallback(prov.id),
											className: "rounded-lg border border-[#E2E8F0]/35 px-2.5 py-1.5 text-[#E2E8F0] hover:bg-[#E2E8F0]/10 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0",
											children: "Set Fallback"
										}),
										!isActive && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											disabled: busyAction === `status:${prov.id}`,
											onClick: () => void handleToggleStatus(prov),
											className: "inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1.5 text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer whitespace-nowrap shrink-0",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Power, { className: "h-3 w-3" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: prov.status === "active" ? "Disable" : "Enable" })]
										}),
										!isActive && (manager?.providers.length || 0) > 1 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											disabled: busyAction === `delete:${prov.id}`,
											onClick: () => setConfirmDeleteTarget(prov),
											"aria-label": `Delete ${prov.name}`,
											className: "inline-flex items-center gap-1 rounded-lg border border-red-400/35 px-2.5 py-1.5 text-red-300 hover:bg-red-500/10 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0",
											children: [busyAction === `delete:${prov.id}` ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3 w-3 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "h-3 w-3" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Delete" })]
										})
									]
								})]
							})
						}, prov.id);
					});
				})()
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
				onSubmit: (e) => void handleRunAccountTest(e),
				className: "rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-4",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", {
						className: "font-display text-sm font-bold text-[#F8FAFC]",
						children: "Test Account Lookup (تجربة فحص UID على أي مزود)"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "mt-0.5 text-[11px] text-[#94A3B8]",
						children: "اختر أي مزود لمعاينة استجابة JSON الفعلية والحقول المحوّلة قبل التبديل."
					})] }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-1 sm:grid-cols-4 gap-3",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
								value: selectedTestProviderId,
								onChange: (e) => setSelectedTestProviderId(e.target.value),
								className: "rounded-xl border border-white/10 bg-[#080B16] px-3 py-2.5 text-xs text-[#F8FAFC]",
								children: (manager?.providers || []).map((p) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("option", {
									value: p.id,
									children: [
										p.name,
										" ",
										p.id === manager?.activeProviderId ? "(Active)" : ""
									]
								}, p.id))
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								required: true,
								value: accountTestUid,
								onChange: (e) => setAccountTestUid(e.target.value.replace(/\D/g, "").slice(0, 12)),
								placeholder: "Player UID (e.g. 338277714)",
								className: "rounded-xl border border-white/10 bg-[#080B16] px-3.5 py-2.5 text-xs font-mono-tabular text-[#F8FAFC]"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
								value: accountTestRegion,
								onChange: (e) => setAccountTestRegion(e.target.value),
								className: "rounded-xl border border-white/10 bg-[#080B16] px-3 py-2.5 text-xs text-[#F8FAFC]",
								children: (manager?.providers.find((p) => p.id === selectedTestProviderId)?.supportedRegions || [
									"AUTO",
									"IND",
									"BD"
								]).map((r) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: r,
									children: r
								}, r))
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "submit",
								disabled: accountTestLoading,
								className: "rounded-xl bg-[#00E5FF] py-2.5 px-4 text-xs font-bold text-[#080B16] hover:bg-[#38EEFF] disabled:opacity-60 cursor-pointer",
								children: accountTestLoading ? "Testing..." : "Test Account"
							})
						]
					}),
					accountTestMeta && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "text-[11px] font-mono-tabular text-[#94A3B8] flex flex-wrap gap-4",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: ["HTTP Status: ", accountTestMeta.httpStatus] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: ["Content-Type: ", accountTestMeta.contentType] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
								"Latency: ",
								accountTestMeta.latencyMs,
								"ms"
							] })
						]
					}),
					accountTestError && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-lg border border-red-400/35 bg-red-500/10 px-3.5 py-2.5 text-red-200 flex items-center gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "h-4 w-4 shrink-0 text-red-300" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: accountTestError })]
					}),
					accountTestProfile && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl border border-[#00E5FF]/35 bg-[#080B16] overflow-hidden",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "relative h-24 w-full overflow-hidden border-b border-white/10 bg-[#0E1326]",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
									src: accountTestProfile.bannerUrl && !bannerImgErr ? apiUrl(accountTestProfile.bannerUrl) : "/assets/freefire/ff_hero_bg.jpg",
									alt: `${accountTestProfile.nickname} banner`,
									referrerPolicy: "no-referrer",
									onError: () => setBannerImgErr(true),
									className: "h-full w-full object-cover"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "absolute inset-0 bg-gradient-to-t from-[#080B16] via-transparent to-transparent" }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "absolute bottom-2 left-3 right-3 truncate font-display text-sm font-bold text-[#F8FAFC]",
									children: [
										accountTestProfile.nickname,
										" · ",
										accountTestProfile.accountRegion || accountTestProfile.region,
										" ",
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: "text-[11px] font-mono-tabular text-[#E2E8F0]",
											children: [
												"(",
												accountTestProfile.providerName,
												")"
											]
										})
									]
								})
							]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono-tabular",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[#94A3B8] block",
									children: "UID:"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
									className: "text-[#F8FAFC]",
									children: accountTestProfile.uid
								})] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[#94A3B8] block",
									children: "Level:"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
									className: "text-[#00E5FF]",
									children: accountTestProfile.level ? `Lv. ${accountTestProfile.level}` : "N/A"
								})] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[#94A3B8] block",
									children: "Likes:"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
									className: "text-[#E2E8F0]",
									children: typeof accountTestProfile.likes === "number" ? accountTestProfile.likes.toLocaleString() : "N/A"
								})] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[#94A3B8] block",
									children: "Guild / Ban:"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("strong", {
									className: "text-[#F8FAFC]",
									children: [
										accountTestProfile.guildName || "—",
										" · ",
										accountTestProfile.banStatus
									]
								})] })
							]
						})]
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-4",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap items-center justify-between gap-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "h-4 w-4 text-amber-300" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h4", {
								className: "font-display text-sm font-bold text-[#F8FAFC]",
								children: [
									"Provider Failure Reports (",
									failureTotal ?? failureLogs.length,
									")"
								]
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap items-center gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								disabled: failuresLoading,
								onClick: () => void loadFailureLogs({
									cursor: null,
									append: false
								}),
								className: "inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#080B16] px-3 py-1.5 text-[11px] text-[#F8FAFC] hover:bg-white/5 cursor-pointer",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Funnel, { className: "h-3 w-3" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: failuresLoading ? "Loading..." : "Apply Filters" })]
							}), failureLogs.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								disabled: busyAction === "clear-failures",
								onClick: () => void handleClearFailureLogs(),
								className: "inline-flex items-center gap-1.5 rounded-lg border border-red-400/35 px-3 py-1.5 text-[11px] text-red-300 hover:bg-red-500/10 cursor-pointer",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "h-3 w-3" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Clear Logs" })]
							})]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								value: failureSearch,
								onChange: (e) => {
									const next = e.target.value;
									setFailureSearch(next);
									loadFailureLogs({
										search: next,
										cursor: null,
										append: false
									});
								},
								placeholder: "Search path, message, provider...",
								className: "rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-2 text-[11px] text-[#F8FAFC]"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
								"aria-label": "Filter failures by provider",
								value: failureFilterProvider,
								onChange: (e) => {
									const next = e.target.value;
									setFailureFilterProvider(next);
									loadFailureLogs({
										providerId: next,
										cursor: null,
										append: false
									});
								},
								className: "rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-2 text-[11px] text-[#F8FAFC]",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "",
									children: "All Providers"
								}), (manager?.providers || []).map((p) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: p.id,
									children: p.name
								}, p.id))]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
								"aria-label": "Filter failures by status",
								value: failureFilterStatus,
								onChange: (e) => {
									const next = e.target.value;
									setFailureFilterStatus(next);
									loadFailureLogs({
										status: next,
										cursor: null,
										append: false
									});
								},
								className: "rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-2 text-[11px] text-[#F8FAFC]",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "",
										children: "All Statuses"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "auth_failed",
										children: "Authentication Failed"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "timeout",
										children: "Timeout"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "invalid_response",
										children: "Invalid Response"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "server_error",
										children: "Server Error"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "401",
										children: "HTTP 401"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "403",
										children: "HTTP 403"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "404",
										children: "HTTP 404"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "429",
										children: "HTTP 429"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "500",
										children: "HTTP 500"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "502",
										children: "HTTP 502"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "503",
										children: "HTTP 503"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "504",
										children: "HTTP 504"
									})
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
								"aria-label": "Filter failures by resolution",
								value: failureFilterResolved,
								onChange: (e) => {
									const next = e.target.value;
									setFailureFilterResolved(next);
									loadFailureLogs({
										resolved: next,
										cursor: null,
										append: false
									});
								},
								className: "rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-2 text-[11px] text-[#F8FAFC]",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "all",
										children: "All (Open & Resolved)"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "open",
										children: "Open Only"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "resolved",
										children: "Resolved (تم الحل)"
									})
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "date",
								"aria-label": "Filter failures from date",
								value: failureFilterFrom,
								onChange: (e) => {
									const next = e.target.value;
									setFailureFilterFrom(next);
									loadFailureLogs({
										from: next,
										cursor: null,
										append: false
									});
								},
								className: "rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-2 text-[11px] font-mono-tabular text-[#F8FAFC]"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "date",
								"aria-label": "Filter failures to date",
								value: failureFilterTo,
								onChange: (e) => {
									const next = e.target.value;
									setFailureFilterTo(next);
									loadFailureLogs({
										to: next,
										cursor: null,
										append: false
									});
								},
								className: "rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-2 text-[11px] font-mono-tabular text-[#F8FAFC]"
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "space-y-2 max-h-96 overflow-y-auto font-mono-tabular",
						children: failureLogs.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "rounded-lg border border-white/10 bg-[#080B16] px-3 py-3 text-[11px] text-[#94A3B8]",
							children: "لا توجد تقارير أخطاء مطابقة للفلاتر الحالية."
						}) : failureLogs.map((entry) => {
							const hMeta = HEALTH_STATUS_META[entry.healthStatus] || HEALTH_STATUS_META.server_error;
							return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: `rounded-lg border px-3 py-2.5 space-y-1.5 text-[11px] ${entry.resolved ? "border-emerald-400/25 bg-[#080B16]/70" : "border-white/10 bg-[#080B16]"}`,
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex flex-wrap items-center justify-between gap-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex flex-wrap items-center gap-2",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "font-bold text-[#F8FAFC]",
													children: entry.providerName
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: `rounded border px-1.5 py-0.5 text-[10px] font-bold ${hMeta.className}`,
													children: hMeta.label
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "text-red-300",
													children: ["HTTP ", entry.httpStatus]
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "text-[#94A3B8]",
													children: [entry.latencyMs, "ms"]
												}),
												entry.resolved ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "rounded border border-emerald-400/40 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300",
													children: "تم الحل (Resolved)"
												}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "rounded border border-amber-400/35 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-bold text-amber-200",
													children: "Open"
												}),
												entry.usedFallback ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "rounded border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-1.5 py-0.5 text-[10px] font-bold text-[#00E5FF]",
													children: ["Fallback", entry.fallbackProviderName ? `: ${entry.fallbackProviderName}` : " Used"]
												}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "text-[10px] text-[#64748B]",
													children: "No Fallback"
												})
											]
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex items-center gap-2",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "text-[10px] text-[#64748B]",
												children: entry.timestamp.slice(0, 19).replace("T", " ")
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												disabled: resolvingFailureId === entry.id,
												onClick: () => void handleToggleResolveFailure(entry),
												className: `rounded-md border px-2 py-0.5 text-[10px] font-bold cursor-pointer ${entry.resolved ? "border-white/15 text-[#94A3B8] hover:text-[#F8FAFC]" : "border-emerald-400/45 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"}`,
												children: resolvingFailureId === entry.id ? "..." : entry.resolved ? "إعادة فتح" : "تم الحل"
											})]
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "text-red-200 break-words",
										children: entry.errorMessage
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "text-[10px] text-[#64748B] flex flex-wrap gap-3",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: ["Path: ", entry.path || "/api/freefire/check-account"] }),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: ["Source: ", entry.source] }),
											entry.region && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: ["Region: ", entry.region] }),
											entry.uidMasked && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: ["UID: ", entry.uidMasked] })
										]
									})
								]
							}, entry.id);
						})
					}),
					failureHasMore && failureNextCursor && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "pt-1 flex justify-center",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							disabled: failuresLoading,
							onClick: () => void loadFailureLogs({
								cursor: failureNextCursor,
								append: true
							}),
							className: "rounded-xl border border-[#00E5FF]/40 bg-[#080B16] px-4 py-2 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/10 disabled:opacity-50 cursor-pointer",
							children: failuresLoading ? "Loading..." : "Load More (25)"
						})
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h4", {
					className: "font-display text-sm font-bold text-[#F8FAFC]",
					children: [
						"Provider Change & Failover Log (",
						manager?.changeLogs.length ?? 0,
						")"
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "space-y-2 max-h-72 overflow-y-auto font-mono-tabular",
					children: (manager?.changeLogs || []).length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "text-[11px] text-[#94A3B8]",
						children: "لا توجد تغييرات مسجلة بعد."
					}) : manager.changeLogs.map((log) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px]",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "space-y-0.5 min-w-0",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex flex-wrap items-center gap-2",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: `font-bold ${log.action === "PROVIDER_ACTIVATED" || log.action === "PROVIDER_CREATED" || log.action === "PROVIDER_PRIORITY_UPDATED" ? "text-[#00E5FF]" : log.action === "PROVIDER_FAILOVER_USED" || log.action === "PROVIDER_CIRCUIT_RESET" ? "text-amber-300" : log.ok === false ? "text-red-400" : "text-[#E2E8F0]"}`,
										children: log.action
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[#F8FAFC] font-semibold break-words",
										children: log.providerName
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "text-[#64748B] break-all",
										children: ["by ", log.actorEmail]
									})
								]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[#94A3B8] break-words",
								children: log.details
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "text-[10px] text-[#64748B] shrink-0",
							children: log.createdAt.slice(0, 19).replace("T", " ")
						})]
					}, log.id))
				})]
			}),
			confirmDeleteTarget && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				role: "dialog",
				"aria-modal": "true",
				"aria-labelledby": "delete-ff-provider-title",
				className: "fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "w-full max-w-md rounded-2xl border border-red-400/35 bg-[#0E1326] p-5 space-y-4 shadow-2xl",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-start gap-2.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "h-5 w-5 text-red-400 shrink-0 mt-0.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", {
								id: "delete-ff-provider-title",
								className: "font-display text-sm font-bold text-[#F8FAFC]",
								children: "Confirm Provider Deletion"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: "mt-1 text-xs leading-relaxed text-[#CBD5E1]",
								children: [
									"Are you sure you want to permanently delete",
									" ",
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
										className: "text-white",
										children: confirmDeleteTarget.name
									}),
									" from the database?",
									manager?.fallbackProviderId === confirmDeleteTarget.id && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "mt-2 block text-amber-300",
										children: "This provider is currently assigned as the Fallback Provider. Deleting it will clear the fallback slot automatically."
									})
								]
							})] })]
						}),
						deleteModalError && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							role: "alert",
							className: "rounded-lg border border-red-400/40 bg-red-500/10 px-3 py-2 text-xs text-red-200",
							children: deleteModalError
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "grid grid-cols-2 gap-2.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								disabled: busyAction === `delete:${confirmDeleteTarget.id}`,
								onClick: () => {
									setDeleteModalError(null);
									setConfirmDeleteTarget(null);
								},
								className: "min-h-[40px] rounded-xl border border-white/15 px-4 py-2 text-xs text-[#CBD5E1] disabled:opacity-50 cursor-pointer",
								children: "Cancel"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								disabled: busyAction === `delete:${confirmDeleteTarget.id}`,
								onClick: () => void handleDeleteProvider(confirmDeleteTarget.id, confirmDeleteTarget.name),
								className: "min-h-[40px] rounded-xl bg-red-500 px-4 py-2 text-xs font-bold text-white hover:bg-red-400 disabled:opacity-50 cursor-pointer",
								children: busyAction === `delete:${confirmDeleteTarget.id}` ? "Deleting..." : "Confirm Delete"
							})]
						})
					]
				})
			})
		]
	});
}
export { AdminApiManagerPanel };
