import { r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import { B as RotateCcw, Ct as Hand, Dt as Gamepad2, Gt as CircleX, Xt as ChevronRight, _ as Trophy, _n as require_react, mn as ArrowLeft, qt as CircleCheck, r as Zap, rn as Brain, xt as Hash, y as Trash2 } from "./vendor-icons-BDpXabJv.js";
import { t as require_jsx_runtime } from "./vendor-react-D7WaWjj5.js";
// src/components/OfflineAiGames.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
var STATS_KEY = "krypton_offline_games_stats_v1";
var DEFAULT_STATS = {
	xoWins: 0,
	xoDraws: 0,
	xoLosses: 0,
	rpsWins: 0,
	rpsLosses: 0,
	rpsDraws: 0,
	rpsStreak: 0,
	rpsBestStreak: 0,
	guessBestAttempts: null,
	quizBestScore: 0
};
function loadStats() {
	if (typeof window === "undefined") return DEFAULT_STATS;
	try {
		const raw = window.localStorage.getItem(STATS_KEY);
		if (!raw) return DEFAULT_STATS;
		return {
			...DEFAULT_STATS,
			...JSON.parse(raw)
		};
	} catch {
		return DEFAULT_STATS;
	}
}
function saveStats(next) {
	try {
		window.localStorage.setItem(STATS_KEY, JSON.stringify(next));
	} catch {}
}
var WIN_LINES = [
	[
		0,
		1,
		2
	],
	[
		3,
		4,
		5
	],
	[
		6,
		7,
		8
	],
	[
		0,
		3,
		6
	],
	[
		1,
		4,
		7
	],
	[
		2,
		5,
		8
	],
	[
		0,
		4,
		8
	],
	[
		2,
		4,
		6
	]
];
function checkWinnerWithLine(board) {
	for (const line of WIN_LINES) {
		const [a, b, c] = line;
		if (board[a] && board[a] === board[b] && board[a] === board[c]) return {
			winner: board[a],
			line
		};
	}
	if (board.every(Boolean)) return {
		winner: "draw",
		line: []
	};
	return null;
}
function minimax(board, isMaximizing) {
	const result = checkWinnerWithLine(board);
	if (result?.winner === "O") return 10;
	if (result?.winner === "X") return -10;
	if (result?.winner === "draw") return 0;
	if (isMaximizing) {
		let best = -1e400;
		for (let i = 0; i < 9; i++) if (!board[i]) {
			board[i] = "O";
			best = Math.max(best, minimax(board, false));
			board[i] = null;
		}
		return best;
	}
	let best = 1e400;
	for (let i = 0; i < 9; i++) if (!board[i]) {
		board[i] = "X";
		best = Math.min(best, minimax(board, true));
		board[i] = null;
	}
	return best;
}
function pickAiMove(board, hard) {
	const empty = board.map((v, i) => v === null ? i : -1).filter((i) => i >= 0);
	if (empty.length === 0) return -1;
	if (!hard) return empty[Math.floor(Math.random() * empty.length)];
	let bestScore = -1e400;
	let bestMove = empty[0];
	for (const idx of empty) {
		const copy = [...board];
		copy[idx] = "O";
		const score = minimax(copy, false);
		if (score > bestScore) {
			bestScore = score;
			bestMove = idx;
		}
	}
	return bestMove;
}
var QUIZ_QUESTIONS = [
	{
		q: {
			ar: "ما اسم الكلمة التي تظهر عند الفوز في لعبة Free Fire؟",
			en: "What word appears when you win a Free Fire match?",
			fr: "Quel mot apparaît quand tu gagnes une partie Free Fire ?"
		},
		options: {
			ar: [
				"Victory",
				"Booyah!",
				"Champion",
				"Winner Dinner"
			],
			en: [
				"Victory",
				"Booyah!",
				"Champion",
				"Winner Dinner"
			],
			fr: [
				"Victory",
				"Booyah!",
				"Champion",
				"Winner Dinner"
			]
		},
		correct: 1
	},
	{
		q: {
			ar: "أي سلاح شوتغان مشهور جداً بطلقتين سريعتين في Free Fire؟",
			en: "Which double-barrel shotgun is iconic in Free Fire?",
			fr: "Quel fusil à pompe à 2 coups est culte dans Free Fire ?"
		},
		options: {
			ar: [
				"M1887",
				"MP5",
				"AK47",
				"Famas"
			],
			en: [
				"M1887",
				"MP5",
				"AK47",
				"Famas"
			],
			fr: [
				"M1887",
				"MP5",
				"AK47",
				"Famas"
			]
		},
		correct: 0
	},
	{
		q: {
			ar: "ما هي الخريطة الأولى والأكثر شهرة في PUBG Mobile؟",
			en: "Which is the classic first map of PUBG Mobile?",
			fr: "Quelle est la première carte classique de PUBG Mobile ?"
		},
		options: {
			ar: [
				"Bermuda",
				"Erangel",
				"Purgatory",
				"Alpine"
			],
			en: [
				"Bermuda",
				"Erangel",
				"Purgatory",
				"Alpine"
			],
			fr: [
				"Bermuda",
				"Erangel",
				"Purgatory",
				"Alpine"
			]
		},
		correct: 1
	},
	{
		q: {
			ar: "ما فائدة الـ Gloo Wall في Free Fire؟",
			en: "What is a Gloo Wall mainly used for in Free Fire?",
			fr: "À quoi sert principalement un Gloo Wall dans Free Fire ?"
		},
		options: {
			ar: [
				"زيادة السرعة",
				"حماية فورية وتغطية",
				"الطيران",
				"إرسال لايكات"
			],
			en: [
				"Extra speed",
				"Instant cover",
				"Flying",
				"Sending likes"
			],
			fr: [
				"Vitesse bonus",
				"Protection immédiate",
				"Voler",
				"Envoyer des likes"
			]
		},
		correct: 1
	},
	{
		q: {
			ar: "أي بندقية قنص شهيرة في PUBG Mobile تأتي غالباً من الإير دروب؟",
			en: "Which iconic sniper rifle in PUBG Mobile is found in Air Drops?",
			fr: "Quel sniper mythique de PUBG Mobile vient des largages ?"
		},
		options: {
			ar: [
				"AWM",
				"UMP45",
				"Vector",
				"PP-19"
			],
			en: [
				"AWM",
				"UMP45",
				"Vector",
				"PP-19"
			],
			fr: [
				"AWM",
				"UMP45",
				"Vector",
				"PP-19"
			]
		},
		correct: 0
	},
	{
		q: {
			ar: "ما الجملة الشهيرة عند الفوز في PUBG Mobile؟",
			en: "What is the famous win phrase in PUBG Mobile?",
			fr: "Quelle phrase célèbre s’affiche quand tu gagnes sur PUBG ?"
		},
		options: {
			ar: [
				"Booyah!",
				"Winner Winner Chicken Dinner",
				"Ace Complete",
				"EZ GG"
			],
			en: [
				"Booyah!",
				"Winner Winner Chicken Dinner",
				"Ace Complete",
				"EZ GG"
			],
			fr: [
				"Booyah!",
				"Winner Winner Chicken Dinner",
				"Ace Complete",
				"EZ GG"
			]
		},
		correct: 1
	},
	{
		q: {
			ar: "ما هي الخريطة الكلاسيكية الأشهر في Free Fire؟",
			en: "What is the most classic map in Free Fire?",
			fr: "Quelle est la carte la plus classique de Free Fire ?"
		},
		options: {
			ar: [
				"Livik",
				"Bermuda",
				"Sanhok",
				"Miramar"
			],
			en: [
				"Livik",
				"Bermuda",
				"Sanhok",
				"Miramar"
			],
			fr: [
				"Livik",
				"Bermuda",
				"Sanhok",
				"Miramar"
			]
		},
		correct: 1
	},
	{
		q: {
			ar: "ما هي الخوذة التي توفر أعلى حماية في PUBG Mobile؟",
			en: "Which helmet level provides the highest protection in PUBG Mobile?",
			fr: "Quel casque offre la meilleure protection sur PUBG Mobile ?"
		},
		options: {
			ar: [
				"المستوى 1",
				"المستوى 2",
				"المستوى 3",
				"المستوى 0"
			],
			en: [
				"Level 1",
				"Level 2",
				"Level 3",
				"Level 0"
			],
			fr: [
				"Niveau 1",
				"Niveau 2",
				"Niveau 3",
				"Niveau 0"
			]
		},
		correct: 2
	},
	{
		q: {
			ar: "ما هو السلاح الرشاش الشهير بإطلاق نار سريع جداً في Free Fire؟",
			en: "Which SMG is famous for its ultra-fast fire rate in Free Fire?",
			fr: "Quel pistolet-mitrailleur est connu pour sa cadence folle sur Free Fire ?"
		},
		options: {
			ar: [
				"MP40",
				"SKS",
				"Kar98k",
				"M14"
			],
			en: [
				"MP40",
				"SKS",
				"Kar98k",
				"M14"
			],
			fr: [
				"MP40",
				"SKS",
				"Kar98k",
				"M14"
			]
		},
		correct: 0
	},
	{
		q: {
			ar: "أي ميزة في الهاتف تساعد كثيراً في التحكم بارتداد السلاح بـ PUBG؟",
			en: "Which phone feature helps control recoil smoothly in PUBG?",
			fr: "Quelle option aide énormément à contrôler le recul sur PUBG ?"
		},
		options: {
			ar: [
				"الجيروسكوب (Gyroscope)",
				"وضع الطيران",
				"البلوتوث",
				"السطوع التلقائي"
			],
			en: [
				"Gyroscope",
				"Airplane mode",
				"Bluetooth",
				"Auto-brightness"
			],
			fr: [
				"Gyroscope",
				"Mode avion",
				"Bluetooth",
				"Luminosité auto"
			]
		},
		correct: 0
	}
];
var RPS_META = {
	rock: {
		emoji: "✊",
		labels: {
			ar: "حجر",
			en: "Rock",
			fr: "Pierre"
		}
	},
	paper: {
		emoji: "✋",
		labels: {
			ar: "ورقة",
			en: "Paper",
			fr: "Feuille"
		}
	},
	scissors: {
		emoji: "✌️",
		labels: {
			ar: "مقص",
			en: "Scissors",
			fr: "Ciseaux"
		}
	}
};
function OfflineAiGames({ lang, initialGame }) {
	const isAr = lang === "ar";
	const isFr = lang === "fr";
	const [selected, setSelected] = (0, import_react.useState)(initialGame ?? null);
	const [stats, setStats] = (0, import_react.useState)(loadStats);
	const [confirmResetStats, setConfirmResetStats] = (0, import_react.useState)(false);
	(0, import_react.useEffect)(() => {
		if (initialGame) setSelected(initialGame);
	}, [initialGame]);
	const updateStats = (updater) => {
		setStats((prev) => {
			const next = updater(prev);
			saveStats(next);
			return next;
		});
	};
	const resetAllStats = () => {
		saveStats(DEFAULT_STATS);
		setStats(DEFAULT_STATS);
		setConfirmResetStats(false);
	};
	const [xoBoard, setXoBoard] = (0, import_react.useState)(Array(9).fill(null));
	const [xoHard, setXoHard] = (0, import_react.useState)(true);
	const [xoStatus, setXoStatus] = (0, import_react.useState)("playing");
	const [xoWinLine, setXoWinLine] = (0, import_react.useState)([]);
	const [xoAiThinking, setXoAiThinking] = (0, import_react.useState)(false);
	const xoTimerRef = (0, import_react.useRef)(null);
	(0, import_react.useEffect)(() => {
		return () => {
			if (xoTimerRef.current !== null) window.clearTimeout(xoTimerRef.current);
		};
	}, []);
	const resetXo = () => {
		if (xoTimerRef.current !== null) {
			window.clearTimeout(xoTimerRef.current);
			xoTimerRef.current = null;
		}
		setXoBoard(Array(9).fill(null));
		setXoStatus("playing");
		setXoWinLine([]);
		setXoAiThinking(false);
	};
	const handleXoMove = (idx) => {
		if (xoStatus !== "playing" || xoBoard[idx] || xoAiThinking) return;
		const afterPlayer = [...xoBoard];
		afterPlayer[idx] = "X";
		setXoBoard(afterPlayer);
		const r1 = checkWinnerWithLine(afterPlayer);
		if (r1) {
			setXoStatus(r1.winner);
			setXoWinLine(r1.line);
			if (r1.winner === "X") updateStats((s) => ({
				...s,
				xoWins: s.xoWins + 1
			}));
			else if (r1.winner === "draw") updateStats((s) => ({
				...s,
				xoDraws: s.xoDraws + 1
			}));
			return;
		}
		setXoAiThinking(true);
		xoTimerRef.current = window.setTimeout(() => {
			xoTimerRef.current = null;
			const aiIdx = pickAiMove(afterPlayer, xoHard);
			const next = [...afterPlayer];
			if (aiIdx >= 0) next[aiIdx] = "O";
			setXoBoard(next);
			setXoAiThinking(false);
			const r2 = checkWinnerWithLine(next);
			if (r2) {
				setXoStatus(r2.winner);
				setXoWinLine(r2.line);
				if (r2.winner === "O") updateStats((s) => ({
					...s,
					xoLosses: s.xoLosses + 1
				}));
				else if (r2.winner === "draw") updateStats((s) => ({
					...s,
					xoDraws: s.xoDraws + 1
				}));
			}
		}, 220);
	};
	const [rpsResult, setRpsResult] = (0, import_react.useState)(null);
	const playRps = (player) => {
		const ai = [
			"rock",
			"paper",
			"scissors"
		][Math.floor(Math.random() * 3)];
		let outcome = "draw";
		if (player !== ai) outcome = player === "rock" && ai === "scissors" || player === "paper" && ai === "rock" || player === "scissors" && ai === "paper" ? "win" : "lose";
		setRpsResult({
			player,
			ai,
			outcome,
			roundId: Date.now()
		});
		updateStats((s) => {
			if (outcome === "win") {
				const streak = s.rpsStreak + 1;
				return {
					...s,
					rpsWins: s.rpsWins + 1,
					rpsStreak: streak,
					rpsBestStreak: Math.max(s.rpsBestStreak, streak)
				};
			}
			if (outcome === "lose") return {
				...s,
				rpsLosses: s.rpsLosses + 1,
				rpsStreak: 0
			};
			return {
				...s,
				rpsDraws: s.rpsDraws + 1
			};
		});
	};
	const [secretNum, setSecretNum] = (0, import_react.useState)(() => Math.floor(Math.random() * 100) + 1);
	const [guessInput, setGuessInput] = (0, import_react.useState)("");
	const [guessAttempts, setGuessAttempts] = (0, import_react.useState)(0);
	const [guessWon, setGuessWon] = (0, import_react.useState)(false);
	const [guessHint, setGuessHint] = (0, import_react.useState)("");
	const [lowBound, setLowBound] = (0, import_react.useState)(1);
	const [highBound, setHighBound] = (0, import_react.useState)(100);
	const [guessHistory, setGuessHistory] = (0, import_react.useState)([]);
	const resetGuess = () => {
		setSecretNum(Math.floor(Math.random() * 100) + 1);
		setGuessInput("");
		setGuessAttempts(0);
		setGuessWon(false);
		setGuessHint("");
		setLowBound(1);
		setHighBound(100);
		setGuessHistory([]);
	};
	const submitGuess = (e) => {
		e.preventDefault();
		if (guessWon) return;
		const n = Number.parseInt(guessInput, 10);
		if (!Number.isFinite(n) || n < 1 || n > 100) {
			setGuessHint(isAr ? "أدخل رقماً صحيحاً بين 1 و100" : isFr ? "Entrez un nombre entre 1 et 100" : "Enter a number between 1 and 100");
			return;
		}
		const attempts = guessAttempts + 1;
		setGuessAttempts(attempts);
		setGuessInput("");
		if (n === secretNum) {
			setGuessWon(true);
			setLowBound(n);
			setHighBound(n);
			setGuessHistory((h) => [{
				value: n,
				distance: "win",
				dir: "exact"
			}, ...h.slice(0, 5)]);
			setGuessHint(isAr ? `أحسنت! الرقم السري هو ${secretNum} (${attempts} محاولة)` : isFr ? `Bravo ! Nombre trouvé : ${secretNum} (${attempts} essais)` : `Nailed it! Secret number was ${secretNum} (${attempts} tries)`);
			updateStats((s) => ({
				...s,
				guessBestAttempts: s.guessBestAttempts === null ? attempts : Math.min(s.guessBestAttempts, attempts)
			}));
			return;
		}
		const diff = Math.abs(n - secretNum);
		const higher = n < secretNum;
		if (higher) setLowBound((b) => Math.max(b, Math.min(100, n + 1)));
		else setHighBound((b) => Math.min(b, Math.max(1, n - 1)));
		const distance = diff <= 5 ? "hot" : diff <= 15 ? "warm" : "cold";
		setGuessHistory((h) => [{
			value: n,
			distance,
			dir: higher ? "low" : "high"
		}, ...h.slice(0, 5)]);
		if (distance === "hot") setGuessHint(isAr ? `قريب جداً! جرّب رقماً ${higher ? "أكبر قليلاً" : "أصغر قليلاً"}` : isFr ? `Très proche ! Un peu plus ${higher ? "grand" : "petit"}` : `Super close! Slightly ${higher ? "higher" : "lower"}`);
		else if (distance === "warm") setGuessHint(isAr ? `قريب! الرقم السري ${higher ? "أكبر" : "أصغر"} من ${n}` : isFr ? `Proche ! Plus ${higher ? "grand" : "petit"} que ${n}` : `Warm! Secret number is ${higher ? "higher" : "lower"} than ${n}`);
		else setGuessHint(isAr ? `بعيد! الرقم السري ${higher ? "أكبر بكثير" : "أصغر بكثير"} من ${n}` : isFr ? `Loin ! Beaucoup plus ${higher ? "grand" : "petit"} que ${n}` : `Cold! Way ${higher ? "higher" : "lower"} than ${n}`);
	};
	const [quizDeck, setQuizDeck] = (0, import_react.useState)(() => [...QUIZ_QUESTIONS].sort(() => Math.random() - .5).slice(0, 5));
	const [quizIdx, setQuizIdx] = (0, import_react.useState)(0);
	const [quizScore, setQuizScore] = (0, import_react.useState)(0);
	const [quizPicked, setQuizPicked] = (0, import_react.useState)(null);
	const [quizDone, setQuizDone] = (0, import_react.useState)(false);
	const quizTimerRef = (0, import_react.useRef)(null);
	(0, import_react.useEffect)(() => {
		return () => {
			if (quizTimerRef.current !== null) window.clearTimeout(quizTimerRef.current);
		};
	}, []);
	const resetQuiz = () => {
		if (quizTimerRef.current !== null) {
			window.clearTimeout(quizTimerRef.current);
			quizTimerRef.current = null;
		}
		setQuizDeck([...QUIZ_QUESTIONS].sort(() => Math.random() - .5).slice(0, 5));
		setQuizIdx(0);
		setQuizScore(0);
		setQuizPicked(null);
		setQuizDone(false);
	};
	const handleQuizAnswer = (optIdx) => {
		if (quizPicked !== null || quizDone) return;
		setQuizPicked(optIdx);
		const currentQ = quizDeck[quizIdx];
		const nextScore = optIdx === currentQ.correct ? quizScore + 1 : quizScore;
		if (optIdx === currentQ.correct) setQuizScore(nextScore);
		quizTimerRef.current = window.setTimeout(() => {
			quizTimerRef.current = null;
			if (quizIdx + 1 >= quizDeck.length) {
				setQuizDone(true);
				updateStats((s) => ({
					...s,
					quizBestScore: Math.max(s.quizBestScore, nextScore)
				}));
			} else {
				setQuizIdx((i) => i + 1);
				setQuizPicked(null);
			}
		}, 700);
	};
	const hasAnyStats = stats.xoWins > 0 || stats.xoDraws > 0 || stats.xoLosses > 0 || stats.rpsWins > 0 || stats.rpsBestStreak > 0 || stats.guessBestAttempts !== null || stats.quizBestScore > 0;
	if (!selected) {
		const cards = [
			{
				id: "tictactoe",
				icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Gamepad2, { className: "h-4 w-4 text-[#00E5FF]" }),
				accent: "border-[#00E5FF]/25 bg-[#00E5FF]/10",
				title: isAr ? "XO ضد الذكاء" : isFr ? "Morpion vs IA" : "XO vs AI",
				desc: isAr ? "مستوى سهل أو ذكاء اصطناعي متقدم" : isFr ? "Mode facile ou IA Minimax" : "Easy or Smart Minimax AI",
				metric: `${stats.xoWins}W · ${stats.xoDraws}D`
			},
			{
				id: "rps",
				icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Hand, { className: "h-4 w-4 text-[#00FF87]" }),
				accent: "border-[#00FF87]/25 bg-[#00FF87]/10",
				title: isAr ? "حجر ورقة مقص" : isFr ? "Pierre-Feuille-Ciseaux" : "Rock Paper Scissors",
				desc: isAr ? "جولات سريعة مع تتبع سلسلة الفوز" : isFr ? "Manches rapides & série de victoires" : "Quick rounds with win streaks",
				metric: isAr ? `أفضل: ${stats.rpsBestStreak}` : `Best: ${stats.rpsBestStreak}`
			},
			{
				id: "guess",
				icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Hash, { className: "h-4 w-4 text-[#00FF87]" }),
				accent: "border-[#00FF87]/25 bg-[#00E5FF]/15",
				title: isAr ? "خمّن الرقم" : isFr ? "Deviner le nombre" : "Guess the Number",
				desc: isAr ? "تحديد النطاق وتلميحات حرارية فورية" : isFr ? "Plage dynamique & indices" : "Dynamic range & smart hints",
				metric: stats.guessBestAttempts !== null ? isAr ? `${stats.guessBestAttempts} محاولة` : `${stats.guessBestAttempts} tries` : "1–100"
			},
			{
				id: "quiz",
				icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Brain, { className: "h-4 w-4 text-amber-300" }),
				accent: "border-amber-400/25 bg-amber-500/10",
				title: isAr ? "كويز الألعاب" : isFr ? "Quiz FF & PUBG" : "Gaming Quiz",
				desc: isAr ? "تحدّي 5 أسئلة حول Free Fire وPUBG" : isFr ? "Défi 5 questions FF & PUBG" : "5-question Free Fire & PUBG challenge",
				metric: `${stats.quizBestScore}/5`
			}
		];
		return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "p-3.5 space-y-3 overflow-y-auto flex-1 min-h-[280px]",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-xl border border-white/10 bg-[#0C1122] p-2.5 space-y-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center justify-between gap-2 px-0.5",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "inline-flex items-center gap-1.5 text-[11px] font-bold text-[#E2E8F0]",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trophy, { className: "h-3.5 w-3.5 text-amber-300 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "سجلّك المحلي" : isFr ? "Records locaux" : "Local Records" })]
					}), hasAnyStats && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: () => confirmResetStats ? resetAllStats() : setConfirmResetStats(true),
						onBlur: () => setConfirmResetStats(false),
						className: `inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${confirmResetStats ? "bg-red-500/20 text-red-200 border border-red-400/40" : "text-[#64748B] hover:text-[#CBD5E1]"}`,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "h-2.5 w-2.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: confirmResetStats ? isAr ? "تأكيد المسح" : isFr ? "Confirmer" : "Confirm" : isAr ? "تصفير" : isFr ? "Réinitialiser" : "Reset" })]
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "grid grid-cols-4 gap-1.5 text-center",
					children: [
						{
							label: "XO",
							val: `${stats.xoWins}`,
							color: "text-[#00E5FF]"
						},
						{
							label: isAr ? "سلسلة" : isFr ? "Série" : "Streak",
							val: `${stats.rpsBestStreak}`,
							color: "text-[#00FF87]"
						},
						{
							label: isAr ? "تخمين" : isFr ? "Essais" : "Guess",
							val: stats.guessBestAttempts !== null ? `${stats.guessBestAttempts}` : "—",
							color: "text-[#00FF87]"
						},
						{
							label: isAr ? "كويز" : "Quiz",
							val: `${stats.quizBestScore}/5`,
							color: "text-amber-300"
						}
					].map((item) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-lg border border-white/5 bg-[#080B16] py-1.5 px-1",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: `text-xs font-mono-tabular font-extrabold ${item.color}`,
							children: item.val
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "text-[9px] text-[#64748B] truncate",
							children: item.label
						})]
					}, item.label))
				})]
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "grid grid-cols-1 gap-2",
				children: cards.map((card) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					onClick: () => setSelected(card.id),
					className: "group w-full rounded-xl border border-white/10 bg-[#0E1326] p-3 flex items-center justify-between gap-2.5 hover:border-[#00E5FF]/45 hover:bg-[#121933] transition-all cursor-pointer text-start",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-3 min-w-0",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: `flex h-9 w-9 items-center justify-center rounded-lg border shrink-0 ${card.accent}`,
							children: card.icon
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "min-w-0",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-xs font-bold text-[#F8FAFC] truncate",
								children: card.title
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[10.5px] text-[#94A3B8] truncate",
								children: card.desc
							})]
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-1.5 shrink-0",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "text-[10px] font-mono-tabular font-semibold text-[#CBD5E1] bg-white/5 border border-white/10 px-2 py-0.5 rounded-md",
							children: card.metric
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChevronRight, { className: `h-3.5 w-3.5 text-[#64748B] group-hover:text-[#00E5FF] transition-colors ${isAr ? "rotate-180" : ""}` })]
					})]
				}, card.id))
			})]
		});
	}
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "p-3.5 space-y-3 overflow-y-auto flex-1 min-h-[280px]",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex items-center justify-between gap-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					onClick: () => setSelected(null),
					className: "inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0E1326] px-2.5 py-1.5 text-[11px] font-semibold text-[#CBD5E1] hover:border-[#00E5FF]/50 hover:text-white cursor-pointer transition-colors",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ArrowLeft, { className: `h-3.5 w-3.5 ${isAr ? "rotate-180" : ""}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "الألعاب" : isFr ? "Jeux" : "Games" })]
				}), selected === "tictactoe" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "inline-flex rounded-lg border border-white/10 bg-[#080B16] p-0.5",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => {
							if (!xoHard) return;
							setXoHard(false);
							resetXo();
						},
						className: `rounded-md px-2 py-1 text-[10px] font-bold transition-colors cursor-pointer ${!xoHard ? "bg-[#00FF87]/20 text-[#7EFFBE]" : "text-[#64748B] hover:text-[#CBD5E1]"}`,
						children: isAr ? "سهل" : isFr ? "Facile" : "Easy"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => {
							if (xoHard) return;
							setXoHard(true);
							resetXo();
						},
						className: `rounded-md px-2 py-1 text-[10px] font-bold transition-colors cursor-pointer ${xoHard ? "bg-[#00E5FF]/30 text-[#00FF87]" : "text-[#64748B] hover:text-[#CBD5E1]"}`,
						children: isAr ? "ذكي" : isFr ? "IA Pro" : "Smart"
					})]
				})]
			}),
			selected === "tictactoe" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "space-y-3",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "rounded-lg border border-white/10 bg-[#0E1326] py-2 px-3 text-center text-xs font-bold",
						children: xoStatus === "playing" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: xoAiThinking ? "text-[#00FF87]" : "text-[#00E5FF]",
							children: xoAiThinking ? isAr ? "دور KRYPTON AI (O)..." : isFr ? "Tour de KRYPTON AI (O)..." : "KRYPTON AI (O) thinking..." : isAr ? "دورك الآن (X)" : isFr ? "À ton tour (X)" : "Your turn (X)"
						}) : xoStatus === "X" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "text-[#00E5FF]",
							children: isAr ? "فزت على الذكاء الاصطناعي!" : isFr ? "Victoire contre l’IA !" : "You beat the AI!"
						}) : xoStatus === "O" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "text-amber-300",
							children: isAr ? "فاز KRYPTON AI بهذه الجولة" : isFr ? "KRYPTON AI remporte la manche" : "KRYPTON AI wins this round"
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "text-[#CBD5E1]",
							children: isAr ? "تعادل متكافئ!" : isFr ? "Match nul !" : "Solid draw!"
						})
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "grid grid-cols-3 gap-2 max-w-[234px] mx-auto",
						dir: "ltr",
						children: xoBoard.map((cell, i) => {
							const isWinCell = xoWinLine.includes(i);
							return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								disabled: Boolean(cell) || xoStatus !== "playing" || xoAiThinking,
								onClick: () => handleXoMove(i),
								className: `h-[70px] rounded-xl border text-2xl font-display font-extrabold flex items-center justify-center transition-all cursor-pointer disabled:cursor-default ${isWinCell ? cell === "X" ? "border-[#00E5FF] bg-[#00E5FF]/25 text-[#00E5FF] shadow-[0_0_16px_rgba(0,229,255,0.28)]" : "border-[#00FF87] bg-[#00FF87]/25 text-[#00FF87] shadow-[0_0_16px_rgba(0,255,135,0.28)]" : cell === "X" ? "border-[#00E5FF]/45 bg-[#00E5FF]/10 text-[#00E5FF]" : cell === "O" ? "border-[#00FF87]/45 bg-[#00FF87]/10 text-[#00FF87]" : "border-white/10 bg-[#0E1326] hover:border-[#00E5FF]/40 hover:bg-[#131B36]"}`,
								children: cell
							}, i);
						})
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center justify-between text-[11px] text-[#94A3B8] pt-1",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "font-mono-tabular",
							children: isAr ? `فوز ${stats.xoWins} · تعادل ${stats.xoDraws} · خسارة ${stats.xoLosses}` : `W:${stats.xoWins} · D:${stats.xoDraws} · L:${stats.xoLosses}`
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: resetXo,
							className: "inline-flex items-center gap-1 rounded-lg bg-[#00E5FF]/15 border border-[#00E5FF]/35 px-2.5 py-1 text-[11px] font-bold text-[#8FF2FF] hover:bg-[#00E5FF]/25 cursor-pointer",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RotateCcw, { className: "h-3 w-3" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "جولة جديدة" : isFr ? "Rejouer" : "New round" })]
						})]
					})
				]
			}),
			selected === "rps" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "space-y-3.5",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-3 gap-1.5 text-center",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-lg border border-[#00FF87]/20 bg-[#0E1326] py-1.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-xs font-mono-tabular font-bold text-[#00FF87]",
									children: stats.rpsWins
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-[9px] text-[#64748B]",
									children: isAr ? "فوز" : isFr ? "Victoires" : "Wins"
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-lg border border-white/10 bg-[#0E1326] py-1.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-xs font-mono-tabular font-bold text-[#CBD5E1]",
									children: stats.rpsStreak
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-[9px] text-[#64748B]",
									children: isAr ? "السلسلة" : isFr ? "Série" : "Streak"
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-lg border border-amber-400/20 bg-[#0E1326] py-1.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-xs font-mono-tabular font-bold text-amber-300",
									children: stats.rpsBestStreak
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "text-[9px] text-[#64748B]",
									children: isAr ? "الأفضل" : isFr ? "Record" : "Best"
								})]
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "grid grid-cols-3 gap-2",
						children: [
							"rock",
							"paper",
							"scissors"
						].map((move) => {
							const isPicked = rpsResult?.player === move;
							return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => playRps(move),
								className: `rounded-xl border p-3 transition-all cursor-pointer flex flex-col items-center gap-1.5 ${isPicked ? "border-[#00E5FF]/60 bg-[#00E5FF]/12" : "border-white/10 bg-[#0E1326] hover:border-[#00FF87]/55 hover:bg-[#00FF87]/10"}`,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-2xl",
									children: RPS_META[move].emoji
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[11px] font-bold text-[#F8FAFC]",
									children: RPS_META[move].labels[lang]
								})]
							}, move);
						})
					}),
					rpsResult ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: `rounded-xl border p-3.5 text-center space-y-2 ${rpsResult.outcome === "win" ? "border-[#00FF87]/40 bg-[#00FF87]/10 text-[#7EFFBE]" : rpsResult.outcome === "lose" ? "border-red-400/35 bg-red-500/10 text-red-200" : "border-[#00E5FF]/35 bg-[#00E5FF]/10 text-[#8FF2FF]"}`,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-center gap-4",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "text-center",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "text-2xl",
										children: RPS_META[rpsResult.player].emoji
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "text-[9px] opacity-75",
										children: isAr ? "أنت" : isFr ? "Toi" : "You"
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Zap, { className: "h-3.5 w-3.5 opacity-60" }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "text-center",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "text-2xl",
										children: RPS_META[rpsResult.ai].emoji
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "text-[9px] opacity-75",
										children: "AI"
									})]
								})
							]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "text-xs font-bold",
							children: rpsResult.outcome === "win" ? isAr ? "فوز مستحق!" : isFr ? "Bien joué, gagné !" : "Nice win!" : rpsResult.outcome === "lose" ? isAr ? "فاز KRYPTON AI هذه الجولة" : isFr ? "KRYPTON AI gagne" : "KRYPTON AI takes this round" : isAr ? "تعادل — أعد الاختيار" : isFr ? "Égalité — rejoue" : "Draw — go again"
						})]
					}, rpsResult.roundId) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "rounded-xl border border-dashed border-white/10 py-5 text-center text-[11px] text-[#64748B]",
						children: isAr ? "اختر حركتك لبدء الجولة ضد KRYPTON AI" : isFr ? "Choisis ton coup pour lancer la manche" : "Pick a move to start the round"
					})
				]
			}),
			selected === "guess" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "space-y-3",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "rounded-xl border border-white/10 bg-[#0E1326] p-3 space-y-2.5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-center justify-between text-[11px]",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "font-bold text-[#F8FAFC]",
								children: isAr ? "النطاق الحالي" : isFr ? "Plage active" : "Active range"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "font-mono-tabular text-[#94A3B8]",
								children: isAr ? `المحاولات: ${guessAttempts}` : `Tries: ${guessAttempts}`
							})]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "space-y-1",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "relative h-2 rounded-full bg-[#080B16] overflow-hidden border border-white/10",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "absolute top-0 bottom-0 rounded-full bg-[#00E5FF] transition-all duration-300",
									style: {
										left: `${(lowBound - 1) / 99 * 100}%`,
										width: `${Math.max(4, (highBound - lowBound + 1) / 100 * 100)}%`
									}
								})
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex justify-between text-[10px] font-mono-tabular text-[#8FF2FF]",
								dir: "ltr",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: lowBound }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: highBound })]
							})]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
						onSubmit: submitGuess,
						className: "flex gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "number",
							min: 1,
							max: 100,
							value: guessInput,
							onChange: (e) => setGuessInput(e.target.value),
							disabled: guessWon,
							placeholder: `${lowBound} – ${highBound}`,
							className: "flex-1 rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-sm text-center font-mono-tabular text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "submit",
							disabled: guessWon,
							className: "rounded-xl bg-[#00E5FF] px-4 py-2 text-xs font-bold text-[#080B16] hover:bg-[#38EEFF] disabled:opacity-50 cursor-pointer transition-colors",
							children: isAr ? "جرّب" : isFr ? "Tester" : "Guess"
						})]
					}),
					guessHint && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: `rounded-xl border p-2.5 text-xs text-center font-semibold ${guessWon ? "border-[#00FF87]/40 bg-[#00FF87]/10 text-[#7EFFBE]" : "border-[#00FF87]/35 bg-[#00E5FF]/15 text-[#00FF87]"}`,
						children: guessHint
					}),
					guessHistory.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "flex flex-wrap gap-1.5",
						dir: "ltr",
						children: guessHistory.map((item, idx) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
							className: `rounded-md border px-2 py-0.5 text-[10px] font-mono-tabular font-bold ${item.distance === "win" ? "border-[#00FF87]/50 bg-[#00FF87]/15 text-[#7EFFBE]" : item.distance === "hot" ? "border-amber-400/50 bg-amber-500/15 text-amber-200" : item.distance === "warm" ? "border-[#00FF87]/40 bg-[#00E5FF]/15 text-[#00FF87]" : "border-white/10 bg-[#0E1326] text-[#94A3B8]"}`,
							children: [
								item.value,
								" ",
								item.dir === "exact" ? "✓" : item.dir === "low" ? "↑" : "↓"
							]
						}, `${item.value}-${idx}`))
					}),
					guessWon && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						onClick: resetGuess,
						className: "w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#00FF87]/40 bg-[#00FF87]/15 py-2 text-xs font-bold text-[#7EFFBE] hover:bg-[#00FF87]/25 cursor-pointer transition-colors",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RotateCcw, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "جولة برقم جديد" : isFr ? "Nouveau nombre" : "New secret number" })]
					})
				]
			}),
			selected === "quiz" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "space-y-3",
				children: quizDone ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "rounded-xl border border-[#00FF87]/35 bg-[#00FF87]/10 p-5 text-center space-y-3",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trophy, { className: "h-8 w-8 text-amber-300 mx-auto" }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "space-y-0.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-sm font-bold text-[#F8FAFC]",
								children: quizScore >= 5 ? isAr ? "أسطورة الألعاب!" : isFr ? "Légende du gaming !" : "Gaming Legend!" : quizScore >= 4 ? isAr ? "أداء ممتاز!" : isFr ? "Excellent score !" : "Awesome score!" : quizScore >= 2 ? isAr ? "نتيجة جيدة!" : isFr ? "Bon score !" : "Good run!" : isAr ? "جرّب جولة أخرى" : isFr ? "Essaie encore" : "Give it another try"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "text-xs font-mono-tabular text-[#7EFFBE]",
								children: [
									quizScore,
									" / ",
									quizDeck.length
								]
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "text-[11px] text-[#94A3B8]",
							children: isAr ? `أفضل نتيجة محفوظة: ${stats.quizBestScore}/5` : `Best saved score: ${stats.quizBestScore}/5`
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: resetQuiz,
							className: "inline-flex items-center gap-1.5 rounded-xl bg-[#00E5FF] px-4 py-2 text-xs font-bold text-[#080B16] hover:bg-[#38EEFF] cursor-pointer",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RotateCcw, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "تحدّي جديد" : isFr ? "Rejouer" : "Play again" })]
						})
					]
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "space-y-2.5",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "space-y-1.5",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center justify-between text-[11px] text-[#94A3B8] font-mono-tabular",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? `السؤال ${quizIdx + 1} من ${quizDeck.length}` : `Q ${quizIdx + 1}/${quizDeck.length}` }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[#00FF87] font-bold",
									children: isAr ? `النقاط: ${quizScore}` : `Score: ${quizScore}`
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "h-1.5 rounded-full bg-white/10 overflow-hidden",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "h-full rounded-full bg-[#00E5FF] transition-all duration-300",
									style: { width: `${(quizIdx + (quizPicked !== null ? 1 : 0)) / quizDeck.length * 100}%` }
								})
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "rounded-xl border border-white/10 bg-[#0E1326] p-3 text-xs font-bold text-[#F8FAFC] leading-relaxed",
							children: quizDeck[quizIdx].q[lang]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "space-y-1.5",
							children: quizDeck[quizIdx].options[lang].map((opt, idx) => {
								const isCorrect = idx === quizDeck[quizIdx].correct;
								const isPicked = quizPicked === idx;
								let cls = "border-white/10 bg-[#0E1326] text-[#E2E8F0] hover:border-[#00E5FF]/50 hover:bg-[#121A33]";
								if (quizPicked !== null) {
									if (isCorrect) cls = "border-[#00FF87]/60 bg-[#00FF87]/15 text-[#7EFFBE]";
									else if (isPicked) cls = "border-red-400/60 bg-red-500/15 text-red-200";
									else cls = "border-white/5 bg-[#0E1326]/50 text-[#64748B]";
								}
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									disabled: quizPicked !== null,
									onClick: () => handleQuizAnswer(idx),
									className: `w-full rounded-xl border px-3 py-2 text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:cursor-default text-start ${cls}`,
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: opt }),
										quizPicked !== null && isCorrect && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-4 w-4 shrink-0" }),
										quizPicked !== null && isPicked && !isCorrect && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleX, { className: "h-4 w-4 shrink-0" })
									]
								}, opt);
							})
						})
					]
				})
			})
		]
	});
}
export { OfflineAiGames };
