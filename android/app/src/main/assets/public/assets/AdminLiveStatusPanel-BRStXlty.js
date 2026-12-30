import { A as Shield, F as Server, Gt as CircleX, It as Database, Ut as Clock, V as RefreshCw, gn as Activity, lt as LoaderCircle, qt as CircleCheck, s as WifiOff, v as TriangleAlert } from "./vendor-icons-BDpXabJv.js";
import { t as require_jsx_runtime } from "./vendor-react-D7WaWjj5.js";
// src/components/AdminLiveStatusPanel.tsx
var import_jsx_runtime = require_jsx_runtime();
function formatUtcShort(iso) {
	if (!iso) return "—";
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return "—";
	const [date, timeFull] = d.toISOString().split("T");
	return `${date} ${timeFull.slice(0, 8)} UTC`;
}
function getStateVisual(state) {
	switch (state) {
		case "ONLINE": return {
			label: "ONLINE",
			textClass: "text-[#00E5FF]",
			borderClass: "border-[#00E5FF]/40",
			bgClass: "bg-[#00E5FF]/10",
			icon: CircleCheck
		};
		case "DEGRADED": return {
			label: "DEGRADED",
			textClass: "text-amber-300",
			borderClass: "border-amber-400/45",
			bgClass: "bg-amber-500/10",
			icon: TriangleAlert
		};
		case "CHECKING": return {
			label: "CHECKING",
			textClass: "text-[#00FF87]",
			borderClass: "border-[#00E5FF]/45",
			bgClass: "bg-[#00E5FF]/12",
			icon: LoaderCircle
		};
		default: return {
			label: "OFFLINE",
			textClass: "text-[#00FF87]",
			borderClass: "border-[#00FF87]/45",
			bgClass: "bg-[#00FF87]/10",
			icon: CircleX
		};
	}
}
function ProviderStatusCard({ node, effectiveState, primary = false, lang = "en" }) {
	const vis = getStateVisual(effectiveState);
	const StateIcon = vis.icon;
	const roleText = node.role === "primary" ? lang === "ar" ? "المزوّد الأساسي" : "PRIMARY PROVIDER" : node.role === "core" ? lang === "ar" ? "خدمة أساسية" : "CORE SERVICE" : lang === "ar" ? "مزوّد مكمّل (اختياري)" : "SUPPLEMENTARY";
	const CardIcon = node.id === "database" ? Database : node.id === "backend" ? Activity : node.role === "primary" ? Shield : Server;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: `rounded-2xl p-4 flex flex-col gap-3 transition-all ${primary ? "border border-[#00E5FF]/50 bg-gradient-to-br from-[#131A35] via-[#0E1326] to-[#080B16] shadow-[0_0_28px_-10px_rgba(0,229,255,0.40)] lg:col-span-2" : "border border-[#00E5FF]/25 bg-[#0E1326]/95 hover:border-[#00E5FF]/50"}`,
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex items-start justify-between gap-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center gap-2.5 min-w-0",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: `h-9 w-9 rounded-xl flex items-center justify-center shrink-0 border ${primary ? "border-[#00E5FF]/45 bg-[#00E5FF]/12 text-[#00E5FF]" : "border-[#00E5FF]/35 bg-[#00E5FF]/12 text-[#00FF87]"}`,
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CardIcon, { className: "h-4 w-4" })
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "min-w-0",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: `text-[10px] font-bold uppercase tracking-wider ${primary ? "text-[#00E5FF]" : "text-[#94A3B8]"}`,
								children: roleText
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-sm font-bold text-[#F8FAFC] truncate",
								children: node.name
							}),
							node.endpointLabel && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[11px] font-mono-tabular text-[#94A3B8] truncate",
								children: node.endpointLabel
							})
						]
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: `inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-extrabold font-mono-tabular shrink-0 ${vis.bgClass} ${vis.borderClass} ${vis.textClass}`,
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(StateIcon, { className: `h-3.5 w-3.5 ${effectiveState === "CHECKING" ? "animate-spin" : ""}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: vis.label })]
				})]
			}),
			node.id === "nexff" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid grid-cols-2 gap-2 text-[11px] font-mono-tabular",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "rounded-lg border border-white/10 bg-[#080B16]/85 px-2.5 py-1.5 flex items-center justify-between",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "text-[#94A3B8]",
						children: "Health"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: node.healthStatus === "ok" ? "text-[#00E5FF] font-bold" : node.healthStatus === "error" ? "text-[#00FF87] font-bold" : "text-amber-300",
						children: node.healthStatus === "ok" ? node.healthHttpStatus ? `${node.healthHttpStatus} OK` : "OK" : node.healthStatus === "error" ? "FAIL" : "UNTESTED"
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "rounded-lg border border-white/10 bg-[#080B16]/85 px-2.5 py-1.5 flex items-center justify-between",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "text-[#94A3B8]",
						children: "Lookup"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: node.lookupStatus === "ok" ? "text-[#00E5FF] font-bold" : node.lookupStatus === "timeout" ? "text-amber-300 font-bold" : node.lookupStatus === "error" ? "text-[#00FF87] font-bold" : "text-[#94A3B8]",
						children: node.lookupStatus === "ok" ? "OK" : node.lookupStatus === "timeout" ? "504 TIMEOUT" : node.lookupStatus === "error" ? node.httpStatus ? `HTTP ${node.httpStatus}` : "ERROR" : "UNTESTED"
					})]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid grid-cols-2 gap-2 text-[11px] font-mono-tabular",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "rounded-lg border border-white/8 bg-[#080B16]/70 px-2.5 py-1.5",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "text-[10px] text-[#94A3B8]",
						children: lang === "ar" ? "زمن الاستجابة" : "Latency"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "text-[#F8FAFC] font-bold",
						children: node.latencyMs !== null && node.latencyMs !== void 0 ? `${node.latencyMs} ms` : "—"
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "rounded-lg border border-white/8 bg-[#080B16]/70 px-2.5 py-1.5",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "text-[10px] text-[#94A3B8]",
						children: "HTTP Status"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "text-[#F8FAFC] font-bold",
						children: node.httpStatus !== null && node.httpStatus !== void 0 ? node.httpStatus : "—"
					})]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "space-y-1 text-[11px] font-mono-tabular text-[#94A3B8] border-t border-white/8 pt-2.5",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center justify-between gap-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "inline-flex items-center gap-1",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Clock, { className: "h-3 w-3 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [lang === "ar" ? "آخر فحص" : "Last checked", ":"] })]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "text-[#E2E8F0]",
						children: formatUtcShort(node.lastCheckedAt)
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center justify-between gap-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "inline-flex items-center gap-1",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-3 w-3 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [lang === "ar" ? "آخر اتصال ناجح" : "Last connected", ":"] })]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "text-[#00E5FF]",
						children: formatUtcShort(node.lastConnectedAt)
					})]
				})]
			}),
			node.reason && effectiveState !== "ONLINE" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "rounded-lg border border-white/10 bg-[#080B16]/90 px-3 py-2 text-[11px] text-[#CBD5E1] leading-snug",
				children: node.reason
			})
		]
	});
}
function AdminLiveStatusPanel({ statusReport, checking, fetchFailed, lastClientCheckedAt, onRefreshLive, lang = "en" }) {
	const backendEffective = fetchFailed ? "OFFLINE" : checking && !statusReport ? "CHECKING" : statusReport?.backend.status || "CHECKING";
	const backendVis = getStateVisual(backendEffective);
	const BackendIcon = fetchFailed ? WifiOff : backendVis.icon;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		className: "rounded-2xl border border-[#00E5FF]/30 bg-gradient-to-br from-[#0E1326] to-[#080B16] p-4 sm:p-5 space-y-4",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex flex-wrap items-center justify-between gap-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "space-y-1 min-w-0",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Activity, { className: "h-4 w-4 text-[#00E5FF] shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
							className: "font-display text-sm sm:text-base font-bold text-[#F8FAFC]",
							children: lang === "ar" ? "حالة الاتصال والمزوّدين المباشرة" : lang === "fr" ? "Statut en direct des services et fournisseurs" : "Live Service & Independent Provider Status"
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-[11px] text-[#94A3B8]",
						children: lang === "ar" ? "فحص مستقل لكل خدمة: تعطل NexFF أو MobileVerso لا يؤثر أبداً على حالة AuraFFX." : "Each service is probed independently — NexFF or MobileVerso outages never downgrade AuraFFX."
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex flex-wrap items-center gap-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: `inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold font-mono-tabular ${backendVis.bgClass} ${backendVis.borderClass} ${backendVis.textClass}`,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(BackendIcon, { className: `h-3.5 w-3.5 ${backendEffective === "CHECKING" ? "animate-spin" : ""}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: ["API LINK: ", backendVis.label] })]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: onRefreshLive,
						disabled: checking,
						className: "krypton-btn-neon min-h-[38px] inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold disabled:opacity-60 cursor-pointer",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: `h-3.5 w-3.5 ${checking ? "animate-spin" : ""}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: checking ? lang === "ar" ? "جاري الفحص..." : "CHECKING..." : lang === "ar" ? "فحص مباشر الآن" : "Check Now" })]
					})]
				})]
			}),
			fetchFailed && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-xl border border-[#00FF87]/45 bg-[#00FF87]/10 px-4 py-3 text-xs text-pink-200 flex items-center gap-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(WifiOff, { className: "h-4 w-4 shrink-0 text-[#00FF87]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: lang === "ar" ? "تعذّر الاتصال بخادم الإدارة (/api/admin/system-status). الحالة الحقيقية: OFFLINE." : "Failed to reach Admin Backend (/api/admin/system-status). Reporting genuine OFFLINE state." })]
			}),
			statusReport ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ProviderStatusCard, {
						node: statusReport.primaryProvider,
						effectiveState: checking ? "CHECKING" : statusReport.primaryProvider.status,
						primary: true,
						lang
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ProviderStatusCard, {
						node: statusReport.backend,
						effectiveState: backendEffective,
						lang
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ProviderStatusCard, {
						node: statusReport.database,
						effectiveState: fetchFailed ? "OFFLINE" : checking ? "CHECKING" : statusReport.database.status,
						lang
					}),
					statusReport.supplementaryProviders.map((prov) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ProviderStatusCard, {
						node: prov,
						effectiveState: checking ? "CHECKING" : prov.status,
						lang
					}, prov.id)),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ProviderStatusCard, {
						node: statusReport.pubgProvider,
						effectiveState: checking ? "CHECKING" : statusReport.pubgProvider.status,
						lang
					})
				]
			}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-[#94A3B8]",
				children: [
					1,
					2,
					3
				].map((i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "rounded-xl border border-white/10 bg-[#080B16]/70 p-4 flex items-center gap-2.5",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-4 w-4 animate-spin text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Checking service status..." })]
				}, i))
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tabular text-[#94A3B8] pt-1 border-t border-white/8",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
					lang === "ar" ? "آخر تحديث من المتصفح:" : "Last UI sync:",
					" ",
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "text-[#E2E8F0]",
						children: formatUtcShort(lastClientCheckedAt)
					})
				] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [lang === "ar" ? "التحديث التلقائي كل 30 ثانية" : "Auto-polling every 30s", statusReport?.cacheHit ? " · cached" : ""] })]
			})
		]
	});
}
export { AdminLiveStatusPanel };
