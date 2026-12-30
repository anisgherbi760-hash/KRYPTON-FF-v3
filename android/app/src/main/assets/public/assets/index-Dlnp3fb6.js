const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/AdminDashboardPage--DLZLwRm.js","assets/rolldown-runtime-nwr4M8im.js","assets/vendor-icons-BDpXabJv.js","assets/krypton-DGECFAm1.js","assets/vendor-react-D7WaWjj5.js","assets/AccountSettingsPage-BeDlq94c.js","assets/PubgAccountCheckerPage-CW2_Nkri.js","assets/AccountCheckProgressBar-CYP3yh8y.js","assets/KryptonStudioPage-D9oDMPs2.js","assets/ComplaintsSection-DEgNvsLD.js","assets/KryptonDnaCardModal-BADhgqnC.js","assets/AuthModal-C3siJS9f.js","assets/vendor-firebase-DNEzlNPc.js","assets/AccountCheckerSection-Bz6ACpPq.js","assets/KryptonAiChat-uLpjBkWX.js","assets/GameSelectionSection-D8hT6wHd.js","assets/FeaturesAndFaqSection-C1mGEcjy.js","assets/BannedScreen-CrtqSKMf.js","assets/VpnBlockedScreen-B0TbESnx.js","assets/FeatureUnavailableModal-kUj6UB7j.js","assets/PwaInstallBanner-B-PzgO7H.js","assets/PwaManager-BNkNs-Hh.js"])))=>i.map(i=>d[i]);
import { n as __exportAll, r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import { n as require_client, t as require_jsx_runtime } from "./vendor-react-D7WaWjj5.js";
import { $t as Check, D as Sparkles, Ft as Dna, G as Play, L as Search, N as Share, O as Smartphone, Pt as Download, Qt as ChevronDown, Rt as Crosshair, V as RefreshCw, Z as Palette, _n as require_react, cn as Bell, dt as LayoutDashboard, i as X, j as ShieldCheck, lt as LoaderCircle, nt as Menu, qt as CircleCheck, s as WifiOff, u as User, v as TriangleAlert } from "./vendor-icons-BDpXabJv.js";
import { A as getApps, D as isWindowSupported, E as getToken, O as onMessage, T as getMessagingInWindow, a as getFirestore, g as sendEmailVerification, i as Ye, j as initializeApp, k as getApp, n as setDoc, o as initializeFirestore, p as getAuth, r as updateDoc, s as serverTimestamp, t as getDoc, w as deleteToken } from "./vendor-firebase-DNEzlNPc.js";
// \0vite/modulepreload-polyfill.js
(function polyfill() {
	const relList = document.createElement("link").relList;
	if (relList && relList.supports && relList.supports("modulepreload")) return;
	for (const link of document.querySelectorAll("link[rel=\"modulepreload\"]")) processPreload(link);
	new MutationObserver((mutations) => {
		for (const mutation of mutations) {
			if (mutation.type !== "childList") continue;
			for (const node of mutation.addedNodes) if (node.tagName === "LINK" && node.rel === "modulepreload") processPreload(node);
		}
	}).observe(document, {
		childList: true,
		subtree: true
	});
	function getFetchOpts(link) {
		const fetchOpts = {};
		if (link.integrity) fetchOpts.integrity = link.integrity;
		if (link.referrerPolicy) fetchOpts.referrerPolicy = link.referrerPolicy;
		if (link.crossOrigin === "use-credentials") fetchOpts.credentials = "include";
		else if (link.crossOrigin === "anonymous") fetchOpts.credentials = "omit";
		else fetchOpts.credentials = "same-origin";
		return fetchOpts;
	}
	function processPreload(link) {
		if (link.ep) return;
		link.ep = true;
		const fetchOpts = getFetchOpts(link);
		fetch(link.href, fetchOpts);
	}
})();
// src/lib/vpnGate.ts
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_client = require_client();
var VPN_BLOCKED_EVENT = "krypton:vpn-blocked";
var ACCOUNT_BANNED_EVENT = "krypton:account-banned";
function notifyVpnBlocked(detail) {
	if (typeof window === "undefined") return;
	try {
		window.dispatchEvent(new CustomEvent(VPN_BLOCKED_EVENT, { detail: detail || {} }));
	} catch {}
}
function subscribeVpnBlocked(listener) {
	if (typeof window === "undefined") return () => {};
	const handler = (event) => {
		listener(event.detail || {});
	};
	window.addEventListener(VPN_BLOCKED_EVENT, handler);
	return () => window.removeEventListener(VPN_BLOCKED_EVENT, handler);
}
function notifyAccountBanned(detail) {
	if (typeof window === "undefined") return;
	try {
		window.dispatchEvent(new CustomEvent(ACCOUNT_BANNED_EVENT, { detail: detail || {} }));
	} catch {}
}
function subscribeAccountBanned(listener) {
	if (typeof window === "undefined") return () => {};
	const handler = (event) => {
		listener(event.detail || {});
	};
	window.addEventListener(ACCOUNT_BANNED_EVENT, handler);
	return () => window.removeEventListener(ACCOUNT_BANNED_EVENT, handler);
}
/**
* Performs authoritative backend VPN/Proxy/Tor & account-ban verification.
*/
async function checkBackendVpnAccess(opts) {
	const timeoutMs = opts?.timeoutMs ?? 6e3;
	let response = null;
	try {
		if (!opts?.fresh && !opts?.authToken && typeof window !== "undefined" && window.__KRYPTON_ACCESS_PROMISE__) {
			const earlyPromise = window.__KRYPTON_ACCESS_PROMISE__;
			window.__KRYPTON_ACCESS_PROMISE__ = null;
			response = await Promise.race([earlyPromise, new Promise((_, reject) => window.setTimeout(() => reject(/* @__PURE__ */ new Error("vpn-check-timeout")), timeoutMs))]);
		} else {
			const controller = new AbortController();
			const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
			try {
				const headers = {
					Accept: "application/json",
					"Cache-Control": "no-cache"
				};
				if (opts?.authToken) headers["Authorization"] = `Bearer ${opts.authToken}`;
				response = await fetch("/api/security/access-check", {
					method: "GET",
					cache: "no-store",
					credentials: "same-origin",
					headers,
					signal: controller.signal
				});
			} finally {
				globalThis.clearTimeout(timer);
			}
		}
	} catch {
		return {
			status: "allowed",
			verified: false,
			trustLevel: "unconfirmed",
			reason: "ERROR_FAIL_OPEN",
			recheckAfterMs: 15e3
		};
	}
	let data = null;
	try {
		if ((response.headers.get("content-type") || "").toLowerCase().includes("application/json")) data = await response.json();
	} catch {
		data = null;
	}
	if (response.status === 403 && (data?.banned === true || data?.errorCode === "ACCOUNT_BANNED")) return {
		status: "banned",
		banned: true,
		verified: true,
		trustLevel: "blocked",
		banReason: data.banReason || null,
		bannedAt: data.bannedAt || null
	};
	if (response.status === 403 && (data?.blocked === true || data?.errorCode === "VPN_OR_PROXY_DETECTED")) return {
		status: "blocked",
		verified: true,
		trustLevel: "blocked",
		reason: data.reason || "VPN",
		detail: data.detail || data.description,
		ipMasked: data.ipMasked,
		vpnStrike: data.vpnStrike || null
	};
	if (data?.banned === true) return {
		status: "banned",
		banned: true,
		verified: true,
		trustLevel: "blocked",
		banReason: data.banReason || null,
		bannedAt: data.bannedAt || null
	};
	if (data?.blocked === true || data?.allowed === false) return {
		status: "blocked",
		verified: true,
		trustLevel: "blocked",
		reason: data.reason || "VPN",
		detail: data.detail || data.description,
		ipMasked: data.ipMasked,
		vpnStrike: data.vpnStrike || null
	};
	if (!response.ok || !data) return {
		status: "allowed",
		verified: false,
		trustLevel: "unconfirmed",
		reason: "ERROR_FAIL_OPEN",
		recheckAfterMs: 2e4
	};
	const isVerified = data.verified === true && data.trustLevel === "verified";
	return {
		status: "allowed",
		verified: isVerified,
		trustLevel: isVerified ? "verified" : "unconfirmed",
		reason: data.reason || "ALLOWED",
		ipMasked: data.ipMasked,
		vpnWarning: data.vpnWarning || null,
		recheckAfterMs: typeof data.recheckAfterMs === "number" && data.recheckAfterMs > 0 ? data.recheckAfterMs : isVerified ? 3e5 : 15e3
	};
}
// src/lib/api.ts
var rawApiBase = "/api".trim().replace(/\/+$/, "");
var AUTH_TOKEN_KEY = "krypton_auth_token";
function isCapacitorNative() {
	if (typeof window === "undefined") return false;
	const win = window;
	if (typeof win.Capacitor?.isNativePlatform === "function") return win.Capacitor.isNativePlatform();
	return window.location.protocol === "capacitor:" || window.location.protocol === "https:" && window.location.hostname === "localhost";
}
function apiUrl(path) {
	if (/^https?:\/\//i.test(path)) return path;
	const normalizedPath = path.startsWith("/") ? path : `/${path}`;
	if (!rawApiBase) return normalizedPath;
	const isApiPath = normalizedPath === "/api" || normalizedPath.startsWith("/api/");
	if (rawApiBase === "/api" && isApiPath) return normalizedPath;
	if (rawApiBase.endsWith("/api") && isApiPath) return `${rawApiBase.slice(0, -4)}${normalizedPath}`;
	return `${rawApiBase}${normalizedPath}`;
}
function getApiBaseUrl() {
	return rawApiBase || "";
}
function getStoredAuthToken() {
	if (!isCapacitorNative()) return null;
	try {
		return window.localStorage.getItem(AUTH_TOKEN_KEY);
	} catch {
		return null;
	}
}
function setStoredAuthToken(token) {
	try {
		if (!token || !isCapacitorNative()) {
			window.sessionStorage.removeItem(AUTH_TOKEN_KEY);
			window.localStorage.removeItem(AUTH_TOKEN_KEY);
			return;
		}
		window.localStorage.setItem(AUTH_TOKEN_KEY, token);
	} catch {}
}
function clearStoredAuthToken() {
	setStoredAuthToken(null);
}
function getAuthHeaders(explicitToken, extraHeaders) {
	const headers = { ...extraHeaders || {} };
	const token = explicitToken ?? getStoredAuthToken();
	if (token) headers["Authorization"] = `Bearer ${token}`;
	return headers;
}
function getApiLang() {
	if (typeof window === "undefined") return "ar";
	try {
		const saved = window.localStorage.getItem("krypton_lang");
		if (saved === "en" || saved === "fr" || saved === "ar") return saved;
	} catch {}
	return "ar";
}
function localizedServerErr(status, kind, contentType) {
	const lang = getApiLang();
	if (kind === "nonJson") {
		if (lang === "en") return `Invalid server response (${status}) — unexpected content type (${contentType || "unknown"}).`;
		if (lang === "fr") return `Réponse serveur invalide (${status}) — type inattendu (${contentType || "inconnu"}).`;
		return `استجابة غير صالحة من الخادم (${status}) - نوع المحتوى ليس JSON (${contentType || "unknown"}).`;
	}
	if (kind === "invalidJson") {
		if (lang === "en") return `Invalid JSON response from server (${status}). Please check connectivity.`;
		if (lang === "fr") return `Réponse JSON invalide du serveur (${status}). Vérifiez la connexion.`;
		return `استجابة غير صالحة من الخادم (${status}). تأكد من اتصال الواجهة بالباك إند.`;
	}
	if (lang === "en") return `Server error (${status}).`;
	if (lang === "fr") return `Erreur serveur (${status}).`;
	return `خطأ من الخادم (${status}).`;
}
async function readJsonSafe(res) {
	const contentType = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
	const isJsonContentType = contentType === "application/json" || contentType.endsWith("+json");
	const text = await res.text();
	if (!text) return {
		ok: res.ok,
		status: res.status,
		data: null,
		error: res.ok ? void 0 : localizedServerErr(res.status, "generic")
	};
	if (!isJsonContentType) return {
		ok: false,
		status: res.status,
		data: null,
		error: localizedServerErr(res.status, "nonJson", contentType)
	};
	try {
		const parsed = JSON.parse(text);
		if (res.status === 403 && (parsed?.banned === true || parsed?.errorCode === "ACCOUNT_BANNED")) notifyAccountBanned({
			banReason: parsed.banReason,
			bannedAt: parsed.bannedAt,
			vpnStrikes: parsed.vpnStrikes
		});
		else if (res.status === 403 && parsed?.errorCode === "VPN_OR_PROXY_DETECTED") notifyVpnBlocked({
			reason: parsed.reason,
			detail: parsed.detail,
			ipMasked: parsed.ipMasked,
			vpnStrike: parsed.vpnStrike
		});
		return {
			ok: res.ok,
			status: res.status,
			data: parsed,
			error: !res.ok ? parsed?.error || localizedServerErr(res.status, "generic") : void 0
		};
	} catch {
		return {
			ok: false,
			status: res.status,
			data: null,
			error: localizedServerErr(res.status, "invalidJson")
		};
	}
}
var inFlightGetRequests = /* @__PURE__ */ new Map();
async function fetchWithTimeout(input, init = {}, timeoutMs = 15e3) {
	const controller = new AbortController();
	const externalSignal = init.signal;
	const onExternalAbort = () => controller.abort();
	if (externalSignal) {
		if (externalSignal.aborted) controller.abort();
		else externalSignal.addEventListener("abort", onExternalAbort, { once: true });
	}
	const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
	try {
		return await fetch(input, {
			...init,
			signal: controller.signal
		});
	} finally {
		globalThis.clearTimeout(timer);
		if (externalSignal) externalSignal.removeEventListener("abort", onExternalAbort);
	}
}
async function apiJson(path, init) {
	const url = apiUrl(path);
	const method = (init?.method || "GET").toUpperCase();
	const canDedupe = method === "GET" && !init?.signal && !init?.body;
	const dedupeKey = `${method}:${url}:${init?.headers && typeof init.headers === "object" && !Array.isArray(init.headers) && !(init.headers instanceof Headers) ? init.headers["Authorization"] || "" : ""}`;
	if (canDedupe) {
		const existing = inFlightGetRequests.get(dedupeKey);
		if (existing) return existing;
	}
	const { timeoutMs = 15e3, ...fetchInit } = init || {};
	const requestPromise = (async () => {
		const res = await fetchWithTimeout(url, {
			credentials: "include",
			cache: fetchInit.cache ?? "no-store",
			...fetchInit
		}, timeoutMs);
		const type = res.headers.get("content-type") || "";
		if (!type.includes("application/json")) throw new Error(localizedServerErr(res.status, "nonJson", type));
		const data = await res.json();
		if (res.status === 403 && (data?.banned === true || data?.errorCode === "ACCOUNT_BANNED")) notifyAccountBanned({
			banReason: data.banReason,
			bannedAt: data.bannedAt,
			vpnStrikes: data.vpnStrikes
		});
		else if (res.status === 403 && data?.errorCode === "VPN_OR_PROXY_DETECTED") notifyVpnBlocked({
			reason: data.reason,
			detail: data.detail,
			ipMasked: data.ipMasked,
			vpnStrike: data.vpnStrike
		});
		if (!res.ok) throw new Error(data?.error || localizedServerErr(res.status, "generic"));
		return data;
	})();
	if (canDedupe) {
		inFlightGetRequests.set(dedupeKey, requestPromise);
		try {
			return await requestPromise;
		} finally {
			if (inFlightGetRequests.get(dedupeKey) === requestPromise) inFlightGetRequests.delete(dedupeKey);
		}
	}
	return requestPromise;
}
var getMemoryCache = /* @__PURE__ */ new Map();
async function apiJsonCached(path, ttlMs = 3e4, init) {
	const url = apiUrl(path);
	const now = Date.now();
	const { forceRefresh = false, ...restInit } = init || {};
	const cached = !forceRefresh ? getMemoryCache.get(url) : void 0;
	if (cached && cached.expiresAt > now) return cached.value;
	const value = await apiJson(path, {
		...restInit,
		cache: forceRefresh ? "no-store" : restInit.cache ?? "no-store"
	});
	if (getMemoryCache.size > 60) {
		const oldestKey = getMemoryCache.keys().next().value;
		if (oldestKey) getMemoryCache.delete(oldestKey);
	}
	getMemoryCache.set(url, {
		expiresAt: now + Math.max(1e3, ttlMs),
		value
	});
	return value;
}
function invalidateApiCache(pathPrefix) {
	if (!pathPrefix) {
		getMemoryCache.clear();
		return;
	}
	const normalized = apiUrl(pathPrefix);
	for (const key of getMemoryCache.keys()) if (key.includes(normalized) || key.includes(pathPrefix)) getMemoryCache.delete(key);
}
// src/lib/connectivity.ts
var HEALTH_CACHE_OK_MS = 1e4;
var HEALTH_TIMEOUT_MS = 4e3;
var OFFLINE_RETRY_INTERVAL_MS = 1e4;
var lastKnownStatus = "online";
var lastOkAt = 0;
var inFlightProbe = null;
var listeners = /* @__PURE__ */ new Set();
function notifyListeners(next) {
	if (lastKnownStatus === next) return;
	lastKnownStatus = next;
	listeners.forEach((cb) => {
		try {
			cb(next);
		} catch {}
	});
}
/**
* Verifies real reachability to the platform backend via /api/health.
* Never trusts navigator.onLine alone, because browsers, iframes, and VPNs
* frequently report false offline states even when internet IS available.
*/
async function probeServerReachability(options) {
	if (typeof window === "undefined" || typeof fetch !== "function") return true;
	const now = Date.now();
	if (!options?.force && lastKnownStatus === "online" && now - lastOkAt < HEALTH_CACHE_OK_MS) return true;
	if (inFlightProbe) return inFlightProbe;
	inFlightProbe = (async () => {
		const controller = typeof AbortController === "function" ? new AbortController() : null;
		const timeoutId = window.setTimeout(() => {
			controller?.abort();
		}, options?.timeoutMs ?? HEALTH_TIMEOUT_MS);
		try {
			const res = await fetch(apiUrl("/api/health"), {
				method: "GET",
				cache: "no-store",
				credentials: "same-origin",
				signal: controller?.signal
			});
			const reachable = res.status > 0 && res.status < 600;
			if (reachable) {
				lastOkAt = Date.now();
				notifyListeners("online");
			} else notifyListeners("offline");
			return reachable;
		} catch {
			notifyListeners("offline");
			return false;
		} finally {
			window.clearTimeout(timeoutId);
			inFlightProbe = null;
		}
	})();
	return inFlightProbe;
}
function markServerOnline() {
	lastOkAt = Date.now();
	notifyListeners("online");
}
function getLastKnownOnlineStatus() {
	return lastKnownStatus === "online";
}
function useServerConnectivity() {
	const [status, setStatus] = (0, import_react.useState)(lastKnownStatus);
	const retryTimerRef = (0, import_react.useRef)(null);
	const checkNow = (0, import_react.useCallback)(async () => {
		const ok = await probeServerReachability({ force: true });
		setStatus(ok ? "online" : "offline");
		return ok;
	}, []);
	(0, import_react.useEffect)(() => {
		const listener = (next) => setStatus(next);
		listeners.add(listener);
		probeServerReachability();
		const handleOnline = () => {
			probeServerReachability({ force: true });
		};
		const handleOfflineEvent = () => {
			window.setTimeout(() => {
				probeServerReachability({ force: true });
			}, 300);
		};
		const handleVisibility = () => {
			if (document.visibilityState === "visible") probeServerReachability({ force: lastKnownStatus === "offline" });
		};
		const handleFocus = () => {
			if (lastKnownStatus === "offline") probeServerReachability({ force: true });
		};
		window.addEventListener("online", handleOnline);
		window.addEventListener("offline", handleOfflineEvent);
		window.addEventListener("focus", handleFocus);
		document.addEventListener("visibilitychange", handleVisibility);
		return () => {
			listeners.delete(listener);
			window.removeEventListener("online", handleOnline);
			window.removeEventListener("offline", handleOfflineEvent);
			window.removeEventListener("focus", handleFocus);
			document.removeEventListener("visibilitychange", handleVisibility);
		};
	}, []);
	(0, import_react.useEffect)(() => {
		if (status !== "offline") {
			if (retryTimerRef.current !== null) {
				window.clearInterval(retryTimerRef.current);
				retryTimerRef.current = null;
			}
			return;
		}
		retryTimerRef.current = window.setInterval(() => {
			probeServerReachability({ force: true });
		}, OFFLINE_RETRY_INTERVAL_MS);
		return () => {
			if (retryTimerRef.current !== null) {
				window.clearInterval(retryTimerRef.current);
				retryTimerRef.current = null;
			}
		};
	}, [status]);
	return {
		isOnline: status === "online",
		status,
		checkNow
	};
}
var SERVICE_NAMES = {
	freefire: {
		ar: "خدمة فحص حسابات Free Fire",
		en: "Free Fire checker service",
		fr: "Le service de vérification Free Fire"
	},
	pubg: {
		ar: "خدمة فحص حسابات PUBG Mobile",
		en: "PUBG Mobile checker service",
		fr: "Le service de vérification PUBG Mobile"
	},
	likes: {
		ar: "خدمة زيادة إعجابات Free Fire",
		en: "Free Fire Likes service",
		fr: "Le service de Likes Free Fire"
	},
	complaints: {
		ar: "خدمة الشكاوى والدعم الفني",
		en: "Support & Complaints service",
		fr: "Le service de support"
	},
	ai: {
		ar: "خدمة KRYPTON AI المباشرة",
		en: "KRYPTON AI live service",
		fr: "Le service en direct KRYPTON AI"
	},
	dna: {
		ar: "خدمة بطاقات KRYPTON DNA",
		en: "KRYPTON DNA Card service",
		fr: "Le service de carte KRYPTON DNA"
	}
};
function getServiceUnavailableMessage(service, lang) {
	const name = SERVICE_NAMES[service][lang] || SERVICE_NAMES[service].ar;
	if (lang === "fr") return `${name} est temporairement indisponible. Votre connexion internet fonctionne et le reste du site reste accessible.`;
	if (lang === "en") return `${name} is temporarily unavailable. Your internet is connected and the rest of the site remains available.`;
	return `${name} غير متاحة مؤقتاً. اتصالك بالإنترنت يعمل بشكل طبيعي وباقي خدمات الموقع متوفرة.`;
}
function getNetworkOfflineMessage(service, lang) {
	const name = SERVICE_NAMES[service][lang] || SERVICE_NAMES[service].ar;
	if (lang === "fr") return `Connexion internet interrompue. ${name} reprendra automatiquement dès le retour du réseau.`;
	if (lang === "en") return `Internet connection is unreachable. ${name} will resume automatically once your connection returns.`;
	return `يبدو أن الاتصال بالإنترنت منقطع حالياً. ستعود ${name} للعمل تلقائياً فور عودة الاتصال.`;
}
// src/components/ErrorBoundary.tsx
var import_jsx_runtime = require_jsx_runtime();
function getStoredLang$1() {
	if (typeof window === "undefined") return "ar";
	try {
		const raw = window.localStorage.getItem("krypton_lang");
		if (raw === "en" || raw === "fr" || raw === "ar") return raw;
	} catch {}
	return "ar";
}
function isChunkLoadError(message) {
	if (!message) return false;
	return /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|ChunkLoadError/i.test(message);
}
var ERROR_COPY = {
	ar: {
		dir: "rtl",
		body: "حدث خطأ غير متوقع في عرض الواجهة. يمكنك إعادة تحميل الصفحة أو العودة للرئيسية للمتابعة.",
		chunkBody: "تم نشر تحديث جديد للموقع وتحتاج الصفحة إلى تحديث الملفات المؤقتة. اضغط إعادة التحميل للمتابعة بسلاسة.",
		offlineChunkBody: "تعذّر فتح هذه الصفحة أثناء عدم الاتصال بالإنترنت لأنها لم تُحفظ مسبقاً في الذاكرة المحلية. يمكنك العودة للرئيسية أو إعادة المحاولة فور توفر الإنترنت.",
		reload: "إعادة التحميل",
		home: "العودة للرئيسية"
	},
	en: {
		dir: "ltr",
		body: "An unexpected display error occurred. Reload the page or return home to continue.",
		chunkBody: "A newer version of the site was deployed and cached files need refreshing. Click Reload to continue smoothly.",
		offlineChunkBody: "This section could not be opened offline because it has not been cached locally yet. Return home or retry once your internet connection returns.",
		reload: "Reload",
		home: "Back to Home"
	},
	fr: {
		dir: "ltr",
		body: "Une erreur d’affichage inattendue est survenue. Rechargez la page ou retournez à l’accueil.",
		chunkBody: "Une nouvelle version du site a été déployée et le cache doit être actualisé. Cliquez sur Recharger pour continuer.",
		offlineChunkBody: "Cette section est indisponible hors ligne car elle n’a pas encore été mise en cache. Retournez à l’accueil ou réessayez une fois connecté.",
		reload: "Recharger",
		home: "Retour à l’accueil"
	}
};
var ErrorBoundary = class extends import_react.Component {
	constructor(..._args) {
		super(..._args);
		this.state = {
			hasError: false,
			errorMessage: null
		};
		this.clearCachesThen = async (navigate) => {
			try {
				const online = await probeServerReachability({
					force: true,
					timeoutMs: 2500
				});
				if (online && typeof window !== "undefined" && "caches" in window) {
					const keys = await window.caches.keys();
					await Promise.all(keys.filter((key) => key.startsWith("krypton-ff-")).map((key) => window.caches.delete(key)));
				}
				if (online && typeof navigator !== "undefined" && "serviceWorker" in navigator) {
					const regs = await navigator.serviceWorker.getRegistrations();
					await Promise.all(regs.map((reg) => reg.update()));
				}
			} catch {}
			navigate();
		};
		this.handleReload = () => {
			this.clearCachesThen(() => {
				if (typeof window !== "undefined") window.location.reload();
			});
		};
		this.handleResetHome = () => {
			this.setState({
				hasError: false,
				errorMessage: null
			});
			if (!getLastKnownOnlineStatus()) {
				if (typeof window !== "undefined") window.history.replaceState(null, "", "/");
				return;
			}
			this.clearCachesThen(() => {
				if (typeof window !== "undefined") window.location.assign("/");
			});
		};
	}
	static getDerivedStateFromError(error) {
		return {
			hasError: true,
			errorMessage: error.message || "Unexpected rendering error."
		};
	}
	componentDidCatch(error, info) {
		console.error("KRYPTON FF UI recovered from error:", error, info);
	}
	render() {
		if (this.state.hasError) {
			const copy = ERROR_COPY[getStoredLang$1()];
			const chunkError = isChunkLoadError(this.state.errorMessage);
			const isOffline = !getLastKnownOnlineStatus() || typeof navigator !== "undefined" && navigator.onLine === false;
			return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				dir: copy.dir,
				className: "min-h-screen bg-[#080B16] text-[#F8FAFC] flex items-center justify-center p-4 sm:p-6",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "max-w-md w-full rounded-2xl border border-[#00E5FF]/30 bg-[#0E1326] p-5 sm:p-6 text-center space-y-4 shadow-[0_20px_60px_rgba(0,0,0,0.65),0_0_32px_rgba(0,229,255,0.12)]",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
							className: "font-display text-2xl font-bold bg-gradient-to-r from-[#00E5FF] via-[#2563EB] to-[#9333EA] bg-clip-text text-transparent",
							children: "KRYPTON FF"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-sm text-[#94A3B8]",
							children: chunkError && isOffline ? copy.offlineChunkBody : chunkError ? copy.chunkBody : copy.body
						}),
						this.state.errorMessage && !chunkError && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-xs font-mono-tabular text-red-300 break-words rounded-lg border border-red-500/25 bg-red-500/10 p-2.5",
							children: this.state.errorMessage
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap items-center justify-center gap-3 pt-1",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: this.handleReload,
								className: "min-h-[44px] rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#2563EB] px-5 py-2.5 text-sm font-bold text-[#080B16] cursor-pointer hover:brightness-110 transition",
								children: copy.reload
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: this.handleResetHome,
								className: "min-h-[44px] rounded-xl border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-semibold text-[#F8FAFC] cursor-pointer hover:border-[#00E5FF]/50 transition",
								children: copy.home
							})]
						})
					]
				})
			});
		}
		return this.props.children;
	}
};
// src/lib/i18n.ts
var DICTIONARY = {
	ar: {
		nav: {
			home: "الرئيسية",
			checker: "فاحص Free Fire",
			pubg: "فاحص PUBG",
			studio: "الاستوديو",
			gallery: "معرض الصور",
			complaints: "الشكاوى والدعم",
			account: "حسابي والإعدادات",
			admin: "لوحة الإدارة",
			signIn: "تسجيل الدخول",
			signOut: "تسجيل الخروج",
			installApp: "تثبيت التطبيق"
		},
		hero: {
			eyebrow: "منصة فحص حسابات الألعاب والهوية الرقمية",
			titlePrefix: "اكتشف هوية حسابك في",
			titleHighlight: "Free Fire & PUBG",
			subtitle: "افحص إحصائيات Free Fire وPUBG Mobile عبر معرف اللاعب (UID)، أنشئ بطاقات KRYPTON DNA الاحترافية، واطلب زيادة الإعجابات مباشرة داخل صفحة الفحص بنتائج حقيقية.",
			startCheckBtn: "فحص حساب Free Fire",
			pubgBtn: "فحص PUBG",
			galleryBtn: "معرض الصور",
			packagesBadge: "فحص فوري + بطاقات DNA + زيادة إعجابات",
			realResultsBadge: "نتائج حقيقية من مزوّد API الرسمي دون محاكاة",
			safeInstant: "آمن 100% — لا يطلب كلمة سر الحساب"
		},
		settings: {
			pageTitle: "حسابي والإعدادات",
			pageSubtitle: "إدارة ملفك الشخصي، معرّف UID المفضل، بطاقات DNA، اللغة والمظهر",
			backToHome: "العودة إلى الصفحة الرئيسية",
			profileTab: "الملف الشخصي",
			profileDesc: "صورتك واسمك الظاهر في منصة KRYPTON FF",
			changeAvatar: "تغيير الصورة الشخصية",
			uploadingAvatar: "جاري رفع ومعالجة الصورة...",
			uploadHint: "الصيغ المدعومة: PNG, JPG, WEBP, GIF (الحد الأقصى 3 ميجابايت)",
			defaultAvatars: "أو اختر صورة رمزية من المجموعة:",
			displayName: "اسم العرض (الاسم الشخصي)",
			displayNamePlaceholder: "أدخل اسم العرض الخاص بك",
			email: "البريد الإلكتروني المسجّل",
			emailReadOnlyNotice: "البريد الإلكتروني مرتبط بحسابك وغير قابل للتعديل من هذه الصفحة لأسباب أمنية.",
			favoriteUid: "معرّف Free Fire المفضل (UID)",
			favoriteUidPlaceholder: "أدخل معرف الحساب المكون من 6-12 رقماً",
			accountStatus: "حالة الحساب",
			active: "نشط",
			suspended: "معلّق",
			verified: "بريد مؤكد",
			unverified: "غير مؤكد",
			authProvider: "طريقة التسجيل",
			joinedAt: "تاريخ الانضمام",
			languageTitle: "إعدادات اللغة",
			languageDesc: "اختر لغة المنصة المفضلة، سيتم تطبيقها وتغيير اتجاه العرض تلقائياً",
			arabic: "العربية (Arabic)",
			english: "English (الإنجليزية)",
			french: "Français (الفرنسية)",
			saveChanges: "حفظ التغييرات",
			saving: "جاري الحفظ...",
			savedSuccessfully: "تم حفظ تعديلات الملف الشخصي والتفضيلات بنجاح!",
			errorSaving: "تعذّر حفظ التعديلات، يرجى التحقق من الاتصال والمحاولة ثانية.",
			signOutConfirm: "هل أنت متأكد من رغبتك في تسجيل الخروج؟"
		},
		common: {
			loading: "جاري التحميل...",
			success: "تم بنجاح",
			error: "حدث خطأ",
			cancel: "إلغاء",
			confirm: "تأكيد",
			close: "إلغاء وإغلاق"
		}
	},
	en: {
		nav: {
			home: "Home",
			checker: "FF Checker",
			pubg: "PUBG Checker",
			studio: "Studio",
			gallery: "Gallery",
			complaints: "Support & Tickets",
			account: "My Account",
			admin: "Admin Dashboard",
			signIn: "Sign In",
			signOut: "Sign Out",
			installApp: "Install App"
		},
		hero: {
			eyebrow: "Free Fire Account Intelligence & Digital Identity",
			titlePrefix: "UNLOCK YOUR",
			titleHighlight: "GAMING IDENTITY",
			subtitle: "Discover every detail of your Free Fire account. Explore player statistics, account creation date, last login, equipped items, outfits, and more with KRYPTON FF.",
			startCheckBtn: "CHECK ACCOUNT",
			pubgBtn: "Check PUBG",
			galleryBtn: "Media Gallery",
			packagesBadge: "UID Checkers · KRYPTON DNA · Free Fire Likes",
			realResultsBadge: "Real Server Responses — Zero Fake Data",
			safeInstant: "100% Safe — Never Asks For Passwords"
		},
		settings: {
			pageTitle: "My Account & Settings",
			pageSubtitle: "Manage your profile, favorite UID, DNA cards, language, and theme",
			backToHome: "Back to Home",
			profileTab: "Personal Profile",
			profileDesc: "Your avatar and display name on KRYPTON FF",
			changeAvatar: "Change Profile Picture",
			uploadingAvatar: "Uploading & processing image...",
			uploadHint: "Supported formats: PNG, JPG, WEBP, GIF (Max file size 3MB)",
			defaultAvatars: "Or select a quick gamer avatar:",
			displayName: "Display Name",
			displayNamePlaceholder: "Enter your display name",
			email: "Registered Email",
			emailReadOnlyNotice: "Your email address is tied to your account and is read-only for security.",
			favoriteUid: "Favorite Free Fire UID",
			favoriteUidPlaceholder: "Enter 6–12 digit player UID",
			accountStatus: "Account Status",
			active: "Active",
			suspended: "Suspended",
			verified: "Verified",
			unverified: "Unverified",
			authProvider: "Sign-In Method",
			joinedAt: "Member Since",
			languageTitle: "Language Preferences",
			languageDesc: "Choose your language; the entire interface and layout direction will update",
			arabic: "العربية (Arabic)",
			english: "English",
			french: "Français (French)",
			saveChanges: "Save Changes",
			saving: "Saving...",
			savedSuccessfully: "Profile and preferences updated successfully!",
			errorSaving: "Failed to save changes. Please check your connection and try again.",
			signOutConfirm: "Are you sure you want to sign out?"
		},
		common: {
			loading: "Loading...",
			success: "Success",
			error: "Error",
			cancel: "Cancel",
			confirm: "Confirm",
			close: "Close"
		}
	},
	fr: {
		nav: {
			home: "Accueil",
			checker: "Vérif. Free Fire",
			pubg: "Vérif. PUBG",
			studio: "Studio",
			gallery: "Galerie",
			complaints: "Support",
			account: "Mon Compte",
			admin: "Admin",
			signIn: "Se connecter",
			signOut: "Se déconnecter",
			installApp: "Installer"
		},
		hero: {
			eyebrow: "Vérificateur Gaming & Identité Numérique",
			titlePrefix: "RÉVÉLEZ VOTRE",
			titleHighlight: "IDENTITÉ GAMING",
			subtitle: "Inspectez les comptes Free Fire et PUBG Mobile via UID, créez des cartes KRYPTON DNA et envoyez des Likes Free Fire (25 / 50 / 100) directement depuis le vérificateur.",
			startCheckBtn: "Vérifier Free Fire",
			pubgBtn: "Vérifier PUBG",
			galleryBtn: "Galerie",
			packagesBadge: "Vérificateurs UID · KRYPTON DNA · Likes FF",
			realResultsBadge: "Réponses API réelles — Zéro simulation",
			safeInstant: "100% Sécurisé — Aucun mot de passe demandé"
		},
		settings: {
			pageTitle: "Mon Compte & Paramètres",
			pageSubtitle: "Gérez votre profil, UID favori, cartes DNA, langue et thème",
			backToHome: "Retour à l’accueil",
			profileTab: "Profil Personnel",
			profileDesc: "Votre avatar et nom d’affichage sur KRYPTON FF",
			changeAvatar: "Changer la photo de profil",
			uploadingAvatar: "Téléversement et traitement en cours...",
			uploadHint: "Formats acceptés : PNG, JPG, WEBP, GIF (Max 3 Mo)",
			defaultAvatars: "Ou choisissez un avatar gamer prédéfini :",
			displayName: "Nom d’affichage",
			displayNamePlaceholder: "Entrez votre nom d’affichage",
			email: "Adresse e-mail enregistrée",
			emailReadOnlyNotice: "Votre e-mail est lié à votre compte et ne peut pas être modifié.",
			favoriteUid: "UID Free Fire favori",
			favoriteUidPlaceholder: "Entrez l’UID de 6 à 12 chiffres",
			accountStatus: "Statut du compte",
			active: "Actif",
			suspended: "Suspendu",
			verified: "Vérifié",
			unverified: "Non vérifié",
			authProvider: "Méthode d’authentification",
			joinedAt: "Membre depuis",
			languageTitle: "Paramètres de langue",
			languageDesc: "Choisissez votre langue ; toute l’interface et la direction s’ajusteront automatiquement",
			arabic: "العربية (Arabe)",
			english: "English (Anglais)",
			french: "Français",
			saveChanges: "Enregistrer les modifications",
			saving: "Enregistrement...",
			savedSuccessfully: "Profil et préférences enregistrés avec succès !",
			errorSaving: "Échec de l’enregistrement. Veuillez vérifier votre connexion.",
			signOutConfirm: "Êtes-vous sûr de vouloir vous déconnecter ?"
		},
		common: {
			loading: "Chargement...",
			success: "Succès",
			error: "Erreur",
			cancel: "Annuler",
			confirm: "Confirmer",
			close: "Fermer"
		}
	}
};
var LANG_STORAGE_KEY = "krypton_lang";
function getStoredLang() {
	if (typeof window === "undefined") return "ar";
	try {
		const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
		if (saved === "ar" || saved === "en" || saved === "fr") return saved;
	} catch {}
	return "ar";
}
function setStoredLang(lang) {
	if (typeof window === "undefined") return;
	try {
		window.localStorage.setItem(LANG_STORAGE_KEY, lang);
	} catch {}
}
function applyHtmlAttributes(lang) {
	if (typeof document === "undefined") return;
	const root = document.documentElement;
	root.lang = lang;
	root.dir = lang === "ar" ? "rtl" : "ltr";
}
var I18nContext = (0, import_react.createContext)({
	lang: "ar",
	setLang: () => {},
	dir: "rtl",
	t: DICTIONARY.ar
});
function I18nProvider({ children, initialLang }) {
	const [lang, setLangState] = (0, import_react.useState)(() => initialLang || getStoredLang());
	const setLang = (0, import_react.useCallback)((nextLang) => {
		setLangState(nextLang);
		setStoredLang(nextLang);
		applyHtmlAttributes(nextLang);
	}, []);
	(0, import_react.useEffect)(() => {
		applyHtmlAttributes(lang);
	}, [lang]);
	const value = {
		lang,
		setLang,
		dir: lang === "ar" ? "rtl" : "ltr",
		t: DICTIONARY[lang] || DICTIONARY.ar
	};
	return import_react.createElement(I18nContext.Provider, { value }, children);
}
function useI18n() {
	return (0, import_react.useContext)(I18nContext);
}
// src/components/BrandLogo.tsx
var SIZE_MAP = {
	sm: "h-8 w-8",
	md: "h-10 w-10",
	lg: "h-14 w-14",
	xl: "h-20 w-20"
};
var PIXEL_SIZE_MAP = {
	sm: 32,
	md: 40,
	lg: 56,
	xl: 80
};
function BrandLogo({ size = "md", showWordmark = true, className = "" }) {
	const [imgError, setImgError] = (0, import_react.useState)(false);
	const pxSize = PIXEL_SIZE_MAP[size];
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
		className: `inline-flex items-center ${size === "sm" ? "gap-1.5 sm:gap-2.5" : "gap-3"} shrink-0 ${className}`,
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
			className: `relative inline-flex items-center justify-center rounded-lg bg-[#0E1326] border border-[#00E5FF]/40 shadow-[0_0_16px_-4px_rgba(0,229,255,0.45)] overflow-hidden shrink-0 ${SIZE_MAP[size]}`,
			children: !imgError ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
				src: "/assets/aistudio/logo-brand.webp",
				alt: "KRYPTON FF Official Logo",
				width: pxSize,
				height: pxSize,
				decoding: "async",
				referrerPolicy: "no-referrer",
				onError: () => setImgError(true),
				className: "h-full w-full object-cover"
			}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "font-display font-extrabold krypton-gradient-cyan-purple text-lg",
				children: "K"
			})
		}), showWordmark && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
			className: `font-display font-bold tracking-tight text-[#F8FAFC] whitespace-nowrap shrink-0 ${size === "sm" ? "text-xs min-[360px]:text-sm sm:text-lg" : "text-lg"}`,
			children: ["KRYPTON ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "krypton-neon-cyan-glow",
				children: "FF"
			})]
		})]
	});
}
// src/components/HeroSection.tsx
function HeroSection({ onGoToChecker, onGoToPubg, onGoToStudio, content, prioritizeHeroImage = true }) {
	const { t, lang } = useI18n();
	const eyebrow = content?.heroEyebrow?.trim() || t.hero.eyebrow;
	const customPrefix = content?.heroTitlePrefix?.trim();
	const customHighlight = content?.heroTitleHighlight?.trim();
	const subtitle = content?.heroSubtitle?.trim() || (lang === "en" ? "Discover every detail of your Free Fire and PUBG Mobile accounts. Explore player statistics, rank, guild info, equipped items, and HD KRYPTON DNA cards." : t.hero.subtitle);
	customPrefix || t.hero.titlePrefix;
	customHighlight || t.hero.titleHighlight;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		id: "home",
		className: "relative z-10 overflow-hidden pt-8 pb-10 sm:pt-12 sm:pb-12",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				"aria-hidden": "true",
				className: "krypton-orb-float pointer-events-none absolute -top-24 start-[8%] h-72 w-72 rounded-full bg-[#9333EA]/20 blur-[110px]"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				"aria-hidden": "true",
				className: "krypton-orb-float-delayed pointer-events-none absolute top-24 end-[4%] h-80 w-80 rounded-full bg-[#00E5FF]/15 blur-[120px]"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				"aria-hidden": "true",
				className: "pointer-events-none absolute bottom-0 start-[42%] h-56 w-56 rounded-full bg-[#FF3D9A]/10 blur-[110px]"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "relative mx-auto max-w-7xl px-4 sm:px-6",
				children: [
					content?.announcementEnabled && content.announcementBanner?.trim() && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mb-6 rounded-xl border border-[#00E5FF]/35 bg-[#0E1326]/90 px-4 py-2.5 text-xs sm:text-sm text-[#F8FAFC] flex items-center justify-center gap-2 text-center shadow-[0_0_24px_-12px_rgba(0,229,255,0.45)]",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sparkles, { className: "h-3.5 w-3.5 text-[#00E5FF] shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: content.announcementBanner })]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-7 items-stretch",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "krypton-hero-enter lg:col-span-7 min-w-0 relative overflow-hidden flex flex-col justify-between rounded-2xl krypton-surface-elevated p-6 sm:p-10",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									"aria-hidden": "true",
									className: "krypton-grid-overlay pointer-events-none absolute inset-0 opacity-60"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "relative z-10 space-y-6",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex flex-wrap items-center justify-between gap-3",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex items-center gap-3.5 min-w-0",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(BrandLogo, {
													size: "lg",
													showWordmark: false
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
													className: "text-xs sm:text-sm text-[#94A3B8] tracking-wide min-w-0",
													children: [
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
															className: "font-bold krypton-gradient-cyan-purple",
															children: "KRYPTON FF"
														}),
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
															className: "mx-2 text-white/25",
															"aria-hidden": "true",
															children: "·"
														}),
														/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: eyebrow })
													]
												})]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
												className: "inline-flex items-center gap-1.5 rounded-full border border-[#00FF87]/35 bg-[#00FF87]/10 px-3 py-1 text-[11px] font-bold text-[#00FF87]",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "h-1.5 w-1.5 rounded-full bg-[#00FF87]" }), lang === "ar" ? "منصة الألعاب المتكاملة" : lang === "fr" ? "Suite Gaming" : "Gaming Suite"]
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h1", {
											className: "font-display text-[clamp(2rem,4.9vw,3.75rem)] font-black leading-[1.12] tracking-tight text-balance break-words",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "block text-[#F8FAFC]",
												children: "KRYPTON FF"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "block mt-3 sm:mt-4 krypton-gradient-cyan-purple",
												children: "Free Fire & PUBG Account Checker"
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
											className: "max-w-2xl text-sm sm:text-base leading-relaxed text-[#CBD5E1]",
											children: subtitle
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2",
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
													type: "button",
													onClick: onGoToChecker,
													className: "krypton-btn-neon sm:col-span-1 inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-sm font-extrabold tracking-wide whitespace-nowrap min-h-[50px] cursor-pointer",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Search, { className: "h-4 w-4 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: lang === "en" ? "Free Fire Check" : t.hero.startCheckBtn })]
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
													type: "button",
													onClick: onGoToPubg,
													className: "krypton-btn-secondary inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-sm font-semibold whitespace-nowrap min-h-[50px] cursor-pointer",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Crosshair, { className: "h-4 w-4 shrink-0 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.hero.pubgBtn })]
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
													type: "button",
													onClick: onGoToStudio,
													className: "inline-flex items-center justify-center gap-2 rounded-xl border border-[#FF3D9A]/40 bg-[#FF3D9A]/10 px-4 py-3.5 text-sm font-semibold text-[#F8FAFC] hover:border-[#FF3D9A] hover:bg-[#FF3D9A]/20 active:scale-[0.98] transition-all whitespace-nowrap min-h-[50px] cursor-pointer",
													children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Palette, { className: "h-4 w-4 shrink-0 text-[#FF3D9A]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: lang === "ar" ? "استوديو الأسماء" : lang === "fr" ? "Studio Noms" : "Name Studio" })]
												})
											]
										})
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "relative z-10 mt-8 pt-5 border-t border-white/10 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#94A3B8]",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: "inline-flex items-center gap-1.5 text-[#F8FAFC]",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, { className: "h-4 w-4 text-[#00E5FF]" }), t.hero.safeInstant]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											"aria-hidden": "true",
											className: "text-[#9333EA]/60",
											children: "·"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: "inline-flex items-center gap-1.5",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-3.5 w-3.5 text-[#C084FC]" }), t.hero.realResultsBadge]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											"aria-hidden": "true",
											className: "text-[#9333EA]/60",
											children: "·"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.hero.packagesBadge })
									]
								})
							]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "krypton-hero-enter lg:col-span-5 relative rounded-2xl overflow-hidden border border-[#00E5FF]/30 bg-[#0E1326] min-h-[290px] sm:min-h-[340px] lg:min-h-full shadow-[0_20px_50px_-20px_rgba(0,229,255,0.28)]",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
									src: "/assets/freefire/ff_event_1.webp",
									width: 1280,
									height: 720,
									alt: "KRYPTON FF — Free Fire & PUBG Arena Visual",
									loading: prioritizeHeroImage ? "eager" : "lazy",
									fetchPriority: prioritizeHeroImage ? "high" : "low",
									decoding: "async",
									referrerPolicy: "no-referrer",
									className: "h-full w-full object-cover object-center transition-transform duration-700 hover:scale-105"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "absolute inset-0 bg-gradient-to-t from-[#080B16] via-[#080B16]/55 to-[#9333EA]/20" }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "absolute bottom-0 inset-x-0 p-5 sm:p-7 space-y-4",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: "text-[11px] font-semibold tracking-widest uppercase text-[#00E5FF]",
										children: "KRYPTON FF · TACTICAL IDENTITY SUITE"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: "mt-1 font-display text-lg sm:text-xl font-bold text-white",
										children: lang === "ar" ? "فحص دقيق للحسابات، استوديو الأسماء وبطاقات DNA" : lang === "fr" ? "Analyse UID, Studio & Cartes KRYPTON DNA" : "UID Inspection, Studio & DNA Cards"
									})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "grid grid-cols-3 gap-2",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
												type: "button",
												onClick: onGoToChecker,
												className: "rounded-xl border border-[#00E5FF]/35 bg-[#080B16]/85 backdrop-blur-md px-2.5 py-2.5 text-center hover:border-[#00E5FF] transition-colors cursor-pointer",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "text-xs font-extrabold text-[#00E5FF]",
													children: "Free Fire"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "text-[10px] text-[#CBD5E1]",
													children: "UID & Gear"
												})]
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
												type: "button",
												onClick: onGoToPubg,
												className: "rounded-xl border border-[#9333EA]/40 bg-[#080B16]/85 backdrop-blur-md px-2.5 py-2.5 text-center hover:border-[#C084FC] transition-colors cursor-pointer",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "text-xs font-extrabold text-[#C084FC]",
													children: "PUBG"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "text-[10px] text-[#CBD5E1]",
													children: "Player ID"
												})]
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
												type: "button",
												onClick: onGoToStudio,
												className: "rounded-xl border border-[#FF3D9A]/35 bg-[#080B16]/85 backdrop-blur-md px-2.5 py-2.5 text-center hover:border-[#FF3D9A] transition-colors cursor-pointer",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "text-xs font-extrabold text-[#FF3D9A]",
													children: "Studio"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "text-[10px] text-[#CBD5E1]",
													children: "Names & Bio"
												})]
											})
										]
									})]
								})
							]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mt-6 grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: onGoToChecker,
								className: "text-start rounded-xl krypton-surface p-4 border-t-2 border-t-[#00E5FF]/70 hover:border-[#00E5FF]/60 transition-all cursor-pointer",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-xs text-[#94A3B8]",
									children: lang === "ar" ? "فحص الحسابات" : "Account Lookup"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "mt-1 text-base font-bold text-[#00E5FF] flex items-center gap-1.5",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Search, { className: "h-4 w-4 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Free Fire & PUBG" })]
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-xl krypton-surface p-4 border-t-2 border-t-[#9333EA]/80 hover:border-[#9333EA]/70 transition-colors",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-xs text-[#94A3B8]",
									children: lang === "ar" ? "بطاقة الهوية الرقمية" : "Digital Identity"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "mt-1 text-base font-semibold text-[#F8FAFC] flex items-center gap-1.5",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Dna, { className: "h-4 w-4 text-[#C084FC] shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "KRYPTON DNA HD" })]
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: onGoToStudio,
								className: "text-start rounded-xl krypton-surface p-4 border-t-2 border-t-[#FF3D9A]/75 hover:border-[#FF3D9A]/60 transition-all cursor-pointer",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-xs text-[#94A3B8]",
									children: lang === "ar" ? "استوديو مجاني" : "Free Creator Suite"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "mt-1 text-base font-semibold text-[#F8FAFC] flex items-center gap-1.5",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Palette, { className: "h-4 w-4 text-[#FF3D9A] shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: lang === "ar" ? "زخارف + بايو ملوّن" : "Names & Color Bios" })]
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-xl krypton-surface p-4 border-t-2 border-t-[#2563EB]/80 hover:border-[#2563EB]/70 transition-colors",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-xs text-[#94A3B8]",
									children: lang === "ar" ? "الأمان والخصوصية" : "Account Safety"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "mt-1 text-base font-semibold text-[#F8FAFC] flex items-center gap-1.5",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, { className: "h-4 w-4 text-[#60A5FA] shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: lang === "ar" ? "بدون كلمة سر أو OTP" : "Zero Password Needed" })]
								})]
							})
						]
					})
				]
			})
		]
	});
}
// src/components/LanguageDropdown.tsx
var LANGUAGE_OPTIONS = [
	{
		code: "ar",
		label: "العربية",
		short: "AR",
		dir: "rtl"
	},
	{
		code: "en",
		label: "English",
		short: "EN",
		dir: "ltr"
	},
	{
		code: "fr",
		label: "Français",
		short: "FR",
		dir: "ltr"
	}
];
function CountryFlagSvg({ code, className = "h-4 w-6 rounded-[3px] shrink-0 overflow-hidden shadow-sm" }) {
	if (code === "ar") return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
		viewBox: "0 0 36 24",
		"aria-hidden": "true",
		className,
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
				width: "18",
				height: "24",
				fill: "#006233"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
				x: "18",
				width: "18",
				height: "24",
				fill: "#FFFFFF"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
				cx: "18",
				cy: "12",
				r: "6",
				fill: "#D21034"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
				cx: "19.6",
				cy: "12",
				r: "4.8",
				fill: "#FFFFFF"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("polygon", {
				points: "20.4,9.6 20.95,11.15 22.6,11.15 21.25,12.1 21.75,13.65 20.4,12.7 19.05,13.65 19.55,12.1 18.2,11.15 19.85,11.15",
				fill: "#D21034"
			})
		]
	});
	if (code === "en") return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
		viewBox: "0 0 36 24",
		"aria-hidden": "true",
		className,
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
				width: "36",
				height: "24",
				fill: "#012169"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: "M0 0L36 24M36 0L0 24",
				stroke: "#FFFFFF",
				strokeWidth: "4.5"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: "M0 0L36 24M36 0L0 24",
				stroke: "#C8102E",
				strokeWidth: "2.2"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: "M18 0V24M0 12H36",
				stroke: "#FFFFFF",
				strokeWidth: "7"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: "M18 0V24M0 12H36",
				stroke: "#C8102E",
				strokeWidth: "4"
			})
		]
	});
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
		viewBox: "0 0 36 24",
		"aria-hidden": "true",
		className,
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
				width: "12",
				height: "24",
				fill: "#002395"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
				x: "12",
				width: "12",
				height: "24",
				fill: "#FFFFFF"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
				x: "24",
				width: "12",
				height: "24",
				fill: "#ED2939"
			})
		]
	});
}
function LanguageDropdown({ lang, onSelectLang, compact = false, fullWidth = false }) {
	const [open, setOpen] = (0, import_react.useState)(false);
	const rootRef = (0, import_react.useRef)(null);
	const current = LANGUAGE_OPTIONS.find((o) => o.code === lang) || LANGUAGE_OPTIONS[0];
	(0, import_react.useEffect)(() => {
		if (!open) return;
		const onDocClick = (e) => {
			if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
		};
		const onKey = (e) => {
			if (e.key === "Escape") setOpen(false);
		};
		document.addEventListener("mousedown", onDocClick);
		document.addEventListener("keydown", onKey);
		return () => {
			document.removeEventListener("mousedown", onDocClick);
			document.removeEventListener("keydown", onKey);
		};
	}, [open]);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		ref: rootRef,
		className: `relative ${fullWidth ? "w-full" : "inline-block"}`,
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
			type: "button",
			onClick: () => setOpen((prev) => !prev),
			"aria-haspopup": "listbox",
			"aria-expanded": open,
			"aria-label": "Select language",
			className: `inline-flex items-center justify-between gap-2 rounded-xl border border-white/15 bg-[#0E1326] px-2.5 py-1.5 text-xs font-semibold text-[#F8FAFC] hover:border-[#00E5FF]/60 transition-colors cursor-pointer min-h-[38px] sm:min-h-[40px] ${fullWidth ? "w-full" : ""}`,
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
				className: "inline-flex items-center gap-2 min-w-0",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CountryFlagSvg, {
					code: current.code,
					className: "h-3.5 w-5 rounded-[2px] shrink-0 overflow-hidden ring-1 ring-white/15"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "whitespace-nowrap",
					children: compact ? current.short : `${current.label} (${current.short})`
				})]
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChevronDown, { className: `h-3.5 w-3.5 text-[#94A3B8] shrink-0 transition-transform ${open ? "rotate-180" : ""}` })]
		}), open && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			role: "listbox",
			"aria-label": "Languages",
			className: `absolute top-full mt-2 z-50 min-w-[180px] rounded-xl border border-[#9333EA]/35 bg-[#0B1020] p-1.5 shadow-[0_18px_45px_rgba(0,0,0,0.65)] backdrop-blur-xl ${lang === "ar" ? "start-0" : "end-0"} ${fullWidth ? "w-full" : ""}`,
			children: LANGUAGE_OPTIONS.map((opt) => {
				const selected = opt.code === lang;
				return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					role: "option",
					"aria-selected": selected,
					onClick: () => {
						onSelectLang(opt.code);
						setOpen(false);
					},
					className: `w-full flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer min-h-[40px] ${selected ? "bg-[#00E5FF]/15 text-[#00E5FF] border border-[#00E5FF]/35" : "text-[#E2E8F0] border border-transparent hover:bg-white/5 hover:text-white"}`,
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "inline-flex items-center gap-2.5 min-w-0",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CountryFlagSvg, {
								code: opt.code,
								className: "h-4 w-6 rounded-[3px] shrink-0 overflow-hidden ring-1 ring-white/15"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "truncate",
								children: opt.label
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "text-[10px] font-mono opacity-75",
								children: [
									"(",
									opt.short,
									")"
								]
							})
						]
					}), selected && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "h-3.5 w-3.5 shrink-0 text-[#00E5FF]" })]
				}, opt.code);
			})
		})]
	});
}
// src/components/PwaInstallButton.tsx
function usePWAInstall() {
	const [deferredPrompt, setDeferredPrompt] = (0, import_react.useState)(null);
	const [isInstalled, setIsInstalled] = (0, import_react.useState)(false);
	const [isIOS, setIsIOS] = (0, import_react.useState)(false);
	(0, import_react.useEffect)(() => {
		const standalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
		setIsInstalled(standalone);
		const ua = window.navigator.userAgent.toLowerCase();
		setIsIOS(/iphone|ipad|ipod/.test(ua));
		const handleBeforeInstallPrompt = (event) => {
			event.preventDefault();
			setDeferredPrompt(event);
		};
		const handleAppInstalled = () => {
			setIsInstalled(true);
			setDeferredPrompt(null);
		};
		window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
		window.addEventListener("appinstalled", handleAppInstalled);
		return () => {
			window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
			window.removeEventListener("appinstalled", handleAppInstalled);
		};
	}, []);
	const install = async () => {
		if (!deferredPrompt) return false;
		await deferredPrompt.prompt();
		const { outcome } = await deferredPrompt.userChoice;
		if (outcome === "accepted") {
			setIsInstalled(true);
			setDeferredPrompt(null);
			return true;
		}
		return false;
	};
	return {
		isInstallable: !!deferredPrompt,
		isInstalled,
		isIOS,
		install
	};
}
function PWAInstallButton({ compact = false }) {
	const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
	const [showIOSGuide, setShowIOSGuide] = (0, import_react.useState)(false);
	if (isInstalled) return null;
	if (isInstallable) return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
		type: "button",
		onClick: () => void install(),
		className: compact ? "inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/45 bg-[#1F1F1F] px-2.5 py-2 text-xs font-semibold text-[#D4AF37] hover:border-[#D4AF37] hover:bg-[#262626] transition-colors whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer" : "w-full inline-flex items-center justify-center gap-2 rounded-lg border border-[#D4AF37]/45 bg-[#1F1F1F] px-3 py-2.5 text-sm font-semibold text-[#D4AF37] hover:border-[#D4AF37] cursor-pointer",
		title: "تثبيت تطبيق KRYPTON FF",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Download, { className: "h-3.5 w-3.5 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "تثبيت التطبيق" })]
	});
	if (isIOS) return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
		type: "button",
		onClick: () => setShowIOSGuide(true),
		className: compact ? "inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#1F1F1F] px-2.5 py-2 text-xs font-semibold text-[#94A3B8] hover:border-[#D4AF37]/60 hover:text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer" : "w-full inline-flex items-center justify-center gap-2 rounded-lg border border-white/10 bg-[#1F1F1F] px-3 py-2.5 text-sm font-semibold text-[#F8FAFC] cursor-pointer",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Smartphone, { className: "h-3.5 w-3.5 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "تثبيت على iOS" })]
	}), showIOSGuide && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			dir: "rtl",
			className: "w-full max-w-sm rounded-2xl border border-white/10 bg-[#171717] p-5 shadow-2xl space-y-3 text-right",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center justify-between",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
						className: "font-display text-sm font-bold text-[#F8FAFC]",
						children: "تثبيت KRYPTON FF على iPhone / iPad"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => setShowIOSGuide(false),
						className: "rounded-lg p-1 text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer",
						"aria-label": "Close",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "h-4 w-4" })
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("ol", {
					className: "space-y-2 text-xs text-[#CBD5E1] leading-relaxed",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
						className: "flex items-center gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Share, { className: "h-4 w-4 text-[#D4AF37] shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "1. اضغط على زر المشاركة (Share) في متصفح Safari." })]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [
						"2. مرّر للأسفل واختر ",
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "إضافة إلى الشاشة الرئيسية (Add to Home Screen)" }),
						"."
					] })]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					onClick: () => setShowIOSGuide(false),
					className: "w-full rounded-lg bg-[#D4AF37] py-2 text-xs font-semibold text-[#171717] hover:bg-[#E5C158] cursor-pointer",
					children: "حسناً"
				})
			]
		})
	})] });
	return null;
}
// src/components/UserAvatar.tsx
var SIZE_CLASSES = {
	xs: "h-6 w-6 text-[10px]",
	sm: "h-8 w-8 text-xs",
	md: "h-10 w-10 text-sm",
	lg: "h-14 w-14 text-base",
	xl: "h-24 w-24 sm:h-28 sm:w-28 text-xl"
};
var SIZE_PIXELS = {
	xs: 24,
	sm: 32,
	md: 40,
	lg: 56,
	xl: 112
};
var ICON_SIZES = {
	xs: "h-3.5 w-3.5",
	sm: "h-4 w-4",
	md: "h-5 w-5",
	lg: "h-7 w-7",
	xl: "h-11 w-11"
};
function resolveAvatarSrc(src) {
	if (!src || typeof src !== "string") return null;
	const trimmed = src.trim();
	if (!trimmed) return null;
	if (trimmed.startsWith("/api/")) return apiUrl(trimmed);
	return trimmed;
}
var UserAvatar = ({ src, name, size = "sm", shape = "circle", className = "", fallbackSrc, showLoadingSpinner = true }) => {
	const normalizedSrc = resolveAvatarSrc(src);
	const normalizedFallback = resolveAvatarSrc(fallbackSrc);
	const pxSize = SIZE_PIXELS[size];
	const [activeSrc, setActiveSrc] = (0, import_react.useState)(normalizedSrc);
	const [loading, setLoading] = (0, import_react.useState)(Boolean(normalizedSrc));
	const [failed, setFailed] = (0, import_react.useState)(false);
	(0, import_react.useEffect)(() => {
		setActiveSrc(normalizedSrc);
		setFailed(false);
		setLoading(Boolean(normalizedSrc));
	}, [normalizedSrc]);
	const displayName = (name || "").trim();
	const lowerName = displayName.toLowerCase();
	const isGeneric = !displayName || lowerName === "guest" || lowerName === "gamer" || lowerName === "player" || lowerName === "user";
	const initial = isGeneric ? "" : displayName.charAt(0).toUpperCase();
	const radiusClass = shape === "circle" ? "rounded-full" : size === "xl" ? "rounded-2xl" : "rounded-xl";
	const handleError = () => {
		if (normalizedFallback && activeSrc !== normalizedFallback) {
			setActiveSrc(normalizedFallback);
			setLoading(true);
			setFailed(false);
			return;
		}
		setFailed(true);
		setLoading(false);
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: `relative overflow-hidden shrink-0 border border-[#00E5FF]/35 bg-[#0E1326] flex items-center justify-center select-none ${SIZE_CLASSES[size]} ${radiusClass} ${className}`,
		children: activeSrc && !failed ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [loading && showLoadingSpinner && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			"aria-hidden": "true",
			className: "absolute inset-0 z-10 bg-white/5 animate-pulse"
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
			src: activeSrc,
			alt: displayName || "Player",
			width: pxSize,
			height: pxSize,
			loading: "lazy",
			decoding: "async",
			referrerPolicy: "no-referrer",
			onLoad: () => setLoading(false),
			onError: handleError,
			className: `h-full w-full object-cover transition-opacity duration-200 ${loading ? "opacity-0" : "opacity-100"}`
		})] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "h-full w-full flex flex-col items-center justify-center bg-gradient-to-br from-[#0E1326] via-[#131c38] to-[#080B16] text-[#00E5FF]",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(User, { className: ICON_SIZES[size] }), !isGeneric && initial && size === "xl" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "text-[11px] font-mono-tabular mt-1 text-[#94A3B8]",
				children: initial
			})]
		})
	});
};
// src/components/Navbar.tsx
function Navbar({ activeView, currentUser, unreadNotifications, onOpenAuth, onSelectView, onOpenAdminDashboard }) {
	const [mobileMenuOpen, setMobileMenuOpen] = (0, import_react.useState)(false);
	const { lang, setLang, t } = useI18n();
	const handleViewClick = (view) => {
		setMobileMenuOpen(false);
		onSelectView(view);
	};
	const isAdmin = currentUser?.role === "admin";
	const displayName = currentUser?.fullName || currentUser?.username || "Player";
	const navItems = [
		{
			id: "home",
			label: t.nav.home
		},
		{
			id: "checker",
			label: t.nav.checker
		},
		{
			id: "pubg",
			label: t.nav.pubg
		},
		{
			id: "studio",
			label: t.nav.studio
		},
		{
			id: "complaints",
			label: t.nav.complaints
		}
	];
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
		className: "sticky top-0 z-40 border-b border-[#9333EA]/25 bg-[#080B16]/88 backdrop-blur-xl transition-colors pt-[env(safe-area-inset-top)] shadow-[0_6px_30px_-14px_rgba(147,51,234,0.45)]",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "mx-auto flex min-h-[60px] sm:min-h-[64px] max-w-7xl items-center justify-between gap-2 sm:gap-4 px-3 py-2.5 sm:px-6 sm:py-3",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					onClick: () => handleViewClick("home"),
					className: "min-w-0 shrink whitespace-nowrap focus-visible:outline-none cursor-pointer min-h-[40px] flex items-center",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(BrandLogo, {
						size: "sm",
						showWordmark: true
					})
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("nav", {
					"aria-label": "Primary Navigation",
					className: "hidden lg:flex items-center gap-1 rounded-2xl border border-white/10 bg-[#0E1326]/85 p-1 text-sm font-medium text-[#94A3B8]",
					children: navItems.map((item) => {
						const isActive = activeView === item.id;
						return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => handleViewClick(item.id),
							className: `relative whitespace-nowrap shrink-0 rounded-xl px-4 py-1.5 min-h-[36px] text-xs font-semibold transition-all cursor-pointer inline-flex items-center gap-1.5 ${isActive ? "bg-gradient-to-r from-[#9333EA]/35 to-[#00E5FF]/20 text-[#F8FAFC] border border-[#00E5FF]/45 shadow-[0_0_16px_-6px_rgba(0,229,255,0.45)]" : "border border-transparent hover:bg-white/5 hover:text-[#F8FAFC]"}`,
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: item.label }), item.id === "complaints" && unreadNotifications > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF3D9A] text-[#F8FAFC] text-[10px] font-bold font-mono-tabular",
								children: unreadNotifications
							})]
						}, item.id);
					})
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center gap-1.5 sm:gap-2 shrink-0",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LanguageDropdown, {
							lang,
							onSelectLang: setLang,
							compact: true
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "hidden sm:inline-flex",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PWAInstallButton, { compact: true })
						}),
						isAdmin && onOpenAdminDashboard && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => {
								setMobileMenuOpen(false);
								onOpenAdminDashboard();
							},
							className: "hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-[#9333EA]/45 bg-[#131A35] px-3 py-2 text-xs font-semibold text-[#F8FAFC] hover:border-[#00E5FF] hover:bg-[#192244] transition-colors whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LayoutDashboard, { className: "h-3.5 w-3.5 shrink-0 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.nav.admin })]
						}),
						currentUser && unreadNotifications > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => handleViewClick("complaints"),
							"aria-label": "Unread notifications",
							className: "hidden min-[380px]:inline-flex relative items-center justify-center rounded-xl border border-[#FF3D9A]/45 bg-[#0E1326] p-2 text-[#FF3D9A] hover:border-[#FF3D9A] min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px] cursor-pointer",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Bell, { className: "h-4 w-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#FF3D9A] text-[#F8FAFC] text-[10px] font-bold font-mono-tabular flex items-center justify-center",
								children: unreadNotifications
							})]
						}),
						currentUser ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => handleViewClick("account"),
							className: `inline-flex items-center gap-2 rounded-xl border px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-semibold transition-all whitespace-nowrap shrink-0 min-h-[38px] sm:min-h-[40px] cursor-pointer ${activeView === "account" ? "border-[#00E5FF] bg-[#00E5FF]/12 text-[#00E5FF] ring-1 ring-[#00E5FF]/35" : "border-white/15 bg-[#0E1326] text-[#F8FAFC] hover:border-[#9333EA]/60 hover:bg-[#131A35]"}`,
							title: displayName,
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(UserAvatar, {
								src: currentUser.avatarUrl,
								fallbackSrc: currentUser.previousAvatarUrl || void 0,
								name: displayName,
								size: "xs",
								shape: "circle",
								className: "border-[#00E5FF]/60"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "hidden min-[380px]:inline max-w-[96px] sm:max-w-[140px] truncate",
								children: displayName
							})]
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => onOpenAuth("login"),
							className: "krypton-btn-neon inline-flex items-center gap-1.5 sm:gap-2 rounded-xl px-3 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 min-h-[38px] min-w-[38px] sm:min-h-[40px] justify-center cursor-pointer",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(User, { className: "h-4 w-4 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "hidden min-[360px]:inline",
								children: t.nav.signIn
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							"aria-label": mobileMenuOpen ? "Close menu" : "Open menu",
							onClick: () => setMobileMenuOpen((prev) => !prev),
							className: "inline-flex lg:hidden items-center justify-center rounded-xl border border-white/15 bg-[#0E1326] p-2 text-[#F8FAFC] hover:border-[#00E5FF]/60 min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px] cursor-pointer",
							children: mobileMenuOpen ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "h-5 w-5" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Menu, { className: "h-5 w-5" })
						})
					]
				})
			]
		}), mobileMenuOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "lg:hidden border-t border-[#9333EA]/25 bg-[#080B16]/98 px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain space-y-2 animate-in slide-in-from-top-2 duration-200",
			children: [
				currentUser && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					onClick: () => handleViewClick("account"),
					className: `w-full flex items-center gap-3 rounded-xl p-3 border text-start cursor-pointer transition-colors min-h-[52px] ${activeView === "account" ? "border-[#00E5FF] bg-[#00E5FF]/12 text-[#00E5FF]" : "border-white/10 bg-white/5 text-[#F8FAFC]"}`,
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(UserAvatar, {
						src: currentUser.avatarUrl,
						fallbackSrc: currentUser.previousAvatarUrl || void 0,
						name: displayName,
						size: "sm",
						shape: "circle",
						className: "border-[#00E5FF]"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex-1 min-w-0",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "font-bold text-sm truncate",
							children: displayName
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "text-[11px] text-[#94A3B8] truncate",
							children: t.nav.account
						})]
					})]
				}),
				navItems.map((item) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					onClick: () => handleViewClick(item.id),
					className: `w-full text-start flex items-center justify-between rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm font-medium cursor-pointer border ${activeView === item.id ? "bg-[#9333EA]/20 border-[#00E5FF]/45 text-[#00E5FF]" : "border-transparent text-[#F8FAFC] hover:bg-[#0E1326]"}`,
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: item.label }), item.id === "complaints" && unreadNotifications > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "rounded-full bg-[#FF3D9A] text-[#F8FAFC] px-2 py-0.5 text-xs font-bold font-mono-tabular",
						children: unreadNotifications
					})]
				}, item.id)),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "pt-1",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LanguageDropdown, {
						lang,
						onSelectLang: setLang,
						fullWidth: true
					})
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(PWAInstallButton, {}),
				isAdmin && onOpenAdminDashboard && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					onClick: () => {
						setMobileMenuOpen(false);
						onOpenAdminDashboard();
					},
					className: "w-full text-start flex items-center gap-2 rounded-xl border border-[#9333EA]/40 bg-[#131A35] px-3.5 py-2.5 min-h-[44px] text-sm font-semibold text-[#F8FAFC] cursor-pointer",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LayoutDashboard, { className: "h-4 w-4 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: t.nav.admin })]
				}),
				!currentUser && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "pt-2 border-t border-white/10 flex gap-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => {
							setMobileMenuOpen(false);
							onOpenAuth("login");
						},
						className: "flex-1 rounded-xl border border-white/15 py-2.5 min-h-[44px] text-sm font-medium text-[#F8FAFC] cursor-pointer text-center",
						children: t.nav.signIn
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => {
							setMobileMenuOpen(false);
							onOpenAuth("register");
						},
						className: "krypton-btn-neon flex-1 rounded-xl py-2.5 min-h-[44px] text-sm font-semibold cursor-pointer text-center",
						children: lang === "ar" ? "إنشاء حساب" : lang === "fr" ? "Créer un compte" : "Register"
					})]
				})
			]
		})]
	});
}
// src/components/Skeletons.tsx
var ViewCardSkeleton = () => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
	"aria-busy": "true",
	"aria-label": "Loading content",
	className: "mx-auto w-full min-w-0 max-w-6xl px-4 sm:px-6 lg:px-8 py-10 space-y-6 animate-pulse",
	children: [
		/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "h-44 sm:h-52 w-full rounded-3xl bg-[#0E1326]/90 border border-white/10" }),
		/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "grid grid-cols-1 md:grid-cols-3 gap-4",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "h-28 w-full rounded-2xl bg-[#0E1326]/80 border border-white/10" }),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "h-28 w-full rounded-2xl bg-[#0E1326]/80 border border-white/10" }),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "h-28 w-full rounded-2xl bg-[#0E1326]/80 border border-white/10" })
			]
		}),
		/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "grid grid-cols-1 lg:grid-cols-2 gap-4",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "h-56 w-full rounded-2xl bg-[#0E1326]/75 border border-white/10" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "h-56 w-full rounded-2xl bg-[#0E1326]/75 border border-white/10" })]
		})
	]
});
// src/components/WelcomeGate.tsx
var MOBILE_INTRO_VIDEO_SRC = "/assets/aistudio/krypton-intro.mp4";
var DESKTOP_INTRO_VIDEO_SRC = "/assets/aistudio/krypton-intro-desktop.mp4";
var FALLBACK_INTRO_VIDEO_SRC = "/assets/aistudio/Krypton_logo_reveal_animation_1d7df2b2_813b6628.mp4";
var STATIC_FALLBACK_IMAGE_SRC = "/assets/aistudio/krypton-intro-poster.webp";
var DESKTOP_FALLBACK_IMAGE_SRC = "/assets/aistudio/krypton-intro-poster-desktop.webp";
var FADE_DURATION_MS = 320;
var INITIAL_LOAD_TIMEOUT_MS = 7500;
var STALL_TIMEOUT_MS = 4e3;
var MAX_INTRO_DURATION_MS = 12e3;
var BLOCKED_AUTOPLAY_GRACE_MS = 4500;
var DESKTOP_MEDIA_QUERY = "(min-width: 640px) and (orientation: landscape)";
function getInitialIsDesktop() {
	if (typeof window === "undefined") return false;
	return window.matchMedia(DESKTOP_MEDIA_QUERY).matches;
}
function prefersReducedMotion() {
	if (typeof window === "undefined" || !window.matchMedia) return false;
	return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
function isDataSaverEnabled() {
	if (typeof navigator === "undefined") return false;
	const conn = navigator.connection;
	return Boolean(conn?.saveData);
}
function WelcomeGate({ onEnterPlatform }) {
	const videoRef = (0, import_react.useRef)(null);
	const finishedRef = (0, import_react.useRef)(false);
	const hasPlayedFrameRef = (0, import_react.useRef)(false);
	const fallbackStepRef = (0, import_react.useRef)(0);
	const retryCountRef = (0, import_react.useRef)(0);
	const blockedTimerRef = (0, import_react.useRef)(null);
	const initialTimeoutRef = (0, import_react.useRef)(null);
	const stallTimerRef = (0, import_react.useRef)(null);
	const maxTimerRef = (0, import_react.useRef)(null);
	const fadeTimerRef = (0, import_react.useRef)(null);
	const [initialIsDesktop] = (0, import_react.useState)(getInitialIsDesktop);
	const [skipVideo] = (0, import_react.useState)(() => prefersReducedMotion() || isDataSaverEnabled());
	const [hasBootPoster] = (0, import_react.useState)(() => typeof document !== "undefined" ? Boolean(document.getElementById("krypton-boot-poster")) : false);
	const [videoSrc, setVideoSrc] = (0, import_react.useState)(() => getInitialIsDesktop() ? DESKTOP_INTRO_VIDEO_SRC : MOBILE_INTRO_VIDEO_SRC);
	const [fadingOut, setFadingOut] = (0, import_react.useState)(false);
	const [hasFrame, setHasFrame] = (0, import_react.useState)(false);
	const [autoplayBlocked, setAutoplayBlocked] = (0, import_react.useState)(false);
	const clearTimers = (0, import_react.useCallback)(() => {
		if (blockedTimerRef.current !== null) {
			window.clearTimeout(blockedTimerRef.current);
			blockedTimerRef.current = null;
		}
		if (initialTimeoutRef.current !== null) {
			window.clearTimeout(initialTimeoutRef.current);
			initialTimeoutRef.current = null;
		}
		if (stallTimerRef.current !== null) {
			window.clearTimeout(stallTimerRef.current);
			stallTimerRef.current = null;
		}
		if (maxTimerRef.current !== null) {
			window.clearTimeout(maxTimerRef.current);
			maxTimerRef.current = null;
		}
		if (fadeTimerRef.current !== null) {
			window.clearTimeout(fadeTimerRef.current);
			fadeTimerRef.current = null;
		}
	}, []);
	const finishIntro = (0, import_react.useCallback)(() => {
		if (finishedRef.current) return;
		finishedRef.current = true;
		clearTimers();
		setFadingOut(true);
		const bootPoster = document.getElementById("krypton-boot-poster");
		if (bootPoster) bootPoster.style.opacity = "0";
		fadeTimerRef.current = window.setTimeout(() => {
			document.getElementById("krypton-boot-poster")?.remove();
			onEnterPlatform();
		}, FADE_DURATION_MS);
	}, [clearTimers, onEnterPlatform]);
	const clearStallTimer = (0, import_react.useCallback)(() => {
		if (stallTimerRef.current !== null) {
			window.clearTimeout(stallTimerRef.current);
			stallTimerRef.current = null;
		}
	}, []);
	const scheduleStallTimeout = (0, import_react.useCallback)(() => {
		if (finishedRef.current || stallTimerRef.current !== null) return;
		stallTimerRef.current = window.setTimeout(() => {
			stallTimerRef.current = null;
			if (finishedRef.current) return;
			const el = videoRef.current;
			if (el && !el.paused && !el.ended && el.readyState >= 3) return;
			finishIntro();
		}, STALL_TIMEOUT_MS);
	}, [finishIntro]);
	const enforceSilentInlineAttrs = (0, import_react.useCallback)((el) => {
		el.muted = true;
		el.defaultMuted = true;
		el.volume = 0;
		el.playsInline = true;
		el.loop = false;
		el.setAttribute("muted", "");
		el.setAttribute("playsinline", "");
		el.setAttribute("webkit-playsinline", "");
		el.setAttribute("autoplay", "");
		el.removeAttribute("loop");
	}, []);
	const attemptPlay = (0, import_react.useCallback)((el, fromUserGesture = false) => {
		if (!el || finishedRef.current || skipVideo) return;
		enforceSilentInlineAttrs(el);
		if (!el.paused && !el.ended) {
			setAutoplayBlocked(false);
			return;
		}
		const playPromise = el.play();
		if (playPromise && typeof playPromise.then === "function") playPromise.then(() => {
			if (finishedRef.current) return;
			setAutoplayBlocked(false);
			if (blockedTimerRef.current !== null) {
				window.clearTimeout(blockedTimerRef.current);
				blockedTimerRef.current = null;
			}
		}).catch((err) => {
			if (finishedRef.current) return;
			if ((err && typeof err === "object" && "name" in err ? String(err.name) : "") === "NotAllowedError" && (el.readyState >= 2 || fromUserGesture)) {
				setAutoplayBlocked(true);
				if (blockedTimerRef.current === null) blockedTimerRef.current = window.setTimeout(() => {
					finishIntro();
				}, BLOCKED_AUTOPLAY_GRACE_MS);
			}
		});
	}, [
		enforceSilentInlineAttrs,
		finishIntro,
		skipVideo
	]);
	(0, import_react.useEffect)(() => {
		if (!skipVideo) return;
		const t = window.setTimeout(() => finishIntro(), 450);
		return () => window.clearTimeout(t);
	}, [finishIntro, skipVideo]);
	(0, import_react.useEffect)(() => {
		const html = document.documentElement;
		const body = document.body;
		const savedScrollY = window.scrollY;
		const prevHtmlStyles = {
			overflow: html.style.overflow,
			overscrollBehavior: html.style.overscrollBehavior,
			touchAction: html.style.touchAction
		};
		const prevBodyStyles = {
			overflow: body.style.overflow,
			overscrollBehavior: body.style.overscrollBehavior,
			touchAction: body.style.touchAction,
			position: body.style.position,
			top: body.style.top,
			left: body.style.left,
			right: body.style.right,
			width: body.style.width,
			height: body.style.height
		};
		html.style.overflow = "hidden";
		html.style.overscrollBehavior = "none";
		html.style.touchAction = "none";
		body.style.overflow = "hidden";
		body.style.overscrollBehavior = "none";
		body.style.touchAction = "none";
		body.style.position = "fixed";
		body.style.top = `-${savedScrollY}px`;
		body.style.left = "0";
		body.style.right = "0";
		body.style.width = "100%";
		body.style.height = "100%";
		const preventMove = (e) => {
			e.preventDefault();
		};
		const preventScrollKey = (e) => {
			if (e.key === "ArrowUp" || e.key === "ArrowDown" || e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === " " || e.key === "Spacebar" || e.key === "PageUp" || e.key === "PageDown") e.preventDefault();
		};
		window.addEventListener("touchmove", preventMove, { passive: false });
		window.addEventListener("wheel", preventMove, { passive: false });
		window.addEventListener("keydown", preventScrollKey, { passive: false });
		const handleVisibility = () => {
			if (document.visibilityState === "visible" && !finishedRef.current) attemptPlay(videoRef.current);
		};
		document.addEventListener("visibilitychange", handleVisibility);
		if (!skipVideo) {
			attemptPlay(videoRef.current);
			initialTimeoutRef.current = window.setTimeout(() => {
				initialTimeoutRef.current = null;
				if (!hasPlayedFrameRef.current && !finishedRef.current) finishIntro();
			}, INITIAL_LOAD_TIMEOUT_MS);
			maxTimerRef.current = window.setTimeout(() => {
				maxTimerRef.current = null;
				finishIntro();
			}, MAX_INTRO_DURATION_MS);
		}
		return () => {
			clearTimers();
			document.removeEventListener("visibilitychange", handleVisibility);
			window.removeEventListener("touchmove", preventMove);
			window.removeEventListener("wheel", preventMove);
			window.removeEventListener("keydown", preventScrollKey);
			html.style.overflow = prevHtmlStyles.overflow;
			html.style.overscrollBehavior = prevHtmlStyles.overscrollBehavior;
			html.style.touchAction = prevHtmlStyles.touchAction;
			body.style.overflow = prevBodyStyles.overflow;
			body.style.overscrollBehavior = prevBodyStyles.overscrollBehavior;
			body.style.touchAction = prevBodyStyles.touchAction;
			body.style.position = prevBodyStyles.position;
			body.style.top = prevBodyStyles.top;
			body.style.left = prevBodyStyles.left;
			body.style.right = prevBodyStyles.right;
			body.style.width = prevBodyStyles.width;
			body.style.height = prevBodyStyles.height;
			window.scrollTo(0, savedScrollY);
		};
	}, [
		attemptPlay,
		clearTimers,
		finishIntro,
		skipVideo
	]);
	const markFrameReady = (0, import_react.useCallback)(() => {
		clearStallTimer();
		if (!hasPlayedFrameRef.current) {
			hasPlayedFrameRef.current = true;
			setHasFrame(true);
			const bootPoster = document.getElementById("krypton-boot-poster");
			if (bootPoster) bootPoster.style.opacity = "0";
			if (initialTimeoutRef.current !== null) {
				window.clearTimeout(initialTimeoutRef.current);
				initialTimeoutRef.current = null;
			}
		}
	}, [clearStallTimer]);
	const handleVideoError = (0, import_react.useCallback)(() => {
		if (finishedRef.current) return;
		clearStallTimer();
		if (fallbackStepRef.current === 0 && videoSrc === DESKTOP_INTRO_VIDEO_SRC) {
			fallbackStepRef.current = 1;
			retryCountRef.current += 1;
			setVideoSrc(MOBILE_INTRO_VIDEO_SRC);
			return;
		}
		if (fallbackStepRef.current <= 1 && videoSrc !== FALLBACK_INTRO_VIDEO_SRC && retryCountRef.current < 2) {
			fallbackStepRef.current = 2;
			retryCountRef.current += 1;
			setVideoSrc(FALLBACK_INTRO_VIDEO_SRC);
			return;
		}
		finishIntro();
	}, [
		clearStallTimer,
		finishIntro,
		videoSrc
	]);
	const handleTimeUpdate = (0, import_react.useCallback)(() => {
		const el = videoRef.current;
		if (!el || finishedRef.current) return;
		if (el.currentTime > .02 || el.readyState >= 2) markFrameReady();
		if (Number.isFinite(el.duration) && el.duration > 1 && el.currentTime >= el.duration - .1) finishIntro();
	}, [finishIntro, markFrameReady]);
	const handleManualStart = (0, import_react.useCallback)(() => {
		attemptPlay(videoRef.current, true);
	}, [attemptPlay]);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		"aria-label": "KRYPTON FF Intro",
		className: `fixed inset-0 z-[100] h-[100dvh] w-screen overflow-hidden overscroll-none select-none transition-opacity ease-out ${hasBootPoster && !hasFrame ? "bg-transparent" : "bg-[#05080E]"} ${fadingOut ? "opacity-0 pointer-events-none" : "opacity-100"}`,
		style: { transitionDuration: `${FADE_DURATION_MS}ms` },
		children: [
			!hasBootPoster && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("picture", {
				className: "pointer-events-none absolute inset-0 z-0 block h-full w-full opacity-100",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("source", {
					media: DESKTOP_MEDIA_QUERY,
					srcSet: DESKTOP_FALLBACK_IMAGE_SRC,
					type: "image/webp"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
					src: STATIC_FALLBACK_IMAGE_SRC,
					alt: "KRYPTON FF",
					fetchPriority: "high",
					decoding: "sync",
					width: initialIsDesktop ? 1280 : 720,
					height: initialIsDesktop ? 720 : 1280,
					className: "h-full w-full object-cover object-center opacity-100"
				})]
			}),
			!skipVideo && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("video", {
				ref: videoRef,
				src: videoSrc,
				poster: initialIsDesktop ? DESKTOP_FALLBACK_IMAGE_SRC : STATIC_FALLBACK_IMAGE_SRC,
				autoPlay: true,
				muted: true,
				playsInline: true,
				preload: "metadata",
				controls: false,
				draggable: false,
				disablePictureInPicture: true,
				disableRemotePlayback: true,
				onLoadedMetadata: () => attemptPlay(videoRef.current),
				onLoadedData: () => {
					markFrameReady();
					attemptPlay(videoRef.current);
				},
				onCanPlay: () => {
					markFrameReady();
					attemptPlay(videoRef.current);
				},
				onCanPlayThrough: () => {
					clearStallTimer();
					attemptPlay(videoRef.current);
				},
				onPlaying: () => {
					markFrameReady();
					setAutoplayBlocked(false);
				},
				onWaiting: scheduleStallTimeout,
				onStalled: scheduleStallTimeout,
				onTimeUpdate: handleTimeUpdate,
				onEnded: finishIntro,
				onError: handleVideoError,
				className: `pointer-events-none relative z-10 block h-full w-full select-none object-center bg-[#05080E] opacity-100 ${initialIsDesktop && videoSrc !== DESKTOP_INTRO_VIDEO_SRC ? "object-contain" : "object-cover"}`
			}),
			autoplayBlocked && !fadingOut && !skipVideo && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				type: "button",
				onClick: handleManualStart,
				"aria-label": "Play intro video",
				className: "pointer-events-auto absolute inset-0 z-30 flex items-center justify-center bg-black/35 cursor-pointer",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "flex h-16 w-16 items-center justify-center rounded-full border border-[#00E5FF]/60 bg-[#05080E]/85 text-[#00FF87] shadow-[0_0_28px_rgba(0,229,255,0.45)]",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Play, { className: "h-7 w-7 translate-x-0.5 fill-current" })
				})
			})
		]
	});
}
// src/lib/firebase.ts
var firebase_exports = /* @__PURE__ */ __exportAll({
	OperationType: () => OperationType,
	auth: () => auth,
	buildFirebaseActionCodeSettings: () => buildFirebaseActionCodeSettings,
	buildVerificationContinueUrl: () => buildVerificationContinueUrl,
	db: () => db,
	firebaseApp: () => firebaseApp,
	handleFirestoreError: () => handleFirestoreError,
	mapFirebaseAuthError: () => mapFirebaseAuthError,
	sendFirebaseVerificationEmailWithFallback: () => sendFirebaseVerificationEmailWithFallback,
	syncVerifiedUserToFirestore: () => syncVerifiedUserToFirestore
});
var envProjectId = "glass-booking-v1w5c".trim();
var envDatabaseId = "ai-studio-kryptonff-d90b9788-9a34-42f0-a5be-ac89ac048a05".trim();
var resolvedProjectId = envProjectId;
var resolvedDatabaseId = envDatabaseId;
var resolvedFirebaseConfig = {
	apiKey: "AIzaSyCqAPWytjlx9Qy6mE8-KxfHFGlctZ2Tq7g".trim(),
	authDomain: "glass-booking-v1w5c.firebaseapp.com".trim(),
	projectId: resolvedProjectId,
	storageBucket: "glass-booking-v1w5c.firebasestorage.app".trim(),
	messagingSenderId: "869606639882".trim(),
	appId: "1:869606639882:web:e563b7d934a89a5f7092f3".trim(),
	firestoreDatabaseId: resolvedDatabaseId
};
var firebaseApp = getApps().length ? getApp() : initializeApp(resolvedFirebaseConfig);
var auth = getAuth(firebaseApp);
function createFirestoreInstance() {
	const databaseId = resolvedFirebaseConfig.firestoreDatabaseId;
	const firestoreSettings = {
		experimentalForceLongPolling: true,
		ignoreUndefinedProperties: true
	};
	try {
		return databaseId ? initializeFirestore(firebaseApp, firestoreSettings, databaseId) : initializeFirestore(firebaseApp, firestoreSettings);
	} catch {
		return databaseId ? getFirestore(firebaseApp, databaseId) : getFirestore(firebaseApp);
	}
}
var db = createFirestoreInstance();
var OperationType = /* @__PURE__ */ function(OperationType) {
	OperationType["CREATE"] = "create";
	OperationType["UPDATE"] = "update";
	OperationType["DELETE"] = "delete";
	OperationType["LIST"] = "list";
	OperationType["GET"] = "get";
	OperationType["WRITE"] = "write";
	return OperationType;
}({});
function handleFirestoreError(error, operationType, path) {
	const errInfo = {
		error: error instanceof Error ? error.message : String(error),
		authInfo: {
			userId: auth.currentUser?.uid,
			email: auth.currentUser?.email,
			emailVerified: auth.currentUser?.emailVerified,
			isAnonymous: auth.currentUser?.isAnonymous,
			tenantId: auth.currentUser?.tenantId,
			providerInfo: auth.currentUser?.providerData?.map((provider) => ({
				providerId: provider.providerId,
				email: provider.email
			})) || []
		},
		operationType,
		path
	};
	console.error("Firestore Error: ", JSON.stringify(errInfo));
	throw new Error(JSON.stringify(errInfo));
}
function buildVerificationContinueUrl() {
	if (typeof window === "undefined") return "https://krypton-ff-v3-chi.vercel.app/?authAction=verify-email";
	return `${window.location.origin}/?authAction=verify-email`;
}
function buildFirebaseActionCodeSettings() {
	return {
		url: buildVerificationContinueUrl(),
		handleCodeInApp: true
	};
}
async function sendFirebaseVerificationEmailWithFallback(user) {
	try {
		await sendEmailVerification(user, buildFirebaseActionCodeSettings());
		return { usedCustomContinueUrl: true };
	} catch (err) {
		const code = err?.code || "";
		if (code === "auth/unauthorized-continue-uri" || code === "auth/invalid-continue-uri" || code === "auth/missing-continue-uri") {
			await sendEmailVerification(user);
			return { usedCustomContinueUrl: false };
		}
		throw err;
	}
}
async function syncVerifiedUserToFirestore(params) {
	const current = auth.currentUser;
	if (!current || current.uid !== params.uid || !current.emailVerified) return;
	const profilePath = `users/${params.uid}`;
	const privatePath = `users/${params.uid}/private/info`;
	const cleanName = params.displayName.trim().slice(0, 80) || "KRYPTON Player";
	const cleanUid = params.favoriteUid && /^\d{6,12}$/.test(params.favoriteUid.trim()) ? params.favoriteUid.trim() : void 0;
	try {
		const userRef = Ye(db, "users", params.uid);
		const existingSnap = await getDoc(userRef);
		const safeDisplayName = cleanName.length >= 2 ? cleanName : `${cleanName} FF`;
		if (existingSnap.exists()) await updateDoc(userRef, {
			displayName: safeDisplayName,
			emailVerified: true,
			...cleanUid ? { favoriteUid: cleanUid } : {},
			updatedAt: serverTimestamp()
		});
		else await setDoc(userRef, {
			uid: params.uid,
			displayName: safeDisplayName,
			emailVerified: true,
			...cleanUid ? { favoriteUid: cleanUid } : {},
			createdAt: serverTimestamp(),
			updatedAt: serverTimestamp()
		});
	} catch (error) {
		handleFirestoreError(error, "write", profilePath);
	}
	try {
		const cleanPhone = params.phone?.trim().slice(0, 25);
		await setDoc(Ye(db, "users", params.uid, "private", "info"), {
			uid: params.uid,
			email: params.email.trim().toLowerCase().slice(0, 120),
			...cleanPhone ? { phone: cleanPhone } : {},
			updatedAt: serverTimestamp()
		}, { merge: true });
	} catch (error) {
		handleFirestoreError(error, "write", privatePath);
	}
}
function mapFirebaseAuthError(err, lang = "ar") {
	const code = typeof err?.code === "string" ? String(err.code) : "";
	const messages = {
		"auth/email-already-in-use": {
			ar: "يوجد حساب مسجّل بهذا البريد الإلكتروني مسبقاً.",
			en: "An account with this email already exists.",
			fr: "Un compte avec cette adresse e-mail existe déjà."
		},
		"auth/invalid-email": {
			ar: "صيغة البريد الإلكتروني غير صحيحة.",
			en: "Invalid email address format.",
			fr: "Format d'adresse e-mail invalide."
		},
		"auth/weak-password": {
			ar: "كلمة المرور ضعيفة ولا تستوفي الحد الأدنى للأمان.",
			en: "Password is too weak.",
			fr: "Mot de passe trop faible."
		},
		"auth/password-does-not-meet-requirements": {
			ar: "كلمة المرور لا تستوفي جميع شروط Firebase المطلوبة أعلاه.",
			en: "Password does not meet all required Firebase policy rules.",
			fr: "Le mot de passe ne respecte pas toutes les exigences Firebase requises."
		},
		"auth/wrong-password": {
			ar: "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
			en: "Incorrect email or password.",
			fr: "E-mail ou mot de passe incorrect."
		},
		"auth/invalid-credential": {
			ar: "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
			en: "Invalid email or password.",
			fr: "Identifiants invalides."
		},
		"auth/user-not-found": {
			ar: "لا يوجد حساب مسجّل بهذا البريد الإلكتروني.",
			en: "No account found with this email.",
			fr: "Aucun compte trouvé avec cet e-mail."
		},
		"auth/user-disabled": {
			ar: "تم تعطيل هذا الحساب. تواصل مع الدعم الفني.",
			en: "This account has been disabled.",
			fr: "Ce compte a été désactivé."
		},
		"auth/too-many-requests": {
			ar: "تم إرسال عدد كبير من الطلبات. يرجى الانتظار قليلاً ثم المحاولة مرة أخرى.",
			en: "Too many requests. Please wait a moment before trying again.",
			fr: "Trop de requêtes. Veuillez patienter avant de réessayer."
		},
		"auth/network-request-failed": {
			ar: "تعذّر الاتصال بخوادم Firebase بسبب مشكلة في الشبكة. تحقق من اتصالك بالإنترنت.",
			en: "Network error communicating with Firebase. Check your internet connection.",
			fr: "Erreur réseau lors de la connexion à Firebase."
		},
		"auth/expired-action-code": {
			ar: "انتهت صلاحية رابط التحقق أو استعادة كلمة المرور. يرجى طلب رابط جديد.",
			en: "This verification or reset link has expired. Please request a new one.",
			fr: "Ce lien a expiré. Veuillez en demander un nouveau."
		},
		"auth/invalid-action-code": {
			ar: "رابط التحقق غير صالح أو تم استخدامه مسبقاً.",
			en: "This verification link is invalid or has already been used.",
			fr: "Ce lien est invalide ou a déjà été utilisé."
		},
		"auth/requires-recent-login": {
			ar: "يرجى تسجيل الدخول مجدداً لإتمام هذه العملية.",
			en: "Please sign in again to complete this action.",
			fr: "Veuillez vous reconnecter pour continuer."
		},
		"auth/operation-not-allowed": {
			ar: "طريقة تسجيل الدخول هذه غير مفعّلة في إعدادات Firebase Console (Authentication > Sign-in method).",
			en: "This sign-in method is not enabled in Firebase Console (Authentication > Sign-in method).",
			fr: "Cette méthode de connexion n'est pas activée dans Firebase Console (Authentication > Sign-in method)."
		},
		"auth/popup-closed-by-user": {
			ar: "تم إلغاء تسجيل الدخول عبر Google قبل إكماله.",
			en: "Google sign-in was cancelled before completion.",
			fr: "La connexion avec Google a été annulée."
		},
		"auth/cancelled-popup-request": {
			ar: "تم إلغاء طلب نافذة Google السابق. يرجى المحاولة مرة أخرى.",
			en: "Previous Google sign-in request was cancelled. Please try again.",
			fr: "La demande de connexion précédente a été annulée. Veuillez réessayer."
		},
		"auth/popup-blocked": {
			ar: "حظر المتصفح نافذة Google المنبثقة. يرجى السماح بالنوافذ المنبثقة ثم المحاولة مجدداً.",
			en: "Pop-up was blocked by your browser. Please allow pop-ups and try again.",
			fr: "La fenêtre contextuelle a été bloquée par votre navigateur. Veuillez autoriser les pop-ups."
		},
		"auth/unauthorized-domain": {
			ar: "هذا النطاق غير مضاف في Authorized domains ضمن Firebase Console > Authentication > Settings.",
			en: "This domain is not allowlisted in Firebase Console > Authentication > Settings > Authorized domains.",
			fr: "Ce domaine n'est pas autorisé dans Firebase Console > Authentication > Settings > Authorized domains."
		},
		"auth/account-exists-with-different-credential": {
			ar: "يوجد حساب مسجّل مسبقاً بنفس البريد الإلكتروني بطريقة دخول مختلفة. يرجى تسجيل الدخول بالبريد وكلمة المرور.",
			en: "An account already exists with this email using a different sign-in method. Sign in with email and password.",
			fr: "Un compte existe déjà avec cet e-mail via une autre méthode. Connectez-vous par e-mail et mot de passe."
		}
	};
	if (code && messages[code]) return messages[code][lang];
	if (err instanceof Error && err.message) return err.message;
	return lang === "ar" ? "حدث خطأ غير متوقع في المصادقة." : lang === "fr" ? "Erreur d'authentification inattendue." : "Unexpected authentication error.";
}
// src/lib/pushClient.ts
var FCM_SW_URL = "/firebase-messaging-sw.js";
var FCM_SW_SCOPE = "/firebase-cloud-messaging-push-scope";
var seenForegroundIds = /* @__PURE__ */ new Map();
function detectPushCapabilities() {
	if (typeof window === "undefined" || typeof navigator === "undefined") return {
		supported: false,
		permission: "unsupported",
		platform: "web",
		browser: "unknown",
		isStandalonePwa: false,
		isIosNonStandalone: false,
		reason: "بيئة الخادم لا تدعم إشعارات المتصفح."
	};
	const ua = navigator.userAgent || "";
	const isAndroid = /Android/i.test(ua);
	const isIos = /iPad|iPhone|iPod/i.test(ua) || navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
	const isWindows = /Windows/i.test(ua);
	const isMac = /Macintosh|Mac OS X/i.test(ua) && !isIos;
	const isLinux = /Linux/i.test(ua) && !isAndroid;
	const platform = isAndroid ? "android" : isIos ? "ios" : isWindows ? "windows" : isMac ? "macos" : isLinux ? "linux" : "web";
	const browser = /SamsungBrowser/i.test(ua) ? "samsung_internet" : /Edg\//i.test(ua) ? "edge" : /Firefox\//i.test(ua) ? "firefox" : /Chrome\//i.test(ua) && !/Edg\//i.test(ua) ? "chrome" : /Safari\//i.test(ua) && !/Chrome\//i.test(ua) ? "safari" : "browser";
	const isStandalonePwa = Boolean(navigator.standalone) || window.matchMedia?.("(display-mode: standalone)").matches === true;
	const isIosNonStandalone = isIos && !isStandalonePwa;
	if (!window.isSecureContext && window.location.hostname !== "localhost") return {
		supported: false,
		permission: "unsupported",
		platform,
		browser,
		isStandalonePwa,
		isIosNonStandalone,
		reason: "تتطلب إشعارات الويب اتصالاً آمناً عبر HTTPS."
	};
	if (isIosNonStandalone) return {
		supported: false,
		permission: "Notification" in window ? Notification.permission : "unsupported",
		platform,
		browser,
		isStandalonePwa,
		isIosNonStandalone: true,
		reason: "على أجهزة iPhone / iPad، يجب أولاً تثبيت التطبيق عبر \"إضافة إلى الشاشة الرئيسية\" (iOS 16.4+) لتفعيل إشعارات Web Push."
	};
	if (!("Notification" in window && "serviceWorker" in navigator && "PushManager" in window)) return {
		supported: false,
		permission: "unsupported",
		platform,
		browser,
		isStandalonePwa,
		isIosNonStandalone,
		reason: "هذا المتصفح لا يدعم Web Push Notifications أو Service Workers."
	};
	return {
		supported: true,
		permission: Notification.permission,
		platform,
		browser,
		isStandalonePwa,
		isIosNonStandalone: false
	};
}
async function fetchPublicPushConfig() {
	return apiJson("/api/push/config");
}
async function fetchMyPushDevices(authToken) {
	const res = await apiJson("/api/push/my-devices", { headers: getAuthHeaders(authToken) });
	return Array.isArray(res?.devices) ? res.devices : [];
}
async function resolveMessagingInstance() {
	if (!await isWindowSupported().catch(() => false)) return null;
	return getMessagingInWindow(firebaseApp);
}
async function registerFcmServiceWorker() {
	const registration = await navigator.serviceWorker.register(FCM_SW_URL, { scope: FCM_SW_SCOPE });
	await registration.update().catch(() => {});
	return registration;
}
async function enablePushNotifications(params = {}) {
	const cap = detectPushCapabilities();
	if (!cap.supported) return {
		ok: false,
		permission: cap.permission,
		error: cap.reason || "المتصفح الحالي لا يدعم الإشعارات."
	};
	const messaging = await resolveMessagingInstance();
	if (!messaging) return {
		ok: false,
		permission: cap.permission,
		error: "Firebase Cloud Messaging غير مدعوم في هذا المتصفح."
	};
	const vapidKey = (await fetchPublicPushConfig().catch(() => null))?.vapidPublicKey || "";
	if (!vapidKey || vapidKey.length < 20) return {
		ok: false,
		permission: cap.permission,
		error: "مفتاح Web Push VAPID غير مضبوط حالياً في إعدادات المشروع (VITE_FIREBASE_VAPID_KEY). تواصل مع الإدارة لإتمام التهيئة."
	};
	const permission = await Notification.requestPermission();
	if (permission !== "granted") return {
		ok: false,
		permission,
		error: permission === "denied" ? "تم رفض إذن الإشعارات من المتصفح. يمكنك إعادة تفعيله من إعدادات الموقع (أيقونة القفل بجانب الرابط)." : "لم يتم منح إذن الإشعارات."
	};
	const swReg = await registerFcmServiceWorker();
	const fcmToken = await getToken(messaging, {
		vapidKey,
		serviceWorkerRegistration: swReg
	});
	if (!fcmToken || fcmToken.length < 20) return {
		ok: false,
		permission,
		error: "تعذّر الحصول على رمز FCM من خادم Firebase. حاول مرة أخرى."
	};
	const saveRes = await apiJson("/api/push/subscribe", {
		method: "POST",
		headers: getAuthHeaders(params.authToken, { "Content-Type": "application/json" }),
		body: JSON.stringify({
			fcmToken,
			platform: cap.platform,
			browser: cap.browser
		})
	});
	return {
		ok: Boolean(saveRes.ok),
		permission,
		devices: saveRes.devices,
		error: saveRes.error
	};
}
async function disablePushNotifications(params = {}) {
	let currentToken;
	if (!params.subscriptionId) try {
		const cap = detectPushCapabilities();
		const messaging = cap.supported ? await resolveMessagingInstance() : null;
		if (messaging && cap.permission === "granted") {
			const reg = await navigator.serviceWorker.getRegistration(FCM_SW_SCOPE);
			const vapidKey = (await fetchPublicPushConfig().catch(() => null))?.vapidPublicKey || "";
			if (reg && vapidKey) {
				currentToken = await getToken(messaging, {
					vapidKey,
					serviceWorkerRegistration: reg
				}).catch(() => void 0);
				await deleteToken(messaging).catch(() => {});
			}
		}
	} catch {}
	const res = await apiJson("/api/push/unsubscribe", {
		method: "POST",
		headers: getAuthHeaders(params.authToken, { "Content-Type": "application/json" }),
		body: JSON.stringify({
			subscriptionId: params.subscriptionId,
			fcmToken: currentToken
		})
	});
	return {
		ok: Boolean(res.ok),
		devices: res.devices,
		error: res.error
	};
}
async function subscribeForegroundPushMessages(onReceive) {
	if (typeof window === "undefined" || !("Notification" in window)) return () => {};
	if (Notification.permission !== "granted") return () => {};
	const messaging = await resolveMessagingInstance();
	if (!messaging) return () => {};
	return onMessage(messaging, (payload) => {
		const campaignId = payload.data?.campaignId || payload.data?.campaignKey || "";
		if (campaignId) {
			const now = Date.now();
			for (const [k, exp] of seenForegroundIds.entries()) if (exp <= now) seenForegroundIds.delete(k);
			if (seenForegroundIds.has(campaignId)) return;
			seenForegroundIds.set(campaignId, now + 12e4);
		}
		const title = payload.notification?.title || payload.data?.title || "KRYPTON FF";
		const body = payload.notification?.body || payload.data?.body || "";
		const imageUrl = payload.notification?.image || payload.data?.imageUrl || null;
		const clickUrl = payload.data?.clickUrl || payload.fcmOptions?.link || "/";
		if (body || title) onReceive({
			title,
			body,
			imageUrl,
			clickUrl,
			campaignId
		});
	});
}
// src/lib/viewCache.ts
var VIEW_CACHE_TTL_MS = 6e4;
var cachedUserId = null;
var dnaCardsCache = null;
var complaintsCache = null;
var notificationsCache = null;
function ensureUserScope(userId) {
	if (cachedUserId !== userId) {
		cachedUserId = userId;
		dnaCardsCache = null;
		complaintsCache = null;
		notificationsCache = null;
	}
}
function isCacheFresh(entry, ttlMs = VIEW_CACHE_TTL_MS) {
	return Boolean(entry && Date.now() - entry.fetchedAt < ttlMs);
}
function getDnaCardsCache(userId) {
	if (!userId || cachedUserId !== userId) return null;
	return dnaCardsCache;
}
function setDnaCardsCache(userId, dnaCards) {
	ensureUserScope(userId);
	dnaCardsCache = {
		dnaCards,
		fetchedAt: Date.now()
	};
}
function getComplaintsCache(userId) {
	if (!userId || cachedUserId !== userId) return null;
	return complaintsCache;
}
function setComplaintsCache(userId, complaints) {
	ensureUserScope(userId);
	complaintsCache = {
		complaints,
		fetchedAt: Date.now()
	};
}
function getNotificationsCache(userId) {
	if (!userId || cachedUserId !== userId) return null;
	return notificationsCache;
}
function setNotificationsCache(userId, notifications, unreadCount) {
	ensureUserScope(userId);
	notificationsCache = {
		notifications,
		unreadCount,
		fetchedAt: Date.now()
	};
}
function clearViewCache() {
	cachedUserId = null;
	dnaCardsCache = null;
	complaintsCache = null;
	notificationsCache = null;
}
// \0vite/preload-helper.js
var scriptRel = "modulepreload";
var assetsURL = function(dep) {
	return "/" + dep;
};
var seen = {};
var failedCssLinks = {};
var isCssPreloadUrl = function isCssPreloadUrl(url) {
	return url.pathname.endsWith(".css");
};
var preloadOnce = function preloadOnce(seen, href, preload) {
	if (href in seen) return seen[href];
	const promise = preload();
	if (!promise) {
		seen[href] = void 0;
		return;
	}
	const preloadPromise = promise.then(() => {
		seen[href] = void 0;
	}, (err) => {
		delete seen[href];
		throw err;
	});
	seen[href] = preloadPromise;
	return preloadPromise;
};
var __vitePreload = function preload(baseModule, deps, importerUrl) {
	let promise = Promise.resolve();
	if (deps && deps.length > 0) {
		let preloadedHrefs;
		const cspNonceMeta = document.querySelector("meta[property=csp-nonce]");
		const cspNonce = cspNonceMeta?.nonce || cspNonceMeta?.getAttribute("nonce");
		function allSettled(promises) {
			return Promise.all(promises.map((p) => Promise.resolve(p).then((value) => ({
				status: "fulfilled",
				value
			}), (reason) => ({
				status: "rejected",
				reason
			}))));
		}
		function importMetaResolve(specifier) {
			if (import.meta.resolve) return new URL(import.meta.resolve(specifier));
			return new URL(
				specifier,
				/** #__KEEP__ */
				import.meta.url
			);
		}
		promise = allSettled(deps.map((depString) => {
			depString = assetsURL(depString, importerUrl);
			const dep = importMetaResolve(depString);
			const isCss = isCssPreloadUrl(dep);
			return preloadOnce(seen, dep.href, () => {
				if (preloadedHrefs === void 0) {
					preloadedHrefs = {
						all: /* @__PURE__ */ new Set(),
						styles: /* @__PURE__ */ new Set()
					};
					const links = document.getElementsByTagName("link");
					for (let i = links.length - 1; i >= 0; i--) {
						const link = links[i];
						preloadedHrefs.all.add(link.href);
						if (link.rel === "stylesheet") preloadedHrefs.styles.add(link.href);
					}
				}
				const preloadedHrefSet = isCss ? preloadedHrefs.styles : preloadedHrefs.all;
				const failedCssLink = isCss ? failedCssLinks[dep.href] : void 0;
				if (!failedCssLink && preloadedHrefSet.has(dep.href)) return;
				const link = document.createElement("link");
				link.rel = isCss ? "stylesheet" : scriptRel;
				if (!isCss) link.as = "script";
				link.crossOrigin = "";
				link.href = dep.href;
				if (cspNonce) link.setAttribute("nonce", cspNonce);
				if (failedCssLink) delete failedCssLinks[dep.href];
				if (failedCssLink?.isConnected) failedCssLink.replaceWith(link);
				else document.head.appendChild(link);
				if (isCss) return new Promise((res, rej) => {
					const handleSettle = (e) => {
						link.removeEventListener("load", handleSettle);
						link.removeEventListener("error", handleSettle);
						if (e.type === "error") {
							failedCssLinks[dep.href] = link;
							rej(/* @__PURE__ */ new Error(`Unable to preload CSS for ${dep}`));
						} else res(e);
					};
					link.addEventListener("load", handleSettle);
					link.addEventListener("error", handleSettle);
				});
			});
		}).filter((p) => p !== void 0));
	}
	function handlePreloadError(err) {
		const e = new Event("vite:preloadError", { cancelable: true });
		e.payload = err;
		window.dispatchEvent(e);
		if (!e.defaultPrevented) throw err;
	}
	return promise.then((res) => {
		for (const item of res || []) {
			if (item.status !== "rejected") continue;
			handlePreloadError(item.reason);
		}
		return baseModule().catch(handlePreloadError);
	});
};
// src/App.tsx
function lazyWithRetry(importer, exportName, options) {
	return (0, import_react.lazy)(async () => {
		try {
			return { default: (await importer())[exportName] };
		} catch (firstErr) {
			try {
				await new Promise((r) => setTimeout(r, 350));
				return { default: (await importer())[exportName] };
			} catch (retryErr) {
				if (options?.optional) {
					console.warn(`Optional module "${String(exportName)}" skipped after load error:`, retryErr || firstErr);
					return { default: (() => null) };
				}
				throw retryErr || firstErr;
			}
		}
	});
}
var AdminDashboardPage = lazyWithRetry(() => __vitePreload(() => import("./AdminDashboardPage--DLZLwRm.js").then((n) => n.t), __vite__mapDeps([0,1,2,3,4])), "AdminDashboardPage");
var AccountSettingsPage = lazyWithRetry(() => __vitePreload(() => import("./AccountSettingsPage-BeDlq94c.js"), __vite__mapDeps([5,1,2,4])), "AccountSettingsPage");
var PubgAccountCheckerPage = lazyWithRetry(() => __vitePreload(() => import("./PubgAccountCheckerPage-CW2_Nkri.js"), __vite__mapDeps([6,1,2,7,4,3])), "PubgAccountCheckerPage");
var KryptonStudioPage = lazyWithRetry(() => __vitePreload(() => import("./KryptonStudioPage-D9oDMPs2.js"), __vite__mapDeps([8,1,2,4])), "KryptonStudioPage");
var ComplaintsSection = lazyWithRetry(() => __vitePreload(() => import("./ComplaintsSection-DEgNvsLD.js"), __vite__mapDeps([9,1,2,4])), "ComplaintsSection");
var KryptonDnaCardModal = lazyWithRetry(() => __vitePreload(() => import("./KryptonDnaCardModal-BADhgqnC.js"), __vite__mapDeps([10,1,2,4])), "KryptonDnaCardModal");
var AuthModal = lazyWithRetry(() => __vitePreload(() => import("./AuthModal-C3siJS9f.js"), __vite__mapDeps([11,1,12,2,4])), "AuthModal");
var AccountCheckerSection = lazyWithRetry(() => __vitePreload(() => import("./AccountCheckerSection-Bz6ACpPq.js"), __vite__mapDeps([13,1,2,7,4,3])), "AccountCheckerSection");
var KryptonAiChat = lazyWithRetry(() => __vitePreload(() => import("./KryptonAiChat-uLpjBkWX.js"), __vite__mapDeps([14,1,2,4])), "KryptonAiChat", { optional: true });
var GameSelectionSection = lazyWithRetry(() => __vitePreload(() => import("./GameSelectionSection-D8hT6wHd.js"), __vite__mapDeps([15,1,2,4])), "GameSelectionSection");
var FeaturesAndFaqSection = lazyWithRetry(() => __vitePreload(() => import("./FeaturesAndFaqSection-C1mGEcjy.js"), __vite__mapDeps([16,1,2,4])), "FeaturesAndFaqSection");
var BannedScreen = lazyWithRetry(() => __vitePreload(() => import("./BannedScreen-CrtqSKMf.js"), __vite__mapDeps([17,4,1,2])), "BannedScreen");
var VpnBlockedScreen = lazyWithRetry(() => __vitePreload(() => import("./VpnBlockedScreen-B0TbESnx.js"), __vite__mapDeps([18,1,2,4])), "VpnBlockedScreen");
var FeatureUnavailableModal = lazyWithRetry(() => __vitePreload(() => import("./FeatureUnavailableModal-kUj6UB7j.js"), __vite__mapDeps([19,1,2,4])), "FeatureUnavailableModal");
var PwaInstallBanner = lazyWithRetry(() => __vitePreload(() => import("./PwaInstallBanner-B-PzgO7H.js"), __vite__mapDeps([20,1,2,4])), "PwaInstallBanner", { optional: true });
var PwaManager = lazyWithRetry(() => __vitePreload(() => import("./PwaManager-BNkNs-Hh.js"), __vite__mapDeps([21,1,2,4])), "PwaManager", { optional: true });
function ViewLoadingFallback() {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ViewCardSkeleton, {});
}
var ENTERED_PLATFORM_STORAGE_KEY = "krypton_entered";
function checkIsAdminPath() {
	if (typeof window === "undefined") return false;
	return window.location.pathname.toLowerCase().startsWith("/admin");
}
function checkIsPubgPath() {
	if (typeof window === "undefined") return false;
	return window.location.pathname.toLowerCase().startsWith("/pubg");
}
function checkIsStudioPath() {
	if (typeof window === "undefined") return false;
	const p = window.location.pathname.toLowerCase();
	return p.startsWith("/studio") || p.startsWith("/names");
}
function shouldBypassWelcomeGate() {
	if (typeof window === "undefined") return true;
	if (checkIsAdminPath() || checkIsPubgPath() || checkIsStudioPath()) return true;
	const params = new URLSearchParams(window.location.search);
	if (params.has("mode") || params.has("authAction") || params.has("action") || params.has("uid")) return true;
	try {
		return window.sessionStorage.getItem(ENTERED_PLATFORM_STORAGE_KEY) === "1";
	} catch {
		return false;
	}
}
var SEO_METADATA_BY_LANG = {
	ar: {
		home: {
			title: "KRYPTON FF – Free Fire & PUBG Account Checker",
			description: "منصة KRYPTON FF الاحترافية لفحص حسابات Free Fire وPUBG Mobile عبر UID، معرفة المستوى، الإعجابات، وتفاصيل الحساب بدقة عالية.",
			canonicalPath: "/"
		},
		checker: {
			title: "KRYPTON FF – Free Fire & PUBG Account Checker",
			description: "منصة KRYPTON FF الاحترافية لفحص حسابات Free Fire وPUBG Mobile عبر UID، معرفة المستوى، الإعجابات، وتفاصيل الحساب بدقة عالية.",
			canonicalPath: "/"
		},
		pubg: {
			title: "KRYPTON FF — فحص حسابات ببجي موبايل PUBG ID والإحصائيات",
			description: "أداة فحص حسابات ببجي موبايل المتقدمة عبر Player ID. استعرض الإحصائيات، الرتب، والموسم الحالي فورياً.",
			canonicalPath: "/pubg"
		},
		studio: {
			title: "KRYPTON FF — استوديو بطاقات KRYPTON DNA وتصميم الأسماء",
			description: "أنشئ بطاقات KRYPTON DNA الاحترافية لإحصائيات اللاعبين وصمم أسماء مزخرفة فريدة لفري فاير وببجي موبايل.",
			canonicalPath: "/studio"
		},
		complaints: {
			title: "KRYPTON FF — الشكاوى والدعم الفني",
			description: "تواصل مع فريق دعم KRYPTON FF واحصل على المساعدة وحل المشكلات التقنية.",
			canonicalPath: "/"
		},
		account: {
			title: "KRYPTON FF — إعدادات الحساب الشخصي",
			description: "إدارة حسابك الشخصي، الجلسات، وتفضيلات منصة KRYPTON FF.",
			canonicalPath: "/"
		}
	},
	en: {
		home: {
			title: "KRYPTON FF – Free Fire & PUBG Account Checker",
			description: "Professional KRYPTON FF platform to check Free Fire account stats, player levels, likes, and region details via UID securely.",
			canonicalPath: "/"
		},
		checker: {
			title: "KRYPTON FF – Free Fire & PUBG Account Checker",
			description: "Professional KRYPTON FF platform to check Free Fire account stats, player levels, likes, and region details via UID securely.",
			canonicalPath: "/"
		},
		pubg: {
			title: "KRYPTON FF — PUBG Mobile Account ID Checker & Stats",
			description: "Advanced PUBG Mobile account checker via Player ID. Instantly review player stats, tier rank, and career records.",
			canonicalPath: "/pubg"
		},
		studio: {
			title: "KRYPTON FF — KRYPTON DNA Card Studio & Name Generator",
			description: "Create professional KRYPTON DNA player stat cards and design unique stylish nicknames for Free Fire and PUBG Mobile.",
			canonicalPath: "/studio"
		},
		complaints: {
			title: "KRYPTON FF — Support & Complaints",
			description: "Contact KRYPTON FF support team for assistance and technical inquiries.",
			canonicalPath: "/"
		},
		account: {
			title: "KRYPTON FF — Account Settings",
			description: "Manage your KRYPTON FF account settings, profile preferences, and sessions.",
			canonicalPath: "/"
		}
	},
	fr: {
		home: {
			title: "KRYPTON FF – Free Fire & PUBG Account Checker",
			description: "Plateforme professionnelle KRYPTON FF pour vérifier les statistiques des comptes Free Fire, niveau et likes par UID.",
			canonicalPath: "/"
		},
		checker: {
			title: "KRYPTON FF – Free Fire & PUBG Account Checker",
			description: "Plateforme professionnelle KRYPTON FF pour vérifier les statistiques des comptes Free Fire, niveau et likes par UID.",
			canonicalPath: "/"
		},
		pubg: {
			title: "KRYPTON FF — Vérificateur de Compte PUBG Mobile ID & Statistiques",
			description: "Outil avancé de vérification des comptes PUBG Mobile par Player ID. Consultez instantanément les statistiques.",
			canonicalPath: "/pubg"
		},
		studio: {
			title: "KRYPTON FF — Studio de Cartes KRYPTON DNA & Générateur de Noms",
			description: "Créez des cartes de statistiques de joueurs KRYPTON DNA professionnelles et concevez des pseudos stylés.",
			canonicalPath: "/studio"
		},
		complaints: {
			title: "KRYPTON FF — Support & Réclamations",
			description: "Contactez le support technique KRYPTON FF pour toute assistance.",
			canonicalPath: "/"
		},
		account: {
			title: "KRYPTON FF — Paramètres du Compte",
			description: "Gérez vos paramètres de compte et préférences sur KRYPTON FF.",
			canonicalPath: "/"
		}
	}
};
function KryptonApp() {
	const { lang, setLang } = useI18n();
	const [vpnGate, setVpnGate] = (0, import_react.useState)({
		status: "allowed",
		verified: false,
		trustLevel: "unconfirmed"
	});
	const [pendingVpnWarning, setPendingVpnWarning] = (0, import_react.useState)(null);
	const [ackingWarning, setAckingWarning] = (0, import_react.useState)(false);
	const [enteredPlatform, setEnteredPlatform] = (0, import_react.useState)(() => shouldBypassWelcomeGate());
	const [isAdminRoute, setIsAdminRoute] = (0, import_react.useState)(() => checkIsAdminPath());
	const [activeView, setActiveView] = (0, import_react.useState)(() => checkIsPubgPath() ? "pubg" : checkIsStudioPath() ? "studio" : "home");
	const [currentUser, setCurrentUser] = (0, import_react.useState)(null);
	const [authChecked, setAuthChecked] = (0, import_react.useState)(false);
	const [authToken, setAuthToken] = (0, import_react.useState)(() => getStoredAuthToken());
	const [unreadNotifications, setUnreadNotifications] = (0, import_react.useState)(0);
	const [authModalOpen, setAuthModalOpen] = (0, import_react.useState)(false);
	const [authModalTab, setAuthModalTab] = (0, import_react.useState)("login");
	const [authDeepLink, setAuthDeepLink] = (0, import_react.useState)(null);
	const [publicConfig, setPublicConfig] = (0, import_react.useState)(() => {
		if (typeof window === "undefined") return null;
		try {
			const raw = window.localStorage.getItem("krypton_offline_public_config_v1");
			if (!raw) return null;
			return {
				...JSON.parse(raw),
				maintenanceMode: false
			};
		} catch {
			return null;
		}
	});
	const [publicContent, setPublicContent] = (0, import_react.useState)(() => {
		if (typeof window === "undefined") return null;
		try {
			const raw = window.localStorage.getItem("krypton_offline_public_content_v1");
			if (!raw) return null;
			const parsed = JSON.parse(raw);
			return parsed.system ? {
				...parsed,
				system: {
					...parsed.system,
					maintenanceMode: false
				}
			} : parsed;
		} catch {
			return null;
		}
	});
	const [configAttempted, setConfigAttempted] = (0, import_react.useState)(false);
	const [liveConfigConfirmed, setLiveConfigConfirmed] = (0, import_react.useState)(false);
	const [liveContentConfirmed, setLiveContentConfirmed] = (0, import_react.useState)(false);
	const [checkingConnection, setCheckingConnection] = (0, import_react.useState)(false);
	const { isOnline: serverOnline, checkNow: recheckConnectivity } = useServerConnectivity();
	const prevServerOnlineRef = (0, import_react.useRef)(serverOnline);
	const [openOfflineAiSignal, setOpenOfflineAiSignal] = (0, import_react.useState)(0);
	const [aiChatReady, setAiChatReady] = (0, import_react.useState)(false);
	const [bg3dReady, setBg3dReady] = (0, import_react.useState)(false);
	const [pwaReady, setPwaReady] = (0, import_react.useState)(false);
	const [quickCheckUid, setQuickCheckUid] = (0, import_react.useState)(() => {
		if (typeof window === "undefined") return void 0;
		const rawUid = new URLSearchParams(window.location.search).get("uid")?.trim() || "";
		return /^\d{6,12}$/.test(rawUid) ? rawUid : void 0;
	});
	const [dnaModalState, setDnaModalState] = (0, import_react.useState)({
		isOpen: false,
		game: "freefire",
		profile: null,
		idempotencySeed: ""
	});
	const [unavailableModal, setUnavailableModal] = (0, import_react.useState)({
		open: false,
		title: "غير متوفر حالياً",
		message: "هذه الخدمة غير متوفرة حالياً، يرجى المحاولة لاحقاً."
	});
	const [aiClientContext, setAiClientContext] = (0, import_react.useState)({ page: checkIsAdminPath() ? "admin" : checkIsPubgPath() ? "pubg" : "home" });
	const [foregroundPush, setForegroundPush] = (0, import_react.useState)(null);
	const authTokenRef = (0, import_react.useRef)(authToken);
	const activeUserIdRef = (0, import_react.useRef)(currentUser?.id ?? null);
	const bootstrapStartedRef = (0, import_react.useRef)(false);
	const configAbortRef = (0, import_react.useRef)(null);
	(0, import_react.useEffect)(() => {
		authTokenRef.current = authToken;
	}, [authToken]);
	(0, import_react.useEffect)(() => {
		activeUserIdRef.current = currentUser?.id ?? null;
	}, [currentUser?.id]);
	(0, import_react.useEffect)(() => {
		setAiClientContext((prev) => ({
			...prev,
			page: isAdminRoute ? "admin" : activeView
		}));
	}, [activeView, isAdminRoute]);
	(0, import_react.useEffect)(() => {
		const meta = SEO_METADATA_BY_LANG[lang]?.[activeView] || SEO_METADATA_BY_LANG.ar.home;
		document.title = meta.title;
		const descEl = document.querySelector("meta[name=\"description\"]");
		if (descEl) descEl.setAttribute("content", meta.description);
		const ogTitleEl = document.querySelector("meta[property=\"og:title\"]");
		if (ogTitleEl) ogTitleEl.setAttribute("content", meta.title);
		const ogDescEl = document.querySelector("meta[property=\"og:description\"]");
		if (ogDescEl) ogDescEl.setAttribute("content", meta.description);
		const canonicalEl = document.querySelector("link[rel=\"canonical\"]");
		if (canonicalEl) canonicalEl.setAttribute("href", `https://krypton-ff.vercel.app${meta.canonicalPath}`);
	}, [activeView, lang]);
	const visitBeaconSentRef = (0, import_react.useRef)(false);
	(0, import_react.useEffect)(() => {
		if (visitBeaconSentRef.current) return;
		visitBeaconSentRef.current = true;
		fetch(apiUrl("/api/analytics/visit"), {
			method: "POST",
			keepalive: true,
			credentials: "include"
		}).catch(() => {});
	}, []);
	(0, import_react.useEffect)(() => {
		let active = true;
		checkBackendVpnAccess({ authToken: authTokenRef.current }).then((result) => {
			if (!active) return;
			setVpnGate(result);
			if (result.vpnWarning) setPendingVpnWarning(result.vpnWarning);
		});
		const unsubscribeVpn = subscribeVpnBlocked((detail) => {
			if (!active) return;
			setVpnGate({
				status: "blocked",
				verified: true,
				trustLevel: "blocked",
				reason: detail.reason || "VPN",
				detail: detail.detail,
				ipMasked: detail.ipMasked,
				vpnStrike: detail.vpnStrike || null
			});
		});
		const unsubscribeBan = subscribeAccountBanned((detail) => {
			if (!active) return;
			clearStoredAuthToken();
			setAuthToken(null);
			setCurrentUser(null);
			setVpnGate({
				status: "banned",
				banned: true,
				verified: true,
				trustLevel: "blocked",
				banReason: detail.banReason || null,
				bannedAt: detail.bannedAt || null
			});
		});
		return () => {
			active = false;
			unsubscribeVpn();
			unsubscribeBan();
		};
	}, []);
	(0, import_react.useEffect)(() => {
		if (vpnGate.status !== "allowed" || vpnGate.trustLevel !== "unconfirmed") return;
		if (vpnGate.reason === "ALLOWED") return;
		const delayMs = Math.min(Math.max(vpnGate.recheckAfterMs ?? 2e4, 1e4), 12e4);
		const timer = window.setTimeout(() => {
			checkBackendVpnAccess({ fresh: true }).then((next) => {
				setVpnGate(next);
			});
		}, delayMs);
		return () => window.clearTimeout(timer);
	}, [vpnGate]);
	const handleRetryVpnCheck = (0, import_react.useCallback)(async () => {
		const next = await checkBackendVpnAccess({
			fresh: true,
			authToken: authTokenRef.current
		});
		setVpnGate(next);
		if (next.vpnWarning) setPendingVpnWarning(next.vpnWarning);
		return next.status === "allowed";
	}, []);
	const handleAcknowledgeVpnWarning = (0, import_react.useCallback)(async () => {
		setAckingWarning(true);
		try {
			await fetch(apiUrl("/api/security/vpn-warning/ack"), {
				method: "POST",
				credentials: "include",
				headers: getAuthHeaders(authTokenRef.current)
			});
		} catch {} finally {
			setAckingWarning(false);
			setPendingVpnWarning(null);
		}
	}, []);
	const handleDiagnosticChange = (0, import_react.useCallback)((ctx) => {
		setAiClientContext((prev) => ({
			...prev,
			...ctx
		}));
	}, []);
	(0, import_react.useEffect)(() => {
		const onPopState = () => {
			const adminPath = checkIsAdminPath();
			const pubgPath = checkIsPubgPath();
			const studioPath = checkIsStudioPath();
			setIsAdminRoute(adminPath);
			if (pubgPath) {
				setEnteredPlatform(true);
				if (publicConfig && (publicConfig.featureFlags?.pubg_ui?.enabled === false || publicConfig.pubgEnabled === false)) {
					const f = publicConfig.featureFlags?.pubg_ui;
					setUnavailableModal({
						open: true,
						title: f?.alertTitle || "غير متوفر حالياً",
						message: f?.alertMessage || "هذه الخدمة غير متوفرة حالياً، يرجى المحاولة لاحقاً.",
						featureLabel: f?.label || "واجهة PUBG"
					});
					setActiveView("home");
					try {
						window.history.replaceState(null, "", "/");
					} catch {}
					return;
				}
				setActiveView("pubg");
			} else if (studioPath) {
				setEnteredPlatform(true);
				setActiveView("studio");
			} else if (!adminPath) setActiveView((prev) => prev === "pubg" || prev === "studio" ? "home" : prev);
		};
		window.addEventListener("popstate", onPopState);
		return () => window.removeEventListener("popstate", onPopState);
	}, [publicConfig]);
	(0, import_react.useEffect)(() => {
		if (typeof window === "undefined") return;
		const params = new URLSearchParams(window.location.search);
		const mode = params.get("mode");
		const oobCode = params.get("oobCode")?.trim() || "";
		const authAction = params.get("authAction");
		const legacyAction = params.get("action");
		const emailParam = params.get("email")?.trim() || "";
		const tokenParam = params.get("token")?.trim() || "";
		let nextDeepLink = null;
		let nextTab = null;
		if (mode === "verifyEmail" && oobCode) {
			nextDeepLink = {
				action: "firebase-verify",
				oobCode,
				email: emailParam
			};
			nextTab = "verify";
		} else if (mode === "resetPassword" && oobCode) {
			nextDeepLink = {
				action: "firebase-reset",
				oobCode,
				email: emailParam
			};
			nextTab = "forgot";
		} else if (authAction === "verify-email") {
			nextDeepLink = {
				action: "firebase-verify-continue",
				email: emailParam
			};
			nextTab = "verify";
		} else if (legacyAction === "reset-password" && emailParam && tokenParam) {
			nextDeepLink = {
				action: "reset-password",
				email: emailParam,
				token: tokenParam
			};
			nextTab = "forgot";
		}
		if (nextDeepLink && nextTab) {
			setEnteredPlatform(true);
			setAuthDeepLink(nextDeepLink);
			setAuthModalTab(nextTab);
			setAuthModalOpen(true);
			try {
				const cleanUrl = `${window.location.pathname}${window.location.hash || ""}`;
				window.history.replaceState(null, "", cleanUrl || "/");
			} catch {}
		}
	}, []);
	const handleEnterPlatform = (0, import_react.useCallback)(() => {
		try {
			window.sessionStorage.setItem(ENTERED_PLATFORM_STORAGE_KEY, "1");
		} catch {}
		setEnteredPlatform(true);
	}, []);
	const loadConfigAndContent = (0, import_react.useCallback)(async (opts) => {
		configAbortRef.current?.abort();
		const controller = new AbortController();
		configAbortRef.current = controller;
		const forceRefresh = opts?.force === true;
		await Promise.allSettled([apiJsonCached("/api/config/public", 25e3, {
			signal: controller.signal,
			forceRefresh,
			cache: "no-store",
			headers: getAuthHeaders(authTokenRef.current)
		}).then((cfg) => {
			if (!controller.signal.aborted && cfg && typeof cfg === "object") {
				markServerOnline();
				setLiveConfigConfirmed(true);
				setPublicConfig(cfg);
				try {
					window.localStorage.setItem("krypton_offline_public_config_v1", JSON.stringify(cfg));
				} catch {}
			}
		}), apiJsonCached("/api/content/public", 25e3, {
			signal: controller.signal,
			forceRefresh,
			cache: "no-store"
		}).then((data) => {
			if (!controller.signal.aborted && data) {
				setLiveContentConfirmed(true);
				setPublicContent(data);
				try {
					window.localStorage.setItem("krypton_offline_public_content_v1", JSON.stringify(data));
				} catch {}
			}
		})]);
		if (!controller.signal.aborted) setConfigAttempted(true);
	}, []);
	const hydrateSession = (0, import_react.useCallback)(async (explicitToken) => {
		try {
			const headers = getAuthHeaders(explicitToken !== void 0 ? explicitToken : authTokenRef.current);
			const meRes = await fetch(apiUrl("/api/auth/session"), {
				credentials: "include",
				cache: "no-store",
				headers
			});
			markServerOnline();
			const meParsed = await readJsonSafe(meRes);
			if (meParsed.data?.banned) {
				setVpnGate({
					status: "banned",
					verified: true,
					trustLevel: "verified",
					banned: true,
					detail: meParsed.data.banReason,
					vpnStrike: {
						action: "banned",
						banned: true,
						strikes: meParsed.data.vpnStrikes ?? 3,
						maxStrikes: 3,
						banReason: meParsed.data.banReason
					}
				});
				setCurrentUser(null);
				return;
			}
			if (meParsed.ok && meParsed.data?.authenticated && meParsed.data?.user) {
				const user = meParsed.data.user;
				setCurrentUser(user);
				if (user.preferredLanguage && [
					"ar",
					"en",
					"fr"
				].includes(user.preferredLanguage)) setLang(user.preferredLanguage);
				if (user.role === "admin") {
					invalidateApiCache("/api/config/public");
					loadConfigAndContent({ force: true });
				}
				const noteParsed = await readJsonSafe(await fetch(apiUrl("/api/notifications/my"), {
					credentials: "include",
					cache: "no-store",
					headers
				}));
				if (noteParsed.ok && noteParsed.data) {
					const unread = noteParsed.data.unreadCount || 0;
					setUnreadNotifications(unread);
					setNotificationsCache(user.id, noteParsed.data.notifications || [], unread);
				}
				const warmUserId = user.id;
				activeUserIdRef.current = warmUserId;
				const warmTask = () => {
					if (activeUserIdRef.current !== warmUserId) return;
					fetch(apiUrl("/api/complaints/my"), {
						credentials: "include",
						cache: "no-store",
						headers
					}).then((r) => readJsonSafe(r)).then((p) => {
						if (activeUserIdRef.current === warmUserId && p.ok && p.data && Array.isArray(p.data.complaints)) setComplaintsCache(warmUserId, p.data.complaints);
					}).catch(() => {});
					fetch(apiUrl("/api/dna/cards"), {
						credentials: "include",
						cache: "no-store",
						headers
					}).then((r) => readJsonSafe(r)).then((p) => {
						if (activeUserIdRef.current === warmUserId && p.ok && p.data) setDnaCardsCache(warmUserId, Array.isArray(p.data.cards) ? p.data.cards : []);
					}).catch(() => {});
				};
				if (typeof window !== "undefined") {
					const win = window;
					if (typeof win.requestIdleCallback === "function") win.requestIdleCallback(warmTask, { timeout: 1800 });
					else window.setTimeout(warmTask, 350);
				}
			} else if (meParsed.data?.clearToken || meRes.status === 401 || meRes.status === 403) {
				clearStoredAuthToken();
				clearViewCache();
				if (authTokenRef.current !== null) setAuthToken(null);
				setCurrentUser(null);
			} else setCurrentUser(null);
		} catch {} finally {
			setAuthChecked(true);
		}
	}, [setLang]);
	(0, import_react.useEffect)(() => {
		if (!enteredPlatform && openOfflineAiSignal === 0) return;
		if (aiChatReady) return;
		if (openOfflineAiSignal > 0) {
			setAiChatReady(true);
			return;
		}
		const win = window;
		let timer = 0;
		let idleId = 0;
		if (typeof win.requestIdleCallback === "function") idleId = win.requestIdleCallback(() => {
			timer = window.setTimeout(() => setAiChatReady(true), 600);
		}, { timeout: 2e3 });
		else timer = window.setTimeout(() => setAiChatReady(true), 1200);
		return () => {
			if (idleId && typeof win.cancelIdleCallback === "function") win.cancelIdleCallback(idleId);
			if (timer) window.clearTimeout(timer);
		};
	}, [
		aiChatReady,
		enteredPlatform,
		openOfflineAiSignal
	]);
	(0, import_react.useEffect)(() => {
		if (enteredPlatform || isAdminRoute || vpnGate.status === "banned" || vpnGate.status === "blocked") document.getElementById("krypton-boot-poster")?.remove();
	}, [
		enteredPlatform,
		isAdminRoute,
		vpnGate.status
	]);
	(0, import_react.useEffect)(() => {
		if (!enteredPlatform || bg3dReady || isAdminRoute) return;
		const win = window;
		let timer = 0;
		let idleId = 0;
		if (typeof win.requestIdleCallback === "function") idleId = win.requestIdleCallback(() => {
			setBg3dReady(true);
		}, { timeout: 800 });
		else timer = window.setTimeout(() => setBg3dReady(true), 300);
		return () => {
			if (idleId && typeof win.cancelIdleCallback === "function") win.cancelIdleCallback(idleId);
			if (timer) window.clearTimeout(timer);
		};
	}, [
		bg3dReady,
		enteredPlatform,
		isAdminRoute
	]);
	(0, import_react.useEffect)(() => {
		if (pwaReady) return;
		if (!enteredPlatform) {
			const fallbackTimer = window.setTimeout(() => setPwaReady(true), 4500);
			return () => window.clearTimeout(fallbackTimer);
		}
		const win = window;
		let idleId = 0;
		let timer = 0;
		if (typeof win.requestIdleCallback === "function") idleId = win.requestIdleCallback(() => setPwaReady(true), { timeout: 2e3 });
		else timer = window.setTimeout(() => setPwaReady(true), 900);
		return () => {
			if (idleId && typeof win.cancelIdleCallback === "function") win.cancelIdleCallback(idleId);
			if (timer) window.clearTimeout(timer);
		};
	}, [enteredPlatform, pwaReady]);
	(0, import_react.useEffect)(() => {
		if (bootstrapStartedRef.current) return;
		bootstrapStartedRef.current = true;
		loadConfigAndContent();
		hydrateSession();
		return () => {
			configAbortRef.current?.abort();
		};
	}, [loadConfigAndContent, hydrateSession]);
	(0, import_react.useEffect)(() => {
		if (!currentUser || typeof window === "undefined" || !("Notification" in window) || Notification.permission !== "granted") return;
		let active = true;
		let unsubscribeFn = () => {};
		let dismissTimer = 0;
		subscribeForegroundPushMessages((msg) => {
			if (!active) return;
			setForegroundPush(msg);
			if (dismissTimer) window.clearTimeout(dismissTimer);
			dismissTimer = window.setTimeout(() => {
				if (active) setForegroundPush(null);
			}, 12e3);
		}).then((unsub) => {
			if (active) unsubscribeFn = unsub;
			else unsub();
		});
		return () => {
			active = false;
			if (dismissTimer) window.clearTimeout(dismissTimer);
			unsubscribeFn();
		};
	}, [currentUser]);
	(0, import_react.useEffect)(() => {
		if (typeof window === "undefined" || isAdminRoute || vpnGate.status !== "allowed") return;
		let lastRefreshAt = 0;
		const refreshFlags = () => {
			const now = Date.now();
			if (now - lastRefreshAt < 2500) return;
			lastRefreshAt = now;
			invalidateApiCache("/api/config/public");
			loadConfigAndContent({ force: true });
		};
		const onVisibility = () => {
			if (document.visibilityState === "visible") refreshFlags();
		};
		const onOnline = () => {
			lastRefreshAt = 0;
			refreshFlags();
			hydrateSession();
		};
		window.addEventListener("focus", refreshFlags);
		window.addEventListener("online", onOnline);
		document.addEventListener("visibilitychange", onVisibility);
		return () => {
			window.removeEventListener("focus", refreshFlags);
			window.removeEventListener("online", onOnline);
			document.removeEventListener("visibilitychange", onVisibility);
		};
	}, [
		isAdminRoute,
		vpnGate.status,
		loadConfigAndContent,
		hydrateSession
	]);
	(0, import_react.useEffect)(() => {
		if (!prevServerOnlineRef.current && serverOnline && !isAdminRoute) {
			invalidateApiCache("/api/config/public");
			loadConfigAndContent({ force: true });
			hydrateSession();
		}
		prevServerOnlineRef.current = serverOnline;
	}, [
		serverOnline,
		isAdminRoute,
		loadConfigAndContent,
		hydrateSession
	]);
	(0, import_react.useEffect)(() => {
		if (!authChecked || !isAdminRoute) return;
		if (!currentUser || currentUser.role !== "admin") {
			try {
				window.history.replaceState(null, "", "/");
			} catch {}
			setIsAdminRoute(false);
		}
	}, [
		authChecked,
		isAdminRoute,
		currentUser
	]);
	const openAdminDashboardRoute = () => {
		if (!currentUser || currentUser.role !== "admin") return;
		try {
			window.history.pushState(null, "", "/admin");
		} catch {}
		setIsAdminRoute(true);
		window.scrollTo({
			top: 0,
			behavior: "smooth"
		});
	};
	const exitAdminDashboardRoute = () => {
		try {
			window.history.pushState(null, "", "/");
		} catch {}
		setIsAdminRoute(false);
		setActiveView("home");
		loadConfigAndContent({ force: true });
	};
	const scrollToElementById = (id, focusInput = false) => {
		window.setTimeout(() => {
			const el = document.getElementById(id);
			if (el) {
				el.scrollIntoView({
					behavior: "smooth",
					block: "center"
				});
				if (focusInput && el instanceof HTMLInputElement) el.focus({ preventScroll: true });
			}
		}, 60);
	};
	const openFeatureDisabledModal = (0, import_react.useCallback)((info) => {
		setUnavailableModal({
			open: true,
			title: info?.title || "غير متوفر حالياً",
			message: info?.message || "هذه الخدمة غير متوفرة حالياً، يرجى المحاولة لاحقاً.",
			featureLabel: info?.featureLabel
		});
	}, []);
	const isFeatureDisabled = (0, import_react.useCallback)((featureId) => {
		const flag = publicConfig?.featureFlags?.[featureId];
		if (flag && flag.enabled === false) return true;
		if (featureId === "freefire_ui" && publicConfig?.freeFireEnabled === false) return true;
		if (featureId === "pubg_ui" && publicConfig?.pubgEnabled === false) return true;
		if (featureId === "dna_card" && publicConfig?.dnaEnabled === false) return true;
		if (featureId === "complaints" && publicConfig?.complaintsEnabled === false) return true;
		return false;
	}, [publicConfig]);
	const getDisabledModalInfo = (0, import_react.useCallback)((featureId, fallbackLabel) => {
		const flag = publicConfig?.featureFlags?.[featureId];
		return {
			title: flag?.alertTitle || "غير متوفر حالياً",
			message: flag?.alertMessage || "هذه الخدمة غير متوفرة حالياً، يرجى المحاولة لاحقاً.",
			featureLabel: flag?.label || fallbackLabel
		};
	}, [publicConfig]);
	const checkFeatureOrAlert = (0, import_react.useCallback)((featureId) => {
		if (!isFeatureDisabled(featureId)) return true;
		openFeatureDisabledModal(getDisabledModalInfo(featureId, {
			freefire_ui: "واجهة Free Fire",
			pubg_ui: "واجهة PUBG",
			dna_card: "بطاقة DNA",
			complaints: "قسم الشكاوى والدعم"
		}[featureId] || "الخدمة"));
		return false;
	}, [
		isFeatureDisabled,
		getDisabledModalInfo,
		openFeatureDisabledModal
	]);
	(0, import_react.useEffect)(() => {
		if (!publicConfig || isAdminRoute) return;
		if (activeView === "checker" && isFeatureDisabled("freefire_ui")) {
			openFeatureDisabledModal(getDisabledModalInfo("freefire_ui", "واجهة Free Fire"));
			setActiveView("home");
			try {
				window.history.replaceState(null, "", "/");
			} catch {}
		} else if (activeView === "pubg" && isFeatureDisabled("pubg_ui")) {
			openFeatureDisabledModal(getDisabledModalInfo("pubg_ui", "واجهة PUBG"));
			setActiveView("home");
			try {
				window.history.replaceState(null, "", "/");
			} catch {}
		} else if (activeView === "complaints" && isFeatureDisabled("complaints")) {
			openFeatureDisabledModal(getDisabledModalInfo("complaints", "قسم الشكاوى والدعم"));
			setActiveView("home");
			try {
				window.history.replaceState(null, "", "/");
			} catch {}
		}
	}, [
		activeView,
		getDisabledModalInfo,
		isAdminRoute,
		isFeatureDisabled,
		openFeatureDisabledModal,
		publicConfig
	]);
	const navigateView = (view) => {
		if (view === "checker" && !checkFeatureOrAlert("freefire_ui")) return;
		if (view === "pubg" && !checkFeatureOrAlert("pubg_ui")) return;
		if (view === "complaints" && !checkFeatureOrAlert("complaints")) return;
		setEnteredPlatform(true);
		setActiveView(view);
		try {
			const targetPath = view === "studio" ? "/names" : view === "pubg" ? "/pubg" : "/";
			if (window.location.pathname !== targetPath) window.history.pushState(null, "", targetPath);
		} catch {}
		if (view === "checker") scrollToElementById("ff-uid-input", true);
		else window.scrollTo({
			top: 0,
			behavior: "smooth"
		});
	};
	const handleOpenAuth = (tab) => {
		setAuthModalTab(tab);
		setAuthModalOpen(true);
	};
	const handleQuickCheckUid = (uid) => {
		if (!checkFeatureOrAlert("freefire_ui")) return;
		setQuickCheckUid(uid);
		navigateView("checker");
	};
	const openDnaCardModal = (game, profile) => {
		if (!checkFeatureOrAlert("dna_card")) return;
		const seed = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
		setDnaModalState({
			isOpen: true,
			game,
			profile,
			idempotencySeed: seed
		});
	};
	const handleLogout = async () => {
		try {
			const tasks = [fetch(apiUrl("/api/auth/logout"), {
				method: "POST",
				credentials: "include"
			}), Promise.all([__vitePreload(() => import("./vendor-firebase-DNEzlNPc.js").then((n) => n.c), __vite__mapDeps([12,1])), __vitePreload(() => Promise.resolve().then(() => firebase_exports), void 0)]).then(([{ signOut }, { auth }]) => signOut(auth))];
			await Promise.allSettled(tasks);
		} catch {}
		clearStoredAuthToken();
		clearViewCache();
		setCurrentUser(null);
		setAuthToken(null);
		setUnreadNotifications(0);
		setPendingVpnWarning(null);
		setAuthModalTab("login");
		invalidateApiCache("/api/config/public");
		loadConfigAndContent({ force: true });
		checkBackendVpnAccess({
			fresh: true,
			authToken: null
		}).then((next) => {
			setVpnGate(next);
		});
		if (isAdminRoute) exitAdminDashboardRoute();
	};
	if (vpnGate.status === "banned" || vpnGate.banned) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_react.Suspense, {
		fallback: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "min-h-dvh bg-[#080B16]" }),
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(BannedScreen, { onLogout: () => void handleLogout() })
	});
	if (vpnGate.status === "blocked") return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_react.Suspense, {
		fallback: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "min-h-dvh bg-[#080B16]" }),
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(VpnBlockedScreen, {
			reason: vpnGate.reason,
			detail: vpnGate.detail,
			ipMasked: vpnGate.ipMasked,
			vpnStrike: vpnGate.vpnStrike,
			onRetry: handleRetryVpnCheck
		})
	});
	if (isAdminRoute) {
		if (!authChecked) return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "min-h-dvh bg-[#080B16] text-[#F8FAFC] flex items-center justify-center gap-3 text-sm px-4",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-5 w-5 animate-spin text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Verifying session..." })]
		});
		if (currentUser?.role === "admin") return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ErrorBoundary, { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_react.Suspense, {
			fallback: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "min-h-dvh bg-[#080B16] text-[#F8FAFC] flex items-center justify-center gap-3 text-sm px-4",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-5 w-5 animate-spin text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Loading Admin Dashboard..." })]
			}),
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(AdminDashboardPage, {
				currentUser,
				authToken,
				publicConfig,
				onBackToSite: exitAdminDashboardRoute,
				onLogout: () => void handleLogout(),
				onCatalogUpdated: async () => {
					invalidateApiCache("/api/content/public");
					invalidateApiCache("/api/config/public");
					invalidateApiCache("/api/avatars");
					await loadConfigAndContent({ force: true });
				}
			})
		}) });
	}
	const dnaEnabled = publicConfig?.dnaEnabled !== false;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "relative min-h-dvh w-full overflow-x-clip bg-[#080B16] text-[#F8FAFC]",
		children: [
			!enteredPlatform && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(WelcomeGate, { onEnterPlatform: handleEnterPlatform }),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "relative z-10 flex min-h-dvh w-full flex-col",
				children: [
					enteredPlatform && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_react.Suspense, {
						fallback: null,
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PwaInstallBanner, {})
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Navbar, {
						activeView,
						currentUser,
						unreadNotifications,
						publicConfig,
						onOpenAuth: (mode) => handleOpenAuth(mode),
						onSelectView: navigateView,
						onOpenAdminDashboard: openAdminDashboardRoute
					}),
					!serverOnline && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						role: "status",
						"aria-live": "polite",
						dir: lang === "ar" ? "rtl" : "ltr",
						className: "border-b border-amber-400/35 bg-[#12101A]/95 px-3 sm:px-4 py-2.5 text-xs text-amber-100",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "mx-auto max-w-7xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-start sm:items-center gap-2 min-w-0",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(WifiOff, { className: "h-4 w-4 shrink-0 text-amber-300 mt-0.5 sm:mt-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "min-w-0 space-y-0.5",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "font-bold text-amber-200",
										children: lang === "ar" ? "أنت الآن في وضع عدم الاتصال (Offline)" : lang === "fr" ? "Vous êtes actuellement hors ligne" : "You are currently offline"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: "text-[11px] text-amber-100/80 leading-relaxed",
										children: lang === "ar" ? "متاح أوفلاين: التصفح، المساعد الذكي أوفلاين والألعاب (XO وRPS وتخمين الرقم). يتطلب إنترنت: تسجيل الدخول، فحص UID، الإعجابات، بطاقات DNA والشكاوى." : lang === "fr" ? "Disponible hors ligne : navigation, assistant IA hors ligne & 4 jeux. Internet requis : connexion, vérification UID, Likes, cartes DNA et support." : "Available offline: browsing, Offline AI Chat & 4 mini-games. Requires internet: sign-in, UID checking, Likes, DNA cards & support."
									})]
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex flex-wrap items-center gap-2 shrink-0",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									onClick: () => setOpenOfflineAiSignal((n) => n + 1),
									className: "inline-flex items-center gap-1.5 rounded-lg border border-[#00E5FF]/40 bg-[#00E5FF]/12 px-2.5 py-1.5 text-[11px] font-bold text-[#00E5FF] hover:bg-[#00E5FF]/20 cursor-pointer",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sparkles, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: lang === "ar" ? "AI وألعاب أوفلاين" : lang === "fr" ? "IA & Jeux hors ligne" : "Offline AI & Games" })]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									disabled: checkingConnection,
									onClick: async () => {
										setCheckingConnection(true);
										try {
											if (await recheckConnectivity()) {
												invalidateApiCache("/api/config/public");
												await loadConfigAndContent({ force: true });
												await hydrateSession();
											}
										} finally {
											setCheckingConnection(false);
										}
									},
									className: "inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25 disabled:opacity-60 cursor-pointer",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: `h-3.5 w-3.5 ${checkingConnection ? "animate-spin" : ""}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: lang === "ar" ? "إعادة الفحص" : lang === "fr" ? "Réessayer" : "Retry" })]
								})]
							})]
						})
					}),
					serverOnline && liveContentConfirmed && publicContent?.system?.maintenanceMode === true && (liveConfigConfirmed ? publicConfig?.maintenanceMode === true : true) && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "border-b border-amber-400/35 bg-amber-500/10 px-4 py-2.5 text-center text-xs text-amber-200 flex items-center justify-center gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "h-4 w-4 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: publicContent.system.maintenanceMessage || "تعمل المنصة حالياً في وضع الصيانة المجدولة." })]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("main", {
						className: "flex-1 flex flex-col w-full min-w-0",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(ErrorBoundary, { children: [
							activeView === "home" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(HeroSection, {
								content: publicContent?.websiteContent,
								publicConfig,
								prioritizeHeroImage: enteredPlatform,
								onGoToChecker: () => navigateView("checker"),
								onGoToPubg: () => navigateView("pubg"),
								onGoToStudio: () => navigateView("studio")
							}), enteredPlatform ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_react.Suspense, {
									fallback: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "min-h-[340px]",
										"aria-hidden": "true"
									}),
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(GameSelectionSection, {
										publicConfig,
										onSelectFreeFire: () => navigateView("checker"),
										onSelectPubg: () => navigateView("pubg")
									})
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("section", {
									className: "relative z-10 py-3 sm:py-5",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "mx-auto max-w-7xl px-4 sm:px-6",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "rounded-2xl krypton-surface-elevated border border-[#00E5FF]/30 p-5 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-5",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "space-y-2 max-w-2xl",
												children: [
													/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
														className: "text-xs font-semibold tracking-wider uppercase text-[#00E5FF]",
														children: ["KRYPTON STUDIO · ", lang === "ar" ? "مجاني بدون تسجيل دخول" : lang === "fr" ? "Gratuit sans connexion" : "Free · No Sign-In"]
													}),
													/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
														className: "font-display text-lg sm:text-2xl font-bold text-[#F8FAFC]",
														children: lang === "ar" ? "مولّد الأسماء المزخرفة وبايو Free Fire الملوّن" : lang === "fr" ? "Studio Pseudos Unicode & Bios Free Fire Colorées" : "Name & Colorful Free Fire Bio Generator"
													}),
													/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
														className: "text-xs sm:text-sm text-[#94A3B8] leading-relaxed",
														children: lang === "ar" ? "زخارف Unicode عربية وإنجليزية، محرر أكواد بايو ملونة مع فحص الصيغة ومعاينة فورية، ومكتبة بايوهات مباشرة من مصادر خارجية." : lang === "fr" ? "Générez des pseudos Unicode uniques, éditez vos bios colorées avec vérification syntaxique et parcourez des bios externes." : "Generate Arabic & English Unicode names, validate colorful Free Fire bio codes live, and browse external pro & clan bios."
													})
												]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												onClick: () => navigateView("studio"),
												className: "krypton-btn-neon inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3.5 min-h-[48px] text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer",
												children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: lang === "ar" ? "فتح KRYPTON STUDIO" : lang === "fr" ? "Ouvrir KRYPTON STUDIO" : "Open KRYPTON STUDIO" })
											})]
										})
									})
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_react.Suspense, {
									fallback: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "min-h-[420px]",
										"aria-hidden": "true"
									}),
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(FeaturesAndFaqSection, {
										showMainFeatures: true,
										faqs: publicContent?.faqs,
										onSelectView: navigateView
									})
								})
							] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "min-h-[640px]",
								"aria-hidden": "true"
							})] }),
							activeView === "checker" && (!publicConfig && !configAttempted ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ViewLoadingFallback, {}) : isFeatureDisabled("freefire_ui") ? null : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_react.Suspense, {
								fallback: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ViewLoadingFallback, {}),
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(AccountCheckerSection, {
									initialUid: quickCheckUid,
									apiConfigured: publicConfig ? Boolean(publicConfig.freeFireApiConfigured) : true,
									publicConfig,
									currentUser,
									dnaEnabled,
									onOpenDnaCard: (p) => openDnaCardModal("freefire", p),
									onFeatureDisabled: openFeatureDisabledModal,
									onDiagnosticChange: handleDiagnosticChange
								})
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_react.Suspense, {
								fallback: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "min-h-[200px]",
									"aria-hidden": "true"
								}),
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(FeaturesAndFaqSection, {
									showMainFeatures: false,
									faqs: publicContent?.faqs,
									onSelectView: navigateView
								})
							})] })),
							activeView === "pubg" && (!publicConfig && !configAttempted ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ViewLoadingFallback, {}) : isFeatureDisabled("pubg_ui") ? null : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_react.Suspense, {
								fallback: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ViewLoadingFallback, {}),
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PubgAccountCheckerPage, {
									publicConfig,
									currentUser,
									dnaEnabled,
									onOpenDnaCard: (p) => openDnaCardModal("pubg", p),
									onFeatureDisabled: openFeatureDisabledModal,
									onBackToHome: () => navigateView("home")
								})
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_react.Suspense, {
								fallback: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "min-h-[200px]",
									"aria-hidden": "true"
								}),
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(FeaturesAndFaqSection, {
									showMainFeatures: false,
									faqs: publicContent?.faqs,
									onSelectView: navigateView
								})
							})] })),
							activeView === "studio" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_react.Suspense, {
								fallback: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ViewLoadingFallback, {}),
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(KryptonStudioPage, { onBackToHome: () => navigateView("home") })
							}),
							activeView === "complaints" && (!publicConfig && !configAttempted ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ViewLoadingFallback, {}) : isFeatureDisabled("complaints") ? null : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_react.Suspense, {
								fallback: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ViewLoadingFallback, {}),
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ComplaintsSection, {
									currentUser,
									authToken,
									onOpenAuth: (mode) => handleOpenAuth(mode),
									onNotificationsSynced: setUnreadNotifications,
									onFeatureDisabled: openFeatureDisabledModal
								})
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_react.Suspense, {
								fallback: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "min-h-[200px]",
									"aria-hidden": "true"
								}),
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(FeaturesAndFaqSection, {
									showMainFeatures: false,
									faqs: publicContent?.faqs,
									onSelectView: navigateView
								})
							})] })),
							activeView === "account" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_react.Suspense, {
								fallback: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ViewLoadingFallback, {}),
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(AccountSettingsPage, {
									currentUser,
									authToken,
									avatarPresets: publicContent?.avatarPresets,
									bannerPresets: publicContent?.bannerPresets,
									profileSettings: publicContent?.profileSettings,
									publicConfig,
									onBackToHome: () => navigateView("home"),
									onOpenAuth: (mode) => handleOpenAuth(mode),
									onLogout: () => void handleLogout(),
									onUserUpdated: (updatedUser) => {
										setCurrentUser(updatedUser);
										if (updatedUser.preferredLanguage && updatedUser.preferredLanguage !== lang) setLang(updatedUser.preferredLanguage);
									},
									onQuickCheckUid: handleQuickCheckUid
								})
							})
						] })
					})
				]
			}),
			pwaReady && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_react.Suspense, {
				fallback: null,
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PwaManager, { onOpenOfflineAi: () => setOpenOfflineAiSignal((n) => n + 1) })
			}),
			(aiChatReady || openOfflineAiSignal > 0) && publicConfig?.aiEnabled !== false && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_react.Suspense, {
				fallback: null,
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(KryptonAiChat, {
					authToken,
					aiConfigured: Boolean(publicConfig?.aiAssistantConfigured),
					clientContext: aiClientContext,
					openSignal: openOfflineAiSignal,
					onGoToComplaints: () => navigateView("complaints")
				})
			}),
			dnaModalState.isOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_react.Suspense, {
				fallback: null,
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(KryptonDnaCardModal, {
					isOpen: dnaModalState.isOpen,
					onClose: () => setDnaModalState((prev) => ({
						...prev,
						isOpen: false
					})),
					game: dnaModalState.game,
					profile: dnaModalState.profile,
					user: currentUser,
					authToken,
					dnaEnabled,
					idempotencySeed: dnaModalState.idempotencySeed,
					onRequireAuth: () => {
						setDnaModalState((prev) => ({
							...prev,
							isOpen: false
						}));
						handleOpenAuth("login");
					},
					lang
				})
			}),
			authModalOpen && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_react.Suspense, {
				fallback: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "fixed inset-0 z-50 flex items-center justify-center bg-black/70",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-6 w-6 animate-spin text-[#00E5FF]" })
				}),
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(AuthModal, {
					open: authModalOpen,
					initialTab: authModalTab,
					deepLink: authDeepLink,
					onDeepLinkConsumed: () => setAuthDeepLink(null),
					publicConfig,
					verificationSettings: publicContent?.verification,
					currentUser,
					authToken,
					onClose: () => setAuthModalOpen(false),
					onAuthSuccess: (user, token) => {
						setCurrentUser(user);
						if (user.preferredLanguage) setLang(user.preferredLanguage);
						setAuthToken(token);
						if (token) setStoredAuthToken(token);
						hydrateSession(token);
						checkBackendVpnAccess({
							fresh: true,
							authToken: token
						}).then((next) => {
							setVpnGate(next);
							if (next.vpnWarning) setPendingVpnWarning(next.vpnWarning);
						});
					},
					onLogout: () => void handleLogout(),
					onQuickCheckUid: handleQuickCheckUid,
					onOpenComplaints: () => navigateView("complaints"),
					onOpenAdminDashboard: openAdminDashboardRoute,
					onOpenSettings: () => navigateView("account")
				})
			}),
			unavailableModal.open && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_react.Suspense, {
				fallback: null,
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(FeatureUnavailableModal, {
					open: unavailableModal.open,
					title: unavailableModal.title,
					message: unavailableModal.message,
					featureLabel: unavailableModal.featureLabel,
					onClose: () => setUnavailableModal((prev) => ({
						...prev,
						open: false
					}))
				})
			}),
			pendingVpnWarning && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				role: "alertdialog",
				"aria-modal": "true",
				dir: "rtl",
				className: "fixed inset-0 z-[950] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "w-full max-w-md rounded-2xl border border-red-500/50 bg-[#0E1326] p-6 text-center shadow-[0_24px_64px_-16px_rgba(0,0,0,0.9)] space-y-4",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-red-500/50 bg-red-500/15 text-red-400",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "h-7 w-7" })
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
							className: "font-display text-lg font-extrabold text-red-300",
							children: "تحذير أمني هام"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
							className: "text-sm text-[#E2E8F0] leading-relaxed",
							children: [
								"تم رصد استخدام اتصال VPN أو Proxy على حسابك للمرة رقم",
								" ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "font-mono-tabular font-bold text-red-300",
									children: pendingVpnWarning.strikes
								}),
								" ",
								"من",
								" ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "font-mono-tabular font-bold text-white",
									children: pendingVpnWarning.maxStrikes
								}),
								". عند تكرار ذلك في المحاولة القادمة سيتم حظر حسابك تلقائياً."
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							disabled: ackingWarning,
							onClick: () => void handleAcknowledgeVpnWarning(),
							className: "w-full min-h-[46px] rounded-xl bg-gradient-to-r from-[#FF3D9A] to-[#9333EA] px-5 text-sm font-bold text-white hover:brightness-110 disabled:opacity-60 cursor-pointer",
							children: ackingWarning ? "جاري التأكيد..." : "فهمت التحذير، المتابعة"
						})
					]
				})
			}),
			foregroundPush && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				role: "status",
				dir: "rtl",
				className: "fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:w-96 z-[920] rounded-2xl border border-orange-500/45 bg-[#0E1326]/95 p-4 shadow-[0_20px_50px_rgba(0,0,0,0.85)] backdrop-blur-md space-y-2",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-start justify-between gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2 min-w-0",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-orange-500/20 text-orange-400",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Bell, { className: "h-4 w-4" })
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-xs font-extrabold text-white truncate",
								children: foregroundPush.title
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => setForegroundPush(null),
							className: "flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[#94A3B8] hover:text-white cursor-pointer",
							"aria-label": "Close notification",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "h-3.5 w-3.5" })
						})]
					}),
					foregroundPush.body && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-xs text-[#CBD5E1] leading-relaxed",
						children: foregroundPush.body
					}),
					foregroundPush.imageUrl && foregroundPush.imageUrl.startsWith("https://") && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
						src: foregroundPush.imageUrl,
						alt: "",
						className: "w-full h-28 rounded-xl object-cover border border-white/10"
					}),
					foregroundPush.clickUrl && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "pt-1",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => {
								const target = foregroundPush.clickUrl || "/";
								setForegroundPush(null);
								if (target.startsWith("/") || target.startsWith("https://")) window.location.assign(target);
							},
							className: "inline-flex items-center gap-1 rounded-lg bg-orange-500/20 border border-orange-400/35 px-3 py-1 text-[11px] font-bold text-orange-200 hover:bg-orange-500/30 cursor-pointer",
							children: "فتح الرابط"
						})
					})
				]
			})
		]
	});
}
function App() {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(I18nProvider, { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(KryptonApp, {}) });
}
// src/main.tsx
var CHUNK_RELOAD_KEY = "krypton_chunk_reload_ts";
var CHUNK_RELOAD_COOLDOWN_MS = 2e4;
function isDynamicChunkError(text) {
	return text.includes("Failed to fetch dynamically imported module") || text.includes("Importing a module script failed") || text.includes("error loading dynamically imported module") || text.includes("Loading chunk") || text.includes("ChunkLoadError");
}
function reloadOnceForStaleChunk() {
	if (typeof navigator !== "undefined" && !navigator.onLine) return;
	try {
		const now = Date.now();
		const last = Number(window.sessionStorage.getItem(CHUNK_RELOAD_KEY) || "0");
		if (last > 0 && now - last < CHUNK_RELOAD_COOLDOWN_MS) return;
		window.sessionStorage.setItem(CHUNK_RELOAD_KEY, String(now));
	} catch {
		return;
	}
	const refresh = () => window.location.reload();
	if ("caches" in window) {
		caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("krypton-ff-")).map((k) => caches.delete(k)))).finally(refresh);
		return;
	}
	refresh();
}
window.addEventListener("vite:preloadError", (event) => {
	event.preventDefault();
	reloadOnceForStaleChunk();
});
window.addEventListener("error", (event) => {
	if (isDynamicChunkError(String(event.message || event.error?.message || ""))) {
		event.preventDefault();
		reloadOnceForStaleChunk();
	}
});
window.addEventListener("unhandledrejection", (event) => {
	if (isDynamicChunkError(event.reason instanceof Error ? event.reason.message : String(event.reason || ""))) {
		event.preventDefault();
		reloadOnceForStaleChunk();
	}
});
document.addEventListener("contextmenu", (event) => {
	if (event.target?.tagName === "IMG") event.preventDefault();
});
document.addEventListener("dragstart", (event) => {
	if (event.target?.tagName === "IMG") event.preventDefault();
});
(0, import_client.createRoot)(document.getElementById("root")).render(/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ErrorBoundary, { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(App, {}) }));
export { apiUrl as A, BrandLogo as C, markServerOnline as D, getServiceUnavailableMessage as E, getAuthHeaders as M, getStoredAuthToken as N, probeServerReachability as O, readJsonSafe as P, LanguageDropdown as S, getNetworkOfflineMessage as T, syncVerifiedUserToFirestore as _, isCacheFresh as a, PWAInstallButton as b, setNotificationsCache as c, enablePushNotifications as d, fetchMyPushDevices as f, sendFirebaseVerificationEmailWithFallback as g, mapFirebaseAuthError as h, getNotificationsCache as i, getApiBaseUrl as j, useServerConnectivity as k, detectPushCapabilities as l, auth as m, getComplaintsCache as n, setComplaintsCache as o, fetchPublicPushConfig as p, getDnaCardsCache as r, setDnaCardsCache as s, __vitePreload as t, disablePushNotifications as u, UserAvatar as v, useI18n as w, usePWAInstall as x, resolveAvatarSrc as y };
