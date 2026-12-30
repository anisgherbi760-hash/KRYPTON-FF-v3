import { r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import { M as ShieldAlert, V as RefreshCw, _n as require_react, lt as LoaderCircle, o as Wifi, qt as CircleCheck } from "./vendor-icons-BDpXabJv.js";
import { t as require_jsx_runtime } from "./vendor-react-D7WaWjj5.js";
// src/components/VpnBlockedScreen.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
function VpnBlockedScreen({ reason = "VPN", detail, ipMasked, vpnStrike, onRetry }) {
	const [checking, setChecking] = (0, import_react.useState)(false);
	const [stillBlockedMsg, setStillBlockedMsg] = (0, import_react.useState)(null);
	const handleRetry = async () => {
		if (checking) return;
		setChecking(true);
		setStillBlockedMsg(null);
		try {
			if (!await onRetry()) setStillBlockedMsg("لا يزال اتصال VPN أو Proxy مفعلاً. يرجى إيقافه بالكامل ثم إعادة المحاولة.");
		} catch {
			setStillBlockedMsg("تعذّر التحقق من الاتصال حالياً. تأكد من الإنترنت ثم حاول مجدداً.");
		} finally {
			setChecking(false);
		}
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		role: "alert",
		dir: "rtl",
		className: "min-h-dvh w-full flex items-center justify-center p-4 sm:p-6 bg-[#080B16] text-[#F8FAFC] relative overflow-hidden",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			"aria-hidden": "true",
			className: "pointer-events-none fixed inset-0",
			style: { background: "radial-gradient(ellipse at 18% 18%, rgba(147,51,234,0.32), transparent 52%), radial-gradient(ellipse at 82% 20%, rgba(0,229,255,0.24), transparent 50%), radial-gradient(ellipse at 70% 85%, rgba(255,61,154,0.20), transparent 48%), #080B16" }
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("main", {
			className: "relative z-10 w-full max-w-[560px] rounded-3xl p-6 sm:p-9 text-center bg-gradient-to-br from-[#0E1326]/95 to-[#080B16]/98 border border-[#FF3D9A]/40 shadow-[0_24px_64px_-18px_rgba(0,0,0,0.9),0_0_42px_-14px_rgba(147,51,234,0.48),0_0_30px_-16px_rgba(0,229,255,0.38)] krypton-hero-enter",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					"aria-hidden": "true",
					className: "relative mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-[22px] bg-gradient-to-br from-[#FF3D9A]/20 to-[#9333EA]/28 border border-[#FF3D9A]/60 shadow-[0_0_28px_rgba(255,61,154,0.38)]",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldAlert, {
						className: "h-10 w-10 text-[#FF3D9A]",
						strokeWidth: 2.1
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "absolute -bottom-1.5 -start-1.5 flex h-7 w-7 items-center justify-center rounded-full border border-[#00E5FF]/50 bg-[#080B16] text-[#00E5FF]",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Wifi, { className: "h-3.5 w-3.5" })
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "mb-2 text-[11px] font-extrabold tracking-[0.22em] uppercase text-[#00E5FF]",
					children: "KRYPTON FF SECURITY SHIELD"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
					className: "font-display text-[clamp(1.65rem,5.5vw,2.35rem)] font-black tracking-tight bg-gradient-to-r from-[#FF3D9A] via-[#9333EA] to-[#00E5FF] bg-clip-text text-transparent mb-2.5",
					children: "تم إيقاف الوصول مؤقتاً"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "text-sm sm:text-base font-bold text-[#F8FAFC] leading-relaxed mb-1.5",
					children: "تم رصد اتصال VPN أو Proxy أو Tor نشط على شبكتك."
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					dir: "ltr",
					className: "text-xs sm:text-sm text-[#94A3B8] leading-relaxed mb-5",
					children: "Please disable your VPN, Proxy, or Tor connection to continue using KRYPTON FF."
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					dir: "ltr",
					className: "flex flex-wrap items-center justify-center gap-2 mb-5 font-mono-tabular text-[11px]",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "px-3 py-1.5 rounded-xl bg-[#080B16]/90 border border-[#FF3D9A]/45 text-[#FF3D9A] font-semibold",
							children: reason
						}),
						ipMasked && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: "px-3 py-1.5 rounded-xl bg-[#080B16]/90 border border-[#00E5FF]/35 text-[#00E5FF]",
							children: ["IP: ", ipMasked]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "px-3 py-1.5 rounded-xl bg-[#080B16]/90 border border-white/15 text-[#CBD5E1]",
							children: "HTTP 403"
						})
					]
				}),
				detail && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					dir: "ltr",
					className: "text-xs text-[#94A3B8] mb-5 break-words",
					children: detail
				}),
				vpnStrike && vpnStrike.strikes > 0 && !vpnStrike.banned && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					role: "status",
					className: `mb-5 rounded-2xl border p-3.5 text-xs font-bold leading-relaxed ${vpnStrike.warning ? "border-red-500/55 bg-red-500/15 text-red-200" : "border-amber-400/45 bg-amber-500/12 text-amber-200"}`,
					children: vpnStrike.warning ? `تحذير أمني أخير: تم تسجيل المحاولة رقم ${vpnStrike.strikes} من ${vpnStrike.maxStrikes}. المحاولة القادمة ستؤدي إلى حظر حسابك تلقائياً.` : `تم تسجيل هذه المحاولة على حسابك (${vpnStrike.strikes} من ${vpnStrike.maxStrikes}). يرجى إيقاف VPN لتفادي الحظر التلقائي.`
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mb-6 rounded-2xl border border-white/10 bg-[#080B16]/80 p-4 text-start space-y-2.5",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "text-xs font-bold text-[#00E5FF]",
						children: "خطوات سريعة لاستعادة الدخول:"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("ul", {
						className: "space-y-1.5 text-xs text-[#CBD5E1]",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
								className: "flex items-start gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-3.5 w-3.5 text-[#00FF87] shrink-0 mt-0.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "أوقف تطبيق VPN أو إضافة Proxy داخل المتصفح." })]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
								className: "flex items-start gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-3.5 w-3.5 text-[#00FF87] shrink-0 mt-0.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "تحقق من إيقاف ميزة DNS الخاص أو إخفاء العنوان مؤقتاً إن كانت مفعّلة." })]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
								className: "flex items-start gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-3.5 w-3.5 text-[#00FF87] shrink-0 mt-0.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "اضغط على «إعادة المحاولة» أدناه لإعادة التحقق من الاتصال مباشرة من الخادم." })]
							})
						]
					})]
				}),
				stillBlockedMsg && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					role: "status",
					"aria-live": "polite",
					className: "mb-4 rounded-xl border border-[#FF3D9A]/40 bg-[#FF3D9A]/10 px-3.5 py-2.5 text-xs font-semibold text-[#FF9AC7]",
					children: stillBlockedMsg
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					disabled: checking,
					onClick: () => void handleRetry(),
					className: "inline-flex w-full max-w-[320px] min-h-[50px] items-center justify-center gap-2.5 rounded-2xl px-7 text-sm font-extrabold text-[#080B16] bg-gradient-to-r from-[#00FF87] via-[#00E5FF] to-[#2563EB] shadow-[0_12px_28px_-8px_rgba(0,229,255,0.55)] hover:brightness-105 active:scale-[0.98] transition-all disabled:opacity-70 disabled:cursor-wait cursor-pointer",
					children: [checking ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-4 w-4 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: "h-4 w-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: checking ? "جاري إعادة التحقق..." : "إعادة المحاولة · Retry" })]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "mt-4 text-[11px] text-[#64748B]",
					children: "يتم التحقق من الاتصال على الخادم مباشرة لضمان حماية المنصة."
				})
			]
		})]
	});
}
export { VpnBlockedScreen };
