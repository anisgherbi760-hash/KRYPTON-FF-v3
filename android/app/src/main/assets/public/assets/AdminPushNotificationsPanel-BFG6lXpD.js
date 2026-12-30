import { r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import { B as RotateCcw, D as Sparkles, H as Radio, I as Send, M as ShieldAlert, Mt as ExternalLink, O as Smartphone, V as RefreshCw, _n as require_react, cn as Bell, gt as Image, i as X, l as Users, lt as LoaderCircle, qt as CircleCheck, v as TriangleAlert, y as Trash2 } from "./vendor-icons-BDpXabJv.js";
import { A as apiUrl, M as getAuthHeaders, P as readJsonSafe, w as useI18n } from "./index-Dlnp3fb6.js";
import { t as require_jsx_runtime } from "./vendor-react-D7WaWjj5.js";
// src/components/AdminPushNotificationsPanel.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
var PUSH_TEMPLATES = [
	{
		id: "krypton_update",
		badge: "KRYPTON FF UPDATE",
		titleAr: "تحديث جديد في KRYPTON FF ⚡",
		bodyAr: "تمت ترقية محرك فحص الحسابات وإضافة تحسينات جديدة على الأداء والسرعة.",
		titleEn: "New KRYPTON FF Update ⚡",
		bodyEn: "We upgraded the account lookup engine with faster, more reliable telemetry.",
		titleFr: "Nouvelle mise à jour KRYPTON FF ⚡",
		bodyFr: "Le moteur de vérification a été amélioré pour des résultats plus rapides.",
		clickUrl: "/"
	},
	{
		id: "krypton_maintenance",
		badge: "KRYPTON FF MAINTENANCE",
		titleAr: "تنبيه صيانة مجدولة 🛠️",
		bodyAr: "نجري حالياً صيانة سريعة لتحسين استقرار خدمات الفحص. سنعود للعمل بأقصى سرعة خلال دقائق.",
		titleEn: "Scheduled Maintenance Notice 🛠️",
		bodyEn: "We are performing quick maintenance to keep account lookups stable and fast.",
		titleFr: "Maintenance programmée 🛠️",
		bodyFr: "Une maintenance rapide est en cours pour améliorer la stabilité du service.",
		clickUrl: "/"
	},
	{
		id: "service_restored",
		badge: "SERVICE RESTORED",
		titleAr: "تمت استعادة الخدمة بالكامل ✅",
		bodyAr: "جميع مزوّدات فحص Free Fire وبطاقات DNA تعمل الآن بكفاءة كاملة في KRYPTON FF.",
		titleEn: "All Services Fully Restored ✅",
		bodyEn: "Free Fire lookup providers and DNA cards are back online at full speed.",
		titleFr: "Services rétablis ✅",
		bodyFr: "Tous les services Free Fire et cartes DNA fonctionnent de nouveau normalement.",
		clickUrl: "/freefire"
	},
	{
		id: "krypton_news",
		badge: "KRYPTON FF NEWS",
		titleAr: "أخبار وإعلانات KRYPTON FF 📢",
		bodyAr: "تحقق من آخر الإضافات والأدوات الجديدة المتاحة الآن داخل حسابك في KRYPTON FF.",
		titleEn: "KRYPTON FF News & Highlights 📢",
		bodyEn: "Check out the latest tools and announcements now live inside KRYPTON FF.",
		titleFr: "Actualités KRYPTON FF 📢",
		bodyFr: "Découvrez les dernières nouveautés et outils disponibles sur KRYPTON FF.",
		clickUrl: "/"
	},
	{
		id: "custom_admin",
		badge: "Custom Admin AR/EN/FR",
		titleAr: "إشعار خاص من إدارة KRYPTON FF",
		bodyAr: "اكتب رسالتك المخصصة هنا بالعربية أو الإنجليزية أو الفرنسية...",
		titleEn: "Custom KRYPTON FF Notice",
		bodyEn: "Write your custom announcement here...",
		titleFr: "Message personnalisé KRYPTON FF",
		bodyFr: "Rédigez votre annonce personnalisée ici...",
		clickUrl: "/"
	}
];
function AdminPushNotificationsPanel({ authToken }) {
	const { lang } = useI18n();
	const isAr = lang === "ar";
	const [overview, setOverview] = (0, import_react.useState)(null);
	const [loading, setLoading] = (0, import_react.useState)(true);
	const [sendingMode, setSendingMode] = (0, import_react.useState)(null);
	const [retryingId, setRetryingId] = (0, import_react.useState)(null);
	const [cleaningTokens, setCleaningTokens] = (0, import_react.useState)(false);
	const [templateId, setTemplateId] = (0, import_react.useState)("krypton_update");
	const [title, setTitle] = (0, import_react.useState)(PUSH_TEMPLATES[0].titleAr);
	const [body, setBody] = (0, import_react.useState)(PUSH_TEMPLATES[0].bodyAr);
	const [imageUrl, setImageUrl] = (0, import_react.useState)("");
	const [clickUrl, setClickUrl] = (0, import_react.useState)("/");
	const [confirmBroadcastOpen, setConfirmBroadcastOpen] = (0, import_react.useState)(false);
	const [feedback, setFeedback] = (0, import_react.useState)(null);
	const fetchOverview = (0, import_react.useCallback)(async () => {
		setLoading(true);
		try {
			const res = await fetch(apiUrl("/api/admin/push/overview"), {
				credentials: "include",
				cache: "no-store",
				headers: getAuthHeaders(authToken)
			});
			const parsed = await readJsonSafe(res);
			if (parsed.ok && parsed.data) setOverview(parsed.data);
			else setFeedback({
				type: "error",
				text: parsed.data?.error || "تعذّر تحميل بيانات إشعارات Web Push."
			});
		} catch (err) {
			setFeedback({
				type: "error",
				text: err instanceof Error ? err.message : "فشل الاتصال بالخادم."
			});
		} finally {
			setLoading(false);
		}
	}, [authToken]);
	(0, import_react.useEffect)(() => {
		fetchOverview();
	}, [fetchOverview]);
	const applyTemplate = (preset) => {
		setTemplateId(preset.id);
		if (lang === "en") {
			setTitle(preset.titleEn);
			setBody(preset.bodyEn);
		} else if (lang === "fr") {
			setTitle(preset.titleFr);
			setBody(preset.bodyFr);
		} else {
			setTitle(preset.titleAr);
			setBody(preset.bodyAr);
		}
		setClickUrl(preset.clickUrl);
		setFeedback(null);
	};
	const executeSend = async (mode) => {
		setFeedback(null);
		setSendingMode(mode);
		setConfirmBroadcastOpen(false);
		try {
			const res = await fetch(apiUrl("/api/admin/push/send"), {
				method: "POST",
				credentials: "include",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				body: JSON.stringify({
					title: title.trim(),
					body: body.trim(),
					templateId,
					imageUrl: imageUrl.trim() || null,
					clickUrl: clickUrl.trim() || "/",
					mode
				})
			});
			const parsed = await readJsonSafe(res);
			if (parsed.ok && parsed.data?.campaign) {
				if (parsed.data.overview) setOverview(parsed.data.overview);
				const c = parsed.data.campaign;
				setFeedback({
					type: c.status === "failed" ? "error" : c.status === "partial" ? "info" : "success",
					text: mode === "test_device" ? `تم إرسال الاختبار إلى أجهزة المدير (${c.successCount}/${c.targetedCount} ناجح).` : `تم البث اليدوي: استلم ${c.successCount} من أصل ${c.targetedCount} جهاز (فشل ${c.failureCount}، تعطيل تلقائي لـ ${c.invalidatedCount} توكن منتهٍ).`
				});
			} else setFeedback({
				type: "error",
				text: parsed.data?.error || "تعذّر إرسال إشعار Web Push."
			});
		} catch (err) {
			setFeedback({
				type: "error",
				text: err instanceof Error ? err.message : "حدث خطأ غير متوقع أثناء الإرسال."
			});
		} finally {
			setSendingMode(null);
		}
	};
	const handleRetryFailed = async (campaignId) => {
		setFeedback(null);
		setRetryingId(campaignId);
		try {
			const res = await fetch(apiUrl("/api/admin/push/retry-failed"), {
				method: "POST",
				credentials: "include",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				body: JSON.stringify({ campaignId })
			});
			const parsed = await readJsonSafe(res);
			if (parsed.ok && parsed.data?.campaign) {
				if (parsed.data.overview) setOverview(parsed.data.overview);
				const c = parsed.data.campaign;
				setFeedback({
					type: c.successCount > 0 ? "success" : "error",
					text: `نتيجة إعادة المحاولة: نجح ${c.successCount} من أصل ${c.targetedCount} جهاز.`
				});
			} else setFeedback({
				type: "error",
				text: parsed.data?.error || "تعذّر إعادة المحاولة."
			});
		} finally {
			setRetryingId(null);
		}
	};
	const handleCleanupInvalidTokens = async () => {
		setFeedback(null);
		setCleaningTokens(true);
		try {
			const res = await fetch(apiUrl("/api/admin/push/invalid-tokens"), {
				method: "DELETE",
				credentials: "include",
				headers: getAuthHeaders(authToken)
			});
			const parsed = await readJsonSafe(res);
			if (parsed.ok && parsed.data) {
				if (parsed.data.overview) setOverview(parsed.data.overview);
				setFeedback({
					type: "success",
					text: `تم تنظيف وحذف ${parsed.data.removedCount ?? 0} اشتراك غير نشط أو منتهي الصلاحية.`
				});
			} else setFeedback({
				type: "error",
				text: parsed.data?.error || "تعذّر تنظيف التوكنات."
			});
		} finally {
			setCleaningTokens(false);
		}
	};
	const stats = overview?.stats;
	const cfg = overview?.configStatus;
	const history = overview?.history || [];
	const formValid = title.trim().length >= 2 && body.trim().length >= 2;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-6",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-2xl border border-orange-500/30 bg-gradient-to-br from-[#0E1326] via-[#0B0F1F] to-[#160D08] p-5 space-y-4",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap items-center justify-between gap-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "flex h-11 w-11 items-center justify-center rounded-xl border border-orange-500/40 bg-orange-500/15 text-orange-400",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Radio, { className: "h-5 w-5" })
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
								className: "font-display text-base sm:text-lg font-extrabold text-white",
								children: "KRYPTON FF PUSH NOTIFICATIONS"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-xs text-[#94A3B8]",
								children: isAr ? "إرسال إشعارات Web Push حقيقية عبر Firebase Cloud Messaging (تحكم يدوي 100% للمدير فقط)." : "Real Firebase Cloud Messaging Web Push Console (100% Manual Admin Control Only)."
							})] })]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap items-center gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "inline-flex items-center gap-1.5 rounded-lg border border-orange-500/35 bg-orange-500/10 px-2.5 py-1 text-[11px] font-bold text-orange-300",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldAlert, { className: "h-3.5 w-3.5" }), isAr ? "إرسال يدوي حصري — بدون إرسال تلقائي" : "Manual Only — Zero Auto-Push"]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => void fetchOverview(),
								disabled: loading,
								className: "inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#080B16] px-3 py-1.5 text-xs font-semibold text-[#CBD5E1] hover:text-white cursor-pointer",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: `h-3.5 w-3.5 ${loading ? "animate-spin" : ""}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "تحديث" : "Refresh" })]
							})]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-xl border border-white/10 bg-[#080B16]/80 px-3.5 py-2.5 flex items-center justify-between",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[#94A3B8]",
									children: "Firebase Project ID"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "font-mono-tabular font-bold text-cyan-300",
									children: cfg?.messagingProjectId || "glass-booking-v1w5c"
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-xl border border-white/10 bg-[#080B16]/80 px-3.5 py-2.5 flex items-center justify-between",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[#94A3B8]",
									children: "Web VAPID Key (Client)"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: `font-bold ${cfg?.vapidConfigured ? "text-emerald-400" : "text-amber-300"}`,
									children: cfg?.vapidConfigured ? "Configured ✓" : "Missing VITE_FIREBASE_VAPID_KEY"
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-xl border border-white/10 bg-[#080B16]/80 px-3.5 py-2.5 flex items-center justify-between",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[#94A3B8]",
									children: "FCM Server Sender"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: `font-bold ${cfg?.fcmServerConfigured ? "text-emerald-400" : "text-amber-300"}`,
									children: cfg?.fcmServerConfigured ? "Configured ✓" : "Missing FIREBASE_SERVICE_ACCOUNT_JSON"
								})]
							})
						]
					}),
					cfg && (!cfg.vapidConfigured || !cfg.fcmServerConfigured) && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 text-xs text-amber-200 flex items-start gap-2.5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "h-4 w-4 shrink-0 mt-0.5 text-amber-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "space-y-1 leading-relaxed",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "font-bold",
								children: isAr ? "تهيئة متغيرات بيئة FCM مطلوبة للإرسال الحقيقي على المتصفح:" : "FCM Environment Variables Required for Real Delivery:"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: "text-amber-100/90",
								children: [!cfg.vapidConfigured && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "block",
									children: [
										"• أضف ",
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
											className: "font-mono-tabular text-white",
											children: "VITE_FIREBASE_VAPID_KEY"
										}),
										" من Firebase Console ← Cloud Messaging ← Web Push certificates."
									]
								}), !cfg.fcmServerConfigured && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "block",
									children: [
										"• أضف ",
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
											className: "font-mono-tabular text-white",
											children: "FIREBASE_SERVICE_ACCOUNT_JSON"
										}),
										" في متغيرات الخادم (Vercel) لتمكين الإرسال الفعلي عبر Firebase Admin Messaging."
									]
								})]
							})]
						})]
					})
				]
			}),
			feedback && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: `rounded-xl border p-3.5 text-xs flex items-start gap-2.5 ${feedback.type === "success" ? "border-emerald-400/35 bg-emerald-500/10 text-emerald-200" : feedback.type === "error" ? "border-red-400/35 bg-red-500/10 text-red-200" : "border-cyan-400/35 bg-cyan-500/10 text-cyan-200"}`,
				children: [feedback.type === "success" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-4 w-4 shrink-0 mt-0.5" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "h-4 w-4 shrink-0 mt-0.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: feedback.text })]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl border border-white/10 bg-[#0E1326] p-3.5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "text-[#94A3B8] flex items-center gap-1.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Smartphone, { className: "h-3.5 w-3.5 text-cyan-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "إجمالي الأجهزة" : "Total Devices" })]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "mt-1.5 text-xl font-extrabold font-mono-tabular text-white",
							children: stats?.totalDevices ?? 0
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl border border-white/10 bg-[#0E1326] p-3.5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "text-[#94A3B8] flex items-center gap-1.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-3.5 w-3.5 text-emerald-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "أجهزة نشطة" : "Active Devices" })]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "mt-1.5 text-xl font-extrabold font-mono-tabular text-emerald-400",
							children: stats?.activeDevices ?? 0
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl border border-white/10 bg-[#0E1326] p-3.5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "text-[#94A3B8] flex items-center gap-1.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Users, { className: "h-3.5 w-3.5 text-orange-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "مستخدمون فريدون" : "Unique Users" })]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "mt-1.5 text-xl font-extrabold font-mono-tabular text-orange-300",
							children: stats?.uniqueUsers ?? 0
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl border border-white/10 bg-[#0E1326] p-3.5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "text-[#94A3B8] flex items-center gap-1.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "h-3.5 w-3.5 text-amber-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "توكنات معطّلة" : "Invalid / Inactive" })]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "mt-1.5 text-xl font-extrabold font-mono-tabular text-amber-300",
							children: stats?.invalidTokensCount ?? 0
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl border border-white/10 bg-[#0E1326] p-3.5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "text-[#94A3B8] flex items-center gap-1.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Bell, { className: "h-3.5 w-3.5 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "الحملات المرسلة" : "Campaigns Sent" })]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "mt-1.5 text-xl font-extrabold font-mono-tabular text-white",
							children: stats?.campaignsSent ?? 0
						})]
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid grid-cols-1 lg:grid-cols-12 gap-5",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "lg:col-span-7 rounded-2xl border border-white/10 bg-[#0E1326] p-5 space-y-4 text-xs",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", {
								className: "font-display text-sm font-bold text-white flex items-center gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sparkles, { className: "h-4 w-4 text-orange-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "منشئ إشعار Push اليدوي" : "Manual Push Composer" })]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-[11px] text-[#94A3B8]",
								children: isAr ? "قوالب جاهزة سريعة:" : "Quick Templates:"
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "flex flex-wrap gap-2",
							children: PUSH_TEMPLATES.map((preset) => {
								const selected = templateId === preset.id;
								return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => applyTemplate(preset),
									className: `rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${selected ? "border-orange-400/60 bg-orange-500/20 text-orange-200" : "border-white/10 bg-[#080B16] text-[#94A3B8] hover:text-white"}`,
									children: preset.badge
								}, preset.id);
							})
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "space-y-1.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center justify-between",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "font-semibold text-[#CBD5E1]",
									children: isAr ? "عنوان الإشعار (2 - 100 حرف)" : "Notification Title"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "font-mono-tabular text-[10px] text-[#64748B]",
									children: [title.length, "/100"]
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								value: title,
								onChange: (e) => setTitle(e.target.value),
								maxLength: 100,
								placeholder: isAr ? "أدخل عنوان الإشعار..." : "Enter push title...",
								className: "w-full min-h-[40px] rounded-xl border border-white/10 bg-[#080B16] px-3.5 py-2 text-white"
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "space-y-1.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center justify-between",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "font-semibold text-[#CBD5E1]",
									children: isAr ? "نص الإشعار (2 - 500 حرف)" : "Notification Body"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "font-mono-tabular text-[10px] text-[#64748B]",
									children: [body.length, "/500"]
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", {
								rows: 3,
								value: body,
								onChange: (e) => setBody(e.target.value),
								maxLength: 500,
								placeholder: isAr ? "اكتب محتوى الرسالة للمشتركين..." : "Write notification message...",
								className: "w-full rounded-xl border border-white/10 bg-[#080B16] px-3.5 py-2.5 text-white resize-none"
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "grid grid-cols-1 sm:grid-cols-2 gap-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "space-y-1.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
									className: "font-semibold text-[#CBD5E1] flex items-center gap-1.5",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Image, { className: "h-3.5 w-3.5 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "رابط صورة اختياري (HTTPS)" : "Optional Image URL (HTTPS)" })]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									value: imageUrl,
									onChange: (e) => setImageUrl(e.target.value),
									placeholder: "https://...",
									dir: "ltr",
									className: "w-full min-h-[38px] rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-white font-mono-tabular"
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "space-y-1.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
									className: "font-semibold text-[#CBD5E1] flex items-center gap-1.5",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ExternalLink, { className: "h-3.5 w-3.5 text-orange-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "رابط الفتح عند النقر" : "Click Redirect URL" })]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									value: clickUrl,
									onChange: (e) => setClickUrl(e.target.value),
									placeholder: "/ or https://...",
									dir: "ltr",
									className: "w-full min-h-[38px] rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-white font-mono-tabular"
								})]
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap items-center gap-3 pt-2 border-t border-white/10",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								disabled: !formValid || sendingMode !== null,
								onClick: () => void executeSend("test_device"),
								className: "inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-cyan-400/35 bg-cyan-500/10 px-4 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/20 disabled:opacity-50 cursor-pointer",
								children: [sendingMode === "test_device" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-4 w-4 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Smartphone, { className: "h-4 w-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "إرسال اختبار لجهازي (Test Admin Device)" : "Send Test to My Device" })]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								disabled: !formValid || sendingMode !== null,
								onClick: () => setConfirmBroadcastOpen(true),
								className: "inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#FF7A00] to-[#FF3D00] px-5 py-2 text-xs font-extrabold text-white shadow-lg shadow-orange-500/20 hover:brightness-110 disabled:opacity-50 cursor-pointer",
								children: [sendingMode === "broadcast" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-4 w-4 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Send, { className: "h-4 w-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? `بث إشعار لجميع المشتركين (${stats?.activeDevices ?? 0})` : `Broadcast to All Subscribers (${stats?.activeDevices ?? 0})` })]
							})]
						})
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "lg:col-span-5 rounded-2xl border border-white/10 bg-[#0E1326] p-5 space-y-4",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between text-xs",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "font-display font-bold text-white",
								children: isAr ? "معاينة الإشعار الحيّة (Live Preview)" : "Live Notification Preview"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "rounded-md bg-white/5 px-2 py-0.5 text-[10px] text-[#94A3B8]",
								children: "Chrome / Android Push"
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "rounded-2xl border border-white/15 bg-[#080B16] p-4 space-y-3 shadow-xl",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center justify-between text-[11px] text-[#94A3B8]",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center gap-2",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
												src: "/favicon.svg",
												alt: "KRYPTON FF",
												className: "h-4 w-4 rounded-sm"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "font-semibold text-orange-300",
												children: "KRYPTON FF"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "·" }),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "الآن" })
										]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "font-mono-tabular text-[10px] text-[#64748B]",
										children: clickUrl.trim() || "/"
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "space-y-1",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "text-sm font-bold text-white break-words",
										children: title.trim() || (isAr ? "عنوان الإشعار" : "Notification Title")
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: "text-xs text-[#CBD5E1] leading-relaxed break-words",
										children: body.trim() || (isAr ? "سيظهر نص الإشعار هنا..." : "Notification body preview...")
									})]
								}),
								imageUrl.trim().startsWith("https://") && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "overflow-hidden rounded-xl border border-white/10 bg-black/40 max-h-40",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
										src: imageUrl.trim(),
										alt: "Push preview",
										className: "w-full h-32 object-cover"
									})
								})
							]
						}),
						overview?.lastSent && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "rounded-xl border border-white/10 bg-[#080B16]/70 p-3.5 text-[11px] space-y-1",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-[#94A3B8] font-semibold",
									children: isAr ? "آخر حملة تم إرسالها:" : "Last Sent Campaign:"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "font-bold text-white truncate",
									children: overview.lastSent.title
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "text-[#94A3B8] flex flex-wrap gap-x-3 gap-y-1 font-mono-tabular",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
											overview.lastSent.successCount,
											"/",
											overview.lastSent.targetedCount,
											" OK"
										] }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: ["· ", overview.lastSent.mode] }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: ["· ", new Date(overview.lastSent.createdAt).toLocaleString()] })
									]
								})
							]
						})
					]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-2xl border border-white/10 bg-[#0E1326] p-5 space-y-4 text-xs",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex flex-wrap items-center justify-between gap-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
						className: "font-display text-sm font-bold text-white",
						children: isAr ? "سجل حملات الإشعارات وإدارة التوكنات" : "Campaign History & Token Cleanup"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						disabled: cleaningTokens || (stats?.inactiveDevices ?? 0) === 0,
						onClick: () => void handleCleanupInvalidTokens(),
						className: "inline-flex items-center gap-1.5 rounded-xl border border-red-400/30 bg-red-500/10 px-3.5 py-2 font-semibold text-red-200 hover:bg-red-500/20 disabled:opacity-45 cursor-pointer",
						children: [cleaningTokens ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3.5 w-3.5 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? `تنظيف التوكنات المعطلة (${stats?.inactiveDevices ?? 0})` : `Purge Inactive Tokens (${stats?.inactiveDevices ?? 0})` })]
					})]
				}), history.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "rounded-xl border border-white/10 bg-[#080B16]/70 p-6 text-center text-[#94A3B8]",
					children: isAr ? "لم يتم إرسال أي حملة إشعارات يدوية بعد." : "No manual push campaigns have been sent yet."
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "overflow-x-auto",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", {
						className: "w-full text-start border-collapse",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", {
							className: "border-b border-white/10 text-[11px] text-[#94A3B8]",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-2 text-start",
									children: isAr ? "الإشعار" : "Notification"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-2 text-start",
									children: isAr ? "النمط" : "Mode"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-2 text-start",
									children: isAr ? "النتيجة" : "Delivery"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-2 text-start",
									children: isAr ? "الحالة" : "Status"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-2 text-start",
									children: isAr ? "التاريخ" : "Sent At"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "py-2.5 px-2 text-end",
									children: isAr ? "إجراء" : "Action"
								})
							]
						}) }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", {
							className: "divide-y divide-white/5",
							children: history.map((c) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", {
								className: "hover:bg-white/[0.02]",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
										className: "py-3 px-2 max-w-xs",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "font-bold text-white truncate",
												children: c.title
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "text-[11px] text-[#94A3B8] truncate",
												children: c.body
											}),
											c.errorSummary && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "text-[10px] text-amber-300 mt-0.5 truncate",
												children: c.errorSummary
											})
										]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
										className: "py-3 px-2",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "rounded-md border border-white/10 bg-[#080B16] px-2 py-0.5 font-mono-tabular text-[10px] text-[#CBD5E1]",
											children: c.mode
										})
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
										className: "py-3 px-2 font-mono-tabular text-[11px]",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "text-emerald-400 font-bold",
												children: c.successCount
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
												className: "text-[#64748B]",
												children: [" / ", c.targetedCount]
											}),
											c.invalidatedCount > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "text-[10px] text-amber-300",
												children: [
													"-",
													c.invalidatedCount,
													" invalid"
												]
											})
										]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
										className: "py-3 px-2",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: `inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${c.status === "sent" ? "border-emerald-400/30 bg-emerald-500/15 text-emerald-300" : c.status === "partial" ? "border-amber-400/30 bg-amber-500/15 text-amber-300" : "border-red-400/30 bg-red-500/15 text-red-300"}`,
											children: c.status
										})
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
										className: "py-3 px-2 font-mono-tabular text-[10px] text-[#94A3B8]",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { children: new Date(c.createdAt).toLocaleString() }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "truncate max-w-[140px]",
											children: c.sentByEmail
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
										className: "py-3 px-2 text-end",
										children: (c.failedSubscriptionIds?.length || 0) > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											disabled: retryingId === c.id,
											onClick: () => void handleRetryFailed(c.id),
											className: "inline-flex items-center gap-1 rounded-lg border border-cyan-400/30 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/20 disabled:opacity-50 cursor-pointer",
											children: [retryingId === c.id ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3 w-3 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RotateCcw, { className: "h-3 w-3" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "إعادة الفاشلة" : "Retry" })]
										})
									})
								]
							}, c.id))
						})]
					})
				})]
			}),
			confirmBroadcastOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "fixed inset-0 z-[90] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4",
				role: "dialog",
				"aria-modal": "true",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "w-full max-w-md rounded-2xl border border-orange-500/40 bg-[#0E1326] p-5 space-y-4 shadow-2xl text-xs",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h4", {
								className: "font-display text-sm font-extrabold text-white flex items-center gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Bell, { className: "h-4 w-4 text-orange-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "تأكيد بث الإشعار لجميع المشتركين" : "Confirm Global Push Broadcast" })]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setConfirmBroadcastOpen(false),
								className: "flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 text-[#94A3B8] hover:text-white cursor-pointer",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "h-4 w-4" })
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "rounded-xl border border-white/10 bg-[#080B16] p-3.5 space-y-2",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-[11px] text-orange-300 font-bold",
									children: isAr ? `سيصل هذا الإشعار فوراً إلى ${stats?.activeDevices ?? 0} جهاز نشط (${stats?.uniqueUsers ?? 0} مستخدم).` : `This will immediately notify ${stats?.activeDevices ?? 0} active devices (${stats?.uniqueUsers ?? 0} users).`
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "font-bold text-white",
									children: title.trim()
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-[#CBD5E1] leading-relaxed",
									children: body.trim()
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-end gap-2.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setConfirmBroadcastOpen(false),
								className: "rounded-xl border border-white/10 bg-white/5 px-4 py-2 font-semibold text-[#CBD5E1] hover:text-white cursor-pointer",
								children: isAr ? "إلغاء" : "Cancel"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => void executeSend("broadcast"),
								className: "inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#FF7A00] to-[#FF3D00] px-5 py-2 font-extrabold text-white hover:brightness-110 cursor-pointer",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Send, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "تأكيد وإرسال الآن" : "Confirm & Send Now" })]
							})]
						})
					]
				})
			})
		]
	});
}
export { AdminPushNotificationsPanel };
