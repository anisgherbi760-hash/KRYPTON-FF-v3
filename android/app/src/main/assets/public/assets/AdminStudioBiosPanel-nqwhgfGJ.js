import { r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import { Gt as CircleX, V as RefreshCw, _n as require_react, lt as LoaderCircle, qt as CircleCheck, wt as Globe } from "./vendor-icons-BDpXabJv.js";
import { A as apiUrl, M as getAuthHeaders, P as readJsonSafe } from "./index-Dlnp3fb6.js";
import { t as require_jsx_runtime } from "./vendor-react-D7WaWjj5.js";
// src/components/AdminStudioBiosPanel.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
function AdminStudioBiosPanel({ authToken, onNotice, onError }) {
	const [sources, setSources] = (0, import_react.useState)([]);
	const [cachedCount, setCachedCount] = (0, import_react.useState)(0);
	const [fetchedAt, setFetchedAt] = (0, import_react.useState)(null);
	const [loading, setLoading] = (0, import_react.useState)(true);
	const [refreshing, setRefreshing] = (0, import_react.useState)(false);
	const [togglingId, setTogglingId] = (0, import_react.useState)(null);
	const loadSources = (0, import_react.useCallback)(async (forceRefresh = false) => {
		if (forceRefresh) setRefreshing(true);
		else setLoading(true);
		try {
			const res = await fetch(apiUrl(`/api/admin/studio/bios${forceRefresh ? "?refresh=1" : ""}`), {
				cache: "no-store",
				credentials: "include",
				headers: getAuthHeaders(authToken)
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !Array.isArray(parsed.data?.sources)) {
				onError(parsed.error || "تعذّر جلب حالة مصادر البايوهات.");
				return;
			}
			setSources(parsed.data.sources);
			setCachedCount(parsed.data.cachedCount ?? 0);
			setFetchedAt(parsed.data.fetchedAt ?? null);
			if (forceRefresh) onNotice("تم تحديث مصادر البايوهات وفحص اتصالها بنجاح.");
		} catch {
			onError("خطأ في الشبكة أثناء جلب مصادر البايوهات.");
		} finally {
			setLoading(false);
			setRefreshing(false);
		}
	}, [
		authToken,
		onError,
		onNotice
	]);
	(0, import_react.useEffect)(() => {
		loadSources(false);
	}, [loadSources]);
	const handleToggle = async (source) => {
		setTogglingId(source.id);
		try {
			const res = await fetch(apiUrl(`/api/admin/studio/bios/${encodeURIComponent(source.id)}`), {
				method: "PATCH",
				cache: "no-store",
				credentials: "include",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				body: JSON.stringify({ enabled: !source.enabled })
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !Array.isArray(parsed.data?.sources)) {
				onError(parsed.error || "تعذّر تحديث حالة المصدر.");
				return;
			}
			setSources(parsed.data.sources);
			setCachedCount(parsed.data.cachedCount ?? 0);
			setFetchedAt(parsed.data.fetchedAt ?? null);
			onNotice(!source.enabled ? `تم تفعيل مصدر ${source.name}.` : `تم تعطيل مصدر ${source.name}.`);
		} catch {
			onError("خطأ في الشبكة أثناء تحديث حالة المصدر.");
		} finally {
			setTogglingId(null);
		}
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		className: "rounded-2xl border border-white/10 bg-[#0E1326] p-5 space-y-4 text-xs",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex items-center gap-2.5 min-w-0",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/12 text-[#00E5FF]",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Globe, { className: "h-4 w-4" })
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "min-w-0",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
						className: "font-display text-sm font-bold text-[#F8FAFC]",
						children: "إدارة مصادر البايوهات والزخارف (KRYPTON STUDIO)"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
						className: "text-[11px] text-[#94A3B8]",
						children: [
							cachedCount,
							" عنصر في الذاكرة المؤقتة",
							fetchedAt ? ` · آخر تحديث: ${new Date(fetchedAt).toLocaleString("ar-EG", {
								month: "short",
								day: "numeric",
								hour: "2-digit",
								minute: "2-digit"
							})}` : ""
						]
					})]
				})]
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
				type: "button",
				disabled: loading || refreshing,
				onClick: () => void loadSources(true),
				className: "inline-flex items-center gap-1.5 rounded-xl border border-[#00E5FF]/40 bg-[#00E5FF]/12 px-3.5 py-2 text-xs font-bold text-[#00E5FF] hover:bg-[#00E5FF]/20 disabled:opacity-50 cursor-pointer shrink-0",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: `h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: refreshing ? "جاري الفحص..." : "تحديث وفحص المصادر" })]
			})]
		}), loading ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "py-8 flex items-center justify-center gap-2 text-[#94A3B8]",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-4 w-4 animate-spin text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "جاري تحميل حالة المصادر..." })]
		}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "grid grid-cols-1 md:grid-cols-3 gap-3",
			children: sources.map((src) => {
				const busy = togglingId === src.id;
				return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "rounded-xl border border-white/10 bg-[#080B16] p-4 flex flex-col justify-between gap-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "space-y-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-start justify-between gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "min-w-0",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "font-bold text-[#F8FAFC] truncate",
									children: src.name
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-[11px] text-[#94A3B8] truncate",
									children: src.description.ar
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "shrink-0 font-mono-tabular text-[10px] uppercase px-2 py-0.5 rounded-md border border-white/10 bg-white/5 text-[#CBD5E1]",
								children: src.primaryLang
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap items-center gap-2 text-[11px] font-mono-tabular",
							children: [!src.enabled ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-[#94A3B8]",
								children: "معطّل"
							}) : src.ok ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "inline-flex items-center gap-1 text-[#00FF87]",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
									"متصل · ",
									src.count,
									" بايو"
								] })]
							}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "inline-flex items-center gap-1 text-rose-300",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleX, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: src.error || "لم يتم الفحص بعد" })]
							}), src.enabled && typeof src.latencyMs === "number" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "text-[#94A3B8]",
								children: [
									"· ",
									src.latencyMs,
									"ms"
								]
							})]
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						disabled: busy,
						onClick: () => void handleToggle(src),
						className: `w-full min-h-[38px] rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${src.enabled ? "border-rose-500/40 bg-rose-500/12 text-rose-200 hover:bg-rose-500/20" : "border-[#00FF87]/45 bg-[#00FF87]/12 text-[#00FF87] hover:bg-[#00FF87]/20"}`,
						children: busy ? "جاري الحفظ..." : src.enabled ? "تعطيل المصدر" : "تفعيل المصدر"
					})]
				}, src.id);
			})
		})]
	});
}
export { AdminStudioBiosPanel };
