const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/OfflineAiGames-DwSPgxDk.js","assets/rolldown-runtime-nwr4M8im.js","assets/vendor-icons-BDpXabJv.js","assets/vendor-react-D7WaWjj5.js"])))=>i.map(i=>d[i]);
import { r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import { Bt as Cpu, D as Sparkles, Dt as Gamepad2, I as Send, It as Database, _n as require_react, a as Wrench, et as MessageSquare, i as X, j as ShieldCheck, lt as LoaderCircle, qt as CircleCheck, s as WifiOff, y as Trash2 } from "./vendor-icons-BDpXabJv.js";
import { A as apiUrl, D as markServerOnline, E as getServiceUnavailableMessage, M as getAuthHeaders, O as probeServerReachability, P as readJsonSafe, k as useServerConnectivity, t as __vitePreload, w as useI18n } from "./index-Dlnp3fb6.js";
import { t as require_jsx_runtime } from "./vendor-react-D7WaWjj5.js";
// src/lib/offlineAiEngine.ts
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var JOKES = {
	ar: [
		"واحد نوب في فري فاير طاح من الطيارة وحلف ما يطلع غير يدي بويا... ربح 0 كيل و10 دقائق يجري من الزون 😂",
		"قالك علاش اللاعب المحترف يحب القهوة؟ باش ما يرقدش كي ينتظر الزون الأخير مع 3 سنايبر حوله! ☕🎯",
		"واحد لقى دروب فيها AWM في ببجي... وكي جا يديها قتلو بومبيتا من سكول وهو يضحك 😂",
		"المبرمج كي يدخل سكواد في فري فاير: \"يا جماعة عندي لاغ\"... وفي الحقيقة راه ناسي يشحن السلاح! 😅"
	],
	en: [
		"Why did the Free Fire player bring a ladder to Bermuda? To reach Heroic faster! 😂",
		"Me in PUBG: \"I have a 100% tactical plan.\" Also me: runs straight into the red zone for a pan! 🍳",
		"My squad mate: \"He is literally 1 HP!\" The enemy: tanks 4 shotguns and heals in a gloo wall. 😅",
		"Why do snipers stay calm in the final circle? Because they never miss a shot... at the trees! 🌲🎯"
	],
	fr: [
		"Un joueur Free Fire : « Il a 1 PV ! » L’ennemi : met 3 murs de glace et gagne la manche 😂",
		"Pourquoi le joueur PUBG boit du café ? Pour ne pas s’endormir en campant le dernier cercle ! ☕",
		"Moi : « On fait un rush propre. » Mon squad : saute dans Pochinki sans arme 😅",
		"Le secret du Headshot parfait ? Avoir le Wi-Fi stable... ou jouer avec moi hors-ligne ! 🎯"
	]
};
var RIDDLES = {
	ar: [
		{
			q: "🧠 لغز: حاجة في الألعاب كل ما تستعملها أكثر تصغر وتخلص، بصح تنقذ حياتك في البويا؟",
			a: "الإجابة: الجلو وول (Gloo Wall) أو أدوات العلاج (Medkit)!"
		},
		{
			q: "🧠 لغز: وش هو الشيء اللي يشوفك في الخريطة وما يشوفكش بعينيه، ويجري وراك حتى تخرج منه؟",
			a: "الإجابة: الزون (المنطقة الآمنة)!"
		},
		{
			q: "🧠 لغز: يطير بلا جناحين، وينزل بصندوق فيه مفاجأة يتضاربوا عليه كل اللاعبين؟",
			a: "الإجابة: الإير دروب (Air Drop)!"
		}
	],
	en: [
		{
			q: "🧠 Riddle: It shrinks every minute, hurts if you touch it, and forces everyone to meet at the end. What is it?",
			a: "Answer: The Safe Zone / Blue Zone!"
		},
		{
			q: "🧠 Riddle: It falls from the sky slowly with red or green smoke, and every squad wants it. What is it?",
			a: "Answer: An Air Drop!"
		},
		{
			q: "🧠 Riddle: It gives you instant cover out of nowhere in Free Fire and disappears when broken. What is it?",
			a: "Answer: A Gloo Wall!"
		}
	],
	fr: [
		{
			q: "🧠 Énigme : Elle rétrécit sans arrêt et oblige tous les joueurs à se retrouver au même endroit ?",
			a: "Réponse : La Zone de sécurité (Safe Zone) !"
		},
		{
			q: "🧠 Énigme : Elle tombe du ciel avec de la fumée et fait venir toute la map ?",
			a: "Réponse : Le Largage aérien (Air Drop) !"
		},
		{
			q: "🧠 Énigme : Il te protège en une seconde sur Free Fire mais se casse sous les balles ?",
			a: "Réponse : Le Mur de glace (Gloo Wall) !"
		}
	]
};
function pickRandom(arr) {
	return arr[Math.floor(Math.random() * arr.length)];
}
function normalize(input) {
	return input.toLowerCase().replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/[\u064B-\u065F]/g, "").trim();
}
function getOfflineGreeting(lang) {
	if (lang === "en") return "Welcome to KRYPTON AI (Offline Ready)! Even without internet, you can chat with me for Free Fire & PUBG tips, jokes, riddles, troubleshooting help — or tap \"Offline Games\" to play XO, Rock-Paper-Scissors, Guess the Number, or a Gaming Quiz right against me!";
	if (lang === "fr") return "Bienvenue sur KRYPTON AI (Prêt hors-ligne) ! Même sans connexion, discutez avec moi pour des astuces Free Fire & PUBG, blagues, énigmes et aides — ou ouvrez « Jeux hors-ligne » pour jouer au Morpion, Pierre-Feuille-Ciseaux, Deviner le nombre ou au Quiz !";
	return "مرحباً بك في مساعد KRYPTON AI (يعمل بدون نت)! حتى لو ما عندكش إنترنت، تقدر تهدر معايا، نعاونك بنصائح Free Fire وPUBG، نكت، ألغاز، وتشخيص الأخطاء — ولا افتح تبويب «ألعاب أوفلاين» باش تلعب معايا XO، حجر ورقة مقص، تخمين الرقم، أو كويز الألعاب!";
}
function generateOfflineAiReply(rawMessage, lang, isOfflineNow) {
	const m = normalize(rawMessage);
	const isAr = lang === "ar";
	const isFr = lang === "fr";
	const offlineNote = isOfflineNow ? isAr ? "\n\n📡 ملاحظة: أنت الآن في وضع أوفلاين، لذلك الفحص المباشر، الإعجابات، والشكاوى متوقفة مؤقتاً حتى يعود الإنترنت." : isFr ? "\n\n📡 Note : vous êtes hors-ligne ; les vérifications, Likes et tickets reprendront dès le retour du réseau." : "\n\n📡 Note: You are offline right now, so live checks, likes, and tickets will resume once internet returns." : "";
	const defaultSuggestions = isAr ? [
		"العب معي XO",
		"قولي نكتة 😂",
		"إعدادات هيدشوت Free Fire",
		"أفضل أسلحة PUBG"
	] : isFr ? [
		"Jouer au Morpion",
		"Raconte une blague 😂",
		"Sensibilité Free Fire",
		"Meilleures armes PUBG"
	] : [
		"Play XO with me",
		"Tell me a joke 😂",
		"Free Fire headshot settings",
		"Best PUBG weapons"
	];
	if (/(xo|tic|morpion|اكس|ايكس)/.test(m)) return {
		text: isAr ? "يلّا بينا! فتحت لك لعبة XO ضدي مباشرة — جرب تربحني في المستوى الذكي 😉" : isFr ? "C’est parti ! Je lance le Morpion (XO) contre moi — essaie de me battre en mode Difficile 😉" : "Let’s go! Launching Tic-Tac-Toe (XO) against me — try beating my Hard mode 😉",
		suggestions: defaultSuggestions,
		openGamesTab: "tictactoe"
	};
	if (/(حجر|ورقه|مقص|rps|rock|paper|scissor|pierre|feuille|ciseau)/.test(m)) return {
		text: isAr ? "تحدّي سريع! فتحت لك لعبة حجر ورقة مقص — ورّيني سلسلتك في الفوز 🔥" : isFr ? "Défi rapide ! Voici Pierre-Feuille-Ciseaux — montre-moi ta série de victoires 🔥" : "Quick challenge! Opening Rock-Paper-Scissors — show me your winning streak 🔥",
		suggestions: defaultSuggestions,
		openGamesTab: "rps"
	};
	if (/(خمن|رقم|guess|devin|number|nombre)/.test(m)) return {
		text: isAr ? "خبيت لك رقم بين 1 و100 في دماغي! افتحت لك اللعبة، جرب تعرفو في أقل محاولات 🎯" : isFr ? "J’ai choisi un nombre entre 1 et 100 ! Essaie de le trouver en un minimum d’essais 🎯" : "I picked a number between 1 and 100! Try guessing it in the fewest attempts 🎯",
		suggestions: defaultSuggestions,
		openGamesTab: "guess"
	};
	if (/(كويز|سؤال|مسابقه|تحدي|quiz|trivia)/.test(m)) return {
		text: isAr ? "خلينا نشوف ثقافتك في Free Fire وPUBG! فتحت لك كويز الألعاب أوفلاين 🏆" : isFr ? "Testons tes connaissances Free Fire & PUBG ! Voici le Quiz hors-ligne 🏆" : "Let’s test your Free Fire & PUBG knowledge! Launching the offline Quiz 🏆",
		suggestions: defaultSuggestions,
		openGamesTab: "quiz"
	};
	if (/(العب|لعب|لعبه|ألعاب|العاب|مللت|زهقت|قنطت|ضجر|bored|play|game|jouer|jeu|ennuie)/.test(m)) return {
		text: isAr ? "ما تخافش، راني هنا! نقدر نلعب معاك بدون نت 4 ألعاب ممتعة:\n• ❌⭕ XO ضد الذكاء (سهل / ذكي)\n• ✊✋✌️ حجر ورقة مقص\n• 🔢 خمّن الرقم (1–100)\n• 🏆 كويز Free Fire & PUBG\n\nاضغط على أي لعبة أو افتح تبويب «ألعاب أوفلاين»!" : isFr ? "Je suis là ! On peut jouer hors-ligne à 4 mini-jeux :\n• ❌⭕ Morpion (Facile / Difficile)\n• ✊✋✌️ Pierre-Feuille-Ciseaux\n• 🔢 Deviner le nombre (1–100)\n• 🏆 Quiz Free Fire & PUBG\n\nChoisis un jeu dans l’onglet « Jeux hors-ligne » !" : "I’ve got you covered! We can play 4 fun offline games:\n• ❌⭕ Tic-Tac-Toe (Easy / Smart AI)\n• ✊✋✌️ Rock-Paper-Scissors\n• 🔢 Guess the Number (1–100)\n• 🏆 Free Fire & PUBG Quiz\n\nPick any game in the \"Offline Games\" tab!",
		suggestions: isAr ? [
			"العب معي XO",
			"حجر ورقة مقص",
			"خمّن الرقم",
			"كويز الألعاب"
		] : isFr ? [
			"Jouer au Morpion",
			"Pierre-Feuille-Ciseaux",
			"Deviner le nombre",
			"Quiz jeux"
		] : [
			"Play XO",
			"Rock-Paper-Scissors",
			"Guess the Number",
			"Gaming Quiz"
		],
		openGamesTab: true
	};
	if (/(نكته|ضحك|فكاه|joke|funny|blague|drole|مضحك)/.test(m)) return {
		text: pickRandom(JOKES[lang] || JOKES.ar) + offlineNote,
		suggestions: isAr ? [
			"نكتة أخرى 😂",
			"اعطيني لغز 🧠",
			"العب معي أوفلاين"
		] : isFr ? [
			"Autre blague 😂",
			"Une énigme 🧠",
			"Jouer hors-ligne"
		] : [
			"Another joke 😂",
			"Give me a riddle 🧠",
			"Play offline"
		]
	};
	if (/(لغز|فزوره|الغاز|احجيه|riddle|enigme|devinette)/.test(m)) {
		const r = pickRandom(RIDDLES[lang] || RIDDLES.ar);
		return {
			text: `${r.q}\n\n${r.a}${offlineNote}`,
			suggestions: isAr ? [
				"لغز آخر 🧠",
				"كويز الألعاب 🏆",
				"قولي نكتة 😂"
			] : isFr ? [
				"Autre énigme 🧠",
				"Quiz jeux 🏆",
				"Une blague 😂"
			] : [
				"Another riddle 🧠",
				"Gaming Quiz 🏆",
				"Tell a joke 😂"
			]
		};
	}
	if (/(^| )(سلام|مرحبا|اهلا|صباح|مساء|واش|راك|كيف|حالك|لباس|لاباس|hello|hi|hey|salut|bonjour|bonsoir|ca va|how are you|salam)( |$)/.test(` ${m} `)) return {
		text: (isAr ? "وعليكم السلام ورحمة الله! أنا بخير والحمد لله، جاهز نهدر معاك أوفلاين، نمدلك نصائح Free Fire وPUBG، ولا نلعبو جولة XO أو كويز! واش تحب نديرو؟" : isFr ? "Salut ! Je vais super bien et je suis prêt même hors-ligne : astuces Free Fire / PUBG, blagues, ou une partie de Morpion ! Qu’est-ce qui te tente ?" : "Hey there! I’m doing great and ready to hang out even offline — Free Fire & PUBG tips, jokes, riddles, or a quick match of XO or Quiz! What are we doing?") + offlineNote,
		suggestions: defaultSuggestions
	};
	if (/(شكون نت|من انت|اسمك|who are you|qui es tu|your name|تعرف نفسك)/.test(m)) return {
		text: (isAr ? "أنا KRYPTON AI — المساعد الذكي لمنصة KRYPTON FF! كي يكون النت شغال نربطك بالتحليل المباشر والبيانات الحقيقية، وكي يروح النت نخدم محلياً داخل جهازك باش نجاوبك ونلعب معاك بدون انقطاع!" : isFr ? "Je suis KRYPTON AI, l’assistant de KRYPTON FF ! En ligne j’accède au diagnostic direct, et hors-ligne je continue à discuter et jouer localement sur ton appareil." : "I’m KRYPTON AI, the assistant for KRYPTON FF! Online I connect to live diagnostics, and offline I run right inside your browser so we can chat and play anytime.") + offlineNote,
		suggestions: defaultSuggestions
	};
	if (/(شكرا|يعطيك الصحه|بارك|صحيت|مرسي|thanks|thank you|merci)/.test(m)) return {
		text: isAr ? "بلا مزية خويا/أختي! ديما في الخدمة حتى بلا نت 😄 إذا حبيت تلعب معايا ولا تسقسي على أي حاجة أنا هنا." : isFr ? "Avec plaisir ! Toujours là même hors-ligne 😄 Dis-moi si tu veux jouer ou poser une autre question." : "Anytime! Always here for you even offline 😄 Let me know if you want to play a game or ask anything else.",
		suggestions: defaultSuggestions
	};
	if (/(هيدشوت|حساسيه|sensi|dpi|headshot|اعدادات فري|aim|ايم)/.test(m)) return {
		text: (isAr ? "🎯 نصائح إعدادات هيدشوت متوازنة في Free Fire:\n• عام (General): 95 – 100\n• نقطة حمراء (Red Dot): 85 – 95\n• سكوب 2x: 80 – 90\n• سكوب 4x: 70 – 85\n• زر إطلاق النار: بين 48% و55% ومرفوع بشكل مناسب لإصبعك.\n• درّب السحب الخفيف للأعلى في وضع التدريب 5 دقائق قبل أي رنك!" : isFr ? "🎯 Base de sensibilité Headshot Free Fire :\n• Général : 95 – 100\n• Point rouge : 85 – 95\n• Scope 2x : 80 – 90\n• Scope 4x : 70 – 85\n• Bouton tir : 48 % – 55 %. Entraîne le léger glissement vers le haut en mode Entraînement !" : "🎯 Balanced Free Fire headshot sensitivity baseline:\n• General: 95 – 100\n• Red Dot: 85 – 95\n• 2x Scope: 80 – 90\n• 4x Scope: 70 – 85\n• Fire button size: 48% – 55%. Practice light upward drag shots in Training Mode!") + offlineNote,
		verifiedFacts: isAr ? ["دليل أوفلاين محفوظ محلياً", "تناسب معظم الهواتف المتوسطة"] : void 0,
		suggestions: isAr ? [
			"أفضل أسلحة Free Fire",
			"أفضل شخصيات للبوش",
			"كويز الألعاب 🏆"
		] : isFr ? [
			"Meilleures armes FF",
			"Meilleurs personnages",
			"Quiz jeux 🏆"
		] : [
			"Best FF weapons",
			"Best rank characters",
			"Gaming Quiz 🏆"
		]
	};
	if (/(شخصي|character|alok|orion|dimitri|tatsuya|بوش|رنك|بويا|rank|booyah)/.test(m)) return {
		text: (isAr ? "🔥 أفضل نصائح للبوش والبويا في Free Fire:\n• كومبو هجومي: Tatsuya + Kelly + Hayato + Maxim.\n• كومبو صمود: Dimitri + Sonia + Nairi + Jota (أو Kapella).\n• في الزون الأخير لا تدخل مكشوفاً: تحرك دائماً ومعك 3+ جلو وول وحاول أخذ الـ High Ground." : isFr ? "🔥 Conseils Rank Push / Booyah Free Fire :\n• Combo rush : Tatsuya + Kelly + Hayato + Maxim.\n• Combo survie : Dimitri + Nairi + Jota + Kapella.\n• Garde toujours 3+ murs de glace et vise la hauteur dans le dernier cercle." : "🔥 Top Free Fire rank push & Booyah tips:\n• Rush combo: Tatsuya + Kelly + Hayato + Maxim.\n• Survival combo: Dimitri + Nairi + Jota + Kapella.\n• Always keep 3+ Gloo Walls and rotate early for high ground.") + offlineNote,
		suggestions: defaultSuggestions
	};
	if (/(سلاح|اسلحه|weapon|gun|arme|m416|awm|m1887|mp40|akm|pubg|ببجي|ببج|جيرو|gyro|ارنجل|erangel)/.test(m)) return {
		text: (isAr ? "⚔️ أقوى تشكيلات الأسلحة (دليل أوفلاين):\n• Free Fire: للمسافات القريبة M1887 أو MP40، وللمتوسطة/البعيدة Scar أو Woodpecker أو AWM.\n• PUBG Mobile: الثنائي الذهبي M416 + AKM (أو Beryl/AWM)، ومع تفعيل الجيروسكوب للتحكم بالارتداد تصبح إصابة الهدف أسهل بكثير!" : isFr ? "⚔️ Meilleurs combos d’armes :\n• Free Fire : M1887 / MP40 au corps-à-corps + Scar / Woodpecker / AWM à distance.\n• PUBG Mobile : M416 + AKM (ou AWM). Le gyroscope aide énormément à contrôler le recul !" : "⚔️ Strongest weapon loadouts:\n• Free Fire: M1887 / MP40 up close + Scar / Woodpecker / AWM at range.\n• PUBG Mobile: M416 + AKM (or AWM). Enabling gyroscope makes recoil control dramatically smoother!") + offlineNote,
		suggestions: isAr ? [
			"إعدادات هيدشوت Free Fire",
			"كويز الألعاب 🏆",
			"العب معي XO"
		] : isFr ? [
			"Sensibilité Free Fire",
			"Quiz jeux 🏆",
			"Jouer au Morpion"
		] : [
			"Free Fire headshot settings",
			"Gaming Quiz 🏆",
			"Play XO"
		]
	};
	if (/(503|504|403|429|vpn|خطا|error|erreur|مشكله)/.test(m)) return {
		text: (isAr ? "🛠️ تشخيص سريع لأشهر الأخطاء (بدون نت):\n• 503 / 504: خادم الفحص مزدحم مؤقتاً أو انتهت المهلة — انتظر لحظات وأعد المحاولة.\n• 403 / VPN: عطّل الـ VPN إن كان مفعلاً وتأكد من صحة UID والمنطقة.\n• 429: وصلت للحد المؤقت للطلبات — انتظر قليلاً.\n• بدون إنترنت: الفحص والإعجابات والشكاوى تتطلب نت، بينما التصفح والدردشة والألعاب تعمل هنا دائماً!" : isFr ? "🛠️ Diagnostic rapide des erreurs :\n• 503 / 504 : serveur occupé ou délai dépassé — réessayez dans un instant.\n• 403 / VPN : désactivez le VPN et vérifiez l’UID et la région.\n• 429 : limite temporaire atteinte — patientez quelques secondes.\n• Hors-ligne : vérifications/Likes/tickets nécessitent internet." : "🛠️ Quick error guide:\n• 503 / 504: Upstream check server busy or timed out — retry shortly.\n• 403 / VPN: Disable VPN if active and double-check UID & region.\n• 429: Temporary rate limit reached — wait a moment.\n• Offline: Live checks, likes, and tickets need internet, while browsing, chat & games work offline!") + offlineNote,
		suggestions: defaultSuggestions
	};
	if (/(dna|بطاقه|لايك|اعجاب|like)/.test(m)) return {
		text: (isAr ? "💎 ملخص نظام KRYPTON FF:\n• بطاقة KRYPTON DNA الأسطورية مجانية 100% — يمكنك إنشاؤها مباشرة من أي نتيجة فحص لـ Free Fire أو PUBG دون أي نقاط أو شروط.\n• خدمة زيادة إعجابات Free Fire متاحة داخل واجهة الفاحص عند عودة الاتصال بالإنترنت." : isFr ? "💎 Résumé KRYPTON FF :\n• La carte légendaire KRYPTON DNA est 100% gratuite — générez-la directement depuis n’importe quel profil Free Fire ou PUBG vérifié.\n• Les Likes Free Fire et les vérifications nécessitent une connexion internet." : "💎 KRYPTON FF quick summary:\n• The Legendary KRYPTON DNA Card is 100% free — generate it directly from any verified Free Fire or PUBG lookup with no points required.\n• Free Fire Likes and live checks require an active internet connection.") + offlineNote,
		suggestions: defaultSuggestions
	};
	if (/(نت|انترنت|اوفلاين|offline|hors-ligne|اتصال)/.test(m)) return {
		text: isAr ? "📡 نعم! هذا الموقع يدعم العمل بدون نت:\n✅ متاح أوفلاين: تصفح الواجهة، المحادثة معي، نصائح Free Fire/PUBG، و4 ألعاب أوفلاين.\n🌐 يحتاج نت: فحص الحسابات المباشر، زيادة الإعجابات، إصدار بطاقات DNA، تسجيل الدخول، وإرسال الشكاوى." : isFr ? "📡 Oui ! Le site fonctionne hors-ligne :\n✅ Dispo hors-ligne : navigation, chat IA local, astuces FF/PUBG et 4 mini-jeux.\n🌐 Nécessite internet : vérifications UID, Likes, cartes DNA, connexion et tickets." : "📡 Yes! The site supports offline mode:\n✅ Available offline: browsing the app, local AI chat, FF/PUBG guides & 4 mini-games.\n🌐 Needs internet: live UID checks, Likes, DNA card minting, sign-in & support tickets.",
		suggestions: defaultSuggestions
	};
	return {
		text: (isAr ? `سمعتك مليح! حالياً أنا في الوضع المحلي (بدون نت) وما عندي اتصال بالخادم للبحث المباشر، لكن نقدر نجاوبك على:\n• إعدادات هيدشوت وأسلحة وشخصيات Free Fire وPUBG\n• نكت وألغاز وتشخيص أخطاء (503 / 504 / 403 / 429)\n• أو نلعب مع بعض الآن XO، حجر ورقة مقص، تخمين الرقم، وكويز الألعاب! 🎮` : isFr ? `Bien reçu ! En mode local hors-ligne je n’ai pas accès au serveur, mais je peux t’aider sur :\n• Sensibilité, armes et astuces Free Fire & PUBG\n• Blagues, énigmes et codes d’erreur (503 / 504 / 403)\n• Ou jouer à 4 mini-jeux maintenant ! 🎮` : `Got it! In local offline mode I can’t reach the server, but I can still help with:\n• Free Fire & PUBG sensitivity, weapons & rank tips\n• Jokes, riddles & error code help (503 / 504 / 403)\n• Or play 4 offline mini-games with me right now! 🎮`) + offlineNote,
		suggestions: defaultSuggestions
	};
}
// src/components/KryptonAiChat.tsx
var import_jsx_runtime = require_jsx_runtime();
var OfflineAiGames = (0, import_react.lazy)(() => __vitePreload(() => import("./OfflineAiGames-DwSPgxDk.js").then((m) => ({ default: m.OfflineAiGames })), __vite__mapDeps([0,1,2,3])));
function FacebookVerifiedBadge({ label }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
		viewBox: "0 0 24 24",
		"aria-label": label,
		role: "img",
		className: "h-4 w-4 shrink-0 inline-block",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("title", { children: label }),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
				cx: "12",
				cy: "12",
				r: "10.5",
				fill: "#1877F2"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				d: "M9.8 16.2L6.2 12.6a.9.9 0 0 1 1.28-1.27l2.33 2.33 6.11-6.11a.9.9 0 0 1 1.28 1.27l-6.76 6.76a.9.9 0 0 1-1.27 0z",
				fill: "#F8FAFC"
			})
		]
	});
}
var OFFLINE_CHAT_STORAGE_KEY = "krypton_offline_chat_v1";
var ONLINE_GREETING_BY_LANG = {
	ar: "مرحباً بك في مساعد KRYPTON AI! اسألني حول فحص حسابات Free Fire وPUBG Mobile، تشخيص أخطاء الاتصال (503 / 504 / VPN 403)، زيادة الإعجابات، وبطاقات KRYPTON DNA المجانية.",
	en: "Welcome to KRYPTON AI! Ask me about Free Fire & PUBG checks, connection diagnostics (503, 504, VPN 403), Likes & free DNA cards.",
	fr: "Bienvenue sur KRYPTON AI ! Posez vos questions sur Free Fire & PUBG, diagnostics (503, 504, VPN 403), Likes & cartes DNA gratuites."
};
var ONLINE_PROMPTS_BY_LANG = {
	ar: [
		"لماذا ظهر خطأ 503 أو 504؟",
		"كيف أنشئ بطاقة DNA مجاناً؟",
		"ما الفرق بين فاحص Free Fire وPUBG؟",
		"كيفاش نبعث لايكات لـ Free Fire؟"
	],
	en: [
		"Why did error 503 or 504 happen?",
		"How do I generate a free DNA Card?",
		"Free Fire vs PUBG Checker?",
		"How do Free Fire Likes work?"
	],
	fr: [
		"Pourquoi l’erreur 503 ou 504 ?",
		"Comment générer une carte DNA gratuite ?",
		"Différence Free Fire vs PUBG ?",
		"Comment envoyer des Likes Free Fire ?"
	]
};
var OFFLINE_PROMPTS_BY_LANG = {
	ar: [
		"العب معي XO",
		"قولي نكتة",
		"اعطيني لغز",
		"إعدادات هيدشوت Free Fire"
	],
	en: [
		"Play XO with me",
		"Tell me a joke",
		"Give me a riddle",
		"Free Fire headshot settings"
	],
	fr: [
		"Jouer au Morpion",
		"Raconte une blague",
		"Une énigme",
		"Sensibilité Free Fire"
	]
};
var DATA_SOURCE_META = {
	verified_local_kb: {
		labels: {
			ar: "قاعدة معرفة موثّقة",
			en: "Verified KB",
			fr: "Base vérifiée"
		},
		className: "border-[#00FF87]/35 bg-[#00FF87]/10 text-[#7EFFBE]",
		icon: "kb"
	},
	verified_user_db: {
		labels: {
			ar: "بيانات حساب موثّقة",
			en: "Verified Account Data",
			fr: "Données vérifiées"
		},
		className: "border-[#00E5FF]/35 bg-[#00E5FF]/10 text-[#8FF2FF]",
		icon: "db"
	},
	local_diagnostic: {
		labels: {
			ar: "تشخيص تقني فوري",
			en: "Live Diagnostic",
			fr: "Diagnostic direct"
		},
		className: "border-[#00E5FF]/40 bg-[#00E5FF]/15 text-[#D8B4FE]",
		icon: "diag"
	},
	external_llm: {
		labels: {
			ar: "تحليل ذكي AI",
			en: "AI Analysis",
			fr: "Analyse IA"
		},
		className: "border-[#00E5FF]/45 bg-[#00E5FF]/15 text-[#93C5FD]",
		icon: "llm"
	},
	local_fallback: {
		labels: {
			ar: "محرك محلي أوفلاين",
			en: "Local Offline Engine",
			fr: "Moteur local"
		},
		className: "border-amber-400/35 bg-amber-500/10 text-amber-200",
		icon: "fallback"
	}
};
var CHAT_REQUEST_TIMEOUT_MS = 15e3;
function SourceIcon({ kind }) {
	if (kind === "db") return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Database, { className: "h-3 w-3 shrink-0" });
	if (kind === "diag") return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Wrench, { className: "h-3 w-3 shrink-0" });
	if (kind === "llm") return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sparkles, { className: "h-3 w-3 shrink-0" });
	if (kind === "fallback") return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Cpu, { className: "h-3 w-3 shrink-0" });
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, { className: "h-3 w-3 shrink-0" });
}
function loadSavedOfflineChat(lang) {
	if (typeof window !== "undefined") try {
		const raw = window.localStorage.getItem(OFFLINE_CHAT_STORAGE_KEY);
		if (raw) {
			const parsed = JSON.parse(raw);
			if (Array.isArray(parsed) && parsed.length > 0) return parsed.slice(-30);
		}
	} catch {}
	return [{
		role: "assistant",
		text: getOfflineGreeting(lang),
		dataSource: "local_fallback"
	}];
}
function makeOnlineGreeting(lang) {
	return [{
		role: "assistant",
		text: ONLINE_GREETING_BY_LANG[lang],
		dataSource: "verified_local_kb"
	}];
}
function KryptonAiChat({ authToken, clientContext, openSignal, onGoToComplaints }) {
	const { lang, dir } = useI18n();
	const [open, setOpen] = (0, import_react.useState)(false);
	const { isOnline: networkOnline, checkNow: checkConnectivityNow } = useServerConnectivity();
	const [manualOffline, setManualOffline] = (0, import_react.useState)(false);
	const [activeTab, setActiveTab] = (0, import_react.useState)("chat");
	const [launchGame, setLaunchGame] = (0, import_react.useState)(null);
	const [notice, setNotice] = (0, import_react.useState)(null);
	const [sessionId, setSessionId] = (0, import_react.useState)(void 0);
	const [input, setInput] = (0, import_react.useState)("");
	const [loading, setLoading] = (0, import_react.useState)(false);
	const [onlineMessages, setOnlineMessages] = (0, import_react.useState)(() => makeOnlineGreeting(lang));
	const [offlineMessages, setOfflineMessages] = (0, import_react.useState)(() => loadSavedOfflineChat(lang));
	const isOfflineMode = !networkOnline || manualOffline;
	const messages = isOfflineMode ? offlineMessages : onlineMessages;
	const noticeTimerRef = (0, import_react.useRef)(null);
	const localReplyTimerRef = (0, import_react.useRef)(null);
	const messagesEndRef = (0, import_react.useRef)(null);
	const activeAbortRef = (0, import_react.useRef)(null);
	const timedOutRef = (0, import_react.useRef)(false);
	const flashNotice = (0, import_react.useCallback)((msg) => {
		setNotice(msg);
		if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
		noticeTimerRef.current = window.setTimeout(() => {
			setNotice(null);
			noticeTimerRef.current = null;
		}, 3200);
	}, []);
	const cancelActiveRequest = (0, import_react.useCallback)(() => {
		if (activeAbortRef.current) {
			activeAbortRef.current.abort();
			activeAbortRef.current = null;
		}
		if (localReplyTimerRef.current !== null) {
			window.clearTimeout(localReplyTimerRef.current);
			localReplyTimerRef.current = null;
		}
	}, []);
	(0, import_react.useEffect)(() => {
		return () => {
			cancelActiveRequest();
			if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
		};
	}, [cancelActiveRequest]);
	(0, import_react.useEffect)(() => {
		if (networkOnline && !manualOffline) setActiveTab("chat");
	}, [networkOnline, manualOffline]);
	(0, import_react.useEffect)(() => {
		if (!isOfflineMode) setActiveTab("chat");
	}, [isOfflineMode]);
	(0, import_react.useEffect)(() => {
		if (openSignal && openSignal > 0) {
			setOpen(true);
			setActiveTab("chat");
			checkConnectivityNow();
		}
	}, [openSignal, checkConnectivityNow]);
	(0, import_react.useEffect)(() => {
		if (typeof window === "undefined") return;
		try {
			window.localStorage.setItem(OFFLINE_CHAT_STORAGE_KEY, JSON.stringify(offlineMessages.slice(-30)));
		} catch {}
	}, [offlineMessages]);
	(0, import_react.useEffect)(() => {
		setOnlineMessages((prev) => prev.length === 1 && prev[0].role === "assistant" ? makeOnlineGreeting(lang) : prev);
		setOfflineMessages((prev) => prev.length === 1 && prev[0].role === "assistant" ? [{
			...prev[0],
			text: getOfflineGreeting(lang)
		}] : prev);
	}, [lang]);
	const langRef = (0, import_react.useRef)(lang);
	langRef.current = lang;
	const prevAuthTokenRef = (0, import_react.useRef)(authToken);
	(0, import_react.useEffect)(() => {
		if (prevAuthTokenRef.current === authToken) return;
		prevAuthTokenRef.current = authToken;
		cancelActiveRequest();
		setSessionId(void 0);
		setOnlineMessages(makeOnlineGreeting(langRef.current));
		setLoading(false);
	}, [authToken, cancelActiveRequest]);
	(0, import_react.useEffect)(() => {
		if (!open || activeTab !== "chat") return;
		messagesEndRef.current?.scrollIntoView({
			behavior: "smooth",
			block: "end"
		});
	}, [
		open,
		activeTab,
		messages,
		loading
	]);
	const isAr = lang === "ar";
	const isFr = lang === "fr";
	const handleToggleOfflineMode = () => {
		cancelActiveRequest();
		setLoading(false);
		if (!networkOnline) {
			flashNotice(isAr ? "لا يوجد اتصال بالإنترنت — وضع أوفلاين مفعّل تلقائياً." : isFr ? "Aucune connexion — le mode hors-ligne reste actif." : "No internet connection — offline mode stays active.");
			return;
		}
		setManualOffline((prev) => {
			const next = !prev;
			if (next) flashNotice(isAr ? "تم تفعيل وضع أوفلاين — دردشة وألعاب محلية بالكامل." : isFr ? "Mode hors-ligne activé — chat & jeux locaux." : "Offline mode enabled — local chat & games ready.");
			else {
				setActiveTab("chat");
				flashNotice(isAr ? "تمت العودة للوضع المباشر." : isFr ? "Retour au mode en ligne." : "Switched back to online mode.");
			}
			return next;
		});
	};
	const handleResetChat = () => {
		cancelActiveRequest();
		setLoading(false);
		if (isOfflineMode) {
			setOfflineMessages([{
				role: "assistant",
				text: getOfflineGreeting(lang),
				dataSource: "local_fallback"
			}]);
			try {
				window.localStorage.removeItem(OFFLINE_CHAT_STORAGE_KEY);
			} catch {}
		} else {
			setSessionId(void 0);
			setOnlineMessages(makeOnlineGreeting(lang));
		}
	};
	const appendOfflineReply = (0, import_react.useCallback)((trimmed, offlineFlag, instant = false) => {
		const emit = () => {
			const local = generateOfflineAiReply(trimmed, lang, offlineFlag);
			setOfflineMessages((prev) => [...prev, {
				role: "assistant",
				text: local.text,
				dataSource: "local_fallback",
				verifiedFacts: local.verifiedFacts,
				suggestions: local.suggestions,
				openGamesTab: local.openGamesTab
			}]);
			if (local.openGamesTab && local.openGamesTab !== true) {
				setLaunchGame(local.openGamesTab);
				setActiveTab("games");
			}
			setLoading(false);
		};
		if (instant) {
			emit();
			return;
		}
		setLoading(true);
		localReplyTimerRef.current = window.setTimeout(() => {
			localReplyTimerRef.current = null;
			emit();
		}, 260);
	}, [lang]);
	const sendMessage = (0, import_react.useCallback)(async (text) => {
		const trimmed = text.trim();
		if (!trimmed || loading) return;
		setInput("");
		setActiveTab("chat");
		if (isOfflineMode) {
			setOfflineMessages((prev) => [...prev, {
				role: "user",
				text: trimmed
			}]);
			appendOfflineReply(trimmed, !networkOnline);
			return;
		}
		setOnlineMessages((prev) => [...prev, {
			role: "user",
			text: trimmed
		}]);
		cancelActiveRequest();
		const controller = new AbortController();
		activeAbortRef.current = controller;
		timedOutRef.current = false;
		const timeoutId = window.setTimeout(() => {
			timedOutRef.current = true;
			controller.abort();
		}, CHAT_REQUEST_TIMEOUT_MS);
		setLoading(true);
		try {
			const headers = getAuthHeaders(authToken, { "Content-Type": "application/json" });
			const payload = {
				sessionId,
				message: trimmed
			};
			if (clientContext && (clientContext.page || clientContext.lastFailedCode || clientContext.lastFailedMessage || clientContext.lastCheckedUid || clientContext.lastRegion)) payload.clientContext = clientContext;
			const res = await fetch(apiUrl("/api/ai/chat"), {
				method: "POST",
				credentials: "include",
				headers,
				signal: controller.signal,
				body: JSON.stringify(payload)
			});
			const parsed = await readJsonSafe(res);
			if (controller.signal.aborted) return;
			markServerOnline();
			if (!parsed.ok || !parsed.data?.reply) {
				const local = generateOfflineAiReply(trimmed, lang, false);
				const aiNote = getServiceUnavailableMessage("ai", lang);
				setOnlineMessages((prev) => [...prev, {
					role: "assistant",
					text: `${aiNote}\n\n${local.text}`,
					dataSource: "local_fallback",
					verifiedFacts: local.verifiedFacts,
					suggestions: local.suggestions,
					usedFallback: true
				}]);
			} else {
				const data = parsed.data;
				if (data.sessionId) setSessionId(data.sessionId);
				setOnlineMessages((prev) => [...prev, {
					role: "assistant",
					text: data.reply,
					escalateSuggested: data.escalateSuggested,
					dataSource: data.dataSource,
					verifiedFacts: Array.isArray(data.verifiedFacts) ? data.verifiedFacts.slice(0, 6) : void 0,
					suggestions: Array.isArray(data.suggestions) ? data.suggestions.slice(0, 4) : void 0,
					usedFallback: data.usedFallback
				}]);
			}
		} catch (err) {
			if (err?.name === "AbortError" && !timedOutRef.current) return;
			const serverReachable = await probeServerReachability({ force: true });
			const local = generateOfflineAiReply(trimmed, lang, !serverReachable);
			const prefix = serverReachable ? `${getServiceUnavailableMessage("ai", lang)}\n\n` : "";
			setOnlineMessages((prev) => [...prev, {
				role: "assistant",
				text: `${prefix}${local.text}`,
				dataSource: "local_fallback",
				verifiedFacts: local.verifiedFacts,
				suggestions: local.suggestions,
				usedFallback: serverReachable
			}]);
		} finally {
			window.clearTimeout(timeoutId);
			if (activeAbortRef.current === controller) activeAbortRef.current = null;
			setLoading(false);
		}
	}, [
		appendOfflineReply,
		authToken,
		cancelActiveRequest,
		clientContext,
		isOfflineMode,
		lang,
		loading,
		networkOnline,
		sessionId
	]);
	const quickPrompts = isOfflineMode ? OFFLINE_PROMPTS_BY_LANG[lang] || OFFLINE_PROMPTS_BY_LANG.ar : ONLINE_PROMPTS_BY_LANG[lang] || ONLINE_PROMPTS_BY_LANG.ar;
	const offlineToggleTitle = isOfflineMode ? networkOnline ? isAr ? "إيقاف وضع أوفلاين والعودة للاتصال" : isFr ? "Revenir au mode en ligne" : "Exit Offline Mode" : isAr ? "وضع أوفلاين مفعّل (لا يوجد إنترنت)" : isFr ? "Mode hors-ligne actif (sans réseau)" : "Offline Mode active (no internet)" : isAr ? "تفعيل وضع أوفلاين" : isFr ? "Activer le mode hors-ligne" : "Enable Offline Mode";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] end-3 sm:end-4 z-50",
		children: !open ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
			type: "button",
			onClick: () => setOpen(true),
			"aria-label": isAr ? "فتح مساعد KRYPTON AI" : isFr ? "Ouvrir l’assistant KRYPTON AI" : "Open KRYPTON AI Assistant",
			className: "min-h-[48px] inline-flex items-center gap-2.5 rounded-2xl border border-[#00E5FF]/45 bg-[#0E1326]/95 backdrop-blur-md px-4 py-3 text-sm font-bold text-[#F8FAFC] hover:border-[#00E5FF] hover:bg-[#131A35] transition-colors cursor-pointer",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
				className: "relative flex h-8 w-8 items-center justify-center overflow-hidden rounded-xl border border-[#00E5FF]/45 bg-[#080B16] shrink-0",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
					src: "/assets/aistudio/krypton-ai-avatar.webp",
					alt: "KRYPTON AI",
					width: 32,
					height: 32,
					loading: "lazy",
					decoding: "async",
					draggable: false,
					className: "h-full w-full object-cover select-none pointer-events-none"
				}), !networkOnline && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					"aria-hidden": "true",
					className: "absolute -bottom-0.5 -end-0.5 h-2.5 w-2.5 rounded-full bg-amber-400 ring-2 ring-[#0E1326]"
				})]
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
				className: "hidden sm:inline-flex items-center gap-1.5 tracking-wide",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "KRYPTON AI" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(FacebookVerifiedBadge, { label: isAr ? "حساب موثّق" : "Verified" })]
			})]
		}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			dir,
			className: `w-[calc(100vw-1.5rem)] max-w-[400px] rounded-2xl border bg-[#080B16]/98 backdrop-blur-xl shadow-[0_24px_64px_rgba(0,0,0,0.7)] overflow-hidden flex flex-col max-h-[min(82dvh,600px)] transition-colors ${isOfflineMode ? "border-amber-400/35 shadow-[0_24px_64px_rgba(0,0,0,0.72),0_0_28px_rgba(245,158,11,0.08)]" : "border-[#00E5FF]/30"}`,
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: `flex items-center justify-between gap-2 border-b border-white/10 px-3.5 py-3 transition-colors ${isOfflineMode ? "bg-gradient-to-l from-[#121322] to-[#17162A]" : "bg-gradient-to-l from-[#0E1326] to-[#131A35]"}`,
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-2.5 min-w-0",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: `relative flex h-9 w-9 items-center justify-center overflow-hidden rounded-xl border bg-[#080B16] shrink-0 ${isOfflineMode ? "border-amber-400/50" : "border-[#00E5FF]/45"}`,
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
								src: "/assets/aistudio/krypton-ai-avatar.webp",
								alt: "KRYPTON AI",
								width: 36,
								height: 36,
								loading: "lazy",
								decoding: "async",
								draggable: false,
								className: "h-full w-full object-cover select-none pointer-events-none"
							})
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "min-w-0",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "font-display text-sm font-bold text-[#F8FAFC] tracking-wide inline-flex items-center gap-1.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "KRYPTON AI" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(FacebookVerifiedBadge, { label: isAr ? "حساب موثّق" : "Verified" })]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "text-[10.5px] truncate flex items-center gap-1.5",
								children: isOfflineMode ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "inline-flex items-center gap-1 text-amber-300 font-semibold",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "h-1.5 w-1.5 rounded-full bg-amber-400" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: !networkOnline ? isAr ? "لا يوجد إنترنت · محلي نشط" : isFr ? "Sans réseau · local actif" : "No internet · local active" : isAr ? "وضع أوفلاين نشط" : isFr ? "Mode hors-ligne actif" : "Offline mode active" })]
								}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-[#94A3B8]",
									children: isAr ? "مساعد المنصة الذكي" : isFr ? "Assistant intelligent" : "Platform AI Assistant"
								})
							})]
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-1 shrink-0",
						children: [
							activeTab === "chat" && messages.length > 1 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: handleResetChat,
								"aria-label": isAr ? "محادثة جديدة" : isFr ? "Nouvelle discussion" : "New chat",
								title: isAr ? "محادثة جديدة" : isFr ? "Nouvelle discussion" : "New chat",
								className: "rounded-lg h-9 w-9 flex items-center justify-center text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/5 cursor-pointer transition-colors",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "h-3.5 w-3.5" })
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: handleToggleOfflineMode,
								"aria-pressed": isOfflineMode,
								"aria-label": offlineToggleTitle,
								title: offlineToggleTitle,
								className: `rounded-lg h-9 w-9 flex items-center justify-center border transition-all cursor-pointer shrink-0 ${isOfflineMode ? "border-amber-400/55 bg-amber-500/15 text-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.2)] hover:bg-amber-500/25" : "border-white/10 bg-white/5 text-[#94A3B8] hover:border-[#00E5FF]/45 hover:text-[#00E5FF] hover:bg-[#00E5FF]/10"}`,
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(WifiOff, { className: "h-4 w-4" })
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								"aria-label": isAr ? "إغلاق KRYPTON AI" : isFr ? "Fermer KRYPTON AI" : "Close KRYPTON AI",
								onClick: () => setOpen(false),
								className: "rounded-lg h-9 w-9 flex items-center justify-center text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/5 cursor-pointer shrink-0 transition-colors",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "h-4 w-4" })
							})
						]
					})]
				}),
				notice && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					role: "status",
					"aria-live": "polite",
					className: "border-b border-white/10 bg-[#0E1326] px-3.5 py-1.5 text-[10.5px] font-medium text-amber-200 text-center",
					children: notice
				}),
				isOfflineMode && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "p-2 border-b border-white/10 bg-[#0A0E1B]",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-2 gap-1 rounded-xl bg-[#060913] p-1 border border-white/5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => setActiveTab("chat"),
							className: `py-2 rounded-lg text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${activeTab === "chat" ? "bg-[#00E5FF]/15 text-[#8FF2FF] border border-[#00E5FF]/35" : "border border-transparent text-[#94A3B8] hover:text-[#F8FAFC]"}`,
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(MessageSquare, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "محادثة محلية" : isFr ? "Chat local" : "Local Chat" })]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => setActiveTab("games"),
							className: `py-2 rounded-lg text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${activeTab === "games" ? "bg-[#00FF87]/15 text-[#7EFFBE] border border-[#00FF87]/35" : "border border-transparent text-[#94A3B8] hover:text-[#F8FAFC]"}`,
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Gamepad2, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "ألعاب أوفلاين" : isFr ? "Jeux hors-ligne" : "Offline Games" })]
						})]
					})
				}),
				isOfflineMode && activeTab === "games" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_react.Suspense, {
					fallback: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "flex flex-1 items-center justify-center p-8 text-xs text-[#94A3B8]",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-5 w-5 animate-spin text-[#00FF87]" })
					}),
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(OfflineAiGames, {
						lang,
						initialGame: launchGame
					})
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex-1 overflow-y-auto p-3.5 space-y-3 min-h-[230px]",
						children: [
							!isOfflineMode && clientContext?.lastFailedCode && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-3 py-2 text-[11px] text-[#00FF87] flex items-center justify-between gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "truncate",
									children: [
										isAr ? "تم رصد آخر خطأ فحص:" : isFr ? "Dernière erreur :" : "Last check error:",
										" ",
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", {
											className: "font-mono-tabular",
											children: clientContext.lastFailedCode
										})
									]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => void sendMessage(isAr ? `لماذا ظهر الخطأ ${clientContext.lastFailedCode}${clientContext.lastCheckedUid ? ` للحساب ${clientContext.lastCheckedUid}` : ""}؟` : isFr ? `Pourquoi l’erreur ${clientContext.lastFailedCode}${clientContext.lastCheckedUid ? ` pour le compte ${clientContext.lastCheckedUid}` : ""} est-elle apparue ?` : `Why did error ${clientContext.lastFailedCode}${clientContext.lastCheckedUid ? ` for UID ${clientContext.lastCheckedUid}` : ""} happen?`),
									disabled: loading,
									className: "shrink-0 rounded-lg border border-[#00E5FF]/40 bg-[#00E5FF]/15 px-2.5 py-1 text-[10px] font-bold text-[#8FF2FF] hover:bg-[#00E5FF]/25 cursor-pointer disabled:opacity-50",
									children: isAr ? "تشخيص الخطأ" : isFr ? "Diagnostiquer" : "Diagnose Error"
								})]
							}),
							messages.map((m, idx) => {
								const sourceMeta = m.dataSource ? DATA_SOURCE_META[m.dataSource] : null;
								const isLastAssistant = m.role === "assistant" && idx === messages.length - 1;
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: `rounded-xl p-3 text-xs leading-relaxed space-y-2.5 ${m.role === "user" ? "bg-gradient-to-l from-[#00E5FF]/25 to-[#00E5FF]/15 border border-[#00E5FF]/35 text-[#F8FAFC] ms-6" : "bg-[#0E1326] border border-white/10 text-[#E2E8F0] me-3"}`,
									children: [
										m.role === "assistant" && sourceMeta && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex flex-wrap items-center gap-1.5",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
												className: `inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${sourceMeta.className}`,
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SourceIcon, { kind: sourceMeta.icon }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: sourceMeta.labels[lang] || sourceMeta.labels.ar })]
											}), m.usedFallback && m.dataSource !== "local_fallback" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "inline-flex items-center gap-1 rounded-md border border-amber-400/30 bg-amber-500/10 px-2 py-0.5 text-[10px] text-amber-200",
												children: isAr ? "مسار بديل نشط" : isFr ? "Relais actif" : "Fallback active"
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "whitespace-pre-wrap",
											children: m.text
										}),
										m.verifiedFacts && m.verifiedFacts.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "rounded-lg border border-[#00FF87]/25 bg-[#00FF87]/5 p-2 space-y-1",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex items-center gap-1.5 text-[10px] font-bold text-[#7EFFBE]",
												children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-3 w-3 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "معلومات محفوظة محلياً" : isFr ? "Données locales vérifiées" : "Verified facts" })]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
												className: "space-y-1 text-[11px] text-[#CBD5E1] list-disc list-inside",
												children: m.verifiedFacts.map((fact, fIdx) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", { children: fact }, fIdx))
											})]
										}),
										isOfflineMode && m.openGamesTab && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											onClick: () => {
												setLaunchGame(m.openGamesTab === true ? null : m.openGamesTab ?? null);
												setActiveTab("games");
											},
											className: "inline-flex items-center gap-1.5 rounded-lg border border-[#00FF87]/45 bg-[#00FF87]/12 px-2.5 py-1.5 text-[11px] font-bold text-[#7EFFBE] hover:bg-[#00FF87]/20 cursor-pointer",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Gamepad2, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "فتح ألعاب أوفلاين" : isFr ? "Ouvrir les jeux" : "Open Offline Games" })]
										}),
										m.escalateSuggested && !isOfflineMode && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											onClick: () => {
												setOpen(false);
												onGoToComplaints();
											},
											className: "inline-flex items-center gap-1.5 rounded-lg border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-2.5 py-1.5 text-[11px] font-semibold text-[#8FF2FF] hover:bg-[#00E5FF]/20 cursor-pointer",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isAr ? "فتح قسم الشكاوى للتواصل مع الإدارة" : isFr ? "Ouvrir le support pour contacter l’admin" : "Open support to contact admin" })
										}),
										isLastAssistant && m.suggestions && m.suggestions.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
											className: "pt-1 flex flex-wrap gap-1.5",
											children: m.suggestions.map((suggestion) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												disabled: loading,
												onClick: () => void sendMessage(suggestion),
												className: "rounded-lg border border-[#00E5FF]/25 bg-[#080B16]/70 px-2.5 py-1 text-[10px] text-[#93C5FD] hover:border-[#00E5FF]/60 hover:text-[#F8FAFC] cursor-pointer disabled:opacity-50 transition-colors text-start",
												children: suggestion
											}, suggestion))
										})
									]
								}, idx);
							}),
							loading && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "inline-flex items-center gap-2 text-xs text-[#00E5FF] px-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-3.5 w-3.5 animate-spin" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: isOfflineMode ? isAr ? "جاري التفكير محلياً..." : isFr ? "Réponse locale..." : "Thinking locally..." : isAr ? "جاري التحليل..." : isFr ? "Analyse..." : "Analyzing..." })]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { ref: messagesEndRef })
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "px-3 pb-2 flex flex-wrap gap-1.5 border-t border-white/5 pt-2",
						children: quickPrompts.map((q) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							disabled: loading,
							onClick: () => void sendMessage(q),
							className: "min-h-[30px] rounded-lg border border-white/10 bg-[#0E1326] px-2.5 py-1 text-[10px] text-[#94A3B8] hover:border-[#00E5FF]/55 hover:text-[#F8FAFC] cursor-pointer text-start disabled:opacity-50 transition-colors",
							children: q
						}, q))
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
						onSubmit: (e) => {
							e.preventDefault();
							sendMessage(input);
						},
						className: "border-t border-white/10 p-3 flex gap-2 bg-[#080B16]",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "text",
							value: input,
							onChange: (e) => setInput(e.target.value),
							placeholder: isOfflineMode ? isAr ? "دردش أو اطلب لعبة أوفلاين..." : isFr ? "Discute ou lance un jeu..." : "Chat or launch a local game..." : isAr ? "اكتب سؤالك أو رمز الخطأ..." : isFr ? "Posez votre question ou code..." : "Type your question or error code...",
							className: "flex-1 min-w-0 min-h-[42px] rounded-xl border border-white/10 bg-[#0E1326] px-3 py-2 text-xs text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#00E5FF] focus:outline-none transition-colors"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "submit",
							disabled: loading || !input.trim(),
							"aria-label": isAr ? "إرسال الرسالة" : isFr ? "Envoyer le message" : "Send message",
							className: "min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-[#00E5FF] px-3.5 py-2 text-[#080B16] font-bold hover:brightness-110 disabled:opacity-50 cursor-pointer shrink-0 transition",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Send, { className: "h-4 w-4" })
						})]
					})
				] })
			]
		})
	});
}
export { KryptonAiChat };
