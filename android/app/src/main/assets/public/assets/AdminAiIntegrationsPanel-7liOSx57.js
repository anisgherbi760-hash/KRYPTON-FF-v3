import { r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import { Bt as Cpu, D as Sparkles, Gt as CircleX, V as RefreshCw, _n as require_react, j as ShieldCheck, lt as LoaderCircle, pt as KeyRound, qt as CircleCheck, r as Zap, v as TriangleAlert, y as Trash2 } from "./vendor-icons-BDpXabJv.js";
import { A as apiUrl, M as getAuthHeaders, P as readJsonSafe } from "./index-Dlnp3fb6.js";
import { t as require_jsx_runtime } from "./vendor-react-D7WaWjj5.js";
// src/components/AdminAiIntegrationsPanel.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
function buildDraft(prov) {
	const isPreset = prov.defaultModels.includes(prov.model);
	return {
		enabled: prov.enabled,
		model: isPreset ? prov.model : "__custom__",
		customModel: isPreset ? "" : prov.model,
		baseUrl: prov.baseUrl,
		apiKeyInput: "",
		timeoutMs: String(prov.timeoutMs ?? 2e4),
		maxOutputTokens: String(prov.maxOutputTokens ?? 1024),
		temperature: String(prov.temperature ?? .3)
	};
}
function AdminAiIntegrationsPanel({ authToken, lang, onUpdated }) {
	const [overview, setOverview] = (0, import_react.useState)(null);
	const [drafts, setDrafts] = (0, import_react.useState)(null);
	const [loading, setLoading] = (0, import_react.useState)(true);
	const [busyKey, setBusyKey] = (0, import_react.useState)(null);
	const [error, setError] = (0, import_react.useState)(null);
	const [notice, setNotice] = (0, import_react.useState)(null);
	const [testResults, setTestResults] = (0, import_react.useState)({});
	const [confirmClearProvider, setConfirmClearProvider] = (0, import_react.useState)(null);
	const isAr = lang === "ar";
	const applyOverview = (0, import_react.useCallback)((next) => {
		setOverview(next);
		setDrafts({
			openai: buildDraft(next.providers.openai),
			anthropic: buildDraft(next.providers.anthropic)
		});
		onUpdated?.(next);
	}, [onUpdated]);
	const loadIntegrations = (0, import_react.useCallback)(async () => {
		setLoading(true);
		setError(null);
		try {
			const res = await fetch(apiUrl("/api/admin/ai-integrations"), {
				cache: "no-store",
				credentials: "include",
				headers: getAuthHeaders(authToken)
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !parsed.data?.integrations) {
				setError(parsed.data?.error || parsed.error || (isAr ? "تعذّر تحميل إعدادات تكاملات الذكاء الاصطناعي." : "Failed to load AI Integrations settings."));
				return;
			}
			applyOverview(parsed.data.integrations);
		} catch (err) {
			setError(err instanceof Error ? err.message : isAr ? "تعذّر الاتصال بالخادم." : "Network error loading AI Integrations.");
		} finally {
			setLoading(false);
		}
	}, [
		authToken,
		applyOverview,
		isAr
	]);
	(0, import_react.useEffect)(() => {
		loadIntegrations();
	}, [loadIntegrations]);
	const updateDraft = (provider, patch) => {
		setDrafts((prev) => {
			if (!prev) return prev;
			return {
				...prev,
				[provider]: {
					...prev[provider],
					...patch
				}
			};
		});
	};
	const resolveModel = (draft, fallback) => {
		return (draft.model === "__custom__" ? draft.customModel.trim() : draft.model.trim()) || fallback;
	};
	const handleSaveProvider = async (provider) => {
		if (!drafts || !overview) return;
		const draft = drafts[provider];
		const current = overview.providers[provider];
		const model = resolveModel(draft, current.model);
		setError(null);
		setNotice(null);
		setBusyKey(`save:${provider}`);
		try {
			const parsedTimeout = Number(draft.timeoutMs);
			const parsedMaxTokens = Number(draft.maxOutputTokens);
			const parsedTemp = Number(draft.temperature);
			const body = {
				enabled: draft.enabled,
				model,
				baseUrl: draft.baseUrl.trim() || current.baseUrl
			};
			if (Number.isFinite(parsedTimeout) && parsedTimeout >= 3e3) body.timeoutMs = Math.round(parsedTimeout);
			if (Number.isFinite(parsedMaxTokens) && parsedMaxTokens >= 64) body.maxOutputTokens = Math.round(parsedMaxTokens);
			if (current.supportsTemperature && Number.isFinite(parsedTemp) && parsedTemp >= 0 && parsedTemp <= 2) body.temperature = parsedTemp;
			if (draft.apiKeyInput.trim()) body.apiKey = draft.apiKeyInput.trim();
			const res = await fetch(apiUrl(`/api/admin/ai-integrations/providers/${provider}`), {
				method: "PUT",
				cache: "no-store",
				credentials: "include",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				body: JSON.stringify(body)
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !parsed.data?.integrations) {
				setError(parsed.data?.error || parsed.error || (isAr ? "تعذّر حفظ الإعدادات." : "Failed to save provider settings."));
				return;
			}
			applyOverview(parsed.data.integrations);
			setNotice(isAr ? `تم حفظ إعدادات ${current.label} بأمان وتشفير المفتاح على الخادم.` : `${current.label} settings saved securely (keys stay server-encrypted).`);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Network error saving settings.");
		} finally {
			setBusyKey(null);
		}
	};
	const handleClearKey = async (provider) => {
		if (!overview) return;
		const current = overview.providers[provider];
		setConfirmClearProvider(null);
		setError(null);
		setNotice(null);
		setBusyKey(`clear:${provider}`);
		try {
			const res = await fetch(apiUrl(`/api/admin/ai-integrations/providers/${provider}`), {
				method: "PUT",
				cache: "no-store",
				credentials: "include",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				body: JSON.stringify({
					clearApiKey: true,
					enabled: false
				})
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !parsed.data?.integrations) {
				setError(parsed.data?.error || parsed.error || (isAr ? "تعذّر مسح المفتاح." : "Failed to clear stored key."));
				return;
			}
			applyOverview(parsed.data.integrations);
			setNotice(isAr ? `تم مسح المفتاح المخزّن لـ ${current.label}.` : `Cleared stored API key for ${current.label}.`);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Network error clearing key.");
		} finally {
			setBusyKey(null);
		}
	};
	const handleTestConnection = async (provider) => {
		if (!drafts || !overview) return;
		const draft = drafts[provider];
		const current = overview.providers[provider];
		const model = resolveModel(draft, current.model);
		setError(null);
		setNotice(null);
		setBusyKey(`test:${provider}`);
		try {
			const body = {
				model,
				baseUrl: draft.baseUrl.trim() || current.baseUrl
			};
			if (draft.apiKeyInput.trim()) body.apiKey = draft.apiKeyInput.trim();
			const res = await fetch(apiUrl(`/api/admin/ai-integrations/providers/${provider}/test`), {
				method: "POST",
				cache: "no-store",
				credentials: "include",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				body: JSON.stringify(body)
			});
			const parsed = await readJsonSafe(res);
			if (parsed.data?.integrations) {
				setOverview(parsed.data.integrations);
				onUpdated?.(parsed.data.integrations);
			}
			if (!parsed.data?.test) {
				setError(parsed.data?.error || parsed.error || (isAr ? "تعذّر اختبار الاتصال." : "Failed to run connection test."));
				return;
			}
			setTestResults((prev) => ({
				...prev,
				[provider]: parsed.data.test
			}));
			if (parsed.data.test.ok) setNotice(parsed.data.test.message);
			else setError(`${current.label}: ${parsed.data.test.message}`);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Network error testing connection.");
		} finally {
			setBusyKey(null);
		}
	};
	const handleSetDefault = async (provider) => {
		setError(null);
		setNotice(null);
		setBusyKey(`default:${provider}`);
		try {
			const res = await fetch(apiUrl("/api/admin/ai-integrations/default"), {
				method: "POST",
				cache: "no-store",
				credentials: "include",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				body: JSON.stringify({ provider })
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !parsed.data?.integrations) {
				setError(parsed.data?.error || parsed.error || (isAr ? "تعذّر تغيير المزود الافتراضي." : "Failed to switch default AI provider."));
				return;
			}
			setOverview(parsed.data.integrations);
			onUpdated?.(parsed.data.integrations);
			setNotice(isAr ? `تم تعيين ${provider === "openai" ? "OpenAI (ChatGPT)" : "Anthropic (Claude)"} كمزود افتراضي.` : `Default AI provider switched to ${provider === "openai" ? "OpenAI (ChatGPT)" : "Anthropic (Claude)"}.`);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Network error updating default.");
		} finally {
			setBusyKey(null);
		}
	};
	const handleUpdateRouting = async (patch) => {
		setError(null);
		setNotice(null);
		setBusyKey("routing");
		try {
			const res = await fetch(apiUrl("/api/admin/ai-integrations/routing"), {
				method: "POST",
				cache: "no-store",
				credentials: "include",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				body: JSON.stringify(patch)
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !parsed.data?.integrations) {
				setError(parsed.data?.error || parsed.error || (isAr ? "تعذّر تحديث إعدادات التوجيه الاحتياطي." : "Failed to update AI failover routing settings."));
				return;
			}
			setOverview(parsed.data.integrations);
			onUpdated?.(parsed.data.integrations);
			setNotice(isAr ? "تم تحديث سياسة التوجيه والتحويل التلقائي بنجاح." : "AI routing and failover policy updated.");
		} catch (err) {
			setError(err instanceof Error ? err.message : "Network error updating routing.");
		} finally {
			setBusyKey(null);
		}
	};
	if (loading && !overview) return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "rounded-xl border border-white/10 bg-[#0E1326] p-8 flex items-center justify-center gap-3 text-xs text-[#94A3B8]",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-4 w-4 animate-spin text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "جارٍ تحميل AI Integrations..." : "Loading AI Integrations..." })]
	});
	const providerOrder = ["openai", "anthropic"];
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-5 text-xs",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-xl border border-white/10 bg-[#0E1326] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-start gap-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/10 p-2.5 text-[#00E5FF] shrink-0",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sparkles, { className: "h-5 w-5" })
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
						className: "font-display text-base font-bold text-[#F8FAFC]",
						children: "AI Integrations · OpenAI (ChatGPT) & Anthropic (Claude)"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "mt-1 text-[11px] leading-relaxed text-[#94A3B8]",
						children: isAr ? "اربط مفاتيح OpenAI وAnthropic رسمياً مع تشفير AES-256-GCM على الخادم فقط. لا تُرسل المفاتيح إلى المتصفح ولا تظهر كاملةً أو جزئياً في الواجهة." : "Connect official OpenAI (ChatGPT) and Anthropic (Claude) APIs using server-side AES-256-GCM encryption. Keys are never returned to the browser or exposed in logs."
					})] })]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex flex-wrap items-center gap-2 shrink-0",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-[11px] font-mono-tabular text-emerald-300",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: overview?.encryptionConfigured ? "AES-256-GCM (Env Secret)" : "AES-256-GCM (Server Secret)" })]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						disabled: loading,
						onClick: () => void loadIntegrations(),
						className: "inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-[#F8FAFC] hover:bg-white/5 cursor-pointer",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: `h-3.5 w-3.5 ${loading ? "animate-spin" : ""}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "تحديث" : "Refresh" })]
					})]
				})]
			}),
			error && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				role: "alert",
				className: "rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-3 text-xs text-red-200 flex items-start gap-2.5",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "h-4 w-4 text-red-400 shrink-0 mt-0.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "break-words",
					children: error
				})]
			}),
			notice && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				role: "status",
				className: "rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200 flex items-start gap-2.5",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-4 w-4 text-emerald-400 shrink-0 mt-0.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "break-words",
					children: notice
				})]
			}),
			overview && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-xl border border-white/10 bg-[#0E1326] p-4 space-y-4",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex flex-col sm:flex-row sm:items-center justify-between gap-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "font-display text-sm font-bold text-[#F8FAFC]",
						children: isAr ? "المزود الافتراضي لمساعد الإدارة الذكي" : "Default Admin AI Provider"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "text-[11px] text-[#94A3B8] mt-0.5",
						children: isAr ? "عند اختيار Auto في نافذة المساعد الإداري، يتم استخدام هذا المزود أولاً وفق سياسة التحويل التلقائي أدناه." : "Used first when Admin AI Assistant is set to Auto, honoring the failover policy below."
					})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "grid grid-cols-2 gap-2 sm:w-auto w-full shrink-0",
						children: providerOrder.map((pid) => {
							const isDefault = overview.defaultProvider === pid;
							return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								disabled: busyKey === `default:${pid}` || isDefault,
								onClick: () => void handleSetDefault(pid),
								className: `min-h-[40px] rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${isDefault ? "bg-[#00E5FF] text-[#080B16]" : "border border-white/15 bg-[#080B16] text-[#CBD5E1] hover:border-[#00E5FF]/50 hover:text-white"}`,
								children: [busyKey === `default:${pid}` ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3.5 w-3.5 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Zap, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: pid === "openai" ? "ChatGPT (OpenAI)" : "Claude (Anthropic)" })]
							}, pid);
						})
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-white/10 pt-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
						className: "block text-[11px] text-[#94A3B8] mb-1",
						children: isAr ? "المزود الاحتياطي (Fallback Provider)" : "Fallback Provider"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
						value: overview.fallbackProvider || "",
						disabled: busyKey === "routing",
						onChange: (e) => {
							const val = e.target.value;
							handleUpdateRouting({ fallbackProvider: val ? val : null });
						},
						"aria-label": "Fallback AI Provider",
						className: "w-full min-h-[40px] rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-xs text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none disabled:opacity-60",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
								value: "",
								children: isAr ? "بدون مزود احتياطي" : "None (No fallback)"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
								value: "openai",
								children: "OpenAI (ChatGPT)"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
								value: "anthropic",
								children: "Anthropic (Claude)"
							})
						]
					})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "flex items-end",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
							className: "w-full min-h-[40px] inline-flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#080B16] px-3.5 py-2 cursor-pointer select-none",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-[11px] font-semibold text-[#F8FAFC]",
								children: isAr ? "التحويل التلقائي عند الفشل (Automatic Failover)" : "Automatic Failover"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "checkbox",
								checked: overview.automaticFailover,
								disabled: busyKey === "routing",
								onChange: (e) => void handleUpdateRouting({ automaticFailover: e.target.checked }),
								className: "h-4 w-4 accent-[#00E5FF]"
							})]
						})
					})]
				})]
			}),
			overview && drafts && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "grid grid-cols-1 xl:grid-cols-2 gap-4",
				children: providerOrder.map((pid) => {
					const prov = overview.providers[pid];
					const draft = drafts[pid];
					const isDefault = overview.defaultProvider === pid;
					const liveTest = testResults[pid];
					const statusOk = liveTest ? liveTest.ok : prov.lastTestOk;
					const statusHttp = liveTest ? liveTest.httpStatus : prov.lastTestHttpStatus;
					const statusLatency = liveTest ? liveTest.latencyMs : prov.lastTestLatencyMs;
					const statusMsg = liveTest ? liveTest.message : prov.lastTestMessage;
					return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: `rounded-xl border bg-[#0E1326] p-5 space-y-4 ${isDefault ? "border-[#00E5FF]/50" : "border-white/10"}`,
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center gap-2.5",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "rounded-lg border border-white/10 bg-[#080B16] p-2 text-[#00E5FF]",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Cpu, { className: "h-4 w-4" })
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex flex-wrap items-center gap-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", {
											className: "font-display text-sm font-bold text-[#F8FAFC]",
											children: prov.label
										}), isDefault && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "rounded border border-[#00E5FF]/40 bg-[#00E5FF]/15 px-2 py-0.5 text-[10px] font-bold text-[#00E5FF]",
											children: isAr ? "افتراضي" : "DEFAULT"
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "mt-0.5 text-[11px] font-mono-tabular text-[#94A3B8]",
										children: [
											"ENV Fallback: ",
											prov.envVarName,
											" ",
											prov.envConfigured ? "· Detected" : "· Not Set"
										]
									})] })]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
									className: "inline-flex items-center gap-2 rounded-lg border border-white/10 bg-[#080B16] px-3 py-1.5 cursor-pointer select-none",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "checkbox",
										checked: draft.enabled,
										onChange: (e) => updateDraft(pid, { enabled: e.target.checked }),
										className: "h-4 w-4 accent-[#00E5FF]"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[11px] font-semibold text-[#F8FAFC]",
										children: draft.enabled ? isAr ? "مفعّل" : "Enabled" : isAr ? "معطّل" : "Disabled"
									})]
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-lg border border-white/10 bg-[#080B16] p-3 flex flex-wrap items-center justify-between gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center gap-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KeyRound, { className: `h-4 w-4 ${prov.configured ? "text-emerald-400" : "text-amber-400"}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "text-[11px]",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "font-bold text-[#F8FAFC]",
											children: prov.keySource === "stored_encrypted" ? isAr ? "المفتاح محفوظ ومشفّر على الخادم" : "Key Configured (Server Encrypted)" : prov.keySource === "env" ? isAr ? `مربوط بمتغير البيئة ${prov.envVarName}` : `Using Env Variable (${prov.envVarName})` : isAr ? "لم يتم ضبط مفتاح API بعد" : "No API Key Configured"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[10px] text-[#94A3B8]",
											children: isAr ? "المفتاح محجوب تماماً عن الواجهة ولا يُعرض منه أي حرف." : "Key value is strictly write-only and never returned."
										})]
									})]
								}), prov.keySource === "stored_encrypted" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									disabled: busyKey === `clear:${pid}`,
									onClick: () => setConfirmClearProvider(pid),
									className: "inline-flex items-center gap-1 rounded-lg border border-red-400/35 px-2.5 py-1.5 text-[11px] text-red-300 hover:bg-red-500/10 cursor-pointer",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "h-3 w-3" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "مسح المفتاح" : "Clear Key" })]
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "space-y-3",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "block text-[11px] text-[#94A3B8] mb-1",
										children: isAr ? "مفتاح API جديد (اتركه فارغاً للإبقاء على المفتاح الحالي)" : "New API Key (leave blank to keep existing key)"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "password",
										autoComplete: "new-password",
										value: draft.apiKeyInput,
										onChange: (e) => updateDraft(pid, { apiKeyInput: e.target.value }),
										placeholder: pid === "openai" ? "sk-..." : "sk-ant-...",
										className: "w-full min-h-[42px] rounded-xl border border-white/10 bg-[#080B16] px-3.5 py-2 font-mono-tabular text-xs text-[#F8FAFC] placeholder-[#64748B] focus:border-[#00E5FF] focus:outline-none"
									})] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "grid grid-cols-1 sm:grid-cols-2 gap-3",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
											className: "block text-[11px] text-[#94A3B8] mb-1",
											children: isAr ? "النموذج (Model)" : "Model"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
											value: draft.model,
											onChange: (e) => updateDraft(pid, { model: e.target.value }),
											className: "w-full min-h-[42px] rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-xs text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none",
											children: [prov.defaultModels.map((m) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
												value: m,
												children: m
											}, m)), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
												value: "__custom__",
												children: isAr ? "نموذج مخصص..." : "Custom Model..."
											})]
										})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
											className: "block text-[11px] text-[#94A3B8] mb-1",
											children: isAr ? "الرابط الأساسي (HTTPS)" : "API Base URL (HTTPS)"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											type: "url",
											value: draft.baseUrl,
											onChange: (e) => updateDraft(pid, { baseUrl: e.target.value }),
											className: "w-full min-h-[42px] rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-xs text-[#E2E8F0] focus:border-[#00E5FF] focus:outline-none"
										})] })]
									}),
									draft.model === "__custom__" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "block text-[11px] text-[#94A3B8] mb-1",
										children: isAr ? "اسم النموذج المخصص" : "Custom Model Name"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "text",
										value: draft.customModel,
										onChange: (e) => updateDraft(pid, { customModel: e.target.value }),
										placeholder: pid === "openai" ? "e.g. gpt-4o" : "e.g. claude-sonnet-4-20250514",
										className: "w-full min-h-[42px] rounded-xl border border-white/10 bg-[#080B16] px-3.5 py-2 font-mono-tabular text-xs text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none"
									})] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
												className: "block text-[11px] text-[#94A3B8] mb-1",
												children: isAr ? "المهلة (ms)" : "Timeout (ms)"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
												type: "number",
												min: 3e3,
												max: 6e4,
												step: 500,
												value: draft.timeoutMs,
												onChange: (e) => updateDraft(pid, { timeoutMs: e.target.value }),
												className: "w-full min-h-[38px] rounded-xl border border-white/10 bg-[#080B16] px-3 py-1.5 font-mono-tabular text-xs text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none"
											})] }),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
												className: "block text-[11px] text-[#94A3B8] mb-1",
												children: isAr ? "الحد الأقصى للرموز" : "Max Output Tokens"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
												type: "number",
												min: 64,
												max: 8192,
												step: 64,
												value: draft.maxOutputTokens,
												onChange: (e) => updateDraft(pid, { maxOutputTokens: e.target.value }),
												className: "w-full min-h-[38px] rounded-xl border border-white/10 bg-[#080B16] px-3 py-1.5 font-mono-tabular text-xs text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none"
											})] }),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
													className: "block text-[11px] text-[#94A3B8] mb-1",
													children: "Temperature"
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													type: "number",
													min: 0,
													max: 2,
													step: .1,
													disabled: !prov.supportsTemperature,
													value: draft.temperature,
													onChange: (e) => updateDraft(pid, { temperature: e.target.value }),
													title: prov.supportsTemperature ? "Sampling temperature (0 - 2)" : "Omitted automatically for reasoning models",
													className: "w-full min-h-[38px] rounded-xl border border-white/10 bg-[#080B16] px-3 py-1.5 font-mono-tabular text-xs text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none disabled:opacity-45 disabled:cursor-not-allowed"
												}),
												!prov.supportsTemperature && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "mt-1 text-[10px] text-amber-300/90",
													children: isAr ? "يُحذف تلقائياً مع نماذج التفكير (o1/o3/o4)." : "Auto-omitted for reasoning models (o1/o3/o4)."
												})
											] })
										]
									})
								]
							}),
							(statusOk !== null || statusMsg) && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: `rounded-lg border px-3 py-2.5 text-[11px] font-mono-tabular space-y-1 ${statusOk ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-200" : "border-red-400/30 bg-red-500/10 text-red-200"}`,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex flex-wrap items-center justify-between gap-2 font-bold",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "inline-flex items-center gap-1.5",
										children: [statusOk ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-3.5 w-3.5 text-emerald-400" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleX, { className: "h-3.5 w-3.5 text-red-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: statusOk ? "Connection OK" : "Connection Failed" })]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
										"HTTP ",
										statusHttp ?? "ERR",
										" ·",
										" ",
										statusLatency != null ? `${statusLatency}ms` : "—"
									] })]
								}), statusMsg && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-[11px] font-sans break-words opacity-90",
									children: statusMsg
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									disabled: busyKey === `test:${pid}` || busyKey === `save:${pid}`,
									onClick: () => void handleTestConnection(pid),
									className: "min-h-[42px] w-full rounded-xl border border-white/15 bg-[#080B16] px-4 py-2 font-bold text-[#F8FAFC] hover:border-[#00E5FF]/50 disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer",
									children: [busyKey === `test:${pid}` ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-4 w-4 animate-spin text-[#00E5FF]" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Zap, { className: "h-4 w-4 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "اختبار الاتصال" : "Test Connection" })]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									disabled: busyKey === `save:${pid}` || busyKey === `test:${pid}`,
									onClick: () => void handleSaveProvider(pid),
									className: "min-h-[42px] w-full rounded-xl bg-[#00E5FF] px-4 py-2 font-bold text-[#080B16] hover:bg-[#38EEFF] disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer",
									children: [busyKey === `save:${pid}` ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-4 w-4 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, { className: "h-4 w-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "حفظ الإعدادات" : "Save Settings" })]
								})]
							})
						]
					}, pid);
				})
			}),
			confirmClearProvider && overview && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				role: "dialog",
				"aria-modal": "true",
				"aria-labelledby": "clear-ai-key-title",
				className: "fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "w-full max-w-md rounded-2xl border border-white/15 bg-[#0E1326] p-5 space-y-4 shadow-2xl",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", {
							id: "clear-ai-key-title",
							className: "font-display text-sm font-bold text-[#F8FAFC]",
							children: isAr ? "تأكيد مسح مفتاح API المخزّن" : "Confirm Clear Stored API Key"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-xs leading-relaxed text-[#CBD5E1]",
							children: isAr ? `هل أنت متأكد من مسح المفتاح المشفّر لـ ${overview.providers[confirmClearProvider].label} وتعطيله؟ لن تتأثر مفاتيح البيئة (.env) إن وُجدت.` : `Clear the encrypted stored API key for ${overview.providers[confirmClearProvider].label} and disable it? Environment variable fallbacks are unaffected.`
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "grid grid-cols-2 gap-2.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setConfirmClearProvider(null),
								className: "min-h-[40px] rounded-xl border border-white/15 px-4 py-2 text-xs text-[#CBD5E1] cursor-pointer",
								children: isAr ? "إلغاء" : "Cancel"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => void handleClearKey(confirmClearProvider),
								className: "min-h-[40px] rounded-xl bg-red-500 px-4 py-2 text-xs font-bold text-white cursor-pointer",
								children: isAr ? "تأكيد المسح" : "Confirm Clear"
							})]
						})
					]
				})
			})
		]
	});
}
export { AdminAiIntegrationsPanel };
