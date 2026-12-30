import { r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import { I as Send, Jt as CircleAlert, V as RefreshCw, _n as require_react, _t as ImagePlus, cn as Bell, i as X, in as Bot, j as ShieldCheck, lt as LoaderCircle, qt as CircleCheck, st as Lock, tt as MessageSquarePlus } from "./vendor-icons-BDpXabJv.js";
import { A as apiUrl, D as markServerOnline, E as getServiceUnavailableMessage, M as getAuthHeaders, O as probeServerReachability, P as readJsonSafe, T as getNetworkOfflineMessage, a as isCacheFresh, c as setNotificationsCache, i as getNotificationsCache, n as getComplaintsCache, o as setComplaintsCache, w as useI18n } from "./index-Dlnp3fb6.js";
import { t as require_jsx_runtime } from "./vendor-react-D7WaWjj5.js";
// src/components/ComplaintsSection.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
var CATEGORY_OPTIONS = [
	{
		id: "account_checker",
		labels: {
			ar: "مشكلة فحص حساب Free Fire UID",
			en: "Free Fire UID check issue",
			fr: "Problème de vérification Free Fire UID"
		}
	},
	{
		id: "pubg_checker",
		labels: {
			ar: "مشكلة فحص حساب PUBG Mobile",
			en: "PUBG Mobile check issue",
			fr: "Problème de vérification PUBG Mobile"
		}
	},
	{
		id: "dna_card",
		labels: {
			ar: "مشكلة بطاقة KRYPTON DNA",
			en: "KRYPTON DNA card issue",
			fr: "Problème de carte KRYPTON DNA"
		}
	},
	{
		id: "account_access",
		labels: {
			ar: "الحساب وتسجيل الدخول",
			en: "Account & sign-in",
			fr: "Compte et connexion"
		}
	},
	{
		id: "other",
		labels: {
			ar: "استفسار أو شكوى أخرى",
			en: "Other inquiry or ticket",
			fr: "Autre demande ou ticket"
		}
	}
];
var STATUS_LABELS = {
	new: {
		labels: {
			ar: "جديدة — قيد انتظار رد الإدارة",
			en: "New — awaiting admin reply",
			fr: "Nouveau — en attente de réponse"
		},
		colorClass: "text-[#E2E8F0]"
	},
	in_progress: {
		labels: {
			ar: "قيد المعالجة",
			en: "In progress",
			fr: "En cours"
		},
		colorClass: "text-amber-300"
	},
	replied: {
		labels: {
			ar: "تم رد الإدارة",
			en: "Admin replied",
			fr: "Admin a répondu"
		},
		colorClass: "text-[#00E5FF]"
	},
	closed: {
		labels: {
			ar: "مغلقة",
			en: "Closed",
			fr: "Fermé"
		},
		colorClass: "text-[#94A3B8]"
	}
};
var COPY = {
	ar: {
		eyebrow: "SUPPORT & COMPLAINTS CENTER",
		heading: "قسم الشكاوى والإشعارات",
		subtitle: "أرسل شكواك ليتم حفظها في قاعدة البيانات برقم متابعة، مع رد استلام تلقائي فوري وإشعار داخل حسابك فور رد الإدارة.",
		authTitle: "سجّل الدخول لإرسال ومتابعة الشكاوى",
		authDesc: "نظام الشكاوى والإشعارات مرتبط بحسابك المسجّل لحماية خصوصية طلباتك وضمان وصول إشعارات ردود الإدارة إليك مباشرة.",
		loginBtn: "تسجيل الدخول",
		registerBtn: "إنشاء حساب جديد",
		newTicketTitle: "إرسال شكوى جديدة",
		categoryLabel: "تصنيف الشكوى",
		titleLabel: "عنوان الشكوى",
		titlePlaceholder: "مثال: تعذّر فحص معرف PUBG Mobile أو مشكلة في بطاقة DNA",
		orderLabel: "مرجع البطاقة / معرف اللاعب (اختياري)",
		orderPlaceholder: "DNA-XXXXXX أو Player UID",
		detailsLabel: "تفاصيل المشكلة",
		detailsPlaceholder: "اشرح تفاصيل المشكلة، معرف اللاعب (UID)، أو رمز شهادة DNA...",
		submitErr: "تعذّر إرسال الشكوى.",
		submitNetErr: "خطأ في الشبكة أثناء إرسال الشكوى.",
		submitOk: (code) => `تم تسجيل شكواك برقم ${code} وإصدار الرد الآلي الفوري.`,
		submitting: "جاري التسجيل...",
		submitBtn: "إرسال الشكوى",
		notificationsTitle: (count) => `الإشعارات (${count} غير مقروءة)`,
		markAllRead: "تحديد الكل كمقروء",
		noNotifications: "لا توجد إشعارات بعد. ستظهر هنا إشعارات ردود الإدارة على شكاواك والتنبيهات الرسمية.",
		newBadge: "جديد",
		myTicketsTitle: (count) => `شكاواي ومتابعة الردود (${count})`,
		noTickets: "لم تقم بإرسال أي شكوى بعد. يمكنك إرسال شكوى من النموذج المجاور وسيقوم النظام بتسجيلها وإصدار رد استلام فوري.",
		adminNewReply: "رد جديد من الإدارة",
		followUpPlaceholder: "أضف متابعة أو توضيحاً للإدارة...",
		sendBtn: "إرسال"
	},
	en: {
		eyebrow: "SUPPORT & COMPLAINTS CENTER",
		heading: "Support Tickets & Notifications",
		subtitle: "Submit a ticket saved with a tracking code, instant auto-acknowledgment, and in-account notifications when an admin replies.",
		authTitle: "Sign in to submit and track tickets",
		authDesc: "The support and notifications system is linked to your account to protect privacy and deliver admin replies directly to you.",
		loginBtn: "Sign In",
		registerBtn: "Create Account",
		newTicketTitle: "Submit a New Ticket",
		categoryLabel: "Category",
		titleLabel: "Ticket Subject",
		titlePlaceholder: "e.g. Unable to check PUBG Mobile UID or DNA card issue",
		orderLabel: "Card Ref / Player UID (optional)",
		orderPlaceholder: "DNA-XXXXXX or Player UID",
		detailsLabel: "Issue Details",
		detailsPlaceholder: "Describe the issue, player UID, or DNA certificate code...",
		submitErr: "Failed to submit ticket.",
		submitNetErr: "Network error while submitting ticket.",
		submitOk: (code) => `Your ticket ${code} has been submitted with an instant auto-reply.`,
		submitting: "Submitting...",
		submitBtn: "Submit Ticket",
		notificationsTitle: (count) => `Notifications (${count} unread)`,
		markAllRead: "Mark all as read",
		noNotifications: "No notifications yet. Admin replies and platform notices will appear here.",
		newBadge: "NEW",
		myTicketsTitle: (count) => `My Tickets & Replies (${count})`,
		noTickets: "You have not submitted any tickets yet. Use the form to open one and receive an instant confirmation.",
		adminNewReply: "New admin reply",
		followUpPlaceholder: "Add a follow-up note for the team...",
		sendBtn: "Send"
	},
	fr: {
		eyebrow: "SUPPORT & COMPLAINTS CENTER",
		heading: "Tickets de support et notifications",
		subtitle: "Envoyez un ticket enregistré avec un code de suivi, un accusé automatique instantané et des notifications dès qu’un admin répond.",
		authTitle: "Connectez-vous pour ouvrir et suivre vos tickets",
		authDesc: "Le support est lié à votre compte pour protéger vos demandes et vous transmettre les réponses de l’équipe.",
		loginBtn: "Connexion",
		registerBtn: "Créer un compte",
		newTicketTitle: "Ouvrir un nouveau ticket",
		categoryLabel: "Catégorie",
		titleLabel: "Objet du ticket",
		titlePlaceholder: "ex. Impossible de vérifier un UID PUBG ou problème de carte DNA",
		orderLabel: "Réf. carte / UID joueur (optionnel)",
		orderPlaceholder: "DNA-XXXXXX ou Player UID",
		detailsLabel: "Détails du problème",
		detailsPlaceholder: "Décrivez le problème, l’UID joueur ou le code DNA...",
		submitErr: "Impossible d’envoyer le ticket.",
		submitNetErr: "Erreur réseau lors de l’envoi du ticket.",
		submitOk: (code) => `Votre ticket ${code} a été enregistré avec une réponse automatique.`,
		submitting: "Envoi...",
		submitBtn: "Envoyer le ticket",
		notificationsTitle: (count) => `Notifications (${count} non lues)`,
		markAllRead: "Tout marquer comme lu",
		noNotifications: "Aucune notification pour le moment. Les réponses admin et alertes de la plateforme apparaîtront ici.",
		newBadge: "NOUVEAU",
		myTicketsTitle: (count) => `Mes tickets et réponses (${count})`,
		noTickets: "Vous n’avez encore envoyé aucun ticket. Utilisez le formulaire pour ouvrir une demande.",
		adminNewReply: "Nouvelle réponse admin",
		followUpPlaceholder: "Ajouter un message de suivi...",
		sendBtn: "Envoyer"
	}
};
function ComplaintsSection({ currentUser, authToken, onOpenAuth, onNotificationsSynced, onFeatureDisabled }) {
	const { lang, dir } = useI18n();
	const c = COPY[lang] || COPY.ar;
	const isAr = lang === "ar";
	const currentUserIdInit = currentUser?.id ?? null;
	const [complaints, setComplaints] = (0, import_react.useState)(() => getComplaintsCache(currentUserIdInit)?.complaints ?? []);
	const [notifications, setNotifications] = (0, import_react.useState)(() => getNotificationsCache(currentUserIdInit)?.notifications ?? []);
	const [loadingList, setLoadingList] = (0, import_react.useState)(false);
	const [loadError, setLoadError] = (0, import_react.useState)(null);
	const [category, setCategory] = (0, import_react.useState)("account_checker");
	const [title, setTitle] = (0, import_react.useState)("");
	const [orderCode, setOrderCode] = (0, import_react.useState)("");
	const [details, setDetails] = (0, import_react.useState)("");
	const [attachmentDataUrl, setAttachmentDataUrl] = (0, import_react.useState)(null);
	const [attachmentName, setAttachmentName] = (0, import_react.useState)("");
	const [lightboxSrc, setLightboxSrc] = (0, import_react.useState)(null);
	const fileInputRef = (0, import_react.useRef)(null);
	const [submitting, setSubmitting] = (0, import_react.useState)(false);
	const [error, setError] = (0, import_react.useState)(null);
	const [successMsg, setSuccessMsg] = (0, import_react.useState)(null);
	const [replyTextMap, setReplyTextMap] = (0, import_react.useState)({});
	const [followUpErrorMap, setFollowUpErrorMap] = (0, import_react.useState)({});
	const [sendingFollowUpId, setSendingFollowUpId] = (0, import_react.useState)(null);
	const loadAbortRef = (0, import_react.useRef)(null);
	const currentUserId = currentUser?.id ?? null;
	const getHeaders = (0, import_react.useCallback)(() => {
		return getAuthHeaders(authToken, { "Content-Type": "application/json" });
	}, [authToken]);
	const loadData = (0, import_react.useCallback)(async (options) => {
		if (!currentUserId) {
			loadAbortRef.current?.abort();
			setComplaints([]);
			setNotifications([]);
			setLoadError(null);
			onNotificationsSynced(0);
			return;
		}
		const cachedComp = getComplaintsCache(currentUserId);
		const cachedNote = getNotificationsCache(currentUserId);
		if (cachedComp) setComplaints(cachedComp.complaints);
		if (cachedNote) {
			setNotifications(cachedNote.notifications);
			onNotificationsSynced(cachedNote.unreadCount);
		}
		const force = options?.force === true;
		const bothFresh = isCacheFresh(cachedComp) && isCacheFresh(cachedNote);
		if (!force && bothFresh) {
			setLoadError(null);
			return;
		}
		loadAbortRef.current?.abort();
		const controller = new AbortController();
		loadAbortRef.current = controller;
		setLoadingList(true);
		setLoadError(null);
		try {
			const headers = getAuthHeaders(authToken);
			const [compRes, noteRes] = await Promise.all([fetch(apiUrl("/api/complaints/my"), {
				credentials: "include",
				cache: "no-store",
				signal: controller.signal,
				headers
			}), fetch(apiUrl("/api/notifications/my"), {
				credentials: "include",
				cache: "no-store",
				signal: controller.signal,
				headers
			})]);
			if (controller.signal.aborted) return;
			const [parsedComp, parsedNote] = await Promise.all([readJsonSafe(compRes), readJsonSafe(noteRes)]);
			if (controller.signal.aborted) return;
			if (parsedComp.ok && parsedComp.data) {
				markServerOnline();
				const list = parsedComp.data.complaints || [];
				setComplaints(list);
				setComplaintsCache(currentUserId, list);
			}
			if (parsedNote.ok && parsedNote.data) {
				markServerOnline();
				const list = parsedNote.data.notifications || [];
				const unread = parsedNote.data.unreadCount || 0;
				setNotifications(list);
				setNotificationsCache(currentUserId, list, unread);
				onNotificationsSynced(unread);
			}
			if (!parsedComp.ok || !parsedNote.ok) setLoadError(parsedComp.error || parsedNote.error || (isAr ? "تعذّر تحميل الشكاوى أو الإشعارات. اضغط لإعادة المحاولة." : lang === "fr" ? "Impossible de charger les tickets ou notifications. Cliquez pour réessayer." : "Failed to load tickets or notifications. Click to retry."));
		} catch (err) {
			if (err?.name === "AbortError") return;
			const reachable = await probeServerReachability({ force: true });
			setLoadError(reachable ? getServiceUnavailableMessage("complaints", lang) : getNetworkOfflineMessage("complaints", lang));
		} finally {
			if (loadAbortRef.current === controller) {
				loadAbortRef.current = null;
				setLoadingList(false);
			}
		}
	}, [
		currentUserId,
		authToken,
		onNotificationsSynced,
		isAr,
		lang
	]);
	(0, import_react.useEffect)(() => {
		loadData();
		return () => {
			loadAbortRef.current?.abort();
		};
	}, [loadData]);
	const handleAttachmentChange = (e) => {
		const file = e.target.files?.[0];
		e.target.value = "";
		if (!file) return;
		if (!(/* @__PURE__ */ new Set([
			"image/jpeg",
			"image/png",
			"image/webp"
		])).has(file.type)) {
			setError(isAr ? "صيغة الصورة غير مدعومة. اختر JPG أو PNG أو WEBP فقط (ملفات SVG ممنوعة)." : lang === "fr" ? "Format non pris en charge. JPG, PNG ou WEBP uniquement (SVG interdit)." : "Unsupported image format. Choose JPG, PNG, or WEBP only (SVG is blocked).");
			return;
		}
		if (file.size > 15e5) {
			setError(isAr ? "حجم الصورة كبير جداً. الحد الأقصى 1.5 ميجابايت." : lang === "fr" ? "Image trop volumineuse (max 1,5 Mo)." : "Image is too large. Maximum size is 1.5 MB.");
			return;
		}
		const reader = new FileReader();
		reader.onload = () => {
			if (typeof reader.result === "string") {
				setError(null);
				setAttachmentDataUrl(reader.result);
				setAttachmentName(file.name.slice(0, 80));
			}
		};
		reader.onerror = () => {
			setError(isAr ? "تعذّر قراءة الصورة المحددة." : "Failed to read selected image.");
		};
		reader.readAsDataURL(file);
	};
	const handleSubmitComplaint = async (e) => {
		e.preventDefault();
		setError(null);
		setSuccessMsg(null);
		setSubmitting(true);
		try {
			const res = await fetch(apiUrl("/api/complaints"), {
				method: "POST",
				credentials: "include",
				headers: getHeaders(),
				body: JSON.stringify({
					category,
					title: title.trim(),
					orderCode: orderCode.trim() || void 0,
					details: details.trim(),
					...attachmentDataUrl ? {
						attachmentDataUrl,
						attachmentName: attachmentName || "attachment"
					} : {}
				})
			});
			const parsed = await readJsonSafe(res);
			if (parsed.data?.featureDisabled && onFeatureDisabled) {
				onFeatureDisabled({
					title: parsed.data.alertTitle,
					message: parsed.data.alertMessage,
					featureLabel: isAr ? "قسم الشكاوى والدعم" : "Support & Complaints"
				});
				return;
			}
			if (!parsed.ok || !parsed.data?.complaint) {
				markServerOnline();
				setError(parsed.error || parsed.data?.error || c.submitErr);
			} else {
				markServerOnline();
				setSuccessMsg(c.submitOk(parsed.data.complaint.complaintCode));
				setTitle("");
				setOrderCode("");
				setDetails("");
				setAttachmentDataUrl(null);
				setAttachmentName("");
				await loadData({ force: true });
			}
		} catch {
			const reachable = await probeServerReachability({ force: true });
			setError(reachable ? getServiceUnavailableMessage("complaints", lang) : getNetworkOfflineMessage("complaints", lang));
		} finally {
			setSubmitting(false);
		}
	};
	const handleSendFollowUp = async (complaintId) => {
		const body = (replyTextMap[complaintId] || "").trim();
		if (body.length < 2) return;
		setSendingFollowUpId(complaintId);
		setFollowUpErrorMap((prev) => {
			const next = { ...prev };
			delete next[complaintId];
			return next;
		});
		try {
			const res = await fetch(apiUrl(`/api/complaints/${complaintId}/messages`), {
				method: "POST",
				credentials: "include",
				headers: getHeaders(),
				body: JSON.stringify({ body })
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok) {
				markServerOnline();
				setFollowUpErrorMap((prev) => ({
					...prev,
					[complaintId]: parsed.error || parsed.data?.error || (isAr ? "تعذّر إرسال المتابعة. حاول مرة أخرى." : "Failed to send follow-up.")
				}));
				return;
			}
			markServerOnline();
			setReplyTextMap((prev) => ({
				...prev,
				[complaintId]: ""
			}));
			await loadData({ force: true });
		} catch {
			const reachable = await probeServerReachability({ force: true });
			setFollowUpErrorMap((prev) => ({
				...prev,
				[complaintId]: reachable ? getServiceUnavailableMessage("complaints", lang) : getNetworkOfflineMessage("complaints", lang)
			}));
		} finally {
			setSendingFollowUpId(null);
		}
	};
	const handleMarkAllRead = async () => {
		try {
			if (!(await fetch(apiUrl("/api/notifications/read"), {
				method: "POST",
				credentials: "include",
				headers: getHeaders(),
				body: JSON.stringify({})
			})).ok) {
				setLoadError(isAr ? "تعذّر تحديث حالة الإشعارات." : "Failed to update notification status.");
				return;
			}
			await loadData({ force: true });
		} catch {
			setLoadError(isAr ? "خطأ في الشبكة أثناء تحديث الإشعارات." : "Network error updating notifications.");
		}
	};
	const unreadNotesCount = notifications.filter((n) => !n.read).length;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		id: "complaints",
		dir,
		className: "relative z-10 py-14 sm:py-20",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "mx-auto max-w-7xl px-4 sm:px-6 space-y-8",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex flex-col md:flex-row md:items-end justify-between gap-4",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "text-xs font-semibold tracking-wider text-[#00E5FF]",
					children: c.eyebrow
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
					className: "mt-1 font-display text-2xl sm:text-4xl font-bold text-[#F8FAFC] text-balance",
					children: c.heading
				})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "max-w-md text-sm text-[#94A3B8]",
					children: c.subtitle
				})]
			}), !currentUser ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-2xl krypton-surface-elevated p-5 sm:p-10 text-center space-y-5 max-w-2xl mx-auto",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "mx-auto w-12 h-12 rounded-2xl bg-[#00E5FF]/15 text-[#00E5FF] flex items-center justify-center",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Lock, { className: "h-6 w-6" })
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "space-y-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
							className: "font-display text-xl font-bold text-[#F8FAFC]",
							children: c.authTitle
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-sm text-[#94A3B8]",
							children: c.authDesc
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap justify-center gap-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => onOpenAuth("login"),
							className: "min-h-[44px] rounded-xl bg-[#00E5FF] px-6 py-3 text-sm font-bold text-[#080B16] hover:bg-[#38EEFF] cursor-pointer",
							children: c.loginBtn
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => onOpenAuth("register"),
							className: "min-h-[44px] rounded-xl border border-white/10 bg-[#0E1326] px-6 py-3 text-sm font-semibold text-[#F8FAFC] hover:border-[#E2E8F0] cursor-pointer",
							children: c.registerBtn
						})]
					})
				]
			}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid grid-cols-1 lg:grid-cols-12 gap-6 items-start",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "lg:col-span-5 min-w-0 space-y-6",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-2xl krypton-surface-elevated p-4 sm:p-6 space-y-4",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(MessageSquarePlus, { className: "h-5 w-5 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
								className: "font-display text-lg font-bold text-[#F8FAFC]",
								children: c.newTicketTitle
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
							onSubmit: handleSubmitComplaint,
							className: "space-y-4",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									htmlFor: "cmp-cat",
									className: "block text-xs text-[#94A3B8] mb-1.5",
									children: c.categoryLabel
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
									id: "cmp-cat",
									value: category,
									onChange: (e) => setCategory(e.target.value),
									className: "w-full rounded-xl border border-white/10 bg-[#080B16] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none",
									children: CATEGORY_OPTIONS.map((opt) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: opt.id,
										children: opt.labels[lang] || opt.labels.ar
									}, opt.id))
								})] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									htmlFor: "cmp-title",
									className: "block text-xs text-[#94A3B8] mb-1.5",
									children: c.titleLabel
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									id: "cmp-title",
									type: "text",
									required: true,
									minLength: 4,
									value: title,
									onChange: (e) => setTitle(e.target.value),
									placeholder: c.titlePlaceholder,
									className: "w-full rounded-xl border border-white/10 bg-[#080B16] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none"
								})] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									htmlFor: "cmp-order",
									className: "block text-xs text-[#94A3B8] mb-1.5",
									children: c.orderLabel
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									id: "cmp-order",
									type: "text",
									value: orderCode,
									onChange: (e) => setOrderCode(e.target.value.toUpperCase()),
									placeholder: c.orderPlaceholder,
									className: "w-full rounded-xl border border-white/10 bg-[#080B16] px-3.5 py-2.5 text-sm font-mono-tabular text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none"
								})] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									htmlFor: "cmp-details",
									className: "block text-xs text-[#94A3B8] mb-1.5",
									children: c.detailsLabel
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", {
									id: "cmp-details",
									required: true,
									minLength: 10,
									rows: 4,
									value: details,
									onChange: (e) => setDetails(e.target.value),
									placeholder: c.detailsPlaceholder,
									className: "w-full rounded-xl border border-white/10 bg-[#080B16] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none"
								})] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "space-y-2",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "block text-xs text-[#94A3B8]",
											children: isAr ? "إرفاق صورة توضيحية (اختياري · JPG/PNG/WEBP حتى 1.5MB)" : lang === "fr" ? "Capture d’écran (optionnel · JPG/PNG/WEBP, max 1,5 Mo)" : "Attach screenshot (optional · JPG/PNG/WEBP up to 1.5 MB)"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											ref: fileInputRef,
											type: "file",
											accept: "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp",
											onChange: handleAttachmentChange,
											className: "sr-only"
										}),
										attachmentDataUrl ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex items-center gap-3 rounded-xl border border-[#00E5FF]/35 bg-[#080B16] p-2.5",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
													type: "button",
													onClick: () => setLightboxSrc(attachmentDataUrl),
													className: "h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-white/10 cursor-pointer",
													children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
														src: attachmentDataUrl,
														alt: attachmentName || "Attachment preview",
														className: "h-full w-full object-cover"
													})
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "min-w-0 flex-1 text-xs",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
														className: "font-semibold text-[#F8FAFC] truncate",
														children: attachmentName
													}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
														className: "text-[11px] text-[#00FF87]",
														children: isAr ? "جاهز للإرسال" : lang === "fr" ? "Prêt à envoyer" : "Ready to send"
													})]
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
													type: "button",
													onClick: () => {
														setAttachmentDataUrl(null);
														setAttachmentName("");
													},
													"aria-label": isAr ? "إزالة الصورة" : "Remove image",
													className: "rounded-lg p-1.5 text-[#94A3B8] hover:bg-rose-500/15 hover:text-rose-300 cursor-pointer",
													children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "h-4 w-4" })
												})
											]
										}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											onClick: () => fileInputRef.current?.click(),
											className: "w-full flex items-center justify-center gap-2 rounded-xl border border-dashed border-white/15 bg-[#080B16]/70 px-3.5 py-3 text-xs font-semibold text-[#CBD5E1] hover:border-[#00E5FF]/55 hover:text-[#00E5FF] transition-colors cursor-pointer",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ImagePlus, { className: "h-4 w-4 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "اختر صورة من جهازك" : lang === "fr" ? "Choisir une image" : "Choose an image" })]
										})
									]
								}),
								error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200",
									children: error
								}),
								successMsg && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "rounded-xl border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-3.5 py-2.5 text-xs text-[#00E5FF] flex items-center gap-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-4 w-4 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: successMsg })]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "submit",
									disabled: submitting,
									className: "w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#00E5FF] py-3 text-sm font-bold text-[#080B16] hover:bg-[#38EEFF] disabled:opacity-60 cursor-pointer",
									children: [submitting ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-4 w-4 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Send, { className: "h-4 w-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: submitting ? c.submitting : c.submitBtn })]
								})
							]
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-2xl krypton-surface p-4 sm:p-6 space-y-4",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Bell, { className: "h-4 w-4 text-[#E2E8F0]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
									className: "font-display text-base font-bold text-[#F8FAFC]",
									children: c.notificationsTitle(unreadNotesCount)
								})]
							}), unreadNotesCount > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => void handleMarkAllRead(),
								className: "text-xs text-[#00E5FF] hover:underline cursor-pointer",
								children: c.markAllRead
							})]
						}), notifications.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-xs text-[#94A3B8]",
							children: c.noNotifications
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "space-y-2 max-h-72 overflow-y-auto",
							children: notifications.map((note) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: `rounded-xl border p-3 text-xs space-y-1 ${note.read ? "border-white/10 bg-[#080B16]/60" : "border-[#00E5FF]/50 bg-[#00E5FF]/10"}`,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center justify-between gap-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "font-bold text-[#F8FAFC]",
										children: note.title
									}), !note.read && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[10px] font-semibold text-[#00E5FF]",
										children: c.newBadge
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-[#94A3B8]",
									children: note.body
								})]
							}, note.id))
						})]
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "lg:col-span-7 min-w-0 space-y-4",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
								className: "font-display text-lg font-bold text-[#F8FAFC]",
								children: c.myTicketsTitle(complaints.length)
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => void loadData({ force: true }),
								disabled: loadingList,
								className: "rounded-lg border border-white/10 p-1.5 text-[#94A3B8] hover:text-white disabled:opacity-50 cursor-pointer",
								"aria-label": "Refresh",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: `h-4 w-4 ${loadingList ? "animate-spin text-[#00E5FF]" : ""}` })
							})]
						}),
						loadError && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 flex items-center justify-between gap-3 text-xs text-red-200",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center gap-2 min-w-0",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleAlert, { className: "h-4 w-4 shrink-0 text-red-300" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: loadError })]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => void loadData({ force: true }),
								className: "shrink-0 rounded-lg border border-red-400/40 bg-red-500/20 px-3 py-1.5 font-semibold text-red-100 hover:bg-red-500/30 cursor-pointer",
								children: isAr ? "إعادة المحاولة" : "Retry"
							})]
						}),
						complaints.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "rounded-2xl krypton-surface p-6 sm:p-8 text-center text-sm text-[#94A3B8]",
							children: c.noTickets
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "space-y-4",
							children: complaints.map((comp) => {
								const statusMeta = STATUS_LABELS[comp.status];
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "rounded-2xl krypton-surface-elevated p-4 sm:p-6 space-y-4",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex flex-wrap items-start justify-between gap-2 border-b border-white/10 pb-3",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex flex-wrap items-center gap-2 text-xs",
												children: [
													/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
														className: "font-mono-tabular font-bold text-[#00E5FF]",
														children: comp.complaintCode
													}),
													comp.orderCode && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
														className: "font-mono-tabular text-[#E2E8F0]",
														children: ["· ", comp.orderCode]
													}),
													comp.unreadByUser && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
														className: "text-[#00E5FF] font-bold",
														children: ["· ", c.adminNewReply]
													})
												]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", {
												className: "mt-1 text-base font-bold text-[#F8FAFC]",
												children: comp.title
											})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: `text-xs font-semibold ${statusMeta.colorClass}`,
												children: statusMeta.labels[lang] || statusMeta.labels.ar
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "space-y-2.5",
											children: comp.messages.map((m) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: `rounded-xl border p-3.5 text-xs space-y-1.5 ${m.senderRole === "admin" ? "border-[#00E5FF]/40 bg-[#00E5FF]/10" : m.senderRole === "ai" ? "border-[#E2E8F0]/35 bg-[#E2E8F0]/10" : "border-white/10 bg-[#080B16]"}`,
												children: [
													/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
														className: "flex flex-wrap items-center justify-between gap-1.5 text-[11px]",
														children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
															className: "inline-flex items-center gap-1.5 font-bold text-[#F8FAFC]",
															children: [
																m.senderRole === "admin" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, { className: "h-3.5 w-3.5 text-[#00E5FF]" }),
																m.senderRole === "ai" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Bot, { className: "h-3.5 w-3.5 text-[#E2E8F0]" }),
																/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: m.senderName })
															]
														}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
															className: "text-[#94A3B8] font-mono-tabular",
															children: new Date(m.createdAt).toLocaleString()
														})]
													}),
													/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
														className: "whitespace-pre-wrap leading-relaxed text-[#F8FAFC]",
														children: m.body
													}),
													m.attachment?.dataUrl && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
														type: "button",
														onClick: () => setLightboxSrc(m.attachment.dataUrl),
														className: "mt-2 block overflow-hidden rounded-lg border border-white/10 bg-[#080B16] cursor-pointer hover:border-[#00E5FF]/60 transition-colors",
														children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
															src: m.attachment.dataUrl,
															alt: m.attachment.name || "Attachment",
															loading: "lazy",
															className: "max-h-44 w-auto object-contain"
														})
													})
												]
											}, m.id))
										}),
										comp.status !== "closed" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "space-y-2 pt-2",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex flex-col sm:flex-row gap-2",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													type: "text",
													value: replyTextMap[comp.id] || "",
													onChange: (e) => setReplyTextMap((prev) => ({
														...prev,
														[comp.id]: e.target.value
													})),
													placeholder: c.followUpPlaceholder,
													className: "flex-1 min-w-0 min-h-[44px] rounded-xl border border-white/10 bg-[#080B16] px-3.5 py-2 text-xs text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
													type: "button",
													disabled: sendingFollowUpId === comp.id,
													onClick: () => void handleSendFollowUp(comp.id),
													className: "min-h-[44px] rounded-xl bg-[#0E1326] border border-white/10 px-4 py-2 text-xs font-semibold text-[#F8FAFC] hover:border-[#00E5FF] disabled:opacity-50 cursor-pointer",
													children: sendingFollowUpId === comp.id ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-4 w-4 animate-spin mx-auto" }) : c.sendBtn
												})]
											}), followUpErrorMap[comp.id] && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
												className: "text-xs text-red-300",
												children: followUpErrorMap[comp.id]
											})]
										})
									]
								}, comp.id);
							})
						})
					]
				})]
			})]
		}), lightboxSrc && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			role: "dialog",
			"aria-modal": "true",
			onClick: () => setLightboxSrc(null),
			className: "fixed inset-0 z-[120] flex items-center justify-center bg-black/85 backdrop-blur-sm p-4",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				type: "button",
				onClick: () => setLightboxSrc(null),
				"aria-label": isAr ? "إغلاق الصورة" : "Close image",
				className: "absolute top-4 end-4 rounded-xl border border-white/20 bg-[#0E1326] p-2.5 text-[#F8FAFC] hover:border-[#00E5FF] cursor-pointer",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "h-5 w-5" })
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
				src: lightboxSrc,
				alt: "Complaint attachment",
				onClick: (e) => e.stopPropagation(),
				className: "max-h-[85dvh] max-w-[92vw] rounded-2xl border border-white/15 object-contain shadow-2xl"
			})]
		})]
	});
}
export { ComplaintsSection };
