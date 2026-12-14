import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';

export type SupportedLanguage = 'ar' | 'en' | 'fr';
export type SupportedTheme = 'dark' | 'light';

export interface Translations {
  nav: {
    home: string;
    checker: string;
    pubg: string;
    topup: string;
    payment: string;
    gallery: string;
    complaints: string;
    account: string;
    admin: string;
    signIn: string;
    signOut: string;
    installApp: string;
  };
  hero: {
    eyebrow: string;
    titlePrefix: string;
    titleHighlight: string;
    subtitle: string;
    checkAccountBtn: string;
    buyDiamondsBtn: string;
    algeriaService: string;
    flexyReady: string;
    safeInstant: string;
  };
  settings: {
    pageTitle: string;
    pageSubtitle: string;
    backToHome: string;
    profileTab: string;
    profileDesc: string;
    changeAvatar: string;
    uploadingAvatar: string;
    uploadHint: string;
    defaultAvatars: string;
    displayName: string;
    displayNamePlaceholder: string;
    email: string;
    emailReadOnlyNotice: string;
    favoriteUid: string;
    favoriteUidPlaceholder: string;
    accountStatus: string;
    active: string;
    suspended: string;
    verified: string;
    unverified: string;
    authProvider: string;
    joinedAt: string;
    languageTitle: string;
    languageDesc: string;
    arabic: string;
    english: string;
    french: string;
    appearanceTitle: string;
    appearanceDesc: string;
    darkMode: string;
    darkModeDesc: string;
    lightMode: string;
    lightModeDesc: string;
    saveChanges: string;
    saving: string;
    savedSuccessfully: string;
    errorSaving: string;
    signOutConfirm: string;
  };
  common: {
    loading: string;
    success: string;
    error: string;
    cancel: string;
    confirm: string;
    close: string;
    dzd: string;
    diamonds: string;
  };
}

export const DICTIONARY: Record<SupportedLanguage, Translations> = {
  ar: {
    nav: {
      home: 'الرئيسية',
      checker: 'فحص الحساب',
      pubg: 'PUBG Mobile',
      topup: 'شحن الجواهر',
      payment: 'الدفع فليكسي',
      gallery: 'المعرض',
      complaints: 'الشكاوى والدعم',
      account: 'حسابي والإعدادات',
      admin: 'لوحة الإدارة',
      signIn: 'تسجيل الدخول',
      signOut: 'تسجيل الخروج',
      installApp: 'تثبيت التطبيق',
    },
    hero: {
      eyebrow: 'منصة Free Fire المعتمدة في الجزائر',
      titlePrefix: 'طوّر حسابك وأشحن',
      titleHighlight: 'جواهر Free Fire فوراً',
      subtitle:
        'المنصة الجزائرية الأولى لفحص إحصائيات حسابات Free Fire بالـ UID وشحن الجواهر بالدينار الجزائري عبر فليكسي أوريدو (Flexy Ooredoo) مع معالجة آمنة وسريعة.',
      checkAccountBtn: 'فحص الحساب بالـ UID',
      buyDiamondsBtn: 'شحن الجواهر بالدينار',
      algeriaService: 'دفع محلي بالدينار الجزائري (DZD)',
      flexyReady: 'شحن فليكسي أوريدو اليدوي الموثوق',
      safeInstant: 'فحص فوري بدون طلب كلمة سر الحساب',
    },
    settings: {
      pageTitle: 'حسابي والإعدادات',
      pageSubtitle: 'إدارة ملفك الشخصي، تفضيلات العرض، اللغة والسطوع',
      backToHome: 'العودة إلى الصفحة الرئيسية',
      profileTab: 'الملف الشخصي',
      profileDesc: 'صورتك واسمك الظاهر في منصة KRYPTON FF',
      changeAvatar: 'تغيير الصورة الشخصية',
      uploadingAvatar: 'جاري رفع ومعالجة الصورة...',
      uploadHint: 'الصيغ المدعومة: PNG, JPG, WEBP, GIF (الحد الأقصى 3 ميجابايت)',
      defaultAvatars: 'أو اختر صورة رمزية من المجموعة:',
      displayName: 'اسم العرض (الاسم الشخصي)',
      displayNamePlaceholder: 'أدخل اسم العرض الخاص بك',
      email: 'البريد الإلكتروني المسجّل',
      emailReadOnlyNotice: 'البريد الإلكتروني مرتبط بحسابك وغير قابل للتعديل من هذه الصفحة لأسباب أمنية.',
      favoriteUid: 'معرّف Free Fire المفضل (UID)',
      favoriteUidPlaceholder: 'أدخل معرف الحساب المكون من 6-12 رقماً',
      accountStatus: 'حالة الحساب',
      active: 'نشط',
      suspended: 'معلّق',
      verified: 'بريد مؤكد',
      unverified: 'غير مؤكد',
      authProvider: 'طريقة التسجيل',
      joinedAt: 'تاريخ الانضمام',
      languageTitle: 'إعدادات اللغة',
      languageDesc: 'اختر لغة المنصة المفضلة، سيتم تطبيقها وتغيير اتجاه العرض تلقائياً',
      arabic: 'العربية (Arabic)',
      english: 'English (الإنجليزية)',
      french: 'Français (الفرنسية)',
      appearanceTitle: 'إعدادات السطوع والمظهر',
      appearanceDesc:
        'اختر بين الوضع الأسود والأبيض. الخلفية ثلاثية الأبعاد التفاعلية تظل نشطة ومتحركة دائماً في كلا الوضعين.',
      darkMode: 'الوضع الأسود (Dark Mode)',
      darkModeDesc: 'الهوية الداكنة الكلاسيكية لـ KRYPTON FF مع لمسات النيون والكربون.',
      lightMode: 'الوضع الأبيض (Light Mode)',
      lightModeDesc: 'مظهر نهاري مشرق وعالي التباين للبطاقات والنصوص مع استمرار الخلفية المتحركة.',
      saveChanges: 'حفظ التغييرات',
      saving: 'جاري الحفظ...',
      savedSuccessfully: 'تم حفظ تعديلات الملف الشخصي والتفضيلات بنجاح!',
      errorSaving: 'تعذّر حفظ التعديلات، يرجى التحقق من الاتصال والمحاولة ثانية.',
      signOutConfirm: 'هل أنت متأكد من رغبتك في تسجيل الخروج؟',
    },
    common: {
      loading: 'جاري التحميل...',
      success: 'تم بنجاح',
      error: 'حدث خطأ',
      cancel: 'إلغاء',
      confirm: 'تأكيد',
      close: 'إغلاق',
      dzd: 'د.ج',
      diamonds: 'جوهرة',
    },
  },
  en: {
    nav: {
      home: 'Home',
      checker: 'Account Checker',
      pubg: 'PUBG Mobile',
      topup: 'Diamond Top-Up',
      payment: 'Flexy Payment',
      gallery: 'Gallery',
      complaints: 'Support & Tickets',
      account: 'My Account & Settings',
      admin: 'Admin Dashboard',
      signIn: 'Sign In',
      signOut: 'Sign Out',
      installApp: 'Install App',
    },
    hero: {
      eyebrow: 'Authorized Free Fire Hub in Algeria',
      titlePrefix: 'POWER UP YOUR GAME WITH',
      titleHighlight: 'INSTANT DIAMONDS',
      subtitle:
        'The premier Algerian platform for checking Free Fire account statistics by UID and topping up diamonds in Algerian Dinars with manual Flexy Ooredoo verification.',
      checkAccountBtn: 'INSPECT ACCOUNT UID',
      buyDiamondsBtn: 'BUY DIAMONDS (DZD)',
      algeriaService: 'Local Algerian DZD Payment',
      flexyReady: 'Flexy Ooredoo Fast Manual Verification',
      safeInstant: '100% Safe — Never Asks For Game Passwords',
    },
    settings: {
      pageTitle: 'My Account & Settings',
      pageSubtitle: 'Manage your profile, display preferences, language, and theme',
      backToHome: 'Back to Home',
      profileTab: 'Personal Profile',
      profileDesc: 'Your avatar and display name on KRYPTON FF',
      changeAvatar: 'Change Profile Picture',
      uploadingAvatar: 'Uploading & processing image...',
      uploadHint: 'Supported formats: PNG, JPG, WEBP, GIF (Max file size 3MB)',
      defaultAvatars: 'Or select a quick gamer avatar:',
      displayName: 'Display Name',
      displayNamePlaceholder: 'Enter your display name',
      email: 'Registered Email',
      emailReadOnlyNotice: 'Your email address is tied to your account and is read-only for security.',
      favoriteUid: 'Favorite Free Fire UID',
      favoriteUidPlaceholder: 'Enter 6–12 digit player UID',
      accountStatus: 'Account Status',
      active: 'Active',
      suspended: 'Suspended',
      verified: 'Verified',
      unverified: 'Unverified',
      authProvider: 'Sign-In Method',
      joinedAt: 'Member Since',
      languageTitle: 'Language Preferences',
      languageDesc: 'Choose your language; the entire interface and layout direction will update',
      arabic: 'العربية (Arabic)',
      english: 'English',
      french: 'Français (French)',
      appearanceTitle: 'Appearance & Theme',
      appearanceDesc:
        'Choose Dark or Light mode. The interactive 3D background stays active and animating smoothly in both modes.',
      darkMode: 'Dark Mode (Night)',
      darkModeDesc: 'Classic KRYPTON FF deep carbon background with vibrant neon accents.',
      lightMode: 'Light Mode (Bright)',
      lightModeDesc: 'Bright, high-contrast cards and typography while preserving the live 3D animation.',
      saveChanges: 'Save Changes',
      saving: 'Saving...',
      savedSuccessfully: 'Profile and preferences updated successfully!',
      errorSaving: 'Failed to save changes. Please check your connection and try again.',
      signOutConfirm: 'Are you sure you want to sign out?',
    },
    common: {
      loading: 'Loading...',
      success: 'Success',
      error: 'Error',
      cancel: 'Cancel',
      confirm: 'Confirm',
      close: 'Close',
      dzd: 'DZD',
      diamonds: 'Diamonds',
    },
  },
  fr: {
    nav: {
      home: 'Accueil',
      checker: 'Vérificateur UID',
      pubg: 'PUBG Mobile',
      topup: 'Recharge Diamants',
      payment: 'Paiement Flexy',
      gallery: 'Galerie',
      complaints: 'Support & Réclamations',
      account: 'Mon Compte & Paramètres',
      admin: 'Tableau de bord Admin',
      signIn: 'Se connecter',
      signOut: 'Se déconnecter',
      installApp: 'Installer l’application',
    },
    hero: {
      eyebrow: 'Plateforme Free Fire officielle en Algérie',
      titlePrefix: 'BOOSTEZ VOTRE JEU AVEC DES',
      titleHighlight: 'DIAMANTS INSTANTANÉS',
      subtitle:
        'La première plateforme algérienne pour vérifier les statistiques de compte Free Fire par UID et recharger des diamants en Dinars Algériens via Flexy Ooredoo.',
      checkAccountBtn: 'VÉRIFIER LE COMPTE UID',
      buyDiamondsBtn: 'ACHETER DES DIAMANTS (DZD)',
      algeriaService: 'Paiement local en DZD',
      flexyReady: 'Recharge vérifiée Flexy Ooredoo',
      safeInstant: '100% Sécurisé — Aucun mot de passe demandé',
    },
    settings: {
      pageTitle: 'Mon Compte & Paramètres',
      pageSubtitle: 'Gérez votre profil, vos préférences d’affichage, langue et thème',
      backToHome: 'Retour à l’accueil',
      profileTab: 'Profil Personnel',
      profileDesc: 'Votre avatar et nom d’affichage sur KRYPTON FF',
      changeAvatar: 'Changer la photo de profil',
      uploadingAvatar: 'Téléversement et traitement en cours...',
      uploadHint: 'Formats acceptés : PNG, JPG, WEBP, GIF (Max 3 Mo)',
      defaultAvatars: 'Ou choisissez un avatar gamer prédéfini :',
      displayName: 'Nom d’affichage',
      displayNamePlaceholder: 'Entrez votre nom d’affichage',
      email: 'Adresse e-mail enregistrée',
      emailReadOnlyNotice: 'Votre e-mail est lié à votre compte et ne peut pas être modifié.',
      favoriteUid: 'UID Free Fire favori',
      favoriteUidPlaceholder: 'Entrez l’UID de 6 à 12 chiffres',
      accountStatus: 'Statut du compte',
      active: 'Actif',
      suspended: 'Suspendu',
      verified: 'Vérifié',
      unverified: 'Non vérifié',
      authProvider: 'Méthode d’authentification',
      joinedAt: 'Membre depuis',
      languageTitle: 'Paramètres de langue',
      languageDesc: 'Choisissez votre langue ; toute l’interface et la direction s’ajusteront automatiquement',
      arabic: 'العربية (Arabe)',
      english: 'English (Anglais)',
      french: 'Français',
      appearanceTitle: 'Luminosité & Apparence',
      appearanceDesc:
        'Choisissez le mode Sombre ou Clair. L’arrière-plan 3D animé reste toujours actif et fluide dans les deux modes.',
      darkMode: 'Mode Sombre (Dark)',
      darkModeDesc: 'Identité sombre KRYPTON FF originale avec des accents néons cyberpunk.',
      lightMode: 'Mode Clair (Light)',
      lightModeDesc: 'Cartes lumineuses à contraste élevé avec arrière-plan 3D en direct préservé.',
      saveChanges: 'Enregistrer les modifications',
      saving: 'Enregistrement...',
      savedSuccessfully: 'Profil et préférences enregistrés avec succès !',
      errorSaving: 'Échec de l’enregistrement. Veuillez vérifier votre connexion.',
      signOutConfirm: 'Êtes-vous sûr de vouloir vous déconnecter ?',
    },
    common: {
      loading: 'Chargement...',
      success: 'Succès',
      error: 'Erreur',
      cancel: 'Annuler',
      confirm: 'Confirmer',
      close: 'Fermer',
      dzd: 'DZD',
      diamonds: 'Diamants',
    },
  },
};

const LANG_STORAGE_KEY = 'krypton_lang';
const THEME_STORAGE_KEY = 'krypton_theme';

export function getStoredLang(): SupportedLanguage {
  if (typeof window === 'undefined') return 'ar';
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'ar' || saved === 'en' || saved === 'fr') return saved;
  } catch {
    // ignore
  }
  return 'ar';
}

export function setStoredLang(lang: SupportedLanguage) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // ignore
  }
}

export function getStoredTheme(): SupportedTheme {
  if (typeof window === 'undefined') return 'dark';
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore
  }
  return 'dark';
}

export function getExplicitStoredTheme(): SupportedTheme | null {
  if (typeof window === 'undefined') return null;
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore
  }
  return null;
}

export function setStoredTheme(theme: SupportedTheme) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // ignore
  }
}

export function applyHtmlAttributes(lang: SupportedLanguage, theme: SupportedTheme) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.lang = lang;
  root.dir = lang === 'ar' ? 'rtl' : 'ltr';

  if (theme === 'light') {
    root.classList.add('theme-light');
    root.classList.remove('dark');
    root.classList.remove('theme-dark');
  } else {
    root.classList.add('dark');
    root.classList.add('theme-dark');
    root.classList.remove('theme-light');
  }
}

interface I18nContextValue {
  lang: SupportedLanguage;
  setLang: (lang: SupportedLanguage) => void;
  theme: SupportedTheme;
  setTheme: (theme: SupportedTheme) => void;
  dir: 'rtl' | 'ltr';
  t: Translations;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'ar',
  setLang: () => {},
  theme: 'dark',
  setTheme: () => {},
  dir: 'rtl',
  t: DICTIONARY.ar,
});

export function I18nProvider({
  children,
  initialLang,
  initialTheme,
}: {
  children: React.ReactNode;
  initialLang?: SupportedLanguage;
  initialTheme?: SupportedTheme;
}) {
  const [lang, setLangState] = useState<SupportedLanguage>(
    () => initialLang || getStoredLang()
  );
  const [theme, setThemeState] = useState<SupportedTheme>(
    () => initialTheme || getStoredTheme()
  );

  const setLang = useCallback((nextLang: SupportedLanguage) => {
    setLangState(nextLang);
    setStoredLang(nextLang);
    applyHtmlAttributes(nextLang, theme);
  }, [theme]);

  const setTheme = useCallback((nextTheme: SupportedTheme) => {
    setThemeState(nextTheme);
    setStoredTheme(nextTheme);
    applyHtmlAttributes(lang, nextTheme);
  }, [lang]);

  useEffect(() => {
    applyHtmlAttributes(lang, theme);
  }, [lang, theme]);

  const value: I18nContextValue = {
    lang,
    setLang,
    theme,
    setTheme,
    dir: lang === 'ar' ? 'rtl' : 'ltr',
    t: DICTIONARY[lang] || DICTIONARY.ar,
  };

  return React.createElement(I18nContext.Provider, { value }, children);
}

export function useI18n() {
  return useContext(I18nContext);
}
