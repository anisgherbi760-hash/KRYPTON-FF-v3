import { r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import { $t as Check, A as Shield, D as Sparkles, Et as Gem, F as Server, Ft as Dna, L as Search, Lt as Crown, Qt as ChevronDown, Tt as GitCompare, Ut as Clock, V as RefreshCw, W as Plus, _n as require_react, bt as Heart, dn as Award, f as UserCheck, ft as Layers, i as X, l as Users, lt as LoaderCircle, nn as Calendar, qt as CircleCheck, v as TriangleAlert, vt as Hourglass, w as Swords, wt as Globe, y as Trash2, yt as History } from "./vendor-icons-BDpXabJv.js";
import { A as apiUrl, D as markServerOnline, E as getServiceUnavailableMessage, M as getAuthHeaders, N as getStoredAuthToken, O as probeServerReachability, P as readJsonSafe, T as getNetworkOfflineMessage, v as UserAvatar, w as useI18n } from "./index-Dlnp3fb6.js";
import { n as streamAccountCheck, r as streamFreeFireLikesOrder, t as AccountCheckProgressBar } from "./AccountCheckProgressBar-CYP3yh8y.js";
import { t as NFTOKEN_SUPPORTED_REGIONS } from "./krypton-DGECFAm1.js";
import { r as require_react_dom, t as require_jsx_runtime } from "./vendor-react-D7WaWjj5.js";
// src/components/AccountComparisonModal.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_react_dom = require_react_dom();
var import_jsx_runtime = require_jsx_runtime();
var REGION_OPTIONS = [
	"AUTO",
	"IND",
	"BD",
	"ME",
	"EU",
	"BR",
	"SG",
	"ID",
	"TH"
];
var DEFAULT_BANNER_WEBP = "/assets/freefire/ff_hero_bg.webp";
var DEFAULT_BANNER_JPG = "/assets/freefire/ff_hero_bg.jpg";
var SLOT_COLORS = [
	"text-[#00E5FF]",
	"text-purple-400",
	"text-[#FF6B00]",
	"text-emerald-400"
];
var SLOT_BADGE_BORDERS = [
	"border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#00E5FF]",
	"border-purple-400/40 bg-purple-400/10 text-purple-300",
	"border-[#FF6B00]/40 bg-[#FF6B00]/10 text-[#FF8C33]",
	"border-emerald-400/40 bg-emerald-400/10 text-emerald-300"
];
function createEmptySlot(index) {
	return {
		id: `slot-${index}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
		uid: "",
		region: "AUTO",
		loading: false,
		profile: null,
		error: null,
		checkedAt: null,
		bannerFailed: false
	};
}
var COMPARISON_ROWS = [
	{
		key: "level",
		label: {
			ar: "المستوى (Level)",
			en: "Level",
			fr: "Niveau"
		},
		numericCompare: "higher_is_better",
		getNumeric: (p) => typeof p.level === "number" && Number.isFinite(p.level) ? p.level : null,
		format: (p) => p?.level != null ? String(p.level) : "N/A"
	},
	{
		key: "likes",
		label: {
			ar: "الإعجابات (Likes)",
			en: "Likes",
			fr: "Likes"
		},
		numericCompare: "higher_is_better",
		getNumeric: (p) => typeof p.likes === "number" && Number.isFinite(p.likes) ? p.likes : null,
		format: (p) => p?.likes != null ? p.likes.toLocaleString() : "N/A"
	},
	{
		key: "brRank",
		label: {
			ar: "BR Rank",
			en: "BR Rank",
			fr: "Rang BR"
		},
		numericCompare: "none",
		format: (p) => {
			if (!p) return "N/A";
			const base = p.brRank || "";
			if (!base && p.brPoints == null) return "N/A";
			return `${base || "N/A"}${p.brPoints != null ? ` (${p.brPoints.toLocaleString()} pts)` : ""}`;
		}
	},
	{
		key: "brMaxRank",
		label: {
			ar: "أعلى BR Rank",
			en: "BR Max Rank",
			fr: "Meilleur Rang BR"
		},
		numericCompare: "none",
		format: (p) => p?.brMaxRank || "N/A"
	},
	{
		key: "brPoints",
		label: {
			ar: "نقاط BR",
			en: "BR Points",
			fr: "Points BR"
		},
		numericCompare: "higher_is_better",
		getNumeric: (p) => typeof p.brPoints === "number" && Number.isFinite(p.brPoints) ? p.brPoints : null,
		format: (p) => p?.brPoints != null ? p.brPoints.toLocaleString() : "N/A"
	},
	{
		key: "csRank",
		label: {
			ar: "CS Rank",
			en: "CS Rank",
			fr: "Rang CS"
		},
		numericCompare: "none",
		format: (p) => {
			if (!p) return "N/A";
			const base = p.csRank || "";
			if (!base && p.csStars == null) return "N/A";
			return `${base || "N/A"}${p.csStars != null ? ` (${p.csStars} ★)` : ""}`;
		}
	},
	{
		key: "csMaxRank",
		label: {
			ar: "أعلى CS Rank",
			en: "CS Max Rank",
			fr: "Meilleur Rang CS"
		},
		numericCompare: "none",
		format: (p) => p?.csMaxRank || "N/A"
	},
	{
		key: "csStars",
		label: {
			ar: "نجوم CS",
			en: "CS Stars",
			fr: "Étoiles CS"
		},
		numericCompare: "higher_is_better",
		getNumeric: (p) => typeof p.csStars === "number" && Number.isFinite(p.csStars) ? p.csStars : null,
		format: (p) => p?.csStars != null ? p.csStars.toLocaleString() : "N/A"
	},
	{
		key: "exp",
		label: {
			ar: "الخبرة (Experience)",
			en: "Experience (EXP)",
			fr: "Expérience (EXP)"
		},
		numericCompare: "higher_is_better",
		getNumeric: (p) => typeof p.exp === "number" && Number.isFinite(p.exp) ? p.exp : null,
		format: (p) => p?.exp != null ? p.exp.toLocaleString() : "N/A"
	},
	{
		key: "region",
		label: {
			ar: "المنطقة (Region)",
			en: "Region",
			fr: "Région"
		},
		numericCompare: "none",
		format: (p) => {
			if (!p) return "N/A";
			const code = p.accountRegion || p.region;
			if (!code) return "N/A";
			return p.regionName ? `${p.regionFlag ? `${p.regionFlag} ` : ""}${p.regionName} (${code})` : String(code);
		}
	},
	{
		key: "guildName",
		label: {
			ar: "اسم النقابة (Guild Name)",
			en: "Guild Name",
			fr: "Nom de guilde"
		},
		numericCompare: "none",
		format: (p) => p?.guildName || "N/A"
	},
	{
		key: "guildId",
		label: {
			ar: "معرّف النقابة (Guild ID)",
			en: "Guild ID",
			fr: "ID de guilde"
		},
		numericCompare: "none",
		format: (p) => p?.guildId || "N/A"
	},
	{
		key: "guildLevel",
		label: {
			ar: "مستوى النقابة (Guild Level)",
			en: "Guild Level",
			fr: "Niveau de guilde"
		},
		numericCompare: "higher_is_better",
		getNumeric: (p) => typeof p.guildLevel === "number" && Number.isFinite(p.guildLevel) ? p.guildLevel : null,
		format: (p) => p?.guildLevel != null ? String(p.guildLevel) : "N/A"
	},
	{
		key: "guildMembers",
		label: {
			ar: "أعضاء النقابة (Guild Members)",
			en: "Guild Members",
			fr: "Membres de guilde"
		},
		numericCompare: "higher_is_better",
		getNumeric: (p) => typeof p.guildMembers === "number" && Number.isFinite(p.guildMembers) ? p.guildMembers : null,
		format: (p) => {
			if (p?.guildMembers == null) return "N/A";
			return p.guildCapacity != null ? `${p.guildMembers} / ${p.guildCapacity}` : String(p.guildMembers);
		}
	},
	{
		key: "booyahPassBadges",
		label: {
			ar: "شارات Booyah Pass",
			en: "Booyah Pass Badges",
			fr: "Badges Booyah Pass"
		},
		numericCompare: "higher_is_better",
		getNumeric: (p) => typeof p.booyahPassBadges === "number" && Number.isFinite(p.booyahPassBadges) ? p.booyahPassBadges : null,
		format: (p) => p?.booyahPassBadges != null ? p.booyahPassBadges.toLocaleString() : "N/A"
	},
	{
		key: "primeLevel",
		label: {
			ar: "مستوى Prime",
			en: "Prime Level",
			fr: "Niveau Prime"
		},
		numericCompare: "higher_is_better",
		getNumeric: (p) => typeof p.primeLevel === "number" && Number.isFinite(p.primeLevel) ? p.primeLevel : null,
		format: (p) => p?.primeLevel != null ? String(p.primeLevel) : "N/A"
	},
	{
		key: "creditScore",
		label: {
			ar: "نقاط السمعة (Credit Score)",
			en: "Credit Score",
			fr: "Score de crédit"
		},
		numericCompare: "higher_is_better",
		getNumeric: (p) => typeof p.creditScore === "number" && Number.isFinite(p.creditScore) ? p.creditScore : null,
		format: (p) => p?.creditScore != null ? String(p.creditScore) : "N/A"
	},
	{
		key: "diamondCost",
		label: {
			ar: "تكلفة الألماس (Diamond Cost)",
			en: "Diamond Cost",
			fr: "Diamants dépensés"
		},
		numericCompare: "none",
		format: (p) => p?.diamondCost != null ? p.diamondCost.toLocaleString() : "N/A"
	},
	{
		key: "titleName",
		label: {
			ar: "اللقب (Title)",
			en: "Title",
			fr: "Titre"
		},
		numericCompare: "none",
		format: (p) => p?.titleName || (p?.titleId ? `#${p.titleId}` : "N/A")
	},
	{
		key: "accountCreatedDate",
		label: {
			ar: "تاريخ إنشاء الحساب",
			en: "Account Created",
			fr: "Compte créé le"
		},
		numericCompare: "none",
		format: (p) => p?.accountCreatedDate || p?.accountCreatedAt || "N/A"
	},
	{
		key: "lastLoginDate",
		label: {
			ar: "آخر تسجيل دخول",
			en: "Last Login",
			fr: "Dernière connexion"
		},
		numericCompare: "none",
		format: (p) => p?.lastLoginDate || p?.lastLogin || "N/A"
	}
];
function formatUpdatedTimestamp(iso, lang) {
	if (!iso) return "N/A";
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return iso;
	try {
		return d.toLocaleString(lang === "ar" ? "ar-DZ" : lang === "fr" ? "fr-FR" : "en-GB", {
			dateStyle: "medium",
			timeStyle: "short"
		});
	} catch {
		return iso;
	}
}
function AccountComparisonModal({ isOpen, onClose, lang }) {
	const [slots, setSlots] = (0, import_react.useState)(() => [createEmptySlot(1), createEmptySlot(2)]);
	const [hasCompared, setHasCompared] = (0, import_react.useState)(false);
	const compareAbortRef = (0, import_react.useRef)(null);
	const isAr = lang === "ar";
	const isFr = lang === "fr";
	const txt = (0, import_react.useMemo)(() => ({
		title: isAr ? "مقارنة حسابات Free Fire" : isFr ? "Comparaison de Comptes Free Fire" : "Free Fire Account Comparison",
		subtitle: isAr ? "مقارنة مباشرة للإحصائيات الحقيقية من مزودي API المعتمدين (دون تقييم شكل الصور أو اختلاق بيانات)" : isFr ? "Comparaison directe des statistiques réelles depuis les fournisseurs API actifs" : "Side-by-side comparison of real account statistics from live API providers",
		playerLabel: (i) => isAr ? `اللاعب ${i + 1}` : isFr ? `Joueur ${i + 1}` : `Player ${i + 1}`,
		uidPlaceholder: isAr ? "أدخل UID (6 إلى 12 رقماً)" : isFr ? "UID (6–12 chiffres)" : "Enter 6–12 digit UID",
		addPlayer: isAr ? "إضافة لاعب" : isFr ? "Ajouter un joueur" : "Add Player",
		startCompare: isAr ? "بدء المقارنة" : isFr ? "Lancer la comparaison" : "Compare Accounts",
		newCompare: isAr ? "مقارنة جديدة" : isFr ? "Nouvelle comparaison" : "New Comparison",
		retry: isAr ? "إعادة المحاولة" : isFr ? "Réessayer" : "Retry",
		statCol: isAr ? "الإحصائية" : isFr ? "Statistique" : "Statistic",
		identityRow: isAr ? "الحساب (للتعرف فقط)" : isFr ? "Compte (identification)" : "Account (ID only)",
		lastUpdated: isAr ? "آخر تحديث للبيانات" : isFr ? "Dernière mise à jour" : "Last updated",
		noteRanks: isAr ? "يتم إبراز القيمة الأعلى فقط في الإحصائيات الرقمية التصاعدية (مثل المستوى والإعجابات والخبرة). لا يتم اعتبار القيمة الرقمية الأعلى أفضل دائماً في الرتب." : isFr ? "La valeur la plus élevée est mise en évidence uniquement pour les métriques numériques ascendantes. Les rangs ne sont pas classés numériquement." : "Only unambiguous ascending numeric metrics (e.g. Level, Likes, EXP) are highlighted. Rank strings and descending orders are never auto-ranked.",
		invalidUid: isAr ? "أدخل معرف UID صحيح مكون من 6 إلى 12 رقماً." : isFr ? "Entrez un UID valide de 6 à 12 chiffres." : "Enter a valid 6–12 digit UID.",
		fetchFailed: isAr ? "تعذّر جلب بيانات هذا الحساب من المزودين حالياً." : isFr ? "Impossible de récupérer ce compte depuis les fournisseurs." : "Failed to retrieve this account from live providers.",
		verifiedSource: isAr ? "بيانات حقيقية من الخادم الآمن — القيم غير المتوفرة تظهر كـ N/A" : isFr ? "Données réelles du serveur sécurisé — Les valeurs absentes affichent N/A" : "Live backend data — unavailable fields are honestly marked N/A",
		regionLabel: isAr ? "السيرفر" : isFr ? "Région" : "Region"
	}), [isAr, isFr]);
	(0, import_react.useEffect)(() => {
		if (!isOpen) {
			compareAbortRef.current?.abort();
			compareAbortRef.current = null;
			return;
		}
		const onKeyDown = (event) => {
			if (event.key === "Escape") onClose();
		};
		window.addEventListener("keydown", onKeyDown);
		return () => {
			window.removeEventListener("keydown", onKeyDown);
			compareAbortRef.current?.abort();
			compareAbortRef.current = null;
		};
	}, [isOpen, onClose]);
	if (!isOpen) return null;
	const updateSlot = (id, patch) => {
		setSlots((prev) => prev.map((s) => s.id === id ? {
			...s,
			...patch
		} : s));
	};
	const fetchSingleSlot = async (slot, signal) => {
		const cleanUid = slot.uid.trim().replace(/[^\d]/g, "");
		if (!/^\d{6,12}$/.test(cleanUid)) {
			updateSlot(slot.id, {
				loading: false,
				profile: null,
				error: txt.invalidUid
			});
			return;
		}
		updateSlot(slot.id, {
			loading: true,
			error: null,
			profile: null,
			bannerFailed: false
		});
		try {
			const res = await fetch(apiUrl("/api/freefire/check-account"), {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					uid: cleanUid,
					region: slot.region
				}),
				signal
			});
			const parsed = await readJsonSafe(res);
			if (!res.ok || !parsed.data?.profile) {
				const msg = parsed.data?.error || txt.fetchFailed;
				updateSlot(slot.id, {
					loading: false,
					profile: null,
					error: msg
				});
				return;
			}
			const fetchedProfile = parsed.data.profile;
			updateSlot(slot.id, {
				loading: false,
				profile: fetchedProfile,
				error: null,
				checkedAt: fetchedProfile.checkedAt || (/* @__PURE__ */ new Date()).toISOString(),
				bannerFailed: false
			});
		} catch (err) {
			if (err?.name === "AbortError" || signal?.aborted) {
				updateSlot(slot.id, { loading: false });
				return;
			}
			updateSlot(slot.id, {
				loading: false,
				profile: null,
				error: txt.fetchFailed
			});
		}
	};
	const anyLoading = slots.some((s) => s.loading);
	const normalizedUids = slots.map((s) => s.uid.trim().replace(/[^\d]/g, ""));
	const hasDuplicateUids = normalizedUids.filter((u) => /^\d{6,12}$/.test(u)).length !== new Set(normalizedUids.filter((u) => /^\d{6,12}$/.test(u))).size;
	const handleCompare = async (e) => {
		e.preventDefault();
		if (anyLoading || hasDuplicateUids) return;
		compareAbortRef.current?.abort();
		const controller = new AbortController();
		compareAbortRef.current = controller;
		setHasCompared(true);
		await Promise.allSettled(slots.map((slot) => fetchSingleSlot(slot, controller.signal)));
	};
	const handleAddSlot = () => {
		if (slots.length >= 4) return;
		setSlots((prev) => [...prev, createEmptySlot(prev.length + 1)]);
	};
	const handleRemoveSlot = (id) => {
		if (slots.length <= 2) return;
		setSlots((prev) => prev.filter((s) => s.id !== id));
	};
	const handleReset = () => {
		if (anyLoading) return;
		setSlots([createEmptySlot(1), createEmptySlot(2)]);
		setHasCompared(false);
	};
	const canSubmit = !hasDuplicateUids && normalizedUids.every((u) => /^\d{6,12}$/.test(u));
	const fetchedCount = slots.filter((s) => Boolean(s.profile)).length;
	const latestUpdateIso = slots.map((s) => s.checkedAt).filter((v) => Boolean(v)).sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0] || null;
	const modalContent = /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		role: "dialog",
		"aria-modal": "true",
		"aria-label": txt.title,
		dir: isAr ? "rtl" : "ltr",
		onClick: (e) => {
			if (e.target === e.currentTarget) onClose();
		},
		className: "fixed inset-0 z-[900] overflow-y-auto bg-black/80 backdrop-blur-md p-3 sm:p-6",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			onClick: (e) => {
				if (e.target === e.currentTarget) onClose();
			},
			className: "min-h-full flex items-center justify-center",
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				"data-testid": "account-comparison-dialog",
				className: "relative w-full max-w-6xl rounded-3xl border border-[#00E5FF]/30 bg-[#080B16] p-4 sm:p-6 shadow-2xl shadow-[#00E5FF]/10 text-[#F8FAFC]",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-start justify-between gap-3 border-b border-white/10 pb-4 mb-5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-3 min-w-0",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#00E5FF]/15 border border-[#00E5FF]/40 text-[#00E5FF]",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(GitCompare, { className: "h-5 w-5" })
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "min-w-0",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
									className: "text-base sm:text-lg font-bold text-[#F8FAFC] truncate",
									children: txt.title
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-xs text-[#94A3B8]",
									children: txt.subtitle
								})]
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: onClose,
							className: "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/10 transition-colors cursor-pointer",
							"aria-label": isAr ? "إغلاق" : isFr ? "Fermer" : "Close",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "h-4 w-4" })
						})]
					}),
					!hasCompared && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
						onSubmit: (e) => void handleCompare(e),
						className: "space-y-5",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "grid grid-cols-1 md:grid-cols-2 gap-4",
								children: slots.map((slot, idx) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "rounded-2xl border border-white/10 bg-[#0E1326] p-4 space-y-3",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center justify-between gap-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: `text-xs font-bold uppercase tracking-wider ${SLOT_COLORS[idx % SLOT_COLORS.length]}`,
											children: txt.playerLabel(idx)
										}), slots.length > 2 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											onClick: () => handleRemoveSlot(slot.id),
											className: "inline-flex items-center gap-1 rounded-lg border border-red-500/25 bg-red-500/10 px-2 py-1 text-[11px] text-red-300 hover:bg-red-500/20 cursor-pointer",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "h-3 w-3" })
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "grid grid-cols-1 sm:grid-cols-12 gap-2.5",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "sm:col-span-8",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
												htmlFor: `compare-uid-${slot.id}`,
												className: "sr-only",
												children: [txt.playerLabel(idx), " UID"]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
												id: `compare-uid-${slot.id}`,
												type: "text",
												inputMode: "numeric",
												dir: "ltr",
												value: slot.uid,
												onChange: (e) => updateSlot(slot.id, {
													uid: e.target.value.replace(/[^\d]/g, "").slice(0, 12),
													error: null
												}),
												placeholder: txt.uidPlaceholder,
												className: "w-full min-h-[44px] rounded-xl border border-white/10 bg-[#080B16] px-3.5 py-2 text-sm font-mono-tabular text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:border-[#00E5FF] focus:outline-none",
												required: true
											})]
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "sm:col-span-4",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
												htmlFor: `compare-region-${slot.id}`,
												className: "sr-only",
												children: txt.regionLabel
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
												id: `compare-region-${slot.id}`,
												value: slot.region,
												onChange: (e) => updateSlot(slot.id, { region: e.target.value }),
												className: "w-full min-h-[44px] rounded-xl border border-white/10 bg-[#080B16] px-2.5 py-2 text-xs font-mono-tabular font-semibold text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none",
												children: REGION_OPTIONS.map((r) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
													value: r,
													children: r
												}, r))
											})]
										})]
									})]
								}, slot.id))
							}),
							hasDuplicateUids && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								role: "alert",
								className: "flex items-center gap-2 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "h-4 w-4 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "يوجد معرّف UID مكرر. أدخل حسابات مختلفة لإجراء مقارنة صحيحة." : isFr ? "UID en double détecté. Veuillez saisir des comptes différents." : "Duplicate UID detected. Please enter distinct accounts to compare." })]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "grid grid-cols-1 gap-3 sm:grid-cols-2 pt-1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									disabled: slots.length >= 4,
									onClick: handleAddSlot,
									className: "flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-700 font-bold text-slate-200 hover:bg-white/10 disabled:opacity-40 cursor-pointer transition-colors",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, { className: "h-4 w-4 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
										txt.addPlayer,
										" (",
										slots.length,
										"/4)"
									] })]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "submit",
									disabled: !canSubmit || anyLoading,
									className: "flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 font-bold text-slate-950 hover:bg-cyan-300 disabled:opacity-50 transition-all cursor-pointer shadow-lg shadow-cyan-400/20",
									children: [anyLoading ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-4 w-4 animate-spin shrink-0" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(GitCompare, { className: "h-4 w-4 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: txt.startCompare })]
								})]
							})
						]
					}),
					hasCompared && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "space-y-5",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#0E1326] p-3.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "space-y-0.5 text-xs text-[#94A3B8]",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center gap-1.5 text-[#F8FAFC] font-semibold",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Shield, { className: "h-4 w-4 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: txt.verifiedSource })]
									}), latestUpdateIso && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center gap-1.5 font-mono-tabular text-[11px]",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Clock, { className: "h-3 w-3 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
											txt.lastUpdated,
											": ",
											formatUpdatedTimestamp(latestUpdateIso, lang)
										] })]
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "flex items-center gap-2",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										onClick: handleReset,
										className: "inline-flex items-center gap-1.5 rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-3.5 py-2 text-xs font-bold text-[#00E5FF] hover:bg-[#00E5FF]/20 cursor-pointer",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: txt.newCompare })]
									})
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: `grid grid-cols-1 gap-3 ${slots.length >= 3 ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-2"}`,
								children: slots.map((slot, idx) => {
									const bannerSrc = slot.profile?.bannerUrl && !slot.bannerFailed ? apiUrl(slot.profile.bannerUrl) : DEFAULT_BANNER_WEBP;
									return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "relative overflow-hidden rounded-2xl border border-white/10 bg-[#0E1326]",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "relative h-20 w-full overflow-hidden bg-[#080B16]",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
													src: bannerSrc,
													alt: `${slot.profile?.nickname || slot.uid} banner`,
													loading: "lazy",
													decoding: "async",
													onError: (e) => {
														const el = e.currentTarget;
														if (!slot.bannerFailed && slot.profile?.bannerUrl) {
															updateSlot(slot.id, { bannerFailed: true });
															el.src = DEFAULT_BANNER_WEBP;
														} else if (!el.src.endsWith(DEFAULT_BANNER_JPG)) el.src = DEFAULT_BANNER_JPG;
													},
													className: "h-full w-full object-cover opacity-80"
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "absolute inset-0 bg-gradient-to-t from-[#0E1326] via-[#0E1326]/40 to-transparent" }),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: `absolute top-2 start-2 rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${SLOT_BADGE_BORDERS[idx % SLOT_BADGE_BORDERS.length]}`,
													children: txt.playerLabel(idx)
												})
											]
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "relative px-3.5 pb-3.5 -mt-6 flex items-end gap-3",
											children: [slot.profile?.avatarUrl ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
												src: apiUrl(slot.profile.avatarUrl),
												alt: slot.profile.nickname,
												loading: "lazy",
												decoding: "async",
												onError: (e) => {
													e.currentTarget.style.display = "none";
												},
												className: "h-12 w-12 shrink-0 rounded-xl object-cover border-2 border-[#0E1326] bg-[#080B16]"
											}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "h-12 w-12 shrink-0 rounded-xl border-2 border-[#0E1326] bg-[#131A35] flex items-center justify-center text-xs font-bold text-[#94A3B8]",
												children: "FF"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "min-w-0 flex-1 pt-1",
												children: slot.loading ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "flex items-center gap-1.5 text-xs text-[#94A3B8]",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3.5 w-3.5 animate-spin text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "جاري الجلب..." : isFr ? "Chargement..." : "Loading..." })]
												}) : slot.profile ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "text-sm font-bold text-[#F8FAFC] truncate",
													children: slot.profile.nickname
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "text-[11px] font-mono-tabular text-[#94A3B8] truncate",
													children: ["UID: ", slot.profile.uid]
												})] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
													/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
														className: "text-xs font-bold text-red-300 truncate",
														children: ["UID: ", slot.uid]
													}),
													/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
														className: "text-[11px] text-red-300/90 line-clamp-2",
														children: slot.error || txt.fetchFailed
													}),
													/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
														type: "button",
														disabled: slot.loading,
														onClick: () => void fetchSingleSlot(slot),
														className: "mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#00E5FF] hover:underline disabled:opacity-50 cursor-pointer",
														children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: `h-3 w-3 ${slot.loading ? "animate-spin" : ""}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: txt.retry })]
													})
												] })
											})]
										})]
									}, slot.id);
								})
							}),
							!anyLoading && slots.some((s) => s.error) && fetchedCount > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center gap-2 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3.5 py-2.5 text-xs text-amber-200",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "h-4 w-4 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "تعذّر جلب أحد الحسابات، وتم عرض بيانات الحسابات المتاحة بنجاح مع إمكانية إعادة المحاولة." : isFr ? "Un compte n’a pas pu être chargé. Les comptes disponibles sont affichés avec possibilité de réessayer." : "One or more accounts failed to load. Available accounts are still shown with independent retry." })]
							}),
							!anyLoading && fetchedCount >= 2 && (() => {
								const comparableRows = COMPARISON_ROWS.filter((r) => r.numericCompare === "higher_is_better" && r.getNumeric);
								const winCounts = /* @__PURE__ */ new Map();
								slots.forEach((s) => winCounts.set(s.id, 0));
								let evaluatedCount = 0;
								let tiesCount = 0;
								let unavailableCount = 0;
								for (const row of comparableRows) {
									const entries = slots.filter((s) => Boolean(s.profile)).map((s) => ({
										id: s.id,
										val: row.getNumeric(s.profile)
									}));
									const validEntries = entries.filter((e) => e.val !== null);
									unavailableCount += entries.length - validEntries.length;
									if (validEntries.length < 2) continue;
									evaluatedCount += 1;
									const maxVal = Math.max(...validEntries.map((e) => e.val));
									const leaders = validEntries.filter((e) => e.val === maxVal);
									if (leaders.length === 1) winCounts.set(leaders[0].id, (winCounts.get(leaders[0].id) || 0) + 1);
									else tiesCount += 1;
								}
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "rounded-2xl border border-[#00E5FF]/25 bg-[#0E1326] p-4 space-y-3",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex flex-wrap items-center justify-between gap-2",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", {
												className: "text-xs sm:text-sm font-bold text-[#F8FAFC]",
												children: isAr ? "الملخص العام للمقارنة (بناءً على معايير رقمية معلنة فقط)" : isFr ? "Résumé global (critères numériques déclarés uniquement)" : "Overall Summary (Declared Numeric Criteria Only)"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "text-[11px] font-mono-tabular text-[#94A3B8]",
												children: isAr ? `مؤشرات قابلة للمقارنة: ${evaluatedCount} · تعادلات: ${tiesCount} · غير متوفر: ${unavailableCount}` : isFr ? `Métriques comparées : ${evaluatedCount} · Égalités : ${tiesCount} · N/A : ${unavailableCount}` : `Compared metrics: ${evaluatedCount} · Ties: ${tiesCount} · N/A cells: ${unavailableCount}`
											})]
										}),
										evaluatedCount > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: `grid grid-cols-1 gap-2.5 ${slots.length >= 3 ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-2"}`,
											children: slots.map((slot, idx) => {
												if (!slot.profile) return null;
												const leads = winCounts.get(slot.id) || 0;
												const ratio = Math.round(leads / evaluatedCount * 100);
												return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "rounded-xl border border-white/10 bg-[#080B16] p-3 space-y-1.5",
													children: [
														/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
															className: "flex items-center justify-between gap-2",
															children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
																className: `text-xs font-bold truncate ${SLOT_COLORS[idx % SLOT_COLORS.length]}`,
																children: slot.profile.nickname
															}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
																className: "text-xs font-mono-tabular font-bold text-[#F8FAFC] shrink-0",
																children: [
																	leads,
																	"/",
																	evaluatedCount
																]
															})]
														}),
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)("progress", {
															max: 100,
															value: ratio,
															"aria-label": `${slot.profile.nickname} ${leads}/${evaluatedCount}`,
															className: "block h-1.5 w-full overflow-hidden rounded-full bg-white/10 [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-[#00E5FF] [&::-moz-progress-bar]:rounded-full [&::-moz-progress-bar]:bg-[#00E5FF]"
														}),
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
															className: "text-[10px] text-[#94A3B8]",
															children: isAr ? `يتفوّق في ${leads} من أصل ${evaluatedCount} معياراً رقمياً` : isFr ? `En tête sur ${leads} / ${evaluatedCount} critères` : `Leads ${leads} of ${evaluatedCount} comparable stats`
														})
													]
												}, slot.id);
											})
										}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
											className: "text-xs text-[#94A3B8]",
											children: isAr ? "لا توجد بيانات رقمية مشتركة كافية لإصدار ملخص تفوّق عادل بين الحسابات." : isFr ? "Pas assez de données numériques communes pour un résumé équitable." : "Insufficient shared numeric data to produce a fair summary between accounts."
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
											className: "text-[10px] text-[#94A3B8]",
											children: isAr ? "المعايير المحتسبة: المستوى، الإعجابات، نقاط BR، نجوم CS، الخبرة، مستوى وأعضاء النقابة، شارات Booyah Pass، مستوى Prime، نقاط السمعة (عند توفرها للاعبين معاً). لا يتم تقييم الصور أو اختلاق نقاط." : isFr ? "Critères pris en compte : Niveau, Likes, Points BR, Étoiles CS, EXP, Guilde, Badges Booyah Pass, Prime, Score de crédit (si présents pour au moins 2 joueurs)." : "Counted metrics: Level, Likes, BR Points, CS Stars, EXP, Guild Level & Members, Booyah Pass Badges, Prime Level, Credit Score (only when available for at least 2 players). No image rating or invented scores."
										})
									]
								});
							})(),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "overflow-x-auto rounded-2xl border border-white/10 bg-[#0B1020]",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", {
									className: "w-full text-start border-collapse text-xs sm:text-sm",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", {
										className: "border-b border-white/10 bg-[#0E1529] text-[11px] uppercase tracking-wider text-[#94A3B8]",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
											className: "py-3 px-3.5 text-start font-bold min-w-[160px] sticky start-0 bg-[#0E1529] z-10",
											children: txt.statCol
										}), slots.map((slot, idx) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("th", {
											className: `py-3 px-3.5 text-start font-bold min-w-[140px] ${SLOT_COLORS[idx % SLOT_COLORS.length]}`,
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "truncate max-w-[180px]",
												children: slot.profile?.nickname || txt.playerLabel(idx)
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "text-[10px] font-mono-tabular font-normal text-[#94A3B8]",
												children: slot.profile?.uid || slot.uid
											})]
										}, slot.id))]
									}) }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", {
										className: "divide-y divide-white/5 font-mono-tabular",
										children: COMPARISON_ROWS.map((row) => {
											let maxValue = null;
											let hasDistinctValues = false;
											if (row.numericCompare === "higher_is_better" && row.getNumeric) {
												const nums = slots.map((s) => s.profile ? row.getNumeric(s.profile) : null).filter((v) => v !== null);
												if (nums.length >= 2) {
													if (new Set(nums).size > 1) {
														maxValue = Math.max(...nums);
														hasDistinctValues = true;
													}
												}
											}
											return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", {
												className: "hover:bg-white/[0.025] transition-colors",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
													className: "py-2.5 px-3.5 font-sans font-semibold text-[#CBD5E1] sticky start-0 bg-[#0B1020] z-10",
													children: row.label[lang] || row.label.en
												}), slots.map((slot) => {
													const display = slot.loading ? "..." : slot.profile ? row.format(slot.profile) : "N/A";
													const rawNum = hasDistinctValues && slot.profile && row.getNumeric ? row.getNumeric(slot.profile) : null;
													return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
														className: "py-2.5 px-3.5",
														children: display === "N/A" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
															className: "text-[#94A3B8]/70",
															children: "N/A"
														}) : rawNum !== null && maxValue !== null && rawNum === maxValue ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
															className: "inline-flex items-center gap-1.5 rounded-lg bg-[#00FF87]/12 border border-[#00FF87]/35 px-2 py-0.5 font-bold text-[#00FF87]",
															children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-3.5 w-3.5 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: display })]
														}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
															className: "text-[#F8FAFC]",
															children: display
														})
													}, slot.id);
												})]
											}, row.key);
										})
									})]
								})
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-[11px] text-[#94A3B8] leading-relaxed",
								children: txt.noteRanks
							})
						]
					})
				]
			})
		})
	});
	return typeof document !== "undefined" ? (0, import_react_dom.createPortal)(modalContent, document.body) : modalContent;
}
// src/components/AccountResultsDashboard.tsx
function sourceLabel(src) {
	if (src === "mobileverso") return "MobileVerso";
	if (src === "nexff") return "NexFF";
	if (src === "fallback") return "Fallback";
	return "AuraFFX";
}
function formatExactDateTime(iso, datePart, timePart, timezone) {
	if (!iso && !datePart) return {
		date: "غير متاح من المصدر",
		time: "—",
		tz: "",
		available: false
	};
	if (datePart) return {
		date: datePart,
		time: timePart || "غير متاح",
		tz: timezone || "UTC",
		available: true
	};
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return {
		date: "غير متاح من المصدر",
		time: "—",
		tz: "",
		available: false
	};
	const [date, timeFull] = d.toISOString().split("T");
	return {
		date,
		time: timeFull.slice(0, 8),
		tz: timezone || "UTC",
		available: true
	};
}
function renderBrStatRow(s) {
	const fields = [
		["Matches", s.matches],
		["Wins", s.wins],
		["Kills", s.kills],
		["Deaths", s.deaths],
		["Headshots", s.headshots],
		["HS Kills", s.headshotKills],
		["Damage", s.damage],
		["MVPs", s.mvps],
		["Assists", s.assists],
		["Rank", s.rank],
		["Season", s.season],
		["Marks", s.marks],
		["Survival", s.survivalTime],
		["Distance", s.distanceTravelled]
	].filter(([, v]) => v !== void 0 && v !== null && v !== "");
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "rounded-xl border border-white/10 bg-[#080B16] p-4 space-y-2.5",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "flex items-center justify-between border-b border-white/10 pb-2",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
				className: "font-display text-xs font-bold uppercase tracking-wider text-[#00E5FF]",
				children: [s.mode, " Mode"]
			}), typeof s.winRate === "number" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
				className: "font-mono-tabular text-[11px] text-[#94A3B8]",
				children: [
					"WR: ",
					s.winRate,
					"%"
				]
			})]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono-tabular text-[11px]",
			children: fields.map(([label, val]) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex flex-col",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "text-[#94A3B8] text-[10px]",
					children: label
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "text-[#F8FAFC] font-bold",
					children: typeof val === "number" ? val.toLocaleString() : val
				})]
			}, label))
		})]
	}, s.mode);
}
function ItemGrid({ items, emptyText, brokenKeys, onBreak, prefix, isAdmin }) {
	if (items.length === 0) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "rounded-lg border border-dashed border-white/10 bg-[#080B16]/60 px-4 py-3 text-xs text-[#94A3B8]",
		children: emptyText
	});
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "grid grid-cols-1 min-[360px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3",
		children: items.map((item, i) => {
			const key = `${prefix}-${item.id || i}`;
			const showImg = Boolean(item.imageUrl) && !brokenKeys[key];
			return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "min-w-0 rounded-xl border border-white/10 bg-[#080B16] hover:border-[#00E5FF]/45 p-3 flex items-center gap-3 transition-colors",
				children: [showImg ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
					src: item.imageUrl,
					alt: item.name || item.category,
					width: 56,
					height: 56,
					loading: "lazy",
					decoding: "async",
					className: "h-14 w-14 object-contain rounded-lg bg-black/50 p-1 shrink-0 border border-white/5",
					referrerPolicy: "no-referrer",
					onError: () => onBreak(key)
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "h-14 w-14 rounded-lg bg-[#242424] border border-white/5 flex items-center justify-center text-[10px] font-mono-tabular text-[#94A3B8] shrink-0",
					children: ["#", String(item.id || "").slice(-4) || "ITEM"]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "min-w-0 flex-1",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "text-xs font-semibold text-[#F8FAFC] truncate",
						children: item.name || `${item.category} #${item.id}`
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "text-[10px] font-mono-tabular text-[#94A3B8] mt-0.5 truncate",
						children: [
							item.rarity,
							item.category,
							isAdmin && item.source ? sourceLabel(item.source) : null
						].filter(Boolean).join(" · ")
					})]
				})]
			}, key);
		})
	});
}
function AccountResultsDashboard({ profile, resolvedBannerSrc, onBannerError, dnaEnabled, onOpenDnaCard, likesDrawerOpen, onToggleLikesDrawer, likesDrawerNode, isAdmin = false }) {
	const { lang } = useI18n();
	const [brokenAssetKeys, setBrokenAssetKeys] = (0, import_react.useState)({});
	const markBroken = (key) => setBrokenAssetKeys((prev) => ({
		...prev,
		[key]: true
	}));
	const created = formatExactDateTime(profile.accountCreatedAt, profile.accountCreatedDate, profile.accountCreatedTime, profile.accountCreatedTimezone);
	const lastLogin = formatExactDateTime(profile.lastLogin, profile.lastLoginDate, profile.lastLoginTime, profile.lastLoginTimezone);
	const sourcesLine = [profile.providerName || "AuraFFX", ...(profile.supplementarySourcesUsed || []).map((s) => sourceLabel(s))].join(" · ");
	const skinsItems = profile.equippedItems || [];
	const emotesItems = profile.emotes || [];
	const animItems = profile.arrivalAnimations || [];
	const brStats = profile.brStatistics || [];
	const csStats = profile.csStatistics;
	const csFields = csStats ? [
		["Matches", csStats.matches],
		["Wins", csStats.wins],
		["Kills", csStats.kills],
		["Deaths", csStats.deaths],
		["Headshots", csStats.headshots],
		["HS Kills", csStats.headshotKills],
		["Damage", csStats.damage],
		["MVPs", csStats.mvps],
		["Assists", csStats.assists],
		["Rank", csStats.rank],
		["Stars", csStats.stars],
		["Season", csStats.season],
		["Marks", csStats.marks],
		["Survival", csStats.survivalTime],
		["Distance", csStats.distanceTravelled]
	].filter(([, v]) => v !== void 0 && v !== null && v !== "") : [];
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		"data-testid": "account-checker-result",
		className: "rounded-xl border border-white/10 bg-[#141414] overflow-hidden shadow-2xl space-y-0",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "relative min-h-[200px] sm:min-h-[236px] w-full overflow-hidden border-b border-white/10 bg-[#0E1326] flex flex-col justify-between gap-4 p-4 sm:p-7",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
						src: resolvedBannerSrc,
						alt: `${profile.nickname} banner`,
						decoding: "async",
						referrerPolicy: "no-referrer",
						onError: onBannerError,
						className: "absolute inset-0 h-full w-full object-cover"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "absolute inset-0 bg-gradient-to-t from-[#141414] via-[#141414]/65 to-[#141414]/30" }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "relative z-10 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tabular",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap items-center gap-2 text-[#E2E8F0]",
							children: [
								isAdmin && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "text-[#00E5FF] font-semibold",
									children: ["Sources: ", sourcesLine]
								}),
								profile.releaseVersion && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "text-[#E2E8F0]",
									children: [
										isAdmin ? "· " : "",
										profile.releaseVersion,
										profile.seasonId ? ` S${profile.seasonId}` : ""
									]
								}),
								profile.cached && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "text-[#00E5FF]",
									children: ["· Cached", profile.cachedAt ? ` (${profile.cachedAt.slice(11, 16)} UTC)` : ""]
								})
							]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap items-center gap-2 text-[#E2E8F0]",
							children: [(profile.accountRegion || profile.regionName) && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [profile.regionFlag ? `${profile.regionFlag} ` : "", profile.regionName ? `${profile.regionName} (${profile.accountRegion || profile.region})` : profile.accountRegion] }), typeof profile.primeLevel === "number" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "text-[#00E5FF]",
								children: ["· Prime Lv.", profile.primeLevel]
							})]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-4",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-4 min-w-0",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(UserAvatar, {
								src: profile.avatarUrl,
								name: profile.nickname,
								size: "lg",
								shape: "rounded",
								className: "border-white/25 bg-[#0E1326] h-16 w-16 sm:h-20 sm:w-20"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "min-w-0 space-y-1",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "text-[11px] font-mono-tabular text-[#CBD5E1] truncate",
										children: [
											"UID ",
											profile.uid,
											profile.titleName || profile.titleId ? ` · Title: ${profile.titleName || `#${profile.titleId}`}` : ""
										]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
										className: "font-display text-xl sm:text-3xl font-extrabold text-[#F8FAFC] leading-tight break-words",
										children: profile.nickname
									}),
									profile.signature && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: "text-xs text-[#CBD5E1] line-clamp-2 max-w-xl",
										children: profile.signature
									})
								]
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0 max-w-full",
							children: [onOpenDnaCard && dnaEnabled && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => onOpenDnaCard(profile),
								className: "min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#00E5FF]/60 bg-[#00E5FF]/15 px-3.5 sm:px-4 py-2 text-xs font-bold text-[#00E5FF] hover:bg-[#00E5FF] hover:text-[#080B16] transition-all cursor-pointer text-center",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Dna, { className: "h-3.5 w-3.5 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: lang === "ar" ? "إنشاء بطاقة DNA" : lang === "fr" ? "Générer carte DNA" : "Generate DNA Card" })]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								"data-testid": "checker-likes-boost-btn",
								"aria-expanded": likesDrawerOpen,
								"aria-controls": "ff-likes-inline-panel",
								onClick: onToggleLikesDrawer,
								className: `min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl px-3.5 sm:px-4 py-2 text-xs font-bold transition-all cursor-pointer text-center ${likesDrawerOpen ? "bg-[#00E5FF] text-[#080B16] border border-[#00E5FF]" : "border border-rose-400/50 bg-rose-500/15 text-[#F8FAFC] hover:bg-rose-500/25"}`,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Heart, { className: `h-3.5 w-3.5 shrink-0 ${likesDrawerOpen ? "text-[#080B16] fill-[#080B16]" : "text-rose-400 fill-rose-400"}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "زيادة الإعجابات" })]
							})]
						})]
					})
				]
			}),
			likesDrawerNode,
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "p-4 sm:p-6 space-y-6",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
						className: "space-y-3",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center justify-between border-b border-white/10 pb-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h4", {
									className: "font-display text-xs font-bold uppercase tracking-wider text-[#E2E8F0] inline-flex items-center gap-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sparkles, { className: "h-3.5 w-3.5 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "معلومات الحساب / Account Information" })]
								}), isAdmin && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "text-[10px] font-mono-tabular text-[#94A3B8]",
									children: ["Source: ", sourceLabel(profile.fieldSources?.level || profile.fieldSources?.nickname)]
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "min-w-0 rounded-xl border border-white/10 bg-[#0C1124] p-3 sm:p-3.5",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "text-[10px] text-[#94A3B8]",
												children: "المستوى / Level"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "mt-1 font-mono-tabular text-base sm:text-lg font-extrabold text-[#F8FAFC] break-words",
												children: typeof profile.level === "number" && profile.level > 0 ? `Lv. ${profile.level}` : "غير متاح"
											}),
											typeof profile.exp === "number" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "text-[10px] font-mono-tabular text-[#94A3B8] truncate",
												children: ["XP: ", profile.exp.toLocaleString()]
											})
										]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "min-w-0 rounded-xl border border-white/10 bg-[#0C1124] p-3 sm:p-3.5",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "text-[10px] text-[#94A3B8]",
												children: "الإعجابات / Likes"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "mt-1 font-mono-tabular text-base sm:text-lg font-extrabold text-[#00E5FF] break-words",
												children: typeof profile.likes === "number" ? profile.likes.toLocaleString() : "غير متاح"
											}),
											typeof profile.diamondCost === "number" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "text-[10px] font-mono-tabular text-[#94A3B8] inline-flex items-center gap-1",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Gem, { className: "h-3 w-3 text-[#00E5FF] shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "truncate",
													children: [profile.diamondCost.toLocaleString(), " Diamonds"]
												})]
											})
										]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "min-w-0 rounded-xl border border-white/10 bg-[#0C1124] p-3 sm:p-3.5",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "text-[10px] text-[#94A3B8]",
												children: "المنطقة / Region"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "mt-1 font-mono-tabular text-sm font-bold text-[#F8FAFC] break-words",
												children: profile.accountRegion || profile.region
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "text-[10px] text-[#94A3B8] truncate",
												children: profile.regionName || profile.gender || "—"
											})
										]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "rounded-xl border border-white/10 bg-[#0C1124] p-3.5",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "text-[10px] text-[#94A3B8]",
												children: "الحظر والشرف / Status"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: `mt-1 inline-flex items-center gap-1 text-sm font-bold ${profile.banStatus === "Banned" ? "text-red-400" : profile.banStatus === "Clean" ? "text-emerald-400" : "text-[#E2E8F0]"}`,
												children: [profile.banStatus === "Banned" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "h-3.5 w-3.5" }) : profile.banStatus === "Clean" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-3.5 w-3.5" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Shield, { className: "h-3.5 w-3.5 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: profile.banStatus === "Banned" ? "محظور" : profile.banStatus === "Clean" ? "سليم" : "غير محدد" })]
											}),
											typeof profile.creditScore === "number" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "text-[10px] font-mono-tabular text-[#94A3B8]",
												children: ["Honor: ", profile.creditScore]
											})
										]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "rounded-xl border border-white/10 bg-[#0C1124] p-3.5",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "text-[10px] text-[#94A3B8]",
												children: "اللقب / Booyah Pass"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "mt-1 text-xs font-bold text-[#F8FAFC] truncate",
												children: profile.titleName || (profile.titleId ? `#${profile.titleId}` : "غير متاح")
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "text-[10px] font-mono-tabular text-[#00E5FF] inline-flex items-center gap-1",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Crown, { className: "h-3 w-3" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: typeof (profile.booyahPassBadges ?? profile.passes?.badges) === "number" ? `${profile.booyahPassBadges ?? profile.passes?.badges} BP Badges` : profile.valuation?.rarityTier || "—" })]
											})
										]
									})
								]
							}),
							(profile.accountType || profile.veteranLabel || typeof (profile.diamondsSpent ?? profile.diamondCost) === "number" || profile.passes?.booyahPass || profile.passes?.elitePass || profile.isDeleted || profile.extraFields && Object.keys(profile.extraFields).length > 0) && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 text-xs font-mono-tabular",
								children: [
									profile.accountType && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "rounded-xl border border-white/10 bg-[#0C1124] px-3 py-2.5",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[10px] text-[#94A3B8]",
											children: "نوع الحساب / Account Type"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "font-bold text-[#F8FAFC] mt-0.5 truncate",
											children: profile.accountType
										})]
									}),
									profile.veteranLabel && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "rounded-xl border border-white/10 bg-[#0C1124] px-3 py-2.5",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[10px] text-[#94A3B8]",
											children: "تصنيف القدم / Veteran"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "font-bold text-[#00E5FF] mt-0.5 truncate",
											children: profile.veteranLabel
										})]
									}),
									typeof profile.diamondsSpent === "number" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "rounded-xl border border-white/10 bg-[#0C1124] px-3 py-2.5",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[10px] text-[#94A3B8]",
											children: "إنفاق الجواهر / Diamonds Spent"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "font-bold text-[#00E5FF] mt-0.5",
											children: profile.diamondsSpent.toLocaleString()
										})]
									}),
									(profile.passes?.booyahPass !== void 0 || profile.passes?.elitePass !== void 0 || typeof profile.passes?.level === "number") && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "rounded-xl border border-white/10 bg-[#0C1124] px-3 py-2.5",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[10px] text-[#94A3B8]",
											children: "حالة الباس / Passes"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "font-bold text-[#F8FAFC] mt-0.5 truncate",
											children: [
												profile.passes?.booyahPass ? "Booyah Pass" : null,
												profile.passes?.elitePass ? "Elite Pass" : null,
												typeof profile.passes?.level === "number" ? `Lv.${profile.passes.level}` : null
											].filter(Boolean).join(" · ") || "—"
										})]
									}),
									profile.extraFields && Object.entries(profile.extraFields).slice(0, 8).map(([key, value]) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "rounded-xl border border-white/10 bg-[#0C1124] px-3 py-2.5",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[10px] text-[#94A3B8] truncate",
											children: key
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "font-bold text-[#F8FAFC] mt-0.5 truncate",
											children: String(value)
										})]
									}, key))
								]
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-1 md:grid-cols-3 gap-3.5",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
								className: "rounded-xl border border-white/10 bg-[#0C1124] p-4 space-y-1.5",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center justify-between",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: "text-xs font-bold text-[#E2E8F0] inline-flex items-center gap-1.5",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Calendar, { className: "h-3.5 w-3.5 text-[#00E5FF]" }), "تاريخ ووقت الإنشاء"]
										}), isAdmin && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-[10px] font-mono-tabular text-[#94A3B8]",
											children: sourceLabel(profile.fieldSources?.accountCreatedAt)
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "font-mono-tabular text-base font-extrabold text-[#F8FAFC]",
										children: created.date
									}),
									created.available && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "font-mono-tabular text-[11px] text-[#94A3B8]",
										children: [
											"الوقت: ",
											created.time,
											" · المنطقة الزمنية: ",
											created.tz
										]
									})
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
								className: "rounded-xl border border-white/10 bg-[#0C1124] p-4 space-y-1.5",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center justify-between",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: "text-xs font-bold text-[#E2E8F0] inline-flex items-center gap-1.5",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Clock, { className: "h-3.5 w-3.5 text-[#00E5FF]" }), "آخر تسجيل دخول"]
										}), isAdmin && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-[10px] font-mono-tabular text-[#94A3B8]",
											children: sourceLabel(profile.fieldSources?.lastLogin)
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "font-mono-tabular text-base font-extrabold text-[#F8FAFC]",
										children: lastLogin.date
									}),
									lastLogin.available && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "font-mono-tabular text-[11px] text-[#94A3B8]",
										children: [
											"الوقت: ",
											lastLogin.time,
											" · المنطقة الزمنية: ",
											lastLogin.tz
										]
									})
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
								className: "rounded-xl border border-[#00E5FF]/30 bg-[#0C1124] p-4 space-y-1.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center justify-between",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "text-xs font-bold text-[#00E5FF] inline-flex items-center gap-1.5",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Hourglass, { className: "h-3.5 w-3.5" }), "عمر الحساب / Account Age"]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[10px] font-mono-tabular text-[#94A3B8]",
										children: "Exact"
									})]
								}), profile.accountAge ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "font-mono-tabular text-base font-extrabold text-[#F8FAFC]",
									children: [
										profile.accountAge.years,
										"y · ",
										profile.accountAge.months,
										"m · ",
										profile.accountAge.days,
										"d"
									]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "font-mono-tabular text-[11px] text-[#94A3B8]",
									children: [
										"إجمالي: ",
										profile.accountAge.totalDays.toLocaleString(),
										" يوم منذ الإنشاء (UTC)"
									]
								})] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-xs text-[#94A3B8]",
									children: "غير متاح (لا يوجد تاريخ إنشاء موثّق)"
								})]
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-1 lg:grid-cols-2 gap-3.5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
							className: "rounded-xl border border-white/10 bg-[#0C1124] p-4 space-y-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center justify-between border-b border-white/10 pb-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h4", {
									className: "font-display text-xs font-bold uppercase tracking-wider text-[#E2E8F0] inline-flex items-center gap-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Users, { className: "h-3.5 w-3.5 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "معلومات النقابة / Guild Information" })]
								}), isAdmin && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[10px] font-mono-tabular text-[#94A3B8]",
									children: sourceLabel(profile.fieldSources?.guildName)
								})]
							}), profile.guildName || profile.guildId ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "grid grid-cols-2 sm:grid-cols-3 gap-3 font-mono-tabular text-xs",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "col-span-2 sm:col-span-3 min-w-0",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-[10px] text-[#94A3B8] block",
											children: "اسم النقابة"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-sm font-bold text-[#F8FAFC] break-words block",
											children: profile.guildName || "غير متاح"
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "min-w-0",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-[10px] text-[#94A3B8] block",
											children: "Guild ID"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-[#F8FAFC] font-bold break-all",
											children: profile.guildId || "—"
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "min-w-0",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-[10px] text-[#94A3B8] block",
											children: "Level / Members"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: "text-[#F8FAFC] font-bold break-words",
											children: [profile.guildLevel ? `Lv.${profile.guildLevel}` : "—", typeof profile.guildMembers === "number" ? ` · ${profile.guildMembers}${profile.guildCapacity ? `/${profile.guildCapacity}` : ""}` : ""]
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "min-w-0 col-span-2 sm:col-span-1",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "text-[10px] text-[#94A3B8] block",
												children: "Captain ID"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "text-[#00E5FF] font-bold break-all",
												children: profile.guildCaptainId || "غير متاح"
											}),
											profile.guildCaptainName && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
												className: "block text-[10px] text-[#94A3B8] truncate",
												children: [profile.guildCaptainName, profile.guildCaptainLevel ? ` (Lv.${profile.guildCaptainLevel})` : ""]
											})
										]
									})
								]
							}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-xs text-[#94A3B8]",
								children: "اللاعب غير منضم لنقابة أو البيانات غير متاحة."
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
							className: "min-w-0 rounded-xl border border-white/10 bg-[#0C1124] p-4 space-y-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center justify-between gap-2 border-b border-white/10 pb-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h4", {
									className: "font-display text-xs font-bold uppercase tracking-wider text-[#E2E8F0] inline-flex items-center gap-2 min-w-0",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Award, { className: "h-3.5 w-3.5 text-[#00E5FF] shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "truncate",
										children: "الرتب / Rank Information"
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[10px] font-mono-tabular text-[#94A3B8] shrink-0",
									children: profile.seasonId ? `Season ${profile.seasonId}` : isAdmin ? sourceLabel(profile.fieldSources?.brRank) : null
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono-tabular text-xs",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "min-w-0 rounded-lg border border-white/10 bg-[#080B16] p-3 flex items-center gap-3",
									children: [profile.rankImages?.br && !brokenAssetKeys["rank-br"] && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
										src: profile.rankImages.br,
										alt: "BR Rank",
										width: 44,
										height: 44,
										loading: "lazy",
										decoding: "async",
										className: "h-11 w-11 object-contain shrink-0",
										referrerPolicy: "no-referrer",
										onError: () => markBroken("rank-br")
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "min-w-0 flex-1",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "text-[10px] text-[#94A3B8]",
												children: "Battle Royale"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "font-bold text-[#F8FAFC] break-words",
												children: [profile.brRank ? `#${profile.brRank}` : "غير متاح", typeof profile.brPoints === "number" ? ` · ${profile.brPoints.toLocaleString()} pts` : ""]
											}),
											profile.brMaxRank && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "text-[10px] text-[#00E5FF]",
												children: ["Max: #", profile.brMaxRank]
											})
										]
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "min-w-0 rounded-lg border border-white/10 bg-[#080B16] p-3 flex items-center gap-3",
									children: [profile.rankImages?.cs && !brokenAssetKeys["rank-cs"] && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
										src: profile.rankImages.cs,
										alt: "CS Rank",
										width: 44,
										height: 44,
										loading: "lazy",
										decoding: "async",
										className: "h-11 w-11 object-contain shrink-0",
										referrerPolicy: "no-referrer",
										onError: () => markBroken("rank-cs")
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "min-w-0 flex-1",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "text-[10px] text-[#94A3B8]",
												children: "Clash Squad"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "font-bold text-[#F8FAFC] break-words",
												children: [profile.csRank ? `#${profile.csRank}` : "غير متاح", typeof profile.csStars === "number" ? ` · ${profile.csStars} pts` : ""]
											}),
											profile.csMaxRank && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "text-[10px] text-[#00E5FF]",
												children: ["Max: #", profile.csMaxRank]
											})
										]
									})]
								})]
							})]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
						className: "space-y-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "flex items-center justify-between border-b border-white/10 pb-2",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h4", {
								className: "font-display text-xs font-bold uppercase tracking-wider text-[#E2E8F0] inline-flex items-center gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Swords, { className: "h-3.5 w-3.5 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "الشخصية والتجهيزات / Character & Loadout" })]
							})
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "grid grid-cols-1 md:grid-cols-2 gap-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-xl border border-white/10 bg-[#0C1124] p-4 flex items-center gap-3.5",
								children: [profile.characterImageUrl && !brokenAssetKeys["char-img"] && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
									src: profile.characterImageUrl,
									alt: profile.characterName || "Character",
									width: 64,
									height: 64,
									loading: "lazy",
									decoding: "async",
									className: "h-16 w-16 rounded-lg object-contain bg-black/40 p-1 shrink-0",
									referrerPolicy: "no-referrer",
									onError: () => markBroken("char-img")
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "space-y-1 min-w-0",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[10px] text-[#94A3B8]",
											children: "الشخصية المجهزة"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-sm font-bold text-[#F8FAFC] truncate",
											children: profile.characterName || (profile.characterId ? `Character #${profile.characterId}` : "غير متاح")
										}),
										profile.equippedSkills && profile.equippedSkills.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "text-[11px] font-mono-tabular text-[#00E5FF]",
											children: ["Skills IDs: ", profile.equippedSkills.join(" · ")]
										})
									]
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-xl border border-white/10 bg-[#0C1124] p-4 flex items-center gap-3.5",
								children: [profile.petImageUrl && !brokenAssetKeys["pet-img"] && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
									src: profile.petImageUrl,
									alt: profile.petName || "Pet",
									width: 64,
									height: 64,
									loading: "lazy",
									decoding: "async",
									className: "h-16 w-16 rounded-lg object-contain bg-black/40 p-1 shrink-0",
									referrerPolicy: "no-referrer",
									onError: () => markBroken("pet-img")
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "space-y-1 min-w-0",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "text-[10px] text-[#94A3B8]",
											children: ["الأليف / Pet ", profile.petLevel ? `· Lv.${profile.petLevel}` : ""]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-sm font-bold text-[#F8FAFC] truncate",
											children: profile.petName || (profile.petId ? `Pet #${profile.petId}` : "غير مجهز / غير متاح")
										}),
										(profile.petSkinId || profile.petExp !== void 0) && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "text-[11px] font-mono-tabular text-[#94A3B8]",
											children: [profile.petSkinId ? `Skin: ${profile.petSkinId}` : null, typeof profile.petExp === "number" ? `EXP: ${profile.petExp.toLocaleString()}` : null].filter(Boolean).join(" · ")
										})
									]
								})]
							})]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
						className: "space-y-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between border-b border-white/10 pb-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h4", {
								className: "font-display text-xs font-bold uppercase tracking-wider text-[#00E5FF] inline-flex items-center gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Layers, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "مجموعة السكنات والعناصر / Skins Collection" })]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "text-[11px] font-mono-tabular text-[#94A3B8]",
								children: [skinsItems.length, " عنصر"]
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ItemGrid, {
							items: skinsItems,
							emptyText: "لم يتم العثور على سكنات أو أزياء مجهزة لهذا الحساب.",
							brokenKeys: brokenAssetKeys,
							onBreak: markBroken,
							prefix: "skin",
							isAdmin
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
						className: "space-y-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between border-b border-white/10 pb-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", {
								className: "font-display text-xs font-bold uppercase tracking-wider text-[#E2E8F0]",
								children: "الرقصات وحركات الدخول / Emotes & Arrival Animations"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "text-[11px] font-mono-tabular text-[#94A3B8]",
								children: [emotesItems.length + animItems.length, " عنصر"]
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ItemGrid, {
							items: [...emotesItems, ...animItems],
							emptyText: "بيانات الرقصات وحركات الدخول غير متاحة حالياً لهذا الحساب.",
							brokenKeys: brokenAssetKeys,
							onBreak: markBroken,
							prefix: "emote",
							isAdmin
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
						className: "space-y-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between border-b border-white/10 pb-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h4", {
								className: "font-display text-xs font-bold uppercase tracking-wider text-[#E2E8F0] inline-flex items-center gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(UserCheck, { className: "h-3.5 w-3.5 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "إحصائيات Battle Royale (Solo · Duo · Squad)" })]
							}), isAdmin && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-[10px] font-mono-tabular text-[#94A3B8]",
								children: brStats.length > 0 ? sourceLabel(profile.fieldSources?.brStatistics) : "Unavailable"
							})]
						}), brStats.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "grid grid-cols-1 md:grid-cols-3 gap-3",
							children: brStats.map(renderBrStatRow)
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "rounded-lg border border-dashed border-white/10 bg-[#080B16]/60 px-4 py-3 text-xs text-[#94A3B8]",
							children: "إحصائيات المباريات التفصيلية (Solo / Duo / Squad) غير متاحة حالياً؛ لا يتم عرض أرقام تقريبية أو وهمية."
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
						className: "space-y-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between border-b border-white/10 pb-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", {
								className: "font-display text-xs font-bold uppercase tracking-wider text-[#E2E8F0]",
								children: "إحصائيات Clash Squad"
							}), isAdmin && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-[10px] font-mono-tabular text-[#94A3B8]",
								children: csFields.length > 0 ? sourceLabel(profile.fieldSources?.csStatistics) : "Unavailable"
							})]
						}), csFields.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 rounded-xl border border-white/10 bg-[#0C1124] p-4 font-mono-tabular text-xs",
							children: csFields.map(([label, val]) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[10px] text-[#94A3B8]",
								children: label
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "font-bold text-[#F8FAFC] mt-0.5",
								children: typeof val === "number" ? val.toLocaleString() : val
							})] }, label))
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "rounded-lg border border-dashed border-white/10 bg-[#080B16]/60 px-4 py-3 text-xs text-[#94A3B8]",
							children: "إحصائيات Clash Squad التفصيلية غير متاحة حالياً."
						})]
					})
				]
			})
		]
	});
}
// src/components/CompareCard.tsx
function CompareCard({ onClick, lang = "ar" }) {
	const isAr = lang === "ar";
	const isFr = lang === "fr";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
		type: "button",
		onClick,
		dir: isAr ? "rtl" : "ltr",
		className: "flex w-full items-start gap-3 rounded-2xl border border-slate-800 bg-[#0b1322] p-5 text-start transition active:scale-[0.98] hover:border-blue-500/60 cursor-pointer shadow-lg shadow-black/40",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Swords, { className: "mt-0.5 h-6 w-6 shrink-0 text-blue-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
			className: "min-w-0 flex-1",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "block font-bold text-white text-base",
				children: isAr ? "مقارنة لاعبين" : isFr ? "Comparaison de joueurs" : "Player Comparison"
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "block text-sm text-slate-400 mt-0.5",
				children: isAr ? "مواجهة 1v1" : isFr ? "Duel 1v1" : "1v1 Matchup"
			})]
		})]
	});
}
// src/components/AccountCheckerSection.tsx
var REGION_LABELS = {
	AUTO: "AUTO — All Active Regions (Auto-Detect)",
	IND: "IND — India",
	BD: "BD — Bangladesh",
	ME: "ME — Middle East",
	EU: "EU — Europe",
	BR: "BR — Brazil",
	SG: "SG — Singapore",
	ID: "ID — Indonesia",
	TH: "TH — Thailand"
};
var REGION_META = {
	AUTO: {
		flag: "AUTO",
		nameEn: "Auto-Detect",
		nameAr: "كشف تلقائي",
		nameFr: "Détection auto",
		descEn: "All active servers",
		descAr: "جميع السيرفرات النشطة",
		descFr: "Tous les serveurs actifs"
	},
	IND: {
		flag: "🇮🇳",
		nameEn: "India",
		nameAr: "الهند",
		nameFr: "Inde",
		descEn: "India server",
		descAr: "سيرفر الهند",
		descFr: "Serveur Inde"
	},
	BD: {
		flag: "🇧🇩",
		nameEn: "Bangladesh",
		nameAr: "بنغلاديش",
		nameFr: "Bangladesh",
		descEn: "Bangladesh server",
		descAr: "سيرفر بنغلاديش",
		descFr: "Serveur Bangladesh"
	},
	ME: {
		flag: "🌍",
		nameEn: "Middle East",
		nameAr: "الشرق الأوسط",
		nameFr: "Moyen-Orient",
		descEn: "MENA server",
		descAr: "سيرفر الشرق الأوسط",
		descFr: "Serveur MENA"
	},
	EU: {
		flag: "🇪🇺",
		nameEn: "Europe",
		nameAr: "أوروبا",
		nameFr: "Europe",
		descEn: "Europe server",
		descAr: "سيرفر أوروبا",
		descFr: "Serveur Europe"
	},
	BR: {
		flag: "🇧🇷",
		nameEn: "Brazil",
		nameAr: "البرازيل",
		nameFr: "Brésil",
		descEn: "Brazil server",
		descAr: "سيرفر البرازيل",
		descFr: "Serveur Brésil"
	},
	SG: {
		flag: "🇸🇬",
		nameEn: "Singapore",
		nameAr: "سنغافورة",
		nameFr: "Singapour",
		descEn: "Singapore server",
		descAr: "سيرفر سنغافورة",
		descFr: "Serveur Singapour"
	},
	ID: {
		flag: "🇮🇩",
		nameEn: "Indonesia",
		nameAr: "إندونيسيا",
		nameFr: "Indonésie",
		descEn: "Indonesia server",
		descAr: "سيرفر إندونيسيا",
		descFr: "Serveur Indonésie"
	},
	TH: {
		flag: "🇹🇭",
		nameEn: "Thailand",
		nameAr: "تايلاند",
		nameFr: "Thaïlande",
		descEn: "Thailand server",
		descAr: "سيرفر تايلاند",
		descFr: "Serveur Thaïlande"
	}
};
var LIKES_PACKAGES = [
	{
		count: 25,
		arDesc: "دفعة سريعة",
		enDesc: "Quick Pack",
		frDesc: "Pack Rapide"
	},
	{
		count: 50,
		arDesc: "الأكثر طلباً",
		enDesc: "Popular Pack",
		frDesc: "Populaire"
	},
	{
		count: 100,
		arDesc: "أقصى دفعة",
		enDesc: "Max Pack",
		frDesc: "Pack Max"
	}
];
var CHECK_HISTORY_MAX_ITEMS = 20;
function getCheckHistoryStorageKey(userId) {
	return `krypton_ff_check_history_v1_${userId ? userId : "guest"}`;
}
function readLocalCheckHistory(userId) {
	if (typeof window === "undefined") return [];
	try {
		const raw = window.localStorage.getItem(getCheckHistoryStorageKey(userId));
		if (!raw) return [];
		const parsed = JSON.parse(raw);
		if (!Array.isArray(parsed)) return [];
		return parsed.filter((item) => Boolean(item) && typeof item.uid === "string" && /^\d{6,12}$/.test(item.uid) && typeof item.checkedAt === "string").slice(0, CHECK_HISTORY_MAX_ITEMS);
	} catch {
		return [];
	}
}
function writeLocalCheckHistory(userId, entries) {
	if (typeof window === "undefined") return;
	try {
		window.localStorage.setItem(getCheckHistoryStorageKey(userId), JSON.stringify(entries.slice(0, CHECK_HISTORY_MAX_ITEMS)));
	} catch {}
}
function mergeCheckHistory(primary, secondary) {
	const byUid = /* @__PURE__ */ new Map();
	const ordered = [...primary, ...secondary].sort((a, b) => new Date(b.checkedAt).getTime() - new Date(a.checkedAt).getTime());
	for (const item of ordered) {
		if (!item || !/^\d{6,12}$/.test(item.uid)) continue;
		const existing = byUid.get(item.uid);
		if (!existing) {
			byUid.set(item.uid, item);
			continue;
		}
		if (existing.success === false && item.success !== false) byUid.set(item.uid, item);
	}
	return Array.from(byUid.values()).slice(0, CHECK_HISTORY_MAX_ITEMS);
}
function AccountCheckerSection({ initialUid, apiConfigured, publicConfig, currentUser, dnaEnabled = true, onOpenDnaCard, onFeatureDisabled, onDiagnosticChange }) {
	const { lang } = useI18n();
	const activeRegions = (0, import_react.useMemo)(() => {
		if (publicConfig?.activeCheckerRegions && publicConfig.activeCheckerRegions.length > 0) return publicConfig.activeCheckerRegions;
		return NFTOKEN_SUPPORTED_REGIONS.map((r) => r.code);
	}, [publicConfig?.activeCheckerRegions]);
	const likesSupportedRegions = (0, import_react.useMemo)(() => {
		if (publicConfig?.likesSupportedRegions && publicConfig.likesSupportedRegions.length > 0) return publicConfig.likesSupportedRegions;
		return [
			"AUTO",
			"ME",
			"EU",
			"IND",
			"BD",
			"BR",
			"SG",
			"ID",
			"TH"
		];
	}, [publicConfig?.likesSupportedRegions]);
	const likesSupportedCounts = (0, import_react.useMemo)(() => {
		if (publicConfig?.likesSupportedCounts && publicConfig.likesSupportedCounts.length > 0) return publicConfig.likesSupportedCounts;
		return [
			25,
			50,
			100
		];
	}, [publicConfig?.likesSupportedCounts]);
	const isAdmin = currentUser?.role === "admin";
	const activeProviderLabel = isAdmin ? publicConfig?.activeProviderName || "AuraFFX (DevYasinX) FF API" : null;
	const sectionDisabled = publicConfig?.freeFireEnabled === false;
	const [uid, setUid] = (0, import_react.useState)(initialUid || "");
	const [region, setRegion] = (0, import_react.useState)(activeRegions[0] || "AUTO");
	const [loading, setLoading] = (0, import_react.useState)(false);
	const [error, setError] = (0, import_react.useState)(null);
	const [profile, setProfile] = (0, import_react.useState)(null);
	const [comparisonModalOpen, setComparisonModalOpen] = (0, import_react.useState)(false);
	const [recentChecks, setRecentChecks] = (0, import_react.useState)(() => readLocalCheckHistory(currentUser?.id));
	const [historyLoading, setHistoryLoading] = (0, import_react.useState)(false);
	const [historySearch, setHistorySearch] = (0, import_react.useState)("");
	const [confirmClearHistory, setConfirmClearHistory] = (0, import_react.useState)(false);
	const [progress, setProgress] = (0, import_react.useState)({
		stage: "idle",
		percent: 0
	});
	const [charImgError, setCharImgError] = (0, import_react.useState)(false);
	const [bannerImgError, setBannerImgError] = (0, import_react.useState)(false);
	const [defaultBannerFallbackFailed, setDefaultBannerFallbackFailed] = (0, import_react.useState)(false);
	const [regionMenuOpen, setRegionMenuOpen] = (0, import_react.useState)(false);
	const [regionSearch, setRegionSearch] = (0, import_react.useState)("");
	const [regionHighlightIdx, setRegionHighlightIdx] = (0, import_react.useState)(0);
	const regionDropdownRef = (0, import_react.useRef)(null);
	const regionSearchInputRef = (0, import_react.useRef)(null);
	const [likesDrawerOpen, setLikesDrawerOpen] = (0, import_react.useState)(false);
	const [likesCount, setLikesCount] = (0, import_react.useState)(25);
	const [likesRegion, setLikesRegion] = (0, import_react.useState)("AUTO");
	const [likesLoading, setLikesLoading] = (0, import_react.useState)(false);
	const submittingLikesRef = (0, import_react.useRef)(false);
	const lookupAbortRef = (0, import_react.useRef)(null);
	const likesAbortRef = (0, import_react.useRef)(null);
	const [likesProgress, setLikesProgress] = (0, import_react.useState)({
		stage: "idle",
		percent: 0
	});
	const [likesResult, setLikesResult] = (0, import_react.useState)(null);
	const [likesError, setLikesError] = (0, import_react.useState)(null);
	const [likesRetryAfterSec, setLikesRetryAfterSec] = (0, import_react.useState)(null);
	(0, import_react.useEffect)(() => {
		return () => {
			lookupAbortRef.current?.abort();
			likesAbortRef.current?.abort();
		};
	}, []);
	(0, import_react.useEffect)(() => {
		const userId = currentUser?.id ?? null;
		const localItems = readLocalCheckHistory(userId);
		setRecentChecks(localItems);
		setConfirmClearHistory(false);
		if (!userId) {
			setHistoryLoading(false);
			return;
		}
		let active = true;
		setHistoryLoading(true);
		fetch(apiUrl("/api/freefire/check-history?limit=20"), {
			credentials: "include",
			cache: "no-store",
			headers: getAuthHeaders(getStoredAuthToken())
		}).then((res) => readJsonSafe(res)).then((parsed) => {
			if (!active || !parsed.ok || !parsed.data || !Array.isArray(parsed.data.logs)) return;
			const remoteValid = parsed.data.logs.filter((entry) => entry && entry.success !== false && /^\d{6,12}$/.test(entry.uid));
			if (remoteValid.length === 0) return;
			setRecentChecks((prev) => {
				const merged = mergeCheckHistory(prev, remoteValid);
				writeLocalCheckHistory(userId, merged);
				return merged;
			});
		}).catch(() => {}).finally(() => {
			if (active) setHistoryLoading(false);
		});
		return () => {
			active = false;
		};
	}, [currentUser?.id]);
	const handleRemoveHistoryItem = (0, import_react.useCallback)((uidToRemove) => {
		setRecentChecks((prev) => {
			const next = prev.filter((item) => item.uid !== uidToRemove);
			writeLocalCheckHistory(currentUser?.id ?? null, next);
			return next;
		});
	}, [currentUser?.id]);
	const handleClearHistory = (0, import_react.useCallback)(() => {
		setRecentChecks([]);
		writeLocalCheckHistory(currentUser?.id ?? null, []);
		setHistorySearch("");
		setConfirmClearHistory(false);
	}, [currentUser?.id]);
	const filteredHistory = (0, import_react.useMemo)(() => {
		const q = historySearch.trim().toLowerCase();
		if (!q) return recentChecks;
		return recentChecks.filter((item) => item.uid.toLowerCase().includes(q) || item.nickname.toLowerCase().includes(q) || String(item.region || "").toLowerCase().includes(q));
	}, [recentChecks, historySearch]);
	const formatHistoryTime = (0, import_react.useCallback)((iso) => {
		const date = new Date(iso);
		if (Number.isNaN(date.getTime())) return "";
		try {
			return date.toLocaleString(lang === "ar" ? "ar-EG" : lang === "fr" ? "fr-FR" : "en-US", {
				month: "short",
				day: "numeric",
				hour: "2-digit",
				minute: "2-digit"
			});
		} catch {
			return "";
		}
	}, [lang]);
	const filteredActiveRegions = (0, import_react.useMemo)(() => {
		const q = regionSearch.trim().toLowerCase();
		if (!q) return activeRegions;
		return activeRegions.filter((code) => {
			const meta = REGION_META[code];
			return code.toLowerCase().includes(q) || (REGION_LABELS[code] || "").toLowerCase().includes(q) || meta?.nameEn.toLowerCase().includes(q) || meta?.nameAr.toLowerCase().includes(q) || meta?.nameFr.toLowerCase().includes(q);
		});
	}, [activeRegions, regionSearch]);
	(0, import_react.useEffect)(() => {
		if (!regionMenuOpen) return;
		const activeIdx = Math.max(0, filteredActiveRegions.indexOf(region));
		setRegionHighlightIdx(activeIdx);
		const focusTimer = window.setTimeout(() => {
			if (activeRegions.length > 4) regionSearchInputRef.current?.focus();
		}, 20);
		const handleClickOutside = (event) => {
			if (regionDropdownRef.current && !regionDropdownRef.current.contains(event.target)) {
				setRegionMenuOpen(false);
				setRegionSearch("");
			}
		};
		const handleEsc = (event) => {
			if (event.key === "Escape") {
				setRegionMenuOpen(false);
				setRegionSearch("");
			}
		};
		document.addEventListener("mousedown", handleClickOutside);
		document.addEventListener("keydown", handleEsc);
		return () => {
			window.clearTimeout(focusTimer);
			document.removeEventListener("mousedown", handleClickOutside);
			document.removeEventListener("keydown", handleEsc);
		};
	}, [
		regionMenuOpen,
		activeRegions.length,
		filteredActiveRegions,
		region
	]);
	const getRegionName = (code) => {
		const meta = REGION_META[code];
		if (!meta) return code;
		return lang === "ar" ? meta.nameAr : lang === "fr" ? meta.nameFr : meta.nameEn;
	};
	const getRegionDesc = (code) => {
		const meta = REGION_META[code];
		if (!meta) return REGION_LABELS[code] || code;
		return lang === "ar" ? meta.descAr : lang === "fr" ? meta.descFr : meta.descEn;
	};
	const handleRegionSelect = (code) => {
		setRegion(code);
		setRegionMenuOpen(false);
		setRegionSearch("");
	};
	const handleRegionKeyDown = (event) => {
		if (!regionMenuOpen) {
			if (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Enter" || event.key === " ") {
				event.preventDefault();
				setRegionMenuOpen(true);
			}
			return;
		}
		if (event.key === "ArrowDown") {
			event.preventDefault();
			setRegionHighlightIdx((prev) => filteredActiveRegions.length === 0 ? 0 : (prev + 1) % filteredActiveRegions.length);
		} else if (event.key === "ArrowUp") {
			event.preventDefault();
			setRegionHighlightIdx((prev) => filteredActiveRegions.length === 0 ? 0 : (prev - 1 + filteredActiveRegions.length) % filteredActiveRegions.length);
		} else if (event.key === "Enter") {
			event.preventDefault();
			const target = filteredActiveRegions[regionHighlightIdx];
			if (target) handleRegionSelect(target);
		}
	};
	(0, import_react.useEffect)(() => {
		if (!activeRegions.includes(region) && activeRegions[0]) setRegion(activeRegions[0]);
	}, [activeRegions, region]);
	(0, import_react.useEffect)(() => {
		if (!likesRetryAfterSec || likesRetryAfterSec <= 0) return;
		const timer = window.setInterval(() => {
			setLikesRetryAfterSec((prev) => prev && prev > 1 ? prev - 1 : null);
		}, 1e3);
		return () => window.clearInterval(timer);
	}, [likesRetryAfterSec]);
	const runCheck = async (targetUid, targetRegion) => {
		{
			const uiFlag = publicConfig?.featureFlags?.freefire_ui;
			const checkerFlag = publicConfig?.featureFlags?.freefire_checker;
			const blocked = uiFlag?.enabled === false ? uiFlag : checkerFlag?.enabled === false ? checkerFlag : null;
			if (blocked || sectionDisabled) {
				onFeatureDisabled?.({
					title: blocked?.alertTitle || "غير متوفر حالياً",
					message: blocked?.alertMessage || "هذه الخدمة غير متوفرة حالياً، يرجى المحاولة لاحقاً.",
					featureLabel: blocked?.label || "فحص حسابات Free Fire"
				});
				return;
			}
		}
		const cleanUid = targetUid.trim();
		if (!/^\d{6,12}$/.test(cleanUid)) {
			setProgress({
				stage: "idle",
				percent: 0
			});
			setError("أدخل معرف Free Fire UID صحيح (6–12 رقماً) · Enter a valid 6–12 digit Free Fire UID.");
			return;
		}
		lookupAbortRef.current?.abort();
		const controller = new AbortController();
		lookupAbortRef.current = controller;
		setLoading(true);
		setError(null);
		setProfile(null);
		setCharImgError(false);
		setBannerImgError(false);
		setLikesDrawerOpen(false);
		setLikesResult(null);
		setLikesError(null);
		setLikesRetryAfterSec(null);
		setLikesProgress({
			stage: "idle",
			percent: 0
		});
		setProgress({
			stage: "connecting",
			percent: 12
		});
		try {
			const result = await streamAccountCheck({
				endpoint: "/api/freefire/check-account",
				body: {
					uid: cleanUid,
					region: targetRegion
				},
				signal: controller.signal,
				onProgress: setProgress
			});
			if (result.aborted) return;
			if (!result.ok || !result.profile) {
				if (result.featureDisabled) {
					onFeatureDisabled?.({
						title: result.alertTitle || "غير متوفر حالياً",
						message: result.alertMessage || result.error || "هذه الخدمة غير متوفرة حالياً، يرجى المحاولة لاحقاً.",
						featureLabel: "فحص حسابات Free Fire"
					});
					setError(null);
					return;
				}
				let errorMessage = "";
				if (result.error) errorMessage = isAdmin && result.errorCode ? `[${result.errorCode}] ${result.error}` : result.error;
				else if (result.errorCode === "INVALID_UID") errorMessage = lang === "en" ? "Invalid Player ID (UID). Please enter 6 to 12 digits." : lang === "fr" ? "UID invalide. Veuillez saisir 6 à 12 chiffres." : "معرّف اللاعب (UID) غير صالح. أدخل 6 إلى 12 رقماً.";
				else if (result.errorCode === "REGION_UNSUPPORTED") errorMessage = lang === "en" ? "The selected region is not currently supported." : lang === "fr" ? "La région sélectionnée n’est pas prise en charge actuellement." : "المنطقة المختارة غير متوفرة حالياً.";
				else if (result.errorCode === "TIMEOUT" || result.status === 504) errorMessage = isAdmin && activeProviderLabel ? `انتهت مهلة الاتصال بمزوّدات ${activeProviderLabel} (TIMEOUT). يرجى المحاولة لاحقاً.` : lang === "en" ? "The lookup request timed out. Please try again shortly." : lang === "fr" ? "Délai de connexion dépassé. Veuillez réessayer." : "استغرقت عملية الفحص وقتاً أطول من المعتاد. يرجى المحاولة مرة أخرى بعد قليل.";
				else if (result.errorCode === "ACCOUNT_NOT_FOUND" || result.status === 404) errorMessage = lang === "en" ? "No Free Fire account was found for this UID." : lang === "fr" ? "Aucun compte Free Fire trouvé pour cet UID." : "لم يتم العثور على حساب Free Fire مطابق لهذا المعرّف (UID).";
				else if (result.status === 403) errorMessage = isAdmin ? "تم رفض الوصول من خادم الفحص (403 Forbidden)." : "تعذّر إتمام الطلب حالياً. يرجى المحاولة لاحقاً.";
				else if (result.status === 429) errorMessage = lang === "en" ? "Too many requests right now. Please wait a few seconds." : lang === "fr" ? "Trop de demandes. Veuillez patienter quelques secondes." : "تم إرسال طلبات كثيرة خلال وقت قصير، يرجى الانتظار قليلاً ثم المحاولة.";
				else if (result.status === 0) errorMessage = await probeServerReachability({ force: true }) ? getServiceUnavailableMessage("freefire", lang) : getNetworkOfflineMessage("freefire", lang);
				else if (result.errorCode === "PROVIDER_UNAVAILABLE" || result.status >= 500) {
					markServerOnline();
					errorMessage = isAdmin ? `المزوّدات متعطلة مؤقتاً (${result.status || 503}) · هذا خلل مؤقت في الخدمة وليس دليلاً على عدم وجود الحساب.` : lang === "en" ? "The lookup service is temporarily busy. Please try again in a few moments." : lang === "fr" ? "Le service de vérification est temporairement occupé. Veuillez réessayer." : "خدمة الفحص مشغولة أو غير متاحة مؤقتاً. يرجى المحاولة بعد قليل (لا يعني ذلك عدم وجود الحساب).";
				} else {
					markServerOnline();
					errorMessage = isAdmin && activeProviderLabel ? `تعذّر جلب بيانات الحساب من مزود ${activeProviderLabel}.` : "تعذّر جلب بيانات الحساب حالياً.";
				}
				setError(errorMessage);
				onDiagnosticChange?.({
					page: "checker",
					lastCheckedUid: cleanUid,
					lastRegion: targetRegion,
					lastFailedCode: result.errorCode || (result.status ? String(result.status) : "NETWORK_ERROR"),
					lastFailedMessage: errorMessage.slice(0, 200)
				});
			} else {
				markServerOnline();
				const fetchedProfile = result.profile;
				setProfile(fetchedProfile);
				onDiagnosticChange?.({
					page: "checker",
					lastCheckedUid: fetchedProfile.uid,
					lastRegion: String(fetchedProfile.accountRegion || targetRegion),
					lastFailedCode: void 0,
					lastFailedMessage: void 0
				});
				const normalizedAccountRegion = fetchedProfile.accountRegion?.toUpperCase();
				if (normalizedAccountRegion && likesSupportedRegions.includes(normalizedAccountRegion)) setLikesRegion(normalizedAccountRegion);
				else if (likesSupportedRegions.includes(targetRegion)) setLikesRegion(targetRegion);
				else setLikesRegion("AUTO");
				setRecentChecks((prev) => {
					const next = mergeCheckHistory([{
						id: `${fetchedProfile.uid}-${Date.now()}`,
						userId: currentUser?.id ?? null,
						uid: fetchedProfile.uid,
						region: fetchedProfile.region,
						nickname: fetchedProfile.nickname,
						level: fetchedProfile.level ?? 0,
						success: true,
						checkedAt: fetchedProfile.checkedAt || (/* @__PURE__ */ new Date()).toISOString()
					}], prev);
					writeLocalCheckHistory(currentUser?.id ?? null, next);
					return next;
				});
			}
		} catch {
			if (controller.signal.aborted) return;
			setProgress({
				stage: "error",
				percent: 0
			});
			const reachable = await probeServerReachability({ force: true });
			const msg = reachable ? getServiceUnavailableMessage("freefire", lang) : getNetworkOfflineMessage("freefire", lang);
			setError(msg);
			onDiagnosticChange?.({
				page: "checker",
				lastCheckedUid: cleanUid,
				lastRegion: targetRegion,
				lastFailedCode: reachable ? "SERVICE_UNAVAILABLE" : "NETWORK_ERROR",
				lastFailedMessage: msg
			});
		} finally {
			if (lookupAbortRef.current === controller) {
				lookupAbortRef.current = null;
				setLoading(false);
			}
		}
	};
	(0, import_react.useEffect)(() => {
		if (initialUid && /^\d{6,12}$/.test(initialUid)) setUid(initialUid);
	}, [initialUid]);
	const likesDisabledByFlag = publicConfig?.featureFlags?.freefire_ui?.enabled === false || publicConfig?.featureFlags?.freefire_likes?.enabled === false || sectionDisabled;
	(0, import_react.useEffect)(() => {
		if (likesDisabledByFlag && likesDrawerOpen) setLikesDrawerOpen(false);
	}, [likesDisabledByFlag, likesDrawerOpen]);
	const handleToggleLikesDrawer = () => {
		if (!likesDrawerOpen) {
			const uiFlag = publicConfig?.featureFlags?.freefire_ui;
			const likesFlag = publicConfig?.featureFlags?.freefire_likes;
			const blocked = uiFlag?.enabled === false ? uiFlag : likesFlag?.enabled === false ? likesFlag : null;
			if (blocked || sectionDisabled) {
				onFeatureDisabled?.({
					title: blocked?.alertTitle || "غير متوفر حالياً",
					message: blocked?.alertMessage || "هذه الخدمة غير متوفرة حالياً، يرجى المحاولة لاحقاً.",
					featureLabel: blocked?.label || "خدمة زيادة الإعجابات"
				});
				return;
			}
		}
		setLikesDrawerOpen((prev) => {
			const next = !prev;
			if (next) setLikesError(null);
			return next;
		});
	};
	const handleSendLikes = async () => {
		if (!profile) return;
		if (submittingLikesRef.current || likesLoading) return;
		{
			const uiFlag = publicConfig?.featureFlags?.freefire_ui;
			const likesFlag = publicConfig?.featureFlags?.freefire_likes;
			const blocked = uiFlag?.enabled === false ? uiFlag : likesFlag?.enabled === false ? likesFlag : null;
			if (blocked || sectionDisabled) {
				setLikesDrawerOpen(false);
				onFeatureDisabled?.({
					title: blocked?.alertTitle || "غير متوفر حالياً",
					message: blocked?.alertMessage || "هذه الخدمة غير متوفرة حالياً، يرجى المحاولة لاحقاً.",
					featureLabel: blocked?.label || "خدمة زيادة الإعجابات"
				});
				return;
			}
		}
		if (likesRetryAfterSec && likesRetryAfterSec > 0) {
			setLikesError(lang === "ar" ? `يرجى الانتظار ${likesRetryAfterSec} ثانية قبل إعادة المحاولة.` : `Please wait ${likesRetryAfterSec}s before retrying.`);
			return;
		}
		submittingLikesRef.current = true;
		setLikesLoading(true);
		setLikesError(null);
		setLikesResult(null);
		setLikesProgress({
			stage: "connecting",
			percent: 14
		});
		const idempotencyKey = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
		try {
			likesAbortRef.current?.abort();
			const controller = new AbortController();
			likesAbortRef.current = controller;
			const token = getStoredAuthToken();
			const outcome = await streamFreeFireLikesOrder({
				body: {
					uid: profile.uid,
					count: likesCount,
					region: likesRegion,
					idempotencyKey,
					lang
				},
				headers: getAuthHeaders(token),
				signal: controller.signal,
				onProgress: setLikesProgress
			});
			if (outcome.aborted) return;
			if (!outcome.ok || !outcome.result) {
				if (outcome.featureDisabled) {
					onFeatureDisabled?.({
						title: outcome.alertTitle || "غير متوفر حالياً",
						message: outcome.alertMessage || outcome.error || "هذه الخدمة غير متوفرة حالياً، يرجى المحاولة لاحقاً.",
						featureLabel: "خدمة زيادة الإعجابات"
					});
					setLikesError(null);
					return;
				}
				if (typeof outcome.retryAfterSec === "number" && outcome.retryAfterSec > 0) setLikesRetryAfterSec(outcome.retryAfterSec);
				if (outcome.status === 0) {
					const reachable = await probeServerReachability({ force: true });
					setLikesError(reachable ? getServiceUnavailableMessage("likes", lang) : getNetworkOfflineMessage("likes", lang));
				} else {
					markServerOnline();
					setLikesError(outcome.error || (outcome.status === 503 ? lang === "ar" ? "خدمة زيادة الإعجابات غير مضبوطة حالياً من الإدارة. يجب تفعيل مزوّد Likes حقيقي من لوحة الإدارة أولاً." : "Free Fire Likes provider is not configured by the administrator yet." : outcome.status === 429 ? lang === "ar" ? "تم تجاوز حد الطلبات المسموح به مؤقتاً (429). يرجى الانتظار لحظات." : "Rate limit exceeded (429). Please wait a moment." : lang === "ar" ? `تعذّر تنفيذ طلب زيادة الإعجابات (${outcome.status}).` : `Failed to execute Free Fire Likes request (${outcome.status}).`));
				}
			} else {
				markServerOnline();
				setLikesResult(outcome.result);
				const verifiedAfter = outcome.result.likesAfter;
				if (typeof verifiedAfter === "number" && Number.isFinite(verifiedAfter)) setProfile((prev) => prev ? {
					...prev,
					likes: verifiedAfter
				} : prev);
			}
		} catch {
			if (likesAbortRef.current?.signal.aborted) return;
			setLikesProgress({
				stage: "error",
				percent: 0
			});
			const reachable = await probeServerReachability({ force: true });
			setLikesError(reachable ? getServiceUnavailableMessage("likes", lang) : getNetworkOfflineMessage("likes", lang));
		} finally {
			likesAbortRef.current = null;
			submittingLikesRef.current = false;
			setLikesLoading(false);
		}
	};
	const resolvedBannerSrc = profile?.bannerUrl && !bannerImgError ? apiUrl(profile.bannerUrl) : defaultBannerFallbackFailed ? "/assets/freefire/ff_hero_bg.jpg" : "/assets/freefire/ff_hero_bg.webp";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("section", {
		id: "checker",
		className: "relative z-10 py-14 sm:py-20",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "mx-auto max-w-7xl px-4 sm:px-6",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mb-8 flex flex-col md:flex-row md:items-end justify-between gap-4",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "min-w-0",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
							className: "text-xs font-semibold tracking-wider text-[#00E5FF]",
							children: [lang === "ar" ? "01. فحص الحساب المباشر" : lang === "fr" ? "01. VÉRIFICATEUR EN DIRECT" : "01. LIVE ACCOUNT CHECKER", isAdmin && activeProviderLabel ? ` · ${activeProviderLabel.toUpperCase()}` : ""]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
							className: "mt-1 font-display text-2xl sm:text-4xl font-bold text-[#F8FAFC] text-balance break-words",
							children: lang === "ar" ? "فحص معلومات حساب Free Fire" : lang === "fr" ? "Vérificateur de compte Free Fire" : "Free Fire Account Information Checker"
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "flex flex-col items-start md:items-end gap-2 min-w-0",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "max-w-md text-sm text-[#94A3B8]",
							children: lang === "ar" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
								"متصل عبر",
								" ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[#F8FAFC] font-semibold",
									children: isAdmin && activeProviderLabel ? activeProviderLabel : "محرك KRYPTON الآمن"
								}),
								" ",
								"من الخادم مباشرة دون كلمة مرور أو رمز تحقق ودون أي بيانات وهمية."
							] }) : lang === "fr" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
								"Connecté via",
								" ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[#F8FAFC] font-semibold",
									children: isAdmin && activeProviderLabel ? activeProviderLabel : "KRYPTON Secure Engine"
								}),
								" ",
								"avec mise en cache intelligente. Aucun mot de passe ni OTP requis, aucune donnée inventée."
							] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
								"Connected via",
								" ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[#F8FAFC] font-semibold",
									children: isAdmin && activeProviderLabel ? activeProviderLabel : "KRYPTON Secure Engine"
								}),
								" ",
								"on our secure backend with intelligent caching. No password or OTP is required, and no data is ever fabricated."
							] })
						})
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "lg:col-span-8 min-w-0 rounded-2xl krypton-surface p-4 sm:p-8 flex flex-col justify-between gap-6",
						children: [
							sectionDisabled && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-xl border border-amber-400/35 bg-amber-500/10 p-4 text-xs text-amber-100 flex items-start gap-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "h-4 w-4 text-amber-300 shrink-0 mt-0.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "space-y-1 min-w-0",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "font-bold",
										children: lang === "ar" ? "قسم فحص Free Fire متوقف مؤقتاً من الإدارة" : lang === "fr" ? "Vérificateur Free Fire temporairement suspendu" : "Free Fire Checker Temporarily Paused"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: "text-amber-100/85",
										children: lang === "ar" ? "تم إيقاف هذا القسم مؤقتاً من إعدادات المشرف." : lang === "fr" ? "Cette section a été temporairement désactivée par l’administrateur." : "This section has been temporarily paused in Admin settings."
									})]
								})]
							}),
							!apiConfigured && !sectionDisabled && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-xl border border-amber-400/35 bg-amber-500/10 p-4 text-xs text-amber-100 flex items-start gap-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "h-4 w-4 text-amber-300 shrink-0 mt-0.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "space-y-1 min-w-0",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "font-bold",
										children: lang === "ar" ? "خدمة فحص Free Fire غير متوفرة مؤقتاً" : lang === "fr" ? "Service Free Fire temporairement indisponible" : "Free Fire Checker Temporarily Unavailable"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: "text-amber-100/85",
										children: lang === "ar" ? "لا يعرض النظام أي نتائج وهمية عند تعذّر الاتصال بالمزوّد. يرجى المحاولة لاحقاً." : lang === "fr" ? "Le système n’affiche jamais de faux résultats lorsque le fournisseur est indisponible. Réessayez plus tard." : "Zero fake results are ever shown when the upstream provider is unavailable. Please try again later."
									})]
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
								onSubmit: (e) => {
									e.preventDefault();
									runCheck(uid, region);
								},
								className: "space-y-4",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "grid grid-cols-1 sm:grid-cols-12 gap-3",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "sm:col-span-5",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
													htmlFor: "ff-uid-input",
													className: "block text-xs font-medium text-[#94A3B8] mb-1.5",
													children: lang === "ar" ? "معرّف اللاعب في Free Fire (UID)" : lang === "fr" ? "Identifiant joueur Free Fire (UID)" : "Free Fire Player UID"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
													id: "ff-uid-input",
													type: "text",
													inputMode: "numeric",
													dir: "ltr",
													value: uid,
													onChange: (e) => setUid(e.target.value.replace(/[^\d]/g, "")),
													placeholder: lang === "ar" ? "أدخل 6 إلى 12 رقماً" : lang === "fr" ? "UID à 6–12 chiffres" : "Enter 6-12 digit UID",
													className: "w-full min-h-[46px] rounded-xl border border-white/10 bg-[#080B16] px-4 py-2.5 text-sm font-mono-tabular text-[#F8FAFC] placeholder:text-[#94A3B8]/50 focus:border-[#00E5FF] focus:outline-none transition-colors"
												})]
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: `sm:col-span-4 relative ${regionMenuOpen ? "z-30" : "z-10"}`,
												ref: regionDropdownRef,
												children: [
													/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
														htmlFor: "ff-region-select",
														className: "block text-xs font-medium text-[#94A3B8] mb-1.5",
														children: lang === "ar" ? "السيرفر / المنطقة" : lang === "fr" ? "Région du serveur" : "Supported Region"
													}),
													/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
														id: "ff-region-select",
														type: "button",
														role: "combobox",
														"aria-haspopup": "listbox",
														"aria-expanded": regionMenuOpen,
														"aria-controls": "ff-region-listbox",
														onClick: () => setRegionMenuOpen((prev) => !prev),
														onKeyDown: handleRegionKeyDown,
														className: `w-full min-h-[46px] flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2 text-sm text-[#F8FAFC] transition-all cursor-pointer ${regionMenuOpen ? "border-[#00E5FF] bg-[#0B1122] ring-2 ring-[#00E5FF]/20 shadow-[0_0_20px_rgba(0,229,255,0.14)]" : "border-white/10 bg-[#080B16] hover:border-[#00E5FF]/45 hover:bg-[#0B1122]"}`,
														children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
															className: "flex items-center gap-2.5 min-w-0",
															children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
																className: `flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-sm leading-none ${region === "AUTO" ? "border-[#00E5FF]/40 bg-[#00E5FF]/12 text-[#00E5FF]" : "border-white/12 bg-white/5"}`,
																children: region === "AUTO" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Globe, { className: "h-4 w-4" }) : REGION_META[region]?.flag || "🌐"
															}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
																className: "flex items-center gap-2 min-w-0",
																children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
																	className: "font-mono-tabular text-[11px] font-bold tracking-wide text-[#00E5FF] shrink-0",
																	children: region
																}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
																	className: "text-sm font-medium text-[#F8FAFC] truncate",
																	children: getRegionName(region)
																})]
															})]
														}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChevronDown, { className: `h-4 w-4 shrink-0 text-[#94A3B8] transition-transform duration-200 ${regionMenuOpen ? "rotate-180 text-[#00E5FF]" : ""}` })]
													}),
													regionMenuOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
														id: "ff-region-listbox",
														role: "listbox",
														"aria-label": lang === "ar" ? "اختر سيرفر المنطقة" : lang === "fr" ? "Choisir la région du serveur" : "Select server region",
														className: "absolute start-0 end-0 sm:min-w-[290px] top-[calc(100%+0.5rem)] z-50 rounded-2xl border border-[#00E5FF]/35 bg-[#0A0F1E]/98 backdrop-blur-xl overflow-hidden",
														children: [
															/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
																className: "flex items-center justify-between gap-2 border-b border-white/10 bg-[#0E1529]/90 px-3.5 py-2.5",
																children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
																	className: "flex items-center gap-2 min-w-0",
																	children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Server, { className: "h-3.5 w-3.5 text-[#00E5FF] shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
																		className: "text-[11px] font-bold tracking-wide text-[#E2E8F0] truncate",
																		children: lang === "ar" ? "سيرفرات Free Fire المتاحة" : lang === "fr" ? "Serveurs Free Fire actifs" : "Active Free Fire Regions"
																	})]
																}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
																	className: "rounded-md border border-[#00E5FF]/30 bg-[#00E5FF]/12 px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold text-[#00E5FF] shrink-0",
																	children: activeRegions.length
																})]
															}),
															activeRegions.length > 4 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
																className: "border-b border-white/10 bg-[#080C18]/90 px-3 py-2",
																children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
																	className: "relative flex items-center",
																	children: [
																		/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Search, { className: "pointer-events-none absolute start-2.5 h-3.5 w-3.5 text-[#64748B]" }),
																		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
																			ref: regionSearchInputRef,
																			type: "text",
																			value: regionSearch,
																			onChange: (e) => {
																				setRegionSearch(e.target.value);
																				setRegionHighlightIdx(0);
																			},
																			onKeyDown: handleRegionKeyDown,
																			placeholder: lang === "ar" ? "ابحث عن دولة أو رمز..." : lang === "fr" ? "Rechercher un pays ou code..." : "Search region or code...",
																			className: "w-full rounded-lg border border-white/10 bg-[#0F172A] ps-8 pe-7 py-1.5 text-xs text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#00E5FF]/60 focus:outline-none transition-colors"
																		}),
																		regionSearch && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
																			type: "button",
																			onClick: () => setRegionSearch(""),
																			"aria-label": "Clear search",
																			className: "absolute end-2 text-[#64748B] hover:text-[#F8FAFC] cursor-pointer",
																			children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "h-3.5 w-3.5" })
																		})
																	]
																})
															}),
															/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
																className: "max-h-72 overflow-y-auto p-1.5 space-y-1",
																children: filteredActiveRegions.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
																	className: "px-3 py-5 text-center text-xs text-[#94A3B8]",
																	children: lang === "ar" ? "لا توجد منطقة مطابقة." : lang === "fr" ? "Aucune région trouvée." : "No matching region found."
																}) : filteredActiveRegions.map((code, idx) => {
																	const selected = code === region;
																	const highlighted = idx === regionHighlightIdx;
																	const isAuto = code === "AUTO";
																	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
																		type: "button",
																		role: "option",
																		"aria-selected": selected,
																		onMouseEnter: () => setRegionHighlightIdx(idx),
																		onClick: () => handleRegionSelect(code),
																		className: `w-full min-h-[46px] flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2 text-start transition-all cursor-pointer ${selected ? "border-[#00E5FF]/45 bg-[#00E5FF]/12 text-[#F8FAFC] shadow-[inset_0_0_0_1px_rgba(0,229,255,0.12)]" : highlighted ? "border-white/10 bg-white/[0.06] text-[#F8FAFC]" : "border-transparent bg-transparent text-[#CBD5E1] hover:border-white/10 hover:bg-white/[0.04]"}`,
																		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
																			className: "flex items-center gap-2.5 min-w-0",
																			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
																				className: `flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-base leading-none ${selected || isAuto ? "border-[#00E5FF]/35 bg-[#00E5FF]/12 text-[#00E5FF]" : "border-white/10 bg-[#0F172A]"}`,
																				children: isAuto ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Globe, { className: "h-4 w-4" }) : REGION_META[code]?.flag || "🌐"
																			}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
																				className: "min-w-0",
																				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
																					className: "flex items-center gap-2",
																					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
																						className: "text-xs sm:text-sm font-semibold text-[#F8FAFC] truncate",
																						children: getRegionName(code)
																					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
																						className: `rounded px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold tracking-wider shrink-0 ${selected ? "bg-[#00E5FF]/20 text-[#00E5FF]" : "bg-white/10 text-[#94A3B8]"}`,
																						children: code
																					})]
																				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
																					className: "text-[11px] text-[#94A3B8] truncate",
																					children: getRegionDesc(code)
																				})]
																			})]
																		}), selected && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
																			className: "flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#00E5FF]/20 border border-[#00E5FF]/45 text-[#00E5FF]",
																			children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "h-3.5 w-3.5" })
																		})]
																	}, code);
																})
															})
														]
													})
												]
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "sm:col-span-3 flex items-end",
												children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
													type: "submit",
													disabled: loading,
													className: "w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#00E5FF] px-4 py-3 text-sm font-bold text-[#080B16] hover:bg-[#38EEFF] active:scale-[0.98] disabled:opacity-60 transition-all min-h-[46px] cursor-pointer whitespace-nowrap shadow-md shadow-[#00E5FF]/15",
													children: [loading ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-4 w-4 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Search, { className: "h-4 w-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: loading ? lang === "ar" ? "جاري الفحص..." : lang === "fr" ? "Vérification..." : "Checking" : lang === "ar" ? "فحص الحساب" : lang === "fr" ? "Inspecter UID" : "Inspect UID" })]
												})
											})
										]
									}),
									!profile && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "pt-2",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CompareCard, {
											onClick: () => setComparisonModalOpen(true),
											lang
										})
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)(AccountCheckProgressBar, {
										game: "freefire",
										stage: progress.stage,
										percent: progress.percent,
										lang,
										providerLabel: activeProviderLabel
									}),
									error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										role: "alert",
										className: "rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200",
										children: error
									})
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(AccountComparisonModal, {
								isOpen: comparisonModalOpen,
								onClose: () => setComparisonModalOpen(false),
								lang
							}),
							profile ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(AccountResultsDashboard, {
								profile,
								resolvedBannerSrc,
								onBannerError: () => {
									if (profile.bannerUrl && !bannerImgError) setBannerImgError(true);
									else if (!defaultBannerFallbackFailed) setDefaultBannerFallbackFailed(true);
								},
								dnaEnabled: Boolean(dnaEnabled),
								onOpenDnaCard,
								likesDrawerOpen,
								onToggleLikesDrawer: handleToggleLikesDrawer,
								isAdmin,
								likesDrawerNode: likesDrawerOpen ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									id: "ff-likes-inline-panel",
									"data-testid": "ff-likes-inline-panel",
									className: "border-b border-[#00E5FF]/30 bg-[#0E1326]/95 p-4 sm:p-6 space-y-4",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex flex-wrap items-start justify-between gap-3",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "space-y-1",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "inline-flex items-center gap-2 text-sm font-bold text-[#F8FAFC]",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Heart, { className: "h-4 w-4 text-rose-400 fill-rose-400 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: lang === "ar" ? "إرسال إعجابات Free Fire الحقيقية للحساب" : lang === "fr" ? "Envoyer des Likes Free Fire réels" : "Send Real Free Fire Likes" })]
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
													className: "text-xs text-[#94A3B8]",
													children: lang === "ar" ? `الحساب المستهدف: ${profile.nickname} (${profile.uid}) · اختر الحزمة وسيتم تنفيذ الطلب عبر الخادم الآمن.` : `Target: ${profile.nickname} (${profile.uid}) · Choose a package to execute via the verified server API.`
												})]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												onClick: () => setLikesDrawerOpen(false),
												"aria-label": "Close likes panel",
												className: "rounded-lg border border-white/10 bg-[#080B16] p-1.5 text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer",
												children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "h-4 w-4" })
											})]
										}),
										publicConfig && publicConfig.likesApiConfigured === false && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 text-xs text-amber-100 flex items-start gap-2.5",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "h-4 w-4 text-amber-300 shrink-0 mt-0.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: lang === "ar" ? "تنبيه: مزوّد الإعجابات الخارجي غير مضبوط حالياً من لوحة الإدارة. لن يعرض الموقع أي نتيجة وهمية عند الإرسال." : "Notice: External Likes API provider is not configured in Admin Dashboard yet. No fake success will ever be shown." })]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "grid grid-cols-1 md:grid-cols-12 gap-3 items-end",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "md:col-span-6 space-y-1.5",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
														className: "block text-[11px] font-semibold text-[#94A3B8]",
														children: lang === "ar" ? "عدد الإعجابات المطلوب" : lang === "fr" ? "Nombre de Likes" : "Select Likes Package"
													}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
														className: "grid grid-cols-3 gap-2",
														children: LIKES_PACKAGES.filter((pkg) => likesSupportedCounts.includes(pkg.count)).map((pkg) => {
															const selected = likesCount === pkg.count;
															return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
																type: "button",
																disabled: likesLoading,
																onClick: () => setLikesCount(pkg.count),
																className: `rounded-xl border p-2.5 text-center transition-all cursor-pointer active:scale-[0.98] ${selected ? "border-[#00E5FF] bg-[#00E5FF]/15 text-[#F8FAFC] shadow-sm shadow-[#00E5FF]/20" : "border-white/10 bg-[#080B16] text-[#94A3B8] hover:border-white/30 hover:text-[#F8FAFC]"}`,
																children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
																	className: "font-mono-tabular text-base font-extrabold text-[#00E5FF]",
																	children: ["+", pkg.count]
																}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
																	className: "text-[10px] mt-0.5 truncate",
																	children: lang === "ar" ? pkg.arDesc : lang === "fr" ? pkg.frDesc : pkg.enDesc
																})]
															}, pkg.count);
														})
													})]
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "md:col-span-3 space-y-1.5",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
														htmlFor: "checker-likes-region",
														className: "flex items-center gap-1.5 text-[11px] font-semibold text-[#94A3B8]",
														children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Globe, { className: "h-3 w-3 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: lang === "ar" ? "السيرفر" : "Region" })]
													}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
														id: "checker-likes-region",
														value: likesRegion,
														disabled: likesLoading,
														onChange: (e) => setLikesRegion(e.target.value),
														className: "w-full min-h-[46px] rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-xs text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none",
														children: likesSupportedRegions.map((code) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
															value: code,
															children: code
														}, code))
													})]
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "md:col-span-3",
													children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
														type: "button",
														disabled: likesLoading || Boolean(likesRetryAfterSec && likesRetryAfterSec > 0),
														onClick: () => void handleSendLikes(),
														className: "w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#00E5FF] px-4 py-2.5 text-xs font-extrabold text-[#080B16] hover:bg-[#38EEFF] active:scale-[0.98] disabled:opacity-60 transition-all cursor-pointer shadow-md",
														children: likesLoading ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-4 w-4 animate-spin" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: lang === "ar" ? "جاري التنفيذ..." : "Sending..." })] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Heart, { className: "h-4 w-4 fill-[#080B16]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: lang === "ar" ? `إرسال +${likesCount} إعجاب` : `Send +${likesCount} Likes` })] })
													})
												})
											]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)(AccountCheckProgressBar, {
											game: "freefire",
											stage: likesProgress.stage,
											percent: likesProgress.percent,
											lang,
											providerLabel: isAdmin ? publicConfig?.likesProviderName || null : null
										}),
										likesError && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											role: "alert",
											className: "rounded-xl border border-red-500/35 bg-red-500/10 p-3.5 text-xs text-red-200 flex items-start justify-between gap-3",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex items-start gap-2.5",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "h-4 w-4 text-red-400 shrink-0 mt-0.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: likesError })]
											}), likesRetryAfterSec && likesRetryAfterSec > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
												className: "inline-flex items-center gap-1 font-mono-tabular text-amber-300 shrink-0",
												children: [
													/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Clock, { className: "h-3.5 w-3.5" }),
													likesRetryAfterSec,
													"s"
												]
											})]
										}),
										likesResult && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4 space-y-2.5",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex flex-wrap items-center justify-between gap-2",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "inline-flex items-center gap-2 text-xs font-bold text-emerald-300",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-4 w-4 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: likesResult.message })]
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
													className: "inline-flex items-center gap-1.5 text-[11px] font-mono-tabular text-[#E2E8F0]",
													children: [
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Server, { className: "h-3 w-3 text-[#00E5FF]" }),
														isAdmin && likesResult.providerName ? `${likesResult.providerName} · ` : "",
														likesResult.latencyMs,
														"ms"
													]
												})]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "grid grid-cols-3 gap-2 text-xs",
												children: [
													/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
														className: "rounded-lg border border-white/10 bg-[#080B16]/80 p-2.5",
														children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
															className: "text-[10px] text-[#94A3B8]",
															children: lang === "ar" ? "الإعجابات قبل" : "Before"
														}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
															className: "font-mono-tabular font-bold text-[#F8FAFC] mt-0.5",
															children: typeof likesResult.likesBefore === "number" ? likesResult.likesBefore.toLocaleString() : "—"
														})]
													}),
													/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
														className: "rounded-lg border border-[#00E5FF]/30 bg-[#080B16]/80 p-2.5",
														children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
															className: "text-[10px] text-[#00E5FF]",
															children: lang === "ar" ? "تمت الإضافة" : "Added"
														}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
															className: "font-mono-tabular font-bold text-[#00E5FF] mt-0.5",
															children: ["+", likesResult.likesAdded.toLocaleString()]
														})]
													}),
													/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
														className: "rounded-lg border border-emerald-400/30 bg-[#080B16]/80 p-2.5",
														children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
															className: "text-[10px] text-emerald-300",
															children: lang === "ar" ? "الإعجابات بعد" : "After"
														}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
															className: "font-mono-tabular font-bold text-emerald-300 mt-0.5",
															children: typeof likesResult.likesAfter === "number" ? likesResult.likesAfter.toLocaleString() : "—"
														})]
													})
												]
											})]
										})
									]
								}) : null
							}) : loading ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								"data-testid": "account-checker-skeleton",
								className: "rounded-xl border border-white/10 bg-[#080B16]/90 overflow-hidden animate-pulse",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "h-44 bg-[#0E1326] border-b border-white/10 p-6 flex items-end justify-between",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center gap-3",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "h-14 w-14 rounded-xl bg-white/10" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "space-y-2",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "h-3 w-36 rounded bg-white/10" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "h-5 w-48 rounded bg-white/15" })]
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "h-9 w-36 rounded-xl bg-white/10 hidden sm:block" })]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5",
									children: Array.from({ length: 6 }).map((_, idx) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "h-20 rounded-xl border border-white/5 bg-[#0E1326]" }, idx))
								})]
							}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "rounded-xl border border-white/10 bg-[#080B16]/70 p-6 text-xs sm:text-sm text-[#94A3B8] text-center",
								children: lang === "ar" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
									"أدخل معرف حساب Free Fire واضغط على",
									" ",
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
										className: "text-[#F8FAFC]",
										children: "فحص الحساب"
									}),
									" لجلب البيانات الحقيقية والصور مباشرة من",
									" ",
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
										className: "text-[#00E5FF]",
										children: isAdmin && activeProviderLabel ? activeProviderLabel : "خوادم اللعبة الرسمية"
									}),
									"."
								] }) : lang === "fr" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
									"Saisissez un UID Free Fire et cliquez sur",
									" ",
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
										className: "text-[#F8FAFC]",
										children: "Inspecter UID"
									}),
									" pour récupérer les données et visuels réels depuis",
									" ",
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
										className: "text-[#00E5FF]",
										children: isAdmin && activeProviderLabel ? activeProviderLabel : "les serveurs officiels"
									}),
									"."
								] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
									"Enter a Free Fire UID and click",
									" ",
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
										className: "text-[#F8FAFC]",
										children: "Inspect UID"
									}),
									" to fetch live account details and artwork from",
									" ",
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
										className: "text-[#00E5FF]",
										children: isAdmin && activeProviderLabel ? activeProviderLabel : "official game servers"
									}),
									"."
								] })
							})
						]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "lg:col-span-4 min-w-0 flex flex-col gap-6 pt-3 sm:pt-4",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "relative rounded-2xl overflow-hidden border border-white/10 bg-[#0E1326] min-h-[320px] lg:flex-1",
							children: [
								!charImgError ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "relative h-full w-full min-h-[320px] flex items-end justify-center bg-[#080B16] overflow-hidden",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
										src: "/assets/aistudio/ff-operative-card.webp",
										alt: "Free Fire Team Z 11 Artwork",
										width: 716,
										height: 728,
										loading: "lazy",
										decoding: "async",
										referrerPolicy: "no-referrer",
										onError: () => setCharImgError(true),
										className: "absolute inset-0 h-full w-full object-cover object-[center_18%] scale-[1.03]"
									})
								}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "h-full w-full bg-gradient-to-br from-[#0E1326] to-[#080B16] flex items-center justify-center p-6 text-center text-sm text-[#94A3B8]",
									children: "Free Fire Operative Profile"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "absolute inset-0 z-20 bg-gradient-to-t from-[#080B16] via-transparent to-transparent pointer-events-none" }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "absolute bottom-0 inset-x-0 z-30 p-5 flex items-center gap-3",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
										src: "/assets/freefire/ff_app_icon.webp",
										alt: "Garena Free Fire official icon",
										width: 44,
										height: 44,
										loading: "lazy",
										decoding: "async",
										className: "h-11 w-11 rounded-xl border border-[#00E5FF]/45 object-cover shrink-0 shadow-lg"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "min-w-0",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "text-xs text-[#E2E8F0] truncate",
											children: [isAdmin && activeProviderLabel ? `${activeProviderLabel.toUpperCase()} · ` : "KRYPTON · ", lang === "ar" ? "تحليل فوري مباشر" : lang === "fr" ? "DIAGNOSTIC EN TEMPS RÉEL" : "REAL-TIME DIAGNOSTICS"]
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "mt-0.5 text-base font-bold text-[#F8FAFC] truncate",
											children: lang === "ar" ? "فحص مباشر بالمعرّف بدون كلمة مرور" : lang === "fr" ? "Vérification UID en direct sans mot de passe" : "Live Keyless UID Verification"
										})]
									})]
								})
							]
						})
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					id: "ff-check-history",
					className: "mt-6 rounded-2xl krypton-surface p-5 sm:p-6 space-y-4",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2.5 min-w-0",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/12 text-[#00E5FF]",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(History, { className: "h-4 w-4" })
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "min-w-0",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center gap-2 flex-wrap",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
										className: "font-display text-sm sm:text-base font-bold text-[#F8FAFC]",
										children: lang === "ar" ? "سجل فحوصات Free Fire" : lang === "fr" ? "Historique des vérifications" : "Free Fire Check History"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "font-mono-tabular text-[11px] font-bold text-[#00E5FF] rounded-md border border-[#00E5FF]/30 bg-[#00E5FF]/10 px-1.5 py-0.5",
										children: recentChecks.length
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-[11px] text-[#94A3B8] truncate",
									children: lang === "ar" ? "اضغط على أي حساب لإعادة فحصه فوراً." : lang === "fr" ? "Cliquez sur un compte pour le revérifier instantanément." : "Click any saved account to re-check it instantly."
								})]
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap items-center gap-2",
							children: [recentChecks.length > 3 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "relative flex-1 sm:flex-none sm:w-52",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Search, { className: "pointer-events-none h-3.5 w-3.5 text-[#64748B] absolute top-1/2 -translate-y-1/2 start-3" }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "search",
										value: historySearch,
										onChange: (e) => setHistorySearch(e.target.value),
										placeholder: lang === "ar" ? "بحث بالـ UID أو الاسم..." : lang === "fr" ? "Filtrer UID ou pseudo..." : "Filter UID or nickname...",
										className: "w-full rounded-xl border border-white/10 bg-[#080B16] ps-8 pe-7 py-2 text-xs text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#00E5FF]/60 focus:outline-none"
									}),
									historySearch && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => setHistorySearch(""),
										"aria-label": "Clear filter",
										className: "absolute end-2 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#F8FAFC] cursor-pointer",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "h-3.5 w-3.5" })
									})
								]
							}), recentChecks.length > 0 && (confirmClearHistory ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "inline-flex items-center gap-1.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									onClick: handleClearHistory,
									className: "inline-flex items-center gap-1 rounded-xl border border-rose-500/50 bg-rose-500/15 px-3 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/25 cursor-pointer",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: lang === "ar" ? "تأكيد المسح" : lang === "fr" ? "Confirmer" : "Confirm" })]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => setConfirmClearHistory(false),
									className: "rounded-xl border border-white/10 bg-[#080B16] px-2.5 py-2 text-xs font-semibold text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer",
									children: lang === "ar" ? "إلغاء" : lang === "fr" ? "Annuler" : "Cancel"
								})]
							}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => setConfirmClearHistory(true),
								className: "inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-xs font-semibold text-[#94A3B8] hover:border-rose-400/50 hover:text-rose-300 transition-colors cursor-pointer shrink-0",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: lang === "ar" ? "مسح السجل" : lang === "fr" ? "Vider" : "Clear" })]
							}))]
						})]
					}), historyLoading && recentChecks.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "py-8 flex items-center justify-center gap-2 text-xs text-[#94A3B8]",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-4 w-4 animate-spin text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: lang === "ar" ? "جاري تحميل سجل الفحوصات..." : lang === "fr" ? "Chargement de l’historique..." : "Loading check history..." })]
					}) : filteredHistory.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3",
						children: filteredHistory.map((item) => {
							const normalizedItemRegion = String(item.region || "").toUpperCase();
							const resolvedRegion = activeRegions.includes(normalizedItemRegion) ? normalizedItemRegion : "AUTO";
							const formattedTime = formatHistoryTime(item.checkedAt);
							return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "group relative rounded-xl border border-white/10 bg-[#080B16]/85 p-3.5 flex flex-col justify-between gap-2.5 hover:border-[#00E5FF]/45 transition-colors min-w-0",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => handleRemoveHistoryItem(item.uid),
										"aria-label": lang === "ar" ? `حذف ${item.uid} من السجل` : `Remove ${item.uid} from history`,
										className: "absolute top-2.5 end-2.5 rounded-lg p-1 text-[#64748B] hover:bg-rose-500/15 hover:text-rose-300 transition-colors cursor-pointer",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "h-3.5 w-3.5" })
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										onClick: () => {
											setUid(item.uid);
											setRegion(resolvedRegion);
											runCheck(item.uid, resolvedRegion);
											document.getElementById("checker")?.scrollIntoView({
												behavior: "smooth",
												block: "start"
											});
										},
										className: "text-start space-y-1.5 min-w-0 pe-6 cursor-pointer",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											dir: "auto",
											className: "text-sm font-bold text-[#F8FAFC] group-hover:text-[#00E5FF] transition-colors truncate",
											children: item.nickname || item.uid
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex flex-wrap items-center gap-1.5 text-[11px] font-mono-tabular text-[#94A3B8]",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													dir: "ltr",
													children: item.uid
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													"aria-hidden": "true",
													children: "·"
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "text-[#CBD5E1]",
													children: resolvedRegion
												})
											]
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "pt-2 border-t border-white/10 flex items-center justify-between gap-2 text-[11px]",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "font-mono-tabular font-bold text-[#00E5FF] shrink-0",
											children: item.level > 0 ? `Lv.${item.level}` : lang === "ar" ? "غير متاح" : "N/A"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: "text-[#64748B] truncate inline-flex items-center gap-1",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Clock, { className: "h-3 w-3 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "truncate",
												children: formattedTime
											})]
										})]
									})
								]
							}, item.uid);
						})
					}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl border border-dashed border-white/10 bg-[#080B16]/50 px-4 py-8 text-center space-y-1.5",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(History, { className: "h-6 w-6 mx-auto text-[#64748B]" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-xs sm:text-sm font-semibold text-[#CBD5E1]",
								children: historySearch.trim() ? lang === "ar" ? "لا توجد نتائج مطابقة للبحث في السجل." : lang === "fr" ? "Aucun résultat correspondant dans l’historique." : "No matching checks in history." : lang === "ar" ? "لا توجد فحوصات محفوظة بعد." : lang === "fr" ? "Aucune vérification enregistrée pour le moment." : "No saved checks yet."
							}),
							!historySearch.trim() && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-[11px] text-[#64748B]",
								children: lang === "ar" ? "سيُحفظ كل حساب Free Fire تفحصه تلقائياً هنا لسهولة الرجوع إليه." : lang === "fr" ? "Chaque compte Free Fire vérifié sera automatiquement sauvegardé ici." : "Every Free Fire account you inspect will automatically appear here for quick access."
							})
						]
					})]
				})
			]
		})
	});
}
export { AccountCheckerSection };
