import { r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import { B as RotateCcw, Bt as Cpu, Jt as CircleAlert, M as ShieldAlert, P as Settings, R as Save, St as HardDrive, V as RefreshCw, _n as require_react, gn as Activity, gt as Image, lt as LoaderCircle, qt as CircleCheck, y as Trash2 } from "./vendor-icons-BDpXabJv.js";
import { A as apiUrl, M as getAuthHeaders, P as readJsonSafe, v as UserAvatar, y as resolveAvatarSrc } from "./index-Dlnp3fb6.js";
import { t as require_jsx_runtime } from "./vendor-react-D7WaWjj5.js";
// src/components/AdminMediaMonitorPanel.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
var AdminMediaMonitorPanel = ({ authToken, onNotify }) => {
	const [loading, setLoading] = (0, import_react.useState)(true);
	const [saving, setSaving] = (0, import_react.useState)(false);
	const [banners, setBanners] = (0, import_react.useState)([]);
	const [newBannerName, setNewBannerName] = (0, import_react.useState)("");
	const [newBannerCategory, setNewBannerCategory] = (0, import_react.useState)("freefire");
	const [newBannerUrl, setNewBannerUrl] = (0, import_react.useState)("");
	const [profileSettings, setProfileSettings] = (0, import_react.useState)({
		defaultBio: "",
		defaultTheme: "cyber_cyan",
		defaultBackground: "obsidian_grid",
		defaultAvatarUrl: "/assets/aistudio/Game_Streamer_9920a294.jpeg",
		defaultBannerUrl: "/assets/freefire/ff_hero_bg.jpg",
		allowCustomAvatarUpload: true,
		allowCustomBannerUpload: true,
		allowUsernameChange: true,
		maxAvatarSizeMb: 3,
		maxBannerSizeMb: 4
	});
	const [monitoring, setMonitoring] = (0, import_react.useState)(null);
	const [perf, setPerf] = (0, import_react.useState)(null);
	const [resettingUserId, setResettingUserId] = (0, import_react.useState)(null);
	const loadAll = (0, import_react.useCallback)(async () => {
		setLoading(true);
		const hdrs = getAuthHeaders(authToken);
		try {
			const [bannersRes, settingsRes, monRes, perfRes] = await Promise.all([
				fetch(apiUrl("/api/admin/cms/banners"), {
					cache: "no-store",
					credentials: "include",
					headers: hdrs
				}).then((r) => readJsonSafe(r)),
				fetch(apiUrl("/api/admin/profile-settings"), {
					cache: "no-store",
					credentials: "include",
					headers: hdrs
				}).then((r) => readJsonSafe(r)),
				fetch(apiUrl("/api/admin/avatars/monitoring"), {
					cache: "no-store",
					credentials: "include",
					headers: hdrs
				}).then((r) => readJsonSafe(r)),
				fetch(apiUrl("/api/admin/performance"), {
					cache: "no-store",
					credentials: "include",
					headers: hdrs
				}).then((r) => readJsonSafe(r))
			]);
			if (bannersRes.ok && Array.isArray(bannersRes.data?.banners)) setBanners(bannersRes.data.banners);
			if (settingsRes.ok && settingsRes.data?.settings) setProfileSettings(settingsRes.data.settings);
			if (monRes.ok && monRes.data) setMonitoring(monRes.data);
			if (perfRes.ok && perfRes.data) setPerf(perfRes.data);
		} finally {
			setLoading(false);
		}
	}, [authToken]);
	(0, import_react.useEffect)(() => {
		loadAll();
	}, [loadAll]);
	const handleSaveBanners = async () => {
		setSaving(true);
		try {
			const res = await fetch(apiUrl("/api/admin/cms/banners"), {
				method: "PUT",
				cache: "no-store",
				credentials: "include",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				body: JSON.stringify({ banners })
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok) {
				onNotify?.("error", parsed.error || "Failed to save banners.");
				return;
			}
			if (parsed.data?.banners) setBanners(parsed.data.banners);
			onNotify?.("success", "تم حفظ مكتبة الأغلفة بنجاح.");
		} finally {
			setSaving(false);
		}
	};
	const handleSaveProfileSettings = async () => {
		setSaving(true);
		try {
			const res = await fetch(apiUrl("/api/admin/profile-settings"), {
				method: "PUT",
				cache: "no-store",
				credentials: "include",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				body: JSON.stringify({ settings: profileSettings })
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok) {
				onNotify?.("error", parsed.error || "Failed to save profile defaults.");
				return;
			}
			if (parsed.data?.settings) setProfileSettings(parsed.data.settings);
			onNotify?.("success", "تم حفظ إعدادات الملف الشخصي الافتراضية.");
		} finally {
			setSaving(false);
		}
	};
	const handleResetUserAvatar = async (userId) => {
		setResettingUserId(userId);
		try {
			if ((await fetch(apiUrl(`/api/admin/users/${encodeURIComponent(userId)}/avatar`), {
				method: "DELETE",
				cache: "no-store",
				credentials: "include",
				headers: getAuthHeaders(authToken)
			})).ok) {
				onNotify?.("success", "تمت إعادة صورة المستخدم إلى الصورة الافتراضية.");
				loadAll();
			} else onNotify?.("error", "تعذّر إعادة تعيين صورة المستخدم.");
		} finally {
			setResettingUserId(null);
		}
	};
	const formatBytes = (bytes) => {
		if (bytes < 1024) return `${bytes} B`;
		if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
		return `${(bytes / 1048576).toFixed(2)} MB`;
	};
	const formatUptime = (sec) => {
		const h = Math.floor(sec / 3600);
		const m = Math.floor(sec % 3600 / 60);
		return h > 0 ? `${h}h ${m}m` : `${m}m ${sec % 60}s`;
	};
	if (loading && !monitoring && !perf) return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "pt-6 border-t border-white/10 space-y-3 animate-pulse",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "h-24 rounded-xl bg-[#0E1326]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "h-32 rounded-xl bg-[#0E1326]" })]
	});
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "pt-6 border-t border-white/10 space-y-6 text-xs",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex flex-wrap items-center justify-between gap-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", {
					className: "font-display text-sm font-bold text-[#F8FAFC] flex items-center gap-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Activity, { className: "h-4 w-4 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Profile Defaults, Banner Library, Upload Monitor & Performance" })]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "text-[11px] text-[#94A3B8] mt-0.5",
					children: "إدارة الأغلفة، الإعدادات الافتراضية للملف الشخصي، مراقبة أخطاء رفع الصور، وإحصائيات أداء الخادم."
				})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					onClick: () => void loadAll(),
					className: "inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/10 bg-[#0E1326] px-3 py-1.5 text-xs text-[#CBD5E1] hover:text-white cursor-pointer",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: `h-3.5 w-3.5 ${loading ? "animate-spin" : ""}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Refresh" })]
				})]
			}),
			perf && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid grid-cols-2 sm:grid-cols-4 gap-3",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl border border-white/10 bg-[#0E1326] p-3.5",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center justify-between text-[11px] text-[#94A3B8]",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Server Uptime" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Cpu, { className: "h-3.5 w-3.5 text-[#00E5FF]" })]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "mt-1 font-mono-tabular text-lg font-bold text-[#F8FAFC]",
								children: formatUptime(perf.uptimeSeconds)
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[10px] text-[#64748B]",
								children: perf.nodeVersion
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl border border-white/10 bg-[#0E1326] p-3.5",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center justify-between text-[11px] text-[#94A3B8]",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Memory (RSS / Heap)" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Activity, { className: "h-3.5 w-3.5 text-[#A855F7]" })]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "mt-1 font-mono-tabular text-lg font-bold text-[#F8FAFC]",
								children: [perf.memoryRssMb, " MB"]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "text-[10px] text-[#64748B]",
								children: [
									"Heap: ",
									perf.memoryHeapUsedMb,
									" / ",
									perf.memoryHeapTotalMb,
									" MB"
								]
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl border border-white/10 bg-[#0E1326] p-3.5",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center justify-between text-[11px] text-[#94A3B8]",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Optimized Assets" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(HardDrive, { className: "h-3.5 w-3.5 text-[#00FF87]" })]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "mt-1 font-mono-tabular text-lg font-bold text-[#F8FAFC]",
								children: [perf.totalAssetsMb, " MB"]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "text-[10px] text-[#64748B]",
								children: ["Mode: ", perf.storageMode]
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl border border-white/10 bg-[#0E1326] p-3.5",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center justify-between text-[11px] text-[#94A3B8]",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Active Media Library" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Image, { className: "h-3.5 w-3.5 text-[#FBBF24]" })]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "mt-1 font-mono-tabular text-lg font-bold text-[#F8FAFC]",
								children: [
									perf.activeAvatarPresets,
									" / ",
									perf.activeBannerPresets
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[10px] text-[#64748B]",
								children: "Avatars / Banners"
							})
						]
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-2xl border border-white/10 bg-[#0E1326] p-4 space-y-4",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center justify-between",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h4", {
							className: "font-display text-sm font-bold text-[#F8FAFC]",
							children: [
								"Profile Banner Library (",
								banners.length,
								")"
							]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							disabled: saving || banners.length === 0,
							onClick: () => void handleSaveBanners(),
							className: "inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#00E5FF] px-4 py-1.5 text-xs font-bold text-[#080B16] disabled:opacity-50 cursor-pointer",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Save, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Save Banners" })]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3",
						children: banners.map((b, idx) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "rounded-xl border border-white/10 bg-[#080B16]/70 overflow-hidden flex flex-col",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
								src: resolveAvatarSrc(b.url) || "/assets/freefire/ff_hero_bg.jpg",
								alt: b.name,
								loading: "lazy",
								decoding: "async",
								className: "w-full h-20 object-cover"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "p-2.5 flex items-center justify-between gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "min-w-0",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "font-bold text-[#F8FAFC] truncate",
										children: b.name
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "text-[10px] text-[#94A3B8]",
										children: b.category
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center gap-1.5 shrink-0",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => setBanners((prev) => prev.map((item, i) => i === idx ? {
											...item,
											active: !item.active
										} : item)),
										className: `rounded border px-2 py-0.5 text-[10px] cursor-pointer ${b.active ? "border-[#00E5FF]/40 text-[#00E5FF]" : "border-white/10 text-[#94A3B8]"}`,
										children: b.active ? "Active" : "Hidden"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => setBanners((prev) => prev.filter((_, i) => i !== idx)),
										className: "rounded border border-red-400/35 p-1 text-red-300 cursor-pointer",
										"aria-label": "Remove banner",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "h-3 w-3" })
									})]
								})]
							})]
						}, b.id))
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								value: newBannerName,
								onChange: (e) => setNewBannerName(e.target.value),
								placeholder: "Banner Name",
								className: "rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 min-h-[38px]"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
								value: newBannerCategory,
								onChange: (e) => setNewBannerCategory(e.target.value),
								className: "rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 min-h-[38px]",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "freefire",
										children: "Free Fire"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "pubg",
										children: "PUBG Mobile"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "anime",
										children: "Anime"
									})
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								value: newBannerUrl,
								onChange: (e) => setNewBannerUrl(e.target.value),
								placeholder: "/assets/freefire/...",
								className: "rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 min-h-[38px]"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => {
									if (!newBannerName.trim() || !newBannerUrl.trim()) return;
									const badge = newBannerCategory === "freefire" ? "Free Fire" : newBannerCategory === "pubg" ? "PUBG Mobile" : "Anime";
									setBanners((prev) => [...prev, {
										id: `banner-${Date.now()}`,
										name: newBannerName.trim(),
										category: newBannerCategory,
										badge,
										url: newBannerUrl.trim(),
										active: true
									}]);
									setNewBannerName("");
									setNewBannerUrl("");
								},
								className: "min-h-[38px] rounded-lg border border-white/25 text-white font-semibold cursor-pointer",
								children: "+ Add Banner"
							})
						]
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-2xl border border-white/10 bg-[#0E1326] p-4 space-y-4",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center justify-between",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h4", {
							className: "font-display text-sm font-bold text-[#F8FAFC] flex items-center gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Settings, { className: "h-4 w-4 text-[#00FF87]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Profile Defaults & Upload Rules" })]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							disabled: saving,
							onClick: () => void handleSaveProfileSettings(),
							className: "inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#00FF87] px-4 py-1.5 text-xs font-bold text-[#080B16] disabled:opacity-50 cursor-pointer",
							children: [saving ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3.5 w-3.5 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Save, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Save Rules" })]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: "space-y-1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[11px] text-[#94A3B8]",
									children: "Default Avatar URL"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									value: profileSettings.defaultAvatarUrl,
									onChange: (e) => setProfileSettings((p) => ({
										...p,
										defaultAvatarUrl: e.target.value
									})),
									className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 min-h-[38px]"
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: "space-y-1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[11px] text-[#94A3B8]",
									children: "Default Banner URL"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									value: profileSettings.defaultBannerUrl,
									onChange: (e) => setProfileSettings((p) => ({
										...p,
										defaultBannerUrl: e.target.value
									})),
									className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 min-h-[38px]"
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: "space-y-1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[11px] text-[#94A3B8]",
									children: "Default Theme"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
									value: profileSettings.defaultTheme,
									onChange: (e) => setProfileSettings((p) => ({
										...p,
										defaultTheme: e.target.value
									})),
									className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 min-h-[38px]",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
											value: "cyber_cyan",
											children: "Cyber Cyan"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
											value: "neon_purple",
											children: "Neon Purple"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
											value: "emerald_core",
											children: "Emerald Core"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
											value: "solar_gold",
											children: "Solar Gold"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
											value: "crimson_edge",
											children: "Crimson Edge"
										})
									]
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: "space-y-1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[11px] text-[#94A3B8]",
									children: "Default Background"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
									value: profileSettings.defaultBackground,
									onChange: (e) => setProfileSettings((p) => ({
										...p,
										defaultBackground: e.target.value
									})),
									className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 min-h-[38px]",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
											value: "obsidian_grid",
											children: "Obsidian Grid"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
											value: "cyber_aurora",
											children: "Cyber Aurora"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
											value: "emerald_matrix",
											children: "Emerald Matrix"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
											value: "midnight_nebula",
											children: "Midnight Nebula"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
											value: "carbon_stealth",
											children: "Carbon Stealth"
										})
									]
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: "space-y-1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[11px] text-[#94A3B8]",
									children: "Max Avatar Size (MB)"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "number",
									min: 1,
									max: 5,
									value: profileSettings.maxAvatarSizeMb,
									onChange: (e) => setProfileSettings((p) => ({
										...p,
										maxAvatarSizeMb: Math.min(5, Math.max(1, Number(e.target.value) || 3))
									})),
									className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 min-h-[38px]"
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: "space-y-1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[11px] text-[#94A3B8]",
									children: "Max Banner Size (MB)"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "number",
									min: 1,
									max: 5,
									value: profileSettings.maxBannerSizeMb,
									onChange: (e) => setProfileSettings((p) => ({
										...p,
										maxBannerSizeMb: Math.min(5, Math.max(1, Number(e.target.value) || 4))
									})),
									className: "w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 min-h-[38px]"
								})]
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "flex flex-wrap gap-3",
						children: [
							{
								key: "allowCustomAvatarUpload",
								label: "Allow Avatar Upload"
							},
							{
								key: "allowCustomBannerUpload",
								label: "Allow Banner Upload"
							},
							{
								key: "allowUsernameChange",
								label: "Allow Username Change"
							}
						].map((toggle) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => setProfileSettings((p) => ({
								...p,
								[toggle.key]: !p[toggle.key]
							})),
							className: `min-h-[36px] rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${profileSettings[toggle.key] ? "border-[#00FF87]/40 bg-[#00FF87]/10 text-[#00FF87]" : "border-white/10 bg-[#080B16] text-[#94A3B8]"}`,
							children: [
								profileSettings[toggle.key] ? "ON" : "OFF",
								" · ",
								toggle.label
							]
						}, toggle.key))
					})
				]
			}),
			monitoring && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-2xl border border-white/10 bg-[#0E1326] p-4 space-y-4",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center justify-between",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h4", {
							className: "font-display text-sm font-bold text-[#F8FAFC] flex items-center gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldAlert, { className: "h-4 w-4 text-[#FBBF24]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Avatar & Banner Upload Monitor" })]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: "text-[11px] font-mono-tabular text-[#94A3B8]",
							children: [
								"Local Disk: ",
								monitoring.stats.localStoredFiles,
								" files (",
								formatBytes(monitoring.stats.localStorageBytes),
								")"
							]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-2 sm:grid-cols-4 gap-3",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-xl border border-white/10 bg-[#080B16]/70 p-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-[10px] text-[#94A3B8]",
									children: "Total Attempts"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "font-mono-tabular text-lg font-bold text-white",
									children: monitoring.stats.totalUploads
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-xl border border-[#00FF87]/25 bg-[#00FF87]/5 p-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-[10px] text-[#00FF87]",
									children: "Success"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "font-mono-tabular text-lg font-bold text-[#00FF87]",
									children: monitoring.stats.successCount
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-xl border border-red-400/25 bg-red-500/5 p-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-[10px] text-red-300",
									children: "Errors"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "font-mono-tabular text-lg font-bold text-red-300",
									children: monitoring.stats.errorCount
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-xl border border-white/10 bg-[#080B16]/70 p-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-[10px] text-[#94A3B8]",
									children: "Custom Users"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "font-mono-tabular text-lg font-bold text-[#00E5FF]",
									children: [
										monitoring.stats.usersWithCustomAvatar,
										" / ",
										monitoring.stats.usersWithCustomBanner
									]
								})]
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "space-y-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "text-[11px] font-bold text-[#CBD5E1]",
							children: "Recent Upload Events"
						}), monitoring.recentLogs.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-[11px] text-[#64748B] py-2",
							children: "No upload events recorded yet."
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "max-h-56 overflow-y-auto space-y-1.5",
							children: monitoring.recentLogs.slice(0, 15).map((log) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-lg border border-white/10 bg-[#080B16]/70 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center gap-2 min-w-0",
									children: [
										log.status === "success" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-3.5 w-3.5 text-[#00FF87] shrink-0" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleAlert, { className: "h-3.5 w-3.5 text-red-400 shrink-0" }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "font-bold text-[#F8FAFC] uppercase",
											children: log.kind
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-[#94A3B8] truncate",
											children: log.userEmail
										}),
										log.reason && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: "text-red-300 truncate",
											children: ["— ", log.reason]
										})
									]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "text-[10px] text-[#64748B] font-mono-tabular",
									children: [
										log.sizeBytes ? formatBytes(log.sizeBytes) : "",
										" · ",
										new Date(log.createdAt).toLocaleString()
									]
								})]
							}, log.id))
						})]
					}),
					monitoring.userAvatars.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "space-y-2 pt-2 border-t border-white/10",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "text-[11px] font-bold text-[#CBD5E1]",
							children: [
								"Stored User Avatars (",
								monitoring.userAvatars.length,
								")"
							]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-60 overflow-y-auto",
							children: monitoring.userAvatars.map((u) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-xl border border-white/10 bg-[#080B16]/70 p-2.5 flex items-center justify-between gap-2.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center gap-2.5 min-w-0",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(UserAvatar, {
										src: u.avatarUrl,
										name: u.username,
										size: "sm",
										shape: "rounded"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "min-w-0",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "font-bold text-[#F8FAFC] truncate",
											children: u.username
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[10px] text-[#94A3B8] truncate",
											children: u.email
										})]
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									disabled: resettingUserId === u.userId,
									onClick: () => void handleResetUserAvatar(u.userId),
									title: "Reset to default avatar",
									className: "rounded-lg border border-white/10 p-1.5 text-[#CBD5E1] hover:text-white hover:border-red-400/40 cursor-pointer",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RotateCcw, { className: `h-3.5 w-3.5 ${resettingUserId === u.userId ? "animate-spin" : ""}` })
								})]
							}, u.userId))
						})]
					})
				]
			})
		]
	});
};
export { AdminMediaMonitorPanel };
