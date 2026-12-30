import { r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import { F as Server, Gt as CircleX, R as Save, V as RefreshCw, _n as require_react, bt as Heart, j as ShieldCheck, lt as LoaderCircle, pt as KeyRound, qt as CircleCheck, r as Zap } from "./vendor-icons-BDpXabJv.js";
import { A as apiUrl, M as getAuthHeaders, P as readJsonSafe } from "./index-Dlnp3fb6.js";
import { t as require_jsx_runtime } from "./vendor-react-D7WaWjj5.js";
// src/components/AdminLikesProviderCard.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
var REGION_LIST = [
	"AUTO",
	"ME",
	"EU",
	"IND",
	"BD",
	"BR",
	"SG",
	"ID",
	"TH"
];
function AdminLikesProviderCard({ authToken, onUpdated, onNotice, onError }) {
	const [loading, setLoading] = (0, import_react.useState)(false);
	const [saving, setSaving] = (0, import_react.useState)(false);
	const [testing, setTesting] = (0, import_react.useState)(false);
	const [provider, setProvider] = (0, import_react.useState)(null);
	const [logs, setLogs] = (0, import_react.useState)([]);
	const [testResult, setTestResult] = (0, import_react.useState)(null);
	const [enabled, setEnabled] = (0, import_react.useState)(false);
	const [name, setName] = (0, import_react.useState)("Free Fire Likes API");
	const [baseUrl, setBaseUrl] = (0, import_react.useState)("");
	const [endpoint, setEndpoint] = (0, import_react.useState)("/likes");
	const [httpMethod, setHttpMethod] = (0, import_react.useState)("POST");
	const [authType, setAuthType] = (0, import_react.useState)("none");
	const [authParamName, setAuthParamName] = (0, import_react.useState)("X-API-Key");
	const [apiKey, setApiKey] = (0, import_react.useState)("");
	const [clearApiKey, setClearApiKey] = (0, import_react.useState)(false);
	const [uidParam, setUidParam] = (0, import_react.useState)("uid");
	const [countParam, setCountParam] = (0, import_react.useState)("count");
	const [regionParam, setRegionParam] = (0, import_react.useState)("region");
	const [timeoutMs, setTimeoutMs] = (0, import_react.useState)(12e3);
	const [supportedRegions, setSupportedRegions] = (0, import_react.useState)([
		"AUTO",
		"ME",
		"EU",
		"IND",
		"BD",
		"BR",
		"SG",
		"ID",
		"TH"
	]);
	const [testUid, setTestUid] = (0, import_react.useState)("338277714");
	const hydrateForm = (p) => {
		setProvider(p);
		setEnabled(Boolean(p.enabled));
		setName(p.name || "Free Fire Likes API");
		setBaseUrl(p.baseUrl || "");
		setEndpoint(p.endpoint || "/likes");
		setHttpMethod(p.httpMethod === "GET" ? "GET" : "POST");
		setAuthType(p.authType || "none");
		setAuthParamName(p.authParamName || "X-API-Key");
		setApiKey("");
		setClearApiKey(false);
		setUidParam(p.requestParams?.uidParam || "uid");
		setCountParam(p.requestParams?.countParam || "count");
		setRegionParam(p.requestParams?.regionParam ?? "region");
		setTimeoutMs(p.timeoutMs || 12e3);
		setSupportedRegions(Array.isArray(p.supportedRegions) && p.supportedRegions.length > 0 ? p.supportedRegions : [
			"AUTO",
			"ME",
			"EU",
			"IND",
			"BD"
		]);
	};
	const loadConfig = (0, import_react.useCallback)(async () => {
		setLoading(true);
		try {
			const res = await fetch(apiUrl("/api/admin/likes-provider"), {
				cache: "no-store",
				headers: getAuthHeaders(authToken),
				credentials: "include"
			});
			const parsed = await readJsonSafe(res);
			if (parsed.ok && parsed.data?.provider) {
				hydrateForm(parsed.data.provider);
				setLogs(Array.isArray(parsed.data.logs) ? parsed.data.logs : []);
			} else if (parsed.error) onError(parsed.error);
		} finally {
			setLoading(false);
		}
	}, [authToken, onError]);
	(0, import_react.useEffect)(() => {
		loadConfig();
	}, [loadConfig]);
	const handleSave = async (e) => {
		e.preventDefault();
		setSaving(true);
		onError(null);
		try {
			const res = await fetch(apiUrl("/api/admin/likes-provider"), {
				method: "PUT",
				cache: "no-store",
				credentials: "include",
				headers: {
					"Content-Type": "application/json",
					...getAuthHeaders(authToken)
				},
				body: JSON.stringify({
					enabled,
					name: name.trim(),
					baseUrl: baseUrl.trim(),
					endpoint: endpoint.trim(),
					httpMethod,
					authType,
					authParamName: authParamName.trim(),
					apiKey: apiKey.trim() || void 0,
					clearApiKey,
					requestParams: {
						uidParam: uidParam.trim() || "uid",
						countParam: countParam.trim() || "count",
						regionParam: regionParam.trim()
					},
					supportedRegions,
					timeoutMs
				})
			});
			const parsed = await readJsonSafe(res);
			if (!res.ok || !parsed.data?.ok || !parsed.data.provider) {
				onError(parsed.error || "فشل حفظ إعدادات مزود الإعجابات.");
				return;
			}
			hydrateForm(parsed.data.provider);
			onNotice("تم حفظ وتشفير إعدادات مزود إعجابات Free Fire بنجاح.");
			onUpdated();
		} finally {
			setSaving(false);
		}
	};
	const handleTest = async () => {
		setTesting(true);
		setTestResult(null);
		onError(null);
		try {
			const res = await fetch(apiUrl("/api/admin/likes-provider/test"), {
				method: "POST",
				cache: "no-store",
				credentials: "include",
				headers: {
					"Content-Type": "application/json",
					...getAuthHeaders(authToken)
				},
				body: JSON.stringify({
					uid: testUid.trim() || "338277714",
					count: 25,
					region: "AUTO"
				})
			});
			const parsed = await readJsonSafe(res);
			if (parsed.data?.test) {
				setTestResult(parsed.data.test);
				if (parsed.data.provider) hydrateForm(parsed.data.provider);
				if (parsed.data.test.ok) onNotice(parsed.data.test.message);
			} else onError(parsed.error || "فشل اختبار الاتصال بمزود الإعجابات.");
		} finally {
			setTesting(false);
		}
	};
	const toggleRegion = (reg) => {
		setSupportedRegions((prev) => {
			if (prev.includes(reg)) return prev.length > 1 ? prev.filter((r) => r !== reg) : prev;
			return [...prev, reg];
		});
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "rounded-2xl krypton-surface-elevated p-5 sm:p-6 space-y-5",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center gap-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "flex h-10 w-10 items-center justify-center rounded-xl bg-[#00E5FF]/15 border border-[#00E5FF]/35",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Heart, { className: "h-5 w-5 text-[#00E5FF]" })
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
						className: "font-display text-base sm:text-lg font-bold text-[#F8FAFC]",
						children: "إدارة مزوّد إعجابات Free Fire (Likes API)"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-xs text-[#94A3B8]",
						children: "ربط وتشفير مزود إرسال الإعجابات الفعلي (25 / 50 / 100) على الخادم فقط"
					})] })]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					onClick: () => void loadConfig(),
					disabled: loading,
					className: "inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-xs font-medium text-[#F8FAFC] hover:border-[#00E5FF]/50 cursor-pointer",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: `h-3.5 w-3.5 ${loading ? "animate-spin" : ""}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "تحديث" })]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
				onSubmit: handleSave,
				className: "space-y-4",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#080B16]/80 p-3.5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2 text-xs",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Server, { className: "h-4 w-4 text-[#00E5FF]" }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "font-semibold text-[#F8FAFC]",
									children: "تفعيل خدمة إرسال الإعجابات"
								}),
								provider?.source === "env" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[11px] text-[#00E5FF]",
									children: "(مضبوط عبر متغيرات البيئة)"
								})
							]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
							className: "inline-flex items-center gap-2 cursor-pointer text-xs font-bold",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "checkbox",
								checked: enabled,
								onChange: (e) => setEnabled(e.target.checked),
								className: "h-4 w-4 accent-[#00E5FF] cursor-pointer"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: enabled ? "text-[#00E5FF]" : "text-[#94A3B8]",
								children: enabled ? "مفعّل" : "متوقف"
							})]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-1 md:grid-cols-3 gap-3",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "space-y-1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "text-xs text-[#94A3B8]",
									children: "اسم المزوّد"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "text",
									value: name,
									onChange: (e) => setName(e.target.value),
									className: "w-full rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-xs text-white focus:border-[#00E5FF] focus:outline-none",
									placeholder: "Free Fire Likes API"
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "space-y-1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "text-xs text-[#94A3B8]",
									children: "Base URL (HTTPS)"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "url",
									dir: "ltr",
									value: baseUrl,
									onChange: (e) => setBaseUrl(e.target.value),
									className: "w-full rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-xs font-mono text-white focus:border-[#00E5FF] focus:outline-none",
									placeholder: "https://api.example.com"
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "space-y-1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "text-xs text-[#94A3B8]",
									children: "Endpoint"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "text",
									dir: "ltr",
									value: endpoint,
									onChange: (e) => setEndpoint(e.target.value),
									className: "w-full rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-xs font-mono text-white focus:border-[#00E5FF] focus:outline-none",
									placeholder: "/likes"
								})]
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-1 md:grid-cols-4 gap-3",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "space-y-1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "text-xs text-[#94A3B8]",
									children: "HTTP Method"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
									value: httpMethod,
									onChange: (e) => setHttpMethod(e.target.value),
									className: "w-full rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-xs text-white focus:border-[#00E5FF] focus:outline-none",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "POST",
										children: "POST (JSON)"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "GET",
										children: "GET (Query)"
									})]
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "space-y-1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "text-xs text-[#94A3B8]",
									children: "Auth Type"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
									value: authType,
									onChange: (e) => setAuthType(e.target.value),
									className: "w-full rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-xs text-white focus:border-[#00E5FF] focus:outline-none",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
											value: "none",
											children: "بدون مفتاح (None)"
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
											children: "Query Param"
										})
									]
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "space-y-1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "text-xs text-[#94A3B8]",
									children: "Auth Header / Query Name"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "text",
									dir: "ltr",
									value: authParamName,
									onChange: (e) => setAuthParamName(e.target.value),
									disabled: authType === "none" || authType === "bearer",
									className: "w-full rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-xs font-mono text-white disabled:opacity-45",
									placeholder: "X-API-Key"
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "space-y-1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
									className: "text-xs text-[#94A3B8] flex items-center gap-1",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KeyRound, { className: "h-3 w-3 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
										"API Key",
										" ",
										provider?.hasApiKey && `(محفوظ ••••${provider.apiKeyLast4 || ""})`
									] })]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "password",
									dir: "ltr",
									value: apiKey,
									onChange: (e) => setApiKey(e.target.value),
									className: "w-full rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-xs font-mono text-white focus:border-[#00E5FF] focus:outline-none",
									placeholder: provider?.hasApiKey ? "اتركه فارغاً للإبقاء على المفتاح" : "أدخل مفتاح API"
								})]
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-2 md:grid-cols-4 gap-3",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "space-y-1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "text-xs text-[#94A3B8]",
									children: "UID Param"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "text",
									dir: "ltr",
									value: uidParam,
									onChange: (e) => setUidParam(e.target.value),
									className: "w-full rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-xs font-mono text-white"
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "space-y-1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "text-xs text-[#94A3B8]",
									children: "Count Param"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "text",
									dir: "ltr",
									value: countParam,
									onChange: (e) => setCountParam(e.target.value),
									className: "w-full rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-xs font-mono text-white"
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "space-y-1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "text-xs text-[#94A3B8]",
									children: "Region Param"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "text",
									dir: "ltr",
									value: regionParam,
									onChange: (e) => setRegionParam(e.target.value),
									className: "w-full rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-xs font-mono text-white"
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "space-y-1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "text-xs text-[#94A3B8]",
									children: "Timeout (ms)"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "number",
									min: 2e3,
									max: 3e4,
									value: timeoutMs,
									onChange: (e) => setTimeoutMs(Number(e.target.value) || 12e3),
									className: "w-full rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-xs font-mono text-white"
								})]
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "space-y-1.5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "text-xs text-[#94A3B8]",
							children: "المناطق المدعومة"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "flex flex-wrap gap-1.5",
							children: REGION_LIST.map((reg) => {
								const active = supportedRegions.includes(reg);
								return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => toggleRegion(reg),
									className: `rounded-lg border px-2.5 py-1 text-[11px] font-mono cursor-pointer transition-colors ${active ? "border-[#00E5FF] bg-[#00E5FF]/20 text-[#00E5FF]" : "border-white/10 bg-[#080B16] text-[#94A3B8]"}`,
									children: reg
								}, reg);
							})
						})]
					}),
					provider?.hasApiKey && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: "inline-flex items-center gap-2 text-xs text-[#94A3B8] cursor-pointer",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "checkbox",
							checked: clearApiKey,
							onChange: (e) => setClearApiKey(e.target.checked),
							className: "accent-red-500"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "حذف مفتاح API المخزّن حالياً" })]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap items-center gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								dir: "ltr",
								value: testUid,
								onChange: (e) => setTestUid(e.target.value.replace(/\D/g, "").slice(0, 12)),
								placeholder: "338277714",
								className: "w-32 rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-xs font-mono text-white"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => void handleTest(),
								disabled: testing || saving,
								className: "inline-flex items-center gap-1.5 rounded-xl border border-[#00E5FF]/45 bg-[#080B16] px-3.5 py-2 text-xs font-bold text-[#00E5FF] hover:bg-[#00E5FF]/10 cursor-pointer disabled:opacity-50",
								children: [testing ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3.5 w-3.5 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Zap, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "اختبار الاتصال" })]
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "submit",
							disabled: saving,
							className: "inline-flex items-center gap-2 rounded-xl bg-[#00E5FF] px-5 py-2.5 text-xs font-extrabold text-[#080B16] hover:bg-[#38EEFF] cursor-pointer disabled:opacity-50",
							children: [saving ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-4 w-4 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Save, { className: "h-4 w-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "حفظ وتشفير الإعدادات" })]
						})]
					})
				]
			}),
			testResult && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: `rounded-xl border p-3.5 text-xs flex items-start gap-2.5 ${testResult.ok ? "border-[#00E5FF]/45 bg-[#00E5FF]/10 text-[#F8FAFC]" : "border-red-500/40 bg-red-500/10 text-red-200"}`,
				children: [testResult.ok ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-4 w-4 text-[#00E5FF] shrink-0 mt-0.5" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleX, { className: "h-4 w-4 text-red-400 shrink-0 mt-0.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "space-y-1 min-w-0",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "font-bold",
						children: [
							testResult.message,
							" (HTTP ",
							testResult.httpStatus,
							" · ",
							testResult.latencyMs,
							"ms)"
						]
					}), testResult.sample && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("pre", {
						className: "mt-1 max-h-28 overflow-auto rounded-lg bg-[#080B16] p-2 font-mono text-[10px] text-[#E2E8F0]",
						children: JSON.stringify(testResult.sample, null, 2)
					})]
				})]
			}),
			logs.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "space-y-2 pt-2 border-t border-white/10",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center gap-2 text-xs font-semibold text-[#94A3B8]",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, { className: "h-3.5 w-3.5 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
						"آخر عمليات الإعجابات المسجلة (",
						logs.length,
						")"
					] })]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "max-h-44 overflow-auto space-y-1.5",
					children: logs.slice(0, 12).map((l) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-lg border border-white/10 bg-[#080B16]/75 px-3 py-2 text-[11px] flex flex-wrap items-center justify-between gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `h-2 w-2 rounded-full ${l.success ? "bg-[#00E5FF]" : "bg-red-400"}` }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "font-mono font-bold text-white",
									dir: "ltr",
									children: l.uid
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "text-[#00E5FF] font-mono",
									children: ["+", l.countRequested]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "text-[#94A3B8]",
									children: [
										"(",
										l.region,
										")"
									]
								})
							]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: l.success ? "text-[#E2E8F0]" : "text-red-300",
							children: l.success ? `${l.likesAdded ?? l.countRequested} Likes · ${l.latencyMs ?? 0}ms` : l.errorMessage || "Failed"
						})]
					}, l.id))
				})]
			})
		]
	});
}
export { AdminLikesProviderCard };
