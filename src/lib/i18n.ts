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
    studio: string;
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
    startCheckBtn: string;
    pubgBtn: string;
    galleryBtn: string;
    packagesBadge: string;
    realResultsBadge: string;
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
  };
}

export const DICTIONARY: Record<SupportedLanguage, Translations> = {
  ar: {
    nav: {
      home: 'الرئيسية',
      checker: 'فاحص Free Fire',
      pubg: 'فاحص PUBG',
      studio: 'الاستوديو',
      gallery: 'معرض الصور',
      complaints: 'الشكاوى والدعم',
      account: 'حسابي والإعدادات',
      admin: 'لوحة الإدارة',
      signIn: 'تسجيل الدخول',
      signOut: 'تسجيل الخروج',
      installApp: 'تثبيت التطبيق',
    },
    hero: {
      eyebrow: 'منصة فحص حسابات الألعاب والهوية الرقمية',
      titlePrefix: 'اكتشف هوية حسابك في',
      titleHighlight: 'Free Fire & PUBG',
      subtitle:
        'افحص إحصائيات Free Fire وPUBG Mobile عبر معرف اللاعب (UID)، أنشئ بطاقات KRYPTON DNA الاحترافية، واطلب زيادة الإعجابات مباشرة داخل صفحة الفحص بنتائج حقيقية.',
      startCheckBtn: 'فحص حساب Free Fire',
      pubgBtn: 'فحص PUBG',
      galleryBtn: 'معرض الصور',
      packagesBadge: 'فحص فوري + بطاقات DNA + زيادة إعجابات',
      realResultsBadge: 'نتائج حقيقية من مزوّد API الرسمي دون محاكاة',
      safeInstant: 'آمن 100% — لا يطلب كلمة سر الحساب',
    },
    settings: {
      pageTitle: 'حسابي والإعدادات',
      pageSubtitle: 'إدارة ملفك الشخصي، معرّف UID المفضل، بطاقات DNA، اللغة والمظهر',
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
        'اختر بين الوضع الداكن الكلاسيكي بالأسود والذهبي أو الوضع الفاتح العاجي.',
      darkMode: 'الوضع الأسود والذهبي (Dark Mode)',
      darkModeDesc: 'الهوية الداكنة الفاخرة لـ KRYPTON FF بالأسود الفحمي واللمسات الذهبية.',
      lightMode: 'الوضع الفاتح العاجي (Light Mode)',
      lightModeDesc: 'مظهر نهاري مشرق وعالي التباين للبطاقات والنصوص مع الحفاظ على الهوية الذهبية.',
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
      close: 'إلغاء وإغلاق',
    },
  },
  en: {
    nav: {
      home: 'Home',
      checker: 'FF Checker',
      pubg: 'PUBG Checker',
      studio: 'Studio',
      gallery: 'Gallery',
      complaints: 'Support & Tickets',
      account: 'My Account',
      admin: 'Admin Dashboard',
      signIn: 'Sign In',
      signOut: 'Sign Out',
      installApp: 'Install App',
    },
    hero: {
      eyebrow: 'Free Fire Account Intelligence & Digital Identity',
      titlePrefix: 'UNLOCK YOUR',
      titleHighlight: 'GAMING IDENTITY',
      subtitle:
        'Discover every detail of your Free Fire account. Explore player statistics, account creation date, last login, equipped items, outfits, and more with KRYPTON FF.',
      startCheckBtn: 'CHECK ACCOUNT',
      pubgBtn: 'Check PUBG',
      galleryBtn: 'Media Gallery',
      packagesBadge: 'UID Checkers · KRYPTON DNA · Free Fire Likes',
      realResultsBadge: 'Real Server Responses — Zero Fake Data',
      safeInstant: '100% Safe — Never Asks For Passwords',
    },
    settings: {
      pageTitle: 'My Account & Settings',
      pageSubtitle: 'Manage your profile, favorite UID, DNA cards, language, and theme',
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
        'Choose between Dark Black & Gold mode or bright Ivory Light mode.',
      darkMode: 'Black & Gold (Dark Mode)',
      darkModeDesc: 'Signature KRYPTON FF dark surface with refined gold accents.',
      lightMode: 'Ivory Light (Light Mode)',
      lightModeDesc: 'High-contrast bright ivory surfaces with crisp gold accents.',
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
    },
  },
  fr: {
    nav: {
      home: 'Accueil',
      checker: 'Vérif. Free Fire',
      pubg: 'Vérif. PUBG',
      studio: 'Studio',
      gallery: 'Galerie',
      complaints: 'Support',
      account: 'Mon Compte',
      admin: 'Admin',
      signIn: 'Se connecter',
      signOut: 'Se déconnecter',
      installApp: 'Installer',
    },
    hero: {
      eyebrow: 'Vérificateur Gaming & Identité Numérique',
      titlePrefix: 'RÉVÉLEZ VOTRE',
      titleHighlight: 'IDENTITÉ GAMING',
      subtitle:
        'Inspectez les comptes Free Fire et PUBG Mobile via UID, créez des cartes KRYPTON DNA et envoyez des Likes Free Fire (25 / 50 / 100) directement depuis le vérificateur.',
      startCheckBtn: 'Vérifier Free Fire',
      pubgBtn: 'Vérifier PUBG',
      galleryBtn: 'Galerie',
      packagesBadge: 'Vérificateurs UID · KRYPTON DNA · Likes FF',
      realResultsBadge: 'Réponses API réelles — Zéro simulation',
      safeInstant: '100% Sécurisé — Aucun mot de passe demandé',
    },
    settings: {
      pageTitle: 'Mon Compte & Paramètres',
      pageSubtitle: 'Gérez votre profil, UID favori, cartes DNA, langue et thème',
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
        'Choisissez entre le mode Sombre Noir & Or ou le mode Clair Ivoire.',
      darkMode: 'Mode Noir & Or (Dark)',
      darkModeDesc: 'Identité sombre KRYPTON FF avec touches dorées.',
      lightMode: 'Mode Ivoire Clair (Light)',
      lightModeDesc: 'Surfaces lumineuses à contraste élevé et accents dorés.',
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
    },
  },
};

const LANG_STORAGE_KEY = 'krypton_lang';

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

const THEME_STORAGE_KEY = 'krypton_theme';

export function getStoredTheme(): SupportedTheme {
  if (typeof window === 'undefined') return 'dark';
  try {
    const item = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (item === 'light' || item === 'dark') return item;
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) {
      return 'light';
    }
  } catch {
    // ignore
  }
  return 'dark';
}

export function getExplicitStoredTheme(): SupportedTheme | null {
  if (typeof window === 'undefined') return null;
  try {
    const item = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (item === 'light' || item === 'dark') return item;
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

export function applyHtmlAttributes(lang: SupportedLanguage, theme: SupportedTheme = 'dark') {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.lang = lang;
  root.dir = lang === 'ar' ? 'rtl' : 'ltr';

  if (theme === 'light') {
    root.classList.remove('dark');
    root.classList.remove('theme-dark');
    root.classList.add('light');
    root.classList.add('theme-light');
  } else {
    root.classList.remove('light');
    root.classList.remove('theme-light');
    root.classList.add('dark');
    root.classList.add('theme-dark');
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
