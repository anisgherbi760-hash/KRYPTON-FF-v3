import { r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import { At as Eye, M as ShieldAlert, R as Save, V as RefreshCw, W as Plus, _n as require_react, b as ToggleRight, i as X, k as SlidersVertical, qt as CircleCheck, x as ToggleLeft } from "./vendor-icons-BDpXabJv.js";
import { FeatureUnavailableModal } from "./FeatureUnavailableModal-kUj6UB7j.js";
import { t as require_jsx_runtime } from "./vendor-react-D7WaWjj5.js";
// src/components/AdminFeatureManagerPanel.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
var CATEGORY_META = {
	all: { label: "الكل" },
	interface: { label: "الواجهات" },
	checker: { label: "الفحص" },
	service: { label: "الخدمات" },
	community: { label: "المجتمع والدعم" }
};
var ORDERED_IDS = [
	"freefire_ui",
	"pubg_ui",
	"freefire_checker",
	"pubg_checker",
	"freefire_likes",
	"dna_card",
	"gallery",
	"ai_assistant",
	"complaints"
];
var DEFAULT_TITLE = "غير متوفر حالياً";
var DEFAULT_MESSAGE = "هذه الخدمة غير متوفرة حالياً، يرجى المحاولة لاحقاً.";
var AdminFeatureManagerPanel = ({ authToken, onChanged, onNotice, onError }) => {
	const [flags, setFlags] = (0, import_react.useState)({});
	const [drafts, setDrafts] = (0, import_react.useState)({});
	const [loading, setLoading] = (0, import_react.useState)(true);
	const [savingId, setSavingId] = (0, import_react.useState)(null);
	const [togglingId, setTogglingId] = (0, import_react.useState)(null);
	const [activeCategory, setActiveCategory] = (0, import_react.useState)("all");
	const [localNotice, setLocalNotice] = (0, import_react.useState)(null);
	const [localError, setLocalError] = (0, import_react.useState)(null);
	const [previewFeature, setPreviewFeature] = (0, import_react.useState)(null);
	const [showAddForm, setShowAddForm] = (0, import_react.useState)(false);
	const [newId, setNewId] = (0, import_react.useState)("");
	const [newLabel, setNewLabel] = (0, import_react.useState)("");
	const [newDescription, setNewDescription] = (0, import_react.useState)("");
	const [newCategory, setNewCategory] = (0, import_react.useState)("service");
	const [newAlertTitle, setNewAlertTitle] = (0, import_react.useState)(DEFAULT_TITLE);
	const [newAlertMessage, setNewAlertMessage] = (0, import_react.useState)(DEFAULT_MESSAGE);
	const [creating, setCreating] = (0, import_react.useState)(false);
	const getHeaders = (0, import_react.useCallback)(() => {
		const headers = { "Content-Type": "application/json" };
		if (authToken) headers.Authorization = `Bearer ${authToken}`;
		return headers;
	}, [authToken]);
	const showSuccess = (0, import_react.useCallback)((msg) => {
		setLocalError(null);
		setLocalNotice(msg);
		onNotice?.(msg);
		window.setTimeout(() => {
			setLocalNotice((prev) => prev === msg ? null : prev);
		}, 3500);
	}, [onNotice]);
	const showFailure = (0, import_react.useCallback)((msg) => {
		setLocalNotice(null);
		setLocalError(msg);
		onError?.(msg);
	}, [onError]);
	const fetchFlags = (0, import_react.useCallback)(async () => {
		setLoading(true);
		setLocalError(null);
		try {
			const res = await fetch("/api/admin/features", {
				headers: getHeaders(),
				credentials: "include",
				cache: "no-store"
			});
			const data = await res.json().catch(() => ({}));
			if (!res.ok) throw new Error(data.error || "تعذّر تحميل إعدادات الخدمات والميزات.");
			const next = data.featureFlags || {};
			setFlags(next);
			setDrafts(next);
		} catch (err) {
			showFailure(err instanceof Error ? err.message : "تعذّر تحميل إعدادات الخدمات.");
		} finally {
			setLoading(false);
		}
	}, [getHeaders, showFailure]);
	(0, import_react.useEffect)(() => {
		fetchFlags();
	}, [fetchFlags]);
	const orderedList = (0, import_react.useMemo)(() => {
		const values = Object.values(drafts);
		return (activeCategory === "all" ? values : values.filter((item) => item.category === activeCategory)).sort((a, b) => {
			const ia = ORDERED_IDS.indexOf(a.id);
			const ib = ORDERED_IDS.indexOf(b.id);
			if (ia === -1 && ib === -1) return a.label.localeCompare(b.label, "ar");
			if (ia === -1) return 1;
			if (ib === -1) return -1;
			return ia - ib;
		});
	}, [drafts, activeCategory]);
	const counts = (0, import_react.useMemo)(() => {
		const list = Object.values(flags);
		const active = list.filter((f) => f.enabled).length;
		return {
			total: list.length,
			active,
			disabled: list.length - active
		};
	}, [flags]);
	const updateDraftField = (id, field, value) => {
		setDrafts((prev) => {
			const current = prev[id];
			if (!current) return prev;
			return {
				...prev,
				[id]: {
					...current,
					[field]: value
				}
			};
		});
	};
	const isDirty = (id) => {
		const a = flags[id];
		const b = drafts[id];
		if (!a || !b) return false;
		return a.label !== b.label || a.description !== b.description || a.alertTitle !== b.alertTitle || a.alertMessage !== b.alertMessage || a.category !== b.category;
	};
	const handleToggle = async (feature) => {
		const nextEnabled = !feature.enabled;
		setTogglingId(feature.id);
		setLocalError(null);
		try {
			const res = await fetch(`/api/admin/features/${encodeURIComponent(feature.id)}`, {
				method: "PUT",
				headers: getHeaders(),
				credentials: "include",
				body: JSON.stringify({ enabled: nextEnabled })
			});
			const data = await res.json().catch(() => ({}));
			if (!res.ok) throw new Error(data.error || "تعذّر تغيير حالة الميزة.");
			const updatedMap = data.featureFlags || {};
			setFlags(updatedMap);
			setDrafts((prev) => ({
				...prev,
				[feature.id]: {
					...prev[feature.id] || updatedMap[feature.id],
					enabled: nextEnabled,
					updatedAt: updatedMap[feature.id]?.updatedAt || (/* @__PURE__ */ new Date()).toISOString(),
					updatedBy: updatedMap[feature.id]?.updatedBy ?? null
				}
			}));
			onChanged?.(updatedMap);
			showSuccess(nextEnabled ? `تم تشغيل "${feature.label}" بنجاح ومزامنتها لجميع المستخدمين.` : `تم تعطيل "${feature.label}" وإظهار رسالة عدم التوفر للمستخدمين.`);
		} catch (err) {
			showFailure(err instanceof Error ? err.message : "حدث خطأ أثناء تحديث الحالة.");
		} finally {
			setTogglingId(null);
		}
	};
	const handleSaveDetails = async (id) => {
		const draft = drafts[id];
		if (!draft) return;
		setSavingId(id);
		setLocalError(null);
		try {
			const res = await fetch(`/api/admin/features/${encodeURIComponent(id)}`, {
				method: "PUT",
				headers: getHeaders(),
				credentials: "include",
				body: JSON.stringify({
					label: draft.label.trim() || id,
					description: draft.description.trim() || "ميزة في المنصة.",
					category: draft.category,
					alertTitle: draft.alertTitle.trim() || DEFAULT_TITLE,
					alertMessage: draft.alertMessage.trim() || DEFAULT_MESSAGE
				})
			});
			const data = await res.json().catch(() => ({}));
			if (!res.ok) throw new Error(data.error || "تعذّر حفظ التعديلات.");
			const updatedMap = data.featureFlags || {};
			setFlags(updatedMap);
			setDrafts(updatedMap);
			onChanged?.(updatedMap);
			showSuccess(`تم حفظ إعدادات "${draft.label}" في قاعدة البيانات بنجاح.`);
		} catch (err) {
			showFailure(err instanceof Error ? err.message : "تعذّر حفظ التعديلات.");
		} finally {
			setSavingId(null);
		}
	};
	const handleCreateCustomFeature = async (e) => {
		e.preventDefault();
		const safeId = newId.trim().toLowerCase().replace(/\s+/g, "_");
		if (!/^[a-z0-9_-]{2,48}$/.test(safeId)) {
			showFailure("معرّف الميزة يجب أن يحتوي على أحرف إنجليزية صغيرة أو أرقام أو _ أو - فقط.");
			return;
		}
		if (!newLabel.trim()) {
			showFailure("يرجى إدخال اسم الميزة.");
			return;
		}
		setCreating(true);
		setLocalError(null);
		try {
			const res = await fetch(`/api/admin/features/${encodeURIComponent(safeId)}`, {
				method: "PUT",
				headers: getHeaders(),
				credentials: "include",
				body: JSON.stringify({
					enabled: true,
					label: newLabel.trim(),
					description: newDescription.trim() || "ميزة مخصصة في المنصة.",
					category: newCategory,
					alertTitle: newAlertTitle.trim() || DEFAULT_TITLE,
					alertMessage: newAlertMessage.trim() || DEFAULT_MESSAGE
				})
			});
			const data = await res.json().catch(() => ({}));
			if (!res.ok) throw new Error(data.error || "تعذّر إضافة الميزة الجديدة.");
			const updatedMap = data.featureFlags || {};
			setFlags(updatedMap);
			setDrafts(updatedMap);
			onChanged?.(updatedMap);
			setNewId("");
			setNewLabel("");
			setNewDescription("");
			setNewCategory("service");
			setNewAlertTitle(DEFAULT_TITLE);
			setNewAlertMessage(DEFAULT_MESSAGE);
			setShowAddForm(false);
			showSuccess(`تمت إضافة الميزة "${newLabel.trim()}" وحفظها بنجاح.`);
		} catch (err) {
			showFailure(err instanceof Error ? err.message : "تعذّر إضافة الميزة الجديدة.");
		} finally {
			setCreating(false);
		}
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-6",
		dir: "rtl",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-3xl border border-slate-800 bg-[#0b101b]/90 p-5 sm:p-6 shadow-xl",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-col gap-4 md:flex-row md:items-center md:justify-between",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "flex h-10 w-10 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/15 text-emerald-400",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SlidersVertical, { className: "h-5 w-5" })
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
								className: "text-xl font-black text-white",
								children: "إدارة الخدمات والميزات"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-xs sm:text-sm text-slate-400",
								children: "التحكم الكامل في تشغيل وتعطيل واجهات وخدمات KRYPTON FF مع حفظ فوري في قاعدة البيانات ومزامنة لجميع المستخدمين."
							})] })]
						}) }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap items-center gap-2.5",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-bold text-emerald-300",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: ["متاحة: ", counts.active] })]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center gap-2 rounded-2xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs font-bold text-red-300",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "h-2 w-2 rounded-full bg-red-400 shadow-[0_0_8px_#f87171]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: ["معطلة: ", counts.disabled] })]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									onClick: () => setShowAddForm((v) => !v),
									className: "inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3.5 py-2 text-xs font-bold text-cyan-200 transition hover:bg-cyan-500/25 cursor-pointer",
									children: [showAddForm ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "h-4 w-4" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, { className: "h-4 w-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: showAddForm ? "إلغاء" : "إضافة ميزة جديدة" })]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									onClick: () => void fetchFlags(),
									disabled: loading,
									className: "inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/70 px-3.5 py-2 text-xs font-bold text-slate-200 transition hover:border-slate-500 disabled:opacity-50 cursor-pointer",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: `h-3.5 w-3.5 ${loading ? "animate-spin" : ""}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "تحديث" })]
								})
							]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "mt-5 flex flex-wrap gap-2",
						children: Object.keys(CATEGORY_META).map((cat) => {
							return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setActiveCategory(cat),
								className: `rounded-xl border px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${activeCategory === cat ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-200" : "border-slate-800 bg-slate-900/60 text-slate-400 hover:border-slate-600 hover:text-slate-200"}`,
								children: CATEGORY_META[cat].label
							}, cat);
						})
					}),
					localNotice && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mt-4 flex items-center gap-2 rounded-2xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-3 text-xs sm:text-sm font-bold text-emerald-200",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-4 w-4 shrink-0 text-emerald-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: localNotice })]
					}),
					localError && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mt-4 flex items-center gap-2 rounded-2xl border border-red-500/40 bg-red-500/15 px-4 py-3 text-xs sm:text-sm font-bold text-red-200",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldAlert, { className: "h-4 w-4 shrink-0 text-red-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: localError })]
					})
				]
			}),
			showAddForm && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
				onSubmit: handleCreateCustomFeature,
				className: "rounded-3xl border border-cyan-500/30 bg-[#0b1320]/95 p-5 sm:p-6 shadow-xl space-y-4",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
						className: "text-base font-black text-white",
						children: "إضافة ميزة أو خدمة جديدة"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-1 gap-4 md:grid-cols-3",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "mb-1.5 block text-xs font-bold text-slate-300",
								children: "المعرّف التقني (ID)"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								dir: "ltr",
								value: newId,
								onChange: (e) => setNewId(e.target.value),
								placeholder: "example_service",
								className: "w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-400"
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "mb-1.5 block text-xs font-bold text-slate-300",
								children: "اسم الميزة"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "text",
								value: newLabel,
								onChange: (e) => setNewLabel(e.target.value),
								placeholder: "مثال: متجر الشحن",
								className: "w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-400"
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "mb-1.5 block text-xs font-bold text-slate-300",
								children: "التصنيف"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
								value: newCategory,
								onChange: (e) => setNewCategory(e.target.value),
								className: "w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-400",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "interface",
										children: "الواجهات"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "checker",
										children: "الفحص"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "service",
										children: "الخدمات"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "community",
										children: "المجتمع والدعم"
									})
								]
							})] })
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
						className: "mb-1.5 block text-xs font-bold text-slate-300",
						children: "وصف الخدمة"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						type: "text",
						value: newDescription,
						onChange: (e) => setNewDescription(e.target.value),
						placeholder: "وصف مختصر يوضح وظيفة الميزة.",
						className: "w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-400"
					})] }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-1 gap-4 md:grid-cols-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
							className: "mb-1.5 block text-xs font-bold text-slate-300",
							children: "عنوان نافذة التنبيه"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "text",
							value: newAlertTitle,
							onChange: (e) => setNewAlertTitle(e.target.value),
							className: "w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-400"
						})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
							className: "mb-1.5 block text-xs font-bold text-slate-300",
							children: "رسالة عدم التوفر"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "text",
							value: newAlertMessage,
							onChange: (e) => setNewAlertMessage(e.target.value),
							className: "w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-400"
						})] })]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex justify-end gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => setShowAddForm(false),
							className: "rounded-xl border border-slate-700 px-4 py-2 text-xs font-bold text-slate-300 hover:bg-slate-800 cursor-pointer",
							children: "إلغاء"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "submit",
							disabled: creating,
							className: "inline-flex items-center gap-1.5 rounded-xl bg-cyan-600 px-5 py-2 text-xs font-black text-white transition hover:bg-cyan-500 disabled:opacity-50 cursor-pointer",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, { className: "h-4 w-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: creating ? "جاري الإضافة..." : "إضافة وحفظ الميزة" })]
						})]
					})
				]
			}),
			loading ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "grid grid-cols-1 gap-4 lg:grid-cols-2",
				children: [
					1,
					2,
					3,
					4
				].map((i) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "h-64 animate-pulse rounded-3xl border border-slate-800 bg-[#0b101b]/70" }, i))
			}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "grid grid-cols-1 gap-5 lg:grid-cols-2",
				children: orderedList.map((feature) => {
					const enabled = feature.enabled;
					const dirty = isDirty(feature.id);
					const busyToggle = togglingId === feature.id;
					const busySave = savingId === feature.id;
					return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: `flex flex-col rounded-3xl border p-5 sm:p-6 transition-all shadow-lg ${enabled ? "border-emerald-500/30 bg-gradient-to-b from-[#0b1416] to-[#0a0f18]" : "border-red-500/40 bg-gradient-to-b from-[#170b0f] to-[#0d0a10]"}`,
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex flex-wrap items-start justify-between gap-3 border-b border-slate-800/80 pb-4",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "min-w-0 flex-1",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex flex-wrap items-center gap-2",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
												className: "text-base sm:text-lg font-black text-white truncate",
												children: feature.label
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
												className: `inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-black ${enabled ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300" : "border-red-500/40 bg-red-500/15 text-red-300"}`,
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `h-1.5 w-1.5 rounded-full ${enabled ? "bg-emerald-400" : "bg-red-400"}` }), enabled ? "متاحة" : "معطلة"]
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "rounded-lg border border-slate-700/70 bg-slate-900/70 px-2 py-0.5 text-[10px] font-semibold text-slate-400",
												children: CATEGORY_META[feature.category]?.label || feature.category
											})
										]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: "mt-1 font-mono text-[11px] text-slate-500",
										dir: "ltr",
										children: feature.id
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									disabled: busyToggle,
									onClick: () => void handleToggle(feature),
									"aria-pressed": enabled,
									"aria-label": enabled ? `تعطيل ${feature.label}` : `تشغيل ${feature.label}`,
									className: `inline-flex items-center gap-2 rounded-2xl border px-3.5 py-2 text-xs font-black transition cursor-pointer disabled:opacity-60 ${enabled ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30" : "border-red-400/50 bg-red-500/20 text-red-200 hover:bg-red-500/30"}`,
									children: [enabled ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ToggleRight, { className: "h-5 w-5 text-emerald-400" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ToggleLeft, { className: "h-5 w-5 text-red-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: busyToggle ? "جاري التحديث..." : enabled ? "مفعّلة" : "موقوفة" })]
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "mt-4 space-y-3.5 flex-1",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "mb-1 block text-xs font-bold text-slate-300",
										children: "وصف الخدمة"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "text",
										value: feature.description,
										onChange: (e) => updateDraftField(feature.id, "description", e.target.value),
										className: "w-full rounded-xl border border-slate-700/80 bg-slate-950/70 px-3.5 py-2 text-xs sm:text-sm text-white outline-none transition focus:border-emerald-400"
									})] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "mb-1 block text-xs font-bold text-slate-300",
										children: "عنوان نافذة التنبيه عند التعطيل"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "text",
										value: feature.alertTitle,
										onChange: (e) => updateDraftField(feature.id, "alertTitle", e.target.value),
										placeholder: DEFAULT_TITLE,
										className: "w-full rounded-xl border border-slate-700/80 bg-slate-950/70 px-3.5 py-2 text-xs sm:text-sm text-white outline-none transition focus:border-red-400"
									})] }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										className: "mb-1 block text-xs font-bold text-slate-300",
										children: "رسالة عدم التوفر"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", {
										rows: 2,
										value: feature.alertMessage,
										onChange: (e) => updateDraftField(feature.id, "alertMessage", e.target.value),
										placeholder: DEFAULT_MESSAGE,
										className: "w-full resize-none rounded-xl border border-slate-700/80 bg-slate-950/70 px-3.5 py-2 text-xs sm:text-sm text-white outline-none transition focus:border-red-400"
									})] })
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-4",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									onClick: () => setPreviewFeature(feature),
									className: "inline-flex items-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-bold text-red-200 transition hover:bg-red-500/20 cursor-pointer",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Eye, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "معاينة النافذة" })]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									disabled: busySave || !dirty,
									onClick: () => void handleSaveDetails(feature.id),
									className: `inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black transition cursor-pointer ${dirty ? "bg-emerald-600 text-white shadow-lg shadow-emerald-900/40 hover:bg-emerald-500" : "border border-slate-800 bg-slate-900/60 text-slate-500 cursor-not-allowed"}`,
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Save, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: busySave ? "جاري الحفظ..." : "حفظ التغييرات" })]
								})]
							}),
							feature.updatedBy && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: "mt-2 text-[10px] text-slate-500",
								children: [
									"آخر تعديل بواسطة: ",
									feature.updatedBy,
									feature.updatedAt ? ` • ${new Date(feature.updatedAt).toLocaleString("ar-EG")}` : ""
								]
							})
						]
					}, feature.id);
				})
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(FeatureUnavailableModal, {
				open: Boolean(previewFeature),
				title: previewFeature?.alertTitle || DEFAULT_TITLE,
				message: previewFeature?.alertMessage || DEFAULT_MESSAGE,
				featureLabel: previewFeature?.label,
				onClose: () => setPreviewFeature(null)
			})
		]
	});
};
export { AdminFeatureManagerPanel };
