import { r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import { A as Shield, D as Sparkles, Ft as Dna, L as Search, M as ShieldAlert, Rt as Crosshair, _ as Trophy, _n as require_react, dn as Award, l as Users, lt as LoaderCircle, mn as ArrowLeft, pn as ArrowRight, qt as CircleCheck, v as TriangleAlert, wt as Globe } from "./vendor-icons-BDpXabJv.js";
import { n as streamAccountCheck, t as AccountCheckProgressBar } from "./AccountCheckProgressBar-CYP3yh8y.js";
import { D as markServerOnline, E as getServiceUnavailableMessage, O as probeServerReachability, T as getNetworkOfflineMessage, w as useI18n } from "./index-Dlnp3fb6.js";
import { n as PUBG_SUPPORTED_REGIONS } from "./krypton-DGECFAm1.js";
import { t as require_jsx_runtime } from "./vendor-react-D7WaWjj5.js";
// src/components/PubgAccountCheckerPage.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
var PUBG_REGION_LABELS = {
	AUTO: "AUTO — Auto Detect",
	GLOBAL: "GLOBAL — Global Server",
	ME: "ME — Middle East",
	EU: "EU — Europe",
	NA: "NA — North America",
	ASIA: "ASIA — Asia",
	KRJP: "KRJP — Korea / Japan",
	TW: "TW — Taiwan",
	VN: "VN — Vietnam",
	SA: "SA — South America"
};
function PubgAccountCheckerPage({ publicConfig, currentUser, dnaEnabled = true, onOpenDnaCard, onFeatureDisabled, onBackToHome }) {
	const { lang } = useI18n();
	const BackArrow = lang === "ar" ? ArrowRight : ArrowLeft;
	const supportedRegions = publicConfig?.pubgSupportedRegions && publicConfig.pubgSupportedRegions.length > 0 ? publicConfig.pubgSupportedRegions : PUBG_SUPPORTED_REGIONS.map((r) => r.code);
	const apiConfigured = Boolean(publicConfig?.pubgApiConfigured);
	const sectionDisabled = publicConfig?.pubgEnabled === false;
	const isAdmin = currentUser?.role === "admin";
	const activeProviderLabel = isAdmin ? publicConfig?.pubgActiveProviderName || null : null;
	const [playerId, setPlayerId] = (0, import_react.useState)("");
	const [region, setRegion] = (0, import_react.useState)(supportedRegions[0] || "AUTO");
	const [loading, setLoading] = (0, import_react.useState)(false);
	const [error, setError] = (0, import_react.useState)(null);
	const [profile, setProfile] = (0, import_react.useState)(null);
	const [recentLookups, setRecentLookups] = (0, import_react.useState)([]);
	const [progress, setProgress] = (0, import_react.useState)({
		stage: "idle",
		percent: 0
	});
	const [avatarError, setAvatarError] = (0, import_react.useState)(false);
	const [heroImgError, setHeroImgError] = (0, import_react.useState)(false);
	const [pubgIconError, setPubgIconError] = (0, import_react.useState)(false);
	const lookupAbortRef = (0, import_react.useRef)(null);
	(0, import_react.useEffect)(() => {
		return () => {
			lookupAbortRef.current?.abort();
		};
	}, []);
	(0, import_react.useEffect)(() => {
		if (!supportedRegions.includes(region) && supportedRegions[0]) setRegion(supportedRegions[0]);
	}, [supportedRegions, region]);
	const runPubgCheck = async (targetUid, targetRegion) => {
		{
			const uiFlag = publicConfig?.featureFlags?.pubg_ui;
			const checkerFlag = publicConfig?.featureFlags?.pubg_checker;
			const blocked = uiFlag?.enabled === false ? uiFlag : checkerFlag?.enabled === false ? checkerFlag : null;
			if (blocked || sectionDisabled) {
				onFeatureDisabled?.({
					title: blocked?.alertTitle || "غير متوفر حالياً",
					message: blocked?.alertMessage || "هذه الخدمة غير متوفرة حالياً، يرجى المحاولة لاحقاً.",
					featureLabel: blocked?.label || "فحص حسابات PUBG"
				});
				return;
			}
		}
		const cleanUid = targetUid.trim();
		if (!/^\d{5,15}$/.test(cleanUid)) {
			setProgress({
				stage: "idle",
				percent: 0
			});
			setError(lang === "ar" ? "أدخل معرف PUBG Mobile Player ID صحيح (5 إلى 15 رقماً)." : lang === "fr" ? "Veuillez saisir un Player ID PUBG Mobile valide (5 à 15 chiffres)." : "Enter a valid PUBG Mobile Player ID (5 to 15 digits).");
			return;
		}
		lookupAbortRef.current?.abort();
		const controller = new AbortController();
		lookupAbortRef.current = controller;
		setLoading(true);
		setError(null);
		setProfile(null);
		setAvatarError(false);
		setProgress({
			stage: "connecting",
			percent: 12
		});
		try {
			const result = await streamAccountCheck({
				endpoint: "/api/pubg/check-account",
				body: {
					uid: cleanUid,
					region: targetRegion,
					lang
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
						featureLabel: "فحص حسابات PUBG"
					});
					setError(null);
					return;
				}
				if (result.error) setError(result.error);
				else if (result.status === 503) setError(lang === "ar" ? "مزود PUBG API غير مُعدّ أو غير مفعّل حالياً في لوحة الإدارة." : lang === "fr" ? "Aucun fournisseur API PUBG Mobile actif n’est configuré." : "No active PUBG Mobile API provider is currently configured.");
				else if (result.status === 404) setError(lang === "ar" ? "لم يتم العثور على حساب PUBG Mobile بهذا المعرّف." : lang === "fr" ? "Aucun compte PUBG Mobile trouvé avec ce Player ID." : "PUBG Mobile player not found for this Player ID.");
				else if (result.status === 0) {
					const reachable = await probeServerReachability({ force: true });
					setError(reachable ? getServiceUnavailableMessage("pubg", lang) : getNetworkOfflineMessage("pubg", lang));
				} else {
					markServerOnline();
					setError(lang === "ar" ? "تعذّر فحص حساب PUBG Mobile من الخادم." : lang === "fr" ? "Échec de la récupération des informations du compte PUBG Mobile." : "Failed to retrieve PUBG Mobile account information.");
				}
				return;
			}
			markServerOnline();
			const found = result.profile;
			setProfile(found);
			setRecentLookups((prev) => [{
				id: `${found.uid}-${Date.now()}`,
				game: "pubg",
				uid: found.uid,
				region: found.region || targetRegion,
				nickname: found.nickname || "Unknown",
				level: found.level ?? 0,
				providerName: found.providerName ?? null,
				success: true,
				checkedAt: found.checkedAt
			}, ...prev.filter((item) => item.uid !== found.uid)].slice(0, 4));
		} catch {
			if (controller.signal.aborted) return;
			setProgress({
				stage: "error",
				percent: 0
			});
			const reachable = await probeServerReachability({ force: true });
			setError(reachable ? getServiceUnavailableMessage("pubg", lang) : getNetworkOfflineMessage("pubg", lang));
		} finally {
			if (lookupAbortRef.current === controller) {
				lookupAbortRef.current = null;
				setLoading(false);
			}
		}
	};
	const statEntries = profile?.statistics ? [
		{
			label: lang === "ar" ? "المباريات" : lang === "fr" ? "Matchs" : "Matches",
			value: profile.statistics.matches
		},
		{
			label: lang === "ar" ? "الانتصارات (Wins)" : lang === "fr" ? "Victoires" : "Wins",
			value: profile.statistics.wins
		},
		{
			label: lang === "ar" ? "أفضل 10 (Top 10)" : "Top 10",
			value: profile.statistics.top10
		},
		{
			label: lang === "ar" ? "الإقصاءات (Kills)" : lang === "fr" ? "Éliminations" : "Kills",
			value: profile.statistics.kills
		},
		{
			label: "K/D Ratio",
			value: profile.statistics.kd ?? profile.statistics.kdRatio
		},
		{
			label: lang === "ar" ? "نسبة الفوز" : lang === "fr" ? "Taux de victoire" : "Win Rate",
			value: profile.statistics.winRate
		},
		{
			label: lang === "ar" ? "نسبة الهيدشوت" : "Headshot %",
			value: profile.statistics.headshotRate
		},
		{
			label: lang === "ar" ? "متوسط الضرر" : lang === "fr" ? "Dégâts moy." : "Avg Damage",
			value: profile.statistics.damageAvg ?? profile.statistics.avgDamage
		}
	].filter((item) => item.value !== void 0 && item.value !== null && String(item.value).trim() !== "") : [];
	const clanEntries = profile?.clan ? [
		{
			label: lang === "ar" ? "اسم الكلان" : lang === "fr" ? "Nom du Clan" : "Clan Name",
			value: profile.clan.name
		},
		{
			label: lang === "ar" ? "وسم الكلان" : "Clan Tag",
			value: profile.clan.tag
		},
		{
			label: lang === "ar" ? "معرّف الكلان" : "Clan ID",
			value: profile.clan.id
		},
		{
			label: lang === "ar" ? "مستوى الكلان" : "Clan Level",
			value: profile.clan.level
		},
		{
			label: lang === "ar" ? "الدور في الكلان" : "Clan Role",
			value: profile.clan.role
		}
	].filter((item) => item.value !== void 0 && item.value !== null && String(item.value).trim() !== "") : [];
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		className: "relative z-10 pb-16",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "relative overflow-hidden border-b border-white/10 bg-[#080B16]",
			children: [
				!heroImgError && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
					src: "/assets/pubg/pubg_official_keyart.webp",
					alt: "PUBG Mobile official key art backdrop",
					width: 400,
					height: 400,
					decoding: "async",
					referrerPolicy: "no-referrer",
					onError: () => setHeroImgError(true),
					className: "absolute inset-0 h-full w-full object-cover object-center opacity-35"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "absolute inset-0 bg-gradient-to-b from-[#080B16]/65 via-[#080B16]/80 to-[#080B16]" }),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "relative z-10 mx-auto max-w-7xl px-4 sm:px-6 py-8 sm:py-12",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap items-center justify-between gap-3 mb-5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: onBackToHome,
							className: "inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#0E1326]/90 px-4 py-2 min-h-[44px] text-xs sm:text-sm font-semibold text-[#F8FAFC] hover:border-amber-400/60 transition-colors cursor-pointer",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(BackArrow, { className: "h-4 w-4 shrink-0 text-amber-300" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: lang === "ar" ? "العودة للرئيسية" : lang === "fr" ? "Retour à l’accueil" : "Back to Home" })]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "flex flex-wrap items-center gap-2 min-w-0",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "inline-flex items-center gap-2 rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 py-1.5 text-xs font-mono-tabular text-amber-200 max-w-full",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Crosshair, { className: "h-3.5 w-3.5 text-amber-300 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "truncate",
									children: isAdmin && activeProviderLabel ? `API: ${activeProviderLabel}` : lang === "ar" ? "فحص مباشر: PUBG MOBILE" : lang === "fr" ? "VÉRIFICATION DIRECTE : PUBG MOBILE" : "LIVE CHECKER: PUBG MOBILE"
								})]
							})
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "max-w-3xl space-y-2.5",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-xs font-semibold uppercase tracking-widest text-amber-300",
								children: "KRYPTON · PUBG MOBILE"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
								className: "font-display text-2xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#F8FAFC] text-balance",
								children: "PUBG MOBILE ACCOUNT CHECKER"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-sm sm:text-base text-[#CBD5E1] leading-relaxed",
								children: lang === "ar" ? "فحص فوري لبيانات حساب PUBG Mobile باستخدام Player ID (UID). تُعرض فقط المعلومات الرسمية المرجعة من مزود API المفعّل دون أي بيانات تخمينية." : lang === "fr" ? "Vérification instantanée de compte PUBG Mobile par Player ID (UID). Seules les données réelles retournées par le fournisseur actif sont affichées." : "Live PUBG Mobile player inspection by Player ID (UID). Displays only authentic fields returned by the active PUBG API provider—never fabricated."
							})
						]
					})]
				})
			]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "mx-auto max-w-7xl px-4 sm:px-6 pt-8",
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid grid-cols-1 lg:grid-cols-12 gap-6 items-start",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "lg:col-span-7 min-w-0 rounded-2xl krypton-surface p-5 sm:p-7 space-y-5",
					children: [
						sectionDisabled && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "rounded-xl border border-amber-400/40 bg-amber-500/10 p-4 text-xs text-amber-100 flex items-start gap-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "h-4 w-4 text-amber-300 shrink-0 mt-0.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "space-y-1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "font-bold",
									children: lang === "ar" ? "قسم PUBG Mobile متوقف مؤقتاً من الإدارة" : "PUBG Mobile Checker Temporarily Disabled"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-amber-100/85",
									children: lang === "ar" ? "تم تعطيل فحص PUBG Mobile مؤقتاً من إعدادات المنصة." : "This section has been paused from Admin Settings."
								})]
							})]
						}),
						!apiConfigured && !sectionDisabled && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "rounded-xl border border-amber-400/40 bg-amber-500/10 p-4 text-xs text-amber-100 flex items-start gap-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, { className: "h-4 w-4 text-amber-300 shrink-0 mt-0.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "space-y-1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "font-bold",
									children: lang === "ar" ? "لا يوجد مزود PUBG API مفعّل حالياً" : lang === "fr" ? "Aucun fournisseur PUBG API actif" : "No Active PUBG API Provider Configured"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-amber-100/85 leading-relaxed",
									children: isAdmin ? lang === "ar" ? "لا يعرض النظام أي بيانات وهمية أو تخمينية. يجب على المشرف إضافة واختبار وتفعيل مزود حقيقي في قسم PUBG API PROVIDERS داخل لوحة الإدارة." : lang === "fr" ? "Aucune donnée fictive n’est affichée. Un administrateur doit configurer, tester et activer un fournisseur dans PUBG API PROVIDERS." : "Zero mock results are shown. An administrator must configure, test, and activate a real provider in Admin -> PUBG API PROVIDERS." : lang === "ar" ? "لا يعرض النظام أي بيانات وهمية أو تخمينية. خدمة فحص PUBG Mobile غير متوفرة حالياً." : lang === "fr" ? "Aucune donnée fictive n’est affichée. Le service PUBG Mobile est actuellement indisponible." : "Zero mock results are shown. PUBG Mobile checker is currently unavailable."
								})]
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
							onSubmit: (e) => {
								e.preventDefault();
								runPubgCheck(playerId, region);
							},
							className: "space-y-4",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "grid grid-cols-1 sm:grid-cols-12 gap-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "sm:col-span-7",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										htmlFor: "pubg-uid-input",
										className: "block text-xs font-medium text-[#94A3B8] mb-1.5",
										children: "Player ID (UID)"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										id: "pubg-uid-input",
										type: "text",
										inputMode: "numeric",
										value: playerId,
										onChange: (e) => setPlayerId(e.target.value.replace(/[^\d]/g, "").slice(0, 15)),
										placeholder: lang === "ar" ? "أدخل معرّف اللاعب (5 إلى 15 رقماً)" : "Enter PUBG Player ID (5–15 digits)",
										className: "w-full min-h-[48px] rounded-xl border border-white/10 bg-[#080B16] px-4 py-2.5 text-sm font-mono-tabular text-[#F8FAFC] placeholder:text-[#94A3B8]/50 focus:border-amber-400 focus:outline-none"
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "sm:col-span-5",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
										htmlFor: "pubg-region-select",
										className: "block text-xs font-medium text-[#94A3B8] mb-1.5",
										children: lang === "ar" ? "المنطقة / السيرفر" : "Server Region"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
										id: "pubg-region-select",
										value: region,
										onChange: (e) => setRegion(e.target.value),
										className: "w-full min-h-[48px] rounded-xl border border-white/10 bg-[#080B16] px-3 py-2.5 text-sm text-[#F8FAFC] focus:border-amber-400 focus:outline-none",
										children: supportedRegions.map((code) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
											value: code,
											children: PUBG_REGION_LABELS[code] || code
										}, code))
									})]
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "submit",
								disabled: loading,
								className: "w-full min-h-[48px] rounded-xl bg-amber-400 px-6 py-3 text-sm font-extrabold text-[#080B16] hover:bg-amber-300 disabled:opacity-60 transition-colors flex items-center justify-center gap-2 cursor-pointer",
								children: loading ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-4 w-4 animate-spin" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: lang === "ar" ? "جاري فحص حساب PUBG..." : lang === "fr" ? "Vérification en cours..." : "CHECKING ACCOUNT..." })] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Search, { className: "h-4 w-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: lang === "ar" ? "فحص الحساب" : lang === "fr" ? "VÉRIFIER LE COMPTE" : "CHECK ACCOUNT" })] })
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(AccountCheckProgressBar, {
							game: "pubg",
							stage: progress.stage,
							percent: progress.percent,
							lang,
							providerLabel: activeProviderLabel
						}),
						error && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							role: "alert",
							className: "rounded-xl border border-red-400/40 bg-red-500/10 p-4 text-xs sm:text-sm text-red-200 flex items-start gap-2.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldAlert, { className: "h-4 w-4 text-red-400 shrink-0 mt-0.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: error })]
						}),
						recentLookups.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "pt-3 border-t border-white/10 space-y-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]",
								children: lang === "ar" ? "عمليات الفحص الأخيرة في هذه الجلسة" : "Recent Session Lookups"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "flex flex-wrap gap-2",
								children: recentLookups.map((item) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									onClick: () => {
										setPlayerId(item.uid);
										runPubgCheck(item.uid, region);
									},
									className: "max-w-full inline-flex items-center gap-2 rounded-lg border border-white/10 bg-[#080B16] px-3 py-1.5 min-h-[38px] text-xs text-[#E2E8F0] hover:border-amber-400/60 transition-colors cursor-pointer",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "font-semibold truncate",
										children: item.nickname
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "font-mono-tabular text-[#94A3B8] shrink-0",
										children: ["#", item.uid]
									})]
								}, item.id))
							})]
						})
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "lg:col-span-5 min-w-0 rounded-2xl krypton-surface p-5 sm:p-7 space-y-5",
					children: [
						!profile && !loading && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "py-10 text-center space-y-3",
							children: [
								!pubgIconError ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
									src: "/assets/pubg/pubg_app_icon.webp",
									alt: "PUBG Mobile official icon",
									width: 64,
									height: 64,
									loading: "lazy",
									decoding: "async",
									onError: () => setPubgIconError(true),
									className: "mx-auto h-16 w-16 rounded-2xl border border-amber-400/40 object-cover shadow-lg"
								}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/30 bg-amber-500/10 text-amber-300",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Crosshair, { className: "h-7 w-7" })
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
									className: "font-display text-lg font-bold text-[#F8FAFC]",
									children: lang === "ar" ? "بانتظار Player ID للفحص" : lang === "fr" ? "En attente d’un Player ID" : "Ready to Inspect Player"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-xs text-[#94A3B8] max-w-xs mx-auto leading-relaxed",
									children: lang === "ar" ? "أدخل معرّف حساب PUBG Mobile واضغط CHECK ACCOUNT لعرض النتائج الحقيقية المتاحة من API." : "Enter a PUBG Mobile Player ID and press CHECK ACCOUNT to view live fields returned by the API."
								})
							]
						}),
						loading && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "py-12 flex flex-col items-center justify-center gap-3 text-center",
							children: [
								!pubgIconError ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
									src: "/assets/pubg/pubg_app_icon.webp",
									alt: "PUBG Mobile official icon",
									width: 56,
									height: 56,
									loading: "lazy",
									decoding: "async",
									onError: () => setPubgIconError(true),
									className: "h-14 w-14 rounded-2xl border border-amber-400/45 object-cover shadow-lg"
								}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-8 w-8 animate-spin text-amber-300" }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-sm font-semibold text-[#F8FAFC]",
									children: lang === "ar" ? "جاري جلب بيانات الحساب الحقيقية من مزود PUBG..." : lang === "fr" ? "Récupération du profil PUBG Mobile en cours..." : "Fetching live PUBG Mobile profile from active provider..."
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "font-mono-tabular text-xs font-bold text-amber-300",
									children: [progress.percent, "%"]
								})
							]
						}),
						profile && !loading && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "space-y-5",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center gap-4 pb-4 border-b border-white/10",
									children: [profile.avatarUrl && !avatarError ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
										src: profile.avatarUrl,
										alt: profile.nickname || "Player",
										width: 64,
										height: 64,
										loading: "lazy",
										decoding: "async",
										referrerPolicy: "no-referrer",
										onError: () => setAvatarError(true),
										className: "h-16 w-16 rounded-2xl object-cover border border-amber-400/50 bg-[#080B16] shrink-0"
									}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "h-16 w-16 rounded-2xl border border-amber-400/40 bg-amber-500/15 text-amber-300 flex items-center justify-center font-display text-xl font-extrabold shrink-0",
										children: (profile.nickname || "PU").slice(0, 2).toUpperCase()
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "min-w-0 flex-1 space-y-1",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex flex-wrap items-center gap-2",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
													className: "font-display text-xl font-extrabold text-[#F8FAFC] truncate",
													children: profile.nickname || "Unknown Player"
												}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-4 w-4 text-[#00E5FF] shrink-0" })]
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "text-xs font-mono-tabular text-[#94A3B8]",
												children: ["Player ID: ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "text-[#F8FAFC]",
													children: profile.uid
												})]
											}),
											isAdmin && profile.providerName && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "text-[11px] text-amber-300 font-medium",
												children: profile.providerName
											})
										]
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "grid grid-cols-2 gap-3",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "min-w-0 rounded-xl border border-white/10 bg-[#080B16] p-3",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "text-[11px] text-[#94A3B8] truncate",
												children: lang === "ar" ? "المستوى (Level)" : lang === "fr" ? "Niveau" : "Level"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "mt-1 font-mono-tabular text-base font-bold text-[#F8FAFC] break-words",
												children: profile.level !== void 0 ? profile.level : lang === "ar" ? "غير متاح" : lang === "fr" ? "Indisponible" : "Unavailable"
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "min-w-0 rounded-xl border border-white/10 bg-[#080B16] p-3",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "text-[11px] text-[#94A3B8] flex items-center gap-1",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Globe, { className: "h-3 w-3 text-cyan-400 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "truncate",
													children: lang === "ar" ? "المنطقة (Region)" : lang === "fr" ? "Région" : "Region"
												})]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "mt-1 font-mono-tabular text-base font-bold text-[#F8FAFC] truncate",
												children: profile.region || (lang === "ar" ? "غير متاح" : lang === "fr" ? "Indisponible" : "Unavailable")
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "min-w-0 rounded-xl border border-white/10 bg-[#080B16] p-3",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "text-[11px] text-[#94A3B8] flex items-center gap-1",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trophy, { className: "h-3 w-3 text-amber-300 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "truncate",
													children: lang === "ar" ? "الرتبة (Rank)" : lang === "fr" ? "Rang" : "Rank"
												})]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "mt-1 text-sm font-bold text-amber-300 truncate",
												children: profile.rank || (lang === "ar" ? "غير متاح" : lang === "fr" ? "Indisponible" : "Unavailable")
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "min-w-0 rounded-xl border border-white/10 bg-[#080B16] p-3",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "text-[11px] text-[#94A3B8] flex items-center gap-1",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Award, { className: "h-3 w-3 text-[#00E5FF] shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "truncate",
													children: lang === "ar" ? "نقاط التصنيف (Points)" : lang === "fr" ? "Points de rang" : "Ranking Points"
												})]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "mt-1 font-mono-tabular text-base font-bold text-[#F8FAFC] break-words",
												children: profile.rankingPoints !== void 0 ? profile.rankingPoints.toLocaleString() : lang === "ar" ? "غير متاح" : lang === "fr" ? "Indisponible" : "Unavailable"
											})]
										})
									]
								}),
								clanEntries.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "rounded-xl border border-white/10 bg-[#080B16] p-4 space-y-2.5",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-300",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Users, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: lang === "ar" ? "معلومات الكلان (Clan)" : "Clan Information" })]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "grid grid-cols-2 gap-2.5 text-xs",
										children: clanEntries.map((item) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "min-w-0",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "text-[#94A3B8] text-[11px]",
												children: item.label
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "font-semibold text-[#F8FAFC] truncate font-mono-tabular",
												children: String(item.value)
											})]
										}, item.label))
									})]
								}),
								statEntries.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "rounded-xl border border-white/10 bg-[#080B16] p-4 space-y-2.5",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#00E5FF]",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sparkles, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: lang === "ar" ? "الإحصائيات (Statistics)" : "Statistics" })]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "grid grid-cols-2 sm:grid-cols-3 gap-2.5",
										children: statEntries.map((stat) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "min-w-0 rounded-lg border border-white/5 bg-[#0D1219] p-2.5",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "text-[10px] text-[#94A3B8] truncate",
												children: stat.label
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "mt-0.5 font-mono-tabular text-sm font-bold text-[#F8FAFC] break-words",
												children: typeof stat.value === "number" ? stat.value.toLocaleString() : String(stat.value)
											})]
										}, stat.label))
									})]
								}),
								onOpenDnaCard && dnaEnabled && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									onClick: () => onOpenDnaCard(profile),
									className: "w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/15 px-4 py-2.5 text-xs sm:text-sm font-bold text-amber-300 hover:bg-amber-400 hover:text-[#080B16] transition-colors cursor-pointer",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Dna, { className: "h-4 w-4 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: lang === "ar" ? "إنشاء بطاقة DNA" : lang === "fr" ? "Générer carte DNA" : "Generate DNA Card" })]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10 text-[11px] text-[#94A3B8]",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "inline-flex items-center gap-1.5",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Shield, { className: "h-3.5 w-3.5 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: lang === "ar" ? "بيانات حقيقية مباشرة من API" : "Live API Data Only" })]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "font-mono-tabular",
										children: new Date(profile.checkedAt).toLocaleTimeString()
									})]
								})
							]
						})
					]
				})]
			})
		})]
	});
}
export { PubgAccountCheckerPage };
