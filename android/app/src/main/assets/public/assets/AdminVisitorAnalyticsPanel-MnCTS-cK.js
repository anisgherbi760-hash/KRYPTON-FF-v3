import { r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import { M as ShieldAlert, V as RefreshCw, _n as require_react, en as ChartColumn } from "./vendor-icons-BDpXabJv.js";
import { A as apiUrl, M as getAuthHeaders, P as readJsonSafe } from "./index-Dlnp3fb6.js";
import { t as require_jsx_runtime } from "./vendor-react-D7WaWjj5.js";
// src/components/AdminVisitorAnalyticsPanel.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
function AdminVisitorAnalyticsPanel({ authToken, lang }) {
	const isAr = lang === "ar";
	const [data, setData] = (0, import_react.useState)(null);
	const [loading, setLoading] = (0, import_react.useState)(true);
	const load = (0, import_react.useCallback)(async () => {
		setLoading(true);
		try {
			const res = await fetch(apiUrl("/api/admin/visitors/analytics"), {
				credentials: "include",
				headers: getAuthHeaders(authToken),
				cache: "no-store"
			});
			const parsed = await readJsonSafe(res);
			if (res.ok && parsed.data?.summary) setData(parsed.data);
		} finally {
			setLoading(false);
		}
	}, [authToken]);
	(0, import_react.useEffect)(() => {
		load();
	}, [load]);
	const maxBar = Math.max(1, ...data?.chart.map((d) => d.pageViews) || [1]);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "rounded-2xl border border-white/10 bg-[#0E1326] p-5 space-y-4",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "flex flex-wrap items-center justify-between gap-3",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex items-center gap-2.5",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChartColumn, { className: "h-5 w-5 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
					className: "font-display text-base font-bold text-[#F8FAFC]",
					children: isAr ? "إحصائيات الزوار (مشفّرة بالخصوصية)" : "Visitor Analytics (Privacy-Safe)"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "text-xs text-[#94A3B8]",
					children: isAr ? "احتساب فريد لمدة 30 يوماً باستخدام HMAC-SHA256 دون حفظ أي IP خام." : "30-day deduplicated counts using HMAC-SHA256 salted hashes — zero raw IPs stored."
				})] })]
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
				type: "button",
				onClick: () => void load(),
				className: "inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#080B16] px-3 py-1.5 text-xs font-semibold text-[#F8FAFC] cursor-pointer",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: `h-3.5 w-3.5 ${loading ? "animate-spin" : ""}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "تحديث" : "Refresh" })]
			})]
		}), data && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs",
				children: [
					{
						label: isAr ? "فريدون (30 يوم)" : "Unique (30d)",
						value: data.summary.uniqueVisitors30d,
						color: "text-[#00E5FF]"
					},
					{
						label: isAr ? "اليوم" : "Daily",
						value: data.summary.dailyVisitors,
						color: "text-[#00FF87]"
					},
					{
						label: isAr ? "الأسبوع" : "Weekly",
						value: data.summary.weeklyVisitors,
						color: "text-[#F8FAFC]"
					},
					{
						label: isAr ? "الشهر" : "Monthly",
						value: data.summary.monthlyVisitors,
						color: "text-[#F8FAFC]"
					},
					{
						label: isAr ? "زوار جدد" : "New",
						value: data.summary.newVisitors30d,
						color: "text-purple-300"
					},
					{
						label: isAr ? "عائدون" : "Returning",
						value: data.summary.returningVisitors30d,
						color: "text-[#FF8C33]"
					}
				].map((stat) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "rounded-xl border border-white/10 bg-[#080B16] p-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "text-[11px] text-[#94A3B8] truncate",
						children: stat.label
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: `mt-1 font-mono-tabular text-lg font-bold ${stat.color}`,
						children: stat.value.toLocaleString()
					})]
				}, stat.label))
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-xl border border-white/10 bg-[#080B16] p-4 space-y-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center justify-between text-[11px] text-[#94A3B8]",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "حركة الزيارات (آخر 14 يوماً)" : "Visits Trend (Last 14 Days)" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "font-mono-tabular",
						children: [
							isAr ? "إجمالي الزيارات:" : "Total Views:",
							" ",
							data.summary.totalPageViews.toLocaleString()
						]
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "flex items-end gap-1.5 h-28 pt-2",
					children: data.chart.map((pt) => {
						const heightPct = Math.max(4, Math.round(pt.pageViews / maxBar * 100));
						return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex-1 flex flex-col items-center justify-end h-full gap-1",
							title: `${pt.date}: ${pt.unique} unique / ${pt.pageViews} views`,
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "w-full rounded-t bg-gradient-to-t from-[#FF6B00] to-[#00E5FF] transition-all",
								style: { height: `${heightPct}%` }
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-[9px] font-mono-tabular text-[#94A3B8] hidden sm:inline",
								children: pt.date.slice(5)
							})]
						}, pt.date);
					})
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex items-start gap-2 rounded-xl border border-amber-400/25 bg-amber-400/10 p-3 text-[11px] text-amber-200 leading-relaxed",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldAlert, { className: "h-4 w-4 shrink-0 mt-0.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: data.privacyNotice[lang] || data.privacyNotice.en })]
			})
		] })]
	});
}
export { AdminVisitorAnalyticsPanel };
