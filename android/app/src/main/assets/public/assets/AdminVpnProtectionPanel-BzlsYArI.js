import { r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import { A as Shield, Gt as CircleX, It as Database, L as Search, M as ShieldAlert, Qt as ChevronDown, V as RefreshCw, W as Plus, Yt as ChevronUp, _n as require_react, ct as LockOpen, j as ShieldCheck, lt as LoaderCircle, pt as KeyRound, qt as CircleCheck, un as Ban, wt as Globe, y as Trash2 } from "./vendor-icons-BDpXabJv.js";
import { A as apiUrl, M as getAuthHeaders, P as readJsonSafe } from "./index-Dlnp3fb6.js";
import { t as require_jsx_runtime } from "./vendor-react-D7WaWjj5.js";
// src/components/AdminVpnBansSection.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
function AdminVpnBansSection({ authToken, maxVpnStrikes, onChanged }) {
	const [records, setRecords] = (0, import_react.useState)([]);
	const [bannedCount, setBannedCount] = (0, import_react.useState)(0);
	const [flaggedCount, setFlaggedCount] = (0, import_react.useState)(0);
	const [filter, setFilter] = (0, import_react.useState)("all");
	const [search, setSearch] = (0, import_react.useState)("");
	const [loading, setLoading] = (0, import_react.useState)(true);
	const [actionUserId, setActionUserId] = (0, import_react.useState)(null);
	const [expandedUserId, setExpandedUserId] = (0, import_react.useState)(null);
	const [notice, setNotice] = (0, import_react.useState)(null);
	const [error, setError] = (0, import_react.useState)(null);
	const loadAccounts = (0, import_react.useCallback)(async () => {
		setLoading(true);
		setError(null);
		try {
			const qs = new URLSearchParams({ filter });
			if (search.trim()) qs.set("search", search.trim());
			const res = await fetch(apiUrl(`/api/admin/vpn-protection/accounts?${qs.toString()}`), {
				cache: "no-store",
				credentials: "include",
				headers: getAuthHeaders(authToken)
			});
			const json = await readJsonSafe(res);
			if (!res.ok || !json.data) {
				setError(json.data?.error || json.error || "تعذّر جلب قائمة الحسابات المحظورة.");
				return;
			}
			setRecords(Array.isArray(json.data.records) ? json.data.records : []);
			setBannedCount(json.data.bannedUsersCount ?? 0);
			setFlaggedCount(json.data.flaggedUsersCount ?? 0);
		} catch {
			setError("خطأ في الاتصال أثناء جلب سجل الحظر الأمني.");
		} finally {
			setLoading(false);
		}
	}, [
		authToken,
		filter,
		search
	]);
	(0, import_react.useEffect)(() => {
		loadAccounts();
	}, [loadAccounts]);
	const handleUnban = async (rec) => {
		setActionUserId(rec.userId);
		setError(null);
		setNotice(null);
		try {
			const res = await fetch(apiUrl(`/api/admin/vpn-protection/accounts/${encodeURIComponent(rec.userId)}/unban`), {
				method: "POST",
				cache: "no-store",
				credentials: "include",
				headers: {
					"Content-Type": "application/json",
					...getAuthHeaders(authToken)
				},
				body: JSON.stringify({ resetStrikes: true })
			});
			const json = await readJsonSafe(res);
			if (!res.ok || !json.data?.ok) {
				setError(json.data?.error || json.error || "تعذّر رفع الحظر عن الحساب.");
				return;
			}
			setNotice(`تم رفع الحظر وتصفير محاولات VPN للحساب: ${rec.email || rec.username}`);
			await loadAccounts();
			onChanged?.();
		} catch {
			setError("تعذّر الاتصال بالخادم لرفع الحظر.");
		} finally {
			setActionUserId(null);
		}
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		dir: "rtl",
		className: "rounded-xl border border-red-500/30 bg-[#080B16]/80 p-4 sm:p-5 space-y-4",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex flex-wrap items-center justify-between gap-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "space-y-1",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-2 font-display text-sm font-bold text-[#F8FAFC]",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Ban, { className: "h-4 w-4 text-red-400 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "إدارة الحظر التلقائي ومحاولات VPN" })]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-[11px] text-[#94A3B8]",
						children: "حسابات الإدارة (Admin) مستثناة تلقائياً عبر التحقق من صلاحيات RBAC في الخادم مهما بلغ عدد المحاولات."
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center gap-2 text-xs",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: "rounded-lg border border-red-500/35 bg-red-500/12 px-2.5 py-1 font-mono-tabular font-bold text-red-300",
							children: ["محظورون: ", bannedCount]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: "rounded-lg border border-amber-400/35 bg-amber-500/12 px-2.5 py-1 font-mono-tabular font-bold text-amber-200",
							children: ["محاولات مسجلة: ", flaggedCount]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							disabled: loading,
							onClick: () => void loadAccounts(),
							className: "inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#0E1326] px-2.5 py-1.5 text-[11px] font-semibold text-[#F8FAFC] hover:border-[#00E5FF] cursor-pointer disabled:opacity-50",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: `h-3.5 w-3.5 ${loading ? "animate-spin" : ""}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "تحديث" })]
						})
					]
				})]
			}),
			notice && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-lg border border-[#00FF87]/40 bg-[#00FF87]/10 px-3 py-2 text-xs font-semibold text-[#00FF87] flex items-center gap-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-4 w-4 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: notice })]
			}),
			error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-300",
				children: error
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex flex-col sm:flex-row gap-2.5",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "flex flex-wrap gap-1.5",
					children: [
						{
							id: "all",
							label: "الكل"
						},
						{
							id: "banned",
							label: "المحظورون"
						},
						{
							id: "flagged",
							label: "لديهم محاولات"
						}
					].map((tab) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => setFilter(tab.id),
						className: `rounded-lg border px-3 py-1.5 text-xs font-bold cursor-pointer transition-colors ${filter === tab.id ? "border-[#00E5FF] bg-[#00E5FF]/15 text-[#00E5FF]" : "border-white/10 bg-[#0E1326] text-[#94A3B8] hover:text-[#F8FAFC]"}`,
						children: tab.label
					}, tab.id))
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "relative flex-1 min-w-0",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Search, { className: "pointer-events-none absolute top-1/2 -translate-y-1/2 start-3 h-3.5 w-3.5 text-[#94A3B8]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						type: "search",
						value: search,
						onChange: (e) => setSearch(e.target.value),
						placeholder: "ابحث بالبريد الإلكتروني أو اسم المستخدم أو السبب...",
						className: "w-full rounded-lg border border-white/10 bg-[#0E1326] py-1.5 ps-8 pe-3 text-xs text-[#F8FAFC] placeholder-[#64748B] focus:border-[#00E5FF] focus:outline-none"
					})]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "overflow-x-auto rounded-lg border border-white/10",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", {
					className: "w-full text-start text-xs",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", {
						className: "bg-[#0E1326] text-[#94A3B8] border-b border-white/10",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
								className: "px-3 py-2.5 text-start",
								children: "المستخدم"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
								className: "px-3 py-2.5 text-start",
								children: "الحالة"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
								className: "px-3 py-2.5 text-start",
								children: "محاولات VPN"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
								className: "px-3 py-2.5 text-start",
								children: "سبب الحظر / آخر رصد"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
								className: "px-3 py-2.5 text-start",
								children: "تاريخ الحظر"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
								className: "px-3 py-2.5 text-start",
								children: "إجراءات"
							})
						] })
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", {
						className: "divide-y divide-white/5",
						children: loading && records.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tr", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
							colSpan: 6,
							className: "px-4 py-6 text-center text-[#94A3B8]",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "inline h-4 w-4 animate-spin me-2 text-[#00E5FF]" }), "جاري تحميل السجل الأمني..."]
						}) }) : records.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tr", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
							colSpan: 6,
							className: "px-4 py-6 text-center text-[#94A3B8]",
							children: "لا توجد حسابات محظورة أو مخالفات VPN مسجلة حالياً."
						}) }) : records.map((rec) => {
							const isExpanded = expandedUserId === rec.userId;
							return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", {
								className: "align-top hover:bg-white/[0.02]",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
										className: "px-3 py-3 whitespace-nowrap",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "font-bold text-[#F8FAFC]",
											children: rec.username || "لاعب"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[11px] font-mono-tabular text-[#94A3B8]",
											dir: "ltr",
											children: rec.email
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
										className: "px-3 py-3 whitespace-nowrap",
										children: rec.banned ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: "inline-flex items-center gap-1 rounded border border-red-500/45 bg-red-500/15 px-2 py-0.5 text-[11px] font-bold text-red-300",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Ban, { className: "h-3 w-3" }), "محظور"]
										}) : rec.strikes > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "inline-flex items-center gap-1 rounded border border-amber-400/45 bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-200",
											children: "تحذير"
										}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: "inline-flex items-center gap-1 rounded border border-[#00FF87]/40 bg-[#00FF87]/10 px-2 py-0.5 text-[11px] font-bold text-[#00FF87]",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, { className: "h-3 w-3" }), "سليم"]
										})
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
										className: "px-3 py-3 font-mono-tabular whitespace-nowrap",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: rec.banned ? "text-red-300 font-bold" : "text-[#00E5FF] font-bold",
											children: [
												rec.strikes,
												" / ",
												maxVpnStrikes
											]
										})
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
										className: "px-3 py-3 max-w-[260px]",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[#E2E8F0] break-words",
											children: rec.banReason || (rec.lastStrikeReason ? `آخر رصد: ${rec.lastStrikeReason} (${rec.lastStrikeIpMasked || "hidden"})` : "—")
										}), isExpanded && rec.strikeHistory.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "mt-2.5 space-y-1.5 rounded-lg border border-white/10 bg-[#0E1326] p-2.5",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "text-[10px] font-bold text-[#00E5FF]",
												children: [
													"سجل المحاولات الأمنية (",
													rec.strikeHistory.length,
													")"
												]
											}), rec.strikeHistory.map((h) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex flex-wrap items-center justify-between gap-2 border-t border-white/5 pt-1.5 text-[10px]",
												children: [
													/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
														className: "font-mono-tabular text-amber-200 font-bold",
														children: [
															"#",
															h.strikeNumber,
															" · ",
															h.reason,
															" ",
															/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
																className: "text-[9px] font-semibold text-[#00E5FF]",
																children: [
																	"(",
																	h.eventSource === "login" ? "دخول" : "طلب",
																	")"
																]
															})
														]
													}),
													/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
														className: "font-mono-tabular text-[#94A3B8]",
														dir: "ltr",
														children: [
															h.ipMasked,
															" · ",
															h.provider
														]
													}),
													/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
														className: "font-mono-tabular text-[#64748B]",
														dir: "ltr",
														children: h.createdAt.slice(0, 19).replace("T", " ")
													})
												]
											}, h.id))]
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
										className: "px-3 py-3 font-mono-tabular text-[11px] text-[#94A3B8] whitespace-nowrap",
										dir: "ltr",
										children: rec.bannedAt ? rec.bannedAt.slice(0, 19).replace("T", " ") : rec.lastStrikeAt ? rec.lastStrikeAt.slice(0, 19).replace("T", " ") : "—"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
										className: "px-3 py-3 whitespace-nowrap",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex flex-wrap items-center gap-1.5",
											children: [rec.strikeHistory.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
												type: "button",
												onClick: () => setExpandedUserId((prev) => prev === rec.userId ? null : rec.userId),
												className: "inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#0E1326] px-2.5 py-1.5 text-[11px] font-semibold text-[#CBD5E1] hover:border-[#00E5FF] cursor-pointer",
												children: [isExpanded ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChevronUp, { className: "h-3.5 w-3.5" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChevronDown, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "السجل" })]
											}), (rec.banned || rec.strikes > 0) && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
												type: "button",
												disabled: actionUserId === rec.userId,
												onClick: () => void handleUnban(rec),
												className: "inline-flex items-center gap-1 rounded-lg border border-[#00FF87]/45 bg-[#00FF87]/15 px-2.5 py-1.5 text-[11px] font-bold text-[#00FF87] hover:bg-[#00FF87]/25 cursor-pointer disabled:opacity-50",
												children: [actionUserId === rec.userId ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3.5 w-3.5 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LockOpen, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: rec.banned ? "رفع الحظر" : "تصفير" })]
											})]
										})
									})
								]
							}, rec.userId);
						})
					})]
				})
			})
		]
	});
}
// src/components/AdminVpnProtectionPanel.tsx
var PROVIDER_OPTIONS = [
	{
		id: "proxycheck",
		label: "ProxyCheck.io (v2)",
		hint: "VPN, Proxy, Tor & Risk"
	},
	{
		id: "vpnapi",
		label: "VPNAPI.io",
		hint: "VPN, Proxy, Tor & Relay"
	},
	{
		id: "iphub",
		label: "IPHub (v2)",
		hint: "Hosting & Residential Classifier"
	},
	{
		id: "ipinfo",
		label: "IPInfo.io Privacy",
		hint: "VPN, Proxy, Tor & Hosting"
	},
	{
		id: "ipapi_is",
		label: "IPAPI.is",
		hint: "Datacenter, VPN, Proxy & Tor"
	}
];
function getReasonBadgeClass(reason) {
	switch (reason) {
		case "VPN": return "border-[#00FF87]/45 bg-[#00FF87]/15 text-[#00FF87]";
		case "PROXY": return "border-[#00E5FF]/45 bg-[#00E5FF]/15 text-[#00FF87]";
		case "TOR": return "border-red-400/50 bg-red-500/15 text-red-300";
		case "DATACENTER": return "border-amber-400/45 bg-amber-500/15 text-amber-300";
		case "ANONYMIZER": return "border-fuchsia-400/45 bg-fuchsia-500/15 text-fuchsia-300";
		case "MANUAL_BLOCK": return "border-red-500/50 bg-red-600/20 text-red-200";
		case "WHITELISTED": return "border-[#00FF87]/45 bg-[#00FF87]/15 text-[#00FF87]";
		case "ERROR_FAIL_OPEN": return "border-amber-400/40 bg-amber-500/10 text-amber-200";
		default: return "border-[#00E5FF]/40 bg-[#00E5FF]/15 text-[#00E5FF]";
	}
}
function AdminVpnProtectionPanel({ authToken }) {
	const [overview, setOverview] = (0, import_react.useState)(null);
	const [loading, setLoading] = (0, import_react.useState)(true);
	const [saving, setSaving] = (0, import_react.useState)(false);
	const [error, setError] = (0, import_react.useState)(null);
	const [notice, setNotice] = (0, import_react.useState)(null);
	const [enabled, setEnabled] = (0, import_react.useState)(false);
	const [blockVpn, setBlockVpn] = (0, import_react.useState)(true);
	const [blockProxy, setBlockProxy] = (0, import_react.useState)(true);
	const [blockTor, setBlockTor] = (0, import_react.useState)(true);
	const [blockDatacenter, setBlockDatacenter] = (0, import_react.useState)(true);
	const [blockAnonymizer, setBlockAnonymizer] = (0, import_react.useState)(true);
	const [provider, setProvider] = (0, import_react.useState)("proxycheck");
	const [apiKeyInput, setApiKeyInput] = (0, import_react.useState)("");
	const [timeoutMs, setTimeoutMs] = (0, import_react.useState)(3500);
	const [cacheTtlSeconds, setCacheTtlSeconds] = (0, import_react.useState)(1800);
	const [maxVpnStrikes, setMaxVpnStrikes] = (0, import_react.useState)(3);
	const [strikeCooldownMinutes, setStrikeCooldownMinutes] = (0, import_react.useState)(15);
	const [whitelistIp, setWhitelistIp] = (0, import_react.useState)("");
	const [manualBlockIp, setManualBlockIp] = (0, import_react.useState)("");
	const [manualBlockReason, setManualBlockReason] = (0, import_react.useState)("");
	const [testIpInput, setTestIpInput] = (0, import_react.useState)("");
	const [testingIp, setTestingIp] = (0, import_react.useState)(false);
	const [testResult, setTestResult] = (0, import_react.useState)(null);
	const [clearingCache, setClearingCache] = (0, import_react.useState)(false);
	const syncDraft = (0, import_react.useCallback)((data) => {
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
	const loadOverview = (0, import_react.useCallback)(async () => {
		setLoading(true);
		setError(null);
		try {
			const res = await fetch(apiUrl("/api/admin/vpn-protection"), {
				cache: "no-store",
				credentials: "include",
				headers: getAuthHeaders(authToken)
			});
			const json = await readJsonSafe(res);
			if (!res.ok || !json.data?.vpnProtection) {
				setError(json.data?.error || json.error || "Failed to load VPN & Proxy protection settings.");
				return;
			}
			setOverview(json.data.vpnProtection);
			syncDraft(json.data.vpnProtection);
		} catch {
			setError("Network error while loading VPN & Proxy protection.");
		} finally {
			setLoading(false);
		}
	}, [authToken, syncDraft]);
	(0, import_react.useEffect)(() => {
		loadOverview();
	}, [loadOverview]);
	const showTempNotice = (msg) => {
		setNotice(msg);
		setError(null);
		setTimeout(() => {
			setNotice((prev) => prev === msg ? null : prev);
		}, 4500);
	};
	const handleSaveConfig = async (overrides) => {
		setSaving(true);
		setError(null);
		try {
			const body = {
				enabled: overrides?.enabled ?? enabled,
				blockVpn,
				blockProxy,
				blockTor,
				blockDatacenter,
				blockAnonymizer,
				provider,
				timeoutMs: Math.min(Math.max(Number(timeoutMs) || 3500, 1500), 6e3),
				cacheTtlSeconds: Math.min(Math.max(Number(cacheTtlSeconds) || 1800, 60), 86400),
				maxVpnStrikes: Math.min(Math.max(Math.floor(Number(maxVpnStrikes) || 3), 2), 10),
				strikeCooldownMinutes: Math.min(Math.max(Math.floor(Number(strikeCooldownMinutes) || 15), 1), 120)
			};
			if (overrides?.clearApiKey) body.clearApiKey = true;
			else if (apiKeyInput.trim()) body.apiKey = apiKeyInput.trim();
			const res = await fetch(apiUrl("/api/admin/vpn-protection/config"), {
				method: "PUT",
				cache: "no-store",
				credentials: "include",
				headers: {
					"Content-Type": "application/json",
					...getAuthHeaders(authToken)
				},
				body: JSON.stringify(body)
			});
			const json = await readJsonSafe(res);
			if (!res.ok || !json.data?.vpnProtection) {
				setError(json.data?.error || json.error || "Could not save VPN protection configuration.");
				return;
			}
			setOverview(json.data.vpnProtection);
			syncDraft(json.data.vpnProtection);
			setApiKeyInput("");
			showTempNotice(overrides?.clearApiKey ? "Stored API key cleared and cache flushed." : "VPN & Proxy protection configuration saved.");
		} catch {
			setError("Failed to save VPN protection settings.");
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
			const res = await fetch(apiUrl("/api/admin/vpn-protection/whitelist"), {
				method: "POST",
				cache: "no-store",
				credentials: "include",
				headers: {
					"Content-Type": "application/json",
					...getAuthHeaders(authToken)
				},
				body: JSON.stringify({ ip })
			});
			const json = await readJsonSafe(res);
			if (!res.ok || !json.data?.vpnProtection) {
				setError(json.data?.error || json.error || "Could not add IP to whitelist.");
				return;
			}
			setOverview(json.data.vpnProtection);
			setWhitelistIp("");
			showTempNotice(`Whitelisted ${ip}.`);
		} finally {
			setSaving(false);
		}
	};
	const handleRemoveWhitelist = async (ip) => {
		setSaving(true);
		setError(null);
		try {
			const res = await fetch(apiUrl(`/api/admin/vpn-protection/whitelist/${encodeURIComponent(ip)}`), {
				method: "DELETE",
				cache: "no-store",
				credentials: "include",
				headers: getAuthHeaders(authToken)
			});
			const json = await readJsonSafe(res);
			if (!res.ok || !json.data?.vpnProtection) {
				setError(json.data?.error || json.error || "Could not remove IP from whitelist.");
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
			const res = await fetch(apiUrl("/api/admin/vpn-protection/blocklist"), {
				method: "POST",
				cache: "no-store",
				credentials: "include",
				headers: {
					"Content-Type": "application/json",
					...getAuthHeaders(authToken)
				},
				body: JSON.stringify({
					ip,
					reason: manualBlockReason.trim() || "Manually blocked by administrator"
				})
			});
			const json = await readJsonSafe(res);
			if (!res.ok || !json.data?.vpnProtection) {
				setError(json.data?.error || json.error || "Could not block IP address.");
				return;
			}
			setOverview(json.data.vpnProtection);
			setManualBlockIp("");
			setManualBlockReason("");
			showTempNotice(`Manually blocked ${ip} (HTTP 403).`);
		} finally {
			setSaving(false);
		}
	};
	const handleRemoveManualBlock = async (ip) => {
		setSaving(true);
		setError(null);
		try {
			const res = await fetch(apiUrl(`/api/admin/vpn-protection/blocklist/${encodeURIComponent(ip)}`), {
				method: "DELETE",
				cache: "no-store",
				credentials: "include",
				headers: getAuthHeaders(authToken)
			});
			const json = await readJsonSafe(res);
			if (!res.ok || !json.data?.vpnProtection) {
				setError(json.data?.error || json.error || "Could not unblock IP address.");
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
			const res = await fetch(apiUrl("/api/admin/vpn-protection/test-ip"), {
				method: "POST",
				cache: "no-store",
				credentials: "include",
				headers: {
					"Content-Type": "application/json",
					...getAuthHeaders(authToken)
				},
				body: JSON.stringify({ ip })
			});
			const json = await readJsonSafe(res);
			if (!res.ok || !json.data?.result) {
				setError(json.data?.error || json.error || "Failed to test IP address.");
				return;
			}
			setTestResult(json.data.result);
		} catch {
			setError("Network error while testing IP address.");
		} finally {
			setTestingIp(false);
		}
	};
	const handleClearCache = async () => {
		setClearingCache(true);
		setError(null);
		try {
			const res = await fetch(apiUrl("/api/admin/vpn-protection/cache/clear"), {
				method: "POST",
				cache: "no-store",
				credentials: "include",
				headers: getAuthHeaders(authToken)
			});
			const json = await readJsonSafe(res);
			if (!res.ok) {
				setError(json.data?.error || json.error || "Failed to clear IP intelligence cache.");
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
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "rounded-2xl border border-[#00E5FF]/35 bg-[#0E1326] p-5 space-y-5",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-white/10 pb-4",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-start gap-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: `h-12 w-12 shrink-0 rounded-xl border flex items-center justify-center ${enabled ? "border-[#00FF87]/45 bg-[#00FF87]/12 text-[#00FF87]" : "border-[#00FF87]/40 bg-[#00FF87]/12 text-[#00FF87]"}`,
						children: enabled ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, { className: "h-6 w-6" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldAlert, { className: "h-6 w-6" })
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap items-center gap-2",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
								className: "font-display text-base font-bold text-[#F8FAFC]",
								children: "VPN & Proxy Protection Shield"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: `rounded-md border px-2 py-0.5 font-mono-tabular text-[10px] font-bold uppercase ${enabled ? "border-[#00FF87]/45 bg-[#00FF87]/15 text-[#00FF87]" : "border-white/10 bg-white/5 text-[#94A3B8]"}`,
								children: enabled ? "ENFORCING HTTP 403" : "STANDBY (OFF)"
							}),
							cfg && !cfg.hasApiKey && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "rounded-md border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 font-mono-tabular text-[10px] font-bold text-amber-300",
								children: "API KEY NEEDED (FAIL-OPEN)"
							})
						]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-xs text-[#94A3B8] mt-1",
						children: "Server-side middleware protecting homepage, login, UID lookup, dashboard, and all API routes. Returns HTTP 403 immediately for blocked connections."
					})] })]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex flex-wrap items-center gap-2",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							disabled: loading,
							onClick: () => void loadOverview(),
							className: "min-h-[38px] rounded-xl border border-white/10 bg-[#080B16] px-3.5 py-1.5 text-xs font-medium text-[#F8FAFC] hover:border-[#00E5FF] flex items-center gap-1.5 cursor-pointer",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: `h-3.5 w-3.5 ${loading ? "animate-spin" : ""}` }), "Refresh"]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							disabled: clearingCache,
							onClick: () => void handleClearCache(),
							className: "min-h-[38px] rounded-xl border border-[#00E5FF]/40 bg-[#00E5FF]/15 px-3.5 py-1.5 text-xs font-medium text-[#93C5FD] hover:border-[#00E5FF] flex items-center gap-1.5 cursor-pointer",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Database, { className: "h-3.5 w-3.5" }),
								"Clear Cache (",
								overview?.cacheSize ?? 0,
								")"
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							disabled: saving,
							onClick: () => void handleSaveConfig({ enabled: !enabled }),
							className: `min-h-[38px] rounded-xl px-4 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer ${enabled ? "border border-[#00FF87]/50 bg-[#00FF87]/20 text-[#00FF87] hover:bg-[#00FF87]/30" : "bg-gradient-to-r from-[#00FF87] via-[#00E5FF] to-[#00E5FF] text-[#080B16]"}`,
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Shield, { className: "h-3.5 w-3.5" }), enabled ? "Disable Shield" : "Enable Shield"]
						})
					]
				})]
			}),
			error && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-xl border border-red-400/40 bg-red-500/12 px-4 py-2.5 text-xs text-red-200 flex items-center gap-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleX, { className: "h-4 w-4 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: error })]
			}),
			notice && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-xl border border-[#00FF87]/40 bg-[#00FF87]/12 px-4 py-2.5 text-xs text-[#00FF87] flex items-center gap-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-4 w-4 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: notice })]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3",
				children: [
					{
						label: "Total Checks",
						value: stats?.totalChecks ?? 0,
						color: "text-[#00E5FF]"
					},
					{
						label: "Total Blocked",
						value: stats?.totalBlocked ?? 0,
						color: "text-[#00FF87]"
					},
					{
						label: "VPN / Proxy",
						value: (stats?.vpnBlocked ?? 0) + (stats?.proxyBlocked ?? 0),
						color: "text-[#00FF87]"
					},
					{
						label: "Tor Exit Nodes",
						value: stats?.torBlocked ?? 0,
						color: "text-red-300"
					},
					{
						label: "Datacenter IPs",
						value: stats?.datacenterBlocked ?? 0,
						color: "text-amber-300"
					},
					{
						label: "Cache Hits",
						value: stats?.cacheHits ?? 0,
						color: "text-[#00FF87]"
					}
				].map((kpi) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "rounded-xl border border-white/10 bg-[#080B16]/85 p-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "text-[10px] uppercase tracking-wider text-[#94A3B8]",
						children: kpi.label
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: `font-mono-tabular text-lg font-bold mt-1 ${kpi.color}`,
						children: kpi.value.toLocaleString()
					})]
				}, kpi.label))
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid grid-cols-1 xl:grid-cols-2 gap-4",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "rounded-xl border border-white/10 bg-[#080B16]/75 p-4 space-y-3",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "font-display text-xs font-bold uppercase tracking-wider text-[#00E5FF]",
							children: "Network Blocking Rules"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs",
							children: [
								{
									label: "Block Commercial VPNs",
									checked: blockVpn,
									set: setBlockVpn
								},
								{
									label: "Block HTTP/SOCKS Proxies",
									checked: blockProxy,
									set: setBlockProxy
								},
								{
									label: "Block Tor Exit Nodes",
									checked: blockTor,
									set: setBlockTor
								},
								{
									label: "Block Datacenter / Hosting IPs",
									checked: blockDatacenter,
									set: setBlockDatacenter
								},
								{
									label: "Block Anonymizers / Relays",
									checked: blockAnonymizer,
									set: setBlockAnonymizer
								}
							].map((rule) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: "flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#0E1326] px-3 py-2.5 cursor-pointer hover:border-[#00E5FF]/40",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[#E2E8F0]",
									children: rule.label
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "checkbox",
									checked: rule.checked,
									onChange: (e) => rule.set(e.target.checked),
									className: "h-4 w-4 accent-[#00E5FF]"
								})]
							}, rule.label))
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "grid grid-cols-2 gap-3 pt-2 text-xs",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "block text-[#94A3B8] mb-1",
									children: "Timeout (ms)"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "number",
									min: 1500,
									max: 6e3,
									step: 250,
									value: timeoutMs,
									onChange: (e) => setTimeoutMs(Number(e.target.value) || 3500),
									className: "w-full rounded-lg border border-white/10 bg-[#0E1326] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
								})] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "block text-[#94A3B8] mb-1",
									children: "Cache TTL (sec)"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "number",
									min: 60,
									max: 86400,
									step: 60,
									value: cacheTtlSeconds,
									onChange: (e) => setCacheTtlSeconds(Number(e.target.value) || 1800),
									className: "w-full rounded-lg border border-white/10 bg-[#0E1326] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
								})] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "block text-[#94A3B8] mb-1",
									children: "حد المحاولات قبل الحظر التلقائي"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "number",
									min: 2,
									max: 10,
									step: 1,
									value: maxVpnStrikes,
									onChange: (e) => setMaxVpnStrikes(Number(e.target.value) || 3),
									className: "w-full rounded-lg border border-white/10 bg-[#0E1326] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
								})] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "block text-[#94A3B8] mb-1",
									children: "مهلة منع تكرار العد (دقائق)"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "number",
									min: 1,
									max: 120,
									step: 1,
									value: strikeCooldownMinutes,
									onChange: (e) => setStrikeCooldownMinutes(Number(e.target.value) || 15),
									className: "w-full rounded-lg border border-white/10 bg-[#0E1326] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
								})] })
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "text-[11px] text-[#94A3B8]",
							children: [
								"Trusted reverse-proxy hops: ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "font-mono-tabular text-[#F8FAFC]",
									children: overview?.trustedProxyHops ?? 1
								}),
								" · ",
								"Fail-open API errors: ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "font-mono-tabular text-amber-300",
									children: stats?.apiErrors ?? 0
								})
							]
						})
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "rounded-xl border border-white/10 bg-[#080B16]/75 p-4 space-y-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center justify-between gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "font-display text-xs font-bold uppercase tracking-wider text-[#00FF87] flex items-center gap-1.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Globe, { className: "h-3.5 w-3.5" }), "IP Intelligence Provider"]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: "font-mono-tabular text-[10px] text-[#94A3B8]",
							children: [
								"Key:",
								" ",
								cfg?.hasApiKey ? `Configured (${cfg.apiKeySource === "env" ? "ENV" : "ENCRYPTED"} ····${cfg.apiKeyLast4 || "****"})` : "Not configured"
							]
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "text-xs space-y-3",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "block text-[#94A3B8] mb-1",
								children: "Detection Provider"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
								value: provider,
								onChange: (e) => setProvider(e.target.value),
								className: "w-full rounded-lg border border-white/10 bg-[#0E1326] px-3 py-2 text-[#F8FAFC]",
								children: PROVIDER_OPTIONS.map((opt) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("option", {
									value: opt.id,
									children: [
										opt.label,
										" — ",
										opt.hint
									]
								}, opt.id))
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
									className: "block text-[#94A3B8] mb-1 flex items-center gap-1.5",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KeyRound, { className: "h-3.5 w-3.5 text-[#00E5FF]" }), "Provider API Key (write-only, encrypted at rest)"]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex gap-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "password",
										autoComplete: "new-password",
										value: apiKeyInput,
										onChange: (e) => setApiKeyInput(e.target.value),
										placeholder: cfg?.hasApiKey ? "Enter new key to replace..." : "Paste provider API key...",
										className: "flex-1 min-w-0 rounded-lg border border-white/10 bg-[#0E1326] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
									}), cfg?.apiKeySource === "encrypted_db" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										disabled: saving,
										onClick: () => void handleSaveConfig({ clearApiKey: true }),
										className: "rounded-lg border border-red-400/40 bg-red-500/15 px-3 py-2 text-red-300 hover:bg-red-500/25 cursor-pointer shrink-0",
										title: "Clear stored API key",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "h-3.5 w-3.5" })
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
									className: "text-[10px] text-[#94A3B8] mt-1",
									children: [
										"Keys are AES-256-GCM encrypted on the server and never sent back to the browser. You can also set",
										" ",
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
											className: "text-[#00E5FF]",
											children: "VPN_DETECTION_API_KEY"
										}),
										" in environment variables."
									]
								})
							] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "flex justify-end pt-1",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									disabled: saving,
									onClick: () => void handleSaveConfig(),
									className: "min-h-[40px] rounded-lg bg-[#00E5FF] hover:bg-[#00FF87] px-5 py-2 text-xs font-bold text-[#080B16] flex items-center gap-2 cursor-pointer transition-colors",
									children: [saving && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3.5 w-3.5 animate-spin" }), "Save VPN Protection Settings"]
								})
							})
						]
					})]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-xl border border-[#00E5FF]/25 bg-[#080B16]/75 p-4 space-y-3",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "font-display text-xs font-bold uppercase tracking-wider text-[#00E5FF] flex items-center gap-1.5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Search, { className: "h-3.5 w-3.5" }), "Live IP Reputation Test (Dry Run)"]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-col sm:flex-row gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							value: testIpInput,
							onChange: (e) => setTestIpInput(e.target.value),
							placeholder: "Enter IPv4 or IPv6 address (e.g. 1.1.1.1 or 8.8.8.8)...",
							className: "flex-1 min-w-0 rounded-lg border border-white/10 bg-[#0E1326] px-3 py-2 font-mono-tabular text-xs text-[#F8FAFC] min-h-[40px]"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							disabled: testingIp || !testIpInput.trim(),
							onClick: () => void handleTestIp(),
							className: "min-h-[40px] rounded-xl bg-[#00E5FF] px-4 py-2 text-xs font-bold text-[#080B16] flex items-center justify-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50",
							children: [testingIp ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3.5 w-3.5 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Search, { className: "h-3.5 w-3.5" }), "Test IP"]
						})]
					}),
					testResult && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: `rounded-lg border p-3 text-xs flex flex-wrap items-center justify-between gap-2 ${testResult.blocked ? "border-[#00FF87]/45 bg-[#00FF87]/10 text-[#F8FAFC]" : "border-[#00FF87]/40 bg-[#00FF87]/10 text-[#F8FAFC]"}`,
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "space-y-0.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex flex-wrap items-center gap-2 font-mono-tabular",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "font-bold",
										children: testResult.ip
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: `rounded border px-1.5 py-0.5 text-[10px] font-bold ${getReasonBadgeClass(testResult.reason)}`,
										children: testResult.blocked ? `BLOCKED · ${testResult.reason}` : testResult.reason
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "text-[#94A3B8]",
										children: ["via ", testResult.provider]
									}),
									testResult.country && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[#00E5FF]",
										children: testResult.country
									}),
									testResult.asn && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[#94A3B8]",
										children: testResult.asn
									})
								]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[#CBD5E1]",
								children: testResult.detail
							})]
						})
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid grid-cols-1 lg:grid-cols-2 gap-4",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "rounded-xl border border-white/10 bg-[#080B16]/75 p-4 space-y-3 text-xs",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "font-display text-xs font-bold uppercase tracking-wider text-[#00FF87] flex items-center gap-1.5",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, { className: "h-3.5 w-3.5" }),
								"Trusted IP Whitelist (",
								cfg?.whitelistedIps.length ?? 0,
								")"
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								value: whitelistIp,
								onChange: (e) => setWhitelistIp(e.target.value),
								placeholder: "Trusted IPv4 / IPv6...",
								className: "flex-1 min-w-0 rounded-lg border border-white/10 bg-[#0E1326] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								disabled: saving || !whitelistIp.trim(),
								onClick: () => void handleAddWhitelist(),
								className: "rounded-lg border border-[#00FF87]/40 bg-[#00FF87]/15 px-3 py-2 font-bold text-[#00FF87] flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-50",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, { className: "h-3.5 w-3.5" }), "Add"]
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap gap-2 max-h-36 overflow-y-auto",
							children: [cfg?.whitelistedIps.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-[#94A3B8]",
								children: "No whitelisted IPs yet."
							}), cfg?.whitelistedIps.map((ip) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => void handleRemoveWhitelist(ip),
								className: "rounded-lg border border-[#00FF87]/35 bg-[#00FF87]/10 px-2.5 py-1 font-mono-tabular text-[#00FF87] hover:bg-red-500/20 hover:border-red-400/40 hover:text-red-200 cursor-pointer",
								title: "Remove from whitelist",
								children: [ip, " ×"]
							}, ip))]
						})
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "rounded-xl border border-white/10 bg-[#080B16]/75 p-4 space-y-3 text-xs",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "font-display text-xs font-bold uppercase tracking-wider text-[#00FF87] flex items-center gap-1.5",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Ban, { className: "h-3.5 w-3.5" }),
								"Manual IP Blocklist (",
								cfg?.manualBlockedIps.length ?? 0,
								")"
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-col sm:flex-row gap-2",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									value: manualBlockIp,
									onChange: (e) => setManualBlockIp(e.target.value),
									placeholder: "IP to block...",
									className: "sm:w-40 rounded-lg border border-white/10 bg-[#0E1326] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									value: manualBlockReason,
									onChange: (e) => setManualBlockReason(e.target.value),
									placeholder: "Reason (e.g. Abuse / Proxy)...",
									className: "flex-1 min-w-0 rounded-lg border border-white/10 bg-[#0E1326] px-3 py-2 text-[#F8FAFC]"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									disabled: saving || !manualBlockIp.trim(),
									onClick: () => void handleAddManualBlock(),
									className: "rounded-lg border border-[#00FF87]/45 bg-[#00FF87]/20 px-3 py-2 font-bold text-[#00FF87] flex items-center justify-center gap-1 cursor-pointer shrink-0 disabled:opacity-50",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Ban, { className: "h-3.5 w-3.5" }), "Block"]
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "space-y-1.5 max-h-36 overflow-y-auto",
							children: [cfg?.manualBlockedIps.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-[#94A3B8]",
								children: "No manually blocked IPs."
							}), cfg?.manualBlockedIps.map((entry) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center justify-between gap-2 rounded-lg border border-[#00FF87]/30 bg-[#00FF87]/10 px-2.5 py-1.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "min-w-0",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "font-mono-tabular font-bold text-[#00FF87]",
										children: entry.ip
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[#CBD5E1] ml-2 truncate",
										children: entry.reason
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => void handleRemoveManualBlock(entry.ip),
									className: "text-[11px] font-semibold text-[#94A3B8] hover:text-[#00FF87] cursor-pointer shrink-0",
									children: "Unblock"
								})]
							}, entry.ip))]
						})
					]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-xl border border-white/10 bg-[#080B16]/75 overflow-hidden",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "px-4 py-3 border-b border-white/10 flex items-center justify-between",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "font-display text-xs font-bold uppercase tracking-wider text-[#F8FAFC]",
						children: "Recent Blocked Connections"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "font-mono-tabular text-[11px] text-[#94A3B8]",
						children: [
							"Showing ",
							overview?.recentLogs.length ?? 0,
							" latest events"
						]
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "overflow-x-auto",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", {
						className: "w-full text-left text-xs",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", {
							className: "bg-[#0E1326] text-[#94A3B8] border-b border-white/10",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-4 py-2.5",
									children: "Time (UTC)"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-4 py-2.5",
									children: "Masked IP"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-4 py-2.5",
									children: "Reason"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-4 py-2.5",
									children: "Provider / Origin"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-4 py-2.5",
									children: "Route"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-4 py-2.5",
									children: "Detail"
								})
							] })
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", {
							className: "divide-y divide-white/5",
							children: (overview?.recentLogs.length ?? 0) === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tr", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
								colSpan: 6,
								className: "px-4 py-6 text-center text-[#94A3B8]",
								children: "No blocked VPN or Proxy attempts recorded yet."
							}) }) : overview.recentLogs.map((log) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", {
								className: "hover:bg-white/[0.02]",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
										className: "px-4 py-2.5 font-mono-tabular text-[#94A3B8] whitespace-nowrap",
										children: log.createdAt.slice(0, 19).replace("T", " ")
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
										className: "px-4 py-2.5 font-mono-tabular text-[#F8FAFC] whitespace-nowrap",
										children: log.ipMasked
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
										className: "px-4 py-2.5 whitespace-nowrap",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: `rounded border px-2 py-0.5 font-mono-tabular text-[10px] font-bold ${getReasonBadgeClass(log.reason)}`,
											children: log.reason
										})
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
										className: "px-4 py-2.5 text-[#CBD5E1] whitespace-nowrap",
										children: [
											log.provider,
											log.country ? ` · ${log.country}` : "",
											log.asn ? ` (${log.asn})` : ""
										]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
										className: "px-4 py-2.5 font-mono-tabular text-[#00E5FF] max-w-[180px] truncate",
										children: [log.method ? `${log.method} ` : "", log.path || "-"]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
										className: "px-4 py-2.5 text-[#94A3B8] max-w-[260px] truncate",
										children: log.detail
									})
								]
							}, log.id))
						})]
					})
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(AdminVpnBansSection, {
				authToken,
				maxVpnStrikes: overview?.config.maxVpnStrikes ?? maxVpnStrikes,
				onChanged: () => void loadOverview()
			})
		]
	});
}
export { AdminVpnProtectionPanel };
