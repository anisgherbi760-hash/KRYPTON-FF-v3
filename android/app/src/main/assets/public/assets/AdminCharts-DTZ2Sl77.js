import { r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import { _n as require_react } from "./vendor-icons-BDpXabJv.js";
import { t as require_jsx_runtime } from "./vendor-react-D7WaWjj5.js";
// src/components/AdminCharts.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
var TIMEFRAME_LABELS = {
	daily: {
		ar: "يومي",
		en: "Daily",
		fr: "Jour"
	},
	weekly: {
		ar: "أسبوعي",
		en: "Weekly",
		fr: "Semaine"
	},
	monthly: {
		ar: "شهري",
		en: "Monthly",
		fr: "Mois"
	},
	yearly: {
		ar: "سنوي",
		en: "Yearly",
		fr: "Année"
	}
};
var METRIC_LABELS = {
	dnaCards: {
		ar: "بطاقات DNA المجانية",
		en: "Generated DNA Cards",
		fr: "Cartes DNA Générées"
	},
	users: {
		ar: "نمو المستخدمين الجدد",
		en: "New User Registrations",
		fr: "Nouvelles Inscriptions"
	},
	checks: {
		ar: "فحص حسابات FF وPUBG (نجاح/فشل)",
		en: "FF & PUBG Checks (OK vs Failed)",
		fr: "Vérifications FF & PUBG"
	}
};
function AdminCharts({ charts, lang = "en" }) {
	const [timeframe, setTimeframe] = (0, import_react.useState)("daily");
	const [hoveredIdx, setHoveredIdx] = (0, import_react.useState)(null);
	const series = charts[timeframe] || [];
	const maxDnaCards = Math.max(1, ...series.map((p) => p.dnaCards || 0));
	const maxUsers = Math.max(1, ...series.map((p) => p.users));
	const maxChecks = Math.max(1, ...series.map((p) => p.uidChecks || (p.ffChecks || 0) + (p.pubgChecks || 0)));
	const chartWidth = 560;
	const chartHeight = 176;
	const padX = 34;
	const plotW = 492;
	const plotH = 140;
	const buildPolyline = (values, maxVal) => {
		if (values.length === 0) return "";
		return values.map((val, idx) => {
			const x = values.length === 1 ? 280 : padX + idx / (values.length - 1) * plotW;
			const y = 158 - val / maxVal * plotH;
			return `${x.toFixed(1)},${y.toFixed(1)}`;
		}).join(" ");
	};
	const buildAreaPath = (values, maxVal) => {
		if (values.length === 0) return "";
		const pts = values.map((val, idx) => {
			return {
				x: values.length === 1 ? 280 : padX + idx / (values.length - 1) * plotW,
				y: 158 - val / maxVal * plotH
			};
		});
		const linePart = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
		const last = pts[pts.length - 1];
		const first = pts[0];
		return `${linePart} L ${last.x.toFixed(1)} ${158 .toFixed(1)} L ${first.x.toFixed(1)} ${158 .toFixed(1)} Z`;
	};
	const hoveredPoint = hoveredIdx !== null && series[hoveredIdx] ? series[hoveredIdx] : null;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-4",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "flex flex-wrap items-center justify-between gap-3",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
				className: "font-display text-base font-bold text-[#F8FAFC]",
				children: lang === "ar" ? "الرسوم البيانية التفاعلية" : lang === "fr" ? "Analytiques Interactives" : "Interactive Growth & Activity Charts"
			}), hoveredPoint ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
				className: "text-xs text-[#00E5FF] font-mono-tabular mt-0.5",
				children: [
					hoveredPoint.label,
					" · FF ",
					hoveredPoint.ffChecks,
					" · PUBG",
					" ",
					hoveredPoint.pubgChecks,
					" · DNA ",
					hoveredPoint.dnaCards,
					" · Users",
					" ",
					hoveredPoint.users
				]
			}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "text-xs text-[#94A3B8] mt-0.5",
				children: lang === "ar" ? "مرّر فوق أي نقطة لعرض الأرقام التفصيلية" : lang === "fr" ? "Survolez un point pour inspecter les métriques" : "Hover any data point to inspect detailed period metrics"
			})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				role: "group",
				"aria-label": "Chart timeframe",
				className: "flex flex-wrap sm:inline-flex items-center gap-1 rounded-lg border border-[#00E5FF]/25 bg-[#080B16] p-1 w-full sm:w-auto",
				children: [
					"daily",
					"weekly",
					"monthly",
					"yearly"
				].map((tf) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					onClick: () => {
						setTimeframe(tf);
						setHoveredIdx(null);
					},
					className: `flex-1 sm:flex-none min-h-[38px] rounded-md px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${timeframe === tf ? "bg-[#00E5FF] text-[#080B16]" : "text-[#94A3B8] hover:text-[#F8FAFC]"}`,
					children: TIMEFRAME_LABELS[tf][lang]
				}, tf))
			})]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "grid grid-cols-1 xl:grid-cols-3 gap-4",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "rounded-xl border border-[#00E5FF]/25 bg-[#0E1326] p-4 space-y-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center justify-between text-xs",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "font-semibold text-[#F8FAFC]",
							children: METRIC_LABELS.dnaCards[lang]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: "font-mono-tabular text-[#00E5FF] font-bold",
							children: [series.reduce((acc, item) => acc + (item.dnaCards || 0), 0), " DNA"]
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
						viewBox: `0 0 ${chartWidth} ${chartHeight}`,
						className: "w-full h-44 overflow-hidden",
						role: "img",
						"aria-label": METRIC_LABELS.dnaCards[lang],
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("defs", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("linearGradient", {
								id: "dnaRefGrad",
								x1: "0",
								y1: "0",
								x2: "0",
								y2: "1",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("stop", {
										offset: "0%",
										stopColor: "#00E5FF",
										stopOpacity: "0.38"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("stop", {
										offset: "65%",
										stopColor: "#00E5FF",
										stopOpacity: "0.14"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("stop", {
										offset: "100%",
										stopColor: "#080B16",
										stopOpacity: "0.02"
									})
								]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("linearGradient", {
								id: "dnaRefStroke",
								x1: "0",
								y1: "0",
								x2: "1",
								y2: "0",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("stop", {
									offset: "0%",
									stopColor: "#00E5FF"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("stop", {
									offset: "100%",
									stopColor: "#00E5FF"
								})]
							})] }),
							[
								0,
								.5,
								1
							].map((t) => {
								const y = 158 - t * plotH;
								return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("line", {
									x1: padX,
									x2: 526,
									y1: y,
									y2: y,
									stroke: "rgba(148,163,184,0.12)",
									strokeDasharray: "3 3"
								}, t);
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
								d: buildAreaPath(series.map((s) => s.dnaCards || 0), maxDnaCards),
								fill: "url(#dnaRefGrad)"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("polyline", {
								fill: "none",
								stroke: "url(#dnaRefStroke)",
								strokeWidth: "2.75",
								strokeLinejoin: "round",
								strokeLinecap: "round",
								points: buildPolyline(series.map((s) => s.dnaCards || 0), maxDnaCards)
							}),
							series.map((pt, idx) => {
								const total = pt.dnaCards || 0;
								const x = series.length === 1 ? 280 : padX + idx / (series.length - 1) * plotW;
								const y = 158 - total / maxDnaCards * plotH;
								const isHov = hoveredIdx === idx;
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("g", {
									onMouseEnter: () => setHoveredIdx(idx),
									onMouseLeave: () => setHoveredIdx(null),
									onClick: () => setHoveredIdx(hoveredIdx === idx ? null : idx),
									className: "cursor-pointer",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
										cx: x,
										cy: y,
										r: isHov ? 5.8 : 3.4,
										fill: isHov ? "#00FF87" : "#00E5FF",
										stroke: "#080B16",
										strokeWidth: "1.2"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("text", {
										x,
										y: 174,
										textAnchor: "middle",
										fontSize: "10",
										fill: "#94A3B8",
										children: pt.label
									})]
								}, pt.label);
							})
						]
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "rounded-xl border border-[#00E5FF]/30 bg-[#0E1326] p-4 space-y-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center justify-between text-xs",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "font-semibold text-[#F8FAFC]",
							children: METRIC_LABELS.users[lang]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: "font-mono-tabular text-[#00FF87] font-bold",
							children: ["+", series.reduce((acc, item) => acc + item.users, 0)]
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
						viewBox: `0 0 ${chartWidth} ${chartHeight}`,
						className: "w-full h-44 overflow-hidden",
						role: "img",
						"aria-label": METRIC_LABELS.users[lang],
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("defs", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("linearGradient", {
								id: "usersBarGrad",
								x1: "0",
								y1: "0",
								x2: "0",
								y2: "1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("stop", {
									offset: "0%",
									stopColor: "#00E5FF"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("stop", {
									offset: "100%",
									stopColor: "#00E5FF"
								})]
							}) }),
							[
								0,
								.5,
								1
							].map((t) => {
								const y = 158 - t * plotH;
								return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("line", {
									x1: padX,
									x2: 526,
									y1: y,
									y2: y,
									stroke: "rgba(148,163,184,0.12)",
									strokeDasharray: "3 3"
								}, t);
							}),
							series.map((pt, idx) => {
								const slotW = plotW / Math.max(1, series.length);
								const barW = Math.min(34, slotW * .54);
								const x = padX + idx * slotW + (slotW - barW) / 2;
								const h = Math.max(2, pt.users / maxUsers * plotH);
								const y = 158 - h;
								const isHov = hoveredIdx === idx;
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("g", {
									onMouseEnter: () => setHoveredIdx(idx),
									onMouseLeave: () => setHoveredIdx(null),
									onClick: () => setHoveredIdx(hoveredIdx === idx ? null : idx),
									className: "cursor-pointer",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
										x,
										y,
										width: barW,
										height: h,
										rx: 4,
										fill: isHov ? "#00E5FF" : "url(#usersBarGrad)",
										opacity: isHov ? 1 : .9
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("text", {
										x: x + barW / 2,
										y: 174,
										textAnchor: "middle",
										fontSize: "10",
										fill: "#94A3B8",
										children: pt.label
									})]
								}, pt.label);
							})
						]
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "rounded-xl border border-[#00E5FF]/30 bg-[#0E1326] p-4 space-y-3 shadow-[0_10px_28px_-16px_rgba(37,99,235,0.32)]",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center justify-between text-xs",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "font-semibold text-[#F8FAFC]",
							children: METRIC_LABELS.checks[lang]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: "font-mono-tabular text-[#60A5FA] font-bold",
							children: [series.reduce((acc, item) => acc + item.uidChecks, 0), " checks"]
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
						viewBox: `0 0 ${chartWidth} ${chartHeight}`,
						className: "w-full h-44 overflow-hidden",
						role: "img",
						"aria-label": METRIC_LABELS.checks[lang],
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("defs", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("linearGradient", {
								id: "checksOkGrad",
								x1: "0",
								y1: "0",
								x2: "0",
								y2: "1",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("stop", {
									offset: "0%",
									stopColor: "#00E5FF"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("stop", {
									offset: "100%",
									stopColor: "#00E5FF"
								})]
							}) }),
							[
								0,
								.5,
								1
							].map((t) => {
								const y = 158 - t * plotH;
								return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("line", {
									x1: padX,
									x2: 526,
									y1: y,
									y2: y,
									stroke: "rgba(148,163,184,0.12)",
									strokeDasharray: "3 3"
								}, t);
							}),
							series.map((pt, idx) => {
								const slotW = plotW / Math.max(1, series.length);
								const barW = Math.min(34, slotW * .54);
								const x = padX + idx * slotW + (slotW - barW) / 2;
								const successH = pt.uidSuccess / maxChecks * plotH;
								const failH = pt.uidFailed / maxChecks * plotH;
								const ySuccess = 158 - successH;
								const yFail = ySuccess - failH;
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("g", {
									onMouseEnter: () => setHoveredIdx(idx),
									onMouseLeave: () => setHoveredIdx(null),
									onClick: () => setHoveredIdx(hoveredIdx === idx ? null : idx),
									className: "cursor-pointer",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
											x,
											y: ySuccess,
											width: barW,
											height: Math.max(1, successH),
											rx: 3,
											fill: "url(#checksOkGrad)"
										}),
										pt.uidFailed > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", {
											x,
											y: yFail,
											width: barW,
											height: Math.max(2, failH),
											rx: 3,
											fill: "#00FF87"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("text", {
											x: x + barW / 2,
											y: 174,
											textAnchor: "middle",
											fontSize: "10",
											fill: "#94A3B8",
											children: pt.label
										})
									]
								}, pt.label);
							})
						]
					})]
				})
			]
		})]
	});
}
export { AdminCharts };
