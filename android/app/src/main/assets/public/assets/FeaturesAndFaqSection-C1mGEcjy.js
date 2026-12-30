import { r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import { O as Smartphone, Qt as ChevronDown, _n as require_react, et as MessageSquare, j as ShieldCheck, pn as ArrowRight } from "./vendor-icons-BDpXabJv.js";
import { C as BrandLogo, w as useI18n } from "./index-Dlnp3fb6.js";
import { t as require_jsx_runtime } from "./vendor-react-D7WaWjj5.js";
// src/components/FeaturesAndFaqSection.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
var FAQ_UI_COPY = {
	en: {
		eyebrow: "FAQ & SUPPORT DESK",
		heading: "Answers & Support",
		supportPrompt: "Need Admin support?",
		ctaLabel: "Open Support Center"
	},
	ar: {
		eyebrow: "الأسئلة الشائعة والدعم",
		heading: "الإجابات والدعم الفني",
		supportPrompt: "هل تحتاج مساعدة الإدارة؟",
		ctaLabel: "فتح مركز الشكاوى والدعم"
	},
	fr: {
		eyebrow: "FAQ & ASSISTANCE",
		heading: "Réponses & Support",
		supportPrompt: "Besoin d'aide admin ?",
		ctaLabel: "Ouvrir le support"
	}
};
var FAQS = [
	{
		q: {
			en: "Do I ever need to enter my Free Fire or PUBG Mobile password?",
			ar: "هل أحتاج لإدخال كلمة مرور حساب Free Fire أو PUBG Mobile؟",
			fr: "Dois-je saisir mon mot de passe Free Fire ou PUBG Mobile ?"
		},
		a: {
			en: "No. KRYPTON FF never asks for your game password, social login, or OTP. Only your public Player UID is required.",
			ar: "لا أبداً. منصة KRYPTON FF لا تطلب كلمة مرور اللعبة أو تسجيل الدخول الاجتماعي أو رمز OTP. يكفي فقط معرف اللاعب العام (UID).",
			fr: "Non. KRYPTON FF ne demande jamais votre mot de passe ni votre code OTP. Seul votre UID public est requis."
		}
	},
	{
		q: {
			en: "What tools are included in KRYPTON STUDIO?",
			ar: "ما هي الأدوات المتوفرة داخل KRYPTON STUDIO؟",
			fr: "Quels outils sont inclus dans KRYPTON STUDIO ?"
		},
		a: {
			en: "KRYPTON STUDIO includes an Arabic & English Unicode name generator, a colorful Free Fire bio editor with live preview, and a ready-to-use bio library.",
			ar: "يضم KRYPTON STUDIO مولّد أسماء مزخرفة عربية وإنجليزية، ومحرراً لأكواد البايو الملوّنة لـ Free Fire مع معاينة فورية، ومكتبة بايوهات جاهزة للنسخ.",
			fr: "KRYPTON STUDIO inclut un générateur de pseudos Unicode, un éditeur de bios colorées Free Fire avec aperçu et une bibliothèque de bios prêtes à copier."
		}
	},
	{
		q: {
			en: "How do free KRYPTON DNA Cards work?",
			ar: "كيف تعمل بطاقات KRYPTON DNA المجانية؟",
			fr: "Comment fonctionnent les cartes KRYPTON DNA gratuites ?"
		},
		a: {
			en: "Generate high-resolution KRYPTON DNA player cards free from any verified Free Fire or PUBG lookup result.",
			ar: "يمكنك إنشاء بطاقات KRYPTON DNA عالية الدقة مجاناً انطلاقاً من أي نتيجة فحص لـ Free Fire أو PUBG.",
			fr: "Créez gratuitement des cartes KRYPTON DNA haute résolution à partir de toute vérification Free Fire ou PUBG."
		}
	},
	{
		q: {
			en: "How can I contact support if an account lookup fails?",
			ar: "كيف أتواصل مع الدعم الفني عند وجود مشكلة؟",
			fr: "Comment contacter le support en cas de problème ?"
		},
		a: {
			en: "Signed-in players can submit a support ticket from the Complaints section with a CMP-XXXXXX tracking code and receive updates when an Admin replies.",
			ar: "يمكنك إرسال تذكرة من قسم الشكاوى والدعم برقم متابعة CMP-XXXXXX وسيصلك إشعار عند رد فريق الإدارة.",
			fr: "Les joueurs connectés peuvent ouvrir un ticket avec code CMP-XXXXXX et recevoir une notification dès la réponse de l’admin."
		}
	}
];
function FeaturesAndFaqSection({ onSelectView, showMainFeatures = true, faqs }) {
	const { lang, dir } = useI18n();
	const [openFaqIdx, setOpenFaqIdx] = (0, import_react.useState)(0);
	const [faqLang, setFaqLang] = (0, import_react.useState)(lang);
	const [tiktokProfile, setTiktokProfile] = (0, import_react.useState)({
		username: "@pixo.ff55",
		displayName: "𝙋𝙄𝙓𝙊  𝙁𝙁 ❶",
		avatarUrl: "/api/tiktok/avatar",
		profileUrl: "https://www.tiktok.com/@pixo.ff55"
	});
	(0, import_react.useEffect)(() => {
		fetch("/api/tiktok/profile", {
			method: "GET",
			credentials: "omit"
		}).then((res) => res.json()).then((data) => {
			if (data && data.ok && data.username) setTiktokProfile({
				username: data.username,
				displayName: data.displayName || "𝙋𝙄𝙓𝙊  𝙁𝙁 ❶",
				avatarUrl: data.avatarUrl || "/api/tiktok/avatar",
				profileUrl: data.profileUrl || "https://www.tiktok.com/@pixo.ff55"
			});
		}).catch(() => {});
	}, []);
	(0, import_react.useEffect)(() => {
		setFaqLang(lang);
	}, [lang]);
	const faqCopy = FAQ_UI_COPY[faqLang];
	const activeFaqs = faqs && faqs.length > 0 ? faqs.filter((f) => f.active !== false) : FAQS;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [showMainFeatures && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("section", {
		id: "features",
		className: "relative z-10 py-10 sm:py-14",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "mx-auto max-w-7xl px-4 sm:px-6 space-y-8",
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid grid-cols-1 lg:grid-cols-12 gap-6",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "lg:col-span-6 min-w-0 rounded-2xl krypton-surface p-5 sm:p-8 space-y-6",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-xs font-semibold tracking-wider text-[#C084FC]",
						children: lang === "ar" ? "قدرات المنصة الأساسية" : "CORE CAPABILITIES"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
						className: "mt-1 font-display text-2xl font-bold text-[#F8FAFC]",
						children: lang === "ar" ? "نظام مزدوج الألعاب وآمن بدون كلمة مرور" : "Dual-Game Precision & Protection"
					})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-1 sm:grid-cols-2 gap-5",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "space-y-1.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "text-sm font-semibold text-[#F8FAFC]",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "font-mono-tabular text-[#00E5FF] me-1.5",
										children: "01."
									}), lang === "ar" ? "فحص Free Fire وPUBG" : "FF & PUBG UID Checkers"]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-xs leading-relaxed text-[#94A3B8]",
									children: lang === "ar" ? "فحص حقيقي للمستوى والرتب والنقابة والأزياء عبر معرف اللاعب العام بدون كلمة مرور." : "Live lookup of level, ranks, guild, and outfits via public Player UID."
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "space-y-1.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "text-sm font-semibold text-[#F8FAFC]",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "font-mono-tabular text-[#FF3D9A] me-1.5",
										children: "02."
									}), lang === "ar" ? "استوديو الأسماء والبايو" : "KRYPTON STUDIO Suite"]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-xs leading-relaxed text-[#94A3B8]",
									children: lang === "ar" ? "مولّد أسماء مزخرفة عربية وإنجليزية، محرر بايو ملوّن، ومكتبة بايوهات جاهزة لـ Free Fire." : "Unicode name generator, colorful Free Fire bio editor, and ready-to-use bio library."
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "space-y-1.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "text-sm font-semibold text-[#F8FAFC]",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "font-mono-tabular text-[#C084FC] me-1.5",
										children: "03."
									}), lang === "ar" ? "بطاقات KRYPTON DNA" : "KRYPTON DNA Cards"]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-xs leading-relaxed text-[#94A3B8]",
									children: lang === "ar" ? "صمّم بطاقة هوية رقمية أسطورية عالية الدقة مجاناً بالكامل من أي فحص موثّق." : "Generate HD legendary player DNA cards free from any verified lookup."
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "space-y-1.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "text-sm font-semibold text-[#F8FAFC]",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "font-mono-tabular text-[#00FF87] me-1.5",
										children: "04."
									}), lang === "ar" ? "دعم فني وتذاكر CMP" : "Support Tickets"]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-xs leading-relaxed text-[#94A3B8]",
									children: lang === "ar" ? "نظام تذاكر وشكاوى متكامل مع متابعة فورية وإشعارات عند رد فريق الإدارة." : "Tracked support tickets with admin replies and live status notifications."
								})]
							})
						]
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					dir: faqLang === "ar" ? "rtl" : "ltr",
					className: "lg:col-span-6 min-w-0 rounded-2xl krypton-surface-elevated p-5 sm:p-8 space-y-5",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap items-start justify-between gap-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "min-w-0",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-xs font-semibold tracking-wider text-[#00E5FF]",
									children: faqCopy.eyebrow
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
									className: "mt-1 font-display text-xl sm:text-2xl font-bold text-[#F8FAFC] break-words",
									children: faqCopy.heading
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								role: "group",
								"aria-label": "FAQ Language",
								className: "inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#080B16] p-1",
								children: [
									"ar",
									"en",
									"fr"
								].map((langOpt) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => setFaqLang(langOpt),
									"aria-pressed": faqLang === langOpt,
									className: `rounded px-2 py-0.5 text-[10px] font-bold uppercase transition-colors cursor-pointer ${faqLang === langOpt ? "bg-gradient-to-r from-[#9333EA] to-[#2563EB] text-[#F8FAFC]" : "text-[#94A3B8] hover:text-[#F8FAFC]"}`,
									children: langOpt
								}, langOpt))
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "space-y-2.5",
							children: activeFaqs.map((item, idx) => {
								const isOpen = openFaqIdx === idx;
								const buttonId = `krypton-faq-trigger-${idx}`;
								const panelId = `krypton-faq-panel-${idx}`;
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "rounded-xl border border-[#9333EA]/20 bg-[#080B16]/85 overflow-hidden",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										id: buttonId,
										type: "button",
										"aria-expanded": isOpen,
										"aria-controls": panelId,
										onClick: () => setOpenFaqIdx((prev) => prev === idx ? null : idx),
										className: `w-full min-h-[44px] px-4 py-3 flex items-center justify-between gap-3 text-xs font-semibold text-[#F8FAFC] hover:text-[#00E5FF] cursor-pointer ${faqLang === "ar" ? "text-right" : "text-left"}`,
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: item.q[faqLang] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChevronDown, {
											"aria-hidden": "true",
											className: `h-4 w-4 shrink-0 text-[#94A3B8] transition-transform duration-200 ${isOpen ? "rotate-180 text-[#00E5FF]" : ""}`
										})]
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										id: panelId,
										role: "region",
										"aria-labelledby": buttonId,
										"aria-hidden": !isOpen,
										className: `grid transition-[grid-template-rows,opacity] duration-200 ease-out ${isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`,
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "overflow-hidden",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "px-4 pb-3 text-xs leading-relaxed text-[#94A3B8] border-t border-white/10 pt-2.5",
												children: item.a[faqLang]
											})
										})
									})]
								}, idx);
							})
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-white/10",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "inline-flex items-center gap-2 text-xs text-[#94A3B8]",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, { className: "h-4 w-4 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: faqCopy.supportPrompt })]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => onSelectView("complaints"),
								className: "krypton-btn-neon w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)(MessageSquare, { className: "h-3.5 w-3.5" }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: faqCopy.ctaLabel }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ArrowRight, { className: `h-3.5 w-3.5 ${dir === "rtl" ? "rotate-180" : ""}` })
								]
							})]
						})
					]
				})]
			})
		})
	}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("footer", {
		className: "relative z-10 border-t border-[#9333EA]/25 bg-[#080B16]/95 pt-10 pb-[max(5.5rem,calc(4rem+env(safe-area-inset-bottom)))] sm:pb-10 mt-auto",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "mx-auto max-w-7xl px-4 sm:px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "space-y-2",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(BrandLogo, {
						size: "sm",
						showWordmark: true
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-xs text-[#94A3B8]",
						children: lang === "ar" ? "KRYPTON FF · منصة فحص حسابات Free Fire وPUBG Mobile وبطاقات DNA" : "KRYPTON FF · Free Fire & PUBG Mobile Account Checker & DNA Identity Platform"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "inline-flex items-center gap-2 text-[11px] text-[#94A3B8]",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Smartphone, { className: "h-3.5 w-3.5 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "PWA & Mobile Responsive Ready" })]
					})
				]
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex flex-col items-start md:items-end gap-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#94A3B8]",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => onSelectView("home"),
							className: "py-1.5 hover:text-[#00E5FF] cursor-pointer",
							children: lang === "ar" ? "الرئيسية" : "Home"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => onSelectView("checker"),
							className: "py-1.5 hover:text-[#00E5FF] cursor-pointer",
							children: lang === "ar" ? "فاحص Free Fire" : "FF Checker"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => onSelectView("pubg"),
							className: "py-1.5 hover:text-[#00E5FF] cursor-pointer",
							children: lang === "ar" ? "فاحص PUBG" : "PUBG"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => onSelectView("studio"),
							className: "py-1.5 hover:text-[#00E5FF] cursor-pointer",
							children: lang === "ar" ? "استوديو الأسماء والبايو" : "Studio"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => onSelectView("complaints"),
							className: "py-1.5 hover:text-[#00E5FF] cursor-pointer",
							children: lang === "ar" ? "الشكاوى والدعم" : "Support"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => onSelectView("account"),
							className: "py-1.5 hover:text-[#00E5FF] cursor-pointer",
							children: lang === "ar" ? "حسابي والإعدادات" : "My Account"
						})
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "relative inline-block mt-1",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "absolute -top-2.5 right-3 px-2 py-0.5 rounded-full text-[9px] font-bold tracking-wider bg-[#9333EA]/40 text-[#00E5FF] border border-[#9333EA]/60 shadow-sm z-10 pointer-events-none",
						children: lang === "ar" ? "المطور" : "Developer"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("a", {
						href: tiktokProfile.profileUrl,
						target: "_blank",
						rel: "noopener noreferrer",
						className: "inline-flex items-center gap-2.5 px-3.5 py-2 rounded-full bg-[#121829] hover:bg-[#1a233d] border border-[#9333EA]/40 hover:border-[#00E5FF]/70 text-white transition-all shadow-sm group relative",
						title: `TikTok ${tiktokProfile.displayName} (${tiktokProfile.username})`,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "relative w-9 h-9 rounded-full overflow-hidden border border-[#00E5FF]/70 flex-shrink-0 bg-[#080B16] shadow-[0_0_12px_rgba(0,229,255,0.28)]",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
								src: tiktokProfile.avatarUrl,
								alt: `${tiktokProfile.displayName} (${tiktokProfile.username})`,
								width: 36,
								height: 36,
								loading: "lazy",
								decoding: "async",
								onError: (e) => {
									const img = e.currentTarget;
									if (!img.dataset.fallbackApplied) {
										img.dataset.fallbackApplied = "1";
										img.src = "/assets/aistudio/tiktok-pixo-avatar.jpg";
									}
								},
								className: "w-full h-full object-cover object-top group-hover:scale-105 transition-transform"
							})
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-col text-right",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-[11px] font-bold text-white group-hover:text-[#00E5FF] transition-colors leading-tight",
								children: tiktokProfile.displayName
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center gap-1",
								dir: "ltr",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("svg", {
									className: "w-3 h-3 fill-current text-[#00E5FF] shrink-0",
									viewBox: "0 0 24 24",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M19.589 6.686a4.793 4.793 0 0 1-3.77-4.242V2h-3.445v13.672a2.896 2.896 0 0 1-5.201 1.743l-.002-.001.002.001a2.895 2.895 0 0 1 3.144-4.53v-3.48a6.342 6.342 0 0 0-5.405 6.262 6.34 6.34 0 0 0 9.255 5.611 6.31 6.31 0 0 0 3.322-5.584V9.691a8.18 8.18 0 0 0 4.675 1.484v-3.442a4.76 4.76 0 0 1-2.954-1.047z" })
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[10px] text-[#94A3B8] group-hover:text-white transition-colors",
									children: tiktokProfile.username
								})]
							})]
						})]
					})]
				})]
			})]
		})
	})] });
}
export { FeaturesAndFaqSection };
