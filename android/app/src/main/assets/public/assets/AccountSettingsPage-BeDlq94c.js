import { r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import { $t as Check, A as Shield, At as Eye, B as RotateCcw, D as Sparkles, Ft as Dna, Jt as CircleAlert, O as Smartphone, P as Settings, Q as Move, R as Save, V as RefreshCw, Vt as Copy, Z as Palette, _n as require_react, an as Bookmark, bt as Heart, cn as Bell, ft as Layers, gt as Image, i as X, j as ShieldCheck, jt as EyeOff, ln as BellOff, lt as LoaderCircle, mn as ArrowLeft, n as ZoomIn, nn as Calendar, ot as LogOut, p as Upload, pn as ArrowRight, qt as CircleCheck, t as ZoomOut, tn as Camera, u as User, wt as Globe, y as Trash2, zt as Crop } from "./vendor-icons-BDpXabJv.js";
import { A as apiUrl, D as markServerOnline, E as getServiceUnavailableMessage, M as getAuthHeaders, O as probeServerReachability, P as readJsonSafe, T as getNetworkOfflineMessage, a as isCacheFresh, d as enablePushNotifications, f as fetchMyPushDevices, l as detectPushCapabilities, p as fetchPublicPushConfig, r as getDnaCardsCache, s as setDnaCardsCache, u as disablePushNotifications, v as UserAvatar, w as useI18n, y as resolveAvatarSrc } from "./index-Dlnp3fb6.js";
import { t as require_jsx_runtime } from "./vendor-react-D7WaWjj5.js";
// src/components/ImageCropModal.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
var OUTPUT_SPECS = {
	avatar: {
		outW: 512,
		outH: 512,
		aspect: 1,
		previewW: 260,
		previewH: 260
	},
	banner: {
		outW: 1200,
		outH: 400,
		aspect: 3,
		previewW: 360,
		previewH: 120
	}
};
function encodeCanvasSafe(canvas, quality = .86) {
	try {
		const webp = canvas.toDataURL("image/webp", quality);
		if (webp.startsWith("data:image/webp;base64,")) return {
			dataUrl: webp,
			mime: "image/webp"
		};
	} catch {}
	return {
		dataUrl: canvas.toDataURL("image/jpeg", quality),
		mime: "image/jpeg"
	};
}
function estimateBase64Bytes(dataUrl) {
	const idx = dataUrl.indexOf(",");
	if (idx === -1) return 0;
	const b64 = dataUrl.slice(idx + 1);
	return Math.round(b64.length * 3 / 4);
}
var ImageCropModal = ({ isOpen, file, mode, lang, isSaving = false, onClose, onConfirm }) => {
	const isAr = lang === "ar";
	const isFr = lang === "fr";
	const spec = OUTPUT_SPECS[mode];
	const [imgSrc, setImgSrc] = (0, import_react.useState)(null);
	const [naturalSize, setNaturalSize] = (0, import_react.useState)(null);
	const [zoom, setZoom] = (0, import_react.useState)(1);
	const [offset, setOffset] = (0, import_react.useState)({
		x: 0,
		y: 0
	});
	const [dragging, setDragging] = (0, import_react.useState)(false);
	const [processing, setProcessing] = (0, import_react.useState)(false);
	const [error, setError] = (0, import_react.useState)(null);
	const [previewSize, setPreviewSize] = (0, import_react.useState)({
		w: spec.previewW,
		h: spec.previewH
	});
	const imgRef = (0, import_react.useRef)(null);
	const viewportWrapRef = (0, import_react.useRef)(null);
	const dragStartRef = (0, import_react.useRef)(null);
	(0, import_react.useEffect)(() => {
		const updateSize = () => {
			const avail = viewportWrapRef.current?.clientWidth || window.innerWidth - 72;
			const w = Math.max(180, Math.min(spec.previewW, avail));
			const h = Math.round(w / spec.aspect);
			setPreviewSize({
				w,
				h
			});
		};
		if (isOpen) {
			updateSize();
			window.addEventListener("resize", updateSize);
			return () => window.removeEventListener("resize", updateSize);
		}
	}, [
		isOpen,
		spec.aspect,
		spec.previewW
	]);
	const resetTransform = (0, import_react.useCallback)(() => {
		setZoom(1);
		setOffset({
			x: 0,
			y: 0
		});
	}, []);
	(0, import_react.useEffect)(() => {
		if (!isOpen || !file) {
			setImgSrc(null);
			setNaturalSize(null);
			setError(null);
			resetTransform();
			return;
		}
		const allowed = /* @__PURE__ */ new Set([
			"image/jpeg",
			"image/jpg",
			"image/png",
			"image/webp",
			"image/gif"
		]);
		const mimeLower = (file.type || "").toLowerCase();
		const extOk = /\.(jpe?g|png|webp|gif)$/i.test(file.name || "");
		if (mimeLower ? !allowed.has(mimeLower) : !extOk) {
			setError(isAr ? "صيغة الملف غير مدعومة. اختر JPG أو PNG أو WEBP." : isFr ? "Format non pris en charge. Choisissez JPG, PNG ou WEBP." : "Unsupported file format. Please choose JPG, PNG, or WEBP.");
			return;
		}
		if (file.size > 0xc00000) {
			setError(isAr ? "الملف الأصلي كبير جداً (الحد الأقصى 12MB قبل الضغط)." : isFr ? "Le fichier source est trop volumineux (max 12MB)." : "Source image is too large (max 12MB before compression).");
			return;
		}
		const objectUrl = URL.createObjectURL(file);
		setImgSrc(objectUrl);
		setError(null);
		resetTransform();
		return () => {
			URL.revokeObjectURL(objectUrl);
		};
	}, [
		isOpen,
		file,
		isAr,
		isFr,
		resetTransform
	]);
	if (!isOpen) return null;
	const getBaseScale = () => {
		if (!naturalSize) return 1;
		return Math.max(previewSize.w / naturalSize.w, previewSize.h / naturalSize.h);
	};
	const clampOffset = (nextX, nextY, currentZoom) => {
		if (!naturalSize) return {
			x: 0,
			y: 0
		};
		const base = getBaseScale();
		const drawnW = naturalSize.w * base * currentZoom;
		const drawnH = naturalSize.h * base * currentZoom;
		const maxX = Math.max(0, (drawnW - previewSize.w) / 2);
		const maxY = Math.max(0, (drawnH - previewSize.h) / 2);
		return {
			x: Math.max(-maxX, Math.min(maxX, nextX)),
			y: Math.max(-maxY, Math.min(maxY, nextY))
		};
	};
	const handlePointerDown = (e) => {
		if (!naturalSize || isSaving || processing) return;
		e.currentTarget.setPointerCapture(e.pointerId);
		setDragging(true);
		dragStartRef.current = {
			x: e.clientX,
			y: e.clientY,
			ox: offset.x,
			oy: offset.y
		};
	};
	const handlePointerMove = (e) => {
		if (!dragging || !dragStartRef.current) return;
		const dx = e.clientX - dragStartRef.current.x;
		const dy = e.clientY - dragStartRef.current.y;
		setOffset(clampOffset(dragStartRef.current.ox + dx, dragStartRef.current.oy + dy, zoom));
	};
	const handlePointerUp = () => {
		setDragging(false);
		dragStartRef.current = null;
	};
	const handleZoomChange = (nextZoom) => {
		const clampedZ = Math.max(1, Math.min(3, nextZoom));
		setZoom(clampedZ);
		setOffset((prev) => clampOffset(prev.x, prev.y, clampedZ));
	};
	const handleWheel = (e) => {
		e.preventDefault();
		const delta = e.deltaY < 0 ? .12 : -.12;
		handleZoomChange(zoom + delta);
	};
	const handleApplyCrop = () => {
		const img = imgRef.current;
		if (!img || !naturalSize) return;
		setProcessing(true);
		setError(null);
		try {
			const canvas = document.createElement("canvas");
			canvas.width = spec.outW;
			canvas.height = spec.outH;
			const ctx = canvas.getContext("2d");
			if (!ctx) throw new Error("Canvas unavailable");
			ctx.fillStyle = "#080B16";
			ctx.fillRect(0, 0, spec.outW, spec.outH);
			const totalScale = getBaseScale() * zoom;
			const ratioX = spec.outW / previewSize.w;
			const ratioY = spec.outH / previewSize.h;
			const drawnW = naturalSize.w * totalScale * ratioX;
			const drawnH = naturalSize.h * totalScale * ratioY;
			const drawX = (spec.outW - drawnW) / 2 + offset.x * ratioX;
			const drawY = (spec.outH - drawnH) / 2 + offset.y * ratioY;
			ctx.imageSmoothingEnabled = true;
			ctx.imageSmoothingQuality = "high";
			ctx.drawImage(img, drawX, drawY, drawnW, drawnH);
			let encoded = encodeCanvasSafe(canvas, .85);
			let bytes = estimateBase64Bytes(encoded.dataUrl);
			if (bytes > 1258291.2) {
				encoded = encodeCanvasSafe(canvas, .72);
				bytes = estimateBase64Bytes(encoded.dataUrl);
			}
			if (bytes > 1258291.2) {
				encoded = encodeCanvasSafe(canvas, .58);
				bytes = estimateBase64Bytes(encoded.dataUrl);
			}
			onConfirm(encoded.dataUrl, {
				mime: encoded.mime,
				sizeBytes: bytes
			});
		} catch {
			setError(isAr ? "تعذّرت معالجة الصورة. جرّب صورة أخرى." : isFr ? "Échec du recadrage de l'image." : "Failed to crop image. Please try another file.");
		} finally {
			setProcessing(false);
		}
	};
	const baseScale = getBaseScale();
	const displayW = naturalSize ? naturalSize.w * baseScale * zoom : previewSize.w;
	const displayH = naturalSize ? naturalSize.h * baseScale * zoom : previewSize.h;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "fixed inset-0 z-[90] flex items-center justify-center bg-black/80 backdrop-blur-md p-4",
		role: "dialog",
		"aria-modal": "true",
		"aria-label": mode === "avatar" ? "Crop Avatar" : "Crop Banner",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "w-full max-w-md rounded-3xl border border-white/10 bg-[#0E1326] shadow-2xl overflow-hidden text-[#F8FAFC]",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center justify-between border-b border-white/10 px-5 py-4",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-2.5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "flex h-9 w-9 items-center justify-center rounded-xl bg-[#00E5FF]/15 text-[#00E5FF]",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Crop, { className: "h-4.5 w-4.5" })
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
							className: "font-display text-sm font-bold",
							children: mode === "avatar" ? isAr ? "قص وتعديل الصورة الشخصية" : isFr ? "Recadrer l'avatar" : "Crop & Frame Avatar" : isAr ? "قص وتعديل غلاف الحساب" : isFr ? "Recadrer la bannière" : "Crop & Frame Banner"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-[11px] text-[#94A3B8]",
							children: mode === "avatar" ? "512 × 512 · WEBP / JPG" : "1200 × 400 · 3:1 WEBP / JPG"
						})] })]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						disabled: isSaving || processing,
						onClick: onClose,
						className: "flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-[#94A3B8] hover:text-white cursor-pointer",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "h-4 w-4" })
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "p-5 space-y-4",
					children: error ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "rounded-2xl border border-red-400/35 bg-red-500/10 p-4 text-xs text-red-200 text-center",
						children: error
					}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						ref: viewportWrapRef,
						className: "w-full flex flex-col items-center gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							onPointerDown: handlePointerDown,
							onPointerMove: handlePointerMove,
							onPointerUp: handlePointerUp,
							onPointerCancel: handlePointerUp,
							onWheel: handleWheel,
							style: {
								width: previewSize.w,
								height: previewSize.h
							},
							className: `relative overflow-hidden border-2 border-[#00E5FF]/60 bg-[#080B16] select-none touch-none max-w-full ${mode === "avatar" ? "rounded-full" : "rounded-2xl"} ${dragging ? "cursor-grabbing" : "cursor-grab"}`,
							children: [imgSrc && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
								ref: imgRef,
								src: imgSrc,
								alt: "Crop preview",
								draggable: false,
								onLoad: (e) => {
									const target = e.currentTarget;
									setNaturalSize({
										w: target.naturalWidth || 1,
										h: target.naturalHeight || 1
									});
								},
								style: {
									width: displayW,
									height: displayH,
									left: `calc(50% + ${offset.x}px)`,
									top: `calc(50% + ${offset.y}px)`,
									transform: "translate(-50%, -50%)"
								},
								className: "pointer-events-none absolute max-w-none select-none"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								"aria-hidden": "true",
								className: `pointer-events-none absolute inset-0 border border-white/25 ${mode === "avatar" ? "rounded-full" : "rounded-2xl"}`
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-1.5 text-[11px] text-[#94A3B8]",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Move, { className: "h-3.5 w-3.5 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "اسحب الصورة لتحريكها واستخدم الشريط للتكبير" : isFr ? "Glissez pour déplacer et zoomez avec le curseur" : "Drag to reposition and use the slider to zoom" })]
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-2xl border border-white/10 bg-[#080B16]/80 px-4 py-3 flex items-center gap-3",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => handleZoomChange(zoom - .15),
								className: "flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-[#CBD5E1] hover:text-white cursor-pointer",
								"aria-label": "Zoom out",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ZoomOut, { className: "h-4 w-4" })
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "range",
								min: 1,
								max: 3,
								step: .02,
								value: zoom,
								onChange: (e) => handleZoomChange(Number(e.target.value)),
								className: "flex-1 accent-[#00E5FF] cursor-pointer"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => handleZoomChange(zoom + .15),
								className: "flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-[#CBD5E1] hover:text-white cursor-pointer",
								"aria-label": "Zoom in",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ZoomIn, { className: "h-4 w-4" })
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "w-11 text-right font-mono-tabular text-[11px] text-[#00E5FF]",
								children: [zoom.toFixed(1), "×"]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: resetTransform,
								title: isAr ? "إعادة ضبط" : "Reset",
								className: "flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-[#94A3B8] hover:text-white cursor-pointer",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RotateCcw, { className: "h-3.5 w-3.5" })
							})
						]
					})] })
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center justify-end gap-2.5 border-t border-white/10 px-5 py-4 bg-[#080B16]/50",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						disabled: isSaving || processing,
						onClick: onClose,
						className: "min-h-[42px] rounded-xl border border-white/10 px-4 py-2 text-xs font-semibold text-[#CBD5E1] hover:bg-white/5 cursor-pointer",
						children: isAr ? "إلغاء" : isFr ? "Annuler" : "Cancel"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						disabled: Boolean(error) || !naturalSize || isSaving || processing,
						onClick: handleApplyCrop,
						className: "min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-[#00E5FF] px-5 py-2 text-xs font-bold text-[#080B16] shadow-lg shadow-[#00E5FF]/20 hover:opacity-95 disabled:opacity-50 cursor-pointer",
						children: [isSaving || processing ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-4 w-4 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "h-4 w-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isSaving ? isAr ? "جارٍ الحفظ..." : isFr ? "Enregistrement..." : "Saving..." : isAr ? "اعتماد وحفظ الصورة" : isFr ? "Appliquer & Enregistrer" : "Crop & Save" })]
					})]
				})
			]
		})
	});
};
// src/components/PushNotificationButton.tsx
function PushNotificationButton({ currentUser, authToken, onRequireAuth, compact = false }) {
	const { lang } = useI18n();
	const isAr = lang === "ar";
	const isFr = lang === "fr";
	const [capabilities, setCapabilities] = (0, import_react.useState)(() => detectPushCapabilities());
	const [pushConfig, setPushConfig] = (0, import_react.useState)(null);
	const [devices, setDevices] = (0, import_react.useState)([]);
	const [loading, setLoading] = (0, import_react.useState)(false);
	const [submitting, setSubmitting] = (0, import_react.useState)(false);
	const [disablingId, setDisablingId] = (0, import_react.useState)(null);
	const [statusMessage, setStatusMessage] = (0, import_react.useState)(null);
	const loadState = (0, import_react.useCallback)(async () => {
		setCapabilities(detectPushCapabilities());
		setLoading(true);
		try {
			const cfg = await fetchPublicPushConfig().catch(() => null);
			if (cfg) setPushConfig(cfg);
			if (currentUser && authToken) {
				const list = await fetchMyPushDevices(authToken).catch(() => []);
				setDevices(list);
			} else if (currentUser) {
				const list = await fetchMyPushDevices(null).catch(() => []);
				setDevices(list);
			} else setDevices([]);
		} finally {
			setLoading(false);
		}
	}, [authToken, currentUser]);
	(0, import_react.useEffect)(() => {
		loadState();
	}, [loadState]);
	const activeDevices = devices.filter((d) => d.isActive);
	const isEnabledForUser = capabilities.permission === "granted" && activeDevices.length > 0;
	const vapidReady = Boolean(pushConfig?.vapidConfigured) || Boolean(void 0);
	const handleEnableClick = async () => {
		setStatusMessage(null);
		if (!currentUser) {
			onRequireAuth?.();
			setStatusMessage({
				type: "info",
				text: isAr ? "يرجى تسجيل الدخول أولاً لربط جهازك بإشعارات KRYPTON FF." : isFr ? "Connectez-vous pour activer les notifications sur cet appareil." : "Please sign in first to link this device to KRYPTON FF notifications."
			});
			return;
		}
		setSubmitting(true);
		try {
			const res = await enablePushNotifications({ authToken });
			setCapabilities(detectPushCapabilities());
			if (res.ok) {
				if (res.devices) setDevices(res.devices);
				else await loadState();
				setStatusMessage({
					type: "success",
					text: isAr ? "تم تفعيل إشعارات KRYPTON FF على هذا الجهاز بنجاح! ستصلك تنبيهات الإدارة المهمة فقط." : isFr ? "Notifications KRYPTON FF activées avec succès sur cet appareil." : "KRYPTON FF notifications enabled on this device! You will receive manual admin updates only."
				});
			} else setStatusMessage({
				type: "error",
				text: res.error || (isAr ? "تعذّر تفعيل الإشعارات على هذا المتصفح." : "Could not enable notifications on this browser.")
			});
		} catch (err) {
			setStatusMessage({
				type: "error",
				text: err instanceof Error ? err.message : isAr ? "حدث خطأ أثناء تفعيل الإشعارات." : "Unexpected error enabling notifications."
			});
		} finally {
			setSubmitting(false);
		}
	};
	const handleDisable = async (subscriptionId) => {
		if (!currentUser) return;
		setStatusMessage(null);
		setDisablingId(subscriptionId || "all");
		try {
			const res = await disablePushNotifications({
				authToken,
				subscriptionId
			});
			setCapabilities(detectPushCapabilities());
			if (res.ok) {
				if (res.devices) setDevices(res.devices);
				else await loadState();
				setStatusMessage({
					type: "info",
					text: subscriptionId ? isAr ? "تم إيقاف الإشعارات عن الجهاز المحدد." : "Notifications disabled for the selected device." : isAr ? "تم إيقاف إشعارات Web Push عن جميع أجهزتك المسجّلة." : "Web Push notifications disabled on your registered devices."
				});
			} else setStatusMessage({
				type: "error",
				text: res.error || (isAr ? "تعذّر إيقاف الإشعارات." : "Failed to disable notifications.")
			});
		} catch (err) {
			setStatusMessage({
				type: "error",
				text: err instanceof Error ? err.message : "Failed to disable notifications."
			});
		} finally {
			setDisablingId(null);
		}
	};
	const enableButtonLabel = isAr ? "تفعيل إشعارات KRYPTON FF 🔔" : isFr ? "Activer les notifications KRYPTON FF 🔔" : "Enable KRYPTON FF Notifications 🔔";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: `rounded-2xl border border-orange-500/25 bg-[#0E1326]/90 ${compact ? "p-4" : "p-5 sm:p-6"} space-y-4`,
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex flex-wrap items-start justify-between gap-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "space-y-1",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "flex h-9 w-9 items-center justify-center rounded-xl border border-orange-500/35 bg-orange-500/15 text-orange-400",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Bell, { className: "h-4.5 w-4.5" })
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
							className: "font-display text-sm sm:text-base font-bold text-[#F8FAFC]",
							children: isAr ? "إشعارات KRYPTON FF الفورية (Web Push)" : isFr ? "Notifications Push KRYPTON FF" : "KRYPTON FF Web Push Notifications"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-[11px] text-[#94A3B8]",
							children: isAr ? "تُرسل فقط يدوياً من إدارة المنصة للتحديثات، الصيانة، وعودة الخدمات — بدون أي رسائل مزعجة أو تلقائية." : isFr ? "Envoyées uniquement manuellement par l’administration (mises à jour, maintenance, alertes). Aucun spam." : "Sent strictly manually by KRYPTON FF admins for updates, maintenance, and service alerts — zero automated spam."
						})] })]
					})
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center gap-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: `inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold ${isEnabledForUser ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-300" : capabilities.permission === "denied" ? "border-red-400/35 bg-red-500/15 text-red-300" : "border-white/10 bg-white/5 text-[#CBD5E1]"}`,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: `h-2 w-2 rounded-full ${isEnabledForUser ? "bg-emerald-400" : capabilities.permission === "denied" ? "bg-red-400" : "bg-slate-400"}` }), isEnabledForUser ? isAr ? `مفعّلة (${activeDevices.length})` : `Active (${activeDevices.length})` : capabilities.permission === "denied" ? isAr ? "مرفوضة من المتصفح" : "Blocked in Browser" : isAr ? "غير مفعّلة" : "Not Enabled"]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => void loadState(),
						disabled: loading,
						className: "flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-[#080B16] text-[#94A3B8] hover:text-white cursor-pointer",
						title: isAr ? "تحديث الحالة" : "Refresh status",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: `h-3.5 w-3.5 ${loading ? "animate-spin" : ""}` })
					})]
				})]
			}),
			!capabilities.supported && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-200 flex items-start gap-2.5",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleAlert, { className: "h-4 w-4 shrink-0 mt-0.5 text-amber-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "space-y-1",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "font-semibold",
						children: capabilities.isIosNonStandalone ? isAr ? "مطلوب تثبيت التطبيق على iOS" : "Install App Required on iOS" : isAr ? "الإشعارات غير متاحة في هذه الجلسة" : "Notifications Unavailable Here"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-amber-100/90 leading-relaxed",
						children: capabilities.reason
					})]
				})]
			}),
			capabilities.supported && capabilities.permission === "denied" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-xs text-red-200 flex items-start gap-2.5",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(BellOff, { className: "h-4 w-4 shrink-0 mt-0.5 text-red-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "space-y-1",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "font-semibold",
						children: isAr ? "أذونات الإشعارات محظورة في هذا المتصفح" : "Browser Notification Permission Denied"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-red-100/85 leading-relaxed",
						children: isAr ? "لإعادة تفعيلها: اضغط على أيقونة القفل أو الإعدادات بجانب رابط الموقع في شريط المتصفح ← الأذونات ← الإشعارات ← السماح (Allow)، ثم اضغط على زر التفعيل أدناه." : "To re-enable: open the browser Site Settings (lock/tune icon next to the URL) -> Permissions -> Notifications -> Allow, then click the button below."
					})]
				})]
			}),
			capabilities.supported && pushConfig && !vapidReady && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-200 flex items-start gap-2.5",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleAlert, { className: "h-4 w-4 shrink-0 mt-0.5 text-amber-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { children: isAr ? "مفتاح التشفير العام Web Push VAPID غير مضبوط حالياً في إعدادات الخادم (VITE_FIREBASE_VAPID_KEY)." : "Web Push VAPID public key is not yet configured in environment settings (VITE_FIREBASE_VAPID_KEY)." })]
			}),
			statusMessage && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: `rounded-xl border p-3 text-xs flex items-start gap-2 ${statusMessage.type === "success" ? "border-emerald-400/35 bg-emerald-500/10 text-emerald-200" : statusMessage.type === "error" ? "border-red-400/35 bg-red-500/10 text-red-200" : "border-cyan-400/35 bg-cyan-500/10 text-cyan-200"}`,
				children: [statusMessage.type === "success" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-4 w-4 shrink-0 mt-0.5" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleAlert, { className: "h-4 w-4 shrink-0 mt-0.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: statusMessage.text })]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex flex-wrap items-center gap-2.5",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					onClick: () => void handleEnableClick(),
					disabled: submitting || !capabilities.supported,
					className: "inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FF7A00] via-[#FF5500] to-[#FF3D00] px-5 py-2.5 text-xs font-extrabold text-white shadow-lg shadow-orange-500/20 hover:brightness-110 disabled:opacity-50 cursor-pointer transition",
					children: [submitting ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-4 w-4 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Bell, { className: "h-4 w-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: activeDevices.length > 0 && capabilities.permission === "granted" ? isAr ? "تحديث / تسجيل هذا الجهاز" : "Refresh / Link This Device" : enableButtonLabel })]
				}), currentUser && activeDevices.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					onClick: () => void handleDisable(),
					disabled: disablingId !== null,
					className: "inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-2 text-xs font-semibold text-red-200 hover:bg-red-500/20 disabled:opacity-50 cursor-pointer transition",
					children: [disablingId === "all" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3.5 w-3.5 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(BellOff, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "إيقاف الإشعارات" : "Disable Notifications" })]
				})]
			}),
			currentUser && activeDevices.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "space-y-2 pt-3 border-t border-white/10",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center justify-between text-[11px] text-[#94A3B8]",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "inline-flex items-center gap-1.5 font-semibold text-[#CBD5E1]",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, { className: "h-3.5 w-3.5 text-[#00E5FF]" }), isAr ? "الأجهزة المفعّلة على حسابك" : "Active Subscribed Devices"]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "font-mono-tabular",
						children: activeDevices.length
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "grid grid-cols-1 sm:grid-cols-2 gap-2",
					children: activeDevices.map((dev) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#080B16]/85 px-3 py-2 text-[11px]",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2 min-w-0",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Smartphone, { className: "h-4 w-4 shrink-0 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "min-w-0",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "font-bold text-white capitalize truncate",
									children: [
										dev.platform,
										" · ",
										dev.browser
									]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "text-[10px] text-[#94A3B8] font-mono-tabular truncate",
									children: [
										"Token ",
										dev.tokenPreview,
										" · ",
										new Date(dev.lastSeenAt).toLocaleDateString()
									]
								})]
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => void handleDisable(dev.id),
							disabled: disablingId === dev.id,
							className: "shrink-0 rounded-lg border border-red-400/25 p-1.5 text-red-300 hover:bg-red-500/15 disabled:opacity-50 cursor-pointer",
							title: isAr ? "إلغاء هذا الجهاز" : "Unsubscribe device",
							children: disablingId === dev.id ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3.5 w-3.5 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "h-3.5 w-3.5" })
						})]
					}, dev.id))
				})]
			})
		]
	});
}
// src/components/AccountSettingsPage.tsx
var FALLBACK_AVATAR = "/assets/aistudio/Game_Streamer_9920a294.jpeg";
var FALLBACK_BANNER = "/assets/freefire/ff_hero_bg.jpg";
var LEGACY_REPLACED_AVATAR_IDS = /* @__PURE__ */ new Set([
	"ff_char_1",
	"ff_char_2",
	"ff_char_3",
	"ff_char_4",
	"ff_icon",
	"pubg_icon",
	"pubg_keyart"
]);
var DEFAULT_AVATARS_FALLBACK = [
	{
		id: "pubg_helmet",
		name: "PUBG Level 3 Helmet",
		category: "pubg",
		badge: "PUBG Mobile",
		url: "/assets/aistudio/6226f295-a2d7-4c88-8900-aaa2e7f466c5_64910f75.jpeg",
		active: true
	},
	{
		id: "pubg_lion_hero",
		name: "PUBG Mobile Lion Hero",
		category: "pubg",
		badge: "PUBG Mobile",
		url: "/assets/aistudio/8c4de604-fef3-46a8-8a20-c4d8edd2075b_c7c26f3b.jpeg",
		active: true
	},
	{
		id: "pubg_shinobi_collab",
		name: "PUBG Mobile x Shinobi",
		category: "pubg",
		badge: "PUBG Mobile",
		url: "/assets/aistudio/a44dc621-22ef-45a5-85c1-97ea35424b4f_658b4056.jpeg",
		active: true
	},
	{
		id: "anime_itachi",
		name: "Itachi Uchiha",
		category: "anime",
		badge: "Anime",
		url: "/assets/aistudio/Itachi_bb1e8553.jpeg",
		active: true
	},
	{
		id: "anime_gojo",
		name: "Satoru Gojo",
		category: "anime",
		badge: "Anime",
		url: "/assets/aistudio/Satoru_Gojo_a52b09f9.jpeg",
		active: true
	},
	{
		id: "anime_minato",
		name: "Minato Namikaze",
		category: "anime",
		badge: "Anime",
		url: "/assets/aistudio/Minato_105ca85e.jpeg",
		active: true
	},
	{
		id: "krypton_ai_bot",
		name: "KRYPTON Red Bot",
		category: "gaming",
		badge: "KRYPTON AI",
		url: "/assets/aistudio/Game_Streamer_9920a294.jpeg",
		active: true
	},
	{
		id: "region_brazil",
		name: "Brazil Server (BR)",
		category: "gaming",
		badge: "BR Region",
		url: "/assets/aistudio/Brazil_7485a678.jpeg",
		active: true
	}
];
var DEFAULT_BANNERS_FALLBACK = [
	{
		id: "ff-banner-hero",
		name: "Free Fire Arena",
		category: "freefire",
		badge: "Free Fire",
		url: "/assets/freefire/ff_hero_bg.jpg",
		active: true
	},
	{
		id: "ff-banner-esports",
		name: "FF Esports Stage",
		category: "freefire",
		badge: "Free Fire",
		url: "/assets/freefire/ff_esports_bg.jpg",
		active: true
	},
	{
		id: "ff-banner-event-1",
		name: "World Series Drop",
		category: "freefire",
		badge: "Free Fire",
		url: "/assets/freefire/ff_event_1.jpg",
		active: true
	},
	{
		id: "ff-banner-event-3",
		name: "Booyah Day",
		category: "freefire",
		badge: "Free Fire",
		url: "/assets/freefire/ff_event_3.jpg",
		active: true
	},
	{
		id: "ff-banner-event-4",
		name: "Squad Tactical Assault",
		category: "freefire",
		badge: "Free Fire",
		url: "/assets/freefire/ff_event_4.jpg",
		active: true
	},
	{
		id: "ff-banner-promo",
		name: "Free Fire Reloaded",
		category: "freefire",
		badge: "Free Fire",
		url: "/assets/freefire/ff_promo_2025.jpg",
		active: true
	},
	{
		id: "pubg-banner-1",
		name: "Erangel Frontline",
		category: "pubg",
		badge: "PUBG Mobile",
		url: "/assets/pubg/pubg_official_1.jpg",
		active: true
	},
	{
		id: "pubg-banner-2",
		name: "PUBG Squad Drop",
		category: "pubg",
		badge: "PUBG Mobile",
		url: "/assets/pubg/pubg_official_2.jpg",
		active: true
	},
	{
		id: "pubg-banner-keyart",
		name: "PUBG Battlegrounds Key Art",
		category: "pubg",
		badge: "PUBG Mobile",
		url: "/assets/pubg/pubg_official_keyart.jpg",
		active: true
	}
];
var THEME_ACCENTS = {
	cyber_cyan: {
		labelAr: "سيان سايبر",
		labelEn: "Cyber Cyan",
		labelFr: "Cyan Cyber",
		primary: "#00E5FF",
		ring: "ring-[#00E5FF]/60",
		gradient: "from-[#00E5FF] to-[#2563EB]",
		softBg: "bg-[#00E5FF]/12 text-[#00E5FF] border-[#00E5FF]/35"
	},
	neon_purple: {
		labelAr: "بنفسجي نيون",
		labelEn: "Neon Purple",
		labelFr: "Violet Néon",
		primary: "#A855F7",
		ring: "ring-[#A855F7]/60",
		gradient: "from-[#A855F7] to-[#6366F1]",
		softBg: "bg-[#A855F7]/12 text-[#C084FC] border-[#A855F7]/35"
	},
	emerald_core: {
		labelAr: "زمردي كريبتون",
		labelEn: "Emerald Core",
		labelFr: "Émeraude",
		primary: "#00FF87",
		ring: "ring-[#00FF87]/60",
		gradient: "from-[#00FF87] to-[#059669]",
		softBg: "bg-[#00FF87]/12 text-[#00FF87] border-[#00FF87]/35"
	},
	solar_gold: {
		labelAr: "ذهبي ملكي",
		labelEn: "Solar Gold",
		labelFr: "Or Solaire",
		primary: "#FBBF24",
		ring: "ring-[#FBBF24]/60",
		gradient: "from-[#FBBF24] to-[#D97706]",
		softBg: "bg-[#FBBF24]/12 text-[#FBBF24] border-[#FBBF24]/35"
	},
	crimson_edge: {
		labelAr: "قرمزي ناري",
		labelEn: "Crimson Edge",
		labelFr: "Carmin",
		primary: "#F43F5E",
		ring: "ring-[#F43F5E]/60",
		gradient: "from-[#F43F5E] to-[#9333EA]",
		softBg: "bg-[#F43F5E]/12 text-[#FB7185] border-[#F43F5E]/35"
	}
};
var PROFILE_BACKGROUNDS = {
	obsidian_grid: {
		labelAr: "أوبسيديان",
		labelEn: "Obsidian",
		labelFr: "Obsidienne",
		className: "bg-[#0E1326]/95"
	},
	cyber_aurora: {
		labelAr: "أورورا سايبر",
		labelEn: "Cyber Aurora",
		labelFr: "Aurore Cyber",
		className: "bg-[radial-gradient(ellipse_at_top_right,rgba(0,229,255,0.16),transparent_55%),radial-gradient(ellipse_at_bottom_left,rgba(147,51,234,0.16),transparent_55%),#0E1326]"
	},
	emerald_matrix: {
		labelAr: "زمردي تكتيكي",
		labelEn: "Emerald Matrix",
		labelFr: "Matrice Émeraude",
		className: "bg-[radial-gradient(ellipse_at_top,rgba(0,255,135,0.13),transparent_60%),#0B1419]"
	},
	midnight_nebula: {
		labelAr: "سديم الليل",
		labelEn: "Midnight Nebula",
		labelFr: "Nébuleuse",
		className: "bg-[radial-gradient(ellipse_at_top_left,rgba(168,85,247,0.2),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(37,99,235,0.18),transparent_55%),#0A0D1C]"
	},
	carbon_stealth: {
		labelAr: "كاربون داكن",
		labelEn: "Carbon Stealth",
		labelFr: "Carbone",
		className: "bg-gradient-to-br from-[#0F172A] via-[#0B1120] to-[#060913]"
	}
};
var DEFAULT_PRIVACY = {
	showUid: true,
	showActivity: true,
	showFavorites: true
};
var AccountSettingsPage = ({ currentUser, authToken, avatarPresets, bannerPresets, profileSettings, onBackToHome, onOpenAuth, onLogout, onUserUpdated, onQuickCheckUid }) => {
	const { lang, setLang } = useI18n();
	const isAr = lang === "ar";
	const isFr = lang === "fr";
	const BackIcon = isAr ? ArrowRight : ArrowLeft;
	const [activeTab, setActiveTab] = (0, import_react.useState)("overview");
	const [libraryFilter, setLibraryFilter] = (0, import_react.useState)("all");
	const [libraryMediaType, setLibraryMediaType] = (0, import_react.useState)("avatars");
	const [username, setUsername] = (0, import_react.useState)(currentUser?.username || "");
	const [fullName, setFullName] = (0, import_react.useState)(currentUser?.fullName || currentUser?.username || "");
	const [bio, setBio] = (0, import_react.useState)(currentUser?.bio || "");
	const [favoriteUid, setFavoriteUid] = (0, import_react.useState)(currentUser?.favoriteUid || "");
	const [profileTheme, setProfileTheme] = (0, import_react.useState)(currentUser?.profileTheme || profileSettings?.defaultTheme || "cyber_cyan");
	const [profileBackground, setProfileBackground] = (0, import_react.useState)(currentUser?.profileBackground || profileSettings?.defaultBackground || "obsidian_grid");
	const [privacy, setPrivacy] = (0, import_react.useState)(currentUser?.privacy || DEFAULT_PRIVACY);
	const [favorites, setFavorites] = (0, import_react.useState)(currentUser?.favorites || []);
	const [previewItem, setPreviewItem] = (0, import_react.useState)(null);
	const [cropFile, setCropFile] = (0, import_react.useState)(null);
	const [cropMode, setCropMode] = (0, import_react.useState)("avatar");
	const [cropOpen, setCropOpen] = (0, import_react.useState)(false);
	const avatarInputRef = (0, import_react.useRef)(null);
	const bannerInputRef = (0, import_react.useRef)(null);
	const [toast, setToast] = (0, import_react.useState)(null);
	const [savingProfile, setSavingProfile] = (0, import_react.useState)(false);
	const [uploadingMedia, setUploadingMedia] = (0, import_react.useState)(false);
	const [revertingAvatar, setRevertingAvatar] = (0, import_react.useState)(false);
	const [revertingBanner, setRevertingBanner] = (0, import_react.useState)(false);
	const [resettingProfile, setResettingProfile] = (0, import_react.useState)(false);
	const [copiedId, setCopiedId] = (0, import_react.useState)(null);
	const [bannerError, setBannerError] = (0, import_react.useState)(false);
	const currentUserId = currentUser?.id ?? null;
	const [loadingDnaCards, setLoadingDnaCards] = (0, import_react.useState)(false);
	const [dnaCardsError, setDnaCardsError] = (0, import_react.useState)(null);
	const [dnaCards, setDnaCards] = (0, import_react.useState)(() => getDnaCardsCache(currentUserId)?.dnaCards ?? []);
	const dnaAbortRef = (0, import_react.useRef)(null);
	const loadedDnaForUserRef = (0, import_react.useRef)(isCacheFresh(getDnaCardsCache(currentUserId)) ? currentUserId : null);
	(0, import_react.useEffect)(() => {
		if (!currentUser) return;
		setUsername(currentUser.username || "");
		setFullName(currentUser.fullName || currentUser.username || "");
		setBio(currentUser.bio || "");
		setFavoriteUid(currentUser.favoriteUid || "");
		if (currentUser.profileTheme) setProfileTheme(currentUser.profileTheme);
		if (currentUser.profileBackground) setProfileBackground(currentUser.profileBackground);
		if (currentUser.privacy) setPrivacy(currentUser.privacy);
		if (Array.isArray(currentUser.favorites)) setFavorites(currentUser.favorites);
		setBannerError(false);
	}, [
		currentUser?.id,
		currentUser?.username,
		currentUser?.fullName,
		currentUser?.bio,
		currentUser?.favoriteUid,
		currentUser?.profileTheme,
		currentUser?.profileBackground,
		currentUser?.bannerUrl,
		currentUser?.privacy,
		currentUser?.favorites
	]);
	(0, import_react.useEffect)(() => {
		if (!toast) return;
		const t = window.setTimeout(() => setToast(null), 4200);
		return () => window.clearTimeout(t);
	}, [toast]);
	const showSuccess = (0, import_react.useCallback)((text) => setToast({
		type: "success",
		text
	}), []);
	const showError = (0, import_react.useCallback)((text) => setToast({
		type: "error",
		text
	}), []);
	const loadDnaCardsData = (0, import_react.useCallback)(async (options) => {
		if (!currentUserId) return;
		const cached = getDnaCardsCache(currentUserId);
		if (cached) setDnaCards(cached.dnaCards);
		if (!options?.force && (loadedDnaForUserRef.current === currentUserId || isCacheFresh(cached))) {
			loadedDnaForUserRef.current = currentUserId;
			return;
		}
		dnaAbortRef.current?.abort();
		const controller = new AbortController();
		dnaAbortRef.current = controller;
		setLoadingDnaCards(true);
		setDnaCardsError(null);
		try {
			const res = await fetch(apiUrl("/api/dna/cards"), {
				credentials: "include",
				cache: "no-store",
				signal: controller.signal,
				headers: getAuthHeaders(authToken)
			});
			const parsed = await readJsonSafe(res);
			if (controller.signal.aborted) return;
			if (!parsed.ok || !parsed.data) {
				setDnaCardsError(parsed.error || parsed.data?.error || (isAr ? "تعذّر تحميل بطاقات DNA." : isFr ? "Échec du chargement des cartes DNA." : "Failed to load DNA cards."));
				return;
			}
			loadedDnaForUserRef.current = currentUserId;
			markServerOnline();
			const nextCards = Array.isArray(parsed.data.cards) ? parsed.data.cards : [];
			setDnaCards(nextCards);
			setDnaCardsCache(currentUserId, nextCards);
		} catch (err) {
			if (err?.name === "AbortError") return;
			const reachable = await probeServerReachability({ force: true });
			setDnaCardsError(reachable ? getServiceUnavailableMessage("dna", lang) : getNetworkOfflineMessage("dna", lang));
		} finally {
			if (dnaAbortRef.current === controller) {
				dnaAbortRef.current = null;
				setLoadingDnaCards(false);
			}
		}
	}, [
		currentUserId,
		authToken,
		isAr,
		isFr,
		lang
	]);
	(0, import_react.useEffect)(() => {
		if (!currentUserId) {
			loadedDnaForUserRef.current = null;
			setDnaCards([]);
			setDnaCardsError(null);
			return;
		}
		if (activeTab === "dna_cards" || activeTab === "overview") loadDnaCardsData();
	}, [
		currentUserId,
		activeTab,
		loadDnaCardsData
	]);
	(0, import_react.useEffect)(() => {
		return () => {
			dnaAbortRef.current?.abort();
		};
	}, []);
	const normalizedAvatars = (0, import_react.useMemo)(() => {
		const source = Array.isArray(avatarPresets) && avatarPresets.length > 0 ? avatarPresets.filter((a) => a.active !== false && !a.url.includes("/assets/cartoon/") && !LEGACY_REPLACED_AVATAR_IDS.has(a.id)) : DEFAULT_AVATARS_FALLBACK;
		return (source.length > 0 ? source : DEFAULT_AVATARS_FALLBACK).map((item) => ({
			...item,
			normCategory: item.category === "pubg" ? "pubg" : item.category === "anime" ? "anime" : item.category === "gaming" ? "gaming" : "freefire"
		}));
	}, [avatarPresets]);
	const normalizedBanners = (0, import_react.useMemo)(() => {
		return Array.isArray(bannerPresets) && bannerPresets.length > 0 ? bannerPresets.filter((b) => b.active !== false) : DEFAULT_BANNERS_FALLBACK;
	}, [bannerPresets]);
	const filteredAvatars = (0, import_react.useMemo)(() => {
		if (libraryFilter === "all") return normalizedAvatars;
		return normalizedAvatars.filter((a) => a.normCategory === libraryFilter);
	}, [normalizedAvatars, libraryFilter]);
	const filteredBanners = (0, import_react.useMemo)(() => {
		if (libraryFilter === "all") return normalizedBanners;
		return normalizedBanners.filter((b) => b.category === libraryFilter);
	}, [normalizedBanners, libraryFilter]);
	const activeAccent = THEME_ACCENTS[profileTheme] || THEME_ACCENTS.cyber_cyan;
	const activeBg = PROFILE_BACKGROUNDS[profileBackground] || PROFILE_BACKGROUNDS.obsidian_grid;
	const copyText = (value, key) => {
		navigator.clipboard?.writeText(value).catch(() => {});
		setCopiedId(key);
		window.setTimeout(() => setCopiedId(null), 1800);
	};
	const handleFileSelected = (e, mode) => {
		const file = e.target.files?.[0] || null;
		e.target.value = "";
		if (!file) return;
		setCropMode(mode);
		setCropFile(file);
		setCropOpen(true);
	};
	const handleCropConfirmed = async (dataUrl) => {
		setUploadingMedia(true);
		try {
			const res = await fetch(apiUrl(cropMode === "avatar" ? "/api/user/avatar" : "/api/user/banner"), {
				method: "POST",
				credentials: "include",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				body: JSON.stringify({ dataUrl })
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !parsed.data?.user) {
				showError(parsed.error || (isAr ? "فشل رفع الصورة. تأكد من الصيغة والحجم." : "Image upload failed."));
				return;
			}
			onUserUpdated(parsed.data.user);
			setBannerError(false);
			setCropOpen(false);
			setCropFile(null);
			showSuccess(cropMode === "avatar" ? isAr ? "تم قص وحفظ الصورة الشخصية بنجاح!" : isFr ? "Avatar recadré et enregistré !" : "Avatar cropped and saved successfully!" : isAr ? "تم قص وحفظ صورة الغلاف بنجاح!" : isFr ? "Bannière recadrée et enregistrée !" : "Banner cropped and saved successfully!");
		} catch {
			showError(isAr ? "تعذّر الاتصال بالخادم أثناء رفع الصورة." : "Network error uploading image.");
		} finally {
			setUploadingMedia(false);
		}
	};
	const handleApplyPreset = async (type, url, label) => {
		setSavingProfile(true);
		try {
			const body = type === "avatar" ? { avatarUrl: url } : { bannerUrl: url };
			const res = await fetch(apiUrl("/api/user/profile"), {
				method: "PUT",
				credentials: "include",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				body: JSON.stringify(body)
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !parsed.data?.user) {
				showError(parsed.error || (isAr ? "تعذّر حفظ الصورة المختارة." : "Failed to apply image."));
				return;
			}
			onUserUpdated(parsed.data.user);
			setBannerError(false);
			setPreviewItem(null);
			showSuccess(isAr ? `تم اعتماد "${label}" بنجاح!` : isFr ? `"${label}" appliqué avec succès !` : `"${label}" applied successfully!`);
		} catch {
			showError(isAr ? "حدث خطأ أثناء الاتصال بالخادم." : "Network error.");
		} finally {
			setSavingProfile(false);
		}
	};
	const handleRevertMedia = async (type) => {
		if (type === "avatar") setRevertingAvatar(true);
		else setRevertingBanner(true);
		try {
			const res = await fetch(apiUrl(type === "avatar" ? "/api/user/avatar/revert" : "/api/user/banner/revert"), {
				method: "POST",
				credentials: "include",
				headers: getAuthHeaders(authToken)
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !parsed.data?.user) {
				showError(parsed.error || (isAr ? "لا توجد صورة سابقة." : "No previous image found."));
				return;
			}
			onUserUpdated(parsed.data.user);
			setBannerError(false);
			showSuccess(isAr ? type === "avatar" ? "تمت استعادة الصورة الشخصية السابقة." : "تمت استعادة صورة الغلاف السابقة." : "Previous image restored.");
		} catch {
			showError(isAr ? "خطأ أثناء الاستعادة." : "Failed to revert.");
		} finally {
			setRevertingAvatar(false);
			setRevertingBanner(false);
		}
	};
	const handleSaveProfileSettings = async (e) => {
		e?.preventDefault();
		setSavingProfile(true);
		try {
			const payload = {
				username: username.trim(),
				fullName: fullName.trim() || username.trim(),
				bio: bio.trim(),
				favoriteUid: favoriteUid.trim(),
				profileTheme,
				profileBackground,
				privacy,
				preferredLanguage: lang
			};
			const res = await fetch(apiUrl("/api/user/profile"), {
				method: "PUT",
				credentials: "include",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				body: JSON.stringify(payload)
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !parsed.data?.user) {
				showError(parsed.error || (isAr ? "تعذّر حفظ الإعدادات." : "Failed to save settings."));
				return;
			}
			onUserUpdated(parsed.data.user);
			showSuccess(isAr ? "تم حفظ إعدادات ملفك الشخصي بنجاح!" : isFr ? "Paramètres enregistrés !" : "Profile settings saved successfully!");
		} catch {
			showError(isAr ? "خطأ أثناء الاتصال بالخادم." : "Network error saving profile.");
		} finally {
			setSavingProfile(false);
		}
	};
	const handleToggleFavorite = async (item) => {
		const exists = favorites.some((f) => f.url === item.url);
		const next = exists ? favorites.filter((f) => f.url !== item.url) : [{
			id: item.id,
			title: item.title,
			category: item.category,
			url: item.url,
			addedAt: (/* @__PURE__ */ new Date()).toISOString()
		}, ...favorites].slice(0, 24);
		setFavorites(next);
		try {
			const res = await fetch(apiUrl("/api/user/profile"), {
				method: "PUT",
				credentials: "include",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				body: JSON.stringify({ favorites: next })
			});
			const parsed = await readJsonSafe(res);
			if (parsed.ok && parsed.data?.user) onUserUpdated(parsed.data.user);
			showSuccess(exists ? isAr ? "تمت الإزالة من المفضلة." : "Removed from favorites." : isAr ? "تمت الإضافة إلى المفضلة!" : "Added to favorites!");
		} catch {
			setFavorites(favorites);
			showError(isAr ? "تعذّر تحديث المفضلة." : "Could not update favorites.");
		}
	};
	const handleResetDefaults = async () => {
		setResettingProfile(true);
		try {
			const res = await fetch(apiUrl("/api/user/profile/reset"), {
				method: "POST",
				credentials: "include",
				headers: getAuthHeaders(authToken)
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !parsed.data?.user) {
				showError(parsed.error || (isAr ? "تعذّرت إعادة الضبط." : "Failed to reset profile."));
				return;
			}
			onUserUpdated(parsed.data.user);
			showSuccess(isAr ? "تمت إعادة مظهر الملف الشخصي إلى الإعدادات الافتراضية." : "Profile appearance reset to defaults.");
		} catch {
			showError(isAr ? "خطأ في الشبكة." : "Network error.");
		} finally {
			setResettingProfile(false);
		}
	};
	if (!currentUser) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "mx-auto w-full min-w-0 max-w-3xl px-4 py-16",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "rounded-3xl border border-white/10 bg-[#0E1326]/90 backdrop-blur-xl p-8 sm:p-10 text-center space-y-5 shadow-2xl",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#00E5FF]/15 text-[#00E5FF] border border-[#00E5FF]/30",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(User, { className: "h-8 w-8" })
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
					className: "font-display text-2xl font-bold text-[#F8FAFC]",
					children: isAr ? "ملفك الشخصي الاحترافي" : isFr ? "Votre Profil Gaming" : "Your Gaming Profile"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "text-sm text-[#94A3B8] max-w-md mx-auto leading-relaxed",
					children: isAr ? "سجّل الدخول لتخصيص صورتك الشخصية، الغلاف، مكتبة صور Free Fire وPUBG والأنمي، وإدارة بطاقات DNA المجانية." : isFr ? "Connectez-vous pour personnaliser votre avatar, bannière, galerie et vos cartes DNA gratuites." : "Sign in to customize your avatar, banner, Free Fire / PUBG / Anime image library, and free DNA cards."
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex flex-wrap items-center justify-center gap-3 pt-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => onOpenAuth("login"),
						className: "min-h-[44px] rounded-xl bg-[#00E5FF] px-6 py-2.5 text-sm font-bold text-[#080B16] cursor-pointer",
						children: isAr ? "تسجيل الدخول" : isFr ? "Connexion" : "Sign In"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => onOpenAuth("register"),
						className: "min-h-[44px] rounded-xl border border-white/10 bg-white/5 px-6 py-2.5 text-sm font-semibold text-[#F8FAFC] hover:bg-white/10 cursor-pointer",
						children: isAr ? "إنشاء حساب" : isFr ? "Créer un compte" : "Create Account"
					})]
				})
			]
		})
	});
	const resolvedBanner = bannerError || !currentUser.bannerUrl ? profileSettings?.defaultBannerUrl || FALLBACK_BANNER : resolveAvatarSrc(currentUser.bannerUrl) || FALLBACK_BANNER;
	const stats = currentUser.activityStats;
	const joinedFormatted = currentUser.createdAt ? new Date(currentUser.createdAt).toLocaleDateString(isAr ? "ar-EG" : isFr ? "fr-FR" : "en-US", {
		year: "numeric",
		month: "short",
		day: "numeric"
	}) : "—";
	const tabs = [
		{
			id: "overview",
			icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(User, { className: "h-4 w-4" }),
			label: isAr ? "نظرة عامة" : isFr ? "Aperçu" : "Overview"
		},
		{
			id: "library",
			icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Image, { className: "h-4 w-4" }),
			label: isAr ? "مكتبة الصور" : isFr ? "Bibliothèque" : "Media Library"
		},
		{
			id: "dna_cards",
			icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Dna, { className: "h-4 w-4" }),
			label: isAr ? "بطاقات DNA" : isFr ? "Cartes DNA" : "DNA Cards"
		},
		{
			id: "favorites",
			icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Heart, { className: "h-4 w-4" }),
			label: isAr ? `المفضلة (${favorites.length})` : isFr ? `Favoris (${favorites.length})` : `Favorites (${favorites.length})`
		},
		{
			id: "settings",
			icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Settings, { className: "h-4 w-4" }),
			label: isAr ? "الإعدادات" : isFr ? "Paramètres" : "Settings"
		}
	];
	const isFavoriteUrl = (url) => favorites.some((f) => f.url === url);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "mx-auto w-full max-w-5xl px-3.5 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-5 sm:space-y-6",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex flex-wrap items-center justify-between gap-2.5",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					onClick: onBackToHome,
					className: "inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-white/10 bg-[#0E1326]/80 px-4 py-2 text-xs font-semibold text-[#CBD5E1] hover:text-white hover:border-white/10 transition cursor-pointer shrink-0",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(BackIcon, { className: "h-4 w-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "العودة للرئيسية" : isFr ? "Accueil" : "Back Home" })]
				}), toast && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					role: "status",
					className: `max-w-full inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold shadow-lg backdrop-blur-md ${toast.type === "success" ? "border-[#00FF87]/40 bg-[#00FF87]/12 text-[#00FF87]" : "border-red-400/40 bg-red-500/15 text-red-200"}`,
					children: [toast.type === "success" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-4 w-4 shrink-0" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleAlert, { className: "h-4 w-4 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "break-words",
						children: toast.text
					})]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
				ref: avatarInputRef,
				type: "file",
				accept: "image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif",
				onChange: (e) => handleFileSelected(e, "avatar"),
				className: "sr-only"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
				ref: bannerInputRef,
				type: "file",
				accept: "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp",
				onChange: (e) => handleFileSelected(e, "banner"),
				className: "sr-only"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
				className: `relative overflow-hidden rounded-3xl border border-white/10 shadow-2xl backdrop-blur-xl ${activeBg.className}`,
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "relative h-44 sm:h-56 w-full overflow-hidden bg-[#080B16]",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
							src: resolvedBanner,
							alt: "Profile banner",
							loading: "eager",
							decoding: "async",
							referrerPolicy: "no-referrer",
							onError: () => setBannerError(true),
							className: "h-full w-full object-cover object-center transition-transform duration-700 hover:scale-[1.02]"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "pointer-events-none absolute inset-0 bg-gradient-to-t from-[#080B16] via-[#080B16]/40 to-transparent" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "absolute top-3 end-3 flex items-center gap-2",
							children: [currentUser.previousBannerUrl && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								disabled: revertingBanner,
								onClick: () => void handleRevertMedia("banner"),
								className: "inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/10 bg-black/55 backdrop-blur-md px-3 py-1.5 text-xs font-semibold text-white hover:bg-black/75 cursor-pointer",
								title: isAr ? "استعادة الغلاف السابق" : "Revert banner",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RotateCcw, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "hidden sm:inline",
									children: isAr ? "الغلاف السابق" : "Revert"
								})]
							}), profileSettings?.allowCustomBannerUpload !== false && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => bannerInputRef.current?.click(),
								className: "inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/25 bg-black/55 backdrop-blur-md px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-black/75 transition cursor-pointer",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Camera, { className: "h-3.5 w-3.5 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "تغيير الغلاف" : isFr ? "Bannière" : "Edit Banner" })]
							})]
						})
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "px-5 sm:px-8 pb-6 -mt-14 sm:-mt-16 relative z-10",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-col sm:flex-row sm:items-end justify-between gap-4",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-col sm:flex-row sm:items-end gap-4 min-w-0",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "relative group w-fit",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: `rounded-3xl p-1 bg-gradient-to-br ${activeAccent.gradient} shadow-xl`,
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(UserAvatar, {
										src: currentUser.avatarUrl || profileSettings?.defaultAvatarUrl || FALLBACK_AVATAR,
										fallbackSrc: FALLBACK_AVATAR,
										name: currentUser.username,
										size: "xl",
										shape: "rounded",
										className: "!h-24 !w-24 sm:!h-28 sm:!w-28 !border-4 !border-[#080B16] !rounded-[20px]"
									})
								}), profileSettings?.allowCustomAvatarUpload !== false && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => avatarInputRef.current?.click(),
									"aria-label": isAr ? "رفع صورة شخصية" : "Upload avatar",
									className: "absolute -bottom-1 -end-1 flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#080B16] bg-[#00E5FF] text-[#080B16] shadow-lg transition hover:scale-105 cursor-pointer",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Camera, { className: "h-4 w-4" })
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "min-w-0 space-y-1.5 pb-1",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex flex-wrap items-center gap-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
											className: "font-display text-2xl sm:text-3xl font-extrabold text-[#F8FAFC] truncate",
											children: currentUser.fullName || currentUser.username
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
											className: `inline-flex items-center gap-1 rounded-lg border px-2.5 py-0.5 text-[11px] font-bold ${currentUser.role === "admin" ? "border-[#FBBF24]/45 bg-[#FBBF24]/15 text-[#FBBF24]" : activeAccent.softBg}`,
											children: [currentUser.role === "admin" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Shield, { className: "h-3 w-3" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sparkles, { className: "h-3 w-3" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: currentUser.role === "admin" ? isAr ? "إدارة KRYPTON" : "Admin" : isAr ? "عضو موثّق" : "Verified Player" })]
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#94A3B8]",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
												className: "font-mono-tabular text-[#CBD5E1]",
												children: ["@", currentUser.username]
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
												type: "button",
												onClick: () => copyText(currentUser.id, "userid"),
												className: "inline-flex items-center gap-1 font-mono-tabular hover:text-white transition cursor-pointer",
												title: isAr ? "نسخ معرّف المستخدم" : "Copy User ID",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: ["ID: ", currentUser.id.slice(0, 8)] }), copiedId === "userid" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "h-3 w-3 text-[#00FF87]" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Copy, { className: "h-3 w-3" })]
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
												className: "inline-flex items-center gap-1",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Calendar, { className: "h-3.5 w-3.5" }), joinedFormatted]
											})
										]
									}),
									bio && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: "text-xs sm:text-sm text-[#CBD5E1] max-w-xl leading-relaxed pt-0.5",
										children: bio
									})
								]
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap items-center gap-2.5 shrink-0",
							children: [
								currentUser.previousAvatarUrl && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									disabled: revertingAvatar,
									onClick: () => void handleRevertMedia("avatar"),
									className: "inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-[#CBD5E1] hover:text-white hover:border-[#00E5FF]/50 hover:bg-white/10 transition cursor-pointer",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RotateCcw, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "الصورة السابقة" : "Revert Avatar" })]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									onClick: () => setActiveTab("library"),
									className: `inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-gradient-to-r ${activeAccent.gradient} px-4 py-2 text-xs font-bold text-[#080B16] shadow-lg transition hover:brightness-110 cursor-pointer`,
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Image, { className: "h-4 w-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "تغيير الصورة / الغلاف" : "Change Look" })]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									onClick: onLogout,
									className: "inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2 text-xs font-semibold text-red-300 hover:bg-red-500/20 hover:text-red-200 transition cursor-pointer",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LogOut, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "تسجيل الخروج" : isFr ? "Déconnexion" : "Log Out" })]
								})
							]
						})]
					}), privacy.showActivity && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mt-6 grid grid-cols-1 sm:grid-cols-3 gap-3 pt-5 border-t border-white/10",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "min-w-0 rounded-2xl border border-white/10 bg-[#080B16]/55 p-3 sm:p-3.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center justify-between gap-1 text-[11px] text-[#94A3B8]",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "truncate",
										children: isAr ? "عمليات الفحص" : isFr ? "Vérifications" : "Total Checks"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Layers, { className: "h-3.5 w-3.5 text-[#00E5FF] shrink-0" })]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "mt-1 font-mono-tabular text-lg sm:text-xl font-bold text-[#F8FAFC] truncate",
									children: stats?.totalChecks ?? 0
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "min-w-0 rounded-2xl border border-white/10 bg-[#080B16]/55 p-3 sm:p-3.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center justify-between gap-1 text-[11px] text-[#94A3B8]",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "truncate",
										children: isAr ? "بطاقات DNA" : isFr ? "Cartes DNA" : "DNA Cards"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Dna, { className: "h-3.5 w-3.5 text-[#00FF87] shrink-0" })]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "mt-1 font-mono-tabular text-lg sm:text-xl font-bold text-[#F8FAFC] truncate",
									children: stats?.dnaCardsCount ?? dnaCards.length
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "min-w-0 rounded-2xl border border-white/10 bg-[#080B16]/55 p-3 sm:p-3.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center justify-between gap-1 text-[11px] text-[#94A3B8]",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "truncate",
										children: isAr ? "الصور المفضلة" : isFr ? "Favoris" : "Saved Favorites"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Heart, { className: "h-3.5 w-3.5 text-[#A855F7] shrink-0" })]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "mt-1 font-mono-tabular text-lg sm:text-xl font-bold text-[#F8FAFC] truncate",
									children: favorites.length
								})]
							})
						]
					})]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("nav", {
				"aria-label": "Profile sections",
				className: "flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-white/10 bg-[#0E1326]/90 p-1.5 backdrop-blur-md no-scrollbar",
				children: tabs.map((tab) => {
					const active = activeTab === tab.id;
					return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => setActiveTab(tab.id),
						className: `inline-flex shrink-0 min-h-[42px] items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold transition cursor-pointer ${active ? activeAccent.softBg : "border-transparent text-[#94A3B8] hover:text-white hover:bg-white/5"}`,
						children: [tab.icon, /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: tab.label })]
					}, tab.id);
				})
			}),
			activeTab === "overview" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid grid-cols-1 lg:grid-cols-3 gap-5",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "lg:col-span-2 space-y-5",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-2xl border border-white/10 bg-[#0E1326]/90 p-5 sm:p-6 space-y-4",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
							className: "font-display text-base font-bold text-[#F8FAFC]",
							children: isAr ? "معلومات اللاعب" : isFr ? "Informations Joueur" : "Player Information"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "min-w-0 rounded-xl border border-white/10 bg-[#080B16]/60 p-3.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-[#94A3B8]",
									children: isAr ? "البريد الإلكتروني" : isFr ? "E-mail" : "Email"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "mt-1 font-mono-tabular text-[#F8FAFC] truncate",
									children: currentUser.email
								})]
							}), privacy.showUid && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "min-w-0 rounded-xl border border-white/10 bg-[#080B16]/60 p-3.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-[#94A3B8]",
									children: isAr ? "UID المفضّل (Free Fire)" : isFr ? "UID Free Fire favori" : "Favorite Free Fire UID"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "mt-1 flex items-center justify-between gap-2 min-w-0",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "font-mono-tabular text-[#F8FAFC] truncate",
										children: currentUser.favoriteUid || (isAr ? "غير محدد" : isFr ? "Non défini" : "Not set")
									}), currentUser.favoriteUid && onQuickCheckUid && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => onQuickCheckUid(currentUser.favoriteUid),
										className: "shrink-0 rounded-lg bg-[#00E5FF]/15 border border-[#00E5FF]/35 px-2.5 py-1 text-[11px] font-bold text-[#00E5FF] cursor-pointer",
										children: isAr ? "فحص سريع" : isFr ? "Vérifier" : "Quick Check"
									})]
								})]
							})]
						})]
					}), privacy.showFavorites && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-2xl border border-white/10 bg-[#0E1326]/90 p-5 sm:p-6 space-y-4",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
								className: "font-display text-base font-bold text-[#F8FAFC]",
								children: isAr ? "الأعمال والصور المفضلة" : "Favorite Artworks"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setActiveTab("library"),
								className: "text-xs font-semibold text-[#00E5FF] hover:underline cursor-pointer",
								children: isAr ? "تصفح المكتبة" : "Browse Library"
							})]
						}), favorites.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-xs text-[#94A3B8] py-4",
							children: isAr ? "لم تقم بإضافة أي صور إلى المفضلة بعد. تصفح مكتبة Free Fire وPUBG والأنمي لحفظ صورك المفضلة." : "No favorites saved yet. Explore the Free Fire, PUBG & Anime library to bookmark your favorites."
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "grid grid-cols-3 sm:grid-cols-4 gap-3",
							children: favorites.slice(0, 4).map((fav) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "group relative aspect-square overflow-hidden rounded-xl border border-white/10 bg-[#080B16]",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
									src: resolveAvatarSrc(fav.url) || FALLBACK_AVATAR,
									alt: fav.title,
									loading: "lazy",
									decoding: "async",
									referrerPolicy: "no-referrer",
									className: "h-full w-full object-cover transition group-hover:scale-105"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-2",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "text-[10px] font-bold text-white truncate",
										children: fav.title
									})
								})]
							}, fav.url))
						})]
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "space-y-4 h-fit",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-2xl border border-white/10 bg-[#0E1326]/90 p-5 sm:p-6 space-y-4",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
							className: "font-display text-base font-bold text-[#F8FAFC]",
							children: isAr ? "تخصيص سريع" : "Quick Actions"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "space-y-2.5",
							children: [
								profileSettings?.allowCustomAvatarUpload !== false && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									onClick: () => avatarInputRef.current?.click(),
									className: "w-full min-h-[44px] flex items-center gap-3 rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-4 py-2.5 text-xs font-bold text-[#00E5FF] hover:bg-[#00E5FF]/15 transition cursor-pointer",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Upload, { className: "h-4 w-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "رفع وقص صورة شخصية جديدة" : "Upload & Crop Avatar" })]
								}),
								profileSettings?.allowCustomBannerUpload !== false && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									onClick: () => bannerInputRef.current?.click(),
									className: "w-full min-h-[44px] flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-semibold text-[#F8FAFC] hover:bg-white/10 transition cursor-pointer",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Camera, { className: "h-4 w-4 text-[#A855F7]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "رفع وقص غلاف الحساب" : "Upload & Crop Banner" })]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									onClick: () => setActiveTab("settings"),
									className: "w-full min-h-[44px] flex items-center gap-3 rounded-xl border border-white/10 bg-[#080B16]/60 px-4 py-2.5 text-xs font-semibold text-[#CBD5E1] hover:text-white transition cursor-pointer",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Palette, { className: "h-4 w-4 text-[#00FF87]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "تخصيص الألوان والخصوصية" : "Customize Theme & Privacy" })]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									onClick: onLogout,
									className: "w-full min-h-[44px] flex items-center gap-3 rounded-xl border border-red-400/25 bg-red-500/10 px-4 py-2.5 text-xs font-semibold text-red-300 hover:bg-red-500/15 transition cursor-pointer",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LogOut, { className: "h-4 w-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "تسجيل الخروج" : "Sign Out" })]
								})
							]
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PushNotificationButton, {
						currentUser,
						authToken,
						onRequireAuth: () => onOpenAuth("login"),
						compact: true
					})]
				})]
			}),
			activeTab === "library" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-2xl border border-white/10 bg-[#0E1326]/90 p-5 sm:p-6 space-y-5",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-col sm:flex-row sm:items-center justify-between gap-4",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
							className: "font-display text-lg font-bold text-[#F8FAFC]",
							children: isAr ? "مكتبة صور الألعاب والأنمي" : "Gaming & Anime Media Library"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-xs text-[#94A3B8] mt-0.5",
							children: isAr ? "اختر صورة Free Fire أو PUBG Mobile أو Anime، أو ارفع صورتك الخاصة مع القص والتكبير." : "Choose curated Free Fire, PUBG Mobile, or Anime visuals, or upload & crop your own."
						})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setLibraryMediaType("avatars"),
								className: `min-h-[38px] rounded-xl border px-3.5 py-1.5 text-xs font-bold cursor-pointer ${libraryMediaType === "avatars" ? activeAccent.softBg : "border-white/10 bg-white/5 text-[#94A3B8]"}`,
								children: isAr ? `الصور الشخصية (${normalizedAvatars.length})` : `Avatars (${normalizedAvatars.length})`
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => {
									setLibraryMediaType("banners");
									if (libraryFilter === "anime" || libraryFilter === "gaming") setLibraryFilter("all");
								},
								className: `min-h-[38px] rounded-xl border px-3.5 py-1.5 text-xs font-bold cursor-pointer ${libraryMediaType === "banners" ? activeAccent.softBg : "border-white/10 bg-white/5 text-[#94A3B8]"}`,
								children: isAr ? `الأغلفة (${normalizedBanners.length})` : `Banners (${normalizedBanners.length})`
							})]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "flex flex-wrap items-center gap-2",
							children: [
								{
									id: "all",
									label: isAr ? "الكل" : "All"
								},
								...libraryMediaType === "banners" || normalizedAvatars.some((a) => a.normCategory === "freefire") ? [{
									id: "freefire",
									label: "Free Fire"
								}] : [],
								{
									id: "pubg",
									label: "PUBG Mobile"
								},
								...libraryMediaType === "avatars" ? [{
									id: "anime",
									label: "Anime"
								}, {
									id: "gaming",
									label: "KRYPTON AI & BR"
								}] : []
							].map((cat) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setLibraryFilter(cat.id),
								className: `min-h-[36px] rounded-lg border px-3 py-1 text-xs font-semibold transition cursor-pointer ${libraryFilter === cat.id ? "border-[#00E5FF]/50 bg-[#00E5FF]/15 text-[#00E5FF]" : "border-white/10 bg-[#080B16]/60 text-[#94A3B8] hover:text-white"}`,
								children: cat.label
							}, cat.id))
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => libraryMediaType === "avatars" ? avatarInputRef.current?.click() : bannerInputRef.current?.click(),
							className: "inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-[#00FF87]/40 bg-[#00FF87]/12 px-4 py-1.5 text-xs font-bold text-[#00FF87] hover:bg-[#00FF87]/20 cursor-pointer",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Upload, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: libraryMediaType === "avatars" ? isAr ? "رفع صورة من جهازك" : "Upload Custom Avatar" : isAr ? "رفع غلاف من جهازك" : "Upload Custom Banner" })]
						})]
					}),
					libraryMediaType === "avatars" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5",
						children: filteredAvatars.map((item) => {
							const isSelected = currentUser.avatarUrl === item.url;
							const fav = isFavoriteUrl(item.url);
							return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: `group relative overflow-hidden rounded-2xl border transition ${isSelected ? "border-[#00E5FF] ring-2 ring-[#00E5FF]/40 bg-[#00E5FF]/10" : "border-white/10 bg-[#080B16]/70 hover:border-white/25"}`,
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => setPreviewItem({
											type: "avatar",
											id: item.id,
											name: item.name,
											category: item.normCategory,
											url: item.url
										}),
										className: "block w-full aspect-square overflow-hidden cursor-pointer",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
											src: resolveAvatarSrc(item.url) || FALLBACK_AVATAR,
											alt: item.name,
											width: 240,
											height: 240,
											loading: "lazy",
											decoding: "async",
											referrerPolicy: "no-referrer",
											onError: (e) => {
												e.currentTarget.src = FALLBACK_AVATAR;
											},
											className: "h-full w-full object-cover transition duration-300 group-hover:scale-105"
										})
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => void handleToggleFavorite({
											id: item.id,
											title: item.name,
											category: item.normCategory === "gaming" ? "avatar" : item.normCategory,
											url: item.url
										}),
										"aria-label": "Toggle favorite",
										className: "absolute top-2 end-2 flex h-8 w-8 items-center justify-center rounded-lg bg-black/60 backdrop-blur-sm border border-white/10 text-white hover:scale-105 transition cursor-pointer",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Heart, { className: `h-3.5 w-3.5 ${fav ? "fill-rose-500 text-rose-500" : ""}` })
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "p-2.5 flex items-center justify-between gap-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "min-w-0",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "text-xs font-bold text-[#F8FAFC] truncate",
												children: item.name
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "text-[10px] text-[#94A3B8]",
												children: item.badge
											})]
										}), isSelected && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-4 w-4 shrink-0 text-[#00E5FF]" })]
									})
								]
							}, item.id);
						})
					}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4",
						children: filteredBanners.map((item) => {
							const isSelected = currentUser.bannerUrl === item.url;
							const fav = isFavoriteUrl(item.url);
							return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: `group relative overflow-hidden rounded-2xl border transition ${isSelected ? "border-[#00E5FF] ring-2 ring-[#00E5FF]/40 bg-[#00E5FF]/10" : "border-white/10 bg-[#080B16]/70 hover:border-white/25"}`,
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => setPreviewItem({
											type: "banner",
											id: item.id,
											name: item.name,
											category: item.category,
											url: item.url
										}),
										className: "block w-full aspect-[16/9] overflow-hidden cursor-pointer bg-[#080B16]",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
											src: resolveAvatarSrc(item.url) || FALLBACK_BANNER,
											alt: item.name,
											width: 480,
											height: 270,
											loading: "lazy",
											decoding: "async",
											referrerPolicy: "no-referrer",
											onError: (e) => {
												e.currentTarget.src = FALLBACK_BANNER;
											},
											className: "h-full w-full object-cover object-[center_22%] transition duration-300 group-hover:scale-105"
										})
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: () => void handleToggleFavorite({
											id: item.id,
											title: item.name,
											category: item.category,
											url: item.url
										}),
										"aria-label": "Toggle favorite",
										className: "absolute top-2 end-2 flex h-8 w-8 items-center justify-center rounded-lg bg-black/60 backdrop-blur-sm border border-white/10 text-white cursor-pointer",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Heart, { className: `h-3.5 w-3.5 ${fav ? "fill-rose-500 text-rose-500" : ""}` })
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "p-3 flex items-center justify-between gap-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "min-w-0",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "text-xs font-bold text-[#F8FAFC] truncate",
												children: item.name
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "text-[10px] text-[#94A3B8]",
												children: item.badge
											})]
										}), isSelected && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-4 w-4 shrink-0 text-[#00E5FF]" })]
									})
								]
							}, item.id);
						})
					})
				]
			}),
			activeTab === "dna_cards" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "space-y-5",
				children: [dnaCardsError && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 flex items-center justify-between gap-3 text-xs text-red-200",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-2 min-w-0",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleAlert, { className: "h-4 w-4 shrink-0 text-red-300" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "truncate",
							children: dnaCardsError
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => void loadDnaCardsData({ force: true }),
						className: "shrink-0 rounded-lg border border-red-400/40 bg-red-500/20 px-3 py-1.5 font-semibold text-red-100 hover:bg-red-500/30 cursor-pointer",
						children: isAr ? "إعادة المحاولة" : isFr ? "Réessayer" : "Retry"
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "rounded-2xl border border-white/10 bg-[#0E1326]/90 p-5 sm:p-6 space-y-4",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center justify-between gap-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center gap-2.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "flex h-9 w-9 items-center justify-center rounded-xl border border-[#00E5FF]/30 bg-[#00E5FF]/12 text-[#00E5FF]",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Dna, { className: "h-4 w-4" })
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
								className: "font-display text-sm sm:text-base font-bold text-[#F8FAFC]",
								children: isAr ? `بطاقات DNA الخاصة بك (${dnaCards.length})` : isFr ? `Vos cartes DNA (${dnaCards.length})` : `Your DNA Cards (${dnaCards.length})`
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-[11px] text-[#94A3B8]",
								children: isAr ? "بطاقات KRYPTON DNA متاحة مجاناً بالكامل لجميع حسابات Free Fire وPUBG." : isFr ? "Les cartes KRYPTON DNA sont 100% gratuites pour Free Fire et PUBG." : "KRYPTON DNA cards are completely free for all Free Fire and PUBG lookups."
							})] })]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => void loadDnaCardsData({ force: true }),
							className: "rounded-lg border border-white/10 p-2 text-[#94A3B8] hover:text-white cursor-pointer",
							"aria-label": "Refresh DNA cards",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: `h-4 w-4 ${loadingDnaCards ? "animate-spin" : ""}` })
						})]
					}), loadingDnaCards ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "space-y-2 animate-pulse",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "h-14 rounded-xl bg-white/5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "h-14 rounded-xl bg-white/5" })]
					}) : dnaCards.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "py-10 text-center space-y-2 text-xs text-[#94A3B8]",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Dna, { className: "h-8 w-8 mx-auto text-[#475569]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: isAr ? "لم تنشئ أي بطاقة DNA بعد. افحص أي حساب Free Fire أو PUBG واضغط إنشاء بطاقة DNA مجاناً." : isFr ? "Aucune carte DNA générée pour le moment. Vérifiez un compte puis générez votre carte gratuitement." : "No DNA cards generated yet. Check any Free Fire or PUBG account and generate a free DNA card." })]
					}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[420px] overflow-y-auto",
						children: dnaCards.map((card) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "rounded-xl border border-white/10 bg-[#080B16]/70 px-4 py-3 flex items-center justify-between gap-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "min-w-0",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "font-semibold text-xs sm:text-sm text-[#F8FAFC] truncate",
									children: card.nickname
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "text-[11px] text-[#94A3B8] font-mono-tabular truncate",
									children: [
										card.game.toUpperCase(),
										" · UID ",
										card.uid,
										" · ",
										card.certificateCode
									]
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "shrink-0 rounded-lg border border-[#00E5FF]/35 bg-[#00E5FF]/12 px-2.5 py-1 text-[10px] font-bold text-[#00E5FF]",
								children: "FREE DNA"
							})]
						}, card.id))
					})]
				})]
			}),
			activeTab === "favorites" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-2xl border border-white/10 bg-[#0E1326]/90 p-5 sm:p-6 space-y-4",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center justify-between",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h2", {
						className: "font-display text-lg font-bold text-[#F8FAFC] flex items-center gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Bookmark, { className: "h-5 w-5 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "الصور والأعمال المفضلة" : "Saved Favorites" })]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => setActiveTab("library"),
						className: "rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-3.5 py-1.5 text-xs font-bold text-[#00E5FF] cursor-pointer",
						children: isAr ? "إضافة المزيد" : "Add More"
					})]
				}), favorites.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "py-10 text-center space-y-2 text-xs text-[#94A3B8]",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Heart, { className: "h-8 w-8 mx-auto text-[#475569]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: isAr ? "مفضلتك فارغة حالياً." : "Your favorites collection is empty." })]
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5",
					children: favorites.map((fav) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "group relative overflow-hidden rounded-2xl border border-white/10 bg-[#080B16]",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
							src: resolveAvatarSrc(fav.url) || FALLBACK_AVATAR,
							alt: fav.title,
							width: 240,
							height: 240,
							loading: "lazy",
							decoding: "async",
							referrerPolicy: "no-referrer",
							onError: (e) => {
								e.currentTarget.src = FALLBACK_AVATAR;
							},
							className: "aspect-square w-full object-cover"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "p-2.5 flex items-center justify-between gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-xs font-bold text-white truncate",
								children: fav.title
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => void handleToggleFavorite(fav),
								className: "rounded-lg border border-red-400/30 p-1.5 text-red-300 hover:bg-red-500/15 cursor-pointer",
								"aria-label": "Remove favorite",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "h-3.5 w-3.5" })
							})]
						})]
					}, fav.url))
				})]
			}),
			activeTab === "settings" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "space-y-5",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("form", {
					onSubmit: (e) => void handleSaveProfileSettings(e),
					className: "space-y-5",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-2xl border border-white/10 bg-[#0E1326]/90 p-5 sm:p-6 space-y-5",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
								className: "font-display text-lg font-bold text-[#F8FAFC]",
								children: isAr ? "تعديل الملف الشخصي" : "Edit Profile Details"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "grid grid-cols-1 md:grid-cols-2 gap-4 text-xs",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "space-y-1.5",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
											className: "font-semibold text-[#CBD5E1]",
											children: isAr ? "اسم المستخدم (Username)" : "Username"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											value: username,
											disabled: profileSettings?.allowUsernameChange === false,
											onChange: (e) => setUsername(e.target.value),
											maxLength: 24,
											className: "w-full min-h-[42px] rounded-xl border border-white/10 bg-[#080B16] px-3.5 py-2 text-white disabled:opacity-60"
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "space-y-1.5",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
											className: "font-semibold text-[#CBD5E1]",
											children: isAr ? "الاسم المعروض" : "Display Name"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											value: fullName,
											onChange: (e) => setFullName(e.target.value),
											maxLength: 60,
											className: "w-full min-h-[42px] rounded-xl border border-white/10 bg-[#080B16] px-3.5 py-2 text-white"
										})]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "space-y-1.5 md:col-span-2",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
												className: "font-semibold text-[#CBD5E1]",
												children: isAr ? "الوصف الشخصي (Bio)" : "Bio"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", {
												value: bio,
												onChange: (e) => setBio(e.target.value),
												maxLength: 240,
												rows: 3,
												placeholder: isAr ? "اكتب نبذة قصيرة عنك كلاعب..." : "Tell players about your squad, rank, or style...",
												className: "w-full rounded-xl border border-white/10 bg-[#080B16] px-3.5 py-2.5 text-white resize-none"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "text-end text-[10px] text-[#64748B] font-mono-tabular",
												children: [bio.length, "/240"]
											})
										]
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "space-y-1.5",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
											className: "font-semibold text-[#CBD5E1]",
											children: isAr ? "معرّف Free Fire المفضل (UID)" : "Favorite Free Fire UID"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											value: favoriteUid,
											onChange: (e) => setFavoriteUid(e.target.value.replace(/\D/g, "").slice(0, 12)),
											placeholder: "123456789",
											className: "w-full min-h-[42px] rounded-xl border border-white/10 bg-[#080B16] px-3.5 py-2 font-mono-tabular text-white"
										})]
									})
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "space-y-2.5 pt-3 border-t border-white/10",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-xs font-semibold text-[#CBD5E1]",
									children: isAr ? "الثيم اللوني للملف الشخصي" : "Profile Accent Theme"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "flex flex-wrap gap-2",
									children: Object.keys(THEME_ACCENTS).map((id) => {
										const accent = THEME_ACCENTS[id];
										return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											onClick: () => setProfileTheme(id),
											className: `inline-flex min-h-[38px] items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${profileTheme === id ? "border-white/50 bg-white/10 text-white" : "border-white/10 bg-[#080B16]/70 text-[#94A3B8]"}`,
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "h-3.5 w-3.5 rounded-full",
												style: { backgroundColor: accent.primary }
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? accent.labelAr : isFr ? accent.labelFr : accent.labelEn })]
										}, id);
									})
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "space-y-2.5 pt-3 border-t border-white/10",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-xs font-semibold text-[#CBD5E1]",
									children: isAr ? "خلفية بطاقة الملف الشخصي" : "Profile Card Background"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "grid grid-cols-2 sm:grid-cols-5 gap-2.5",
									children: Object.keys(PROFILE_BACKGROUNDS).map((id) => {
										const bg = PROFILE_BACKGROUNDS[id];
										const selected = profileBackground === id;
										return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											onClick: () => setProfileBackground(id),
											className: `rounded-xl border p-3 text-center text-[11px] font-semibold transition cursor-pointer ${bg.className} ${selected ? "border-[#00E5FF] ring-2 ring-[#00E5FF]/40 text-white" : "border-white/10 text-[#94A3B8]"}`,
											children: isAr ? bg.labelAr : isFr ? bg.labelFr : bg.labelEn
										}, id);
									})
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "space-y-3 pt-3 border-t border-white/10",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-xs font-semibold text-[#CBD5E1]",
									children: isAr ? "إعدادات الخصوصية" : "Privacy Settings"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "grid grid-cols-1 sm:grid-cols-2 gap-2.5",
									children: [
										{
											key: "showUid",
											labelAr: "إظهار UID المفضل",
											labelEn: "Show Favorite UID"
										},
										{
											key: "showActivity",
											labelAr: "إظهار إحصائيات النشاط",
											labelEn: "Show Activity Stats"
										},
										{
											key: "showFavorites",
											labelAr: "إظهار قسم المفضلة",
											labelEn: "Show Favorites"
										}
									].map((item) => {
										const on = privacy[item.key];
										return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											onClick: () => setPrivacy((p) => ({
												...p,
												[item.key]: !p[item.key]
											})),
											className: `min-h-[42px] flex items-center justify-between rounded-xl border px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${on ? "border-[#00FF87]/35 bg-[#00FF87]/10 text-[#F8FAFC]" : "border-white/10 bg-[#080B16]/70 text-[#94A3B8]"}`,
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? item.labelAr : item.labelEn }), on ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Eye, { className: "h-4 w-4 text-[#00FF87]" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(EyeOff, { className: "h-4 w-4 text-[#64748B]" })]
										}, item.key);
									})
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "pt-3 border-t border-white/10",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "space-y-2 max-w-xs",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "text-xs font-semibold text-[#CBD5E1] flex items-center gap-1.5",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Globe, { className: "h-3.5 w-3.5 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "اللغة" : isFr ? "Langue" : "Language" })]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "flex gap-2",
										children: [
											"ar",
											"en",
											"fr"
										].map((l) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											onClick: () => setLang(l),
											className: `flex-1 min-h-[38px] rounded-xl border text-xs font-bold uppercase cursor-pointer ${lang === l ? "border-[#00E5FF]/50 bg-[#00E5FF]/15 text-[#00E5FF]" : "border-white/10 bg-[#080B16] text-[#94A3B8]"}`,
											children: l
										}, l))
									})]
								})
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/10",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									disabled: resettingProfile,
									onClick: () => void handleResetDefaults(),
									className: "inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-semibold text-[#CBD5E1] hover:text-white cursor-pointer",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RotateCcw, { className: `h-4 w-4 ${resettingProfile ? "animate-spin" : ""}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "إعادة الإعدادات الافتراضية" : "Reset Defaults" })]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "submit",
									disabled: savingProfile,
									className: `inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-gradient-to-r ${activeAccent.gradient} px-6 py-2 text-xs font-bold text-[#080B16] shadow-lg disabled:opacity-50 cursor-pointer`,
									children: [savingProfile ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-4 w-4 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Save, { className: "h-4 w-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "حفظ التغييرات" : "Save Changes" })]
								})]
							})
						]
					})
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PushNotificationButton, {
					currentUser,
					authToken,
					onRequireAuth: () => onOpenAuth("login")
				})]
			}),
			previewItem && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "fixed inset-0 z-[85] flex items-center justify-center bg-black/80 backdrop-blur-md p-4",
				role: "dialog",
				"aria-modal": "true",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "w-full max-w-md rounded-3xl border border-white/10 bg-[#0E1326] overflow-hidden shadow-2xl",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center justify-between border-b border-white/10 px-5 py-3.5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
							className: "font-display text-sm font-bold text-[#F8FAFC]",
							children: previewItem.name
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-[11px] text-[#94A3B8] uppercase",
							children: previewItem.category
						})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => setPreviewItem(null),
							className: "flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-[#94A3B8] hover:text-white cursor-pointer",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "h-4 w-4" })
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "p-5 flex flex-col items-center gap-4",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
							src: resolveAvatarSrc(previewItem.url) || FALLBACK_AVATAR,
							alt: previewItem.name,
							referrerPolicy: "no-referrer",
							className: `border-2 border-[#00E5FF]/50 ${previewItem.type === "avatar" ? "h-56 w-56 rounded-3xl object-cover" : "w-full max-h-60 object-contain rounded-2xl bg-[#080B16]"}`
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex w-full items-center justify-end gap-2.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setPreviewItem(null),
								className: "min-h-[42px] rounded-xl border border-white/10 px-4 py-2 text-xs font-semibold text-[#CBD5E1] cursor-pointer",
								children: isAr ? "إلغاء" : "Cancel"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								disabled: savingProfile,
								onClick: () => void handleApplyPreset(previewItem.type, previewItem.url, previewItem.name),
								className: "min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-[#00E5FF] px-5 py-2 text-xs font-bold text-[#080B16] cursor-pointer",
								children: [savingProfile ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-4 w-4 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "h-4 w-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: previewItem.type === "avatar" ? isAr ? "اعتماد كصورة شخصية" : "Set as Avatar" : isAr ? "اعتماد كغلاف" : "Set as Banner" })]
							})]
						})]
					})]
				})
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ImageCropModal, {
				isOpen: cropOpen,
				file: cropFile,
				mode: cropMode,
				lang,
				isSaving: uploadingMedia,
				onClose: () => {
					if (uploadingMedia) return;
					setCropOpen(false);
					setCropFile(null);
				},
				onConfirm: (dataUrl) => void handleCropConfirmed(dataUrl)
			})
		]
	});
};
export { AccountSettingsPage };
