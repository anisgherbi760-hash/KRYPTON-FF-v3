import { r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import { Bt as Cpu, C as Terminal, D as Sparkles, I as Send, It as Database, M as ShieldAlert, _n as require_react, a as Wrench, in as Bot, lt as LoaderCircle, qt as CircleCheck, v as TriangleAlert, y as Trash2 } from "./vendor-icons-BDpXabJv.js";
import { A as apiUrl, M as getAuthHeaders, P as readJsonSafe } from "./index-Dlnp3fb6.js";
import { t as require_jsx_runtime } from "./vendor-react-D7WaWjj5.js";
// src/components/AdminAiAssistantPanel.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
var ADMIN_PROMPTS_BY_LANG = {
	ar: [
		"تحليل الأخطاء الأخيرة وحالة مزودي API",
		"فحص حالة قاعدة بيانات Supabase و RLS",
		"تشخيص مشاكل مزودات فحص Free Fire و PUBG",
		"مراجعة تنبيهات الأمان ومحاولات الدخول"
	],
	en: [
		"Analyze recent technical errors and API health",
		"Check Supabase database and RLS status",
		"Diagnose Free Fire & PUBG API providers",
		"Review security alerts & auth failures"
	],
	fr: [
		"Analyser les erreurs récentes et la santé API",
		"Vérifier Supabase et l’état RLS",
		"Diagnostiquer les fournisseurs Free Fire & PUBG",
		"Examiner les alertes de sécurité"
	]
};
function AdminAiAssistantPanel({ authToken, overview, lang, onOpenIntegrations }) {
	const [selectedProvider, setSelectedProvider] = (0, import_react.useState)("auto");
	const [messages, setMessages] = (0, import_react.useState)([{
		role: "assistant",
		text: lang === "ar" ? "أهلاً بك يا مشرف النظام. أستطيع قراءة حالة الموقع، سجلات الأخطاء التقنية، حالة مزودي Free Fire وPUBG، وتنبيهات الأمان عبر ChatGPT (OpenAI) أو Claude (Anthropic) أو المحرك التشخيصي المحلي. لا أنفّذ أي حذف أو تعديل حساس دون موافقتك الصريحة." : lang === "en" ? "Welcome, Administrator. I read live site health, technical error logs, Free Fire & PUBG provider status, and security alerts using ChatGPT (OpenAI), Claude (Anthropic), or the local diagnostic engine. I never execute deletes or sensitive mutations without explicit admin approval." : "Bienvenue, Administrateur. J’analyse la santé du site, les journaux d’erreurs, les fournisseurs Free Fire & PUBG et les alertes de sécurité via ChatGPT, Claude ou le moteur local, sans jamais exécuter d’action destructive.",
		severity: "info",
		providerUsed: "local",
		createdAt: (/* @__PURE__ */ new Date()).toISOString()
	}]);
	const [inputQuery, setInputQuery] = (0, import_react.useState)("");
	const [loading, setLoading] = (0, import_react.useState)(false);
	const [error, setError] = (0, import_react.useState)(null);
	const scrollRef = (0, import_react.useRef)(null);
	(0, import_react.useEffect)(() => {
		scrollRef.current?.scrollIntoView({ behavior: "smooth" });
	}, [messages]);
	const integrations = overview?.aiIntegrations;
	const openAiReady = Boolean(integrations?.providers.openai.configured && integrations.providers.openai.enabled);
	const anthropicReady = Boolean(integrations?.providers.anthropic.configured && integrations.providers.anthropic.enabled);
	const handleSend = (0, import_react.useCallback)(async (queryText) => {
		const q = (queryText !== void 0 ? queryText : inputQuery).trim();
		if (!q || loading) return;
		if (queryText === void 0) setInputQuery("");
		setError(null);
		const userMsg = {
			role: "user",
			text: q,
			createdAt: (/* @__PURE__ */ new Date()).toISOString()
		};
		setMessages((prev) => [...prev, userMsg]);
		setLoading(true);
		try {
			const historyPayload = messages.map((m) => ({
				role: m.role,
				text: m.text,
				createdAt: m.createdAt
			}));
			const res = await fetch(apiUrl("/api/admin/ai/chat"), {
				method: "POST",
				credentials: "include",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				body: JSON.stringify({
					message: q,
					provider: selectedProvider,
					history: historyPayload
				})
			});
			const parsed = await readJsonSafe(res);
			const data = parsed.data;
			if (!res.ok || !data?.reply) throw new Error(data?.error || parsed.error || (lang === "ar" ? "تعذّر الاتصال بمساعد الإدارة الذكي." : "Failed to reach Admin AI Assistant."));
			const assistantMsg = {
				role: "assistant",
				text: data.reply,
				severity: data.severity || "info",
				suggestedFixes: data.suggestedFixes,
				dataSource: data.dataSource,
				providerUsed: data.providerUsed,
				modelUsed: data.modelUsed,
				httpStatus: data.httpStatus,
				latencyMs: data.latencyMs,
				createdAt: (/* @__PURE__ */ new Date()).toISOString()
			};
			setMessages((prev) => [...prev, assistantMsg]);
		} catch (err) {
			setError(err instanceof Error ? err.message : "فشل إرسال الاستعلام.");
		} finally {
			setLoading(false);
		}
	}, [
		inputQuery,
		loading,
		messages,
		authToken,
		selectedProvider,
		lang
	]);
	const systemSettings = overview?.systemSettings;
	const metrics = overview?.aiSettings?.metrics;
	const formatProviderBadge = (m) => {
		if (m.providerUsed === "openai") return `OpenAI · ${m.modelUsed || "ChatGPT"}${m.latencyMs ? ` · ${m.latencyMs}ms` : ""}`;
		if (m.providerUsed === "anthropic") return `Anthropic · ${m.modelUsed || "Claude"}${m.latencyMs ? ` · ${m.latencyMs}ms` : ""}`;
		return lang === "ar" ? "تشخيص محلي آمن" : "Local Diagnostic";
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-6",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "rounded-2xl border border-white/10 bg-[#0F1423] p-5 sm:p-6 shadow-xl",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-5 border-b border-white/10",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center gap-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "rounded-xl bg-[#00E5FF]/10 p-3 text-[#00E5FF] border border-[#00E5FF]/30",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Bot, { className: "h-6 w-6" })
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
						className: "font-display text-lg font-bold text-white",
						children: lang === "ar" ? "مساعد KRYPTON Admin AI الذكي" : "KRYPTON Admin AI Assistant"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-xs text-[#94A3B8] mt-0.5",
						children: lang === "ar" ? "تشخيص مباشر عبر ChatGPT (OpenAI) أو Claude (Anthropic) باستخدام السجلات المصرح بها فقط." : "Live diagnostics powered by ChatGPT (OpenAI) or Claude (Anthropic) using sanitized server context."
					})] })]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex flex-wrap items-center gap-2",
					children: [onOpenIntegrations && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: onOpenIntegrations,
						className: "inline-flex items-center gap-1.5 rounded-lg border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-3 py-1.5 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/20 cursor-pointer",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sparkles, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "AI Integrations" })]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 px-3 py-1.5 text-xs font-semibold text-emerald-400",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-3.5 w-3.5" }), lang === "ar" ? "محمي بـ RBAC" : "RBAC Secured"]
					})]
				})]
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-5",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl border border-white/10 bg-[#080B16] p-4",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "text-xs text-[#94A3B8]",
							children: lang === "ar" ? "حالة وضع الصيانة" : "Maintenance Mode"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "text-sm font-bold text-white mt-1 flex items-center gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `h-2.5 w-2.5 rounded-full ${systemSettings?.maintenanceMode ? "bg-amber-400" : "bg-emerald-400"}` }), systemSettings?.maintenanceMode ? lang === "ar" ? "نشط" : "Active" : lang === "ar" ? "نشط للزوار" : "Live"]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl border border-white/10 bg-[#080B16] p-4",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "text-xs text-[#94A3B8]",
							children: lang === "ar" ? "طلبات API الفاشلة" : "Failed API Requests"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "text-sm font-bold text-white mt-1 flex items-center gap-2 font-mono-tabular",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Terminal, { className: "h-4 w-4 text-[#00E5FF]" }), metrics?.externalErrorsTotal ?? 0]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl border border-white/10 bg-[#080B16] p-4",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "text-xs text-[#94A3B8]",
							children: lang === "ar" ? "متوسط الاستجابة" : "Avg Latency"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "text-sm font-bold text-white mt-1 flex items-center gap-2 font-mono-tabular",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Cpu, { className: "h-4 w-4 text-[#00FF87]" }),
								metrics?.avgLatencyMs ?? 0,
								" ms"
							]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl border border-white/10 bg-[#080B16] p-4",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "text-xs text-[#94A3B8]",
							children: lang === "ar" ? "قاعدة البيانات" : "Database Status"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "text-sm font-bold text-white mt-1 flex items-center gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Database, { className: "h-4 w-4 text-purple-400" }), overview?.supabaseConnected ? "Supabase (RLS)" : "Local Store"]
						})]
					})
				]
			})]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "rounded-2xl border border-white/10 bg-[#0F1423] p-5 sm:p-6 shadow-xl flex flex-col min-h-[560px]",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/10",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Wrench, { className: "h-4 w-4 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "font-display text-sm font-bold text-white",
							children: lang === "ar" ? "نافذة التشخيص الإداري" : "Interactive Admin Diagnostic Terminal"
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap items-center gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
							"aria-label": "Admin AI Provider Selector",
							value: selectedProvider,
							onChange: (e) => setSelectedProvider(e.target.value),
							className: "rounded-lg border border-white/15 bg-[#080B16] px-3 py-1.5 text-[11px] font-semibold text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "auto",
									children: lang === "ar" ? `تلقائي (${integrations?.defaultProvider === "anthropic" ? "Claude" : "ChatGPT"})` : `Auto (${integrations?.defaultProvider === "anthropic" ? "Claude" : "ChatGPT"})`
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("option", {
									value: "openai",
									children: ["OpenAI (ChatGPT) ", openAiReady ? "• Ready" : "• Off"]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("option", {
									value: "anthropic",
									children: ["Anthropic (Claude) ", anthropicReady ? "• Ready" : "• Off"]
								})
							]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => setMessages([{
								role: "assistant",
								text: lang === "ar" ? "تم مسح المحادثة." : "Admin chat session reset.",
								severity: "info",
								providerUsed: "local",
								createdAt: (/* @__PURE__ */ new Date()).toISOString()
							}]),
							className: "text-xs text-[#94A3B8] hover:text-white inline-flex items-center gap-1 px-2 py-1 cursor-pointer",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: lang === "ar" ? "مسح" : "Clear" })]
						})]
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex-1 overflow-y-auto space-y-4 py-4 pr-2 max-h-[420px]",
					children: [
						messages.map((m, idx) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: `flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`,
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: `max-w-[88%] rounded-2xl p-4 text-xs leading-relaxed ${m.role === "user" ? "bg-[#00E5FF] text-black font-medium" : m.severity === "critical" ? "bg-red-500/15 border border-red-500/40 text-red-200" : m.severity === "warning" ? "bg-amber-500/15 border border-amber-500/40 text-amber-200" : "bg-[#182238] border border-white/10 text-white"}`,
								children: [
									m.severity && m.severity !== "info" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center gap-1.5 mb-2 font-bold uppercase tracking-wider text-[10px]",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldAlert, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: ["Severity: ", m.severity] })]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "whitespace-pre-wrap break-words",
										children: m.text
									}),
									m.suggestedFixes && m.suggestedFixes.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "mt-3 pt-3 border-t border-white/10 space-y-1.5",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[10px] font-bold text-[#00E5FF] uppercase tracking-wider",
											children: lang === "ar" ? "خطوات المراجعة المقترحة:" : "Suggested Next Steps:"
										}), m.suggestedFixes.map((fix, fIdx) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex items-center gap-2 text-[11px] text-emerald-300",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-3 w-3 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: fix })]
										}, fIdx))]
									})
								]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center gap-2 text-[10px] text-[#94A3B8] mt-1 px-1 font-mono-tabular",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: new Date(m.createdAt).toLocaleTimeString() }), m.role === "assistant" && m.providerUsed && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "text-[#00E5FF]/80",
									children: ["· ", formatProviderBadge(m)]
								})]
							})]
						}, idx)),
						loading && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2 text-xs text-[#00E5FF] p-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-4 w-4 animate-spin" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: lang === "ar" ? "جارٍ تحليل الأنظمة والتشخيص..." : "Analyzing systems & diagnosing..." })]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { ref: scrollRef })
					]
				}),
				error && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mb-3 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200 flex items-center gap-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "h-4 w-4 shrink-0 text-red-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "break-words",
						children: error
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "flex flex-wrap gap-2 pt-3 border-t border-white/10 mb-3",
					children: (ADMIN_PROMPTS_BY_LANG[lang] || ADMIN_PROMPTS_BY_LANG.ar).map((prompt, pIdx) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						disabled: loading,
						onClick: () => void handleSend(prompt),
						className: "rounded-xl border border-white/10 bg-[#182238] px-3 py-1.5 text-[11px] text-[#94A3B8] hover:border-[#00E5FF]/40 hover:text-white transition-colors cursor-pointer",
						children: prompt
					}, pIdx))
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
					onSubmit: (e) => {
						e.preventDefault();
						handleSend();
					},
					className: "flex gap-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						type: "text",
						value: inputQuery,
						onChange: (e) => setInputQuery(e.target.value),
						disabled: loading,
						placeholder: lang === "ar" ? "اسأل عن الأخطاء، مزودي API، أو أمان النظام..." : "Ask about errors, API providers, or system security...",
						className: "flex-1 min-h-[44px] rounded-xl border border-white/10 bg-[#080B16] px-4 py-2.5 text-xs text-white placeholder-[#94A3B8] focus:border-[#00E5FF] focus:outline-none"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "submit",
						disabled: loading || !inputQuery.trim(),
						className: "min-h-[44px] rounded-xl bg-[#00E5FF] hover:bg-[#00c4dc] disabled:opacity-50 text-black px-5 py-2.5 font-bold text-xs flex items-center gap-2 transition-all cursor-pointer",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Send, { className: "h-4 w-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "hidden sm:inline",
							children: lang === "ar" ? "إرسال" : "Send"
						})]
					})]
				})
			]
		})]
	});
}
export { AdminAiAssistantPanel };
