import { r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import { M as ShieldAlert, _n as require_react, i as X } from "./vendor-icons-BDpXabJv.js";
import { w as useI18n } from "./index-Dlnp3fb6.js";
import { t as require_jsx_runtime } from "./vendor-react-D7WaWjj5.js";
// src/components/FeatureUnavailableModal.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
var FeatureUnavailableModal = ({ open, title, message, featureLabel, onClose }) => {
	const { lang, dir } = useI18n();
	(0, import_react.useEffect)(() => {
		if (!open) return;
		const handleKey = (e) => {
			if (e.key === "Escape") onClose();
		};
		window.addEventListener("keydown", handleKey);
		return () => window.removeEventListener("keydown", handleKey);
	}, [open, onClose]);
	if (!open) return null;
	const fallbackTitle = lang === "fr" ? "Indisponible pour le moment" : lang === "en" ? "Currently Unavailable" : "غير متوفر حالياً";
	const fallbackMessage = lang === "fr" ? "Ce service est actuellement indisponible. Veuillez réessayer plus tard." : lang === "en" ? "This service is currently unavailable. Please try again later." : "هذه الخدمة غير متوفرة حالياً، يرجى المحاولة لاحقاً.";
	const closeLabel = lang === "fr" ? "Fermer" : lang === "en" ? "Close" : "إغلاق";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "fixed inset-0 z-[120] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md animate-in fade-in duration-200",
		dir,
		role: "alertdialog",
		"aria-modal": "true",
		"aria-labelledby": "feature-unavailable-title",
		"aria-describedby": "feature-unavailable-desc",
		onClick: onClose,
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "relative w-full max-w-md overflow-hidden rounded-3xl border border-red-500/40 bg-gradient-to-b from-[#1a0b0e] via-[#12080a] to-[#0b0709] p-6 sm:p-8 text-center shadow-[0_0_60px_rgba(239,68,68,0.28)] animate-in zoom-in-95 duration-200",
			onClick: (e) => e.stopPropagation(),
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					"aria-hidden": "true",
					className: "pointer-events-none absolute -top-20 left-1/2 h-40 w-64 -translate-x-1/2 rounded-full bg-red-600/25 blur-3xl"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					onClick: onClose,
					"aria-label": closeLabel,
					className: "absolute top-4 end-4 flex h-9 w-9 items-center justify-center rounded-xl border border-red-500/25 bg-red-500/10 text-red-200/80 transition hover:border-red-400/60 hover:bg-red-500/20 hover:text-white cursor-pointer",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "h-4 w-4" })
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "relative mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-2xl border border-red-500/40 bg-red-500/15 shadow-[0_0_32px_rgba(239,68,68,0.35)]",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "absolute inset-0 animate-ping rounded-2xl bg-red-500/15" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldAlert, {
						className: "relative h-10 w-10 text-red-400",
						strokeWidth: 2
					})]
				}),
				featureLabel && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mb-3 inline-flex items-center gap-1.5 rounded-full border border-red-500/30 bg-red-500/10 px-3 py-1 text-xs font-bold text-red-300",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "h-1.5 w-1.5 rounded-full bg-red-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: featureLabel })]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
					id: "feature-unavailable-title",
					className: "mb-3 text-xl sm:text-2xl font-black tracking-tight text-white",
					children: title || fallbackTitle
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					id: "feature-unavailable-desc",
					className: "mb-7 text-sm sm:text-base leading-relaxed text-red-100/80 whitespace-pre-line break-words",
					children: message || fallbackMessage
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					onClick: onClose,
					className: "w-full rounded-xl border border-red-400/50 bg-gradient-to-l from-red-600 to-rose-600 px-6 py-3 text-sm font-black text-white shadow-lg shadow-red-900/40 transition hover:from-red-500 hover:to-rose-500 active:scale-[0.99] cursor-pointer",
					children: closeLabel
				})
			]
		})
	});
};
export { FeatureUnavailableModal };
