import { t as require_jsx_runtime } from "./vendor-react-D7WaWjj5.js";
// src/components/BannedScreen.tsx
var import_jsx_runtime = require_jsx_runtime();
function BannedScreen({ onLogout }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		role: "alert",
		"aria-live": "assertive",
		dir: "ltr",
		className: "fixed inset-0 z-[9999] flex min-h-dvh w-full flex-col items-center justify-center bg-[#000000] px-6 select-none",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "krypton-hero-enter flex flex-col items-center gap-3 text-center",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
				className: "font-display text-[clamp(2.3rem,8.5vw,5rem)] font-black tracking-[0.08em] text-[#EF4444] leading-tight",
				children: "YOU ARE BANNED"
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "text-xs sm:text-sm font-medium tracking-wide text-[#EF4444]/75",
				children: "This account has been suspended for repeated VPN/Proxy violations."
			})]
		}), onLogout && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
			type: "button",
			onClick: onLogout,
			className: "fixed bottom-6 text-xs font-medium text-neutral-600 hover:text-neutral-300 transition-colors cursor-pointer",
			children: "Sign out"
		})]
	});
}
export { BannedScreen };
