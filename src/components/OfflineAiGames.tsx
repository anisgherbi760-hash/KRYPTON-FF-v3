import {
  ArrowLeft,
  Brain,
  CheckCircle2,
  ChevronRight,
  Gamepad2,
  Hand,
  Hash,
  RotateCcw,
  Trash2,
  Trophy,
  XCircle,
  Zap,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { SupportedLanguage } from '../lib/i18n.ts';
import type { OfflineGameId } from '../lib/offlineAiEngine.ts';

interface OfflineAiGamesProps {
  lang: SupportedLanguage;
  initialGame?: OfflineGameId | null;
}

const STATS_KEY = 'krypton_offline_games_stats_v1';

interface GameStats {
  xoWins: number;
  xoDraws: number;
  xoLosses: number;
  rpsWins: number;
  rpsLosses: number;
  rpsDraws: number;
  rpsStreak: number;
  rpsBestStreak: number;
  guessBestAttempts: number | null;
  quizBestScore: number;
}

const DEFAULT_STATS: GameStats = {
  xoWins: 0,
  xoDraws: 0,
  xoLosses: 0,
  rpsWins: 0,
  rpsLosses: 0,
  rpsDraws: 0,
  rpsStreak: 0,
  rpsBestStreak: 0,
  guessBestAttempts: null,
  quizBestScore: 0,
};

function loadStats(): GameStats {
  if (typeof window === 'undefined') return DEFAULT_STATS;
  try {
    const raw = window.localStorage.getItem(STATS_KEY);
    if (!raw) return DEFAULT_STATS;
    return { ...DEFAULT_STATS, ...(JSON.parse(raw) as Partial<GameStats>) };
  } catch {
    return DEFAULT_STATS;
  }
}

function saveStats(next: GameStats): void {
  try {
    window.localStorage.setItem(STATS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

type Cell = 'X' | 'O' | null;

const WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function checkWinnerWithLine(
  board: Cell[]
): { winner: 'X' | 'O' | 'draw'; line: number[] } | null {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a]!, line };
    }
  }
  if (board.every(Boolean)) return { winner: 'draw', line: [] };
  return null;
}

function minimax(board: Cell[], isMaximizing: boolean): number {
  const result = checkWinnerWithLine(board);
  if (result?.winner === 'O') return 10;
  if (result?.winner === 'X') return -10;
  if (result?.winner === 'draw') return 0;

  if (isMaximizing) {
    let best = -Infinity;
    for (let i = 0; i < 9; i++) {
      if (!board[i]) {
        board[i] = 'O';
        best = Math.max(best, minimax(board, false));
        board[i] = null;
      }
    }
    return best;
  }
  let best = Infinity;
  for (let i = 0; i < 9; i++) {
    if (!board[i]) {
      board[i] = 'X';
      best = Math.min(best, minimax(board, true));
      board[i] = null;
    }
  }
  return best;
}

function pickAiMove(board: Cell[], hard: boolean): number {
  const empty = board
    .map((v, i) => (v === null ? i : -1))
    .filter((i) => i >= 0);
  if (empty.length === 0) return -1;
  if (!hard) {
    return empty[Math.floor(Math.random() * empty.length)];
  }
  let bestScore = -Infinity;
  let bestMove = empty[0];
  for (const idx of empty) {
    const copy = [...board];
    copy[idx] = 'O';
    const score = minimax(copy, false);
    if (score > bestScore) {
      bestScore = score;
      bestMove = idx;
    }
  }
  return bestMove;
}

interface QuizQuestion {
  q: Record<SupportedLanguage, string>;
  options: Record<SupportedLanguage, string[]>;
  correct: number;
}

const QUIZ_QUESTIONS: QuizQuestion[] = [
  {
    q: {
      ar: 'ما اسم الكلمة التي تظهر عند الفوز في لعبة Free Fire؟',
      en: 'What word appears when you win a Free Fire match?',
      fr: 'Quel mot apparaît quand tu gagnes une partie Free Fire ?',
    },
    options: {
      ar: ['Victory', 'Booyah!', 'Champion', 'Winner Dinner'],
      en: ['Victory', 'Booyah!', 'Champion', 'Winner Dinner'],
      fr: ['Victory', 'Booyah!', 'Champion', 'Winner Dinner'],
    },
    correct: 1,
  },
  {
    q: {
      ar: 'أي سلاح شوتغان مشهور جداً بطلقتين سريعتين في Free Fire؟',
      en: 'Which double-barrel shotgun is iconic in Free Fire?',
      fr: 'Quel fusil à pompe à 2 coups est culte dans Free Fire ?',
    },
    options: {
      ar: ['M1887', 'MP5', 'AK47', 'Famas'],
      en: ['M1887', 'MP5', 'AK47', 'Famas'],
      fr: ['M1887', 'MP5', 'AK47', 'Famas'],
    },
    correct: 0,
  },
  {
    q: {
      ar: 'ما هي الخريطة الأولى والأكثر شهرة في PUBG Mobile؟',
      en: 'Which is the classic first map of PUBG Mobile?',
      fr: 'Quelle est la première carte classique de PUBG Mobile ?',
    },
    options: {
      ar: ['Bermuda', 'Erangel', 'Purgatory', 'Alpine'],
      en: ['Bermuda', 'Erangel', 'Purgatory', 'Alpine'],
      fr: ['Bermuda', 'Erangel', 'Purgatory', 'Alpine'],
    },
    correct: 1,
  },
  {
    q: {
      ar: 'ما فائدة الـ Gloo Wall في Free Fire؟',
      en: 'What is a Gloo Wall mainly used for in Free Fire?',
      fr: 'À quoi sert principalement un Gloo Wall dans Free Fire ?',
    },
    options: {
      ar: ['زيادة السرعة', 'حماية فورية وتغطية', 'الطيران', 'إرسال لايكات'],
      en: ['Extra speed', 'Instant cover', 'Flying', 'Sending likes'],
      fr: ['Vitesse bonus', 'Protection immédiate', 'Voler', 'Envoyer des likes'],
    },
    correct: 1,
  },
  {
    q: {
      ar: 'أي بندقية قنص شهيرة في PUBG Mobile تأتي غالباً من الإير دروب؟',
      en: 'Which iconic sniper rifle in PUBG Mobile is found in Air Drops?',
      fr: 'Quel sniper mythique de PUBG Mobile vient des largages ?',
    },
    options: {
      ar: ['AWM', 'UMP45', 'Vector', 'PP-19'],
      en: ['AWM', 'UMP45', 'Vector', 'PP-19'],
      fr: ['AWM', 'UMP45', 'Vector', 'PP-19'],
    },
    correct: 0,
  },
  {
    q: {
      ar: 'ما الجملة الشهيرة عند الفوز في PUBG Mobile؟',
      en: 'What is the famous win phrase in PUBG Mobile?',
      fr: 'Quelle phrase célèbre s’affiche quand tu gagnes sur PUBG ?',
    },
    options: {
      ar: ['Booyah!', 'Winner Winner Chicken Dinner', 'Ace Complete', 'EZ GG'],
      en: ['Booyah!', 'Winner Winner Chicken Dinner', 'Ace Complete', 'EZ GG'],
      fr: ['Booyah!', 'Winner Winner Chicken Dinner', 'Ace Complete', 'EZ GG'],
    },
    correct: 1,
  },
  {
    q: {
      ar: 'ما هي الخريطة الكلاسيكية الأشهر في Free Fire؟',
      en: 'What is the most classic map in Free Fire?',
      fr: 'Quelle est la carte la plus classique de Free Fire ?',
    },
    options: {
      ar: ['Livik', 'Bermuda', 'Sanhok', 'Miramar'],
      en: ['Livik', 'Bermuda', 'Sanhok', 'Miramar'],
      fr: ['Livik', 'Bermuda', 'Sanhok', 'Miramar'],
    },
    correct: 1,
  },
  {
    q: {
      ar: 'ما هي الخوذة التي توفر أعلى حماية في PUBG Mobile؟',
      en: 'Which helmet level provides the highest protection in PUBG Mobile?',
      fr: 'Quel casque offre la meilleure protection sur PUBG Mobile ?',
    },
    options: {
      ar: ['المستوى 1', 'المستوى 2', 'المستوى 3', 'المستوى 0'],
      en: ['Level 1', 'Level 2', 'Level 3', 'Level 0'],
      fr: ['Niveau 1', 'Niveau 2', 'Niveau 3', 'Niveau 0'],
    },
    correct: 2,
  },
  {
    q: {
      ar: 'ما هو السلاح الرشاش الشهير بإطلاق نار سريع جداً في Free Fire؟',
      en: 'Which SMG is famous for its ultra-fast fire rate in Free Fire?',
      fr: 'Quel pistolet-mitrailleur est connu pour sa cadence folle sur Free Fire ?',
    },
    options: {
      ar: ['MP40', 'SKS', 'Kar98k', 'M14'],
      en: ['MP40', 'SKS', 'Kar98k', 'M14'],
      fr: ['MP40', 'SKS', 'Kar98k', 'M14'],
    },
    correct: 0,
  },
  {
    q: {
      ar: 'أي ميزة في الهاتف تساعد كثيراً في التحكم بارتداد السلاح بـ PUBG؟',
      en: 'Which phone feature helps control recoil smoothly in PUBG?',
      fr: 'Quelle option aide énormément à contrôler le recul sur PUBG ?',
    },
    options: {
      ar: ['الجيروسكوب (Gyroscope)', 'وضع الطيران', 'البلوتوث', 'السطوع التلقائي'],
      en: ['Gyroscope', 'Airplane mode', 'Bluetooth', 'Auto-brightness'],
      fr: ['Gyroscope', 'Mode avion', 'Bluetooth', 'Luminosité auto'],
    },
    correct: 0,
  },
];

type RpsMove = 'rock' | 'paper' | 'scissors';

const RPS_META: Record<
  RpsMove,
  { emoji: string; labels: Record<SupportedLanguage, string> }
> = {
  rock: { emoji: '✊', labels: { ar: 'حجر', en: 'Rock', fr: 'Pierre' } },
  paper: { emoji: '✋', labels: { ar: 'ورقة', en: 'Paper', fr: 'Feuille' } },
  scissors: { emoji: '✌️', labels: { ar: 'مقص', en: 'Scissors', fr: 'Ciseaux' } },
};

interface GuessEntry {
  value: number;
  distance: 'hot' | 'warm' | 'cold' | 'win';
  dir: 'high' | 'low' | 'exact';
}

export function OfflineAiGames({ lang, initialGame }: OfflineAiGamesProps) {
  const isAr = lang === 'ar';
  const isFr = lang === 'fr';
  const [selected, setSelected] = useState<OfflineGameId | null>(
    initialGame ?? null
  );
  const [stats, setStats] = useState<GameStats>(loadStats);
  const [confirmResetStats, setConfirmResetStats] = useState(false);

  useEffect(() => {
    if (initialGame) setSelected(initialGame);
  }, [initialGame]);

  const updateStats = (updater: (prev: GameStats) => GameStats) => {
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

  // --- Game 1: XO (Tic-Tac-Toe) ---
  const [xoBoard, setXoBoard] = useState<Cell[]>(Array(9).fill(null));
  const [xoHard, setXoHard] = useState(true);
  const [xoStatus, setXoStatus] = useState<'playing' | 'X' | 'O' | 'draw'>(
    'playing'
  );
  const [xoWinLine, setXoWinLine] = useState<number[]>([]);
  const [xoAiThinking, setXoAiThinking] = useState(false);
  const xoTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (xoTimerRef.current !== null) {
        window.clearTimeout(xoTimerRef.current);
      }
    };
  }, []);

  const resetXo = () => {
    if (xoTimerRef.current !== null) {
      window.clearTimeout(xoTimerRef.current);
      xoTimerRef.current = null;
    }
    setXoBoard(Array(9).fill(null));
    setXoStatus('playing');
    setXoWinLine([]);
    setXoAiThinking(false);
  };

  const handleXoMove = (idx: number) => {
    if (xoStatus !== 'playing' || xoBoard[idx] || xoAiThinking) return;
    const afterPlayer = [...xoBoard];
    afterPlayer[idx] = 'X';
    setXoBoard(afterPlayer);

    const r1 = checkWinnerWithLine(afterPlayer);
    if (r1) {
      setXoStatus(r1.winner);
      setXoWinLine(r1.line);
      if (r1.winner === 'X') updateStats((s) => ({ ...s, xoWins: s.xoWins + 1 }));
      else if (r1.winner === 'draw')
        updateStats((s) => ({ ...s, xoDraws: s.xoDraws + 1 }));
      return;
    }

    setXoAiThinking(true);
    xoTimerRef.current = window.setTimeout(() => {
      xoTimerRef.current = null;
      const aiIdx = pickAiMove(afterPlayer, xoHard);
      const next = [...afterPlayer];
      if (aiIdx >= 0) next[aiIdx] = 'O';
      setXoBoard(next);
      setXoAiThinking(false);

      const r2 = checkWinnerWithLine(next);
      if (r2) {
        setXoStatus(r2.winner);
        setXoWinLine(r2.line);
        if (r2.winner === 'O')
          updateStats((s) => ({ ...s, xoLosses: s.xoLosses + 1 }));
        else if (r2.winner === 'draw')
          updateStats((s) => ({ ...s, xoDraws: s.xoDraws + 1 }));
      }
    }, 220);
  };

  // --- Game 2: Rock-Paper-Scissors ---
  const [rpsResult, setRpsResult] = useState<{
    player: RpsMove;
    ai: RpsMove;
    outcome: 'win' | 'lose' | 'draw';
    roundId: number;
  } | null>(null);

  const playRps = (player: RpsMove) => {
    const moves: RpsMove[] = ['rock', 'paper', 'scissors'];
    const ai = moves[Math.floor(Math.random() * 3)];
    let outcome: 'win' | 'lose' | 'draw' = 'draw';
    if (player !== ai) {
      outcome =
        (player === 'rock' && ai === 'scissors') ||
        (player === 'paper' && ai === 'rock') ||
        (player === 'scissors' && ai === 'paper')
          ? 'win'
          : 'lose';
    }
    setRpsResult({ player, ai, outcome, roundId: Date.now() });
    updateStats((s) => {
      if (outcome === 'win') {
        const streak = s.rpsStreak + 1;
        return {
          ...s,
          rpsWins: s.rpsWins + 1,
          rpsStreak: streak,
          rpsBestStreak: Math.max(s.rpsBestStreak, streak),
        };
      }
      if (outcome === 'lose') {
        return { ...s, rpsLosses: s.rpsLosses + 1, rpsStreak: 0 };
      }
      return { ...s, rpsDraws: s.rpsDraws + 1 };
    });
  };

  // --- Game 3: Guess the Number ---
  const [secretNum, setSecretNum] = useState(
    () => Math.floor(Math.random() * 100) + 1
  );
  const [guessInput, setGuessInput] = useState('');
  const [guessAttempts, setGuessAttempts] = useState(0);
  const [guessWon, setGuessWon] = useState(false);
  const [guessHint, setGuessHint] = useState<string>('');
  const [lowBound, setLowBound] = useState(1);
  const [highBound, setHighBound] = useState(100);
  const [guessHistory, setGuessHistory] = useState<GuessEntry[]>([]);

  const resetGuess = () => {
    setSecretNum(Math.floor(Math.random() * 100) + 1);
    setGuessInput('');
    setGuessAttempts(0);
    setGuessWon(false);
    setGuessHint('');
    setLowBound(1);
    setHighBound(100);
    setGuessHistory([]);
  };

  const submitGuess = (e: React.FormEvent) => {
    e.preventDefault();
    if (guessWon) return;
    const n = Number.parseInt(guessInput, 10);
    if (!Number.isFinite(n) || n < 1 || n > 100) {
      setGuessHint(
        isAr
          ? 'أدخل رقماً صحيحاً بين 1 و100'
          : isFr
          ? 'Entrez un nombre entre 1 et 100'
          : 'Enter a number between 1 and 100'
      );
      return;
    }
    const attempts = guessAttempts + 1;
    setGuessAttempts(attempts);
    setGuessInput('');
    if (n === secretNum) {
      setGuessWon(true);
      setLowBound(n);
      setHighBound(n);
      setGuessHistory((h) => [
        { value: n, distance: 'win', dir: 'exact' },
        ...h.slice(0, 5),
      ]);
      setGuessHint(
        isAr
          ? `أحسنت! الرقم السري هو ${secretNum} (${attempts} محاولة)`
          : isFr
          ? `Bravo ! Nombre trouvé : ${secretNum} (${attempts} essais)`
          : `Nailed it! Secret number was ${secretNum} (${attempts} tries)`
      );
      updateStats((s) => ({
        ...s,
        guessBestAttempts:
          s.guessBestAttempts === null
            ? attempts
            : Math.min(s.guessBestAttempts, attempts),
      }));
      return;
    }
    const diff = Math.abs(n - secretNum);
    const higher = n < secretNum;
    if (higher) setLowBound((b) => Math.max(b, Math.min(100, n + 1)));
    else setHighBound((b) => Math.min(b, Math.max(1, n - 1)));

    const distance: GuessEntry['distance'] =
      diff <= 5 ? 'hot' : diff <= 15 ? 'warm' : 'cold';
    setGuessHistory((h) => [
      { value: n, distance, dir: higher ? 'low' : 'high' },
      ...h.slice(0, 5),
    ]);

    if (distance === 'hot') {
      setGuessHint(
        isAr
          ? `قريب جداً! جرّب رقماً ${higher ? 'أكبر قليلاً' : 'أصغر قليلاً'}`
          : isFr
          ? `Très proche ! Un peu plus ${higher ? 'grand' : 'petit'}`
          : `Super close! Slightly ${higher ? 'higher' : 'lower'}`
      );
    } else if (distance === 'warm') {
      setGuessHint(
        isAr
          ? `قريب! الرقم السري ${higher ? 'أكبر' : 'أصغر'} من ${n}`
          : isFr
          ? `Proche ! Plus ${higher ? 'grand' : 'petit'} que ${n}`
          : `Warm! Secret number is ${higher ? 'higher' : 'lower'} than ${n}`
      );
    } else {
      setGuessHint(
        isAr
          ? `بعيد! الرقم السري ${higher ? 'أكبر بكثير' : 'أصغر بكثير'} من ${n}`
          : isFr
          ? `Loin ! Beaucoup plus ${higher ? 'grand' : 'petit'} que ${n}`
          : `Cold! Way ${higher ? 'higher' : 'lower'} than ${n}`
      );
    }
  };

  // --- Game 4: Quiz ---
  const [quizDeck, setQuizDeck] = useState<QuizQuestion[]>(() =>
    [...QUIZ_QUESTIONS].sort(() => Math.random() - 0.5).slice(0, 5)
  );
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizScore, setQuizScore] = useState(0);
  const [quizPicked, setQuizPicked] = useState<number | null>(null);
  const [quizDone, setQuizDone] = useState(false);
  const quizTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (quizTimerRef.current !== null) {
        window.clearTimeout(quizTimerRef.current);
      }
    };
  }, []);

  const resetQuiz = () => {
    if (quizTimerRef.current !== null) {
      window.clearTimeout(quizTimerRef.current);
      quizTimerRef.current = null;
    }
    setQuizDeck([...QUIZ_QUESTIONS].sort(() => Math.random() - 0.5).slice(0, 5));
    setQuizIdx(0);
    setQuizScore(0);
    setQuizPicked(null);
    setQuizDone(false);
  };

  const handleQuizAnswer = (optIdx: number) => {
    if (quizPicked !== null || quizDone) return;
    setQuizPicked(optIdx);
    const currentQ = quizDeck[quizIdx];
    const nextScore = optIdx === currentQ.correct ? quizScore + 1 : quizScore;
    if (optIdx === currentQ.correct) {
      setQuizScore(nextScore);
    }
    quizTimerRef.current = window.setTimeout(() => {
      quizTimerRef.current = null;
      if (quizIdx + 1 >= quizDeck.length) {
        setQuizDone(true);
        updateStats((s) => ({
          ...s,
          quizBestScore: Math.max(s.quizBestScore, nextScore),
        }));
      } else {
        setQuizIdx((i) => i + 1);
        setQuizPicked(null);
      }
    }, 700);
  };

  const hasAnyStats =
    stats.xoWins > 0 ||
    stats.xoDraws > 0 ||
    stats.xoLosses > 0 ||
    stats.rpsWins > 0 ||
    stats.rpsBestStreak > 0 ||
    stats.guessBestAttempts !== null ||
    stats.quizBestScore > 0;

  if (!selected) {
    const cards: {
      id: OfflineGameId;
      icon: React.ReactNode;
      accent: string;
      title: string;
      desc: string;
      metric: string;
    }[] = [
      {
        id: 'tictactoe',
        icon: <Gamepad2 className="h-4 w-4 text-[#00E5FF]" />,
        accent: 'border-[#00E5FF]/25 bg-[#00E5FF]/10',
        title: isAr ? 'XO ضد الذكاء' : isFr ? 'Morpion vs IA' : 'XO vs AI',
        desc: isAr
          ? 'مستوى سهل أو ذكاء اصطناعي متقدم'
          : isFr
          ? 'Mode facile ou IA Minimax'
          : 'Easy or Smart Minimax AI',
        metric: `${stats.xoWins}W · ${stats.xoDraws}D`,
      },
      {
        id: 'rps',
        icon: <Hand className="h-4 w-4 text-[#00FF87]" />,
        accent: 'border-[#00FF87]/25 bg-[#00FF87]/10',
        title: isAr
          ? 'حجر ورقة مقص'
          : isFr
          ? 'Pierre-Feuille-Ciseaux'
          : 'Rock Paper Scissors',
        desc: isAr
          ? 'جولات سريعة مع تتبع سلسلة الفوز'
          : isFr
          ? 'Manches rapides & série de victoires'
          : 'Quick rounds with win streaks',
        metric: isAr
          ? `أفضل: ${stats.rpsBestStreak}`
          : `Best: ${stats.rpsBestStreak}`,
      },
      {
        id: 'guess',
        icon: <Hash className="h-4 w-4 text-[#C084FC]" />,
        accent: 'border-[#C084FC]/25 bg-[#9333EA]/15',
        title: isAr
          ? 'خمّن الرقم'
          : isFr
          ? 'Deviner le nombre'
          : 'Guess the Number',
        desc: isAr
          ? 'تحديد النطاق وتلميحات حرارية فورية'
          : isFr
          ? 'Plage dynamique & indices'
          : 'Dynamic range & smart hints',
        metric:
          stats.guessBestAttempts !== null
            ? isAr
              ? `${stats.guessBestAttempts} محاولة`
              : `${stats.guessBestAttempts} tries`
            : '1–100',
      },
      {
        id: 'quiz',
        icon: <Brain className="h-4 w-4 text-amber-300" />,
        accent: 'border-amber-400/25 bg-amber-500/10',
        title: isAr
          ? 'كويز الألعاب'
          : isFr
          ? 'Quiz FF & PUBG'
          : 'Gaming Quiz',
        desc: isAr
          ? 'تحدّي 5 أسئلة حول Free Fire وPUBG'
          : isFr
          ? 'Défi 5 questions FF & PUBG'
          : '5-question Free Fire & PUBG challenge',
        metric: `${stats.quizBestScore}/5`,
      },
    ];

    return (
      <div className="p-3.5 space-y-3 overflow-y-auto flex-1 min-h-[280px]">
        <div className="rounded-xl border border-white/10 bg-[#0C1122] p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#E2E8F0]">
              <Trophy className="h-3.5 w-3.5 text-amber-300 shrink-0" />
              <span>
                {isAr
                  ? 'سجلّك المحلي'
                  : isFr
                  ? 'Records locaux'
                  : 'Local Records'}
              </span>
            </div>
            {hasAnyStats && (
              <button
                type="button"
                onClick={() =>
                  confirmResetStats
                    ? resetAllStats()
                    : setConfirmResetStats(true)
                }
                onBlur={() => setConfirmResetStats(false)}
                className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
                  confirmResetStats
                    ? 'bg-red-500/20 text-red-200 border border-red-400/40'
                    : 'text-[#64748B] hover:text-[#CBD5E1]'
                }`}
              >
                <Trash2 className="h-2.5 w-2.5" />
                <span>
                  {confirmResetStats
                    ? isAr
                      ? 'تأكيد المسح'
                      : isFr
                      ? 'Confirmer'
                      : 'Confirm'
                    : isAr
                    ? 'تصفير'
                    : isFr
                    ? 'Réinitialiser'
                    : 'Reset'}
                </span>
              </button>
            )}
          </div>
          <div className="grid grid-cols-4 gap-1.5 text-center">
            {[
              {
                label: 'XO',
                val: `${stats.xoWins}`,
                color: 'text-[#00E5FF]',
              },
              {
                label: isAr ? 'سلسلة' : isFr ? 'Série' : 'Streak',
                val: `${stats.rpsBestStreak}`,
                color: 'text-[#00FF87]',
              },
              {
                label: isAr ? 'تخمين' : isFr ? 'Essais' : 'Guess',
                val:
                  stats.guessBestAttempts !== null
                    ? `${stats.guessBestAttempts}`
                    : '—',
                color: 'text-[#C084FC]',
              },
              {
                label: isAr ? 'كويز' : 'Quiz',
                val: `${stats.quizBestScore}/5`,
                color: 'text-amber-300',
              },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-lg border border-white/5 bg-[#080B16] py-1.5 px-1"
              >
                <div
                  className={`text-xs font-mono-tabular font-extrabold ${item.color}`}
                >
                  {item.val}
                </div>
                <div className="text-[9px] text-[#64748B] truncate">
                  {item.label}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2">
          {cards.map((card) => (
            <button
              key={card.id}
              type="button"
              onClick={() => setSelected(card.id)}
              className="group w-full rounded-xl border border-white/10 bg-[#0E1326] p-3 flex items-center justify-between gap-2.5 hover:border-[#00E5FF]/45 hover:bg-[#121933] transition-all cursor-pointer text-start"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-lg border shrink-0 ${card.accent}`}
                >
                  {card.icon}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#F8FAFC] truncate">
                    {card.title}
                  </div>
                  <div className="text-[10.5px] text-[#94A3B8] truncate">
                    {card.desc}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-[10px] font-mono-tabular font-semibold text-[#CBD5E1] bg-white/5 border border-white/10 px-2 py-0.5 rounded-md">
                  {card.metric}
                </span>
                <ChevronRight
                  className={`h-3.5 w-3.5 text-[#64748B] group-hover:text-[#00E5FF] transition-colors ${
                    isAr ? 'rotate-180' : ''
                  }`}
                />
              </div>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="p-3.5 space-y-3 overflow-y-auto flex-1 min-h-[280px]">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setSelected(null)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0E1326] px-2.5 py-1.5 text-[11px] font-semibold text-[#CBD5E1] hover:border-[#00E5FF]/50 hover:text-white cursor-pointer transition-colors"
        >
          <ArrowLeft className={`h-3.5 w-3.5 ${isAr ? 'rotate-180' : ''}`} />
          <span>
            {isAr ? 'الألعاب' : isFr ? 'Jeux' : 'Games'}
          </span>
        </button>

        {selected === 'tictactoe' && (
          <div className="inline-flex rounded-lg border border-white/10 bg-[#080B16] p-0.5">
            <button
              type="button"
              onClick={() => {
                if (!xoHard) return;
                setXoHard(false);
                resetXo();
              }}
              className={`rounded-md px-2 py-1 text-[10px] font-bold transition-colors cursor-pointer ${
                !xoHard
                  ? 'bg-[#00FF87]/20 text-[#7EFFBE]'
                  : 'text-[#64748B] hover:text-[#CBD5E1]'
              }`}
            >
              {isAr ? 'سهل' : isFr ? 'Facile' : 'Easy'}
            </button>
            <button
              type="button"
              onClick={() => {
                if (xoHard) return;
                setXoHard(true);
                resetXo();
              }}
              className={`rounded-md px-2 py-1 text-[10px] font-bold transition-colors cursor-pointer ${
                xoHard
                  ? 'bg-[#9333EA]/30 text-[#E9D5FF]'
                  : 'text-[#64748B] hover:text-[#CBD5E1]'
              }`}
            >
              {isAr ? 'ذكي' : isFr ? 'IA Pro' : 'Smart'}
            </button>
          </div>
        )}
      </div>

      {selected === 'tictactoe' && (
        <div className="space-y-3">
          <div className="rounded-lg border border-white/10 bg-[#0E1326] py-2 px-3 text-center text-xs font-bold">
            {xoStatus === 'playing' ? (
              <span
                className={
                  xoAiThinking ? 'text-[#00FF87]' : 'text-[#00E5FF]'
                }
              >
                {xoAiThinking
                  ? isAr
                    ? 'دور KRYPTON AI (O)...'
                    : isFr
                    ? 'Tour de KRYPTON AI (O)...'
                    : 'KRYPTON AI (O) thinking...'
                  : isAr
                  ? 'دورك الآن (X)'
                  : isFr
                  ? 'À ton tour (X)'
                  : 'Your turn (X)'}
              </span>
            ) : xoStatus === 'X' ? (
              <span className="text-[#00E5FF]">
                {isAr
                  ? 'فزت على الذكاء الاصطناعي!'
                  : isFr
                  ? 'Victoire contre l’IA !'
                  : 'You beat the AI!'}
              </span>
            ) : xoStatus === 'O' ? (
              <span className="text-amber-300">
                {isAr
                  ? 'فاز KRYPTON AI بهذه الجولة'
                  : isFr
                  ? 'KRYPTON AI remporte la manche'
                  : 'KRYPTON AI wins this round'}
              </span>
            ) : (
              <span className="text-[#CBD5E1]">
                {isAr ? 'تعادل متكافئ!' : isFr ? 'Match nul !' : 'Solid draw!'}
              </span>
            )}
          </div>

          <div
            className="grid grid-cols-3 gap-2 max-w-[234px] mx-auto"
            dir="ltr"
          >
            {xoBoard.map((cell, i) => {
              const isWinCell = xoWinLine.includes(i);
              return (
                <button
                  key={i}
                  type="button"
                  disabled={
                    Boolean(cell) || xoStatus !== 'playing' || xoAiThinking
                  }
                  onClick={() => handleXoMove(i)}
                  className={`h-[70px] rounded-xl border text-2xl font-display font-extrabold flex items-center justify-center transition-all cursor-pointer disabled:cursor-default ${
                    isWinCell
                      ? cell === 'X'
                        ? 'border-[#00E5FF] bg-[#00E5FF]/25 text-[#00E5FF] shadow-[0_0_16px_rgba(0,229,255,0.28)]'
                        : 'border-[#00FF87] bg-[#00FF87]/25 text-[#00FF87] shadow-[0_0_16px_rgba(0,255,135,0.28)]'
                      : cell === 'X'
                      ? 'border-[#00E5FF]/45 bg-[#00E5FF]/10 text-[#00E5FF]'
                      : cell === 'O'
                      ? 'border-[#00FF87]/45 bg-[#00FF87]/10 text-[#00FF87]'
                      : 'border-white/10 bg-[#0E1326] hover:border-[#00E5FF]/40 hover:bg-[#131B36]'
                  }`}
                >
                  {cell}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between text-[11px] text-[#94A3B8] pt-1">
            <span className="font-mono-tabular">
              {isAr
                ? `فوز ${stats.xoWins} · تعادل ${stats.xoDraws} · خسارة ${stats.xoLosses}`
                : `W:${stats.xoWins} · D:${stats.xoDraws} · L:${stats.xoLosses}`}
            </span>
            <button
              type="button"
              onClick={resetXo}
              className="inline-flex items-center gap-1 rounded-lg bg-[#00E5FF]/15 border border-[#00E5FF]/35 px-2.5 py-1 text-[11px] font-bold text-[#8FF2FF] hover:bg-[#00E5FF]/25 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              <span>{isAr ? 'جولة جديدة' : isFr ? 'Rejouer' : 'New round'}</span>
            </button>
          </div>
        </div>
      )}

      {selected === 'rps' && (
        <div className="space-y-3.5">
          <div className="grid grid-cols-3 gap-1.5 text-center">
            <div className="rounded-lg border border-[#00FF87]/20 bg-[#0E1326] py-1.5">
              <div className="text-xs font-mono-tabular font-bold text-[#00FF87]">
                {stats.rpsWins}
              </div>
              <div className="text-[9px] text-[#64748B]">
                {isAr ? 'فوز' : isFr ? 'Victoires' : 'Wins'}
              </div>
            </div>
            <div className="rounded-lg border border-white/10 bg-[#0E1326] py-1.5">
              <div className="text-xs font-mono-tabular font-bold text-[#CBD5E1]">
                {stats.rpsStreak}
              </div>
              <div className="text-[9px] text-[#64748B]">
                {isAr ? 'السلسلة' : isFr ? 'Série' : 'Streak'}
              </div>
            </div>
            <div className="rounded-lg border border-amber-400/20 bg-[#0E1326] py-1.5">
              <div className="text-xs font-mono-tabular font-bold text-amber-300">
                {stats.rpsBestStreak}
              </div>
              <div className="text-[9px] text-[#64748B]">
                {isAr ? 'الأفضل' : isFr ? 'Record' : 'Best'}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(['rock', 'paper', 'scissors'] as RpsMove[]).map((move) => {
              const isPicked = rpsResult?.player === move;
              return (
                <button
                  key={move}
                  type="button"
                  onClick={() => playRps(move)}
                  className={`rounded-xl border p-3 transition-all cursor-pointer flex flex-col items-center gap-1.5 ${
                    isPicked
                      ? 'border-[#00E5FF]/60 bg-[#00E5FF]/12'
                      : 'border-white/10 bg-[#0E1326] hover:border-[#00FF87]/55 hover:bg-[#00FF87]/10'
                  }`}
                >
                  <span className="text-2xl">{RPS_META[move].emoji}</span>
                  <span className="text-[11px] font-bold text-[#F8FAFC]">
                    {RPS_META[move].labels[lang]}
                  </span>
                </button>
              );
            })}
          </div>

          {rpsResult ? (
            <div
              key={rpsResult.roundId}
              className={`rounded-xl border p-3.5 text-center space-y-2 ${
                rpsResult.outcome === 'win'
                  ? 'border-[#00FF87]/40 bg-[#00FF87]/10 text-[#7EFFBE]'
                  : rpsResult.outcome === 'lose'
                  ? 'border-red-400/35 bg-red-500/10 text-red-200'
                  : 'border-[#00E5FF]/35 bg-[#00E5FF]/10 text-[#8FF2FF]'
              }`}
            >
              <div className="flex items-center justify-center gap-4">
                <div className="text-center">
                  <div className="text-2xl">
                    {RPS_META[rpsResult.player].emoji}
                  </div>
                  <div className="text-[9px] opacity-75">
                    {isAr ? 'أنت' : isFr ? 'Toi' : 'You'}
                  </div>
                </div>
                <Zap className="h-3.5 w-3.5 opacity-60" />
                <div className="text-center">
                  <div className="text-2xl">{RPS_META[rpsResult.ai].emoji}</div>
                  <div className="text-[9px] opacity-75">AI</div>
                </div>
              </div>
              <div className="text-xs font-bold">
                {rpsResult.outcome === 'win'
                  ? isAr
                    ? 'فوز مستحق!'
                    : isFr
                    ? 'Bien joué, gagné !'
                    : 'Nice win!'
                  : rpsResult.outcome === 'lose'
                  ? isAr
                    ? 'فاز KRYPTON AI هذه الجولة'
                    : isFr
                    ? 'KRYPTON AI gagne'
                    : 'KRYPTON AI takes this round'
                  : isAr
                  ? 'تعادل — أعد الاختيار'
                  : isFr
                  ? 'Égalité — rejoue'
                  : 'Draw — go again'}
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-white/10 py-5 text-center text-[11px] text-[#64748B]">
              {isAr
                ? 'اختر حركتك لبدء الجولة ضد KRYPTON AI'
                : isFr
                ? 'Choisis ton coup pour lancer la manche'
                : 'Pick a move to start the round'}
            </div>
          )}
        </div>
      )}

      {selected === 'guess' && (
        <div className="space-y-3">
          <div className="rounded-xl border border-white/10 bg-[#0E1326] p-3 space-y-2.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold text-[#F8FAFC]">
                {isAr
                  ? 'النطاق الحالي'
                  : isFr
                  ? 'Plage active'
                  : 'Active range'}
              </span>
              <span className="font-mono-tabular text-[#94A3B8]">
                {isAr ? `المحاولات: ${guessAttempts}` : `Tries: ${guessAttempts}`}
              </span>
            </div>
            <div className="space-y-1">
              <div className="relative h-2 rounded-full bg-[#080B16] overflow-hidden border border-white/10">
                <div
                  className="absolute top-0 bottom-0 rounded-full bg-gradient-to-r from-[#00E5FF] to-[#C084FC] transition-all duration-300"
                  style={{
                    left: `${((lowBound - 1) / 99) * 100}%`,
                    width: `${Math.max(4, ((highBound - lowBound + 1) / 100) * 100)}%`,
                  }}
                />
              </div>
              <div
                className="flex justify-between text-[10px] font-mono-tabular text-[#8FF2FF]"
                dir="ltr"
              >
                <span>{lowBound}</span>
                <span>{highBound}</span>
              </div>
            </div>
          </div>

          <form onSubmit={submitGuess} className="flex gap-2">
            <input
              type="number"
              min={1}
              max={100}
              value={guessInput}
              onChange={(e) => setGuessInput(e.target.value)}
              disabled={guessWon}
              placeholder={`${lowBound} – ${highBound}`}
              className="flex-1 rounded-xl border border-white/15 bg-[#080B16] px-3 py-2 text-sm text-center font-mono-tabular text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none"
            />
            <button
              type="submit"
              disabled={guessWon}
              className="rounded-xl bg-[#00E5FF] px-4 py-2 text-xs font-bold text-[#080B16] hover:bg-[#38EEFF] disabled:opacity-50 cursor-pointer transition-colors"
            >
              {isAr ? 'جرّب' : isFr ? 'Tester' : 'Guess'}
            </button>
          </form>

          {guessHint && (
            <div
              className={`rounded-xl border p-2.5 text-xs text-center font-semibold ${
                guessWon
                  ? 'border-[#00FF87]/40 bg-[#00FF87]/10 text-[#7EFFBE]'
                  : 'border-[#C084FC]/35 bg-[#9333EA]/15 text-[#E9D5FF]'
              }`}
            >
              {guessHint}
            </div>
          )}

          {guessHistory.length > 0 && (
            <div className="flex flex-wrap gap-1.5" dir="ltr">
              {guessHistory.map((item, idx) => (
                <span
                  key={`${item.value}-${idx}`}
                  className={`rounded-md border px-2 py-0.5 text-[10px] font-mono-tabular font-bold ${
                    item.distance === 'win'
                      ? 'border-[#00FF87]/50 bg-[#00FF87]/15 text-[#7EFFBE]'
                      : item.distance === 'hot'
                      ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                      : item.distance === 'warm'
                      ? 'border-[#C084FC]/40 bg-[#9333EA]/15 text-[#E9D5FF]'
                      : 'border-white/10 bg-[#0E1326] text-[#94A3B8]'
                  }`}
                >
                  {item.value}{' '}
                  {item.dir === 'exact' ? '✓' : item.dir === 'low' ? '↑' : '↓'}
                </span>
              ))}
            </div>
          )}

          {guessWon && (
            <button
              type="button"
              onClick={resetGuess}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#00FF87]/40 bg-[#00FF87]/15 py-2 text-xs font-bold text-[#7EFFBE] hover:bg-[#00FF87]/25 cursor-pointer transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>
                {isAr
                  ? 'جولة برقم جديد'
                  : isFr
                  ? 'Nouveau nombre'
                  : 'New secret number'}
              </span>
            </button>
          )}
        </div>
      )}

      {selected === 'quiz' && (
        <div className="space-y-3">
          {quizDone ? (
            <div className="rounded-xl border border-[#00FF87]/35 bg-[#00FF87]/10 p-5 text-center space-y-3">
              <Trophy className="h-8 w-8 text-amber-300 mx-auto" />
              <div className="space-y-0.5">
                <div className="text-sm font-bold text-[#F8FAFC]">
                  {quizScore >= 5
                    ? isAr
                      ? 'أسطورة الألعاب!'
                      : isFr
                      ? 'Légende du gaming !'
                      : 'Gaming Legend!'
                    : quizScore >= 4
                    ? isAr
                      ? 'أداء ممتاز!'
                      : isFr
                      ? 'Excellent score !'
                      : 'Awesome score!'
                    : quizScore >= 2
                    ? isAr
                      ? 'نتيجة جيدة!'
                      : isFr
                      ? 'Bon score !'
                      : 'Good run!'
                    : isAr
                    ? 'جرّب جولة أخرى'
                    : isFr
                    ? 'Essaie encore'
                    : 'Give it another try'}
                </div>
                <div className="text-xs font-mono-tabular text-[#7EFFBE]">
                  {quizScore} / {quizDeck.length}
                </div>
              </div>
              <div className="text-[11px] text-[#94A3B8]">
                {isAr
                  ? `أفضل نتيجة محفوظة: ${stats.quizBestScore}/5`
                  : `Best saved score: ${stats.quizBestScore}/5`}
              </div>
              <button
                type="button"
                onClick={resetQuiz}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#00E5FF] px-4 py-2 text-xs font-bold text-[#080B16] hover:bg-[#38EEFF] cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{isAr ? 'تحدّي جديد' : isFr ? 'Rejouer' : 'Play again'}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-[#94A3B8] font-mono-tabular">
                  <span>
                    {isAr
                      ? `السؤال ${quizIdx + 1} من ${quizDeck.length}`
                      : `Q ${quizIdx + 1}/${quizDeck.length}`}
                  </span>
                  <span className="text-[#00FF87] font-bold">
                    {isAr ? `النقاط: ${quizScore}` : `Score: ${quizScore}`}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#00E5FF] to-[#00FF87] transition-all duration-300"
                    style={{
                      width: `${((quizIdx + (quizPicked !== null ? 1 : 0)) / quizDeck.length) * 100}%`,
                    }}
                  />
                </div>
              </div>

              <div className="rounded-xl border border-white/15 bg-[#0E1326] p-3 text-xs font-bold text-[#F8FAFC] leading-relaxed">
                {quizDeck[quizIdx].q[lang]}
              </div>

              <div className="space-y-1.5">
                {quizDeck[quizIdx].options[lang].map((opt, idx) => {
                  const isCorrect = idx === quizDeck[quizIdx].correct;
                  const isPicked = quizPicked === idx;
                  let cls =
                    'border-white/10 bg-[#0E1326] text-[#E2E8F0] hover:border-[#00E5FF]/50 hover:bg-[#121A33]';
                  if (quizPicked !== null) {
                    if (isCorrect)
                      cls =
                        'border-[#00FF87]/60 bg-[#00FF87]/15 text-[#7EFFBE]';
                    else if (isPicked)
                      cls = 'border-red-400/60 bg-red-500/15 text-red-200';
                    else cls = 'border-white/5 bg-[#0E1326]/50 text-[#64748B]';
                  }
                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={quizPicked !== null}
                      onClick={() => handleQuizAnswer(idx)}
                      className={`w-full rounded-xl border px-3 py-2 text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:cursor-default text-start ${cls}`}
                    >
                      <span>{opt}</span>
                      {quizPicked !== null && isCorrect && (
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                      )}
                      {quizPicked !== null && isPicked && !isCorrect && (
                        <XCircle className="h-4 w-4 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
