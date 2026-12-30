import { A as apiUrl } from "./index-Dlnp3fb6.js";
import { t as require_jsx_runtime } from "./vendor-react-D7WaWjj5.js";
import { Bt as Cpu, F as Server, j as ShieldCheck, lt as LoaderCircle, qt as CircleCheck } from "./vendor-icons-BDpXabJv.js";
// src/lib/checkStream.ts
async function streamAccountCheck({ endpoint, body, headers = {}, signal, timeoutMs = 35e3, onProgress }) {
	let currentStage = "connecting";
	let currentPercent = 12;
	let finished = false;
	let timedOut = false;
	let tickTimer = null;
	const controller = new AbortController();
	const onExternalAbort = () => controller.abort();
	if (signal) {
		if (signal.aborted) controller.abort();
		else signal.addEventListener("abort", onExternalAbort, { once: true });
	}
	const timeoutTimer = setTimeout(() => {
		timedOut = true;
		controller.abort();
	}, timeoutMs);
	const stopTicker = () => {
		if (tickTimer !== null) {
			clearInterval(tickTimer);
			tickTimer = null;
		}
	};
	const cleanup = () => {
		stopTicker();
		clearTimeout(timeoutTimer);
		if (signal) signal.removeEventListener("abort", onExternalAbort);
		finished = true;
	};
	const publish = (stage, percent) => {
		if (signal?.aborted && !timedOut) return;
		currentStage = stage;
		currentPercent = Math.max(0, Math.min(100, Math.round(percent)));
		onProgress({
			stage: currentStage,
			percent: currentPercent
		});
	};
	publish("connecting", 12);
	tickTimer = setInterval(() => {
		if (finished || controller.signal.aborted) return;
		if (currentStage === "connecting" && currentPercent < 34) publish("connecting", currentPercent + 3);
		else if (currentStage === "fetching" && currentPercent < 78) publish("fetching", currentPercent + 2);
		else if (currentStage === "processing" && currentPercent < 94) publish("processing", currentPercent + 2);
	}, 160);
	try {
		const res = await fetch(apiUrl(endpoint), {
			method: "POST",
			credentials: "include",
			signal: controller.signal,
			headers: {
				"Content-Type": "application/json",
				Accept: "application/x-ndjson, application/json",
				"x-krypton-progress": "1",
				...headers
			},
			body: JSON.stringify(body)
		});
		if (!(res.headers.get("content-type") || "").toLowerCase().includes("application/x-ndjson") || !res.body) {
			const rawText = await res.text();
			let parsed = null;
			try {
				parsed = rawText ? JSON.parse(rawText) : null;
			} catch {
				parsed = null;
			}
			cleanup();
			if (res.ok && parsed?.profile) {
				publish("completed", 100);
				return {
					ok: true,
					status: res.status,
					profile: parsed.profile,
					providerStatus: parsed.providerStatus,
					providerDiagnostics: parsed.providerDiagnostics
				};
			}
			publish("error", currentPercent);
			return {
				ok: false,
				status: res.status,
				error: parsed?.error,
				errorCode: parsed?.errorCode,
				providerStatus: parsed?.providerStatus,
				providerDiagnostics: parsed?.providerDiagnostics,
				featureDisabled: parsed?.featureDisabled,
				featureId: parsed?.featureId,
				alertTitle: parsed?.alertTitle,
				alertMessage: parsed?.alertMessage
			};
		}
		const reader = res.body.getReader();
		const decoder = new TextDecoder();
		let buffer = "";
		let finalResult = null;
		const processLine = (line) => {
			const trimmed = line.trim();
			if (!trimmed) return;
			let event = null;
			try {
				event = JSON.parse(trimmed);
			} catch {
				return;
			}
			if (!event || typeof event !== "object") return;
			if (event.type === "progress") {
				const nextStage = event.stage === "connecting" || event.stage === "fetching" || event.stage === "processing" ? event.stage : currentStage;
				const rawPercent = typeof event.percent === "number" ? event.percent : currentPercent;
				publish(nextStage, Math.min(95, Math.max(currentPercent, rawPercent)));
			} else if (event.type === "result" && event.profile) {
				cleanup();
				publish("completed", 100);
				finalResult = {
					ok: true,
					status: 200,
					profile: event.profile,
					providerStatus: event.providerStatus,
					providerDiagnostics: event.providerDiagnostics
				};
			} else if (event.type === "error") {
				cleanup();
				publish("error", currentPercent);
				finalResult = {
					ok: false,
					status: typeof event.status === "number" ? event.status : 500,
					error: event.error,
					errorCode: event.errorCode,
					providerStatus: event.providerStatus,
					providerDiagnostics: event.providerDiagnostics
				};
			}
		};
		while (true) {
			const { value, done } = await reader.read();
			if (done) break;
			buffer += decoder.decode(value, { stream: true });
			const lines = buffer.split("\n");
			buffer = lines.pop() ?? "";
			for (const line of lines) processLine(line);
		}
		const tail = buffer + decoder.decode();
		if (tail.trim()) for (const line of tail.split("\n")) processLine(line);
		cleanup();
		if (finalResult) return finalResult;
		publish("error", currentPercent);
		return {
			ok: false,
			status: res.status || 500
		};
	} catch (err) {
		const isAbort = err?.name === "AbortError";
		cleanup();
		if (isAbort && !timedOut) return {
			ok: false,
			status: 0,
			aborted: true
		};
		publish("error", currentPercent);
		if (timedOut) return {
			ok: false,
			status: 504,
			errorCode: "TIMEOUT",
			error: "انتهت مهلة انتظار استجابة الخادم (Timeout). يرجى المحاولة مجدداً."
		};
		return {
			ok: false,
			status: 0
		};
	}
}
async function streamFreeFireLikesOrder({ body, headers = {}, signal, timeoutMs = 45e3, onProgress }) {
	let currentStage = "connecting";
	let currentPercent = 14;
	let finished = false;
	let timedOut = false;
	let tickTimer = null;
	const controller = new AbortController();
	const onExternalAbort = () => controller.abort();
	if (signal) {
		if (signal.aborted) controller.abort();
		else signal.addEventListener("abort", onExternalAbort, { once: true });
	}
	const timeoutTimer = setTimeout(() => {
		timedOut = true;
		controller.abort();
	}, timeoutMs);
	const stopTicker = () => {
		if (tickTimer !== null) {
			clearInterval(tickTimer);
			tickTimer = null;
		}
	};
	const cleanup = () => {
		stopTicker();
		clearTimeout(timeoutTimer);
		if (signal) signal.removeEventListener("abort", onExternalAbort);
		finished = true;
	};
	const publish = (stage, percent) => {
		if (signal?.aborted && !timedOut) return;
		currentStage = stage;
		currentPercent = Math.max(0, Math.min(100, Math.round(percent)));
		onProgress({
			stage: currentStage,
			percent: currentPercent
		});
	};
	publish("connecting", 14);
	tickTimer = setInterval(() => {
		if (finished || controller.signal.aborted) return;
		if (currentStage === "connecting" && currentPercent < 38) publish("connecting", currentPercent + 3);
		else if (currentStage === "fetching" && currentPercent < 72) publish("fetching", currentPercent + 3);
		else if (currentStage === "processing" && currentPercent < 92) publish("processing", currentPercent + 2);
	}, 160);
	try {
		const res = await fetch(apiUrl("/api/freefire/likes"), {
			method: "POST",
			credentials: "include",
			signal: controller.signal,
			headers: {
				"Content-Type": "application/json",
				Accept: "application/x-ndjson, application/json",
				"x-krypton-progress": "1",
				...headers
			},
			body: JSON.stringify(body)
		});
		if (!(res.headers.get("content-type") || "").toLowerCase().includes("application/x-ndjson") || !res.body) {
			const rawText = await res.text();
			let parsed = null;
			try {
				parsed = rawText ? JSON.parse(rawText) : null;
			} catch {
				parsed = null;
			}
			cleanup();
			if (res.ok && parsed?.result) {
				publish("completed", 100);
				return {
					ok: true,
					status: res.status,
					result: parsed.result
				};
			}
			publish("error", currentPercent);
			return {
				ok: false,
				status: res.status,
				error: parsed?.error,
				retryAfterSec: parsed?.retryAfterSec,
				featureDisabled: parsed?.featureDisabled,
				featureId: parsed?.featureId,
				alertTitle: parsed?.alertTitle,
				alertMessage: parsed?.alertMessage
			};
		}
		const reader = res.body.getReader();
		const decoder = new TextDecoder();
		let buffer = "";
		let finalResult = null;
		const processLine = (line) => {
			const trimmed = line.trim();
			if (!trimmed) return;
			let event = null;
			try {
				event = JSON.parse(trimmed);
			} catch {
				return;
			}
			if (!event || typeof event !== "object") return;
			if (event.type === "progress") {
				const nextStage = event.stage === "connecting" || event.stage === "fetching" || event.stage === "processing" ? event.stage : currentStage;
				const rawPercent = typeof event.percent === "number" ? event.percent : currentPercent;
				publish(nextStage, Math.min(95, Math.max(currentPercent, rawPercent)));
			} else if (event.type === "result" && event.result) {
				cleanup();
				publish("completed", 100);
				finalResult = {
					ok: true,
					status: 200,
					result: event.result
				};
			} else if (event.type === "error") {
				cleanup();
				publish("error", currentPercent);
				finalResult = {
					ok: false,
					status: typeof event.status === "number" ? event.status : 500,
					error: event.error,
					retryAfterSec: event.retryAfterSec
				};
			}
		};
		while (true) {
			const { value, done } = await reader.read();
			if (done) break;
			buffer += decoder.decode(value, { stream: true });
			const lines = buffer.split("\n");
			buffer = lines.pop() ?? "";
			for (const line of lines) processLine(line);
		}
		const tail = buffer + decoder.decode();
		if (tail.trim()) for (const line of tail.split("\n")) processLine(line);
		cleanup();
		if (finalResult) return finalResult;
		publish("error", currentPercent);
		return {
			ok: false,
			status: res.status || 500
		};
	} catch (err) {
		const isAbort = err?.name === "AbortError";
		cleanup();
		if (isAbort && !timedOut) return {
			ok: false,
			status: 0,
			aborted: true
		};
		publish("error", currentPercent);
		if (timedOut) return {
			ok: false,
			status: 504,
			error: "انتهت مهلة تنفيذ طلب الإعجابات (Timeout). يرجى المحاولة مجدداً."
		};
		return {
			ok: false,
			status: 0
		};
	}
}
// src/components/AccountCheckProgressBar.tsx
var import_jsx_runtime = require_jsx_runtime();
var STAGES_ORDER = [
	"connecting",
	"fetching",
	"processing",
	"completed"
];
function getStageLabels(game, lang) {
	if (game === "likes") {
		if (lang === "fr") return {
			connecting: "Connexion au serveur",
			fetching: "Validation du UID joueur",
			processing: "Envoi des Likes sélectionnés",
			completed: "Commande exécutée avec succès"
		};
		if (lang === "en") return {
			connecting: "Connecting to Likes server",
			fetching: "Validating Player UID",
			processing: "Delivering selected Likes",
			completed: "Order completed successfully"
		};
		return {
			connecting: "الاتصال بخادم الإعجابات",
			fetching: "التحقق من معرّف اللاعب UID",
			processing: "تنفيذ وإرسال الإعجابات",
			completed: "اكتمل التنفيذ بنجاح"
		};
	}
	if (lang === "fr") return {
		connecting: "Connexion au serveur",
		fetching: "Vérification du compte",
		processing: "Traitement des données",
		completed: "Vérification terminée avec succès"
	};
	if (lang === "en") return {
		connecting: "Connecting to server",
		fetching: "Verifying account info",
		processing: "Processing data",
		completed: "Check completed successfully"
	};
	return {
		connecting: "جاري الاتصال بالخادم",
		fetching: "جاري التحقق من معلومات الحساب",
		processing: "جاري معالجة البيانات",
		completed: "اكتمل الفحص بنجاح"
	};
}
function AccountCheckProgressBar({ game, stage, percent, lang = "ar", providerLabel }) {
	if (stage === "idle" || stage === "error") return null;
	const isComplete = stage === "completed";
	const clampedPercent = isComplete ? 100 : Math.max(0, Math.min(99, Math.round(percent)));
	const activeIdx = STAGES_ORDER.indexOf(stage);
	const labels = getStageLabels(game, lang);
	const accentText = isComplete ? "text-[#00FF87]" : "text-[#00E5FF]";
	const currentStageLabel = stage === "connecting" ? labels.connecting : stage === "fetching" ? labels.fetching : stage === "processing" ? labels.processing : labels.completed;
	const stageIcons = {
		connecting: Server,
		fetching: ShieldCheck,
		processing: Cpu,
		completed: CircleCheck
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		role: "status",
		"aria-live": "polite",
		"data-testid": "account-check-progress",
		className: "rounded-xl border border-[#00E5FF]/40 bg-[#080B16]/95 p-4 sm:p-5 space-y-3.5 transition-colors shadow-[0_0_28px_-12px_rgba(0,229,255,0.45),0_0_18px_-10px_rgba(0,229,255,0.45)]",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex items-center justify-between gap-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center gap-2.5 min-w-0",
					children: [isComplete ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-4 w-4 text-[#00FF87] shrink-0 drop-shadow-[0_0_8px_rgba(0,255,135,0.75)]" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: `h-4 w-4 animate-spin shrink-0 ${accentText}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "min-w-0",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "text-xs sm:text-sm font-bold text-[#F8FAFC] truncate",
							children: currentStageLabel
						}), providerLabel && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "text-[11px] font-mono-tabular text-[#94A3B8] truncate",
							children: providerLabel
						})]
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "font-mono-tabular text-base sm:text-lg font-extrabold tracking-tight shrink-0 text-[#00E5FF]",
					children: [clampedPercent, "%"]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				role: "progressbar",
				"aria-valuemin": 0,
				"aria-valuemax": 100,
				"aria-valuenow": clampedPercent,
				className: "relative h-3.5 w-full overflow-hidden rounded-full border border-[#00E5FF]/30 bg-[#0E1326] shadow-inner",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					style: { width: `${clampedPercent}%` },
					className: `relative h-full rounded-full transition-[width] duration-300 ease-out overflow-hidden ${isComplete ? "krypton-neon-bar-done" : "krypton-neon-bar-flow"}`,
					children: !isComplete && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "krypton-progress-sheen pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/55 to-transparent" })
				})
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "grid grid-cols-2 sm:grid-cols-4 gap-2 pt-0.5",
				children: STAGES_ORDER.map((stepKey, idx) => {
					const Icon = stageIcons[stepKey];
					const stepDone = isComplete || idx < activeIdx;
					const stepActive = !isComplete && idx === activeIdx;
					const cardStyle = stepDone ? "border-[#00FF87]/45 bg-[#00FF87]/10 text-[#F8FAFC]" : stepActive ? "border-[#00E5FF]/60 bg-gradient-to-r from-[#00E5FF]/20 via-[#00E5FF]/15 to-[#00E5FF]/20 text-[#F8FAFC] shadow-[0_0_16px_-6px_rgba(0,229,255,0.5)]" : "border-white/8 bg-[#0E1326]/75 text-[#94A3B8]/70";
					const iconColor = stepDone ? "text-[#00FF87]" : stepActive ? "text-[#00E5FF]" : "text-[#94A3B8]/50";
					return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: `rounded-lg border px-2.5 py-2 flex items-center gap-2 transition-colors min-w-0 ${cardStyle}`,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Icon, { className: `h-3.5 w-3.5 shrink-0 ${iconColor}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "text-[11px] font-medium leading-tight truncate",
							children: labels[stepKey]
						})]
					}, stepKey);
				})
			})
		]
	});
}
export { streamAccountCheck as n, streamFreeFireLikesOrder as r, AccountCheckProgressBar as t };
