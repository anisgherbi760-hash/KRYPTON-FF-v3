import { r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import { _n as require_react, j as ShieldCheck, mn as ArrowLeft, pn as ArrowRight } from "./vendor-icons-BDpXabJv.js";
import { w as useI18n } from "./index-Dlnp3fb6.js";
import { t as require_jsx_runtime } from "./vendor-react-D7WaWjj5.js";
// src/components/GameSelectionSection.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
function GameSelectionSection({ publicConfig, onSelectFreeFire, onSelectPubg }) {
	const { lang } = useI18n();
	const DirectionArrow = lang === "ar" ? ArrowLeft : ArrowRight;
	const [ffBgError, setFfBgError] = (0, import_react.useState)(false);
	const [ffBgLoaded, setFfBgLoaded] = (0, import_react.useState)(false);
	const [ffCharError, setFfCharError] = (0, import_react.useState)(false);
	const [ffCharLoaded, setFfCharLoaded] = (0, import_react.useState)(false);
	const [pubgBgError, setPubgBgError] = (0, import_react.useState)(false);
	const [pubgBgLoaded, setPubgBgLoaded] = (0, import_react.useState)(false);
	const heading = lang === "ar" ? "اختر لعبتك — خدمات مستقلة لكل لعبة" : lang === "fr" ? "Choisissez votre jeu — Services dédiés" : "SELECT YOUR GAME — INDEPENDENT TOOLS";
	const ffDisabled = publicConfig?.freeFireEnabled === false;
	const pubgDisabled = publicConfig?.pubgEnabled === false;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("section", {
		className: "relative z-10 py-6 sm:py-8",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "mx-auto max-w-7xl px-4 sm:px-6",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mb-5 flex flex-col md:flex-row md:items-end justify-between gap-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "text-xs font-semibold uppercase tracking-wider text-[#00E5FF]",
					children: lang === "ar" ? "بوابة الألعاب · KRYPTON" : lang === "fr" ? "HUB MULTI-JEUX · KRYPTON" : "GAME SELECTION HUB · KRYPTON"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
					className: "mt-1 font-display text-xl sm:text-3xl font-bold text-[#F8FAFC] text-balance",
					children: heading
				})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "max-w-xl text-xs sm:text-sm text-[#94A3B8] leading-relaxed",
					children: lang === "ar" ? "نظامان منفصلان تماماً: فحص حسابات Free Fire من جهة، وفحص حسابات PUBG Mobile من جهة أخرى عبر مزوّد خارجي." : lang === "fr" ? "Deux systèmes totalement séparés : vérificateur Free Fire d’un côté et PUBG Mobile de l’autre via un fournisseur externe." : "Two isolated checkers: Free Fire account lookup & PUBG Mobile lookup powered by external providers."
				})]
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", {
					className: "group relative overflow-hidden rounded-2xl border border-[#00E5FF]/30 bg-[#0E1326] flex flex-col justify-between min-h-[290px] sm:min-h-[320px] transition-all hover:border-[#00E5FF]/80 hover:shadow-[0_18px_48px_-16px_rgba(0,229,255,0.35)]",
					children: [
						!ffBgError && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
							src: "/assets/freefire/ff_event_1.webp",
							width: 1280,
							height: 720,
							alt: "Free Fire battleground visual",
							loading: "lazy",
							decoding: "async",
							referrerPolicy: "no-referrer",
							onLoad: () => setFfBgLoaded(true),
							onError: () => setFfBgError(true),
							className: `pointer-events-none absolute inset-0 h-full w-full object-cover object-center transition-[opacity,transform] duration-500 group-hover:scale-105 ${ffBgLoaded ? "opacity-45" : "opacity-0"}`
						}),
						!ffCharError && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
							src: "/assets/freefire/ff_char_1.webp",
							width: 220,
							height: 394,
							alt: "Free Fire character artwork",
							loading: "lazy",
							decoding: "async",
							referrerPolicy: "no-referrer",
							onLoad: () => setFfCharLoaded(true),
							onError: () => setFfCharError(true),
							className: `pointer-events-none absolute bottom-0 ltr:right-2 rtl:left-2 h-44 sm:h-52 w-auto object-contain transition-[opacity,transform] duration-500 group-hover:scale-105 ${ffCharLoaded ? "opacity-50 sm:opacity-80" : "opacity-0"}`
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "absolute inset-0 bg-gradient-to-t from-[#080B16] via-[#080B16]/78 to-[#9333EA]/18" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "relative z-10 p-5 sm:p-7 flex flex-col justify-between flex-1 gap-5",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-start justify-between gap-3",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "inline-flex items-center gap-2 rounded-lg border border-[#00E5FF]/40 bg-[#00E5FF]/12 px-2.5 py-1 text-xs font-bold text-[#00E5FF]",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
											src: "/assets/freefire/ff_app_icon.webp",
											alt: "Free Fire icon",
											width: 20,
											height: 20,
											loading: "lazy",
											decoding: "async",
											className: "h-5 w-5 rounded object-cover shrink-0"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "FREE FIRE" })]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[11px] font-mono-tabular text-[#94A3B8]",
										children: publicConfig?.freeFireApiConfigured ? lang === "ar" ? "متصل · API نشط" : "API ONLINE" : lang === "ar" ? "في وضع الاستعداد" : "STANDBY"
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "max-w-md space-y-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
										className: "font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#F8FAFC]",
										children: "FREE FIRE"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: "text-xs sm:text-sm text-[#CBD5E1] leading-relaxed",
										children: lang === "ar" ? "فحص حساب Free Fire عبر UID، عرض المستوى والرتبة والنقابة وإنشاء بطاقة KRYPTON DNA الاحترافية." : lang === "fr" ? "Vérifiez votre compte Free Fire par UID (niveau, rang, guilde) et créez votre carte KRYPTON DNA." : "Inspect Free Fire player profiles by UID, check rank & guild stats, and generate your KRYPTON DNA card."
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/10",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "inline-flex items-center gap-1.5 text-[11px] text-[#94A3B8]",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, { className: "h-3.5 w-3.5 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: ffDisabled ? lang === "ar" ? "متوقف مؤقتاً من الإدارة" : "Temporarily Disabled" : lang === "ar" ? "مسار مستقل لـ Free Fire" : lang === "fr" ? "Système Free Fire dédié" : "Dedicated Free Fire Engine" })]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										onClick: onSelectFreeFire,
										className: "krypton-btn-neon inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 min-h-[44px] text-xs sm:text-sm font-bold cursor-pointer",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: lang === "ar" ? "فتح فاحص Free Fire" : lang === "fr" ? "Ouvrir Free Fire" : "OPEN FREE FIRE" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(DirectionArrow, { className: "h-4 w-4 shrink-0" })]
									})]
								})
							]
						})
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", {
					className: "group relative overflow-hidden rounded-2xl border border-[#9333EA]/35 bg-[#0E1326] flex flex-col justify-between min-h-[290px] sm:min-h-[320px] transition-all hover:border-[#FF3D9A]/70 hover:shadow-[0_18px_48px_-16px_rgba(147,51,234,0.40)]",
					children: [
						!pubgBgError && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
							src: "/assets/pubg/pubg_official_1.webp",
							width: 1280,
							height: 720,
							alt: "PUBG Mobile artwork",
							loading: "lazy",
							decoding: "async",
							referrerPolicy: "no-referrer",
							onLoad: () => setPubgBgLoaded(true),
							onError: () => setPubgBgError(true),
							className: `pointer-events-none absolute inset-0 h-full w-full object-cover object-center transition-[opacity,transform] duration-500 group-hover:scale-105 ${pubgBgLoaded ? "opacity-45" : "opacity-0"}`
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "absolute inset-0 bg-gradient-to-t from-[#080B16] via-[#080B16]/75 to-[#2563EB]/18" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "relative z-10 p-5 sm:p-7 flex flex-col justify-between flex-1 gap-5",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-start justify-between gap-3",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "inline-flex items-center gap-2 rounded-lg border border-[#9333EA]/45 bg-[#9333EA]/20 px-2.5 py-1 text-xs font-bold text-[#E9D5FF]",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
											src: "/assets/pubg/pubg_app_icon.webp",
											alt: "PUBG Mobile icon",
											width: 20,
											height: 20,
											loading: "lazy",
											decoding: "async",
											className: "h-5 w-5 rounded object-cover shrink-0"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "PUBG MOBILE" })]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-[11px] font-mono-tabular text-[#94A3B8]",
										children: publicConfig?.pubgApiConfigured ? lang === "ar" ? "متصل · API نشط" : "API ONLINE" : lang === "ar" ? "في وضع الاستعداد" : "STANDBY"
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "max-w-md space-y-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
										className: "font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#F8FAFC]",
										children: "PUBG MOBILE"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: "text-xs sm:text-sm text-[#CBD5E1] leading-relaxed",
										children: lang === "ar" ? "صفحة مستقلة لفحص حسابات PUBG Mobile عبر Player ID وعرض الرتبة والكلان والإحصائيات من المزوّد الخارجي." : lang === "fr" ? "Page dédiée pour inspecter les comptes PUBG Mobile par Player ID : rang, clan et statistiques." : "Dedicated checker for PUBG Mobile Player IDs displaying rank, clan info, and provider statistics."
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/10",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "inline-flex items-center gap-1.5 text-[11px] text-[#94A3B8]",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, { className: "h-3.5 w-3.5 text-[#C084FC]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: pubgDisabled ? lang === "ar" ? "متوقف مؤقتاً من الإدارة" : "Temporarily Disabled" : lang === "ar" ? "نظام API مستقل لـ PUBG" : lang === "fr" ? "API PUBG indépendante" : "Independent PUBG API" })]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										onClick: onSelectPubg,
										className: "inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#FF3D9A] px-5 py-2.5 min-h-[44px] text-xs sm:text-sm font-bold text-[#F8FAFC] hover:brightness-110 transition-all shadow-[0_10px_24px_-8px_rgba(255,61,154,0.45)] cursor-pointer",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: lang === "ar" ? "فحص حساب PUBG Mobile" : lang === "fr" ? "Ouvrir PUBG Mobile" : "CHECK PUBG ACCOUNT" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(DirectionArrow, { className: "h-4 w-4 shrink-0" })]
									})]
								})
							]
						})
					]
				})]
			})]
		})
	});
}
export { GameSelectionSection };
