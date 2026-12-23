import type { SupportedLanguage } from './i18n.ts';

export type OfflineGameId = 'tictactoe' | 'rps' | 'guess' | 'quiz';

export interface OfflineAiReply {
  text: string;
  suggestions: string[];
  verifiedFacts?: string[];
  openGamesTab?: OfflineGameId | true;
}

const JOKES: Record<SupportedLanguage, string[]> = {
  ar: [
    'واحد نوب في فري فاير طاح من الطيارة وحلف ما يطلع غير يدي بويا... ربح 0 كيل و10 دقائق يجري من الزون 😂',
    'قالك علاش اللاعب المحترف يحب القهوة؟ باش ما يرقدش كي ينتظر الزون الأخير مع 3 سنايبر حوله! ☕🎯',
    'واحد لقى دروب فيها AWM في ببجي... وكي جا يديها قتلو بومبيتا من سكول وهو يضحك 😂',
    'المبرمج كي يدخل سكواد في فري فاير: "يا جماعة عندي لاغ"... وفي الحقيقة راه ناسي يشحن السلاح! 😅',
  ],
  en: [
    'Why did the Free Fire player bring a ladder to Bermuda? To reach Heroic faster! 😂',
    'Me in PUBG: "I have a 100% tactical plan." Also me: runs straight into the red zone for a pan! 🍳',
    'My squad mate: "He is literally 1 HP!" The enemy: tanks 4 shotguns and heals in a gloo wall. 😅',
    'Why do snipers stay calm in the final circle? Because they never miss a shot... at the trees! 🌲🎯',
  ],
  fr: [
    'Un joueur Free Fire : « Il a 1 PV ! » L’ennemi : met 3 murs de glace et gagne la manche 😂',
    'Pourquoi le joueur PUBG boit du café ? Pour ne pas s’endormir en campant le dernier cercle ! ☕',
    'Moi : « On fait un rush propre. » Mon squad : saute dans Pochinki sans arme 😅',
    'Le secret du Headshot parfait ? Avoir le Wi-Fi stable... ou jouer avec moi hors-ligne ! 🎯',
  ],
};

const RIDDLES: Record<SupportedLanguage, { q: string; a: string }[]> = {
  ar: [
    { q: '🧠 لغز: حاجة في الألعاب كل ما تستعملها أكثر تصغر وتخلص، بصح تنقذ حياتك في البويا؟', a: 'الإجابة: الجلو وول (Gloo Wall) أو أدوات العلاج (Medkit)!' },
    { q: '🧠 لغز: وش هو الشيء اللي يشوفك في الخريطة وما يشوفكش بعينيه، ويجري وراك حتى تخرج منه؟', a: 'الإجابة: الزون (المنطقة الآمنة)!' },
    { q: '🧠 لغز: يطير بلا جناحين، وينزل بصندوق فيه مفاجأة يتضاربوا عليه كل اللاعبين؟', a: 'الإجابة: الإير دروب (Air Drop)!' },
  ],
  en: [
    { q: '🧠 Riddle: It shrinks every minute, hurts if you touch it, and forces everyone to meet at the end. What is it?', a: 'Answer: The Safe Zone / Blue Zone!' },
    { q: '🧠 Riddle: It falls from the sky slowly with red or green smoke, and every squad wants it. What is it?', a: 'Answer: An Air Drop!' },
    { q: '🧠 Riddle: It gives you instant cover out of nowhere in Free Fire and disappears when broken. What is it?', a: 'Answer: A Gloo Wall!' },
  ],
  fr: [
    { q: '🧠 Énigme : Elle rétrécit sans arrêt et oblige tous les joueurs à se retrouver au même endroit ?', a: 'Réponse : La Zone de sécurité (Safe Zone) !' },
    { q: '🧠 Énigme : Elle tombe du ciel avec de la fumée et fait venir toute la map ?', a: 'Réponse : Le Largage aérien (Air Drop) !' },
    { q: '🧠 Énigme : Il te protège en une seconde sur Free Fire mais se casse sous les balles ?', a: 'Réponse : Le Mur de glace (Gloo Wall) !' },
  ],
};

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function normalize(input: string): string {
  return input
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[\u064B-\u065F]/g, '')
    .trim();
}

export function getOfflineGreeting(lang: SupportedLanguage): string {
  if (lang === 'en') {
    return 'Welcome to KRYPTON AI (Offline Ready)! Even without internet, you can chat with me for Free Fire & PUBG tips, jokes, riddles, troubleshooting help — or tap "Offline Games" to play XO, Rock-Paper-Scissors, Guess the Number, or a Gaming Quiz right against me!';
  }
  if (lang === 'fr') {
    return 'Bienvenue sur KRYPTON AI (Prêt hors-ligne) ! Même sans connexion, discutez avec moi pour des astuces Free Fire & PUBG, blagues, énigmes et aides — ou ouvrez « Jeux hors-ligne » pour jouer au Morpion, Pierre-Feuille-Ciseaux, Deviner le nombre ou au Quiz !';
  }
  return 'مرحباً بك في مساعد KRYPTON AI (يعمل بدون نت)! حتى لو ما عندكش إنترنت، تقدر تهدر معايا، نعاونك بنصائح Free Fire وPUBG، نكت، ألغاز، وتشخيص الأخطاء — ولا افتح تبويب «ألعاب أوفلاين» باش تلعب معايا XO، حجر ورقة مقص، تخمين الرقم، أو كويز الألعاب!';
}

export function generateOfflineAiReply(
  rawMessage: string,
  lang: SupportedLanguage,
  isOfflineNow: boolean
): OfflineAiReply {
  const m = normalize(rawMessage);
  const isAr = lang === 'ar';
  const isFr = lang === 'fr';

  const offlineNote = isOfflineNow
    ? isAr
      ? '\n\n📡 ملاحظة: أنت الآن في وضع أوفلاين، لذلك الفحص المباشر، الإعجابات، والشكاوى متوقفة مؤقتاً حتى يعود الإنترنت.'
      : isFr
      ? '\n\n📡 Note : vous êtes hors-ligne ; les vérifications, Likes et tickets reprendront dès le retour du réseau.'
      : '\n\n📡 Note: You are offline right now, so live checks, likes, and tickets will resume once internet returns.'
    : '';

  const defaultSuggestions = isAr
    ? ['العب معي XO', 'قولي نكتة 😂', 'إعدادات هيدشوت Free Fire', 'أفضل أسلحة PUBG']
    : isFr
    ? ['Jouer au Morpion', 'Raconte une blague 😂', 'Sensibilité Free Fire', 'Meilleures armes PUBG']
    : ['Play XO with me', 'Tell me a joke 😂', 'Free Fire headshot settings', 'Best PUBG weapons'];

  // Game launch intents
  if (/(xo|tic|morpion|اكس|ايكس)/.test(m)) {
    return {
      text: isAr
        ? 'يلّا بينا! فتحت لك لعبة XO ضدي مباشرة — جرب تربحني في المستوى الذكي 😉'
        : isFr
        ? 'C’est parti ! Je lance le Morpion (XO) contre moi — essaie de me battre en mode Difficile 😉'
        : 'Let’s go! Launching Tic-Tac-Toe (XO) against me — try beating my Hard mode 😉',
      suggestions: defaultSuggestions,
      openGamesTab: 'tictactoe',
    };
  }

  if (/(حجر|ورقه|مقص|rps|rock|paper|scissor|pierre|feuille|ciseau)/.test(m)) {
    return {
      text: isAr
        ? 'تحدّي سريع! فتحت لك لعبة حجر ورقة مقص — ورّيني سلسلتك في الفوز 🔥'
        : isFr
        ? 'Défi rapide ! Voici Pierre-Feuille-Ciseaux — montre-moi ta série de victoires 🔥'
        : 'Quick challenge! Opening Rock-Paper-Scissors — show me your winning streak 🔥',
      suggestions: defaultSuggestions,
      openGamesTab: 'rps',
    };
  }

  if (/(خمن|رقم|guess|devin|number|nombre)/.test(m)) {
    return {
      text: isAr
        ? 'خبيت لك رقم بين 1 و100 في دماغي! افتحت لك اللعبة، جرب تعرفو في أقل محاولات 🎯'
        : isFr
        ? 'J’ai choisi un nombre entre 1 et 100 ! Essaie de le trouver en un minimum d’essais 🎯'
        : 'I picked a number between 1 and 100! Try guessing it in the fewest attempts 🎯',
      suggestions: defaultSuggestions,
      openGamesTab: 'guess',
    };
  }

  if (/(كويز|سؤال|مسابقه|تحدي|quiz|trivia)/.test(m)) {
    return {
      text: isAr
        ? 'خلينا نشوف ثقافتك في Free Fire وPUBG! فتحت لك كويز الألعاب أوفلاين 🏆'
        : isFr
        ? 'Testons tes connaissances Free Fire & PUBG ! Voici le Quiz hors-ligne 🏆'
        : 'Let’s test your Free Fire & PUBG knowledge! Launching the offline Quiz 🏆',
      suggestions: defaultSuggestions,
      openGamesTab: 'quiz',
    };
  }

  if (/(العب|لعب|لعبه|ألعاب|العاب|مللت|زهقت|قنطت|ضجر|bored|play|game|jouer|jeu|ennuie)/.test(m)) {
    return {
      text: isAr
        ? 'ما تخافش، راني هنا! نقدر نلعب معاك بدون نت 4 ألعاب ممتعة:\n• ❌⭕ XO ضد الذكاء (سهل / ذكي)\n• ✊✋✌️ حجر ورقة مقص\n• 🔢 خمّن الرقم (1–100)\n• 🏆 كويز Free Fire & PUBG\n\nاضغط على أي لعبة أو افتح تبويب «ألعاب أوفلاين»!'
        : isFr
        ? 'Je suis là ! On peut jouer hors-ligne à 4 mini-jeux :\n• ❌⭕ Morpion (Facile / Difficile)\n• ✊✋✌️ Pierre-Feuille-Ciseaux\n• 🔢 Deviner le nombre (1–100)\n• 🏆 Quiz Free Fire & PUBG\n\nChoisis un jeu dans l’onglet « Jeux hors-ligne » !'
        : 'I’ve got you covered! We can play 4 fun offline games:\n• ❌⭕ Tic-Tac-Toe (Easy / Smart AI)\n• ✊✋✌️ Rock-Paper-Scissors\n• 🔢 Guess the Number (1–100)\n• 🏆 Free Fire & PUBG Quiz\n\nPick any game in the "Offline Games" tab!',
      suggestions: isAr
        ? ['العب معي XO', 'حجر ورقة مقص', 'خمّن الرقم', 'كويز الألعاب']
        : isFr
        ? ['Jouer au Morpion', 'Pierre-Feuille-Ciseaux', 'Deviner le nombre', 'Quiz jeux']
        : ['Play XO', 'Rock-Paper-Scissors', 'Guess the Number', 'Gaming Quiz'],
      openGamesTab: true,
    };
  }

  // Jokes
  if (/(نكته|ضحك|فكاه|joke|funny|blague|drole|مضحك)/.test(m)) {
    return {
      text: pickRandom(JOKES[lang] || JOKES.ar) + offlineNote,
      suggestions: isAr
        ? ['نكتة أخرى 😂', 'اعطيني لغز 🧠', 'العب معي أوفلاين']
        : isFr
        ? ['Autre blague 😂', 'Une énigme 🧠', 'Jouer hors-ligne']
        : ['Another joke 😂', 'Give me a riddle 🧠', 'Play offline'],
    };
  }

  // Riddles
  if (/(لغز|فزوره|الغاز|احجيه|riddle|enigme|devinette)/.test(m)) {
    const r = pickRandom(RIDDLES[lang] || RIDDLES.ar);
    return {
      text: `${r.q}\n\n${r.a}${offlineNote}`,
      suggestions: isAr
        ? ['لغز آخر 🧠', 'كويز الألعاب 🏆', 'قولي نكتة 😂']
        : isFr
        ? ['Autre énigme 🧠', 'Quiz jeux 🏆', 'Une blague 😂']
        : ['Another riddle 🧠', 'Gaming Quiz 🏆', 'Tell a joke 😂'],
    };
  }

  // Greetings & small talk
  if (/(^| )(سلام|مرحبا|اهلا|صباح|مساء|واش|راك|كيف|حالك|لباس|لاباس|hello|hi|hey|salut|bonjour|bonsoir|ca va|how are you|salam)( |$)/.test(` ${m} `)) {
    return {
      text: (isAr
        ? 'وعليكم السلام ورحمة الله! أنا بخير والحمد لله، جاهز نهدر معاك أوفلاين، نمدلك نصائح Free Fire وPUBG، ولا نلعبو جولة XO أو كويز! واش تحب نديرو؟'
        : isFr
        ? 'Salut ! Je vais super bien et je suis prêt même hors-ligne : astuces Free Fire / PUBG, blagues, ou une partie de Morpion ! Qu’est-ce qui te tente ?'
        : 'Hey there! I’m doing great and ready to hang out even offline — Free Fire & PUBG tips, jokes, riddles, or a quick match of XO or Quiz! What are we doing?') + offlineNote,
      suggestions: defaultSuggestions,
    };
  }

  // Identity
  if (/(شكون نت|من انت|اسمك|who are you|qui es tu|your name|تعرف نفسك)/.test(m)) {
    return {
      text: (isAr
        ? 'أنا KRYPTON AI — المساعد الذكي لمنصة KRYPTON FF! كي يكون النت شغال نربطك بالتحليل المباشر والبيانات الحقيقية، وكي يروح النت نخدم محلياً داخل جهازك باش نجاوبك ونلعب معاك بدون انقطاع!'
        : isFr
        ? 'Je suis KRYPTON AI, l’assistant de KRYPTON FF ! En ligne j’accède au diagnostic direct, et hors-ligne je continue à discuter et jouer localement sur ton appareil.'
        : 'I’m KRYPTON AI, the assistant for KRYPTON FF! Online I connect to live diagnostics, and offline I run right inside your browser so we can chat and play anytime.') + offlineNote,
      suggestions: defaultSuggestions,
    };
  }

  // Thanks
  if (/(شكرا|يعطيك الصحه|بارك|صحيت|مرسي|thanks|thank you|merci)/.test(m)) {
    return {
      text: isAr
        ? 'بلا مزية خويا/أختي! ديما في الخدمة حتى بلا نت 😄 إذا حبيت تلعب معايا ولا تسقسي على أي حاجة أنا هنا.'
        : isFr
        ? 'Avec plaisir ! Toujours là même hors-ligne 😄 Dis-moi si tu veux jouer ou poser une autre question.'
        : 'Anytime! Always here for you even offline 😄 Let me know if you want to play a game or ask anything else.',
      suggestions: defaultSuggestions,
    };
  }

  // Free Fire headshot / sensitivity tips
  if (/(هيدشوت|حساسيه|sensi|dpi|headshot|اعدادات فري|aim|ايم)/.test(m)) {
    return {
      text: (isAr
        ? '🎯 نصائح إعدادات هيدشوت متوازنة في Free Fire:\n• عام (General): 95 – 100\n• نقطة حمراء (Red Dot): 85 – 95\n• سكوب 2x: 80 – 90\n• سكوب 4x: 70 – 85\n• زر إطلاق النار: بين 48% و55% ومرفوع بشكل مناسب لإصبعك.\n• درّب السحب الخفيف للأعلى في وضع التدريب 5 دقائق قبل أي رنك!'
        : isFr
        ? '🎯 Base de sensibilité Headshot Free Fire :\n• Général : 95 – 100\n• Point rouge : 85 – 95\n• Scope 2x : 80 – 90\n• Scope 4x : 70 – 85\n• Bouton tir : 48 % – 55 %. Entraîne le léger glissement vers le haut en mode Entraînement !'
        : '🎯 Balanced Free Fire headshot sensitivity baseline:\n• General: 95 – 100\n• Red Dot: 85 – 95\n• 2x Scope: 80 – 90\n• 4x Scope: 70 – 85\n• Fire button size: 48% – 55%. Practice light upward drag shots in Training Mode!') + offlineNote,
      verifiedFacts: isAr
        ? ['دليل أوفلاين محفوظ محلياً', 'تناسب معظم الهواتف المتوسطة']
        : undefined,
      suggestions: isAr
        ? ['أفضل أسلحة Free Fire', 'أفضل شخصيات للبوش', 'كويز الألعاب 🏆']
        : isFr
        ? ['Meilleures armes FF', 'Meilleurs personnages', 'Quiz jeux 🏆']
        : ['Best FF weapons', 'Best rank characters', 'Gaming Quiz 🏆'],
    };
  }

  // Free Fire characters / weapons / rank
  if (/(شخصي|character|alok|orion|dimitri|tatsuya|بوش|رنك|بويا|rank|booyah)/.test(m)) {
    return {
      text: (isAr
        ? '🔥 أفضل نصائح للبوش والبويا في Free Fire:\n• كومبو هجومي: Tatsuya + Kelly + Hayato + Maxim.\n• كومبو صمود: Dimitri + Sonia + Nairi + Jota (أو Kapella).\n• في الزون الأخير لا تدخل مكشوفاً: تحرك دائماً ومعك 3+ جلو وول وحاول أخذ الـ High Ground.'
        : isFr
        ? '🔥 Conseils Rank Push / Booyah Free Fire :\n• Combo rush : Tatsuya + Kelly + Hayato + Maxim.\n• Combo survie : Dimitri + Nairi + Jota + Kapella.\n• Garde toujours 3+ murs de glace et vise la hauteur dans le dernier cercle.'
        : '🔥 Top Free Fire rank push & Booyah tips:\n• Rush combo: Tatsuya + Kelly + Hayato + Maxim.\n• Survival combo: Dimitri + Nairi + Jota + Kapella.\n• Always keep 3+ Gloo Walls and rotate early for high ground.') + offlineNote,
      suggestions: defaultSuggestions,
    };
  }

  // Weapons FF & PUBG
  if (/(سلاح|اسلحه|weapon|gun|arme|m416|awm|m1887|mp40|akm|pubg|ببجي|ببج|جيرو|gyro|ارنجل|erangel)/.test(m)) {
    return {
      text: (isAr
        ? '⚔️ أقوى تشكيلات الأسلحة (دليل أوفلاين):\n• Free Fire: للمسافات القريبة M1887 أو MP40، وللمتوسطة/البعيدة Scar أو Woodpecker أو AWM.\n• PUBG Mobile: الثنائي الذهبي M416 + AKM (أو Beryl/AWM)، ومع تفعيل الجيروسكوب للتحكم بالارتداد تصبح إصابة الهدف أسهل بكثير!'
        : isFr
        ? '⚔️ Meilleurs combos d’armes :\n• Free Fire : M1887 / MP40 au corps-à-corps + Scar / Woodpecker / AWM à distance.\n• PUBG Mobile : M416 + AKM (ou AWM). Le gyroscope aide énormément à contrôler le recul !'
        : '⚔️ Strongest weapon loadouts:\n• Free Fire: M1887 / MP40 up close + Scar / Woodpecker / AWM at range.\n• PUBG Mobile: M416 + AKM (or AWM). Enabling gyroscope makes recoil control dramatically smoother!') + offlineNote,
      suggestions: isAr
        ? ['إعدادات هيدشوت Free Fire', 'كويز الألعاب 🏆', 'العب معي XO']
        : isFr
        ? ['Sensibilité Free Fire', 'Quiz jeux 🏆', 'Jouer au Morpion']
        : ['Free Fire headshot settings', 'Gaming Quiz 🏆', 'Play XO'],
    };
  }

  // Platform help: offline capabilities, errors, points, DNA, likes
  if (/(503|504|403|429|vpn|خطا|error|erreur|مشكله)/.test(m)) {
    return {
      text: (isAr
        ? '🛠️ تشخيص سريع لأشهر الأخطاء (بدون نت):\n• 503 / 504: خادم الفحص مزدحم مؤقتاً أو انتهت المهلة — انتظر لحظات وأعد المحاولة.\n• 403 / VPN: عطّل الـ VPN إن كان مفعلاً وتأكد من صحة UID والمنطقة.\n• 429: وصلت للحد المؤقت للطلبات — انتظر قليلاً.\n• بدون إنترنت: الفحص والإعجابات والشكاوى تتطلب نت، بينما التصفح والدردشة والألعاب تعمل هنا دائماً!'
        : isFr
        ? '🛠️ Diagnostic rapide des erreurs :\n• 503 / 504 : serveur occupé ou délai dépassé — réessayez dans un instant.\n• 403 / VPN : désactivez le VPN et vérifiez l’UID et la région.\n• 429 : limite temporaire atteinte — patientez quelques secondes.\n• Hors-ligne : vérifications/Likes/tickets nécessitent internet.'
        : '🛠️ Quick error guide:\n• 503 / 504: Upstream check server busy or timed out — retry shortly.\n• 403 / VPN: Disable VPN if active and double-check UID & region.\n• 429: Temporary rate limit reached — wait a moment.\n• Offline: Live checks, likes, and tickets need internet, while browsing, chat & games work offline!') + offlineNote,
      suggestions: defaultSuggestions,
    };
  }

  if (/(نقاط|احاله|referral|points|parrain|dna|بطاقه|لايك|اعجاب|like)/.test(m)) {
    return {
      text: (isAr
        ? '💎 ملخص نظام KRYPTON FF:\n• كل إحالة ناجحة تمنح نقاطاً في المحفظة (+10 نقاط حسب إعدادات المنصة).\n• بطاقة KRYPTON DNA تُنشأ من نتيجة فحص حساب Free Fire أو PUBG عبر النقاط.\n• خدمة زيادة إعجابات Free Fire متاحة داخل واجهة الفاحص عند عودة الاتصال بالإنترنت.'
        : isFr
        ? '💎 Résumé KRYPTON FF :\n• Le parrainage ajoute des points bonus dans votre portefeuille.\n• Les cartes KRYPTON DNA se créent après une vérification Free Fire ou PUBG.\n• Les Likes Free Fire et les vérifications nécessitent une connexion internet.'
        : '💎 KRYPTON FF quick summary:\n• Successful referrals credit bonus points to your wallet.\n• KRYPTON DNA cards are minted from verified Free Fire or PUBG lookup results.\n• Free Fire Likes and live checks require an active internet connection.') + offlineNote,
      suggestions: defaultSuggestions,
    };
  }

  if (/(نت|انترنت|اوفلاين|offline|hors-ligne|اتصال)/.test(m)) {
    return {
      text: isAr
        ? '📡 نعم! هذا الموقع يدعم العمل بدون نت:\n✅ متاح أوفلاين: تصفح الواجهة، المحادثة معي، نصائح Free Fire/PUBG، و4 ألعاب أوفلاين.\n🌐 يحتاج نت: فحص الحسابات المباشر، زيادة الإعجابات، إصدار بطاقات DNA، تسجيل الدخول، وإرسال الشكاوى.'
        : isFr
        ? '📡 Oui ! Le site fonctionne hors-ligne :\n✅ Dispo hors-ligne : navigation, chat IA local, astuces FF/PUBG et 4 mini-jeux.\n🌐 Nécessite internet : vérifications UID, Likes, cartes DNA, connexion et tickets.'
        : '📡 Yes! The site supports offline mode:\n✅ Available offline: browsing the app, local AI chat, FF/PUBG guides & 4 mini-games.\n🌐 Needs internet: live UID checks, Likes, DNA card minting, sign-in & support tickets.',
      suggestions: defaultSuggestions,
    };
  }

  // Friendly general fallback
  return {
    text: (isAr
      ? `سمعتك مليح! حالياً أنا في الوضع المحلي (بدون نت) وما عندي اتصال بالخادم للبحث المباشر، لكن نقدر نجاوبك على:\n• إعدادات هيدشوت وأسلحة وشخصيات Free Fire وPUBG\n• نكت وألغاز وتشخيص أخطاء (503 / 504 / 403 / 429)\n• أو نلعب مع بعض الآن XO، حجر ورقة مقص، تخمين الرقم، وكويز الألعاب! 🎮`
      : isFr
      ? `Bien reçu ! En mode local hors-ligne je n’ai pas accès au serveur, mais je peux t’aider sur :\n• Sensibilité, armes et astuces Free Fire & PUBG\n• Blagues, énigmes et codes d’erreur (503 / 504 / 403)\n• Ou jouer à 4 mini-jeux maintenant ! 🎮`
      : `Got it! In local offline mode I can’t reach the server, but I can still help with:\n• Free Fire & PUBG sensitivity, weapons & rank tips\n• Jokes, riddles & error code help (503 / 504 / 403)\n• Or play 4 offline mini-games with me right now! 🎮`) + offlineNote,
    suggestions: defaultSuggestions,
  };
}
