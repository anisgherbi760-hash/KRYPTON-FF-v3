import { r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import { D as Sparkles, Pt as Download, _n as require_react, i as X } from "./vendor-icons-BDpXabJv.js";
import { t as require_jsx_runtime } from "./vendor-react-D7WaWjj5.js";
// src/components/PwaInstallBanner.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
function PwaInstallBanner() {
	const [deferredPrompt, setDeferredPrompt] = (0, import_react.useState)(null);
	const [showBanner, setShowBanner] = (0, import_react.useState)(false);
	const [isIOS, setIsIOS] = (0, import_react.useState)(false);
	const [installing, setInstalling] = (0, import_react.useState)(false);
	(0, import_react.useEffect)(() => {
		if (typeof window === "undefined") return;
		if (window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true) return;
		try {
			if (window.localStorage.getItem("krypton_pwa_dismissed") === "1") return;
		} catch {}
		const ua = window.navigator.userAgent.toLowerCase();
		const ios = /iphone|ipad|ipod/.test(ua);
		setIsIOS(ios);
		if (ios) {
			const timer = setTimeout(() => {
				setShowBanner(true);
			}, 3e3);
			return () => clearTimeout(timer);
		}
		const handleBeforeInstallPrompt = (e) => {
			e.preventDefault();
			setDeferredPrompt(e);
			setShowBanner(true);
		};
		window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
		return () => {
			window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
		};
	}, []);
	const handleInstallClick = async () => {
		if (!deferredPrompt) return;
		setInstalling(true);
		try {
			await deferredPrompt.prompt();
			if ((await deferredPrompt.userChoice).outcome === "accepted") setShowBanner(false);
		} catch {} finally {
			setInstalling(false);
			setDeferredPrompt(null);
		}
	};
	const handleDismiss = () => {
		setShowBanner(false);
		try {
			window.localStorage.setItem("krypton_pwa_dismissed", "1");
		} catch {}
	};
	if (!showBanner) return null;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		role: "region",
		"aria-label": "PWA Installation",
		className: "relative z-40 border-b border-[#D4AF37]/30 bg-gradient-to-r from-[#171717] via-[#1F1F1F] to-[#171717] px-3 sm:px-4 py-2.5 text-xs text-[#F8FAFC] shadow-lg",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "mx-auto max-w-7xl flex flex-wrap items-center justify-between gap-2 sm:gap-3",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex items-center gap-2.5 min-w-0 flex-1",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "rounded-lg bg-[#D4AF37]/20 border border-[#D4AF37]/40 p-1.5 text-[#D4AF37] shrink-0",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sparkles, { className: "h-4 w-4" })
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "min-w-0",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "font-display font-bold text-[#D4AF37]",
						children: "KRYPTON FF App"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "text-[#94A3B8] ms-2 break-words",
						children: isIOS ? "Install on iOS: Tap Share (📤) then \"Add to Home Screen\"." : "Install KRYPTON FF for instant access & UID checker."
					})]
				})]
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex items-center gap-2 shrink-0",
				children: [!isIOS && deferredPrompt && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					disabled: installing,
					onClick: () => void handleInstallClick(),
					className: "min-h-[38px] rounded-lg bg-[#D4AF37] px-3.5 py-1.5 font-bold text-[#171717] hover:bg-[#E5C158] disabled:opacity-60 flex items-center gap-1.5 cursor-pointer shadow-sm",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Download, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: installing ? "Installing..." : "Install App" })]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					"aria-label": "Dismiss",
					onClick: handleDismiss,
					className: "min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg p-1 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/5 cursor-pointer shrink-0",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "h-4 w-4" })
				})]
			})]
		})
	});
}
export { PwaInstallBanner };
