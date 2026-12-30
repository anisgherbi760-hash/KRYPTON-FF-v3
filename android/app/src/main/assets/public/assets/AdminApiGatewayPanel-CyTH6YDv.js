import { r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import { $t as Check, U as Power, V as RefreshCw, Vt as Copy, W as Plus, _n as require_react, lt as LoaderCircle, on as BookOpen, pt as KeyRound, un as Ban, y as Trash2 } from "./vendor-icons-BDpXabJv.js";
import { A as apiUrl, M as getAuthHeaders, P as readJsonSafe } from "./index-Dlnp3fb6.js";
import { t as require_jsx_runtime } from "./vendor-react-D7WaWjj5.js";
// src/components/AdminApiGatewayPanel.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
function AdminApiGatewayPanel({ authToken, lang }) {
	const isAr = lang === "ar";
	const [data, setData] = (0, import_react.useState)(null);
	const [loading, setLoading] = (0, import_react.useState)(true);
	const [error, setError] = (0, import_react.useState)(null);
	const [creating, setCreating] = (0, import_react.useState)(false);
	const [name, setName] = (0, import_react.useState)("");
	const [rateLimit, setRateLimit] = (0, import_react.useState)(60);
	const [scopes, setScopes] = (0, import_react.useState)(["freefire:read", "stats:read"]);
	const [revealedKey, setRevealedKey] = (0, import_react.useState)(null);
	const [copied, setCopied] = (0, import_react.useState)(false);
	const loadGateway = (0, import_react.useCallback)(async () => {
		setLoading(true);
		setError(null);
		try {
			const res = await fetch(apiUrl("/api/admin/gateway"), {
				credentials: "include",
				headers: getAuthHeaders(authToken),
				cache: "no-store"
			});
			const parsed = await readJsonSafe(res);
			if (!res.ok || !parsed.data?.summary) {
				setError(parsed.data?.error || "Failed to load API Gateway analytics.");
				return;
			}
			setData(parsed.data);
		} catch {
			setError("Network error loading API Gateway.");
		} finally {
			setLoading(false);
		}
	}, [authToken]);
	(0, import_react.useEffect)(() => {
		loadGateway();
	}, [loadGateway]);
	const toggleScope = (scope) => {
		setScopes((prev) => prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]);
	};
	const handleCreate = async (e) => {
		e.preventDefault();
		if (!name.trim() || scopes.length === 0) return;
		setCreating(true);
		setError(null);
		try {
			const res = await fetch(apiUrl("/api/admin/gateway/keys"), {
				method: "POST",
				credentials: "include",
				headers: {
					"Content-Type": "application/json",
					...getAuthHeaders(authToken)
				},
				body: JSON.stringify({
					name: name.trim(),
					scopes,
					rateLimitPerMinute: Number(rateLimit) || 60
				})
			});
			const parsed = await readJsonSafe(res);
			if (!res.ok || !parsed.data?.plaintextKey) {
				setError(parsed.data?.error || "Could not create API key.");
				return;
			}
			setRevealedKey(parsed.data.plaintextKey);
			setCopied(false);
			setName("");
			await loadGateway();
		} catch {
			setError("Network error creating API key.");
		} finally {
			setCreating(false);
		}
	};
	const handleToggleEnabled = async (key) => {
		if ((await fetch(apiUrl(`/api/admin/gateway/keys/${encodeURIComponent(key.id)}`), {
			method: "PATCH",
			credentials: "include",
			headers: {
				"Content-Type": "application/json",
				...getAuthHeaders(authToken)
			},
			body: JSON.stringify({ enabled: !key.enabled })
		})).ok) await loadGateway();
	};
	const handleRevoke = async (key) => {
		if ((await fetch(apiUrl(`/api/admin/gateway/keys/${encodeURIComponent(key.id)}/revoke`), {
			method: "POST",
			credentials: "include",
			headers: getAuthHeaders(authToken)
		})).ok) await loadGateway();
	};
	const handleDelete = async (key) => {
		if ((await fetch(apiUrl(`/api/admin/gateway/keys/${encodeURIComponent(key.id)}`), {
			method: "DELETE",
			credentials: "include",
			headers: getAuthHeaders(authToken)
		})).ok) await loadGateway();
	};
	const handleCopy = async () => {
		if (!revealedKey) return;
		try {
			await navigator.clipboard.writeText(revealedKey);
			setCopied(true);
			setTimeout(() => setCopied(false), 2e3);
		} catch {}
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-5",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "rounded-2xl border border-white/10 bg-[#0E1326] p-5 space-y-4",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex flex-wrap items-center justify-between gap-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-2.5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KeyRound, { className: "h-5 w-5 text-[#FF8C33]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
							className: "font-display text-base font-bold text-[#F8FAFC]",
							children: isAr ? "بوابة KRYPTON API Gateway" : "KRYPTON API Gateway"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-xs text-[#94A3B8]",
							children: isAr ? "مفاتيح API موحدة ومشفرة (SHA-256) مع تحديد الصلاحيات وRate Limiting وحماية مفاتيح المزودين الأصلية" : "Unified hashed API keys (SHA-256) with scopes, rate limits, and zero exposure of upstream provider keys."
						})] })]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => void loadGateway(),
						className: "inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#080B16] px-3 py-1.5 text-xs font-semibold text-[#F8FAFC] hover:border-[#00E5FF]/50 cursor-pointer",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: `h-3.5 w-3.5 ${loading ? "animate-spin" : ""}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "تحديث" : "Refresh" })]
					})]
				}),
				error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200",
					children: error
				}),
				data && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "grid grid-cols-2 md:grid-cols-4 gap-3 text-xs",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "rounded-xl border border-white/10 bg-[#080B16] p-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[#94A3B8]",
								children: isAr ? "المفاتيح النشطة" : "Active Keys"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "mt-1 font-mono-tabular text-lg font-bold text-[#00FF87]",
								children: [
									data.summary.activeKeys,
									" / ",
									data.summary.totalKeys
								]
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "rounded-xl border border-white/10 bg-[#080B16] p-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[#94A3B8]",
								children: isAr ? "إجمالي الطلبات" : "Total Requests"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "mt-1 font-mono-tabular text-lg font-bold text-[#00E5FF]",
								children: data.summary.totalRequests.toLocaleString()
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "rounded-xl border border-white/10 bg-[#080B16] p-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[#94A3B8]",
								children: isAr ? "نسبة النجاح" : "Success Rate"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "mt-1 font-mono-tabular text-lg font-bold text-[#F8FAFC]",
								children: [data.summary.successRate, "%"]
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "rounded-xl border border-white/10 bg-[#080B16] p-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[#94A3B8]",
								children: isAr ? "متوسط الاستجابة" : "Avg Latency"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "mt-1 font-mono-tabular text-lg font-bold text-[#FF8C33]",
								children: [data.summary.avgLatencyMs, " ms"]
							})]
						})
					]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
					onSubmit: (e) => void handleCreate(e),
					className: "rounded-xl border border-white/10 bg-[#080B16] p-4 space-y-3",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "text-xs font-bold text-[#F8FAFC]",
							children: isAr ? "إنشاء مفتاح API جديد" : "Create New API Key"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "grid grid-cols-1 md:grid-cols-12 gap-3",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "text",
									value: name,
									onChange: (e) => setName(e.target.value),
									placeholder: isAr ? "اسم المفتاح (مثال: Discord Bot)" : "Key name (e.g. Discord Bot)",
									className: "md:col-span-5 min-h-[40px] rounded-xl border border-white/10 bg-[#0E1326] px-3 text-xs text-[#F8FAFC]",
									required: true
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "number",
									min: 1,
									max: 600,
									value: rateLimit,
									onChange: (e) => setRateLimit(Number(e.target.value)),
									className: "md:col-span-2 min-h-[40px] rounded-xl border border-white/10 bg-[#0E1326] px-3 text-xs font-mono-tabular text-[#F8FAFC]",
									title: "Rate limit per minute"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "md:col-span-5 flex flex-wrap items-center gap-1.5",
									children: [[
										"freefire:read",
										"pubg:read",
										"stats:read"
									].map((sc) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => toggleScope(sc),
										className: `rounded-lg border px-2.5 py-1.5 text-[11px] font-mono-tabular cursor-pointer ${scopes.includes(sc) ? "border-[#00E5FF]/50 bg-[#00E5FF]/15 text-[#00E5FF]" : "border-white/10 bg-[#0E1326] text-[#94A3B8]"}`,
										children: sc
									}, sc)), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "submit",
										disabled: creating || !name.trim() || scopes.length === 0,
										className: "ms-auto inline-flex items-center gap-1.5 rounded-xl bg-[#00E5FF] px-3.5 py-2 text-xs font-bold text-[#080B16] disabled:opacity-50 cursor-pointer",
										children: [creating ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3.5 w-3.5 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "إنشاء" : "Create" })]
									})]
								})
							]
						}),
						revealedKey && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "rounded-xl border border-[#00FF87]/40 bg-[#00FF87]/10 p-3 space-y-1.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[11px] font-bold text-[#00FF87]",
								children: isAr ? "انسخ هذا المفتاح الآن — لن يظهر مرة أخرى:" : "Copy this key now — it will never be shown again:"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
									className: "flex-1 truncate rounded-lg bg-black/40 px-2.5 py-1.5 text-xs font-mono-tabular text-[#F8FAFC]",
									children: revealedKey
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									onClick: () => void handleCopy(),
									className: "inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#0E1326] px-2.5 py-1.5 text-xs text-[#F8FAFC] cursor-pointer",
									children: [copied ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "h-3.5 w-3.5 text-[#00FF87]" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Copy, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: copied ? "Copied" : "Copy" })]
								})]
							})]
						})
					]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "overflow-x-auto rounded-xl border border-white/10",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", {
						className: "w-full text-start text-xs font-mono-tabular",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", {
							className: "bg-[#080B16] text-[#94A3B8]",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-3 text-start",
									children: isAr ? "الاسم / البادئة" : "Name / Prefix"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-3 text-start",
									children: isAr ? "الصلاحيات" : "Scopes"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-3 text-start",
									children: isAr ? "الحد/دقيقة" : "Rate/min"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-3 text-start",
									children: isAr ? "الاستخدام" : "Usage"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-3 text-start",
									children: isAr ? "الحالة" : "Status"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-3 text-end",
									children: isAr ? "إجراءات" : "Actions"
								})
							] })
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", {
							className: "divide-y divide-white/5",
							children: (data?.keys || []).length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tr", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
								colSpan: 6,
								className: "py-6 text-center text-[#94A3B8] font-sans",
								children: loading ? isAr ? "جاري التحميل..." : "Loading..." : isAr ? "لا توجد مفاتيح API بعد." : "No API keys created yet."
							}) }) : data.keys.map((k) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
									className: "py-2.5 px-3",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "font-sans font-bold text-[#F8FAFC]",
										children: k.name
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "text-[11px] text-[#94A3B8]",
										children: [k.keyPrefix, "•••"]
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
									className: "py-2.5 px-3 text-[11px] text-[#00E5FF]",
									children: k.scopes.join(", ")
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
									className: "py-2.5 px-3",
									children: [k.rateLimitPerMinute, "/m"]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
									className: "py-2.5 px-3",
									children: [
										k.totalRequests,
										" (",
										k.successCount,
										" ok / ",
										k.failureCount,
										" err)"
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
									className: "py-2.5 px-3",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: `rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${k.status === "active" ? "bg-[#00FF87]/15 text-[#00FF87]" : k.status === "revoked" ? "bg-red-500/15 text-red-300" : "bg-amber-400/15 text-amber-300"}`,
										children: k.status
									})
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
									className: "py-2.5 px-3 text-end",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "inline-flex items-center gap-1.5",
										children: [k.status !== "revoked" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											onClick: () => void handleToggleEnabled(k),
											title: k.enabled ? "Disable" : "Enable",
											className: "rounded-lg border border-white/10 p-1.5 text-[#CBD5E1] hover:border-[#00E5FF]/50 cursor-pointer",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Power, { className: "h-3.5 w-3.5" })
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											onClick: () => void handleRevoke(k),
											title: "Revoke",
											className: "rounded-lg border border-amber-400/25 p-1.5 text-amber-300 hover:bg-amber-400/10 cursor-pointer",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Ban, { className: "h-3.5 w-3.5" })
										})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											onClick: () => void handleDelete(k),
											title: "Delete",
											className: "rounded-lg border border-red-500/25 p-1.5 text-red-300 hover:bg-red-500/10 cursor-pointer",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "h-3.5 w-3.5" })
										})]
									})
								})
							] }, k.id))
						})]
					})
				})
			]
		}), data?.documentation && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "rounded-2xl border border-white/10 bg-[#0E1326] p-5 space-y-3",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center gap-2 text-sm font-bold text-[#F8FAFC]",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(BookOpen, { className: "h-4 w-4 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "توثيق API Gateway الموحّد" : "Unified API Gateway Documentation" })]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "rounded-lg bg-[#080B16] border border-white/10 px-3 py-2 text-xs font-mono-tabular text-[#00E5FF]",
					children: data.documentation.authHeader
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "space-y-2.5",
					children: data.documentation.endpoints.map((ep) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl border border-white/10 bg-[#080B16] p-3 space-y-1",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex flex-wrap items-center gap-2 text-xs font-mono-tabular",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "rounded bg-[#00FF87]/15 px-1.5 py-0.5 font-bold text-[#00FF87]",
										children: ep.method
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "font-bold text-[#F8FAFC]",
										children: ep.path
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "text-[#94A3B8]",
										children: ["scope: ", ep.scope]
									})
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[11px] text-[#94A3B8]",
								children: ep.params
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
								className: "block overflow-x-auto text-[11px] text-[#00E5FF]",
								children: ep.example
							})
						]
					}, ep.path))
				})
			]
		})]
	});
}
export { AdminApiGatewayPanel };
