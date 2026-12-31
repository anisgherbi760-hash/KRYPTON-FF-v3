import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Code2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Play,
  Plus,
  RefreshCw,
  RotateCw,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Trash2,
  Zap,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiUrl, getAuthHeaders, readJsonSafe } from '../lib/api.ts';
import { useI18n, type SupportedLanguage } from '../lib/i18n.ts';
import type {
  AuthUser,
  DeveloperPortalPayload,
  GatewayKeyRow,
  GatewayScope,
} from '../types/krypton.ts';

interface DevelopersPageProps {
  currentUser: AuthUser | null;
  authToken: string | null;
  onRequireAuth: (mode: 'login' | 'register', notice?: string) => void;
  onBackToHome: () => void;
}

type ExpiryPreset = 'never' | '7d' | '30d' | '90d' | 'custom';
type CodeSnippetLang = 'curl' | 'javascript' | 'python';
type LogFilter = 'all' | 'success' | 'errors';
type PlaygroundEndpoint = '/api/v1/health' | '/api/v1/freefire/account' | '/api/v1/pubg/account';

interface LiveTestOutput {
  ok: boolean;
  status: number;
  statusText: string;
  endpoint: string;
  latencyMs: number;
  headers: {
    limit: string | null;
    remaining: string | null;
    reset: string | null;
    retryAfter: string | null;
  };
  body: unknown;
}

type ConfirmAction =
  | { keyId: string; type: 'revoke' | 'regenerate' | 'delete' }
  | null;

const SCOPE_META: Record<
  GatewayScope,
  {
    label: Record<SupportedLanguage, string>;
    desc: Record<SupportedLanguage, string>;
  }
> = {
  'freefire:read': {
    label: { ar: 'فحص Free Fire', en: 'Free Fire Read', fr: 'Lecture Free Fire' },
    desc: {
      ar: 'قراءة بيانات حسابات Free Fire عبر UID',
      en: 'Read Free Fire player profiles via UID',
      fr: 'Lire les profils Free Fire par UID',
    },
  },
  'pubg:read': {
    label: { ar: 'فحص PUBG', en: 'PUBG Read', fr: 'Lecture PUBG' },
    desc: {
      ar: 'قراءة إحصائيات وحسابات PUBG Mobile',
      en: 'Read PUBG Mobile player stats and rank',
      fr: 'Lire les statistiques PUBG Mobile',
    },
  },
  'stats:read': {
    label: { ar: 'صحة البوابة والإحصاءات', en: 'Stats & Health', fr: 'Santé & Stats' },
    desc: {
      ar: 'فحص حالة الخدمة ونقطة /api/v1/health',
      en: 'Access gateway health check and service status',
      fr: 'Accès au statut /api/v1/health',
    },
  },
};

function computeExpiryIso(preset: ExpiryPreset, customValue: string): string | null {
  if (preset === 'never') return null;
  const now = Date.now();
  if (preset === '7d') return new Date(now + 7 * 86_400_000).toISOString();
  if (preset === '30d') return new Date(now + 30 * 86_400_000).toISOString();
  if (preset === '90d') return new Date(now + 90 * 86_400_000).toISOString();
  if (preset === 'custom' && customValue.trim()) {
    const parsed = Date.parse(customValue);
    if (Number.isFinite(parsed)) {
      return new Date(parsed).toISOString();
    }
  }
  return null;
}

function formatDateTime(iso: string | null | undefined, lang: SupportedLanguage): string {
  if (!iso) {
    return lang === 'ar' ? 'لا يوجد' : lang === 'fr' ? 'Aucun' : 'Never';
  }
  try {
    const locale = lang === 'ar' ? 'ar-EG' : lang === 'fr' ? 'fr-FR' : 'en-US';
    return new Date(iso).toLocaleString(locale, {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function DevelopersPage({
  currentUser,
  authToken,
  onRequireAuth,
  onBackToHome,
}: DevelopersPageProps) {
  const { lang, dir } = useI18n();
  const isAr = lang === 'ar';
  const isFr = lang === 'fr';

  const txt = useMemo(() => {
    if (isAr) {
      return {
        badge: 'بوابة المطورين الرسمية',
        title: 'KRYPTON Developer API',
        subtitle:
          'اربط تطبيقاتك، بوتاتك، ولوحاتك البرمجية بخدمات فحص حسابات Free Fire وPUBG Mobile عبر واجهة REST آمنة ومراقبة الحدود لحظياً.',
        backHome: 'العودة للرئيسية',
        baseUrl: 'الرابط الأساسي للـ API',
        authMethod: 'ترويسة المصادقة',
        servicesTitle: 'خدمات API المتاحة',
        servicesSub: 'نقاط نهاية سريعة بصيغة JSON مع failover تلقائي وحدود استخدام دقيقة لكل مفتاح.',
        ffServiceTitle: 'واجهة فحص حسابات Free Fire',
        ffServiceDesc: 'استرجاع ملف اللاعب الكامل، المستوى، الإعجابات، الرتب، العشيرة، وحالة الحساب عبر UID والمنطقة.',
        pubgServiceTitle: 'واجهة فحص حسابات PUBG Mobile',
        pubgServiceDesc: 'جلب بيانات اللاعب في PUBG Mobile، الرتبة، النقاط، والمعلومات الأساسية حسب المعرف والمنطقة.',
        healthServiceTitle: 'نقطة فحص الجاهزية والصحة',
        healthServiceDesc: 'التحقق من توفر بوابة KRYPTON API وزمن الاستجابة وحالة المفتاح وحدود الطلبات.',
        keysSectionTitle: 'إدارة مفاتيح API الخاصة بك',
        keysSectionSub: 'أنشئ مفاتيح خاصة بحسابك، حدد الصلاحيات وحد الطلبات في الدقيقة، وقم بإلغاء أو تجديد أي مفتاح فوراً.',
        guestTitle: 'سجّل الدخول لإنشاء وإدارة مفاتيح API',
        guestDesc:
          'يمكنك استعراض توثيق الـ API والأمثلة أدناه كزائر، ولتوليد مفاتيحك الخاصة ومتابعة سجل الطلبات والاستهلاك سجّل الدخول إلى حسابك.',
        signInBtn: 'تسجيل الدخول',
        registerBtn: 'إنشاء حساب جديد',
        createKeyTitle: 'إنشاء مفتاح API جديد',
        keyNameLabel: 'اسم المفتاح',
        keyNamePlaceholder: 'مثال: Discord Clan Bot',
        keyDescLabel: 'وصف الاستخدام (اختياري)',
        keyDescPlaceholder: 'وصف مختصر للتطبيق أو البوت الذي يستخدم هذا المفتاح',
        scopesLabel: 'الصلاحيات (Scopes)',
        rateLimitLabel: 'حد الطلبات / دقيقة',
        expiryLabel: 'مدة الصلاحية',
        expiryNever: 'بدون انتهاء',
        expiry7d: '7 أيام',
        expiry30d: '30 يوماً',
        expiry90d: '90 يوماً',
        expiryCustom: 'تاريخ مخصص',
        createBtn: 'توليد مفتاح API',
        creatingBtn: 'جاري التوليد...',
        oneTimeBannerTitle: 'احفظ مفتاحك السري الآن — يُعرض لمرة واحدة فقط',
        oneTimeBannerSub: 'لن تتمكن من رؤية المفتاح الكامل مرة أخرى بعد إغلاق هذا التنبيه لأسباب أمنية.',
        testThisKey: 'تجربة المفتاح الآن',
        dismiss: 'إخفاء التنبيه',
        statTotalKeys: 'إجمالي المفاتيح',
        statActiveKeys: 'المفاتيح النشطة',
        statRequests: 'إجمالي الطلبات',
        statSuccessRate: 'نسبة النجاح',
        statLatency: 'متوسط الاستجابة',
        noKeysTitle: 'لا توجد مفاتيح API في حسابك بعد',
        noKeysDesc: 'استخدم النموذج أعلاه لإنشاء أول مفتاح API وتحديد صلاحياته.',
        createdLabel: 'تاريخ الإنشاء',
        expiresLabel: 'تاريخ الانتهاء',
        lastUsedLabel: 'آخر استخدام',
        quotaLabel: 'الطلبات المتبقية بالدقيقة',
        totalUsageLabel: 'إجمالي الاستهلاك',
        enableAction: 'تفعيل',
        disableAction: 'تعطيل',
        regenerateAction: 'تجديد المفتاح',
        revokeAction: 'إلغاء نهائي',
        deleteAction: 'حذف',
        confirmRevoke: 'تأكيد الإلغاء النهائي؟ سيتم إيقاف المفتاح فوراً.',
        confirmRegenerate: 'تأكيد التجديد؟ سيتم إلغاء المفتاح القديم وإصدار مفتاح جديد فوراً.',
        confirmDelete: 'تأكيد حذف سجل هذا المفتاح؟',
        confirmYes: 'نعم، نفّذ',
        cancel: 'إلغاء',
        statusActive: 'نشط',
        statusDisabled: 'معطّل',
        statusRevoked: 'ملغى نهائياً',
        statusExpired: 'منتهي الصلاحية',
        logsTitle: 'سجل طلبات API الخاصة بك',
        logsEmpty: 'لا توجد طلبات مسجلة لمفاتيحك حتى الآن.',
        filterAll: 'الكل',
        filterSuccess: 'الناجحة',
        filterErrors: 'الأخطاء',
        playgroundTitle: 'مختبر التجربة المباشر (Live API Tester)',
        playgroundSub: 'نفّذ طلباً حقيقياً نحو نقاط /api/v1/* باستخدام مفتاحك وشاهد الترويسات والنتيجة الفعلية.',
        apiKeyInputLabel: 'مفتاح X-API-Key',
        apiKeyInputPlaceholder: 'الصق مفتاح kff_live_... هنا',
        endpointLabel: 'نقطة النهاية',
        uidLabel: 'معرّف اللاعب (UID)',
        regionLabel: 'المنطقة (Region)',
        runTestBtn: 'إرسال الطلب الحقيقي',
        runningTestBtn: 'جاري التنفيذ...',
        docsTitle: 'توثيق API وأمثلة الكود',
        docsSub: 'أمثلة طلبات واستجابات حقيقية + رموز الأخطاء وترويسات Rate Limit.',
        responseExamplesTitle: 'أمثلة الاستجابات (JSON)',
        errorCodesTitle: 'رموز الأخطاء القياسية',
        rateHeadersTitle: 'ترويسات حدود الاستخدام في كل استجابة',
        copied: 'تم النسخ',
        copy: 'نسخ',
        refresh: 'تحديث',
      };
    }
    if (isFr) {
      return {
        badge: 'Portail Développeurs Officiel',
        title: 'KRYPTON Developer API',
        subtitle:
          'Intégrez les vérifications de comptes Free Fire et PUBG Mobile dans vos apps et bots via une API REST sécurisée avec suivi des quotas en temps réel.',
        backHome: 'Retour à l’accueil',
        baseUrl: 'URL de base de l’API',
        authMethod: 'En-tête d’authentification',
        servicesTitle: 'Services API disponibles',
        servicesSub: 'Endpoints JSON rapides avec basculement automatique et limitation par clé.',
        ffServiceTitle: 'Vérification de compte Free Fire',
        ffServiceDesc: 'Récupérez profil, niveau, likes, rangs BR/CS, guilde et statut via UID.',
        pubgServiceTitle: 'Vérification de compte PUBG Mobile',
        pubgServiceDesc: 'Récupérez profil, rang et statistiques PUBG Mobile par ID et région.',
        healthServiceTitle: 'Santé & Statut de la passerelle',
        healthServiceDesc: 'Vérifiez la disponibilité du service, la latence et votre quota clé.',
        keysSectionTitle: 'Vos clés API',
        keysSectionSub: 'Créez des clés personnelles avec scopes, quota/minute, révocation et rotation.',
        guestTitle: 'Connectez-vous pour créer et gérer vos clés API',
        guestDesc:
          'Consultez la documentation librement. Connectez-vous pour générer vos clés et suivre vos journaux.',
        signInBtn: 'Se connecter',
        registerBtn: 'Créer un compte',
        createKeyTitle: 'Créer une clé API',
        keyNameLabel: 'Nom de la clé',
        keyNamePlaceholder: 'Ex: Discord Guild Bot',
        keyDescLabel: 'Description (optionnel)',
        keyDescPlaceholder: 'Usage prévu pour cette clé API',
        scopesLabel: 'Permissions (Scopes)',
        rateLimitLabel: 'Limite / minute',
        expiryLabel: 'Expiration',
        expiryNever: 'Aucune expiration',
        expiry7d: '7 jours',
        expiry30d: '30 jours',
        expiry90d: '90 jours',
        expiryCustom: 'Date personnalisée',
        createBtn: 'Générer la clé API',
        creatingBtn: 'Génération...',
        oneTimeBannerTitle: 'Copiez votre clé secrète maintenant — affichée une seule fois',
        oneTimeBannerSub: 'Pour votre sécurité, la clé complète ne sera plus jamais affichée.',
        testThisKey: 'Tester cette clé',
        dismiss: 'Fermer',
        statTotalKeys: 'Total clés',
        statActiveKeys: 'Clés actives',
        statRequests: 'Total requêtes',
        statSuccessRate: 'Taux de succès',
        statLatency: 'Latence moy.',
        noKeysTitle: 'Aucune clé API pour le moment',
        noKeysDesc: 'Utilisez le formulaire ci-dessus pour créer votre première clé.',
        createdLabel: 'Créée le',
        expiresLabel: 'Expire le',
        lastUsedLabel: 'Dernière utilisation',
        quotaLabel: 'Requêtes restantes / min',
        totalUsageLabel: 'Utilisation totale',
        enableAction: 'Activer',
        disableAction: 'Désactiver',
        regenerateAction: 'Régénérer',
        revokeAction: 'Révoquer',
        deleteAction: 'Supprimer',
        confirmRevoke: 'Confirmer la révocation permanente ?',
        confirmRegenerate: 'Confirmer la rotation ? L’ancienne clé sera révoquée.',
        confirmDelete: 'Supprimer définitivement cette clé ?',
        confirmYes: 'Confirmer',
        cancel: 'Annuler',
        statusActive: 'Active',
        statusDisabled: 'Désactivée',
        statusRevoked: 'Révoquée',
        statusExpired: 'Expirée',
        logsTitle: 'Historique de vos requêtes API',
        logsEmpty: 'Aucune requête enregistrée pour vos clés.',
        filterAll: 'Tout',
        filterSuccess: 'Succès',
        filterErrors: 'Erreurs',
        playgroundTitle: 'Testeur API en direct',
        playgroundSub: 'Exécutez une vraie requête /api/v1/* avec votre clé.',
        apiKeyInputLabel: 'Clé X-API-Key',
        apiKeyInputPlaceholder: 'Collez kff_live_... ici',
        endpointLabel: 'Endpoint',
        uidLabel: 'UID Joueur',
        regionLabel: 'Région',
        runTestBtn: 'Exécuter la requête',
        runningTestBtn: 'Exécution...',
        docsTitle: 'Documentation API & Exemples',
        docsSub: 'Exemples de requêtes/réponses, codes d’erreur et en-têtes Rate Limit.',
        responseExamplesTitle: 'Exemples de réponses JSON',
        errorCodesTitle: 'Codes d’erreur',
        rateHeadersTitle: 'En-têtes Rate Limit renvoyés',
        copied: 'Copié',
        copy: 'Copier',
        refresh: 'Actualiser',
      };
    }
    return {
      badge: 'Official Developer Portal',
      title: 'KRYPTON Developer API',
      subtitle:
        'Connect your apps, bots, and dashboards to Free Fire and PUBG Mobile lookup endpoints through a secure, quota-enforced REST API.',
      backHome: 'Back to Home',
      baseUrl: 'API Base URL',
      authMethod: 'Authentication Header',
      servicesTitle: 'Available API Services',
      servicesSub: 'Low-latency JSON endpoints with automatic upstream failover and per-key quotas.',
      ffServiceTitle: 'Free Fire Account Lookup API',
      ffServiceDesc: 'Fetch player profile, level, likes, BR/CS ranks, guild details, and status by UID.',
      pubgServiceTitle: 'PUBG Mobile Account Lookup API',
      pubgServiceDesc: 'Retrieve PUBG Mobile player profile, rank, and career statistics by UID & region.',
      healthServiceTitle: 'Gateway Health Endpoint',
      healthServiceDesc: 'Verify gateway availability, API key validity, latency, and remaining quota.',
      keysSectionTitle: 'Your API Keys',
      keysSectionSub:
        'Create personal API keys, scope permissions, manage per-minute limits, and revoke or rotate keys anytime.',
      guestTitle: 'Sign in to create and manage your API keys',
      guestDesc:
        'Browse full API documentation freely as a guest. Sign in or register to issue personal keys and view your live usage logs.',
      signInBtn: 'Sign In',
      registerBtn: 'Create Account',
      createKeyTitle: 'Create New API Key',
      keyNameLabel: 'Key Name',
      keyNamePlaceholder: 'e.g. Discord Clan Bot',
      keyDescLabel: 'Description (optional)',
      keyDescPlaceholder: 'Short note about where this API key is used',
      scopesLabel: 'Permissions (Scopes)',
      rateLimitLabel: 'Rate Limit / Min',
      expiryLabel: 'Expiration',
      expiryNever: 'Never expires',
      expiry7d: '7 days',
      expiry30d: '30 days',
      expiry90d: '90 days',
      expiryCustom: 'Custom date',
      createBtn: 'Generate API Key',
      creatingBtn: 'Generating...',
      oneTimeBannerTitle: 'Save your secret API key now — shown once only',
      oneTimeBannerSub: 'For security, the full key cannot be retrieved again after you dismiss this alert.',
      testThisKey: 'Test Key Live',
      dismiss: 'Dismiss',
      statTotalKeys: 'Total Keys',
      statActiveKeys: 'Active Keys',
      statRequests: 'Total Requests',
      statSuccessRate: 'Success Rate',
      statLatency: 'Avg Latency',
      noKeysTitle: 'No API keys created yet',
      noKeysDesc: 'Use the form above to generate your first personal API key.',
      createdLabel: 'Created',
      expiresLabel: 'Expires',
      lastUsedLabel: 'Last Used',
      quotaLabel: 'Remaining / Min',
      totalUsageLabel: 'Total Usage',
      enableAction: 'Enable',
      disableAction: 'Disable',
      regenerateAction: 'Regenerate',
      revokeAction: 'Revoke',
      deleteAction: 'Delete',
      confirmRevoke: 'Permanently revoke this key? Active integrations will stop immediately.',
      confirmRegenerate: 'Regenerate key? The old secret will be revoked immediately and replaced.',
      confirmDelete: 'Permanently remove this key from your list?',
      confirmYes: 'Confirm',
      cancel: 'Cancel',
      statusActive: 'Active',
      statusDisabled: 'Disabled',
      statusRevoked: 'Revoked',
      statusExpired: 'Expired',
      logsTitle: 'Your API Request Logs',
      logsEmpty: 'No API requests recorded for your keys yet.',
      filterAll: 'All',
      filterSuccess: 'Success',
      filterErrors: 'Errors',
      playgroundTitle: 'Live API Playground',
      playgroundSub: 'Send a real HTTP request to /api/v1/* using your X-API-Key and inspect actual response headers.',
      apiKeyInputLabel: 'X-API-Key',
      apiKeyInputPlaceholder: 'Paste kff_live_... key here',
      endpointLabel: 'Endpoint',
      uidLabel: 'Player UID',
      regionLabel: 'Region',
      runTestBtn: 'Send Live Request',
      runningTestBtn: 'Sending...',
      docsTitle: 'API Documentation & Examples',
      docsSub: 'Real request examples, JSON response schemas, error codes, and rate-limit headers.',
      responseExamplesTitle: 'Sample JSON Responses',
      errorCodesTitle: 'Standard Error Codes',
      rateHeadersTitle: 'Rate-Limit Response Headers',
      copied: 'Copied',
      copy: 'Copy',
      refresh: 'Refresh',
    };
  }, [isAr, isFr]);

  const [portalData, setPortalData] = useState<DeveloperPortalPayload | null>(null);
  const [publicDocs, setPublicDocs] = useState<{
    documentation: DeveloperPortalPayload['documentation'];
    limits: DeveloperPortalPayload['limits'];
  } | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Create key form state
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newScopes, setNewScopes] = useState<GatewayScope[]>([
    'freefire:read',
    'pubg:read',
    'stats:read',
  ]);
  const [newRateLimit, setNewRateLimit] = useState<number>(30);
  const [expiryPreset, setExpiryPreset] = useState<ExpiryPreset>('30d');
  const [customExpiry, setCustomExpiry] = useState<string>('');
  const [creating, setCreating] = useState<boolean>(false);

  // One-time revealed secret
  const [revealedSecret, setRevealedSecret] = useState<{
    plaintextKey: string;
    keyName: string;
    note: string;
  } | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const [busyKeyId, setBusyKeyId] = useState<string | null>(null);

  // Copy state
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Docs & logs state
  const [snippetLang, setSnippetLang] = useState<CodeSnippetLang>('curl');
  const [logFilter, setLogFilter] = useState<LogFilter>('all');

  // Live API playground state
  const [testApiKey, setTestApiKey] = useState('');
  const [showTestKey, setShowTestKey] = useState(false);
  const [testEndpoint, setTestEndpoint] = useState<PlaygroundEndpoint>('/api/v1/health');
  const [testUid, setTestUid] = useState('123456789');
  const [testRegion, setTestRegion] = useState('AUTO');
  const [testing, setTesting] = useState(false);
  const [testOutput, setTestOutput] = useState<LiveTestOutput | null>(null);

  const originBase = useMemo(() => {
    if (typeof window === 'undefined') return 'https://krypton-ff.app';
    return window.location.origin;
  }, []);

  const copyText = useCallback(async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1800);
    } catch {
      // ignore clipboard errors
    }
  }, []);

  const loadPortal = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      setErrorMsg(null);
      try {
        if (currentUser) {
          const res = await fetch(apiUrl('/api/developer/overview'), {
            headers: getAuthHeaders(authToken),
            credentials: 'include',
          });
          const parsed = await readJsonSafe<DeveloperPortalPayload & { error?: string }>(res);
          if (!parsed.ok || !parsed.data) {
            throw new Error(parsed.error || parsed.data?.error || 'Failed to load developer portal.');
          }
          setPortalData(parsed.data);
          setPublicDocs({
            documentation: parsed.data.documentation,
            limits: parsed.data.limits,
          });
        } else {
          setPortalData(null);
          const res = await fetch(apiUrl('/api/developer/docs'), {
            credentials: 'include',
          });
          const parsed = await readJsonSafe<{
            documentation: DeveloperPortalPayload['documentation'];
            limits: DeveloperPortalPayload['limits'];
            error?: string;
          }>(res);
          if (!parsed.ok || !parsed.data) {
            throw new Error(parsed.error || parsed.data?.error || 'Failed to load API documentation.');
          }
          setPublicDocs(parsed.data);
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load developer data.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [authToken, currentUser]
  );

  useEffect(() => {
    void loadPortal(false);
  }, [loadPortal]);

  const activeDocs = portalData?.documentation || publicDocs?.documentation;
  const activeLimits = portalData?.limits || publicDocs?.limits || {
    maxKeysPerUser: 10,
    maxRateLimitPerMinute: 60,
    allowedScopes: ['freefire:read', 'pubg:read', 'stats:read'] as GatewayScope[],
  };

  const toggleScope = (scope: GatewayScope) => {
    setNewScopes((prev) =>
      prev.includes(scope)
        ? prev.length > 1
          ? prev.filter((s) => s !== scope)
          : prev
        : [...prev, scope]
    );
  };

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth('login');
      return;
    }
    if (newName.trim().length < 2) {
      setErrorMsg(
        isAr
          ? 'يرجى إدخال اسم للمفتاح من حرفين على الأقل.'
          : isFr
          ? 'Veuillez saisir un nom d’au moins 2 caractères.'
          : 'Please enter a key name of at least 2 characters.'
      );
      return;
    }
    setCreating(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const expiresAt = computeExpiryIso(expiryPreset, customExpiry);
      const res = await fetch(apiUrl('/api/developer/keys'), {
        method: 'POST',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          name: newName.trim(),
          description: newDescription.trim(),
          scopes: newScopes,
          rateLimitPerMinute: Math.max(
            1,
            Math.min(activeLimits.maxRateLimitPerMinute, Number(newRateLimit) || 30)
          ),
          expiresAt,
        }),
      });
      const parsed = await readJsonSafe<{
        key?: GatewayKeyRow;
        plaintextKey?: string;
        note?: string;
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data?.plaintextKey || !parsed.data.key) {
        throw new Error(parsed.error || parsed.data?.error || 'Failed to create API key.');
      }
      setRevealedSecret({
        plaintextKey: parsed.data.plaintextKey,
        keyName: parsed.data.key.name,
        note: parsed.data.note || '',
      });
      setTestApiKey(parsed.data.plaintextKey);
      setNewName('');
      setNewDescription('');
      await loadPortal(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create API key.');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleEnabled = async (key: GatewayKeyRow) => {
    setBusyKeyId(key.id);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(apiUrl(`/api/developer/keys/${encodeURIComponent(key.id)}`), {
        method: 'PATCH',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({ enabled: !key.enabled }),
      });
      const parsed = await readJsonSafe<{ key?: GatewayKeyRow; error?: string }>(res);
      if (!parsed.ok) {
        throw new Error(parsed.error || parsed.data?.error || 'Failed to update key.');
      }
      await loadPortal(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update key.');
    } finally {
      setBusyKeyId(null);
    }
  };

  const handleExecuteConfirmAction = async (action: NonNullable<ConfirmAction>) => {
    setBusyKeyId(action.keyId);
    setConfirmAction(null);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      if (action.type === 'revoke') {
        const res = await fetch(
          apiUrl(`/api/developer/keys/${encodeURIComponent(action.keyId)}/revoke`),
          {
            method: 'POST',
            headers: getAuthHeaders(authToken),
            credentials: 'include',
          }
        );
        const parsed = await readJsonSafe<{ key?: GatewayKeyRow; error?: string }>(res);
        if (!parsed.ok) {
          throw new Error(parsed.error || parsed.data?.error || 'Failed to revoke key.');
        }
        setSuccessMsg(
          isAr
            ? 'تم إلغاء المفتاح نهائياً وإيقاف وصوله فوراً.'
            : isFr
            ? 'Clé révoquée définitivement.'
            : 'API key permanently revoked.'
        );
      } else if (action.type === 'regenerate') {
        const res = await fetch(
          apiUrl(`/api/developer/keys/${encodeURIComponent(action.keyId)}/regenerate`),
          {
            method: 'POST',
            headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
            credentials: 'include',
            body: JSON.stringify({}),
          }
        );
        const parsed = await readJsonSafe<{
          key?: GatewayKeyRow;
          plaintextKey?: string;
          note?: string;
          error?: string;
        }>(res);
        if (!parsed.ok || !parsed.data?.plaintextKey || !parsed.data.key) {
          throw new Error(parsed.error || parsed.data?.error || 'Failed to regenerate key.');
        }
        setRevealedSecret({
          plaintextKey: parsed.data.plaintextKey,
          keyName: parsed.data.key.name,
          note: parsed.data.note || '',
        });
        setTestApiKey(parsed.data.plaintextKey);
      } else if (action.type === 'delete') {
        const res = await fetch(
          apiUrl(`/api/developer/keys/${encodeURIComponent(action.keyId)}`),
          {
            method: 'DELETE',
            headers: getAuthHeaders(authToken),
            credentials: 'include',
          }
        );
        const parsed = await readJsonSafe<{ ok?: boolean; error?: string }>(res);
        if (!parsed.ok) {
          throw new Error(parsed.error || parsed.data?.error || 'Failed to delete key.');
        }
        setSuccessMsg(
          isAr
            ? 'تم حذف المفتاح من قائمتك.'
            : isFr
            ? 'Clé supprimée.'
            : 'API key deleted.'
        );
      }
      await loadPortal(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyKeyId(null);
    }
  };

  const handleRunLiveTest = async (e: React.FormEvent) => {
    e.preventDefault();
    const keyTrimmed = testApiKey.trim();
    if (!keyTrimmed) {
      setErrorMsg(
        isAr
          ? 'يرجى إدخال مفتاح X-API-Key لتشغيل الاختبار الحقيقي.'
          : isFr
          ? 'Veuillez saisir votre clé X-API-Key.'
          : 'Please enter an X-API-Key to execute the live request.'
      );
      return;
    }

    const params = new URLSearchParams();
    if (testEndpoint === '/api/v1/freefire/account') {
      if (testUid.trim()) params.set('uid', testUid.trim());
      params.set('region', (testRegion || 'AUTO').toUpperCase());
    } else if (testEndpoint === '/api/v1/pubg/account') {
      if (testUid.trim()) params.set('uid', testUid.trim());
      params.set('region', (testRegion || 'GLOBAL').toUpperCase());
    }
    const qs = params.toString();
    const targetPath = qs ? `${testEndpoint}?${qs}` : testEndpoint;

    setTesting(true);
    setErrorMsg(null);
    const started = performance.now();
    try {
      const res = await fetch(apiUrl(targetPath), {
        method: 'GET',
        headers: { 'X-API-Key': keyTrimmed },
        credentials: 'omit',
      });
      const latencyMs = Math.max(1, Math.round(performance.now() - started));
      const text = await res.text();
      let parsedBody: unknown = text;
      try {
        parsedBody = JSON.parse(text);
      } catch {
        // leave plain text
      }
      setTestOutput({
        ok: res.ok,
        status: res.status,
        statusText: res.statusText,
        endpoint: targetPath,
        latencyMs,
        headers: {
          limit: res.headers.get('x-ratelimit-limit'),
          remaining: res.headers.get('x-ratelimit-remaining'),
          reset: res.headers.get('x-ratelimit-reset'),
          retryAfter: res.headers.get('retry-after'),
        },
        body: parsedBody,
      });
      if (currentUser) {
        void loadPortal(true);
      }
    } catch (err) {
      setTestOutput({
        ok: false,
        status: 0,
        statusText: 'Network Error',
        endpoint: targetPath,
        latencyMs: Math.max(1, Math.round(performance.now() - started)),
        headers: { limit: null, remaining: null, reset: null, retryAfter: null },
        body: { error: err instanceof Error ? err.message : 'Request failed' },
      });
    } finally {
      setTesting(false);
    }
  };

  const filteredLogs = useMemo(() => {
    const logs = portalData?.recentLogs || [];
    if (logFilter === 'success') return logs.filter((l) => l.success);
    if (logFilter === 'errors') return logs.filter((l) => !l.success);
    return logs;
  }, [logFilter, portalData?.recentLogs]);

  const codeSnippets = useMemo(() => {
    const samplePath = '/api/v1/freefire/account?uid=123456789&region=AUTO';
    const fullUrl = `${originBase}${samplePath}`;
    return {
      curl: `curl -s "${fullUrl}" \\\n  -H "X-API-Key: kff_live_YOUR_API_KEY"`,
      javascript: `const res = await fetch("${fullUrl}", {\n  headers: {\n    "X-API-Key": "kff_live_YOUR_API_KEY"\n  }\n});\nconst payload = await res.json();\nif (!res.ok) throw new Error(payload.error);\nconsole.log(payload.data);`,
      python: `import requests\n\nresp = requests.get(\n    "${originBase}/api/v1/freefire/account",\n    params={"uid": "123456789", "region": "AUTO"},\n    headers={"X-API-Key": "kff_live_YOUR_API_KEY"},\n    timeout=15,\n)\nprint(resp.status_code, resp.json())`,
    };
  }, [originBase]);

  const renderStatusBadge = (status: GatewayKeyRow['status']) => {
    const styles: Record<GatewayKeyRow['status'], string> = {
      active: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
      disabled: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
      revoked: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
      expired: 'border-orange-500/40 bg-orange-500/15 text-orange-300',
    };
    const labelMap: Record<GatewayKeyRow['status'], string> = {
      active: txt.statusActive,
      disabled: txt.statusDisabled,
      revoked: txt.statusRevoked,
      expired: txt.statusExpired,
    };
    return (
      <span
        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${styles[status]}`}
      >
        {labelMap[status]}
      </span>
    );
  };

  return (
    <div dir={dir} className="mx-auto max-w-6xl px-3 sm:px-6 py-6 sm:py-10 space-y-6">
      {/* Top Back Bar & Hero Header */}
      <section className="rounded-2xl border border-[#FF8C33]/30 bg-gradient-to-br from-[#0E1326]/95 via-[#0B1020]/95 to-[#17111A]/95 p-5 sm:p-7 shadow-[0_20px_50px_-24px_rgba(255,140,51,0.35)]">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <button
            type="button"
            onClick={onBackToHome}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#080B16]/80 px-3 py-1.5 text-xs font-semibold text-[#94A3B8] hover:text-[#F8FAFC] hover:border-[#FF8C33]/50 transition-colors cursor-pointer"
          >
            {isAr ? <ArrowRight className="h-3.5 w-3.5" /> : <ArrowLeft className="h-3.5 w-3.5" />}
            <span>{txt.backHome}</span>
          </button>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#FF8C33]/40 bg-[#FF8C33]/12 px-2.5 py-1 text-[11px] font-bold text-[#FFB26B]">
            <Terminal className="h-3.5 w-3.5 text-[#FF8C33]" />
            <span>{txt.badge}</span>
          </span>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[#F8FAFC]">
              {txt.title}
            </h1>
            <p className="text-xs sm:text-sm leading-relaxed text-[#CBD5E1]">{txt.subtitle}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2 min-w-0 lg:min-w-[300px]">
            <div className="rounded-xl border border-white/10 bg-[#080B16]/90 px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]">
                  {txt.baseUrl}
                </div>
                <div className="text-xs font-mono-tabular text-[#FF9E44] truncate" dir="ltr">
                  {originBase}/api/v1
                </div>
              </div>
              <button
                type="button"
                onClick={() => void copyText('base-url', `${originBase}/api/v1`)}
                className="shrink-0 rounded-lg border border-white/10 bg-white/5 p-1.5 text-[#CBD5E1] hover:text-white cursor-pointer"
                aria-label={txt.copy}
              >
                {copiedId === 'base-url' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#080B16]/90 px-3.5 py-2.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]">
                {txt.authMethod}
              </div>
              <div className="text-xs font-mono-tabular text-[#00E5FF] truncate" dir="ltr">
                X-API-Key: kff_live_...
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Error / Success Alerts */}
      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/12 px-4 py-3 text-xs sm:text-sm text-rose-200 flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 shrink-0 text-rose-400" />
          <span className="flex-1">{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/12 px-4 py-3 text-xs sm:text-sm text-emerald-200 flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
          <span className="flex-1">{successMsg}</span>
        </div>
      )}

      {/* Available API Services */}
      <section className="space-y-3">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold text-[#F8FAFC] flex items-center gap-2">
            <Zap className="h-4 w-4 text-[#FF8C33]" />
            <span>{txt.servicesTitle}</span>
          </h2>
          <p className="text-xs text-[#94A3B8] mt-0.5">{txt.servicesSub}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {[
            {
              method: 'GET',
              path: '/api/v1/freefire/account',
              scope: 'freefire:read',
              title: txt.ffServiceTitle,
              desc: txt.ffServiceDesc,
              params: 'uid, region (AUTO | IND | BD)',
            },
            {
              method: 'GET',
              path: '/api/v1/pubg/account',
              scope: 'pubg:read',
              title: txt.pubgServiceTitle,
              desc: txt.pubgServiceDesc,
              params: 'uid, region (GLOBAL | ME | EU | ...)',
            },
            {
              method: 'GET',
              path: '/api/v1/health',
              scope: 'stats:read',
              title: txt.healthServiceTitle,
              desc: txt.healthServiceDesc,
              params: '—',
            },
          ].map((svc) => (
            <div
              key={svc.path}
              className="rounded-xl border border-white/10 bg-[#0E1326]/90 p-4 space-y-2.5 hover:border-[#FF8C33]/40 transition-colors"
            >
              <div className="flex items-center justify-between gap-2" dir="ltr">
                <span className="rounded bg-[#FF8C33]/15 border border-[#FF8C33]/40 px-2 py-0.5 text-[10px] font-black text-[#FF9E44]">
                  {svc.method}
                </span>
                <span className="rounded bg-[#00E5FF]/10 border border-[#00E5FF]/30 px-2 py-0.5 text-[10px] font-mono-tabular text-[#00E5FF]">
                  {svc.scope}
                </span>
              </div>
              <div className="text-xs font-mono-tabular text-[#F8FAFC] break-all" dir="ltr">
                {svc.path}
              </div>
              <h3 className="text-sm font-bold text-[#F8FAFC]">{svc.title}</h3>
              <p className="text-xs text-[#94A3B8] leading-relaxed">{svc.desc}</p>
              <div className="pt-1 border-t border-white/5 text-[11px] font-mono-tabular text-[#64748B]" dir="ltr">
                Query: {svc.params}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* One-time Secret Key Banner */}
      {revealedSecret && (
        <section className="rounded-2xl border-2 border-[#FF8C33]/70 bg-gradient-to-r from-[#FF5E1A]/18 via-[#19110D] to-[#0E1326] p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-[#FFB26B]">
                {txt.oneTimeBannerTitle} — {revealedSecret.keyName}
              </h3>
              <p className="text-xs text-[#E2E8F0] mt-0.5">{txt.oneTimeBannerSub}</p>
            </div>
            <button
              type="button"
              onClick={() => setRevealedSecret(null)}
              className="rounded-lg border border-white/15 bg-black/30 px-2.5 py-1 text-xs font-semibold text-[#CBD5E1] hover:text-white cursor-pointer"
            >
              {txt.dismiss}
            </button>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <code
              dir="ltr"
              className="flex-1 rounded-xl border border-[#FF8C33]/40 bg-[#080B16] px-3 py-2.5 text-xs sm:text-sm font-mono-tabular text-[#FF9E44] break-all select-all"
            >
              {revealedSecret.plaintextKey}
            </code>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void copyText('new-secret', revealedSecret.plaintextKey)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF6B1A] hover:bg-[#FF7F33] px-3.5 py-2.5 text-xs font-bold text-[#080B16] cursor-pointer"
              >
                {copiedId === 'new-secret' ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedId === 'new-secret' ? txt.copied : txt.copy}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTestApiKey(revealedSecret.plaintextKey);
                  document
                    .getElementById('dev-live-playground')
                    ?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#00E5FF]/40 bg-[#00E5FF]/12 px-3.5 py-2.5 text-xs font-bold text-[#00E5FF] hover:bg-[#00E5FF]/20 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5" />
                <span>{txt.testThisKey}</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Authenticated Keys Workspace OR Guest Prompt */}
      <section className="rounded-2xl border border-white/10 bg-[#0E1326]/90 p-4 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-[#F8FAFC] flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#FF8C33]" />
              <span>{txt.keysSectionTitle}</span>
            </h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">{txt.keysSectionSub}</p>
          </div>
          {currentUser && (
            <button
              type="button"
              disabled={refreshing}
              onClick={() => void loadPortal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#080B16] px-3 py-1.5 text-xs font-semibold text-[#CBD5E1] hover:border-[#FF8C33]/50 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>{txt.refresh}</span>
            </button>
          )}
        </div>

        {!currentUser ? (
          <div className="rounded-xl border border-[#FF8C33]/35 bg-[#080B16]/85 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="rounded-xl border border-[#FF8C33]/30 bg-[#FF8C33]/12 p-2.5 text-[#FF8C33]">
                <Lock className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-[#F8FAFC]">{txt.guestTitle}</h3>
                <p className="text-xs text-[#94A3B8] mt-1 max-w-xl leading-relaxed">
                  {txt.guestDesc}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onRequireAuth('login')}
                className="rounded-xl bg-gradient-to-r from-[#FF5E1A] to-[#FF8C33] px-4 py-2 text-xs font-extrabold text-[#080B16] hover:brightness-110 cursor-pointer"
              >
                {txt.signInBtn}
              </button>
              <button
                type="button"
                onClick={() => onRequireAuth('register')}
                className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold text-[#F8FAFC] hover:border-[#FF8C33]/50 cursor-pointer"
              >
                {txt.registerBtn}
              </button>
            </div>
          </div>
        ) : loading && !portalData ? (
          <div className="py-8 text-center text-xs text-[#94A3B8]">Loading...</div>
        ) : (
          <>
            {/* Summary Metrics */}
            {portalData && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                {[
                  {
                    label: txt.statTotalKeys,
                    val: `${portalData.summary.totalKeys}/${activeLimits.maxKeysPerUser}`,
                  },
                  { label: txt.statActiveKeys, val: String(portalData.summary.activeKeys) },
                  {
                    label: txt.statRequests,
                    val: portalData.summary.totalRequests.toLocaleString(),
                  },
                  { label: txt.statSuccessRate, val: `${portalData.summary.successRate}%` },
                  { label: txt.statLatency, val: `${portalData.summary.avgLatencyMs}ms` },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-xl border border-white/8 bg-[#080B16]/85 px-3.5 py-2.5"
                  >
                    <div className="text-[11px] text-[#94A3B8]">{stat.label}</div>
                    <div className="text-base sm:text-lg font-black font-mono-tabular text-[#F8FAFC] mt-0.5">
                      {stat.val}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Create New API Key Form */}
            <form
              onSubmit={(e) => void handleCreateKey(e)}
              className="rounded-xl border border-white/10 bg-[#080B16]/80 p-4 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#F8FAFC] flex items-center gap-1.5">
                  <Plus className="h-4 w-4 text-[#FF8C33]" />
                  <span>{txt.createKeyTitle}</span>
                </h3>
                <span className="text-[11px] font-mono-tabular text-[#94A3B8]">
                  Max {activeLimits.maxRateLimitPerMinute} req/min · {activeLimits.maxKeysPerUser} keys
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#CBD5E1]">{txt.keyNameLabel}</span>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder={txt.keyNamePlaceholder}
                    className="w-full rounded-xl border border-white/12 bg-[#0E1326] px-3 py-2 text-xs sm:text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#FF8C33] focus:outline-none"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#CBD5E1]">{txt.keyDescLabel}</span>
                  <input
                    type="text"
                    maxLength={200}
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    placeholder={txt.keyDescPlaceholder}
                    className="w-full rounded-xl border border-white/12 bg-[#0E1326] px-3 py-2 text-xs sm:text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#FF8C33] focus:outline-none"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
                {/* Scopes */}
                <div className="lg:col-span-6 space-y-1.5">
                  <div className="text-xs font-semibold text-[#CBD5E1]">{txt.scopesLabel}</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {activeLimits.allowedScopes.map((scope) => {
                      const checked = newScopes.includes(scope);
                      return (
                        <button
                          key={scope}
                          type="button"
                          onClick={() => toggleScope(scope)}
                          className={`rounded-xl border px-2.5 py-2 text-start transition-colors cursor-pointer ${
                            checked
                              ? 'border-[#FF8C33]/60 bg-[#FF8C33]/12 text-[#F8FAFC]'
                              : 'border-white/10 bg-[#0E1326] text-[#94A3B8] hover:border-white/25'
                          }`}
                        >
                          <div className="text-[11px] font-bold font-mono-tabular text-[#FF9E44]">
                            {scope}
                          </div>
                          <div className="text-[11px] font-semibold mt-0.5">
                            {SCOPE_META[scope].label[lang]}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Rate Limit */}
                <label className="lg:col-span-2 block space-y-1.5">
                  <span className="text-xs font-semibold text-[#CBD5E1]">{txt.rateLimitLabel}</span>
                  <input
                    type="number"
                    min={1}
                    max={activeLimits.maxRateLimitPerMinute}
                    value={newRateLimit}
                    onChange={(e) =>
                      setNewRateLimit(
                        Math.max(
                          1,
                          Math.min(activeLimits.maxRateLimitPerMinute, Number(e.target.value) || 1)
                        )
                      )
                    }
                    className="w-full rounded-xl border border-white/12 bg-[#0E1326] px-3 py-2 text-xs sm:text-sm font-mono-tabular text-[#F8FAFC] focus:border-[#FF8C33] focus:outline-none"
                  />
                </label>

                {/* Expiration */}
                <div className="lg:col-span-4 space-y-1.5">
                  <label className="block text-xs font-semibold text-[#CBD5E1]">
                    {txt.expiryLabel}
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <select
                      value={expiryPreset}
                      onChange={(e) => setExpiryPreset(e.target.value as ExpiryPreset)}
                      className="flex-1 rounded-xl border border-white/12 bg-[#0E1326] px-3 py-2 text-xs sm:text-sm text-[#F8FAFC] focus:border-[#FF8C33] focus:outline-none"
                    >
                      <option value="30d">{txt.expiry30d}</option>
                      <option value="7d">{txt.expiry7d}</option>
                      <option value="90d">{txt.expiry90d}</option>
                      <option value="never">{txt.expiryNever}</option>
                      <option value="custom">{txt.expiryCustom}</option>
                    </select>
                    {expiryPreset === 'custom' && (
                      <input
                        type="datetime-local"
                        value={customExpiry}
                        onChange={(e) => setCustomExpiry(e.target.value)}
                        className="flex-1 rounded-xl border border-white/12 bg-[#0E1326] px-2.5 py-2 text-xs text-[#F8FAFC] focus:border-[#FF8C33] focus:outline-none"
                      />
                    )}
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#FF5E1A] to-[#FF8C33] px-4 py-2 text-xs sm:text-sm font-extrabold text-[#080B16] hover:brightness-110 transition-all cursor-pointer disabled:opacity-50"
                >
                  <KeyRound className="h-4 w-4" />
                  <span>{creating ? txt.creatingBtn : txt.createBtn}</span>
                </button>
              </div>
            </form>

            {/* User Keys List */}
            {!portalData?.keys?.length ? (
              <div className="rounded-xl border border-dashed border-white/15 bg-[#080B16]/50 p-6 text-center space-y-1">
                <div className="text-sm font-bold text-[#F8FAFC]">{txt.noKeysTitle}</div>
                <div className="text-xs text-[#94A3B8]">{txt.noKeysDesc}</div>
              </div>
            ) : (
              <div className="space-y-3">
                {portalData.keys.map((k) => {
                  const isRevoked = k.status === 'revoked';
                  const isBusy = busyKeyId === k.id;
                  const limit = Math.max(1, k.rateLimitPerMinute || 30);
                  const remaining =
                    typeof k.rateLimitRemaining === 'number' ? k.rateLimitRemaining : limit;
                  const usedPct = Math.min(100, Math.round(((limit - remaining) / limit) * 100));
                  const pendingConfirm =
                    confirmAction && confirmAction.keyId === k.id ? confirmAction : null;

                  return (
                    <div
                      key={k.id}
                      className="rounded-xl border border-white/10 bg-[#080B16]/90 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-extrabold text-[#F8FAFC]">{k.name}</span>
                            {renderStatusBadge(k.status)}
                            <code
                              dir="ltr"
                              className="rounded bg-white/5 border border-white/10 px-2 py-0.5 text-[11px] font-mono-tabular text-[#00E5FF]"
                            >
                              {k.keyPrefix}...
                            </code>
                          </div>
                          {k.description && (
                            <p className="text-xs text-[#94A3B8]">{k.description}</p>
                          )}
                          <div className="flex flex-wrap gap-1.5 pt-0.5" dir="ltr">
                            {k.scopes.map((sc) => (
                              <span
                                key={sc}
                                className="rounded bg-[#FF8C33]/12 border border-[#FF8C33]/30 px-2 py-0.5 text-[10px] font-mono-tabular text-[#FFB26B]"
                              >
                                {sc}
                              </span>
                            ))}
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          {!isRevoked && (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleToggleEnabled(k)}
                                className="rounded-lg border border-white/12 bg-[#0E1326] px-2.5 py-1.5 text-[11px] font-semibold text-[#CBD5E1] hover:border-[#00E5FF]/50 cursor-pointer disabled:opacity-50"
                              >
                                {k.enabled ? txt.disableAction : txt.enableAction}
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  setConfirmAction({ keyId: k.id, type: 'regenerate' })
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-2.5 py-1.5 text-[11px] font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/20 cursor-pointer disabled:opacity-50"
                              >
                                <RotateCw className="h-3 w-3" />
                                <span>{txt.regenerateAction}</span>
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setConfirmAction({ keyId: k.id, type: 'revoke' })}
                                className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/20 cursor-pointer disabled:opacity-50"
                              >
                                {txt.revokeAction}
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmAction({ keyId: k.id, type: 'delete' })}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/20 cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>{txt.deleteAction}</span>
                          </button>
                        </div>
                      </div>

                      {/* Inline Two-Step Confirm Bar */}
                      {pendingConfirm && (
                        <div className="rounded-lg border border-amber-500/45 bg-amber-500/12 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="text-amber-100 font-semibold">
                            {pendingConfirm.type === 'revoke'
                              ? txt.confirmRevoke
                              : pendingConfirm.type === 'regenerate'
                              ? txt.confirmRegenerate
                              : txt.confirmDelete}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleExecuteConfirmAction(pendingConfirm)}
                              className="rounded-md bg-amber-400 px-2.5 py-1 text-[11px] font-bold text-[#080B16] cursor-pointer"
                            >
                              {txt.confirmYes}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmAction(null)}
                              className="rounded-md border border-white/15 px-2.5 py-1 text-[11px] text-[#CBD5E1] cursor-pointer"
                            >
                              {txt.cancel}
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Key Dates, Quotas, & Usage */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-white/8 text-[11px]">
                        <div>
                          <div className="text-[#64748B] flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            <span>{txt.createdLabel}</span>
                          </div>
                          <div className="text-[#E2E8F0] font-medium mt-0.5">
                            {formatDateTime(k.createdAt, lang)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[#64748B]">{txt.expiresLabel}</div>
                          <div className="text-[#E2E8F0] font-medium mt-0.5">
                            {formatDateTime(k.expiresAt, lang)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[#64748B]">{txt.lastUsedLabel}</div>
                          <div className="text-[#E2E8F0] font-medium mt-0.5">
                            {formatDateTime(k.lastUsedAt, lang)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[#64748B]">{txt.totalUsageLabel}</div>
                          <div className="text-[#E2E8F0] font-mono-tabular font-bold mt-0.5">
                            {k.totalRequests} req ({k.successCount} ok / {k.failureCount} err)
                          </div>
                        </div>
                      </div>

                      {/* Remaining Rate-Limit Bar */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-[#94A3B8]">{txt.quotaLabel}</span>
                          <span className="font-mono-tabular font-bold text-[#FF9E44]">
                            {remaining} / {limit} req/min
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-white/8 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#FF5E1A] to-[#00E5FF] transition-all"
                            style={{ width: `${Math.max(4, 100 - usedPct)}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </section>

      {/* Live API Playground */}
      <section
        id="dev-live-playground"
        className="rounded-2xl border border-[#00E5FF]/25 bg-[#0E1326]/90 p-4 sm:p-6 space-y-4"
      >
        <div>
          <h2 className="text-base sm:text-lg font-extrabold text-[#F8FAFC] flex items-center gap-2">
            <Play className="h-4 w-4 text-[#00E5FF]" />
            <span>{txt.playgroundTitle}</span>
          </h2>
          <p className="text-xs text-[#94A3B8] mt-0.5">{txt.playgroundSub}</p>
        </div>

        <form onSubmit={(e) => void handleRunLiveTest(e)} className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-4 space-y-1">
            <label className="block text-xs font-semibold text-[#CBD5E1]">
              {txt.apiKeyInputLabel}
            </label>
            <div className="relative">
              <input
                type={showTestKey ? 'text' : 'password'}
                dir="ltr"
                value={testApiKey}
                onChange={(e) => setTestApiKey(e.target.value)}
                placeholder={txt.apiKeyInputPlaceholder}
                className="w-full rounded-xl border border-white/12 bg-[#080B16] px-3 py-2 pe-9 text-xs font-mono-tabular text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowTestKey((v) => !v)}
                className="absolute inset-y-0 end-2 flex items-center text-[#94A3B8] hover:text-white cursor-pointer"
                aria-label="Toggle API key visibility"
              >
                {showTestKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          <div className="md:col-span-3 space-y-1">
            <label className="block text-xs font-semibold text-[#CBD5E1]">
              {txt.endpointLabel}
            </label>
            <select
              dir="ltr"
              value={testEndpoint}
              onChange={(e) => {
                const next = e.target.value as PlaygroundEndpoint;
                setTestEndpoint(next);
                setTestRegion(next === '/api/v1/pubg/account' ? 'GLOBAL' : 'AUTO');
              }}
              className="w-full rounded-xl border border-white/12 bg-[#080B16] px-3 py-2 text-xs font-mono-tabular text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none"
            >
              <option value="/api/v1/health">/api/v1/health</option>
              <option value="/api/v1/freefire/account">/api/v1/freefire/account</option>
              <option value="/api/v1/pubg/account">/api/v1/pubg/account</option>
            </select>
          </div>

          {testEndpoint !== '/api/v1/health' && (
            <>
              <div className="md:col-span-2 space-y-1">
                <label className="block text-xs font-semibold text-[#CBD5E1]">{txt.uidLabel}</label>
                <input
                  type="text"
                  dir="ltr"
                  value={testUid}
                  onChange={(e) => setTestUid(e.target.value)}
                  className="w-full rounded-xl border border-white/12 bg-[#080B16] px-3 py-2 text-xs font-mono-tabular text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none"
                />
              </div>
              <div className="md:col-span-1 space-y-1">
                <label className="block text-xs font-semibold text-[#CBD5E1]">
                  {txt.regionLabel}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={testRegion}
                  onChange={(e) => setTestRegion(e.target.value.toUpperCase())}
                  className="w-full rounded-xl border border-white/12 bg-[#080B16] px-2.5 py-2 text-xs font-mono-tabular text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none"
                />
              </div>
            </>
          )}

          <div
            className={`${
              testEndpoint === '/api/v1/health' ? 'md:col-span-5' : 'md:col-span-2'
            } flex items-end`}
          >
            <button
              type="submit"
              disabled={testing}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#00E5FF]/50 bg-[#00E5FF]/15 px-3.5 py-2 text-xs font-bold text-[#00E5FF] hover:bg-[#00E5FF]/25 cursor-pointer disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              <span>{testing ? txt.runningTestBtn : txt.runTestBtn}</span>
            </button>
          </div>
        </form>

        {testOutput && (
          <div className="rounded-xl border border-white/10 bg-[#080B16] p-3.5 space-y-2.5" dir="ltr">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-tabular">
              <div className="flex items-center gap-2">
                <span
                  className={`rounded px-2 py-0.5 font-bold ${
                    testOutput.ok
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-rose-500/20 text-rose-300'
                  }`}
                >
                  HTTP {testOutput.status} {testOutput.statusText}
                </span>
                <span className="text-[#94A3B8]">{testOutput.endpoint}</span>
              </div>
              <span className="text-[#00E5FF]">{testOutput.latencyMs}ms</span>
            </div>

            <div className="flex flex-wrap gap-2 text-[11px] font-mono-tabular text-[#94A3B8]">
              <span>Limit: {testOutput.headers.limit ?? '—'}</span>
              <span>Remaining: {testOutput.headers.remaining ?? '—'}</span>
              <span>Reset: {testOutput.headers.reset ?? '—'}</span>
              {testOutput.headers.retryAfter && (
                <span className="text-amber-300">Retry-After: {testOutput.headers.retryAfter}s</span>
              )}
            </div>

            <pre className="max-h-72 overflow-auto rounded-lg border border-white/8 bg-black/40 p-3 text-[11px] font-mono-tabular text-[#E2E8F0]">
              {typeof testOutput.body === 'string'
                ? testOutput.body
                : JSON.stringify(testOutput.body, null, 2)}
            </pre>
          </div>
        )}
      </section>

      {/* User's API Request Logs */}
      {currentUser && (
        <section className="rounded-2xl border border-white/10 bg-[#0E1326]/90 p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base sm:text-lg font-extrabold text-[#F8FAFC] flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#FF8C33]" />
              <span>{txt.logsTitle}</span>
            </h2>
            <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#080B16] p-1">
              {(
                [
                  { id: 'all', label: txt.filterAll },
                  { id: 'success', label: txt.filterSuccess },
                  { id: 'errors', label: txt.filterErrors },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLogFilter(tab.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                    logFilter === tab.id
                      ? 'bg-[#FF8C33]/20 text-[#FF9E44]'
                      : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {!filteredLogs.length ? (
            <div className="rounded-xl border border-white/8 bg-[#080B16]/60 p-5 text-center text-xs text-[#94A3B8]">
              {txt.logsEmpty}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#080B16]">
              <table className="w-full text-xs font-mono-tabular" dir="ltr">
                <thead className="border-b border-white/10 bg-white/5 text-[11px] text-[#94A3B8]">
                  <tr>
                    <th className="px-3 py-2 text-left">Key</th>
                    <th className="px-3 py-2 text-left">Endpoint</th>
                    <th className="px-3 py-2 text-left">Status</th>
                    <th className="px-3 py-2 text-left">Latency</th>
                    <th className="px-3 py-2 text-left">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {filteredLogs.slice(0, 30).map((log) => (
                    <tr key={log.id} className="hover:bg-white/[0.03]">
                      <td className="px-3 py-2 text-[#00E5FF] whitespace-nowrap">
                        {log.keyPrefix}...
                      </td>
                      <td className="px-3 py-2 text-[#E2E8F0]">
                        {log.method} {log.endpoint}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            log.success
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-rose-500/15 text-rose-300'
                          }`}
                        >
                          {log.status}
                          {log.errorCode ? ` · ${log.errorCode}` : ''}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-[#CBD5E1] whitespace-nowrap">
                        {log.latencyMs}ms
                      </td>
                      <td className="px-3 py-2 text-[#94A3B8] whitespace-nowrap">
                        {formatDateTime(log.timestamp, lang)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* API Documentation & Examples */}
      {activeDocs && (
        <section className="rounded-2xl border border-white/10 bg-[#0E1326]/90 p-4 sm:p-6 space-y-5">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-[#F8FAFC] flex items-center gap-2">
              <Code2 className="h-4 w-4 text-[#FF8C33]" />
              <span>{txt.docsTitle}</span>
            </h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">{txt.docsSub}</p>
          </div>

          {/* Code Examples */}
          <div className="rounded-xl border border-white/10 bg-[#080B16] overflow-hidden" dir="ltr">
            <div className="flex items-center justify-between border-b border-white/10 bg-white/5 px-3 py-2">
              <div className="flex items-center gap-1">
                {(['curl', 'javascript', 'python'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setSnippetLang(tab)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                      snippetLang === tab
                        ? 'bg-[#FF8C33]/20 text-[#FF9E44]'
                        : 'text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    {tab === 'curl' ? 'cURL' : tab === 'javascript' ? 'JavaScript' : 'Python'}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => void copyText('snippet', codeSnippets[snippetLang])}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2 py-1 text-[11px] text-[#CBD5E1] hover:text-white cursor-pointer"
              >
                {copiedId === 'snippet' ? (
                  <Check className="h-3 w-3 text-emerald-400" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                <span>{copiedId === 'snippet' ? txt.copied : txt.copy}</span>
              </button>
            </div>
            <pre className="overflow-x-auto p-3.5 text-xs font-mono-tabular text-[#E2E8F0]">
              {codeSnippets[snippetLang]}
            </pre>
          </div>

          {/* Response JSON Examples */}
          {activeDocs.responseExamples && activeDocs.responseExamples.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-sm font-bold text-[#F8FAFC]">{txt.responseExamplesTitle}</h3>
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-3" dir="ltr">
                {activeDocs.responseExamples.map((ex) => (
                  <div
                    key={ex.path}
                    className="rounded-xl border border-white/10 bg-[#080B16] p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between text-[11px] font-mono-tabular">
                      <span className="text-[#FF9E44] font-bold">{ex.path}</span>
                      <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-emerald-300">
                        {ex.status}
                      </span>
                    </div>
                    <pre className="max-h-56 overflow-auto text-[11px] font-mono-tabular text-[#CBD5E1]">
                      {JSON.stringify(ex.body, null, 2)}
                    </pre>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Rate Limit Headers & Error Codes */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 rounded-xl border border-white/10 bg-[#080B16] p-4 space-y-2">
              <h3 className="text-sm font-bold text-[#F8FAFC]">{txt.rateHeadersTitle}</h3>
              <ul className="space-y-1.5 text-xs font-mono-tabular text-[#CBD5E1]" dir="ltr">
                <li>
                  <span className="text-[#00E5FF]">X-RateLimit-Limit</span> — max requests/min
                </li>
                <li>
                  <span className="text-[#00E5FF]">X-RateLimit-Remaining</span> — remaining in window
                </li>
                <li>
                  <span className="text-[#00E5FF]">X-RateLimit-Reset</span> — Unix reset timestamp
                </li>
                <li>
                  <span className="text-[#FF9E44]">Retry-After</span> — wait seconds on HTTP 429
                </li>
              </ul>
            </div>

            <div className="lg:col-span-7 rounded-xl border border-white/10 bg-[#080B16] p-4 space-y-2">
              <h3 className="text-sm font-bold text-[#F8FAFC]">{txt.errorCodesTitle}</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" dir="ltr">
                {activeDocs.errorCodes.map((err) => (
                  <div
                    key={err.code}
                    className="rounded-lg border border-white/8 bg-white/[0.02] px-2.5 py-1.5 text-[11px]"
                  >
                    <div className="flex items-center justify-between font-mono-tabular">
                      <span className="font-bold text-rose-300">{err.code}</span>
                      <span className="text-[#94A3B8]">HTTP {err.status}</span>
                    </div>
                    <div className="text-[#94A3B8] mt-0.5">{err.desc}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
