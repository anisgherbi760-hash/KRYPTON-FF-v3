import { r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import { V as RefreshCw, _n as require_react, i as X } from "./vendor-icons-BDpXabJv.js";
import { b as PWAInstallButton, t as __vitePreload, x as usePWAInstall } from "./index-Dlnp3fb6.js";
import { t as require_jsx_runtime } from "./vendor-react-D7WaWjj5.js";
// ../../@vite-plugin-pwa/virtual:pwa-register
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var autoUpdateMode = "true";
var selfDestroying = "false";
var auto = autoUpdateMode === "true";
var autoDestroy = selfDestroying === "true";
function registerSW(options = {}) {
	const { immediate = false, onNeedReload, onNeedRefresh, onOfflineReady, onRegistered, onRegisteredSW, onRegisterError } = options;
	let wb;
	let registerPromise;
	let sendSkipWaitingMessage;
	const updateServiceWorker = async (_reloadPage = true) => {
		await registerPromise;
		if (!auto) sendSkipWaitingMessage?.();
	};
	async function register() {
		if ("serviceWorker" in navigator) {
			wb = await __vitePreload(async () => {
				const { Workbox } = await import("./workbox-window.prod.es5-CzJxx9q2.js");
				return { Workbox };
			}, []).then(({ Workbox }) => {
				return new Workbox("/sw.js", {
					scope: "/",
					type: "classic"
				});
			}).catch((e) => {
				onRegisterError?.(e);
			});
			if (!wb) return;
			sendSkipWaitingMessage = () => {
				wb?.messageSkipWaiting();
			};
			if (!autoDestroy) {
				if (auto) {
					wb.addEventListener("activated", (event) => {
						if (event.isUpdate || event.isExternal) {
							if (onNeedReload) onNeedReload();
							else window.location.reload();
						}
					});
					wb.addEventListener("installed", (event) => {
						if (!event.isUpdate) onOfflineReady?.();
					});
				} else {
					let onNeedRefreshCalled = false;
					const showSkipWaitingPrompt = () => {
						onNeedRefreshCalled = true;
						wb?.addEventListener("controlling", (event) => {
							if (event.isUpdate) {
								if (onNeedReload) onNeedReload();
								else window.location.reload();
							}
						});
						onNeedRefresh?.();
					};
					wb.addEventListener("installed", (event) => {
						if (typeof event.isUpdate === "undefined") {
							if (typeof event.isExternal !== "undefined") {
								if (event.isExternal) showSkipWaitingPrompt();
								else !onNeedRefreshCalled && onOfflineReady?.();
							} else !onNeedRefreshCalled && onOfflineReady?.();
						} else if (!event.isUpdate) onOfflineReady?.();
					});
					wb.addEventListener("waiting", showSkipWaitingPrompt);
				}
			}
			wb.register({ immediate }).then((r) => {
				if (onRegisteredSW) onRegisteredSW("/sw.js", r);
				else onRegistered?.(r);
			}).catch((e) => {
				onRegisterError?.(e);
			});
		}
	}
	registerPromise = register();
	return updateServiceWorker;
}
// src/components/PwaManager.tsx
var import_jsx_runtime = require_jsx_runtime();
function PwaManager(_props = {}) {
	const [updating, setUpdating] = (0, import_react.useState)(false);
	const [needRefresh, setNeedRefresh] = (0, import_react.useState)(false);
	const registrationRef = (0, import_react.useRef)(null);
	const updateSwRef = (0, import_react.useRef)(null);
	(0, import_react.useEffect)(() => {
		if (typeof window === "undefined") return;
		let cancelled = false;
		let idleId = 0;
		let timerId = 0;
		const startRegistration = () => {
			if (cancelled) return;
			try {
				updateSwRef.current = registerSW({
					immediate: false,
					onNeedRefresh() {
						if (!cancelled) setNeedRefresh(true);
					},
					onRegisteredSW(_swUrl, registration) {
						if (registration && !cancelled) registrationRef.current = registration;
					},
					onRegisterError() {}
				});
			} catch {}
		};
		const scheduleIdle = () => {
			const win = window;
			if (typeof win.requestIdleCallback === "function") idleId = win.requestIdleCallback(startRegistration, { timeout: 4500 });
			else timerId = window.setTimeout(startRegistration, 3200);
		};
		if (document.readyState === "complete") scheduleIdle();
		else window.addEventListener("load", scheduleIdle, { once: true });
		return () => {
			cancelled = true;
			window.removeEventListener("load", scheduleIdle);
			const win = window;
			if (idleId && typeof win.cancelIdleCallback === "function") win.cancelIdleCallback(idleId);
			if (timerId) window.clearTimeout(timerId);
		};
	}, []);
	(0, import_react.useEffect)(() => {}, []);
	(0, import_react.useEffect)(() => {
		const checkForUpdate = () => {
			registrationRef.current?.update().catch(() => {});
		};
		const intervalId = window.setInterval(checkForUpdate, 18e5);
		const onVisibility = () => {
			if (document.visibilityState === "visible") checkForUpdate();
		};
		document.addEventListener("visibilitychange", onVisibility);
		return () => {
			window.clearInterval(intervalId);
			document.removeEventListener("visibilitychange", onVisibility);
		};
	}, []);
	const handleUpdateNow = async () => {
		if (updating) return;
		setUpdating(true);
		try {
			await updateSwRef.current?.(true);
		} finally {
			setUpdating(false);
		}
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_jsx_runtime.Fragment, { children: needRefresh && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		dir: "rtl",
		role: "status",
		"aria-live": "polite",
		className: "fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-3 right-3 sm:left-auto sm:right-5 sm:max-w-sm z-50 rounded-2xl border border-[#00E5FF]/45 bg-[#0E1326]/95 backdrop-blur-md p-4 shadow-2xl shadow-black/60",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "flex items-start justify-between gap-3",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "space-y-1 text-right min-w-0",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center gap-2 text-xs font-bold text-[#00E5FF]",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: "h-3.5 w-3.5 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "تحديث جديد متاح — KRYPTON FF" })]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "text-[11px] leading-relaxed text-[#CBD5E1]",
					children: "يتوفر إصدار أحدث من التطبيق. حدّث الآن دون فقدان جلسة حسابك."
				})]
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				type: "button",
				onClick: () => setNeedRefresh(false),
				"aria-label": "إغلاق إشعار التحديث",
				className: "rounded-lg p-1.5 min-h-[36px] min-w-[36px] flex items-center justify-center shrink-0 text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "h-4 w-4" })
			})]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "mt-3 flex items-center gap-2",
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
				type: "button",
				disabled: updating,
				onClick: () => void handleUpdateNow(),
				className: "flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#00E5FF] px-3 py-2 text-xs font-bold text-[#080B16] hover:bg-[#38EEFF] disabled:opacity-60 transition-colors cursor-pointer",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: `h-3.5 w-3.5 ${updating ? "animate-spin" : ""}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: updating ? "جارٍ التحديث..." : "تحديث التطبيق الآن" })]
			})
		})]
	}) });
}
export { PWAInstallButton, PwaManager, usePWAInstall };
