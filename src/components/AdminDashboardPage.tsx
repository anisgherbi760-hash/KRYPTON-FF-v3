import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Bell,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Dna,
  Download,
  Eye,
  FileText,
  Globe,
  Heart,
  HelpCircle,
  Image as ImageIcon,
  KeyRound,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Search,
  Send,
  Server,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Terminal,
  Users,
  X,
} from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiUrl, getAuthHeaders, readJsonSafe } from '../lib/api.ts';
import { useI18n } from '../lib/i18n.ts';
import type {
  AdminAuditLog,
  AdminOverviewData,
  AdminPermission,
  AdminSystemStatusReport,
  AdminUserDetail,
  AdminUserSummary,
  AuthUser,
  AvatarPresetItem,
  CheckerRegion,
  CmsFaqItem,
  Complaint,
  ComplaintStatus,
  DnaCardRecord,
  FreeFireAccountProfile,
  GalleryMediaItem,
  GameType,
  HumanVerificationSettings,
  KnowledgeBaseItem,
  OpenAiCompatibleProviderConfig,
  ProviderFailureLogEntry,
  PublicAppConfig,
  SecurityCenterOverview,
  SecuritySelfScanResult,
  SecuritySettings,
  SupabaseDiagnosticStatus,
  SystemSettings,
  WebsiteContentConfig,
} from '../types/krypton.ts';
import { NFTOKEN_SUPPORTED_REGIONS } from '../types/krypton.ts';
import { BrandLogo } from './BrandLogo.tsx';
import { LanguageDropdown } from './LanguageDropdown.tsx';
import { UserAvatar } from './UserAvatar.tsx';

const AdminAdminsManager = lazy(() =>
  import('./AdminAdminsManager.tsx').then((m) => ({ default: m.AdminAdminsManager }))
);
const AdminAiAssistantPanel = lazy(() =>
  import('./AdminAiAssistantPanel.tsx').then((m) => ({ default: m.AdminAiAssistantPanel }))
);
const AdminAiIntegrationsPanel = lazy(() =>
  import('./AdminAiIntegrationsPanel.tsx').then((m) => ({ default: m.AdminAiIntegrationsPanel }))
);
const AdminApiGatewayPanel = lazy(() =>
  import('./AdminApiGatewayPanel.tsx').then((m) => ({ default: m.AdminApiGatewayPanel }))
);
const AdminApiManagerPanel = lazy(() =>
  import('./AdminApiManagerPanel.tsx').then((m) => ({ default: m.AdminApiManagerPanel }))
);
const AdminCentralSettingsPanel = lazy(() =>
  import('./AdminCentralSettingsPanel.tsx').then((m) => ({ default: m.AdminCentralSettingsPanel }))
);
const AdminCharts = lazy(() =>
  import('./AdminCharts.tsx').then((m) => ({ default: m.AdminCharts }))
);
const AdminFeatureManagerPanel = lazy(() =>
  import('./AdminFeatureManagerPanel.tsx').then((m) => ({ default: m.AdminFeatureManagerPanel }))
);
const AdminLikesProviderCard = lazy(() =>
  import('./AdminLikesProviderCard.tsx').then((m) => ({ default: m.AdminLikesProviderCard }))
);
const AdminLiveStatusPanel = lazy(() =>
  import('./AdminLiveStatusPanel.tsx').then((m) => ({ default: m.AdminLiveStatusPanel }))
);
const AdminMediaMonitorPanel = lazy(() =>
  import('./AdminMediaMonitorPanel.tsx').then((m) => ({ default: m.AdminMediaMonitorPanel }))
);
const AdminPubgProvidersPanel = lazy(() =>
  import('./AdminPubgProvidersPanel.tsx').then((m) => ({ default: m.AdminPubgProvidersPanel }))
);
const AdminPushNotificationsPanel = lazy(() =>
  import('./AdminPushNotificationsPanel.tsx').then((m) => ({
    default: m.AdminPushNotificationsPanel,
  }))
);
const AdminStudioBiosPanel = lazy(() =>
  import('./AdminStudioBiosPanel.tsx').then((m) => ({ default: m.AdminStudioBiosPanel }))
);
const AdminVisitorAnalyticsPanel = lazy(() =>
  import('./AdminVisitorAnalyticsPanel.tsx').then((m) => ({ default: m.AdminVisitorAnalyticsPanel }))
);
const AdminVpnProtectionPanel = lazy(() =>
  import('./AdminVpnProtectionPanel.tsx').then((m) => ({ default: m.AdminVpnProtectionPanel }))
);
const AdminDeveloperPortalSecurityPanel = lazy(() =>
  import('./AdminDeveloperPortalSecurityPanel.tsx').then((m) => ({
    default: m.AdminDeveloperPortalSecurityPanel,
  }))
);
const ApiCredentialsManager = lazy(() =>
  import('./ApiCredentialsManager.tsx').then((m) => ({ default: m.ApiCredentialsManager }))
);

function AdminPanelSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-xl border border-white/10 bg-[#0E1326] p-6 space-y-4 animate-pulse"
    >
      <div className="h-5 w-48 rounded bg-white/10" />
      <div className="h-3 w-80 max-w-full rounded bg-white/5" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2">
        <div className="h-24 rounded-lg bg-white/5" />
        <div className="h-24 rounded-lg bg-white/5" />
        <div className="h-24 rounded-lg bg-white/5" />
      </div>
    </div>
  );
}

export type AdminSectionId = AdminPermission;
export type AdminNavId = AdminSectionId | 'error_logs' | 'disabled_features';

interface AdminDashboardPageProps {
  currentUser: AuthUser;
  authToken: string | null;
  publicConfig: PublicAppConfig | null;
  onBackToSite: () => void;
  onLogout: () => void;
  onCatalogUpdated: () => void | Promise<void>;
}

interface AdminCategory {
  id: string;
  label: { ar: string; en: string; fr: string };
  description: { ar: string; en: string; fr: string };
  sections: AdminNavId[];
}

const ADMIN_CATEGORIES: AdminCategory[] = [
  {
    id: 'dashboard',
    label: { ar: 'لوحة التحكم', en: 'Dashboard', fr: 'Tableau de bord' },
    description: { ar: 'ملخص الأداء والإحصاءات الحية للمنصة.', en: 'Live platform metrics and analytics overview.', fr: 'Vue d’ensemble et analytique en direct.' },
    sections: ['overview', 'analytics'],
  },
  {
    id: 'freefire',
    label: { ar: 'إدارة Free Fire', en: 'Free Fire Management', fr: 'Gestion Free Fire' },
    description: { ar: 'أدوات فحص حسابات Free Fire ومزود الإعجابات.', en: 'Free Fire UID lookup tools and likes provider.', fr: 'Outils UID Free Fire et fournisseur likes.' },
    sections: ['uid_checker', 'likes_provider'],
  },
  {
    id: 'pubg',
    label: { ar: 'إدارة PUBG', en: 'PUBG Management', fr: 'Gestion PUBG' },
    description: { ar: 'إدارة مستقلة تماماً لمزودي فحص PUBG Mobile.', en: 'Isolated PUBG Mobile lookup providers.', fr: 'Fournisseurs PUBG Mobile isolés.' },
    sections: ['pubg_providers'],
  },
  {
    id: 'apis',
    label: { ar: 'API والتكاملات', en: 'API & Integrations', fr: 'API & Intégrations' },
    description: { ar: 'مزودو Free Fire، خزنة المفاتيح المشفرة، والمراقبة.', en: 'FF providers, encrypted credentials vault, and monitoring.', fr: 'Fournisseurs FF, clés chiffrées et suivi.' },
    sections: ['providers', 'api_credentials', 'api_monitoring'],
  },
  {
    id: 'ai_mgmt',
    label: { ar: 'إدارة الذكاء الاصطناعي', en: 'AI Management', fr: 'Gestion IA' },
    description: { ar: 'إعدادات المساعد وتكاملات نماذج AI للإدارة.', en: 'Admin assistant and AI provider integrations.', fr: 'Assistant et intégrations IA.' },
    sections: ['ai', 'ai_integrations'],
  },
  {
    id: 'users_mgmt',
    label: { ar: 'إدارة المستخدمين', en: 'Users Management', fr: 'Utilisateurs' },
    description: { ar: 'إدارة حسابات اللاعبين وصلاحيات المشرفين (RBAC).', en: 'Player accounts and admin RBAC roles.', fr: 'Comptes joueurs et rôles RBAC.' },
    sections: ['users', 'admins'],
  },
  {
    id: 'security_mgmt',
    label: { ar: 'الأمان والحماية', en: 'Security & Protection', fr: 'Sécurité' },
    description: { ar: 'مركز الأمان، حظر VPN/IP، والتحقق البشري.', en: 'Security center, VPN/IP rules, and verification.', fr: 'Sécurité, VPN/IP et vérification.' },
    sections: ['security', 'verification'],
  },
  {
    id: 'db_system',
    label: { ar: 'قاعدة البيانات والنظام', en: 'Database & System', fr: 'Base & Système' },
    description: { ar: 'تشخيص النظام والميزات المعطّلة وبطاقات DNA دون أزرار حذف.', en: 'Feature flags, disabled features inspection, DNA records, and diagnostics.', fr: 'Fonctionnalités, inspection et diagnostics.' },
    sections: ['features', 'disabled_features', 'dna'],
  },
  {
    id: 'website',
    label: { ar: 'إعدادات الموقع', en: 'Website Settings', fr: 'Paramètres site' },
    description: { ar: 'المحتوى، المعرض، الأسئلة الشائعة، وبث الإشعارات.', en: 'Content, gallery, FAQs, and notifications.', fr: 'Contenu, galerie, FAQ et alertes.' },
    sections: ['content', 'gallery', 'faqs', 'notifications'],
  },
  {
    id: 'logs_mgmt',
    label: { ar: 'السجلات والمراقبة', en: 'Logs & Monitoring', fr: 'Journaux & Suivi' },
    description: { ar: 'سجل الرقابة غير القابل للتعديل وسجل الأخطاء التقنية.', en: 'Immutable audit trail and technical error logs.', fr: 'Audit immuable et journaux erreurs.' },
    sections: ['logs', 'error_logs'],
  },
  {
    id: 'developer_api_lab',
    label: { ar: 'مختبر API المطورين', en: 'Developer API Lab', fr: 'Labo API Développeurs' },
    description: { ar: 'إدارة مفاتيح API Gateway، اختبار الطلبات الحية، ومولّد الأكواد بـ 10 لغات.', en: 'Manage API keys, run live endpoint tests, generate code in 10 languages, and inspect error logs.', fr: 'Clés API, tests en direct, générateur 10 langages et journaux.' },
    sections: ['developer_api_lab'],
  },
  {
    id: 'support',
    label: { ar: 'الشكاوى والدعم', en: 'Complaints & Support', fr: 'Support' },
    description: { ar: 'مراجعة تذاكر الدعم والرد على شكاوى اللاعبين.', en: 'Review and resolve player support tickets.', fr: 'Traiter les tickets et plaintes.' },
    sections: ['complaints'],
  },
  {
    id: 'admin_settings',
    label: { ar: 'إعدادات الإدارة', en: 'Admin Settings', fr: 'Réglages Admin' },
    description: { ar: 'الإعدادات المركزية للمهل والحدود والتخزين المؤقت والصيانة.', en: 'Central settings for timeouts, cache, limits, and maintenance.', fr: 'Réglages centraux système et maintenance.' },
    sections: ['settings'],
  },
];

const SIDEBAR_ITEMS: {
  id: AdminNavId;
  label: { ar: string; en: string; fr: string };
  icon: typeof LayoutDashboard;
}[] = [
  { id: 'overview', label: { ar: 'نظرة عامة', en: 'Overview', fr: 'Vue générale' }, icon: LayoutDashboard },
  { id: 'users', label: { ar: 'المستخدمون', en: 'Users', fr: 'Utilisateurs' }, icon: Users },
  { id: 'admins', label: { ar: 'المشرفون', en: 'Administrators', fr: 'Administrateurs' }, icon: ShieldCheck },
  { id: 'uid_checker', label: { ar: 'فحص UID Free Fire', en: 'Free Fire UID Checker', fr: 'Vérif. UID FF' }, icon: Search },
  { id: 'developer_api_lab', label: { ar: 'مختبر API المطورين', en: 'Developer API Lab', fr: 'Labo API Dev' }, icon: Terminal },
  { id: 'complaints', label: { ar: 'الشكاوى والدعم', en: 'Complaints & Support', fr: 'Support & Plaintes' }, icon: MessageSquare },
  { id: 'dna', label: { ar: 'بطاقات DNA', en: 'DNA Cards', fr: 'Cartes DNA' }, icon: Dna },
  { id: 'ai', label: { ar: 'الذكاء الاصطناعي', en: 'AI Management', fr: 'Gestion IA' }, icon: Bot },
  { id: 'ai_integrations', label: { ar: 'AI Integrations', en: 'AI Integrations', fr: 'AI Integrations' }, icon: Sparkles },
  { id: 'providers', label: { ar: 'مزودو فحص Free Fire', en: 'FF API Manager', fr: 'Gestionnaire API FF' }, icon: Server },
  { id: 'pubg_providers', label: { ar: 'مزودو فحص PUBG', en: 'PUBG API Providers', fr: 'Fournisseurs PUBG API' }, icon: Crosshair },
  { id: 'likes_provider', label: { ar: 'مفتاح ومزود الإعجابات', en: 'Likes API Provider', fr: 'Clé API Likes' }, icon: Heart },
  { id: 'api_credentials', label: { ar: 'خزنة مفاتيح API', en: 'API Credentials', fr: 'Identifiants API' }, icon: KeyRound },
  { id: 'api_monitoring', label: { ar: 'مراقبة حالة المزودين', en: 'API Monitoring', fr: 'Surveillance API' }, icon: Activity },
  { id: 'verification', label: { ar: 'التحقق البشري', en: 'Human Verification', fr: 'Vérif. Humaine' }, icon: ShieldAlert },
  { id: 'gallery', label: { ar: 'إدارة المعرض والوسائط', en: 'Gallery & Media', fr: 'Galerie' }, icon: ImageIcon },
  { id: 'faqs', label: { ar: 'الأسئلة الشائعة', en: 'FAQ Management', fr: 'FAQ' }, icon: HelpCircle },
  { id: 'content', label: { ar: 'محتوى ونصوص الموقع', en: 'Website Content', fr: 'Contenu Site' }, icon: Globe },
  { id: 'notifications', label: { ar: 'إشعارات Push والبث', en: 'Push & Notifications', fr: 'Notifications Push' }, icon: Bell },
  { id: 'analytics', label: { ar: 'التحليلات والمخططات', en: 'Analytics & Charts', fr: 'Analytiques' }, icon: BarChart3 },
  { id: 'logs', label: { ar: 'سجلات النشاط والرقابة', en: 'Audit Logs', fr: "Journaux d'activité" }, icon: FileText },
  { id: 'error_logs', label: { ar: 'سجل الأخطاء التقنية', en: 'Error Logs', fr: 'Journaux erreurs' }, icon: AlertTriangle },
  { id: 'security', label: { ar: 'مركز الأمان والحماية', en: 'Security Center', fr: 'Sécurité' }, icon: Lock },
  { id: 'features', label: { ar: 'إدارة الخدمات والميزات', en: 'Services & Features', fr: 'Services & Fonctionnalités' }, icon: Sliders },
  { id: 'disabled_features', label: { ar: 'الميزات المعطّلة', en: 'Disabled Features', fr: 'Fonctions désactivées' }, icon: Eye },
  { id: 'settings', label: { ar: 'إعدادات النظام والصيانة', en: 'System Settings', fr: 'Paramètres' }, icon: Settings },
];

export function AdminDashboardPage({
  currentUser,
  authToken,
  publicConfig,
  onBackToSite,
  onLogout,
  onCatalogUpdated,
}: AdminDashboardPageProps) {
  const permsKey = (currentUser.adminPermissions || []).join(',');
  const allowedPerms = useMemo(
    () => (permsKey ? (permsKey.split(',') as AdminPermission[]) : []),
    [permsKey]
  );
  const isSuperAdmin = currentUser.adminRole === 'super_admin';
  const hasPerm = useCallback(
    (perm: AdminPermission) => isSuperAdmin || allowedPerms.includes(perm),
    [isSuperAdmin, allowedPerms]
  );
  const usersLoadedRef = useRef(false);
  const sectionCacheAtRef = useRef<Record<string, number>>({});
  const OVERVIEW_CACHE_TTL_MS = 45_000;

  const visibleSections = SIDEBAR_ITEMS.filter((item) => {
    if (item.id === 'providers' || item.id === 'pubg_providers' || item.id === 'likes_provider') {
      return isSuperAdmin;
    }
    if (item.id === 'error_logs') {
      return hasPerm('logs');
    }
    if (item.id === 'disabled_features') {
      return hasPerm('features');
    }
    return hasPerm(item.id);
  });
  const [activeSection, setActiveSectionState] = useState<AdminNavId>(() => {
    try {
      const saved = window.localStorage.getItem('krypton_admin_active_section') as AdminNavId | null;
      if (saved && visibleSections.some((v) => v.id === saved)) return saved;
    } catch {
      // Ignore storage access errors
    }
    return visibleSections[0]?.id || 'overview';
  });
  const [sectionHistory, setSectionHistory] = useState<AdminNavId[]>([]);
  const setActiveSection = useCallback((nextId: AdminNavId) => {
    setActiveSectionState((prev) => {
      if (prev === nextId) return prev;
      setSectionHistory((h) => [...h.slice(-8), prev]);
      try {
        window.localStorage.setItem('krypton_admin_active_section', nextId);
      } catch {
        // Ignore storage errors
      }
      return nextId;
    });
  }, []);
  const handleBackSection = useCallback(() => {
    setSectionHistory((prev) => {
      if (prev.length === 0) {
        setActiveSectionState(visibleSections[0]?.id || 'overview');
        return [];
      }
      const target = prev[prev.length - 1];
      setActiveSectionState(target);
      try {
        window.localStorage.setItem('krypton_admin_active_section', target);
      } catch {
        // Ignore storage errors
      }
      return prev.slice(0, -1);
    });
  }, [visibleSections]);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('krypton_admin_sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });
  const [openCategories, setOpenCategories] = useState<Record<string, boolean>>(() => {
    try {
      const raw = window.localStorage.getItem('krypton_admin_open_cats');
      if (raw) return JSON.parse(raw) as Record<string, boolean>;
    } catch {
      // Ignore parse errors
    }
    return { dashboard: true, freefire: true, apis: true, admin_settings: true };
  });
  const toggleCategory = useCallback((catId: string) => {
    setOpenCategories((prev) => {
      const next = { ...prev, [catId]: !prev[catId] };
      try {
        window.localStorage.setItem('krypton_admin_open_cats', JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);
  const toggleSidebarCollapse = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('krypton_admin_sidebar_collapsed', next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);
  const [sidebarSearch, setSidebarSearch] = useState('');
  const { lang, setLang } = useI18n();

  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [liveStatusReport, setLiveStatusReport] = useState<AdminSystemStatusReport | null>(null);
  const [checkingLiveStatus, setCheckingLiveStatus] = useState(false);
  const [liveStatusFetchFailed, setLiveStatusFetchFailed] = useState(false);
  const [lastLiveSyncAt, setLastLiveSyncAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Users section state (cursor pagination: 25/page + plugin toggle + AbortController)
  const [usersList, setUsersList] = useState<AdminUserSummary[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [loadingMoreUsers, setLoadingMoreUsers] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState<'all' | 'active' | 'suspended' | 'plugin_allowed'>('all');
  const [userNextCursor, setUserNextCursor] = useState<string | null>(null);
  const [userHasMore, setUserHasMore] = useState(false);
  const [userTotal, setUserTotal] = useState<number | null>(null);
  const [pluginSavingId, setPluginSavingId] = useState<string | null>(null);
  const [confirmUserToggle, setConfirmUserToggle] = useState<AdminUserSummary | null>(null);
  const [userDetail, setUserDetail] = useState<AdminUserDetail | null>(null);
  const [loadingUserDetail, setLoadingUserDetail] = useState(false);
  const usersAbortRef = useRef<AbortController | null>(null);

  // Error logs state (cursor pagination: 25/page + resolve toggle + AbortController)
  const [errorLogs, setErrorLogs] = useState<ProviderFailureLogEntry[]>([]);
  const [errorLogsLoading, setErrorLogsLoading] = useState(false);
  const [errorLogsLoadingMore, setErrorLogsLoadingMore] = useState(false);
  const [errorLogSearch, setErrorLogSearch] = useState('');
  const [errorLogResolvedFilter, setErrorLogResolvedFilter] = useState<'all' | 'open' | 'resolved'>('all');
  const [errorLogNextCursor, setErrorLogNextCursor] = useState<string | null>(null);
  const [errorLogHasMore, setErrorLogHasMore] = useState(false);
  const [errorLogTotal, setErrorLogTotal] = useState<number | null>(null);
  const [resolvingErrorId, setResolvingErrorId] = useState<string | null>(null);
  const errorLogsAbortRef = useRef<AbortController | null>(null);

  // UID checker section state
  const [testUid, setTestUid] = useState('');
  const [testRegion, setTestRegion] = useState<CheckerRegion>('AUTO');
  const [uidCheckLoading, setUidCheckLoading] = useState(false);
  const [uidCheckProfile, setUidCheckProfile] = useState<FreeFireAccountProfile | null>(null);
  const [uidLogFilter, setUidLogFilter] = useState<'all' | 'success' | 'failed'>('all');

  // Complaints & DNA state (cursor pagination: 25/page + AbortController)
  const [complaintsList, setComplaintsList] = useState<Complaint[]>([]);
  const [complaintsLoading, setComplaintsLoading] = useState(false);
  const [complaintsLoadingMore, setComplaintsLoadingMore] = useState(false);
  const [complaintSearch, setComplaintSearch] = useState('');
  const [complaintStatusFilter, setComplaintStatusFilter] = useState<'all' | ComplaintStatus>('all');
  const [complaintNextCursor, setComplaintNextCursor] = useState<string | null>(null);
  const [complaintHasMore, setComplaintHasMore] = useState(false);
  const [complaintTotal, setComplaintTotal] = useState<number | null>(null);
  const complaintsAbortRef = useRef<AbortController | null>(null);
  const [complaintReplyMap, setComplaintReplyMap] = useState<Record<string, string>>({});
  const [dnaCardsList, setDnaCardsList] = useState<DnaCardRecord[]>([]);
  const [dnaGameFilter, setDnaGameFilter] = useState<'all' | GameType>('all');

  // AI settings & test
  const [aiEnabled, setAiEnabled] = useState(true);
  const [autoReplyEnabled, setAutoReplyEnabled] = useState(true);
  const [autoReplyTemplate, setAutoReplyTemplate] = useState('');
  const [aiRateLimit, setAiRateLimit] = useState(25);
  const [testingAi, setTestingAi] = useState(false);
  const [aiTestMsg, setAiTestMsg] = useState<string | null>(null);

  const [knowledgeBaseItems, setKnowledgeBaseItems] = useState<KnowledgeBaseItem[]>([]);
  const [newKbQuestion, setNewKbQuestion] = useState('');
  const [newKbAnswer, setNewKbAnswer] = useState('');
  const [newKbCategory, setNewKbCategory] = useState('general');
  const [newKbKeywords, setNewKbKeywords] = useState('');
  const [editingKbItem, setEditingKbItem] = useState<KnowledgeBaseItem | null>(null);
  const [editKbKeywordsText, setEditKbKeywordsText] = useState('');
  const [confirmDeleteKbId, setConfirmDeleteKbId] = useState<string | null>(null);

  const [aiProviderConfig, setAiProviderConfig] = useState<OpenAiCompatibleProviderConfig>({
    enabled: false,
    baseUrl: 'https://api.openai.com/v1',
    apiKey: '',
    model: 'gpt-4o-mini',
  });

  const [uidCheckBannerErr, setUidCheckBannerErr] = useState(false);

  // Verification settings
  const [verifSettings, setVerifSettings] = useState<HumanVerificationSettings | null>(null);

  // Gallery & Avatar Presets CMS
  const [galleryItems, setGalleryItems] = useState<GalleryMediaItem[]>([]);
  const [newGalleryTitle, setNewGalleryTitle] = useState('');
  const [newGalleryCategory, setNewGalleryCategory] = useState<'banners' | 'characters'>('banners');
  const [newGallerySrc, setNewGallerySrc] = useState('');
  const [newGallerySubtitle, setNewGallerySubtitle] = useState('');
  const [avatarPresets, setAvatarPresets] = useState<AvatarPresetItem[]>([]);
  const [newPresetName, setNewPresetName] = useState('');
  const [newPresetCategory, setNewPresetCategory] = useState<'freefire' | 'pubg' | 'anime' | '3d_cartoon' | 'gaming'>('freefire');
  const [newPresetBadge, setNewPresetBadge] = useState('Free Fire');
  const [newPresetUrl, setNewPresetUrl] = useState('');

  // FAQ CMS
  const [faqItems, setFaqItems] = useState<CmsFaqItem[]>([]);
  const [newFaqEnQ, setNewFaqEnQ] = useState('');
  const [newFaqEnA, setNewFaqEnA] = useState('');
  const [newFaqArQ, setNewFaqArQ] = useState('');
  const [newFaqArA, setNewFaqArA] = useState('');
  const [newFaqFrQ, setNewFaqFrQ] = useState('');
  const [newFaqFrA, setNewFaqFrA] = useState('');

  // Website content CMS
  const [websiteContent, setWebsiteContent] = useState<WebsiteContentConfig | null>(null);

  // Notifications broadcast
  const [notifTarget, setNotifTarget] = useState<'all' | 'user'>('all');
  const [notifUserId, setNotifUserId] = useState('');
  const [notifTitle, setNotifTitle] = useState('');
  const [notifBody, setNotifBody] = useState('');

  // Activity Logs
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [logSearch, setLogSearch] = useState('');
  const [logActionFilter, setLogActionFilter] = useState('all');
  const [logRoleFilter, setLogRoleFilter] = useState('all');
  const [logDateFilter, setLogDateFilter] = useState('');
  const [logPage, setLogPage] = useState(1);

  // Security Center
  const [securitySettings, setSecuritySettings] = useState<SecuritySettings | null>(null);
  const [securityOverview, setSecurityOverview] = useState<SecurityCenterOverview | null>(null);
  const [loadingSecurity, setLoadingSecurity] = useState(false);
  const [scanningSecurity, setScanningSecurity] = useState(false);
  const [revokeTargetInput, setRevokeTargetInput] = useState('');
  const [newBlockedIp, setNewBlockedIp] = useState('');

  // System Settings
  const [systemSettings, setSystemSettings] = useState<SystemSettings | null>(null);
  const [supabaseHealthMsg, setSupabaseHealthMsg] = useState<string | null>(null);
  const [supabaseDiag, setSupabaseDiag] = useState<SupabaseDiagnosticStatus | null>(null);

  const [savingFlag, setSavingFlag] = useState(false);

  const loadOverview = useCallback(async () => {
    setLoadingOverview(true);
    setError(null);
    try {
      const res = await fetch(apiUrl('/api/admin/overview'), {
        cache: 'no-store',
        credentials: 'include',
        headers: getAuthHeaders(authToken),
      });
      const parsed = await readJsonSafe<AdminOverviewData & { error?: string }>(res);
      if (!parsed.ok || !parsed.data?.stats) {
        setError(parsed.error || 'تعذّر تحميل بيانات لوحة التحكم.');
        return;
      }
      setOverview(parsed.data);
      if (parsed.data.liveStatus) {
        setLiveStatusReport(parsed.data.liveStatus);
      }
      if (parsed.data.systemSettings) {
        setSystemSettings(parsed.data.systemSettings);
      }
      setDnaCardsList(parsed.data.dnaCards || []);
      setAiEnabled(parsed.data.aiSettings.aiEnabled !== false);
      setAutoReplyEnabled(parsed.data.aiSettings.autoReplyEnabled);
      setAutoReplyTemplate(parsed.data.aiSettings.autoReplyTemplate);
      setAiRateLimit(parsed.data.aiSettings.rateLimitPerMinute || 25);
      if (parsed.data.aiSettings.knowledgeBase) {
        setKnowledgeBaseItems(parsed.data.aiSettings.knowledgeBase);
      }
      if (parsed.data.aiSettings.providerConfig) {
        setAiProviderConfig(parsed.data.aiSettings.providerConfig);
      }
    } catch {
      setError('تعذّر الاتصال بخادم الإدارة.');
    } finally {
      setLoadingOverview(false);
    }
  }, [authToken]);

  const fetchLiveStatus = useCallback(
    async (opts?: { live?: boolean; signal?: AbortSignal }) => {
      setCheckingLiveStatus(true);
      try {
        const qs = opts?.live ? '?live=true' : '';
        const res = await fetch(apiUrl(`/api/admin/system-status${qs}`), {
          credentials: 'include',
          headers: getAuthHeaders(authToken),
          cache: 'no-store',
          signal: opts?.signal,
        });
        const parsed = await readJsonSafe<AdminSystemStatusReport>(res);
        if (!parsed.ok || !parsed.data?.primaryProvider) {
          setLiveStatusFetchFailed(true);
          return;
        }
        setLiveStatusFetchFailed(false);
        setLiveStatusReport(parsed.data);
        setLastLiveSyncAt(new Date().toISOString());
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        setLiveStatusFetchFailed(true);
      } finally {
        setCheckingLiveStatus(false);
      }
    },
    [authToken]
  );

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  // Poll live backend & provider statuses only when overview is active (overview itself already returns liveStatus on mount!)
  useEffect(() => {
    if (!hasPerm('overview') || activeSection !== 'overview') return;
    const controller = new AbortController();
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchLiveStatus({ live: true, signal: controller.signal });
      }
    }, 60_000);
    return () => {
      controller.abort();
      window.clearInterval(interval);
    };
  }, [activeSection, fetchLiveStatus, hasPerm]);

  useEffect(() => {
    return () => {
      usersAbortRef.current?.abort();
      complaintsAbortRef.current?.abort();
      errorLogsAbortRef.current?.abort();
    };
  }, []);

  const fetchUsersPage = useCallback(
    async (opts?: { search?: string; status?: string; cursor?: string | null; append?: boolean }) => {
      usersAbortRef.current?.abort();
      const controller = new AbortController();
      usersAbortRef.current = controller;
      if (opts?.append) setLoadingMoreUsers(true);
      else setLoadingUsers(true);
      try {
        const params = new URLSearchParams();
        params.set('limit', '25');
        const q = (opts?.search ?? userSearch).trim();
        const st = opts?.status ?? userStatusFilter;
        if (q) params.set('search', q);
        if (st && st !== 'all') params.set('status', st);
        if (opts?.cursor) params.set('cursor', opts.cursor);

        const res = await fetch(apiUrl(`/api/admin/users?${params.toString()}`), {
          cache: 'no-store',
          credentials: 'include',
          headers: getAuthHeaders(authToken),
          signal: controller.signal,
        });
        const p = await readJsonSafe<{
          users?: AdminUserSummary[];
          items?: AdminUserSummary[];
          nextCursor?: string | null;
          hasMore?: boolean;
          total?: number;
        }>(res);
        if (p.ok && p.data) {
          const list = p.data.items || p.data.users || [];
          setUsersList((prev) => (opts?.append ? [...prev, ...list] : list));
          setUserNextCursor(p.data.nextCursor ?? null);
          setUserHasMore(Boolean(p.data.hasMore));
          setUserTotal(typeof p.data.total === 'number' ? p.data.total : list.length);
          usersLoadedRef.current = true;
        }
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      } finally {
        if (usersAbortRef.current === controller) {
          setLoadingUsers(false);
          setLoadingMoreUsers(false);
        }
      }
    },
    [authToken, userSearch, userStatusFilter]
  );

  const fetchComplaintsPage = useCallback(
    async (opts?: { search?: string; status?: string; cursor?: string | null; append?: boolean }) => {
      complaintsAbortRef.current?.abort();
      const controller = new AbortController();
      complaintsAbortRef.current = controller;
      if (opts?.append) setComplaintsLoadingMore(true);
      else setComplaintsLoading(true);
      try {
        const params = new URLSearchParams();
        params.set('limit', '25');
        const q = (opts?.search ?? complaintSearch).trim();
        const st = opts?.status ?? complaintStatusFilter;
        if (q) params.set('search', q);
        if (st && st !== 'all') params.set('status', st);
        if (opts?.cursor) params.set('cursor', opts.cursor);

        const res = await fetch(apiUrl(`/api/admin/complaints?${params.toString()}`), {
          cache: 'no-store',
          credentials: 'include',
          headers: getAuthHeaders(authToken),
          signal: controller.signal,
        });
        const p = await readJsonSafe<{
          complaints?: Complaint[];
          items?: Complaint[];
          nextCursor?: string | null;
          hasMore?: boolean;
          total?: number;
        }>(res);
        if (p.ok && p.data) {
          const list = p.data.items || p.data.complaints || [];
          setComplaintsList((prev) => (opts?.append ? [...prev, ...list] : list));
          setComplaintNextCursor(p.data.nextCursor ?? null);
          setComplaintHasMore(Boolean(p.data.hasMore));
          setComplaintTotal(typeof p.data.total === 'number' ? p.data.total : list.length);
        }
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      } finally {
        if (complaintsAbortRef.current === controller) {
          setComplaintsLoading(false);
          setComplaintsLoadingMore(false);
        }
      }
    },
    [authToken, complaintSearch, complaintStatusFilter]
  );

  const fetchErrorLogsPage = useCallback(
    async (opts?: {
      search?: string;
      resolved?: 'all' | 'open' | 'resolved';
      cursor?: string | null;
      append?: boolean;
    }) => {
      errorLogsAbortRef.current?.abort();
      const controller = new AbortController();
      errorLogsAbortRef.current = controller;
      if (opts?.append) setErrorLogsLoadingMore(true);
      else setErrorLogsLoading(true);
      try {
        const params = new URLSearchParams();
        params.set('limit', '25');
        const q = (opts?.search ?? errorLogSearch).trim();
        const rf = opts?.resolved ?? errorLogResolvedFilter;
        if (q) params.set('search', q);
        if (rf && rf !== 'all') params.set('resolved', rf);
        if (opts?.cursor) params.set('cursor', opts.cursor);

        const res = await fetch(apiUrl(`/api/admin/error-logs?${params.toString()}`), {
          cache: 'no-store',
          credentials: 'include',
          headers: getAuthHeaders(authToken),
          signal: controller.signal,
        });
        const p = await readJsonSafe<{
          items?: ProviderFailureLogEntry[];
          failures?: ProviderFailureLogEntry[];
          nextCursor?: string | null;
          hasMore?: boolean;
          total?: number;
        }>(res);
        if (p.ok && p.data) {
          const list = p.data.items || p.data.failures || [];
          setErrorLogs((prev) => (opts?.append ? [...prev, ...list] : list));
          setErrorLogNextCursor(p.data.nextCursor ?? null);
          setErrorLogHasMore(Boolean(p.data.hasMore));
          setErrorLogTotal(typeof p.data.total === 'number' ? p.data.total : list.length);
        }
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      } finally {
        if (errorLogsAbortRef.current === controller) {
          setErrorLogsLoading(false);
          setErrorLogsLoadingMore(false);
        }
      }
    },
    [authToken, errorLogSearch, errorLogResolvedFilter]
  );

  // Lazy load per-section endpoints cleanly on tab switch with short-lived 45s cache for instant feel
  useEffect(() => {
    const now = Date.now();
    const lastLoaded = sectionCacheAtRef.current[activeSection] || 0;
    if (now - lastLoaded < OVERVIEW_CACHE_TTL_MS) {
      return;
    }
    const markFresh = () => {
      sectionCacheAtRef.current[activeSection] = Date.now();
    };
    const hdrs = getAuthHeaders(authToken);
    if (activeSection === 'users' && hasPerm('users')) {
      void fetchUsersPage({ cursor: null, append: false }).then(markFresh);
    } else if (activeSection === 'complaints' && hasPerm('complaints')) {
      void fetchComplaintsPage({ cursor: null, append: false }).then(markFresh);
    } else if (activeSection === 'error_logs' && hasPerm('logs')) {
      void fetchErrorLogsPage({ cursor: null, append: false }).then(markFresh);
    } else if (activeSection === 'dna' && hasPerm('dna')) {
      fetch(apiUrl('/api/admin/dna'), { cache: 'no-store', credentials: 'include', headers: hdrs })
        .then((r) => readJsonSafe<{ dnaCards?: DnaCardRecord[] }>(r))
        .then((p) => {
          if (p.ok && p.data?.dnaCards) {
            setDnaCardsList(p.data.dnaCards);
            markFresh();
          }
        });
    } else if (activeSection === 'verification' && hasPerm('verification')) {
      fetch(apiUrl('/api/admin/settings/verification'), { cache: 'no-store', credentials: 'include', headers: hdrs })
        .then((r) => readJsonSafe<{ verification?: HumanVerificationSettings }>(r))
        .then((p) => {
          if (p.ok && p.data?.verification) {
            setVerifSettings(p.data.verification);
            markFresh();
          }
        });
    } else if (activeSection === 'gallery' && hasPerm('gallery')) {
      Promise.all([
        fetch(apiUrl('/api/admin/cms/gallery'), { cache: 'no-store', credentials: 'include', headers: hdrs })
          .then((r) => readJsonSafe<{ gallery?: GalleryMediaItem[] }>(r))
          .then((p) => {
            if (p.ok && p.data?.gallery) setGalleryItems(p.data.gallery);
          }),
        fetch(apiUrl('/api/admin/cms/avatars'), { cache: 'no-store', credentials: 'include', headers: hdrs })
          .then((r) => readJsonSafe<{ avatars?: AvatarPresetItem[] }>(r))
          .then((p) => {
            if (p.ok && p.data?.avatars) setAvatarPresets(p.data.avatars);
          }),
      ]).then(markFresh);
    } else if (activeSection === 'faqs' && hasPerm('faqs')) {
      fetch(apiUrl('/api/admin/cms/faqs'), { cache: 'no-store', credentials: 'include', headers: hdrs })
        .then((r) => readJsonSafe<{ faqs?: CmsFaqItem[] }>(r))
        .then((p) => {
          if (p.ok && p.data?.faqs) {
            setFaqItems(p.data.faqs);
            markFresh();
          }
        });
    } else if (activeSection === 'content' && hasPerm('content')) {
      fetch(apiUrl('/api/admin/cms/content'), { cache: 'no-store', credentials: 'include', headers: hdrs })
        .then((r) => readJsonSafe<{ websiteContent?: WebsiteContentConfig }>(r))
        .then((p) => {
          if (p.ok && p.data?.websiteContent) {
            setWebsiteContent(p.data.websiteContent);
            markFresh();
          }
        });
    } else if (activeSection === 'logs' && hasPerm('logs')) {
      fetch(apiUrl('/api/admin/logs'), { cache: 'no-store', credentials: 'include', headers: hdrs })
        .then((r) => readJsonSafe<{ logs?: AdminAuditLog[] }>(r))
        .then((p) => {
          if (p.ok && p.data?.logs) {
            setAuditLogs(p.data.logs);
            markFresh();
          }
        });
    } else if (activeSection === 'security' && hasPerm('security')) {
      setLoadingSecurity(true);
      fetch(apiUrl('/api/admin/security/overview'), { cache: 'no-store', credentials: 'include', headers: hdrs })
        .then((r) =>
          readJsonSafe<{ overview?: SecurityCenterOverview; security?: SecuritySettings }>(r)
        )
        .then((p) => {
          if (p.ok && p.data) {
            if (p.data.overview) setSecurityOverview(p.data.overview);
            if (p.data.security) setSecuritySettings(p.data.security);
            markFresh();
          }
        })
        .finally(() => setLoadingSecurity(false));
    } else if (activeSection === 'settings' && hasPerm('settings')) {
      fetch(apiUrl('/api/admin/settings/system'), { cache: 'no-store', credentials: 'include', headers: hdrs })
        .then((r) => readJsonSafe<{ system?: SystemSettings }>(r))
        .then((p) => {
          if (p.ok && p.data?.system) {
            setSystemSettings(p.data.system);
            markFresh();
          }
        });
    }
  }, [activeSection, authToken, hasPerm, fetchUsersPage, fetchComplaintsPage, fetchErrorLogsPage]);

  const showNotice = (msg: string) => {
    setError(null);
    setNotice(msg);
  };

  const handleToggleUserPlugin = async (user: AdminUserSummary) => {
    setPluginSavingId(user.id);
    setError(null);
    try {
      const nextAllowed = !user.pluginAllowed;
      const res = await fetch(
        apiUrl(`/api/admin/users/${encodeURIComponent(user.id)}/plugin`),
        {
          method: 'PATCH',
          cache: 'no-store',
          headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
          credentials: 'include',
          body: JSON.stringify({ allowed: nextAllowed }),
        }
      );
      const parsed = await readJsonSafe<{ ok?: boolean; pluginAllowed?: boolean; error?: string }>(res);
      if (!parsed.ok) {
        setError(parsed.error || 'تعذّر تحديث صلاحية الـ plugin.');
        return;
      }
      setUsersList((prev) =>
        prev.map((u) => (u.id === user.id ? { ...u, pluginAllowed: nextAllowed } : u))
      );
      showNotice(
        nextAllowed
          ? `Plugin access enabled for ${user.email}.`
          : `Plugin access revoked for ${user.email}.`
      );
    } finally {
      setPluginSavingId(null);
    }
  };

  const handleResolveErrorLog = async (entry: ProviderFailureLogEntry) => {
    setResolvingErrorId(entry.id);
    setError(null);
    try {
      const nextResolved = !entry.resolved;
      const res = await fetch(
        apiUrl(`/api/admin/error-logs/${encodeURIComponent(entry.id)}/resolve`),
        {
          method: 'PATCH',
          cache: 'no-store',
          headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
          credentials: 'include',
          body: JSON.stringify({ resolved: nextResolved }),
        }
      );
      const parsed = await readJsonSafe<{ entry?: ProviderFailureLogEntry; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.entry) {
        setError(parsed.error || 'تعذّر تحديث حالة سجل الخطأ.');
        return;
      }
      setErrorLogs((prev) =>
        prev.map((item) => (item.id === entry.id ? parsed.data!.entry! : item))
      );
      showNotice(nextResolved ? 'تم تعليم السجل كـ (تم الحل).' : 'تمت إعادة فتح السجل.');
    } finally {
      setResolvingErrorId(null);
    }
  };

  const handleToggleUserStatus = async (user: AdminUserSummary) => {
    setSavingFlag(true);
    setError(null);
    try {
      const nextStatus = user.status === 'active' ? 'suspended' : 'active';
      const res = await fetch(
        apiUrl(`/api/admin/users/${encodeURIComponent(user.id)}/status`),
        {
          method: 'PATCH',
          cache: 'no-store',
          headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
          credentials: 'include',
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      const parsed = await readJsonSafe<{ error?: string }>(res);
      if (!parsed.ok) {
        setError(parsed.error || 'تعذّر تحديث حالة الحساب.');
        return;
      }
      setUsersList((prev) =>
        prev.map((u) => (u.id === user.id ? { ...u, status: nextStatus } : u))
      );
      setConfirmUserToggle(null);
      showNotice(`User ${user.email} is now ${nextStatus}.`);
    } finally {
      setSavingFlag(false);
    }
  };

  const handleOpenUserDetail = async (userId: string) => {
    setLoadingUserDetail(true);
    setUserDetail(null);
    setError(null);
    try {
      const res = await fetch(
        apiUrl(`/api/admin/users/${encodeURIComponent(userId)}/detail`),
        {
          cache: 'no-store',
          credentials: 'include',
          headers: getAuthHeaders(authToken),
        }
      );
      const parsed = await readJsonSafe<AdminUserDetail & { error?: string }>(res);
      if (!parsed.ok || !parsed.data?.user) {
        setError(parsed.error || 'تعذّر تحميل تفاصيل المستخدم.');
        return;
      }
      setUserDetail(parsed.data);
    } finally {
      setLoadingUserDetail(false);
    }
  };

  const handleExportDownload = async (endpoint: string, fallbackFilename: string) => {
    setError(null);
    try {
      const res = await fetch(apiUrl(endpoint), {
        cache: 'no-store',
        credentials: 'include',
        headers: getAuthHeaders(authToken),
      });
      if (!res.ok) {
        setError('تعذّر تصدير البيانات من الخادم.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fallbackFilename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showNotice(`Exported ${fallbackFilename}`);
    } catch {
      setError('فشل تحميل ملف التصدير.');
    }
  };

  const handleRunAdminUidCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    setUidCheckLoading(true);
    setError(null);
    setUidCheckProfile(null);
    try {
      const res = await fetch(apiUrl('/api/freefire/check-account'), {
        method: 'POST',
        cache: 'no-store',
        credentials: 'include',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          uid: testUid.trim(),
          region: testRegion,
        }),
      });
      const parsed = await readJsonSafe<{
        profile?: FreeFireAccountProfile;
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data?.profile) {
        setError(parsed.error || 'Lookup failed.');
        await loadOverview();
        return;
      }
      setUidCheckProfile(parsed.data.profile);
      await loadOverview();
    } finally {
      setUidCheckLoading(false);
    }
  };

  const handleReplyComplaint = async (complaintId: string) => {
    const replyText = complaintReplyMap[complaintId]?.trim();
    if (!replyText) return;
    setSavingFlag(true);
    try {
      const res = await fetch(
        apiUrl(`/api/admin/complaints/${encodeURIComponent(complaintId)}/reply`),
        {
          method: 'POST',
          cache: 'no-store',
          headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
          credentials: 'include',
          body: JSON.stringify({ reply: replyText, status: 'replied' }),
        }
      );
      const parsed = await readJsonSafe<{ error?: string }>(res);
      if (!parsed.ok) {
        setError(parsed.error || 'تعذّر إرسال الرد.');
        return;
      }
      setComplaintReplyMap((prev) => ({ ...prev, [complaintId]: '' }));
      showNotice('Reply sent & player notified.');
      await Promise.all([
        loadOverview(),
        fetchComplaintsPage({ cursor: null, append: false }),
      ]);
    } finally {
      setSavingFlag(false);
    }
  };

  const handleComplaintStatus = async (
    complaintId: string,
    status: ComplaintStatus
  ) => {
    setSavingFlag(true);
    try {
      const res = await fetch(
        apiUrl(`/api/admin/complaints/${encodeURIComponent(complaintId)}/status`),
        {
          method: 'PATCH',
          cache: 'no-store',
          headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
          credentials: 'include',
          body: JSON.stringify({ status }),
        }
      );
      if (res.ok) await loadOverview();
    } finally {
      setSavingFlag(false);
    }
  };

  const handleSaveAiSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingFlag(true);
    setError(null);
    try {
      const res = await fetch(apiUrl('/api/admin/ai-settings'), {
        method: 'PATCH',
        cache: 'no-store',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          aiEnabled,
          autoReplyEnabled,
          autoReplyTemplate,
          rateLimitPerMinute: aiRateLimit,
          knowledgeBase: knowledgeBaseItems,
          providerConfig: aiProviderConfig,
        }),
      });
      const parsed = await readJsonSafe<{ error?: string }>(res);
      if (!parsed.ok) {
        setError(parsed.error || 'تعذّر حفظ إعدادات الذكاء الاصطناعي.');
        return;
      }
      showNotice('Krypton AI Engine settings saved successfully.');
      await Promise.all([loadOverview(), Promise.resolve(onCatalogUpdated())]);
    } finally {
      setSavingFlag(false);
    }
  };

  const handleTestAi = async () => {
    setTestingAi(true);
    setAiTestMsg(null);
    try {
      const res = await fetch(apiUrl('/api/admin/ai/test'), {
        method: 'POST',
        cache: 'no-store',
        headers: getAuthHeaders(authToken),
        credentials: 'include',
      });
      const parsed = await readJsonSafe<{
        test?: { ok: boolean; model: string; latencyMs: number; message: string };
        error?: string;
      }>(res);
      if (parsed.ok && parsed.data?.test) {
        const t = parsed.data.test;
        setAiTestMsg(
          `${t.ok ? 'OK' : 'Error'} · ${t.model} · ${t.latencyMs}ms · ${t.message}`
        );
      } else {
        setAiTestMsg(parsed.error || 'AI test failed.');
      }
      await loadOverview();
    } finally {
      setTestingAi(false);
    }
  };

  const handleSaveJsonSetting = async <T = Record<string, unknown>>(
    endpoint: string,
    payload: unknown,
    successMsg: string,
    onSaved?: (data: T) => void
  ) => {
    setSavingFlag(true);
    setError(null);
    try {
      const res = await fetch(apiUrl(endpoint), {
        method: 'PUT',
        cache: 'no-store',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const parsed = await readJsonSafe<T & { error?: string }>(res);
      if (!parsed.ok) {
        setError(parsed.error || 'تعذّر الحفظ.');
        return;
      }
      if (parsed.data && onSaved) {
        onSaved(parsed.data);
      }
      await Promise.resolve(onCatalogUpdated());
      showNotice(successMsg);
    } finally {
      setSavingFlag(false);
    }
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingFlag(true);
    setError(null);
    try {
      const res = await fetch(apiUrl('/api/admin/notifications/broadcast'), {
        method: 'POST',
        cache: 'no-store',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          target: notifTarget,
          userId: notifTarget === 'user' ? notifUserId.trim() : undefined,
          title: notifTitle.trim(),
          body: notifBody.trim(),
        }),
      });
      const parsed = await readJsonSafe<{ sentCount?: number; error?: string }>(
        res
      );
      if (!parsed.ok) {
        setError(parsed.error || 'تعذّر إرسال الإشعار.');
        return;
      }
      setNotifTitle('');
      setNotifBody('');
      showNotice(`Notification delivered to ${parsed.data?.sentCount ?? 0} user(s).`);
    } finally {
      setSavingFlag(false);
    }
  };

  const handleCheckSupabaseHealth = async () => {
    setSupabaseHealthMsg('Checking...');
    const res = await fetch(apiUrl('/api/admin/supabase-status'), {
      cache: 'no-store',
      credentials: 'include',
      headers: getAuthHeaders(authToken),
    });
    const parsed = await readJsonSafe<SupabaseDiagnosticStatus>(res);
    if (parsed.ok && parsed.data) {
      setSupabaseDiag(parsed.data);
      setSupabaseHealthMsg(
        parsed.data.connected
          ? `Healthy (${parsed.data.latencyMs ?? 0}ms)`
          : parsed.data.configured
          ? `${parsed.data.status}: ${parsed.data.error || 'Unreachable'}`
          : 'Not configured (Local JSON store active)'
      );
    }
  };

  const refreshSecurityCenter = async () => {
    setLoadingSecurity(true);
    try {
      const res = await fetch(apiUrl('/api/admin/security/overview'), {
        cache: 'no-store',
        credentials: 'include',
        headers: getAuthHeaders(authToken),
      });
      const parsed = await readJsonSafe<{
        overview?: SecurityCenterOverview;
        security?: SecuritySettings;
      }>(res);
      if (parsed.ok && parsed.data) {
        if (parsed.data.overview) setSecurityOverview(parsed.data.overview);
        if (parsed.data.security) setSecuritySettings(parsed.data.security);
      }
    } finally {
      setLoadingSecurity(false);
    }
  };

  const handleRunSecurityScan = async () => {
    setScanningSecurity(true);
    setError(null);
    try {
      const res = await fetch(apiUrl('/api/admin/security/scan'), {
        method: 'POST',
        cache: 'no-store',
        credentials: 'include',
        headers: getAuthHeaders(authToken),
      });
      const parsed = await readJsonSafe<{ scan?: SecuritySelfScanResult; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.scan) {
        setError(parsed.error || 'تعذّر تنفيذ الفحص الأمني.');
        return;
      }
      await refreshSecurityCenter();
      showNotice(`Security scan completed (Score: ${parsed.data.scan.score}/100).`);
    } finally {
      setScanningSecurity(false);
    }
  };

  const handleAcknowledgeAlert = async (alertId: string) => {
    setSavingFlag(true);
    setError(null);
    try {
      const res = await fetch(
        apiUrl(`/api/admin/security/alerts/${encodeURIComponent(alertId)}/acknowledge`),
        {
          method: 'POST',
          cache: 'no-store',
          credentials: 'include',
          headers: getAuthHeaders(authToken),
        }
      );
      const parsed = await readJsonSafe<{ error?: string }>(res);
      if (!parsed.ok) {
        setError(parsed.error || 'تعذّر إغلاق التنبيه.');
        return;
      }
      await refreshSecurityCenter();
      showNotice('Security alert acknowledged.');
    } finally {
      setSavingFlag(false);
    }
  };

  const handleBlockOrUnblockIp = async (ip: string, block: boolean) => {
    setSavingFlag(true);
    setError(null);
    try {
      const res = block
        ? await fetch(apiUrl('/api/admin/security/ip-block'), {
            method: 'POST',
            cache: 'no-store',
            credentials: 'include',
            headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
            body: JSON.stringify({ ip }),
          })
        : await fetch(apiUrl(`/api/admin/security/ip-block/${encodeURIComponent(ip)}`), {
            method: 'DELETE',
            cache: 'no-store',
            credentials: 'include',
            headers: getAuthHeaders(authToken),
          });
      const parsed = await readJsonSafe<{ security?: SecuritySettings; error?: string }>(res);
      if (!parsed.ok) {
        setError(parsed.error || 'تعذّر تحديث قائمة حظر IP.');
        return;
      }
      if (parsed.data?.security) setSecuritySettings(parsed.data.security);
      await refreshSecurityCenter();
      showNotice(block ? `IP ${ip} blocked.` : `IP ${ip} unblocked.`);
    } finally {
      setSavingFlag(false);
    }
  };

  const handleRevokeUserSessions = async () => {
    const target = revokeTargetInput.trim();
    if (!target) return;
    setSavingFlag(true);
    setError(null);
    try {
      const res = await fetch(apiUrl('/api/admin/security/revoke-user-sessions'), {
        method: 'POST',
        cache: 'no-store',
        credentials: 'include',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ emailOrUserId: target }),
      });
      const parsed = await readJsonSafe<{ email?: string; error?: string }>(res);
      if (!parsed.ok) {
        setError(parsed.error || 'تعذّر إنهاء الجلسات.');
        return;
      }
      setRevokeTargetInput('');
      await refreshSecurityCenter();
      showNotice(`All sessions revoked for ${parsed.data?.email || target}.`);
    } finally {
      setSavingFlag(false);
    }
  };

  const handleToggleMaintenanceEmergency = async (enabled: boolean) => {
    setSavingFlag(true);
    setError(null);
    try {
      const res = await fetch(apiUrl('/api/admin/security/maintenance'), {
        method: 'POST',
        cache: 'no-store',
        credentials: 'include',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ enabled }),
      });
      const parsed = await readJsonSafe<{ system?: SystemSettings; error?: string }>(res);
      if (!parsed.ok) {
        setError(parsed.error || 'تعذّر تبديل وضع الصيانة.');
        return;
      }
      if (parsed.data?.system) {
        setSystemSettings(parsed.data.system);
        setOverview((prev) =>
          prev ? { ...prev, systemSettings: parsed.data!.system! } : prev
        );
      }
      await Promise.all([
        Promise.resolve(onCatalogUpdated()),
        refreshSecurityCenter(),
        fetchLiveStatus({ live: false }),
      ]);
      showNotice(enabled ? 'Emergency Maintenance Mode ACTIVATED.' : 'Maintenance Mode deactivated.');
    } finally {
      setSavingFlag(false);
    }
  };

  const stats = overview?.stats;
  const activeNavMeta =
    SIDEBAR_ITEMS.find((s) => s.id === activeSection) || SIDEBAR_ITEMS[0];
  const activeCategoryMeta =
    ADMIN_CATEGORIES.find((c) => c.sections.includes(activeSection)) || ADMIN_CATEGORIES[0];

  useEffect(() => {
    if (activeCategoryMeta && !openCategories[activeCategoryMeta.id]) {
      setOpenCategories((prev) => ({ ...prev, [activeCategoryMeta.id]: true }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCategoryMeta?.id]);

  return (
    <div
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className="min-h-dvh w-full overflow-x-clip bg-[#080B16] text-[#F8FAFC] flex"
    >
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden lg:flex ${
          sidebarCollapsed ? 'lg:w-[76px]' : 'lg:w-[272px]'
        } lg:flex-col lg:shrink-0 border-e border-white/10 bg-[#080B16] lg:sticky lg:top-0 lg:h-dvh transition-[width] duration-200`}
      >
        <div className="px-4 py-4 border-b border-white/10 flex items-center justify-between gap-2">
          {!sidebarCollapsed && <BrandLogo size="sm" showWordmark />}
          <button
            type="button"
            onClick={toggleSidebarCollapse}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg border border-white/10 bg-[#0E1326] text-[#CBD5E1] hover:border-[#00E5FF]/50 hover:text-white cursor-pointer shrink-0"
          >
            {sidebarCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        </div>

        {!sidebarCollapsed && (
          <div className="px-3 pt-3">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-[#64748B] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={sidebarSearch}
                onChange={(e) => setSidebarSearch(e.target.value)}
                placeholder={
                  lang === 'ar'
                    ? 'بحث سريع في الأقسام...'
                    : lang === 'fr'
                    ? 'Filtrer les sections...'
                    : 'Quick filter sections...'
                }
                className="w-full rounded-xl border border-white/10 bg-[#0E1326] ps-8 pe-3 py-2 text-xs text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#00E5FF]/60 focus:outline-none"
              />
            </div>
          </div>
        )}

        <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-2">
          {ADMIN_CATEGORIES.map((cat) => {
            const q = sidebarSearch.trim().toLowerCase();
            const catSections = cat.sections.filter((sId) => {
              const found = visibleSections.find((v) => v.id === sId);
              if (!found) return false;
              if (!q) return true;
              return (
                cat.label.ar.toLowerCase().includes(q) ||
                cat.label.en.toLowerCase().includes(q) ||
                found.label.ar.toLowerCase().includes(q) ||
                found.label.en.toLowerCase().includes(q) ||
                found.label.fr.toLowerCase().includes(q) ||
                found.id.toLowerCase().includes(q)
              );
            });
            if (catSections.length === 0) return null;
            const isOpen = sidebarCollapsed || Boolean(q) || Boolean(openCategories[cat.id]);
            const hasActiveChild = catSections.includes(activeSection);
            return (
              <div
                key={cat.id}
                className={`rounded-xl border ${
                  hasActiveChild ? 'border-[#00E5FF]/25 bg-[#0E1326]/60' : 'border-white/5 bg-[#0E1326]/25'
                } p-1`}
              >
                {!sidebarCollapsed && (
                  <button
                    type="button"
                    onClick={() => toggleCategory(cat.id)}
                    aria-expanded={isOpen}
                    className="w-full flex items-center justify-between gap-2 px-2 py-1.5 text-[11px] font-semibold text-[#CBD5E1] hover:text-white cursor-pointer"
                  >
                    <span className="truncate">{cat.label[lang]}</span>
                    {isOpen ? (
                      <ChevronDown className="h-3.5 w-3.5 text-[#64748B] shrink-0" />
                    ) : (
                      <ChevronRight className={`h-3.5 w-3.5 text-[#64748B] shrink-0 ${lang === 'ar' ? 'rotate-180' : ''}`} />
                    )}
                  </button>
                )}
                {isOpen && (
                  <div className="space-y-0.5 pt-0.5">
                    {catSections.map((sId) => {
                      const item = visibleSections.find((v) => v.id === sId);
                      if (!item) return null;
                      const Icon = item.icon;
                      const active = activeSection === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          title={sidebarCollapsed ? item.label[lang] : undefined}
                          onClick={() => {
                            setActiveSection(item.id);
                            setNotice(null);
                            setError(null);
                          }}
                          className={`w-full flex items-center ${
                            sidebarCollapsed ? 'justify-center px-2' : 'gap-2.5 px-2.5'
                          } rounded-lg py-2 text-xs font-medium transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#00E5FF] text-[#080B16] font-bold'
                              : 'text-[#94A3B8] hover:bg-[#0E1326] hover:text-[#F8FAFC]'
                          }`}
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          {!sidebarCollapsed && <span className="truncate">{item.label[lang]}</span>}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="p-2.5 border-t border-white/10 space-y-2">
          <button
            type="button"
            title={sidebarCollapsed ? 'Back to Public Site' : undefined}
            onClick={onBackToSite}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#0E1326] py-2 text-xs text-[#F8FAFC] hover:border-[#E2E8F0] cursor-pointer"
          >
            <ArrowLeft className={`h-3.5 w-3.5 shrink-0 ${lang === 'ar' ? 'rotate-180' : ''}`} />
            {!sidebarCollapsed && (
              <span className="truncate">
                {lang === 'ar'
                  ? 'العودة للموقع العام'
                  : lang === 'fr'
                  ? 'Retour au site'
                  : 'Back to Public Site'}
              </span>
            )}
          </button>
          <button
            type="button"
            title={sidebarCollapsed ? 'Sign Out' : undefined}
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-red-400/30 py-2 text-xs text-red-300 hover:bg-red-500/10 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" />
            {!sidebarCollapsed && (
              <span className="truncate">
                {lang === 'ar' ? 'تسجيل الخروج' : lang === 'fr' ? 'Déconnexion' : 'Sign Out'}
              </span>
            )}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/75"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-[#080B16] border-e border-white/10 flex flex-col h-dvh pb-[env(safe-area-inset-bottom)]">
            <div className="px-4 py-4 pt-[max(1rem,env(safe-area-inset-top))] border-b border-white/10 flex items-center justify-between">
              <BrandLogo size="sm" showWordmark />
              <button
                type="button"
                aria-label="Close admin menu"
                onClick={() => setSidebarOpen(false)}
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="px-3 pt-3">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-[#64748B] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={sidebarSearch}
                  onChange={(e) => setSidebarSearch(e.target.value)}
                  placeholder={
                    lang === 'ar'
                      ? 'بحث في الأقسام...'
                      : lang === 'fr'
                      ? 'Filtrer...'
                      : 'Filter sections...'
                  }
                  className="w-full rounded-xl border border-white/10 bg-[#0E1326] ps-8 pe-3 py-2 text-xs text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#00E5FF]/60 focus:outline-none"
                />
              </div>
            </div>
            <nav className="flex-1 overflow-y-auto overscroll-contain p-3 space-y-3">
              {ADMIN_CATEGORIES.map((cat) => {
                const q = sidebarSearch.trim().toLowerCase();
                const catSections = cat.sections.filter((sId) => {
                  const found = visibleSections.find((v) => v.id === sId);
                  if (!found) return false;
                  if (!q) return true;
                  return (
                    found.label.ar.toLowerCase().includes(q) ||
                    found.label.en.toLowerCase().includes(q) ||
                    found.label.fr.toLowerCase().includes(q) ||
                    found.id.toLowerCase().includes(q)
                  );
                });
                if (catSections.length === 0) return null;
                return (
                  <div key={cat.id} className="space-y-1 rounded-xl border border-white/5 bg-[#0E1326]/35 p-1.5">
                    <div className="px-2.5 pt-1 text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]/70">
                      {cat.label[lang]}
                    </div>
                    {catSections.map((sId) => {
                      const item = visibleSections.find((v) => v.id === sId);
                      if (!item) return null;
                      const Icon = item.icon;
                      const active = activeSection === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setActiveSection(item.id);
                            setSidebarOpen(false);
                          }}
                          className={`w-full min-h-[42px] flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium cursor-pointer transition-all ${
                            active
                              ? 'bg-[#00E5FF] text-[#080B16] font-bold shadow-md shadow-[#00E5FF]/20'
                              : 'text-[#94A3B8] hover:bg-[#0E1326]'
                          }`}
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          <span className="truncate">{item.label[lang]}</span>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </nav>
            <div className="p-3 border-t border-white/10 flex gap-2">
              <button
                type="button"
                onClick={onBackToSite}
                className="flex-1 min-h-[42px] rounded-xl border border-white/10 py-2 text-xs text-[#F8FAFC] cursor-pointer"
              >
                {lang === 'ar' ? 'الموقع العام' : lang === 'fr' ? 'Site public' : 'Public Site'}
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="min-h-[42px] rounded-xl border border-red-400/30 px-3.5 py-2 text-xs text-red-300 cursor-pointer"
              >
                {lang === 'ar' ? 'خروج' : lang === 'fr' ? 'Sortir' : 'Out'}
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 border-b border-white/10 bg-[#080B16]/95 backdrop-blur-md px-3 sm:px-6 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open admin menu"
              className="lg:hidden min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-white/10 bg-[#0E1326] p-2 text-[#F8FAFC] shrink-0 cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] text-[#94A3B8] truncate">
                <button
                  type="button"
                  onClick={() => setActiveSection('overview')}
                  className="hover:text-[#00E5FF] cursor-pointer whitespace-nowrap"
                >
                  {lang === 'ar' ? 'الإدارة' : 'Admin'}
                </button>
                <span aria-hidden="true">/</span>
                <span className="truncate">{activeCategoryMeta.label[lang]}</span>
                <span aria-hidden="true">/</span>
                <span className="text-[#E2E8F0] truncate">{activeNavMeta.label[lang]}</span>
              </div>
              <div className="flex items-center gap-2 min-w-0">
                {sectionHistory.length > 0 && (
                  <button
                    type="button"
                    onClick={handleBackSection}
                    aria-label="Back to previous section"
                    className="inline-flex items-center justify-center rounded-md border border-white/10 px-1.5 py-0.5 text-[11px] text-[#CBD5E1] hover:border-[#00E5FF]/50 hover:text-white cursor-pointer shrink-0"
                  >
                    <ChevronLeft className={`h-3.5 w-3.5 ${lang === 'ar' ? 'rotate-180' : ''}`} />
                  </button>
                )}
                <h1 className="font-display text-sm sm:text-lg font-bold text-[#F8FAFC] truncate">
                  {activeNavMeta.label[lang]}
                </h1>
              </div>
              <p className="hidden sm:block text-[11px] text-[#94A3B8] truncate">
                {activeCategoryMeta.description[lang]}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 shrink-0">
            <LanguageDropdown lang={lang} onSelectLang={setLang} compact />

            <button
              type="button"
              onClick={() => void loadOverview()}
              disabled={loadingOverview}
              className="min-h-[36px] rounded-lg border border-white/10 bg-[#0E1326] px-2.5 sm:px-3 py-1.5 text-xs text-[#F8FAFC] hover:border-[#E2E8F0] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingOverview ? 'animate-spin' : ''}`}
              />
              <span className="hidden sm:inline">
                {lang === 'ar' ? 'تحديث' : lang === 'fr' ? 'Actualiser' : 'Refresh'}
              </span>
            </button>

            <div className="hidden sm:block text-end text-[11px] font-mono-tabular">
              <div className="text-[#F8FAFC]">{currentUser.email}</div>
              <div className="text-[#00E5FF]">
                {currentUser.adminRole?.replace('_', ' ')}
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-3 sm:p-6 space-y-5 sm:space-y-6 max-w-[1440px] w-full mx-auto min-w-0">
          <Suspense fallback={<AdminPanelSkeleton />}>
          {error && (
            <div className="rounded-xl border border-red-400/35 bg-red-500/10 px-4 py-3 text-xs text-red-200 flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {notice && (
            <div className="rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-4 py-3 text-xs text-[#00E5FF] flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {/* 1. OVERVIEW */}
          {activeSection === 'overview' && overview && stats && (
            <div className="space-y-6">
              {/* Independent Live Service & Provider Status Panel */}
              <AdminLiveStatusPanel
                statusReport={liveStatusReport || overview.liveStatus || null}
                checking={checkingLiveStatus}
                fetchFailed={liveStatusFetchFailed}
                lastClientCheckedAt={lastLiveSyncAt}
                onRefreshLive={() => void fetchLiveStatus({ live: true })}
                lang={lang}
              />

              {/* Color-Coded Gaming Premium KPI Grid */}
              {(() => {
                const effAura = liveStatusFetchFailed
                  ? 'OFFLINE'
                  : liveStatusReport?.primaryProvider.status ||
                    overview.liveStatus?.primaryProvider.status ||
                    (stats.providerAvailable ? 'ONLINE' : 'CHECKING');
                const effPubg = liveStatusFetchFailed
                  ? 'OFFLINE'
                  : liveStatusReport?.pubgProvider.status ||
                    overview.liveStatus?.pubgProvider.status ||
                    (stats.pubgProviderAvailable ? 'ONLINE' : 'OFFLINE');
                const stateColor = (s: string) =>
                  s === 'ONLINE'
                    ? 'text-[#00E5FF]'
                    : s === 'DEGRADED'
                    ? 'text-amber-300'
                    : s === 'CHECKING'
                    ? 'text-[#94A3B8]'
                    : 'text-red-400';
                const totalAllChecks = stats.totalAccountChecks + stats.totalPubgChecks;
                const successRateVal = typeof stats.successRate === 'number'
                  ? `${stats.successRate}%`
                  : totalAllChecks > 0
                  ? `${Math.round(((stats.successfulAccountChecks + stats.successfulPubgChecks) / totalAllChecks) * 100)}%`
                  : '100%';
                const avgLatencyVal = `${stats.avgResponseTimeMs ?? 0}ms`;
                const kpis = [
                  { label: lang === 'ar' ? 'إجمالي الفحوصات' : lang === 'fr' ? 'Total vérifications' : 'Total Checks', value: totalAllChecks, tone: 'text-[#00E5FF]', accent: 'border-t-[#00E5FF]/85' },
                  { label: lang === 'ar' ? 'نسبة النجاح' : lang === 'fr' ? 'Taux de réussite' : 'Success Rate', value: successRateVal, tone: 'text-[#00FF87]', accent: 'border-t-[#00FF87]/85' },
                  { label: lang === 'ar' ? 'متوسط زمن الاستجابة' : lang === 'fr' ? 'Temps de réponse moy.' : 'Avg Response Time', value: avgLatencyVal, tone: 'text-[#E2E8F0]', accent: 'border-t-[#00E5FF]/80' },
                  { label: lang === 'ar' ? 'إجمالي المستخدمين' : lang === 'fr' ? 'Utilisateurs totaux' : 'Total Users', value: stats.totalUsers, tone: 'text-[#F8FAFC]', accent: 'border-t-[#00E5FF]/75' },
                  { label: lang === 'ar' ? 'المستخدمون النشطون' : lang === 'fr' ? 'Utilisateurs actifs' : 'Active Users', value: stats.activeUsers, tone: 'text-[#00E5FF]', accent: 'border-t-[#00E5FF]/75' },
                  { label: lang === 'ar' ? 'جدد (24 ساعة)' : lang === 'fr' ? 'Nouveaux (24h)' : 'New Users (24h)', value: stats.newRegistrations24h, tone: 'text-[#00FF87]', accent: 'border-t-[#00E5FF]/80' },
                  { label: lang === 'ar' ? 'إجمالي فحوصات FF' : lang === 'fr' ? 'Vérif. FF totales' : 'FF Checks Total', value: stats.totalAccountChecks, tone: 'text-[#60A5FA]', accent: 'border-t-[#00E5FF]/75' },
                  { label: lang === 'ar' ? 'فحوصات FF الناجحة' : lang === 'fr' ? 'Vérif. FF OK' : 'FF Checks OK', value: stats.successfulAccountChecks, tone: 'text-[#00E5FF]', accent: 'border-t-[#00E5FF]/75' },
                  { label: lang === 'ar' ? 'إجمالي فحوصات PUBG' : lang === 'fr' ? 'Vérif. PUBG totales' : 'PUBG Checks Total', value: stats.totalPubgChecks, tone: 'text-[#E2E8F0]', accent: 'border-t-[#00E5FF]/60' },
                  { label: lang === 'ar' ? 'بطاقات DNA المنشأة' : lang === 'fr' ? 'Cartes DNA' : 'DNA Cards Minted', value: stats.totalDnaCards, tone: 'text-[#00E5FF]', accent: 'border-t-[#00E5FF]/75' },
                  { label: lang === 'ar' ? 'طلبات الذكاء الاصطناعي' : lang === 'fr' ? 'Requêtes IA' : 'AI Requests', value: stats.aiRequestsTotal, tone: 'text-[#00FF87]', accent: 'border-t-[#00E5FF]/75' },
                  { label: lang === 'ar' ? 'الشكاوى المفتوحة' : lang === 'fr' ? 'Plaintes ouvertes' : 'Open Complaints', value: stats.openComplaints, tone: stats.openComplaints > 0 ? 'text-amber-300' : 'text-[#E2E8F0]', accent: 'border-t-amber-400/75' },
                  { label: overview.liveStatus?.primaryProvider.name ? `${overview.liveStatus.primaryProvider.name} (Primary)` : (lang === 'ar' ? 'مزود FF الأساسي' : 'Primary FF Provider'), value: effAura, tone: stateColor(effAura), accent: effAura === 'ONLINE' ? 'border-t-[#00E5FF]' : 'border-t-red-400' },
                  { label: lang === 'ar' ? 'مزود فحص PUBG' : lang === 'fr' ? 'API PUBG' : 'PUBG API Provider', value: effPubg, tone: stateColor(effPubg), accent: effPubg === 'ONLINE' ? 'border-t-[#00E5FF]/80' : 'border-t-red-400' },
                ];
                return (
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                    {kpis.map((kpi) => (
                      <div
                        key={kpi.label}
                        className={`rounded-xl border border-white/10 border-t-2 ${kpi.accent} bg-[#0E1326] p-3.5 hover:border-[#00E5FF]/45 transition-colors`}
                      >
                        <div className="text-[11px] text-[#94A3B8]">{kpi.label}</div>
                        <div className={`mt-1 text-lg font-bold font-mono-tabular ${kpi.tone}`}>
                          {kpi.value}
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()}

              {/* Secondary Platform Indicators */}
              <div className="rounded-xl border border-[#00E5FF]/25 bg-[#0E1326] p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8] mb-3 flex items-center gap-2">
                  <Activity className="h-3.5 w-3.5 text-[#00E5FF]" />
                  <span>Platform Subsystem Status</span>
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs font-mono-tabular">
                  {Object.entries(overview.systemHealth).map(([k, v]) => (
                    <div
                      key={k}
                      className="rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <span className="text-[#94A3B8] truncate">{k}</span>
                      <span
                        className={
                          v === 'healthy' || v === 'active'
                            ? 'text-[#00E5FF] font-bold'
                            : v === 'degraded'
                            ? 'text-amber-300 font-bold'
                            : v === 'error'
                            ? 'text-red-400 font-bold'
                            : 'text-[#94A3B8]'
                        }
                      >
                        {v}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Interactive Charts */}
              <AdminCharts charts={overview.charts} lang={lang} />

              {/* Recent Registrations, DNA Cards & Audit Logs */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="rounded-xl border border-white/10 bg-[#0E1326] p-4 space-y-3">
                  <h3 className="text-xs font-bold text-[#F8FAFC]">
                    Recent Registrations
                  </h3>
                  <div className="space-y-2 text-xs">
                    {overview.recentUsers.slice(0, 6).map((u) => (
                      <div
                        key={u.id}
                        className="flex items-center justify-between gap-2 border-b border-white/5 pb-2"
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <UserAvatar
                            src={u.avatarUrl}
                            name={u.fullName || u.username}
                            size="xs"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold text-[#F8FAFC] truncate">
                              {u.fullName || u.username}
                            </div>
                            <div className="text-[11px] text-[#94A3B8] truncate">
                              {u.email}
                            </div>
                          </div>
                        </div>
                        <span className="font-mono-tabular text-[11px] text-[#00E5FF] shrink-0">
                          {u.createdAt.slice(0, 10)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#0E1326] p-4 space-y-3">
                  <h3 className="text-xs font-bold text-[#F8FAFC]">
                    Recent DNA Cards
                  </h3>
                  <div className="space-y-2 text-xs">
                    {(overview.dnaCards || []).length === 0 ? (
                      <p className="text-[11px] text-[#94A3B8]">
                        No KRYPTON DNA cards generated yet.
                      </p>
                    ) : (
                      (overview.dnaCards || []).slice(0, 6).map((card) => (
                        <div
                          key={card.id}
                          className="flex items-center justify-between border-b border-white/5 pb-2"
                        >
                          <div className="min-w-0">
                            <div className="font-mono-tabular font-semibold text-[#F8FAFC] truncate">
                              {card.nickname} · {card.game === 'pubg' ? 'PUBG' : 'FF'}
                            </div>
                            <div className="text-[11px] text-[#94A3B8]">
                              UID {card.uid} · {card.certificateCode}
                            </div>
                          </div>
                          <span className="font-mono-tabular text-[11px] text-[#00E5FF] shrink-0">
                            FREE
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#0E1326] p-4 space-y-3">
                  <h3 className="text-xs font-bold text-[#F8FAFC]">
                    Recent Admin Audit Logs
                  </h3>
                  <div className="space-y-2 text-xs">
                    {overview.recentAuditLogs.slice(0, 6).map((log) => (
                      <div
                        key={log.id}
                        className="border-b border-white/5 pb-2"
                      >
                        <div className="font-mono-tabular text-[#E2E8F0]">
                          {log.action}
                        </div>
                        <div className="text-[11px] text-[#94A3B8] truncate">
                          {log.actorEmail} · {log.createdAt.slice(0, 16).replace('T', ' ')}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 2. USERS */}
          {activeSection === 'users' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto sm:flex-1 sm:min-w-[240px]">
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => {
                      const next = e.target.value;
                      setUserSearch(next);
                      void fetchUsersPage({ search: next, cursor: null, append: false });
                    }}
                    placeholder="Search by email, name, phone, or UID..."
                    className="w-full sm:flex-1 sm:min-w-[200px] min-w-0 max-w-md rounded-xl border border-white/10 bg-[#080B16] px-3.5 py-2 text-xs text-[#F8FAFC] min-h-[40px]"
                  />
                  <select
                    value={userStatusFilter}
                    onChange={(e) => {
                      const next = e.target.value as 'all' | 'active' | 'suspended' | 'plugin_allowed';
                      setUserStatusFilter(next);
                      void fetchUsersPage({ status: next, cursor: null, append: false });
                    }}
                    className="w-full sm:w-auto rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-xs text-[#F8FAFC] min-h-[40px]"
                  >
                    <option value="all">All Statuses</option>
                    <option value="active">Active</option>
                    <option value="suspended">Suspended</option>
                    <option value="plugin_allowed">Plugin Allowed</option>
                  </select>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {userTotal !== null && (
                    <span className="text-[11px] font-mono-tabular text-[#94A3B8]">
                      Total: {userTotal}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      void handleExportDownload(
                        '/api/admin/export/users?format=csv',
                        'krypton-users.csv'
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#00E5FF]/40 bg-[#080B16] px-3 py-2 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/10 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void handleExportDownload(
                        '/api/admin/export/users?format=json',
                        'krypton-users.json'
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-xs font-semibold text-[#F8FAFC] hover:border-[#E2E8F0] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export JSON</span>
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#0E1326] overflow-hidden">
                {loadingUsers ? (
                  <div className="p-8 text-center text-xs text-[#94A3B8]">
                    <Loader2 className="h-4 w-4 animate-spin inline mr-2 text-[#00E5FF]" />
                    Loading registered users...
                  </div>
                ) : usersList.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#94A3B8]">
                    No users match your search or filter.
                  </div>
                ) : (
                  <>
                    {/* Mobile Cards (< md) */}
                    <div className="md:hidden divide-y divide-white/10">
                      {usersList.map((u) => (
                        <div key={u.id} className="p-4 space-y-3 text-xs">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <UserAvatar
                                src={u.avatarUrl}
                                name={u.fullName || u.username}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <div className="font-semibold text-[#F8FAFC] truncate">
                                  {u.fullName || u.username}
                                </div>
                                <div className="text-[11px] text-[#94A3B8] font-mono-tabular truncate">
                                  {u.email}
                                </div>
                              </div>
                            </div>
                            <span
                              className={`shrink-0 rounded-md px-2 py-0.5 font-mono-tabular text-[10px] font-bold ${
                                u.status === 'active'
                                  ? 'bg-[#00E5FF]/15 text-[#00E5FF]'
                                  : 'bg-red-500/15 text-red-300'
                              }`}
                            >
                              {u.status}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 font-mono-tabular text-[11px] text-[#94A3B8]">
                            <span className={u.emailVerified ? 'text-[#00E5FF]' : 'text-amber-300'}>
                              {u.emailVerified ? 'Verified' : 'Unverified'} ({u.authProvider})
                            </span>
                            <span>·</span>
                            <span>{u.adminRole || 'player'}</span>
                            <span>·</span>
                            <span className="text-[#00E5FF]">{u.dnaCardsCount} DNA</span>
                            <span>·</span>
                            <span className={u.pluginAllowed ? 'text-[#00FF87]' : 'text-[#64748B]'}>
                              Plugin: {u.pluginAllowed ? 'Allowed' : 'Restricted'}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={pluginSavingId === u.id}
                              onClick={() => void handleToggleUserPlugin(u)}
                              className={`min-h-[36px] rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                                u.pluginAllowed
                                  ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                                  : 'border-white/15 bg-[#080B16] text-[#94A3B8]'
                              }`}
                            >
                              {pluginSavingId === u.id
                                ? '...'
                                : u.pluginAllowed
                                ? 'Revoke Plugin'
                                : 'Allow Plugin'}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleOpenUserDetail(u.id)}
                              className="min-h-[36px] rounded-lg border border-[#E2E8F0]/35 px-2.5 py-1 text-[11px] text-[#E2E8F0] hover:bg-[#E2E8F0]/10 cursor-pointer inline-flex items-center gap-1"
                            >
                              <Eye className="h-3 w-3" />
                              <span>Details</span>
                            </button>
                            {u.id !== currentUser.id && (
                              <button
                                type="button"
                                onClick={() => setConfirmUserToggle(u)}
                                className={`min-h-[36px] rounded-lg border px-2.5 py-1 text-[11px] cursor-pointer ${
                                  u.status === 'active'
                                    ? 'border-red-400/35 text-red-300'
                                    : 'border-[#00E5FF]/35 text-[#00E5FF]'
                                }`}
                              >
                                {u.status === 'active' ? 'Suspend' : 'Reactivate'}
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Desktop Table (>= md) */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-white/10 bg-[#080B16] text-[#94A3B8]">
                          <tr>
                            <th className="px-4 py-3">User</th>
                            <th className="px-4 py-3">Verified / Role</th>
                            <th className="px-4 py-3">DNA Cards</th>
                            <th className="px-4 py-3">Plugin Access</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/10">
                          {usersList.map((u) => (
                            <tr key={u.id} className="hover:bg-white/[0.02]">
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <UserAvatar
                                    src={u.avatarUrl}
                                    name={u.fullName || u.username}
                                    size="sm"
                                  />
                                  <div className="min-w-0">
                                    <div className="font-semibold text-[#F8FAFC] truncate">
                                      {u.fullName || u.username}
                                    </div>
                                    <div className="text-[11px] text-[#94A3B8] font-mono-tabular truncate">
                                      {u.email} · {u.phone}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-3 font-mono-tabular text-[11px]">
                                <div
                                  className={
                                    u.emailVerified ? 'text-[#00E5FF]' : 'text-amber-300'
                                  }
                                >
                                  {u.emailVerified ? 'Verified' : 'Unverified'} ({u.authProvider})
                                </div>
                                <div className="text-[#94A3B8]">
                                  {u.adminRole ? u.adminRole : 'player'}
                                </div>
                              </td>
                              <td className="px-4 py-3 font-mono-tabular text-[11px]">
                                <div className="text-[#00E5FF]">
                                  {u.dnaCardsCount} DNA
                                </div>
                              </td>
                              <td className="px-4 py-3 font-mono-tabular text-[11px]">
                                <button
                                  type="button"
                                  disabled={pluginSavingId === u.id}
                                  onClick={() => void handleToggleUserPlugin(u)}
                                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                                    u.pluginAllowed
                                      ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                                      : 'border-white/15 bg-[#080B16] text-[#94A3B8] hover:text-[#F8FAFC]'
                                  }`}
                                >
                                  {pluginSavingId === u.id
                                    ? '...'
                                    : u.pluginAllowed
                                    ? 'Allowed'
                                    : 'Restricted'}
                                </button>
                              </td>
                              <td className="px-4 py-3 font-mono-tabular">
                                <span
                                  className={
                                    u.status === 'active'
                                      ? 'text-[#00E5FF]'
                                      : 'text-red-300'
                                  }
                                >
                                  {u.status}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => void handleOpenUserDetail(u.id)}
                                    className="rounded-lg border border-[#E2E8F0]/35 px-2.5 py-1 text-[11px] text-[#E2E8F0] hover:bg-[#E2E8F0]/10 cursor-pointer inline-flex items-center gap-1"
                                  >
                                    <Eye className="h-3 w-3" />
                                    <span>Details</span>
                                  </button>
                                  {u.id !== currentUser.id && (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmUserToggle(u)}
                                      className={`rounded-lg border px-2.5 py-1 text-[11px] cursor-pointer ${
                                        u.status === 'active'
                                          ? 'border-red-400/35 text-red-300'
                                          : 'border-[#00E5FF]/35 text-[#00E5FF]'
                                      }`}
                                    >
                                      {u.status === 'active' ? 'Suspend' : 'Reactivate'}
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>

              {userHasMore && userNextCursor && (
                <div className="flex justify-center">
                  <button
                    type="button"
                    disabled={loadingMoreUsers}
                    onClick={() => void fetchUsersPage({ cursor: userNextCursor, append: true })}
                    className="rounded-xl border border-[#00E5FF]/40 bg-[#080B16] px-5 py-2 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/10 disabled:opacity-50 cursor-pointer"
                  >
                    {loadingMoreUsers ? 'Loading...' : 'Load More Users (25)'}
                  </button>
                </div>
              )}

              {(loadingUserDetail || userDetail) && (
                <div
                  onClick={() => setUserDetail(null)}
                  className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
                >
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-w-2xl max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-[#080B16] p-4 sm:p-5 space-y-4 text-xs"
                  >
                    <div className="flex items-center justify-between border-b border-white/10 pb-3">
                      <h4 className="font-display text-sm font-bold text-[#F8FAFC]">
                        User Account Activity & Details
                      </h4>
                      <button
                        type="button"
                        aria-label="Close user detail modal"
                        onClick={() => setUserDetail(null)}
                        className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    {loadingUserDetail ? (
                      <div className="py-8 text-center text-[#94A3B8]">
                        <Loader2 className="h-4 w-4 animate-spin inline mr-2 text-[#00E5FF]" />
                        Loading user history...
                      </div>
                    ) : userDetail ? (
                      <div className="space-y-4">
                        <div className="flex items-center gap-3.5 rounded-xl border border-white/10 bg-[#0E1326] p-3.5">
                          <UserAvatar
                            src={userDetail.user.avatarUrl}
                            name={userDetail.user.fullName || userDetail.user.username}
                            size="lg"
                            shape="rounded"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="font-display text-sm font-bold text-[#F8FAFC] truncate">
                              {userDetail.user.fullName || userDetail.user.username}
                            </div>
                            <div className="text-[11px] font-mono-tabular text-[#E2E8F0] truncate">
                              {userDetail.user.email}
                            </div>
                            <div className="text-[10px] font-mono-tabular text-[#94A3B8] mt-0.5 truncate">
                              ID: {userDetail.user.id}
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 rounded-xl border border-white/10 bg-[#0E1326] p-3.5 font-mono-tabular">
                          <div>
                            <div className="text-[#94A3B8]">Name</div>
                            <div className="font-bold text-[#F8FAFC] break-words">
                              {userDetail.user.fullName || userDetail.user.username}
                            </div>
                          </div>
                          <div>
                            <div className="text-[#94A3B8]">Email</div>
                            <div className="text-[#E2E8F0] truncate">
                              {userDetail.user.email}
                            </div>
                          </div>
                          <div>
                            <div className="text-[#94A3B8]">Phone / UID</div>
                            <div>
                              {userDetail.user.phone || '—'} ·{' '}
                              {userDetail.user.favoriteUid || '—'}
                            </div>
                          </div>
                          <div>
                            <div className="text-[#94A3B8]">Status</div>
                            <div
                              className={
                                userDetail.user.status === 'active'
                                  ? 'text-[#00E5FF]'
                                  : 'text-red-300'
                              }
                            >
                              {userDetail.user.status}
                            </div>
                          </div>
                          <div>
                            <div className="text-[#94A3B8]">Member Since</div>
                            <div className="text-[#E2E8F0]">
                              {userDetail.user.createdAt.slice(0, 10)}
                            </div>
                          </div>
                          <div>
                            <div className="text-[#94A3B8]">Last Login (UTC)</div>
                            <div>
                              {userDetail.user.lastLoginAt
                                ? userDetail.user.lastLoginAt
                                    .slice(0, 16)
                                    .replace('T', ' ')
                                : 'Never'}
                            </div>
                          </div>
                          <div>
                            <div className="text-[#94A3B8]">Last IP (Admin Only)</div>
                            <div className="text-[#E2E8F0] break-all">
                              {userDetail.user.lastIpAddress || 'Unavailable'}
                            </div>
                          </div>
                          <div>
                            <div className="text-[#94A3B8]">Device (Browser-Reported)</div>
                            <div className="text-[#E2E8F0] break-words">
                              {userDetail.user.lastBrowser || userDetail.user.lastOs
                                ? `${userDetail.user.lastBrowser || 'Unknown'} · ${userDetail.user.lastOs || 'Unknown'}${userDetail.user.lastDeviceCategory ? ` (${userDetail.user.lastDeviceCategory})` : ''}`
                                : 'Unavailable'}
                            </div>
                          </div>
                          <div>
                            <div className="text-[#94A3B8]">Approx Location (IP)</div>
                            <div className="text-[#E2E8F0] break-words">
                              {[userDetail.user.lastCity, userDetail.user.lastRegion, userDetail.user.lastCountry]
                                .filter(Boolean)
                                .join(', ') || 'Unavailable'}
                              {userDetail.user.lastTimezone ? ` · ${userDetail.user.lastTimezone}` : ''}
                            </div>
                          </div>
                        </div>

                        {userDetail.recentActivity && userDetail.recentActivity.length > 0 && (
                          <div className="space-y-2">
                            <h5 className="font-bold text-[#F8FAFC]">
                              Recent Account Activity (UTC) ({userDetail.recentActivity.length})
                            </h5>
                            <div className="space-y-1.5 max-h-36 overflow-y-auto">
                              {userDetail.recentActivity.slice(0, 20).map((act) => (
                                <div
                                  key={act.id}
                                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#0E1326] px-3 py-2 font-mono-tabular text-[11px]"
                                >
                                  <span className="text-[#E2E8F0]">
                                    {act.action} · {act.detail || act.status}
                                  </span>
                                  <span className="text-[#94A3B8]">
                                    {act.createdAtUtc.slice(0, 19).replace('T', ' ')} UTC · {act.ipMasked}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        <div className="space-y-2">
                          <h5 className="font-bold text-[#F8FAFC]">
                            Generated DNA Cards ({userDetail.dnaCards.length})
                          </h5>
                          {userDetail.dnaCards.length === 0 ? (
                            <p className="text-[#94A3B8]">No DNA cards minted.</p>
                          ) : (
                            <div className="space-y-1.5 max-h-32 overflow-y-auto">
                              {userDetail.dnaCards.map((card) => (
                                <div
                                  key={card.id}
                                  className="flex justify-between rounded-lg border border-white/10 bg-[#0E1326] px-3 py-2 font-mono-tabular"
                                >
                                  <span>
                                    {card.certificateCode} · {card.nickname} (
                                    {card.game.toUpperCase()})
                                  </span>
                                  <span className="text-[#00E5FF]">
                                    FREE
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="space-y-2">
                          <h5 className="font-bold text-[#F8FAFC]">
                            UID Check History ({userDetail.checkLogs.length})
                          </h5>
                          {userDetail.checkLogs.length === 0 ? (
                            <p className="text-[#94A3B8]">No UID check history linked.</p>
                          ) : (
                            <div className="space-y-1.5 max-h-36 overflow-y-auto">
                              {userDetail.checkLogs.map((l) => (
                                <div
                                  key={l.id}
                                  className="flex justify-between rounded-lg border border-white/10 bg-[#0E1326] px-3 py-2 font-mono-tabular"
                                >
                                  <span>
                                    {l.uid} ({l.region}) · {l.nickname}
                                  </span>
                                  <span
                                    className={
                                      l.success === false
                                        ? 'text-red-300'
                                        : 'text-[#00E5FF]'
                                    }
                                  >
                                    {l.success === false ? 'FAILED' : `Lv.${l.level}`}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="space-y-2">
                          <h5 className="font-bold text-[#F8FAFC]">
                            Complaints ({userDetail.complaints.length})
                          </h5>
                          {userDetail.complaints.length === 0 ? (
                            <p className="text-[#94A3B8]">No complaints submitted.</p>
                          ) : (
                            <div className="space-y-1.5 max-h-32 overflow-y-auto">
                              {userDetail.complaints.map((cmp) => (
                                <div
                                  key={cmp.id}
                                  className="flex justify-between rounded-lg border border-white/10 bg-[#0E1326] px-3 py-2"
                                >
                                  <span>
                                    {cmp.complaintCode} · {cmp.title}
                                  </span>
                                  <span className="text-[#E2E8F0] font-mono-tabular">
                                    {cmp.status}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>
              )}

              {confirmUserToggle && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
                  <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#080B16] p-5 space-y-4">
                    <h4 className="font-display text-base font-bold">
                      Confirm Account Status Change
                    </h4>
                    <p className="text-xs text-[#94A3B8]">
                      Change status for {confirmUserToggle.email} to{' '}
                      <strong>
                        {confirmUserToggle.status === 'active'
                          ? 'suspended'
                          : 'active'}
                      </strong>
                      ?
                    </p>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmUserToggle(null)}
                        className="rounded-xl border border-white/10 px-4 py-2 text-xs text-[#94A3B8]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={savingFlag}
                        onClick={() => void handleToggleUserStatus(confirmUserToggle)}
                        className="rounded-xl bg-[#00E5FF] px-4 py-2 text-xs font-bold text-[#080B16]"
                      >
                        Confirm
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 3. ADMINISTRATORS */}
          {activeSection === 'admins' && (
            <AdminAdminsManager
              authToken={authToken}
              currentAdminEmail={currentUser.email}
              currentAdminRole={currentUser.adminRole}
            />
          )}

          {/* 4. FREE FIRE UID CHECKER */}
          {activeSection === 'uid_checker' && (
            <div className="space-y-6">
              <form
                onSubmit={handleRunAdminUidCheck}
                className="rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-4"
              >
                <h3 className="font-display text-sm font-bold text-[#F8FAFC]">
                  Live Free Fire UID Diagnostic Lookup
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={testUid}
                    onChange={(e) => setTestUid(e.target.value.replace(/\D/g, '').slice(0, 12))}
                    placeholder="Player UID (6-12 digits)"
                    className="rounded-xl border border-white/10 bg-[#080B16] px-3.5 py-2.5 text-sm font-mono-tabular text-[#F8FAFC]"
                  />
                  <select
                    value={testRegion}
                    onChange={(e) => setTestRegion(e.target.value as CheckerRegion)}
                    className="rounded-xl border border-white/10 bg-[#080B16] px-3.5 py-2.5 text-sm text-[#F8FAFC]"
                  >
                    {NFTOKEN_SUPPORTED_REGIONS.map((r) => (
                      <option key={r.code} value={r.code}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    disabled={uidCheckLoading}
                    className="rounded-xl bg-[#00E5FF] py-2.5 px-4 text-sm font-bold text-[#080B16] cursor-pointer"
                  >
                    {uidCheckLoading ? 'Checking...' : 'Run UID Check'}
                  </button>
                </div>
                {uidCheckProfile && (
                  <div className="rounded-xl border border-[#00E5FF]/35 bg-[#080B16] overflow-hidden text-xs">
                    <div className="relative h-28 w-full overflow-hidden border-b border-white/10 bg-[#0E1326]">
                      <img
                        src={
                          uidCheckProfile.bannerUrl && !uidCheckBannerErr
                            ? apiUrl(uidCheckProfile.bannerUrl)
                            : '/assets/freefire/ff_hero_bg.jpg'
                        }
                        alt={`${uidCheckProfile.nickname} banner`}
                        referrerPolicy="no-referrer"
                        onError={() => setUidCheckBannerErr(true)}
                        className="h-full w-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#080B16] via-transparent to-transparent" />
                      <div className="absolute bottom-2 left-3 right-3 flex items-center gap-2.5">
                        <UserAvatar
                          src={uidCheckProfile.avatarUrl}
                          name={uidCheckProfile.nickname}
                          size="sm"
                          shape="rounded"
                        />
                        <div className="font-display text-sm sm:text-base font-bold text-[#F8FAFC] truncate">
                          {uidCheckProfile.nickname} ({uidCheckProfile.accountRegion || uidCheckProfile.region})
                        </div>
                      </div>
                    </div>
                    <div className="p-3.5 grid grid-cols-2 sm:grid-cols-3 gap-3 font-mono-tabular">
                      <div>
                        <span className="text-[#94A3B8] block">Level:</span>
                        <strong className="text-[#00E5FF]">
                          {typeof uidCheckProfile.level === 'number' && uidCheckProfile.level > 0
                            ? `Lv. ${uidCheckProfile.level}`
                            : 'غير متاح'}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[#94A3B8] block">Likes:</span>
                        <strong className="text-[#E2E8F0]">
                          {typeof uidCheckProfile.likes === 'number' && uidCheckProfile.likes >= 0
                            ? uidCheckProfile.likes.toLocaleString()
                            : 'غير متاح'}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[#94A3B8] block">Rank (BR / CS):</span>
                        <strong className="text-[#F8FAFC]">
                          {uidCheckProfile.brRank ? `BR #${uidCheckProfile.brRank}` : 'N/A'} /{' '}
                          {uidCheckProfile.csRank ? `CS #${uidCheckProfile.csRank}` : 'N/A'}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[#94A3B8] block">Guild:</span>
                        <strong className="text-[#F8FAFC]">
                          {uidCheckProfile.guildName || 'غير متاح'}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[#94A3B8] block">Created:</span>
                        <strong className="text-[#F8FAFC]">
                          {uidCheckProfile.accountCreatedAt
                            ? uidCheckProfile.accountCreatedAt.slice(0, 10)
                            : 'غير متاح'}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[#94A3B8] block">Ban Status:</span>
                        <strong
                          className={
                            uidCheckProfile.banStatus === 'Banned'
                              ? 'text-red-400'
                              : uidCheckProfile.banStatus === 'Clean'
                              ? 'text-[#00E5FF]'
                              : 'text-amber-300'
                          }
                        >
                          {uidCheckProfile.banStatus === 'Unknown'
                            ? 'غير متاح من المزوّد'
                            : uidCheckProfile.banStatus}
                        </strong>
                      </div>
                    </div>
                  </div>
                )}
              </form>

              <div className="rounded-xl border border-white/10 bg-[#0E1326] p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-xs font-bold text-[#F8FAFC]">
                    Recent UID Check History ({overview?.recentChecks.length || 0})
                  </h3>
                  <select
                    value={uidLogFilter}
                    onChange={(e) =>
                      setUidLogFilter(e.target.value as 'all' | 'success' | 'failed')
                    }
                    className="rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-1.5 text-xs"
                  >
                    <option value="all">All Lookups</option>
                    <option value="success">Successful</option>
                    <option value="failed">Failed</option>
                  </select>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs font-mono-tabular">
                    <thead className="border-b border-white/10 text-[#94A3B8]">
                      <tr>
                        <th className="py-2 px-3">UID</th>
                        <th className="py-2 px-3">Region</th>
                        <th className="py-2 px-3">Nickname</th>
                        <th className="py-2 px-3">Status</th>
                        <th className="py-2 px-3">Timestamp</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {(overview?.recentChecks || [])
                        .filter((c) => {
                          if (uidLogFilter === 'success') return c.success !== false;
                          if (uidLogFilter === 'failed') return c.success === false;
                          return true;
                        })
                        .map((c) => (
                          <tr key={c.id}>
                            <td className="py-2 px-3 text-[#F8FAFC]">{c.uid}</td>
                            <td className="py-2 px-3 text-[#E2E8F0]">{c.region}</td>
                            <td className="py-2 px-3">{c.nickname}</td>
                            <td className="py-2 px-3">
                              <span
                                className={
                                  c.success === false ? 'text-red-300' : 'text-[#00E5FF]'
                                }
                              >
                                {c.success === false ? 'FAILED' : `OK (Lv.${c.level})`}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-[#94A3B8]">
                              {c.checkedAt.slice(0, 19).replace('T', ' ')}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 4B. DEVELOPER API LAB (BEFORE COMPLAINTS) */}
          {activeSection === 'developer_api_lab' && hasPerm('developer_api_lab') && (
            <AdminApiGatewayPanel authToken={authToken} lang={lang} />
          )}

          {/* 5. COMPLAINTS & SUPPORT */}
          {activeSection === 'complaints' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-display text-sm font-bold text-[#F8FAFC]">
                  Player Complaints Desk ({complaintTotal ?? complaintsList.length})
                </h3>
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <input
                    type="text"
                    value={complaintSearch}
                    onChange={(e) => {
                      const next = e.target.value;
                      setComplaintSearch(next);
                      void fetchComplaintsPage({ search: next, cursor: null, append: false });
                    }}
                    placeholder="Search code, email, title..."
                    className="flex-1 sm:w-56 rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-xs text-[#F8FAFC] min-h-[38px]"
                  />
                  <select
                    value={complaintStatusFilter}
                    onChange={(e) => {
                      const next = e.target.value as 'all' | ComplaintStatus;
                      setComplaintStatusFilter(next);
                      void fetchComplaintsPage({ status: next, cursor: null, append: false });
                    }}
                    className="rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-xs text-[#F8FAFC] min-h-[38px]"
                  >
                    <option value="all">All Statuses</option>
                    <option value="new">New</option>
                    <option value="in_progress">In Progress</option>
                    <option value="replied">Replied</option>
                    <option value="closed">Closed</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => void fetchComplaintsPage({ cursor: null, append: false })}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-xs text-[#F8FAFC] cursor-pointer min-h-[38px]"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${complaintsLoading ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                </div>
              </div>
              {complaintsLoading && complaintsList.length === 0 ? (
                <div className="rounded-xl border border-white/10 bg-[#0E1326] p-6 text-center text-xs text-[#94A3B8]">
                  <Loader2 className="h-4 w-4 animate-spin inline mr-2 text-[#00E5FF]" />
                  Loading complaints...
                </div>
              ) : complaintsList.length === 0 ? (
                <div className="rounded-xl border border-white/10 bg-[#0E1326] p-6 text-center text-xs text-[#94A3B8]">
                  No complaints recorded matching your filters.
                </div>
              ) : (
                <>
                  {complaintsList.map((cmp) => (
                    <div
                      key={cmp.id}
                      className="rounded-xl border border-white/10 bg-[#0E1326] p-4 space-y-2.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-mono-tabular font-bold text-[#E2E8F0]">
                            {cmp.complaintCode}
                          </span>{' '}
                          · <strong className="text-[#F8FAFC]">{cmp.title}</strong> ·{' '}
                          <span className="text-[#94A3B8] break-all">{cmp.userEmail}</span>
                        </div>
                        <select
                          value={cmp.status}
                          onChange={(e) =>
                            void handleComplaintStatus(
                              cmp.id,
                              e.target.value as ComplaintStatus
                            )
                          }
                          className="rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-1 text-xs"
                        >
                          <option value="new">New</option>
                          <option value="in_progress">In Progress</option>
                          <option value="replied">Replied</option>
                          <option value="closed">Closed</option>
                        </select>
                      </div>
                      <p className="text-[#94A3B8] break-words">{cmp.details}</p>
                      {cmp.messages?.some((m) => m.attachment?.dataUrl) && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {cmp.messages
                            .filter((m) => m.attachment?.dataUrl)
                            .map((m) => (
                              <img
                                key={m.id}
                                src={m.attachment!.dataUrl}
                                alt={m.attachment!.name || 'Attachment'}
                                loading="lazy"
                                className="max-h-36 rounded-lg border border-white/10 bg-[#080B16] object-contain"
                              />
                            ))}
                        </div>
                      )}
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={complaintReplyMap[cmp.id] || ''}
                          onChange={(e) =>
                            setComplaintReplyMap((prev) => ({
                              ...prev,
                              [cmp.id]: e.target.value,
                            }))
                          }
                          placeholder="Write admin reply..."
                          className="flex-1 min-w-0 rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs min-h-[40px]"
                        />
                        <button
                          type="button"
                          disabled={savingFlag}
                          onClick={() => void handleReplyComplaint(cmp.id)}
                          className="min-h-[40px] rounded-lg bg-[#E2E8F0] px-4 py-2 font-bold text-[#080B16] inline-flex items-center justify-center gap-1 cursor-pointer shrink-0"
                        >
                          <Send className="h-3 w-3" />
                          <span>Reply</span>
                        </button>
                      </div>
                    </div>
                  ))}
                  {complaintHasMore && complaintNextCursor && (
                    <div className="flex justify-center pt-1">
                      <button
                        type="button"
                        disabled={complaintsLoadingMore}
                        onClick={() =>
                          void fetchComplaintsPage({ cursor: complaintNextCursor, append: true })
                        }
                        className="rounded-xl border border-[#00E5FF]/40 bg-[#080B16] px-5 py-2 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/10 disabled:opacity-50 cursor-pointer"
                      >
                        {complaintsLoadingMore ? 'Loading...' : 'Load More Complaints (25)'}
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* 6. DNA CARDS */}
          {activeSection === 'dna' && (
            <div className="space-y-4 text-xs">
              <div className="rounded-xl border border-white/10 bg-[#0E1326] overflow-hidden">
                <div className="px-4 py-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-bold text-[#F8FAFC] flex items-center gap-2">
                    <Dna className="h-4 w-4 text-[#00E5FF]" />
                    <span>Minted KRYPTON DNA Cards ({dnaCardsList.length})</span>
                  </h3>
                  <select
                    value={dnaGameFilter}
                    onChange={(e) =>
                      setDnaGameFilter(e.target.value as 'all' | GameType)
                    }
                    className="rounded-lg border border-white/10 bg-[#080B16] px-3 py-1.5 text-xs"
                  >
                    <option value="all">All Games</option>
                    <option value="freefire">Free Fire</option>
                    <option value="pubg">PUBG Mobile</option>
                  </select>
                </div>
                {/* Mobile Cards (< md) */}
                <div className="md:hidden divide-y divide-white/10 font-mono-tabular">
                  {dnaCardsList
                    .filter((c) => dnaGameFilter === 'all' || c.game === dnaGameFilter)
                    .map((card) => (
                      <div key={card.id} className="p-3.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#E2E8F0]">{card.certificateCode}</span>
                          <span className={card.game === 'pubg' ? 'text-amber-300 uppercase font-bold' : 'text-[#00E5FF] uppercase font-bold'}>
                            {card.game}
                          </span>
                        </div>
                        <div className="text-[#F8FAFC]">
                          {card.nickname} · {card.uid} ({card.region})
                        </div>
                        <div className="text-[11px] text-[#94A3B8] truncate">
                          {card.userEmail || card.userId}
                        </div>
                        <div className="text-[10px] text-[#64748B]">
                          {card.createdAt.slice(0, 16).replace('T', ' ')}
                        </div>
                      </div>
                    ))}
                </div>
                {/* Desktop Table (>= md) */}
                <div className="hidden md:block overflow-x-auto max-h-96 overflow-y-auto">
                  <table className="w-full text-left">
                    <thead className="bg-[#080B16] text-[#94A3B8] border-b border-white/10">
                      <tr>
                        <th className="px-4 py-2.5">Certificate</th>
                        <th className="px-4 py-2.5">Game</th>
                        <th className="px-4 py-2.5">Player / UID</th>
                        <th className="px-4 py-2.5">Owner</th>
                        <th className="px-4 py-2.5">Access</th>
                        <th className="px-4 py-2.5">Created</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 font-mono-tabular">
                      {dnaCardsList
                        .filter(
                          (c) => dnaGameFilter === 'all' || c.game === dnaGameFilter
                        )
                        .map((card) => (
                          <tr key={card.id}>
                            <td className="px-4 py-2.5 text-[#E2E8F0]">
                              {card.certificateCode}
                            </td>
                            <td className="px-4 py-2.5 uppercase">
                              <span
                                className={
                                  card.game === 'pubg'
                                    ? 'text-amber-300'
                                    : 'text-[#00E5FF]'
                                }
                              >
                                {card.game}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-[#F8FAFC]">
                              {card.nickname} · {card.uid} ({card.region})
                            </td>
                            <td className="px-4 py-2.5 text-[#94A3B8]">
                              {card.userEmail || card.userId}
                            </td>
                            <td className="px-4 py-2.5 text-[#00E5FF]">
                              FREE
                            </td>
                            <td className="px-4 py-2.5 text-[#94A3B8]">
                              {card.createdAt.slice(0, 16).replace('T', ' ')}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 7. AI MANAGEMENT */}
          {activeSection === 'ai' && overview && (
            <div className="space-y-6 text-xs">
              <AdminAiAssistantPanel
                authToken={authToken}
                overview={overview}
                lang={lang}
                onOpenIntegrations={
                  hasPerm('ai_integrations')
                    ? () => setActiveSection('ai_integrations')
                    : undefined
                }
              />
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono-tabular">
                <div className="rounded-xl border border-white/10 bg-[#0E1326] p-4">
                  <div className="text-[#94A3B8]">KRYPTON AI Engine</div>
                  <div className="mt-1 font-bold text-[#E2E8F0]">
                    {overview.aiSettings.metrics?.model || 'Krypton AI Engine (Intent + Semantic KB)'}
                  </div>
                  <div className="mt-1 text-[11px] text-[#94A3B8]">
                    Mode:{' '}
                    {aiProviderConfig.enabled && aiProviderConfig.apiKey
                      ? `Local Engine + ${aiProviderConfig.model}`
                      : '100% Local Intent & KB Engine'}
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#0E1326] p-4">
                  <div className="text-[#94A3B8]">AI Requests / Errors</div>
                  <div className="mt-1 font-bold text-[#F8FAFC]">
                    {overview.aiSettings.metrics?.requestsTotal ?? 0} req ·{' '}
                    <span className="text-red-300">
                      {overview.aiSettings.metrics?.errorsTotal ?? 0} err
                    </span>
                  </div>
                  <div className="mt-1 text-[10px] text-[#94A3B8]">
                    Diag: {overview.aiSettings.metrics?.diagnosticTotal ?? 0} · Fallback:{' '}
                    <span className="text-amber-300">
                      {overview.aiSettings.metrics?.fallbackTotal ?? 0}
                    </span>
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#0E1326] p-4">
                  <div className="text-[#94A3B8]">Avg / Last Latency</div>
                  <div className="mt-1 font-bold text-[#00E5FF]">
                    {overview.aiSettings.metrics?.avgLatencyMs ?? 0}ms /{' '}
                    {overview.aiSettings.metrics?.lastLatencyMs ?? '-'}ms
                  </div>
                  <div className="mt-1 text-[10px] text-[#94A3B8]">
                    External AI:{' '}
                    <span className="text-[#00FF87]">
                      {overview.aiSettings.metrics?.externalSuccessTotal ?? 0} ok
                    </span>{' '}
                    /{' '}
                    <span className="text-red-300">
                      {overview.aiSettings.metrics?.externalErrorsTotal ?? 0} err
                    </span>
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#0E1326] p-4 flex flex-col justify-between gap-2">
                  <div className="text-[#94A3B8]">Health Probe</div>
                  <button
                    type="button"
                    disabled={testingAi}
                    onClick={() => void handleTestAi()}
                    className="rounded-lg bg-[#E2E8F0] px-3 py-1.5 font-bold text-[#080B16] cursor-pointer disabled:opacity-60"
                  >
                    {testingAi ? 'Testing...' : 'Test KRYPTON AI'}
                  </button>
                </div>
              </div>

              {aiTestMsg && (
                <div className="rounded-xl border border-[#E2E8F0]/35 bg-[#0E1326] px-4 py-2.5 font-mono-tabular text-[#E2E8F0]">
                  {aiTestMsg}
                </div>
              )}
              {overview.aiSettings.metrics?.lastError && (
                <div className="rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-2.5 text-red-200">
                  Last AI Error: {overview.aiSettings.metrics.lastError}
                </div>
              )}

              <form
                onSubmit={handleSaveAiSettings}
                className="rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-4"
              >
                <div className="flex flex-wrap gap-6">
                  <label className="flex items-center gap-2.5 text-sm font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={aiEnabled}
                      onChange={(e) => setAiEnabled(e.target.checked)}
                      className="h-4 w-4 accent-[#00E5FF]"
                    />
                    <span>Enable KRYPTON AI Engine Assistant</span>
                  </label>
                  <label className="flex items-center gap-2.5 text-sm font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoReplyEnabled}
                      onChange={(e) => setAutoReplyEnabled(e.target.checked)}
                      className="h-4 w-4 accent-[#00E5FF]"
                    />
                    <span>Enable Automatic Receipt Reply on Complaints</span>
                  </label>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="max-w-xs">
                    <label className="block text-[#94A3B8] mb-1">
                      Rate Limit (Requests / Minute)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={aiRateLimit}
                      onChange={(e) => setAiRateLimit(Number(e.target.value) || 25)}
                      className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[#94A3B8] mb-1">
                    Auto-Reply Template (supports {'{{complaintCode}}'})
                  </label>
                  <textarea
                    rows={3}
                    value={autoReplyTemplate}
                    onChange={(e) => setAutoReplyTemplate(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#080B16] p-3 text-xs text-[#F8FAFC]"
                  />
                </div>

                {/* Optional OpenAI-Compatible Provider Section */}
                <div className="border-t border-white/10 pt-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-[#F8FAFC]">Optional OpenAI-Compatible API Provider</h4>
                      <p className="text-[11px] text-[#94A3B8]">
                        Connect any OpenAI-compatible provider (OpenAI, Groq, local Ollama, LM Studio) optionally. If unconfigured, Krypton AI operates 100% locally via Knowledge Base.
                      </p>
                    </div>
                    <label className="flex items-center gap-2 cursor-pointer font-semibold">
                      <input
                        type="checkbox"
                        checked={aiProviderConfig.enabled}
                        onChange={(e) =>
                          setAiProviderConfig({ ...aiProviderConfig, enabled: e.target.checked })
                        }
                        className="h-4 w-4 accent-[#E2E8F0]"
                      />
                      <span>Enable Provider</span>
                    </label>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[#94A3B8] mb-1">Base URL</label>
                      <input
                        type="text"
                        value={aiProviderConfig.baseUrl}
                        onChange={(e) =>
                          setAiProviderConfig({ ...aiProviderConfig, baseUrl: e.target.value })
                        }
                        placeholder="https://api.openai.com/v1"
                        className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular"
                      />
                    </div>
                    <div>
                      <label className="block text-[#94A3B8] mb-1">API Key</label>
                      <input
                        type="password"
                        value={aiProviderConfig.apiKey}
                        onChange={(e) =>
                          setAiProviderConfig({ ...aiProviderConfig, apiKey: e.target.value })
                        }
                        placeholder="sk-..."
                        className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular"
                      />
                    </div>
                    <div>
                      <label className="block text-[#94A3B8] mb-1">Model Name</label>
                      <input
                        type="text"
                        value={aiProviderConfig.model}
                        onChange={(e) =>
                          setAiProviderConfig({ ...aiProviderConfig, model: e.target.value })
                        }
                        placeholder="gpt-4o-mini"
                        className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular"
                      />
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingFlag}
                  className="rounded-xl bg-[#00E5FF] px-4 py-2 font-bold text-[#080B16] cursor-pointer"
                >
                  Save AI Settings & Provider
                </button>
              </form>

              {/* Knowledge Base Manager Card */}
              <div className="rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-4">
                <h4 className="font-bold text-[#F8FAFC] flex items-center justify-between">
                  <span>Manual Knowledge Base Engine ({knowledgeBaseItems.length} items)</span>
                  <span className="text-[11px] text-[#00E5FF] font-mono-tabular">Searched first before external API</span>
                </h4>
                <p className="text-[11px] text-[#94A3B8]">
                  Add, edit, or remove knowledge base Q&A items that Krypton AI uses locally.
                </p>

                {/* Add new KB item form */}
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!newKbQuestion.trim() || !newKbAnswer.trim()) return;
                    setSavingFlag(true);
                    try {
                      const res = await fetch(apiUrl('/api/admin/ai/kb'), {
                        method: 'POST',
                        cache: 'no-store',
                        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
                        credentials: 'include',
                        body: JSON.stringify({
                          question: newKbQuestion.trim(),
                          answer: newKbAnswer.trim(),
                          category: newKbCategory.trim(),
                          keywords: newKbKeywords.trim(),
                          active: true,
                        }),
                      });
                      const parsed = await readJsonSafe<{ knowledgeBase?: KnowledgeBaseItem[]; error?: string }>(res);
                      if (parsed.ok && parsed.data?.knowledgeBase) {
                        setKnowledgeBaseItems(parsed.data.knowledgeBase);
                        setNewKbQuestion('');
                        setNewKbAnswer('');
                        setNewKbKeywords('');
                        showNotice('Knowledge base item added successfully.');
                        await loadOverview();
                      } else {
                        setError(parsed.error || 'Failed to add item.');
                      }
                    } finally {
                      setSavingFlag(false);
                    }
                  }}
                  className="rounded-lg border border-white/10 bg-[#080B16] p-3 space-y-3"
                >
                  <div className="text-xs font-bold text-[#F8FAFC]">Add New Knowledge Base Q&A</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[#94A3B8] mb-1">Question / Title</label>
                      <input
                        type="text"
                        value={newKbQuestion}
                        onChange={(e) => setNewKbQuestion(e.target.value)}
                        placeholder="e.g. كيفاش نشحن فليكسي؟"
                        className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[#94A3B8] mb-1">Topic Category</label>
                      <select
                        value={newKbCategory}
                        onChange={(e) => setNewKbCategory(e.target.value)}
                        className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs"
                      >
                        <option value="platform">platform (KRYPTON)</option>
                        <option value="checker">checker (Free Fire UID)</option>
                        <option value="pubg">pubg (PUBG Mobile Checker)</option>
                        <option value="dna">dna (KRYPTON DNA Cards)</option>
                        <option value="support">support (Complaints & Tracking)</option>
                        <option value="freefire">freefire (Game Info)</option>
                        <option value="technical">technical (Tech & Code)</option>
                        <option value="identity">identity (KRYPTON AI Identity)</option>
                        <option value="general">general (General Knowledge)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[#94A3B8] mb-1">Keywords (comma-separated)</label>
                      <input
                        type="text"
                        value={newKbKeywords}
                        onChange={(e) => setNewKbKeywords(e.target.value)}
                        placeholder="dna, pubg, freefire, دعم"
                        className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[#94A3B8] mb-1">Detailed Official Answer</label>
                    <textarea
                      rows={2}
                      value={newKbAnswer}
                      onChange={(e) => setNewKbAnswer(e.target.value)}
                      placeholder="Enter the official answer text..."
                      className="w-full rounded-lg border border-white/10 bg-[#080B16] p-2.5 text-xs text-[#F8FAFC]"
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={savingFlag}
                    className="rounded-lg bg-[#E2E8F0] px-3 py-1.5 font-bold text-[#080B16] cursor-pointer"
                  >
                    Add KB Item
                  </button>
                </form>

                {/* Edit modal/panel if editing an item */}
                {editingKbItem && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setSavingFlag(true);
                      try {
                        const res = await fetch(
                          apiUrl(`/api/admin/ai/kb/${encodeURIComponent(editingKbItem.id)}`),
                          {
                            method: 'PUT',
                            cache: 'no-store',
                            headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
                            credentials: 'include',
                            body: JSON.stringify({
                              question: editingKbItem.question,
                              answer: editingKbItem.answer,
                              category: editingKbItem.category,
                              keywords: editKbKeywordsText,
                              active: editingKbItem.active,
                            }),
                          }
                        );
                        const parsed = await readJsonSafe<{ knowledgeBase?: KnowledgeBaseItem[]; error?: string }>(res);
                        if (parsed.ok && parsed.data?.knowledgeBase) {
                          setKnowledgeBaseItems(parsed.data.knowledgeBase);
                          setEditingKbItem(null);
                          showNotice('Knowledge base item updated.');
                          await loadOverview();
                        } else {
                          setError(parsed.error || 'Failed to update KB item.');
                        }
                      } finally {
                        setSavingFlag(false);
                      }
                    }}
                    className="rounded-lg border border-[#E2E8F0]/40 bg-[#080B16] p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#E2E8F0]">Editing KB Item: {editingKbItem.id}</span>
                      <button
                        type="button"
                        onClick={() => setEditingKbItem(null)}
                        className="text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[#94A3B8] mb-1">Question / Title</label>
                        <input
                          type="text"
                          value={editingKbItem.question}
                          onChange={(e) =>
                            setEditingKbItem({ ...editingKbItem, question: e.target.value })
                          }
                          className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-[#94A3B8] mb-1">Category</label>
                        <select
                          value={editingKbItem.category || 'general'}
                          onChange={(e) =>
                            setEditingKbItem({ ...editingKbItem, category: e.target.value })
                          }
                          className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs"
                        >
                          <option value="platform">platform</option>
                          <option value="payment">payment</option>
                          <option value="topup">topup</option>
                          <option value="checker">checker</option>
                          <option value="support">support</option>
                          <option value="freefire">freefire</option>
                          <option value="technical">technical</option>
                          <option value="identity">identity</option>
                          <option value="general">general</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[#94A3B8] mb-1">Keywords</label>
                        <input
                          type="text"
                          value={editKbKeywordsText}
                          onChange={(e) => setEditKbKeywordsText(e.target.value)}
                          className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[#94A3B8] mb-1">Answer</label>
                      <textarea
                        rows={3}
                        value={editingKbItem.answer}
                        onChange={(e) =>
                          setEditingKbItem({ ...editingKbItem, answer: e.target.value })
                        }
                        className="w-full rounded-lg border border-white/10 bg-[#080B16] p-2.5 text-xs text-[#F8FAFC]"
                        required
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={savingFlag}
                      className="rounded-lg bg-[#00E5FF] px-3 py-1.5 font-bold text-[#080B16] cursor-pointer"
                    >
                      Save Changes
                    </button>
                  </form>
                )}

                {/* List of KB items */}
                <div className="space-y-2 max-h-[420px] overflow-y-auto">
                  {knowledgeBaseItems.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-lg border border-white/10 bg-[#080B16] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-[#00E5FF]/10 text-[#00E5FF] px-2 py-0.5 text-[10px] font-mono-tabular uppercase">
                            {item.category || 'general'}
                          </span>
                          {item.source === 'admin' && (
                            <span className="rounded bg-[#E2E8F0]/10 text-[#E2E8F0] px-2 py-0.5 text-[10px] font-mono-tabular">
                              ADMIN PRIORITY
                            </span>
                          )}
                          <span className="font-bold text-[#F8FAFC]">{item.question}</span>
                        </div>
                        <p className="text-[#94A3B8] text-[11px]">{item.answer}</p>
                        {item.keywords && item.keywords.length > 0 && (
                          <div className="text-[10px] text-[#64748B] font-mono-tabular">
                            Keywords: {item.keywords.join(', ')}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <label className="flex items-center gap-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={item.active}
                            onChange={async (e) => {
                              const updated = { ...item, active: e.target.checked };
                              setSavingFlag(true);
                              try {
                                const res = await fetch(apiUrl(`/api/admin/ai/kb/${encodeURIComponent(item.id)}`), {
                                  method: 'PUT',
                                  cache: 'no-store',
                                  headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
                                  credentials: 'include',
                                  body: JSON.stringify(updated),
                                });
                                const parsed = await readJsonSafe<{ knowledgeBase?: KnowledgeBaseItem[]; error?: string }>(res);
                                if (parsed.ok && parsed.data?.knowledgeBase) {
                                  setKnowledgeBaseItems(parsed.data.knowledgeBase);
                                  await loadOverview();
                                } else if (parsed.error) {
                                  setError(parsed.error);
                                }
                              } finally {
                                setSavingFlag(false);
                              }
                            }}
                            className="h-3.5 w-3.5 accent-[#00E5FF]"
                          />
                          <span className="text-[10px] text-[#94A3B8]">Active</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingKbItem({ ...item });
                            setEditKbKeywordsText((item.keywords || []).join(', '));
                          }}
                          className="rounded border border-[#E2E8F0]/35 px-2 py-1 text-[11px] text-[#E2E8F0] hover:bg-[#E2E8F0]/10 cursor-pointer"
                        >
                          Edit
                        </button>
                        {confirmDeleteKbId === item.id ? (
                          <button
                            type="button"
                            onClick={async () => {
                              setSavingFlag(true);
                              setConfirmDeleteKbId(null);
                              try {
                                const res = await fetch(apiUrl(`/api/admin/ai/kb/${encodeURIComponent(item.id)}`), {
                                  method: 'DELETE',
                                  cache: 'no-store',
                                  headers: getAuthHeaders(authToken),
                                  credentials: 'include',
                                });
                                const parsed = await readJsonSafe<{ knowledgeBase?: KnowledgeBaseItem[]; error?: string }>(res);
                                if (parsed.ok && parsed.data?.knowledgeBase) {
                                  setKnowledgeBaseItems(parsed.data.knowledgeBase);
                                  showNotice('Knowledge base item deleted.');
                                  await loadOverview();
                                } else if (parsed.error) {
                                  setError(parsed.error);
                                }
                              } finally {
                                setSavingFlag(false);
                              }
                            }}
                            className="rounded bg-red-500 px-2 py-1 text-[11px] font-bold text-white cursor-pointer"
                          >
                            Confirm
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKbId(item.id)}
                            className="rounded border border-red-400/30 px-2 py-1 text-[11px] text-red-300 hover:bg-red-500/10 cursor-pointer"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#0E1326] p-4 space-y-3">
                <h4 className="font-bold text-[#F8FAFC]">
                  Recent KRYPTON AI Sessions ({overview.aiConversations.length})
                </h4>
                <div className="space-y-2 max-h-96 overflow-y-auto">
                  {overview.aiConversations.map((conv) => (
                    <div
                      key={conv.id}
                      className="rounded-lg border border-white/10 bg-[#080B16] p-3 space-y-1"
                    >
                      <div className="flex justify-between font-mono-tabular text-[#E2E8F0]">
                        <span>{conv.userEmail || 'Guest'}</span>
                        <span>{conv.turns.length} turns</span>
                      </div>
                      <div className="text-[#94A3B8] truncate">
                        Last: {conv.turns[conv.turns.length - 1]?.text || ''}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 7B. AI INTEGRATIONS (OpenAI ChatGPT & Anthropic Claude) */}
          {activeSection === 'ai_integrations' && hasPerm('ai_integrations') && (
            <AdminAiIntegrationsPanel
              authToken={authToken}
              lang={lang}
              onUpdated={(next) => {
                setOverview((prev) =>
                  prev ? { ...prev, aiIntegrations: next } : prev
                );
              }}
            />
          )}

          {/* 8. FREE FIRE ADVANCED API MANAGER (SUPER ADMIN ONLY) */}
          {activeSection === 'providers' && isSuperAdmin && (
            <div className="space-y-6">
              <AdminApiManagerPanel
                authToken={authToken}
                onProviderChanged={() => {
                  void onCatalogUpdated();
                  void loadOverview();
                  void fetchLiveStatus({ live: true });
                }}
                onNotice={showNotice}
                onError={setError}
              />
            </div>
          )}

          {/* 8A. STANDALONE API CREDENTIALS VAULT & CUSTOM REST BUILDER */}
          {activeSection === 'api_credentials' && hasPerm('api_credentials') && (
            <ApiCredentialsManager authToken={authToken} lang={lang} />
          )}

          {/* 8A2. API LIVE MONITORING */}
          {activeSection === 'api_monitoring' && hasPerm('api_monitoring') && (
            <div className="space-y-5">
              <AdminLiveStatusPanel
                statusReport={liveStatusReport || overview?.liveStatus || null}
                checking={checkingLiveStatus}
                fetchFailed={liveStatusFetchFailed}
                lastClientCheckedAt={lastLiveSyncAt}
                onRefreshLive={() => void fetchLiveStatus({ live: true })}
                lang={lang}
              />
            </div>
          )}

          {/* 8B. PUBG API PROVIDERS (SUPER ADMIN ONLY) */}
          {activeSection === 'pubg_providers' && isSuperAdmin && (
            <AdminPubgProvidersPanel
              authToken={authToken}
              onProviderChanged={() => {
                void onCatalogUpdated();
                void loadOverview();
                void fetchLiveStatus({ live: true });
              }}
              onNotice={showNotice}
              onError={setError}
            />
          )}

          {/* 8C. DEDICATED FREE FIRE LIKES API PROVIDER & KEY (SUPER ADMIN ONLY) */}
          {activeSection === 'likes_provider' && isSuperAdmin && (
            <AdminLikesProviderCard
              authToken={authToken}
              onUpdated={() => {
                void onCatalogUpdated();
                void loadOverview();
                void fetchLiveStatus({ live: true });
              }}
              onNotice={showNotice}
              onError={setError}
            />
          )}

          {/* 9. HUMAN VERIFICATION */}
          {activeSection === 'verification' && verifSettings && (
            <div className="rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                <div>
                  <h3 className="font-display text-sm font-bold text-[#F8FAFC]">
                    Cloudflare Turnstile (Managed Mode)
                  </h3>
                  <p className="text-[11px] text-[#94A3B8]">
                    التحقق البشري التلقائي الذكي بواسطة Cloudflare بدون أسئلة صور أو حسابات
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold border ${
                    publicConfig?.turnstileTestKeyDetected
                      ? 'bg-red-500/20 border-red-400/40 text-red-300'
                      : publicConfig?.turnstileConfigured === false
                      ? 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                      : 'bg-[#00E5FF]/20 border-[#00E5FF]/40 text-[#00E5FF]'
                  }`}
                >
                  {publicConfig?.turnstileTestKeyDetected
                    ? 'Test Key Blocked'
                    : publicConfig?.turnstileConfigured === false
                    ? 'Keys Missing'
                    : 'Managed Production Active'}
                </span>
              </div>

              {publicConfig?.turnstileTestKeyDetected && (
                <div className="rounded-lg border border-red-400/40 bg-red-500/10 p-3 text-red-200">
                  تم اكتشاف مفتاح اختبار Cloudflare (Test Key) وحظره تلقائياً لمنع ظهور رسالة الاختبار. استبدل{' '}
                  <code>VITE_TURNSTILE_SITE_KEY</code> و<code>TURNSTILE_SECRET_KEY</code> بمفاتيح الإنتاج الحقيقية في Vercel.
                </div>
              )}

              <div className="space-y-2.5">
                {(
                  [
                    ['enabled', 'تفعيل التحقق البشري Cloudflare Turnstile عاماً'],
                    ['requireOnLogin', 'إلزام التحقق عند تسجيل الدخول (Sign In)'],
                    ['requireOnRegister', 'إلزام التحقق عند إنشاء حساب جديد (Register)'],
                    ['requireOnForgotPassword', 'إلزام التحقق عند استعادة كلمة المرور'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(verifSettings[key])}
                      onChange={(e) =>
                        setVerifSettings({ ...verifSettings, [key]: e.target.checked })
                      }
                      className="h-4 w-4 accent-[#00E5FF]"
                    />
                    <span className="text-[#F8FAFC]">{label}</span>
                  </label>
                ))}
              </div>

              <div className="pt-3 border-t border-white/10 space-y-2 text-[#94A3B8]">
                <div className="font-semibold text-[#F8FAFC]">
                  إعدادات بيئة Cloudflare Turnstile:
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded-lg border border-white/10 bg-[#080B16] p-3">
                    <span className="text-[#94A3B8] block mb-1">Site Key (الواجهة الأمامية):</span>
                    <code className="text-[#E2E8F0] font-mono">
                      {publicConfig?.turnstileSiteKey || 'Not configured (Production key required)'}
                    </code>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-[#080B16] p-3">
                    <span className="text-[#94A3B8] block mb-1">Secret Key (الخادم الخلفي):</span>
                    <code className="text-[#00E5FF] font-mono">
                      {publicConfig?.turnstileConfigured
                        ? 'TURNSTILE_SECRET_KEY (مضبوط ومؤمّن)'
                        : 'TURNSTILE_SECRET_KEY (غير مضبوط)'}
                    </code>
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={savingFlag}
                onClick={() =>
                  void handleSaveJsonSetting<{ verification?: HumanVerificationSettings }>(
                    '/api/admin/settings/verification',
                    { verification: verifSettings },
                    'Verification policy saved.',
                    (data) => {
                      if (data?.verification) setVerifSettings(data.verification);
                    }
                  )
                }
                className="rounded-xl bg-[#00E5FF] px-4 py-2 font-bold text-[#080B16] cursor-pointer"
              >
                Save Verification Settings
              </button>
            </div>
          )}

          {/* 10. GALLERY & AVATAR PRESETS MANAGEMENT */}
          {activeSection === 'gallery' && (
            <div className="space-y-6 text-xs">
              <div className="space-y-4">
                <h3 className="font-display text-sm font-bold text-[#F8FAFC]">
                  Free Fire Gallery Media ({galleryItems.length})
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {galleryItems.map((item, idx) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-white/10 bg-[#0E1326] p-4 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <strong className="text-[#F8FAFC] break-words">{item.title}</strong>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setGalleryItems((prev) =>
                                prev.map((g, i) =>
                                  i === idx ? { ...g, active: !g.active } : g
                                )
                              )
                            }
                            className="min-h-[34px] rounded border border-white/10 px-2.5 py-1 text-[11px] cursor-pointer"
                          >
                            {item.active ? 'Active' : 'Hidden'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setGalleryItems((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="min-h-[34px] rounded border border-red-400/35 px-2.5 py-1 text-[11px] text-red-300 cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                      <div className="text-[#94A3B8] font-mono-tabular truncate">
                        {item.category} · {item.src}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="rounded-xl border border-white/10 bg-[#0E1326] p-4 grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  <input
                    value={newGalleryTitle}
                    onChange={(e) => setNewGalleryTitle(e.target.value)}
                    placeholder="Title"
                    className="rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 min-h-[40px]"
                  />
                  <select
                    value={newGalleryCategory}
                    onChange={(e) =>
                      setNewGalleryCategory(e.target.value as 'banners' | 'characters')
                    }
                    className="rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 min-h-[40px]"
                  >
                    <option value="banners">Banners</option>
                    <option value="characters">Characters</option>
                  </select>
                  <input
                    value={newGallerySrc}
                    onChange={(e) => setNewGallerySrc(e.target.value)}
                    placeholder="/assets/freefire/..."
                    className="rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 min-h-[40px]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newGalleryTitle.trim() || !newGallerySrc.trim()) return;
                      setGalleryItems((prev) => [
                        ...prev,
                        {
                          id: `cms-${Date.now()}`,
                          title: newGalleryTitle.trim(),
                          category: newGalleryCategory,
                          src: newGallerySrc.trim(),
                          subtitle: newGallerySubtitle.trim() || 'Free Fire Artwork',
                          alt: newGalleryTitle.trim(),
                          active: true,
                        },
                      ]);
                      setNewGalleryTitle('');
                      setNewGallerySrc('');
                      setNewGallerySubtitle('');
                    }}
                    className="min-h-[40px] rounded-lg border border-[#E2E8F0]/45 text-[#E2E8F0] font-semibold py-2 cursor-pointer"
                  >
                    + Add Item
                  </button>
                </div>

                <button
                  type="button"
                  disabled={savingFlag || galleryItems.length === 0}
                  onClick={() =>
                    void handleSaveJsonSetting<{ gallery?: GalleryMediaItem[] }>(
                      '/api/admin/cms/gallery',
                      { gallery: galleryItems },
                      'Gallery media saved.',
                      (data) => {
                        if (data?.gallery) setGalleryItems(data.gallery);
                      }
                    )
                  }
                  className="min-h-[42px] rounded-xl bg-[#00E5FF] px-5 py-2.5 font-bold text-[#080B16] cursor-pointer"
                >
                  Save Gallery Changes
                </button>
              </div>

              {/* User Profile Avatar Presets CMS */}
              <div className="pt-6 border-t border-white/10 space-y-4">
                <div>
                  <h3 className="font-display text-sm font-bold text-[#F8FAFC]">
                    User Profile Avatar Presets ({avatarPresets.length})
                  </h3>
                  <p className="text-[11px] text-[#94A3B8] mt-0.5">
                    إدارة الصور الرمزية الجاهزة (3D Cartoon / Anime / Gaming) المعروضة للمستخدمين في صفحة الحساب.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {avatarPresets.map((preset, idx) => (
                    <div
                      key={preset.id}
                      className="rounded-xl border border-white/10 bg-[#0E1326] p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar
                          src={preset.url}
                          name={preset.name}
                          size="md"
                          shape="rounded"
                        />
                        <div className="min-w-0">
                          <div className="font-bold text-[#F8FAFC] truncate">
                            {preset.name}
                          </div>
                          <div className="text-[11px] text-[#94A3B8] font-mono-tabular truncate">
                            {preset.category} · {preset.badge}
                          </div>
                          <div className="text-[10px] text-[#64748B] font-mono-tabular truncate">
                            {preset.url}
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-col gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setAvatarPresets((prev) =>
                              prev.map((p, i) =>
                                i === idx ? { ...p, active: !p.active } : p
                              )
                            )
                          }
                          className={`min-h-[30px] rounded border px-2.5 py-0.5 text-[11px] cursor-pointer ${
                            preset.active
                              ? 'border-[#00E5FF]/40 text-[#00E5FF]'
                              : 'border-white/10 text-[#94A3B8]'
                          }`}
                        >
                          {preset.active ? 'Active' : 'Hidden'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setAvatarPresets((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="min-h-[30px] rounded border border-red-400/35 px-2.5 py-0.5 text-[11px] text-red-300 cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="rounded-xl border border-white/10 bg-[#0E1326] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                  <input
                    value={newPresetName}
                    onChange={(e) => setNewPresetName(e.target.value)}
                    placeholder="Preset Name (e.g. Cyber Hero)"
                    className="rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 min-h-[40px]"
                  />
                  <select
                    value={newPresetCategory}
                    onChange={(e) =>
                      setNewPresetCategory(
                        e.target.value as 'freefire' | 'pubg' | 'anime' | '3d_cartoon' | 'gaming'
                      )
                    }
                    className="rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 min-h-[40px]"
                  >
                    <option value="freefire">Free Fire</option>
                    <option value="pubg">PUBG Mobile</option>
                    <option value="anime">Anime</option>
                    <option value="3d_cartoon">3D Cartoon</option>
                    <option value="gaming">Gaming</option>
                  </select>
                  <input
                    value={newPresetBadge}
                    onChange={(e) => setNewPresetBadge(e.target.value)}
                    placeholder="Badge (e.g. 3D)"
                    className="rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 min-h-[40px]"
                  />
                  <input
                    value={newPresetUrl}
                    onChange={(e) => setNewPresetUrl(e.target.value)}
                    placeholder="/assets/aistudio/..."
                    className="rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 min-h-[40px]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newPresetName.trim() || !newPresetUrl.trim()) return;
                      setAvatarPresets((prev) => [
                        ...prev,
                        {
                          id: `preset-${Date.now()}`,
                          name: newPresetName.trim(),
                          category: newPresetCategory,
                          badge: newPresetBadge.trim() || 'Avatar',
                          url: newPresetUrl.trim(),
                          active: true,
                        },
                      ]);
                      setNewPresetName('');
                      setNewPresetUrl('');
                    }}
                    className="min-h-[40px] rounded-lg border border-[#E2E8F0]/45 text-[#E2E8F0] font-semibold py-2 cursor-pointer"
                  >
                    + Add Avatar Preset
                  </button>
                </div>

                <button
                  type="button"
                  disabled={savingFlag || avatarPresets.length === 0}
                  onClick={() =>
                    void handleSaveJsonSetting<{ avatars?: AvatarPresetItem[] }>(
                      '/api/admin/cms/avatars',
                      { avatars: avatarPresets },
                      'Avatar presets saved.',
                      (data) => {
                        if (data?.avatars) setAvatarPresets(data.avatars);
                      }
                    )
                  }
                  className="min-h-[42px] rounded-xl bg-[#E2E8F0] px-5 py-2.5 font-bold text-[#080B16] cursor-pointer"
                >
                  Save Avatar Presets
                </button>
              </div>

              <AdminMediaMonitorPanel
                authToken={authToken}
                onNotify={(type, message) => {
                  if (type === 'error') {
                    setError(message);
                  } else {
                    showNotice(message);
                    void onCatalogUpdated();
                  }
                }}
              />
            </div>
          )}

          {/* 11. FAQ MANAGEMENT */}
          {activeSection === 'faqs' && (
            <div className="space-y-4 text-xs">
              <div className="space-y-2.5">
                {faqItems.map((faq, idx) => (
                  <div
                    key={faq.id}
                    className="rounded-xl border border-white/10 bg-[#0E1326] p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5 max-w-2xl">
                      <div className="font-bold text-[#F8FAFC]">{faq.q.en}</div>
                      <div className="text-[#94A3B8]">{faq.q.ar}</div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setFaqItems((prev) =>
                            prev.map((f, i) =>
                              i === idx ? { ...f, active: !f.active } : f
                            )
                          )
                        }
                        className="rounded border border-white/10 px-2.5 py-1 cursor-pointer"
                      >
                        {faq.active ? 'Active' : 'Hidden'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setFaqItems((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="rounded border border-red-400/35 px-2.5 py-1 text-red-300 cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-white/10 bg-[#0E1326] p-4 space-y-2.5">
                <h4 className="font-bold text-[#F8FAFC]">Add Multilingual FAQ</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    value={newFaqEnQ}
                    onChange={(e) => setNewFaqEnQ(e.target.value)}
                    placeholder="Question (EN)"
                    className="rounded-lg border border-white/10 bg-[#080B16] px-3 py-2"
                  />
                  <input
                    value={newFaqEnA}
                    onChange={(e) => setNewFaqEnA(e.target.value)}
                    placeholder="Answer (EN)"
                    className="rounded-lg border border-white/10 bg-[#080B16] px-3 py-2"
                  />
                  <input
                    value={newFaqArQ}
                    onChange={(e) => setNewFaqArQ(e.target.value)}
                    placeholder="السؤال (AR)"
                    className="rounded-lg border border-white/10 bg-[#080B16] px-3 py-2"
                  />
                  <input
                    value={newFaqArA}
                    onChange={(e) => setNewFaqArA(e.target.value)}
                    placeholder="الإجابة (AR)"
                    className="rounded-lg border border-white/10 bg-[#080B16] px-3 py-2"
                  />
                  <input
                    value={newFaqFrQ}
                    onChange={(e) => setNewFaqFrQ(e.target.value)}
                    placeholder="Question (FR)"
                    className="rounded-lg border border-white/10 bg-[#080B16] px-3 py-2"
                  />
                  <input
                    value={newFaqFrA}
                    onChange={(e) => setNewFaqFrA(e.target.value)}
                    placeholder="Réponse (FR)"
                    className="rounded-lg border border-white/10 bg-[#080B16] px-3 py-2"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!newFaqEnQ.trim() || !newFaqEnA.trim()) return;
                    setFaqItems((prev) => [
                      ...prev,
                      {
                        id: `faq-${Date.now()}`,
                        active: true,
                        q: {
                          en: newFaqEnQ.trim(),
                          ar: newFaqArQ.trim() || newFaqEnQ.trim(),
                          fr: newFaqFrQ.trim() || newFaqEnQ.trim(),
                        },
                        a: {
                          en: newFaqEnA.trim(),
                          ar: newFaqArA.trim() || newFaqEnA.trim(),
                          fr: newFaqFrA.trim() || newFaqEnA.trim(),
                        },
                      },
                    ]);
                    setNewFaqEnQ('');
                    setNewFaqEnA('');
                    setNewFaqArQ('');
                    setNewFaqArA('');
                    setNewFaqFrQ('');
                    setNewFaqFrA('');
                  }}
                  className="rounded-lg border border-[#E2E8F0]/45 px-4 py-1.5 text-[#E2E8F0] cursor-pointer"
                >
                  + Add FAQ Item
                </button>
              </div>

              <button
                type="button"
                disabled={savingFlag || faqItems.length === 0}
                onClick={() =>
                  void handleSaveJsonSetting<{ faqs?: CmsFaqItem[] }>(
                    '/api/admin/cms/faqs',
                    { faqs: faqItems },
                    'FAQ list saved.',
                    (data) => {
                      if (data?.faqs) setFaqItems(data.faqs);
                    }
                  )
                }
                className="rounded-xl bg-[#00E5FF] px-5 py-2.5 font-bold text-[#080B16] cursor-pointer"
              >
                Save FAQs
              </button>
            </div>
          )}

          {/* 12. WEBSITE CONTENT */}
          {activeSection === 'content' && websiteContent && (
            <div className="rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#94A3B8] mb-1">Hero Eyebrow</label>
                  <input
                    value={websiteContent.heroEyebrow}
                    onChange={(e) =>
                      setWebsiteContent({ ...websiteContent, heroEyebrow: e.target.value })
                    }
                    className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-[#94A3B8] mb-1">Support Email</label>
                  <input
                    value={websiteContent.supportEmail}
                    onChange={(e) =>
                      setWebsiteContent({ ...websiteContent, supportEmail: e.target.value })
                    }
                    className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-[#94A3B8] mb-1">Hero Title Prefix</label>
                  <input
                    value={websiteContent.heroTitlePrefix}
                    onChange={(e) =>
                      setWebsiteContent({
                        ...websiteContent,
                        heroTitlePrefix: e.target.value,
                      })
                    }
                    className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-[#94A3B8] mb-1">
                    Hero Title Highlight
                  </label>
                  <input
                    value={websiteContent.heroTitleHighlight}
                    onChange={(e) =>
                      setWebsiteContent({
                        ...websiteContent,
                        heroTitleHighlight: e.target.value,
                      })
                    }
                    className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[#94A3B8] mb-1">Hero Subtitle</label>
                <textarea
                  rows={2}
                  value={websiteContent.heroSubtitle}
                  onChange={(e) =>
                    setWebsiteContent({ ...websiteContent, heroSubtitle: e.target.value })
                  }
                  className="w-full rounded-lg border border-white/10 bg-[#080B16] p-3"
                />
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={websiteContent.announcementEnabled}
                  onChange={(e) =>
                    setWebsiteContent({
                      ...websiteContent,
                      announcementEnabled: e.target.checked,
                    })
                  }
                  className="accent-[#00E5FF]"
                />
                <span>Show Public Announcement Banner</span>
              </label>
              <input
                value={websiteContent.announcementBanner}
                onChange={(e) =>
                  setWebsiteContent({
                    ...websiteContent,
                    announcementBanner: e.target.value,
                  })
                }
                placeholder="Announcement message..."
                className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2"
              />
              <button
                type="button"
                disabled={savingFlag}
                onClick={() =>
                  void handleSaveJsonSetting<{ websiteContent?: WebsiteContentConfig }>(
                    '/api/admin/cms/content',
                    { websiteContent },
                    'Website content updated.',
                    (data) => {
                      if (data?.websiteContent) setWebsiteContent(data.websiteContent);
                    }
                  )
                }
                className="rounded-xl bg-[#00E5FF] px-5 py-2 font-bold text-[#080B16] cursor-pointer"
              >
                Save Website Content
              </button>
            </div>
          )}

          {/* 13. NOTIFICATIONS */}
          {activeSection === 'notifications' && (
            <div className="space-y-6">
              <Suspense
                fallback={
                  <div className="rounded-xl border border-white/10 bg-[#0E1326] p-6 text-xs text-[#94A3B8]">
                    Loading Push Notifications console...
                  </div>
                }
              >
                <AdminPushNotificationsPanel authToken={authToken} />
              </Suspense>

              <form
                onSubmit={handleSendBroadcast}
                className="rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-4 text-xs max-w-2xl"
              >
                <h3 className="font-display text-sm font-bold text-[#F8FAFC]">
                  In-App System Notification (Internal Bell Inbox)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <select
                    value={notifTarget}
                    onChange={(e) => setNotifTarget(e.target.value as 'all' | 'user')}
                    className="rounded-lg border border-white/10 bg-[#080B16] px-3 py-2"
                  >
                    <option value="all">All Active Users</option>
                    <option value="user">Specific User ID</option>
                  </select>
                  {notifTarget === 'user' && (
                    <input
                      required
                      value={notifUserId}
                      onChange={(e) => setNotifUserId(e.target.value)}
                      placeholder="Target User UUID"
                      className="rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular"
                    />
                  )}
                </div>
                <input
                  required
                  value={notifTitle}
                  onChange={(e) => setNotifTitle(e.target.value)}
                  placeholder="Notification Title"
                  className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2"
                />
                <textarea
                  required
                  rows={3}
                  value={notifBody}
                  onChange={(e) => setNotifBody(e.target.value)}
                  placeholder="Notification message..."
                  className="w-full rounded-lg border border-white/10 bg-[#080B16] p-3"
                />
                <button
                  type="submit"
                  disabled={savingFlag}
                  className="rounded-xl bg-[#00E5FF] px-5 py-2.5 font-bold text-[#080B16] cursor-pointer"
                >
                  Send In-App Notification
                </button>
              </form>
            </div>
          )}

          {/* 14. ANALYTICS */}
          {activeSection === 'analytics' && overview && stats && (
            <div className="space-y-6">
              <AdminVisitorAnalyticsPanel authToken={authToken} lang={lang} />
              <AdminCharts charts={overview.charts} lang={lang} />
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono-tabular">
                <div className="rounded-xl border border-white/10 bg-[#0E1326] p-4">
                  <div className="text-[#94A3B8]">PUBG Check Success Rate</div>
                  <div className="mt-1 text-lg font-bold text-amber-400">
                    {stats.totalPubgChecks > 0
                      ? Math.round(
                          (stats.successfulPubgChecks / stats.totalPubgChecks) * 100
                        )
                      : 0}
                    %
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#0E1326] p-4">
                  <div className="text-[#94A3B8]">Free Fire Check Success Rate</div>
                  <div className="mt-1 text-lg font-bold text-[#E2E8F0]">
                    {stats.totalAccountChecks > 0
                      ? Math.round(
                          (stats.successfulAccountChecks / stats.totalAccountChecks) * 100
                        )
                      : 0}
                    %
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#0E1326] p-4">
                  <div className="text-[#94A3B8]">Verified Users Ratio</div>
                  <div className="mt-1 text-lg font-bold text-[#00E5FF]">
                    {stats.totalUsers > 0
                      ? Math.round((stats.verifiedUsers / stats.totalUsers) * 100)
                      : 0}
                    %
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#0E1326] p-4">
                  <div className="text-[#94A3B8]">Free DNA Cards Minted</div>
                  <div className="mt-1 text-lg font-bold text-[#F8FAFC]">
                    {stats.totalDnaCards}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 15. ACTIVITY LOGS (Immutable Read-Only with Filters & Pagination) */}
          {activeSection === 'logs' && (() => {
            const uniqueActions = Array.from(new Set(auditLogs.map((l) => l.action))).sort();
            const uniqueRoles = Array.from(new Set(auditLogs.map((l) => l.actorRole))).sort();
            const filteredLogs = auditLogs.filter((l) => {
              if (logActionFilter !== 'all' && l.action !== logActionFilter) return false;
              if (logRoleFilter !== 'all' && l.actorRole !== logRoleFilter) return false;
              if (logDateFilter && !l.createdAt.startsWith(logDateFilter)) return false;
              if (!logSearch.trim()) return true;
              const q = logSearch.trim().toLowerCase();
              return (
                l.action.toLowerCase().includes(q) ||
                l.actorEmail.toLowerCase().includes(q) ||
                (l.targetEmail || '').toLowerCase().includes(q) ||
                (l.targetType || '').toLowerCase().includes(q)
              );
            });
            const pageSize = 25;
            const totalPages = Math.max(1, Math.ceil(filteredLogs.length / pageSize));
            const safePage = Math.min(logPage, totalPages);
            const pagedLogs = filteredLogs.slice((safePage - 1) * pageSize, safePage * pageSize);
            return (
              <div className="space-y-4 text-xs">
                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    value={logSearch}
                    onChange={(e) => {
                      setLogSearch(e.target.value);
                      setLogPage(1);
                    }}
                    placeholder={lang === 'ar' ? 'بحث بالإجراء أو البريد...' : 'Filter by action or email...'}
                    className="w-full sm:max-w-xs rounded-xl border border-white/10 bg-[#080B16] px-3.5 py-2 min-h-[40px]"
                  />
                  <select
                    value={logActionFilter}
                    onChange={(e) => {
                      setLogActionFilter(e.target.value);
                      setLogPage(1);
                    }}
                    className="rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-[#F8FAFC] min-h-[40px]"
                  >
                    <option value="all">{lang === 'ar' ? 'كل الإجراءات' : 'All Actions'}</option>
                    {uniqueActions.map((act) => (
                      <option key={act} value={act}>{act}</option>
                    ))}
                  </select>
                  <select
                    value={logRoleFilter}
                    onChange={(e) => {
                      setLogRoleFilter(e.target.value);
                      setLogPage(1);
                    }}
                    className="rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-[#F8FAFC] min-h-[40px]"
                  >
                    <option value="all">{lang === 'ar' ? 'كل الصلاحيات' : 'All Roles'}</option>
                    {uniqueRoles.map((role) => (
                      <option key={role} value={role}>{role}</option>
                    ))}
                  </select>
                  <input
                    type="date"
                    value={logDateFilter}
                    onChange={(e) => {
                      setLogDateFilter(e.target.value);
                      setLogPage(1);
                    }}
                    className="rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-[#F8FAFC] min-h-[40px] font-mono-tabular"
                  />
                  {(logActionFilter !== 'all' || logRoleFilter !== 'all' || logDateFilter || logSearch) && (
                    <button
                      type="button"
                      onClick={() => {
                        setLogSearch('');
                        setLogActionFilter('all');
                        setLogRoleFilter('all');
                        setLogDateFilter('');
                        setLogPage(1);
                      }}
                      className="min-h-[40px] rounded-xl border border-white/10 px-3 py-2 text-[#94A3B8] hover:text-white cursor-pointer"
                    >
                      {lang === 'ar' ? 'مسح الفلاتر' : 'Clear'}
                    </button>
                  )}
                  <span className="ms-auto font-mono-tabular text-[11px] text-[#94A3B8]">
                    {filteredLogs.length} {lang === 'ar' ? 'سجل' : 'records'}
                  </span>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#0E1326] overflow-hidden">
                  {pagedLogs.length === 0 ? (
                    <div className="p-8 text-center text-[#94A3B8]">
                      {lang === 'ar' ? 'لا توجد سجلات مطابقة للفلاتر الحالية.' : 'No audit logs match the current filters.'}
                    </div>
                  ) : (
                    <>
                      {/* Mobile Cards (< md) */}
                      <div className="md:hidden divide-y divide-white/10 font-mono-tabular">
                        {pagedLogs.map((l) => (
                          <div key={l.id} className="p-3.5 space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-[#00E5FF] break-all">{l.action}</span>
                              <span className="text-[10px] text-[#64748B] shrink-0">
                                {l.createdAt.slice(0, 19).replace('T', ' ')}
                              </span>
                            </div>
                            <div className="text-[#F8FAFC] break-all">
                              {l.actorEmail} ({l.actorRole})
                            </div>
                            <div className="text-[11px] text-[#94A3B8] break-all">
                              {l.targetEmail || l.targetId || l.targetType} · IP: {l.ipAddress || '-'}
                            </div>
                          </div>
                        ))}
                      </div>
                      {/* Desktop Table (>= md) */}
                      <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-left font-mono-tabular">
                          <thead className="border-b border-white/10 bg-[#080B16] text-[#94A3B8]">
                            <tr>
                              <th className="px-4 py-3">Timestamp</th>
                              <th className="px-4 py-3">Actor</th>
                              <th className="px-4 py-3">Action</th>
                              <th className="px-4 py-3">Target</th>
                              <th className="px-4 py-3">IP</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/10">
                            {pagedLogs.map((l) => (
                              <tr key={l.id} className="hover:bg-white/[0.02]">
                                <td className="px-4 py-2.5 text-[#94A3B8] whitespace-nowrap">
                                  {l.createdAt.slice(0, 19).replace('T', ' ')}
                                </td>
                                <td className="px-4 py-2.5 text-[#F8FAFC]">
                                  {l.actorEmail} ({l.actorRole})
                                </td>
                                <td className="px-4 py-2.5 text-[#E2E8F0]">{l.action}</td>
                                <td className="px-4 py-2.5 text-[#94A3B8]">
                                  {l.targetEmail || l.targetId || l.targetType}
                                </td>
                                <td className="px-4 py-2.5 text-[#94A3B8]">
                                  {l.ipAddress || '-'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>

                {totalPages > 1 && (
                  <div className="flex items-center justify-between gap-3 font-mono-tabular text-[11px]">
                    <span className="text-[#94A3B8]">
                      Page {safePage} / {totalPages}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setLogPage((p) => Math.max(1, p - 1))}
                        className="min-h-[36px] rounded-lg border border-white/10 bg-[#0E1326] px-3 py-1.5 text-[#F8FAFC] disabled:opacity-40 cursor-pointer"
                      >
                        {lang === 'ar' ? 'السابق' : 'Prev'}
                      </button>
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setLogPage((p) => Math.min(totalPages, p + 1))}
                        className="min-h-[36px] rounded-lg border border-white/10 bg-[#0E1326] px-3 py-1.5 text-[#F8FAFC] disabled:opacity-40 cursor-pointer"
                      >
                        {lang === 'ar' ? 'التالي' : 'Next'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* 15B. STRUCTURED ERROR LOGS (Cursor-Paginated & Resolvable) */}
          {activeSection === 'error_logs' && (
            <div className="space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
                  <input
                    type="text"
                    value={errorLogSearch}
                    onChange={(e) => {
                      const next = e.target.value;
                      setErrorLogSearch(next);
                      void fetchErrorLogsPage({ search: next, cursor: null, append: false });
                    }}
                    placeholder={lang === 'ar' ? 'ابحث في المسار أو المزود أو الرسالة...' : 'Search path, provider, or message...'}
                    className="w-full sm:max-w-sm rounded-xl border border-white/10 bg-[#080B16] px-3.5 py-2 text-xs text-[#F8FAFC] min-h-[40px]"
                  />
                  <select
                    value={errorLogResolvedFilter}
                    onChange={(e) => {
                      const next = e.target.value as 'all' | 'open' | 'resolved';
                      setErrorLogResolvedFilter(next);
                      void fetchErrorLogsPage({ resolved: next, cursor: null, append: false });
                    }}
                    className="rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-xs text-[#F8FAFC] min-h-[40px]"
                  >
                    <option value="all">{lang === 'ar' ? 'جميع الحالات' : 'All Errors'}</option>
                    <option value="open">{lang === 'ar' ? 'غير محلول (Open)' : 'Open Only'}</option>
                    <option value="resolved">{lang === 'ar' ? 'تم الحل (Resolved)' : 'Resolved Only'}</option>
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  {errorLogTotal !== null && (
                    <span className="font-mono-tabular text-[11px] text-[#94A3B8]">
                      Total: {errorLogTotal}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => void fetchErrorLogsPage({ cursor: null, append: false })}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-xs text-[#F8FAFC] cursor-pointer min-h-[40px]"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${errorLogsLoading ? 'animate-spin' : ''}`} />
                    <span>{lang === 'ar' ? 'تحديث' : 'Refresh'}</span>
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#0E1326] overflow-hidden">
                {errorLogsLoading && errorLogs.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#94A3B8]">
                    <Loader2 className="h-4 w-4 animate-spin inline mr-2 text-[#00E5FF]" />
                    Loading error logs...
                  </div>
                ) : errorLogs.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#94A3B8]">
                    {lang === 'ar' ? 'لا توجد أخطاء مسجلة حالياً.' : 'No error logs recorded.'}
                  </div>
                ) : (
                  <>
                    {/* Mobile Cards (< md) */}
                    <div className="md:hidden divide-y divide-white/10 font-mono-tabular">
                      {errorLogs.map((entry) => (
                        <div key={entry.id} className="p-4 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[#F8FAFC]">{entry.providerName}</span>
                            <span className="rounded border border-red-400/35 bg-red-500/10 px-2 py-0.5 text-[10px] text-red-300">
                              HTTP {entry.httpStatus}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#94A3B8]">
                            {entry.path || '/api/freefire/check-account'} · {entry.timestamp.slice(0, 19).replace('T', ' ')}
                          </div>
                          <div className="text-red-200 break-words">{entry.errorMessage}</div>
                          <div className="flex items-center justify-between pt-1">
                            <span
                              className={`rounded border px-2 py-0.5 text-[10px] font-bold ${
                                entry.resolved
                                  ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                                  : 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                              }`}
                            >
                              {entry.resolved ? 'تم الحل' : 'مفتوح'}
                            </span>
                            <button
                              type="button"
                              disabled={resolvingErrorId === entry.id}
                              onClick={() => void handleResolveErrorLog(entry)}
                              className={`min-h-[34px] rounded-lg border px-3 py-1 text-[11px] font-bold cursor-pointer ${
                                entry.resolved
                                  ? 'border-white/15 text-[#94A3B8]'
                                  : 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300'
                              }`}
                            >
                              {resolvingErrorId === entry.id
                                ? '...'
                                : entry.resolved
                                ? 'إعادة فتح'
                                : 'تم الحل'}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Desktop Table (>= md) */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left font-mono-tabular">
                        <thead className="border-b border-white/10 bg-[#080B16] text-[#94A3B8]">
                          <tr>
                            <th className="px-4 py-3">Timestamp</th>
                            <th className="px-4 py-3">Route Path</th>
                            <th className="px-4 py-3">Provider / Status</th>
                            <th className="px-4 py-3">Sanitized Error</th>
                            <th className="px-4 py-3">State</th>
                            <th className="px-4 py-3 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/10">
                          {errorLogs.map((entry) => (
                            <tr key={entry.id} className="hover:bg-white/[0.02]">
                              <td className="px-4 py-2.5 text-[#94A3B8] whitespace-nowrap">
                                {entry.timestamp.slice(0, 19).replace('T', ' ')}
                              </td>
                              <td className="px-4 py-2.5 text-[#00E5FF]">
                                {entry.path || '/api/freefire/check-account'}
                              </td>
                              <td className="px-4 py-2.5">
                                <div className="text-[#F8FAFC] font-bold">{entry.providerName}</div>
                                <div className="text-red-300 text-[11px]">
                                  HTTP {entry.httpStatus} · {entry.latencyMs}ms
                                </div>
                              </td>
                              <td className="px-4 py-2.5 text-red-200 max-w-md break-words">
                                {entry.errorMessage}
                              </td>
                              <td className="px-4 py-2.5">
                                <span
                                  className={`rounded border px-2 py-0.5 text-[10px] font-bold ${
                                    entry.resolved
                                      ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                                      : 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                                  }`}
                                >
                                  {entry.resolved ? 'تم الحل' : 'Open'}
                                </span>
                              </td>
                              <td className="px-4 py-2.5 text-right">
                                <button
                                  type="button"
                                  disabled={resolvingErrorId === entry.id}
                                  onClick={() => void handleResolveErrorLog(entry)}
                                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                                    entry.resolved
                                      ? 'border-white/15 text-[#94A3B8] hover:text-[#F8FAFC]'
                                      : 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                                  }`}
                                >
                                  {resolvingErrorId === entry.id
                                    ? '...'
                                    : entry.resolved
                                    ? 'إعادة فتح'
                                    : 'تم الحل'}
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>

              {errorLogHasMore && errorLogNextCursor && (
                <div className="flex justify-center">
                  <button
                    type="button"
                    disabled={errorLogsLoadingMore}
                    onClick={() =>
                      void fetchErrorLogsPage({ cursor: errorLogNextCursor, append: true })
                    }
                    className="rounded-xl border border-[#00E5FF]/40 bg-[#080B16] px-5 py-2 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/10 disabled:opacity-50 cursor-pointer"
                  >
                    {errorLogsLoadingMore ? 'Loading...' : 'Load More Errors (25)'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 16. SECURITY CENTER */}
          {activeSection === 'security' && (
            <div className="space-y-6 text-xs">
              <AdminVpnProtectionPanel authToken={authToken} />
              {isSuperAdmin && (
                <AdminDeveloperPortalSecurityPanel authToken={authToken} lang={lang} />
              )}

              {/* Top Status & Self-Scan Bar */}
              <div className="rounded-xl border border-white/10 bg-[#0E1326] p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div
                    className={`h-14 w-14 rounded-2xl border flex flex-col items-center justify-center font-mono-tabular ${
                      securityOverview?.overallStatus === 'under_attack'
                        ? 'border-red-400/50 bg-red-500/15 text-red-200'
                        : securityOverview?.overallStatus === 'elevated'
                        ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                        : 'border-[#00E5FF]/50 bg-[#00E5FF]/15 text-[#00E5FF]'
                    }`}
                  >
                    <span className="text-lg font-bold leading-none">
                      {securityOverview?.securityScore ?? '--'}
                    </span>
                    <span className="text-[9px] opacity-80">/100</span>
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-display text-sm font-bold text-[#F8FAFC]">
                        Security Center Posture:
                      </h3>
                      <span
                        className={`rounded-md px-2 py-0.5 font-mono-tabular text-[10px] font-bold uppercase ${
                          securityOverview?.overallStatus === 'under_attack'
                            ? 'bg-red-500/20 text-red-300 border border-red-400/40'
                            : securityOverview?.overallStatus === 'elevated'
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                            : 'bg-[#00E5FF]/20 text-[#00E5FF] border border-[#00E5FF]/40'
                        }`}
                      >
                        {securityOverview?.overallStatus === 'under_attack'
                          ? 'UNDER ATTACK'
                          : securityOverview?.overallStatus === 'elevated'
                          ? 'ELEVATED'
                          : 'SECURE'}
                      </span>
                    </div>
                    <p className="text-[#94A3B8] mt-1">
                      {securityOverview?.lastScan
                        ? `Last self-scan: ${securityOverview.lastScan.scannedAt.slice(0, 19).replace('T', ' ')} UTC`
                        : 'Loading security posture telemetry...'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={loadingSecurity}
                    onClick={() => void refreshSecurityCenter()}
                    className="rounded-xl border border-white/10 bg-[#080B16] px-3.5 py-2 font-medium text-[#F8FAFC] hover:border-[#E2E8F0] flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${loadingSecurity ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                  <button
                    type="button"
                    disabled={scanningSecurity}
                    onClick={() => void handleRunSecurityScan()}
                    className="rounded-xl bg-[#E2E8F0] px-4 py-2 font-bold text-[#080B16] flex items-center gap-1.5 cursor-pointer"
                  >
                    {scanningSecurity ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ShieldCheck className="h-3.5 w-3.5" />
                    )}
                    Run Security Scan
                  </button>
                  <button
                    type="button"
                    disabled={savingFlag}
                    onClick={() =>
                      void handleToggleMaintenanceEmergency(!securityOverview?.maintenanceMode)
                    }
                    className={`rounded-xl px-4 py-2 font-bold border cursor-pointer ${
                      securityOverview?.maintenanceMode
                        ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                        : 'border-red-400/40 bg-red-500/15 text-red-200'
                    }`}
                  >
                    {securityOverview?.maintenanceMode
                      ? 'Disable Emergency Maintenance'
                      : 'Enable Emergency Maintenance'}
                  </button>
                </div>
              </div>

              {/* 24h Metrics Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {[
                  {
                    label: 'Failed Logins (24h)',
                    value: securityOverview?.failedLogins24h ?? 0,
                    color: 'text-amber-300',
                  },
                  {
                    label: 'Successful Logins (24h)',
                    value: securityOverview?.successfulLogins24h ?? 0,
                    color: 'text-[#00E5FF]',
                  },
                  {
                    label: 'Blocked Requests (24h)',
                    value: securityOverview?.blockedRequests24h ?? 0,
                    color: 'text-red-300',
                  },
                  {
                    label: 'Active Alerts',
                    value: securityOverview?.activeAlertsCount ?? 0,
                    color: 'text-orange-300',
                  },
                  {
                    label: 'Blocked IPs',
                    value: securityOverview?.blockedIpsCount ?? 0,
                    color: 'text-red-200',
                  },
                  {
                    label: 'Revoked Sessions',
                    value: securityOverview?.revokedSessionsCount ?? 0,
                    color: 'text-[#E2E8F0]',
                  },
                ].map((m) => (
                  <div
                    key={m.label}
                    className="rounded-xl border border-white/10 bg-[#0E1326] p-3.5"
                  >
                    <div className="text-[11px] text-[#94A3B8]">{m.label}</div>
                    <div className={`mt-1 text-xl font-bold font-mono-tabular ${m.color}`}>
                      {m.value}
                    </div>
                  </div>
                ))}
              </div>

              {/* Self-Scan Checks & Active Alerts */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Automated Security Checks */}
                <div className="rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-3">
                  <h4 className="font-display text-sm font-bold text-[#F8FAFC]">
                    Automated Security Controls Verification
                  </h4>
                  <div className="space-y-2">
                    {(securityOverview?.lastScan?.checks || []).map((chk) => (
                      <div
                        key={chk.id}
                        className="rounded-lg border border-white/10 bg-[#080B16] p-3 flex items-start justify-between gap-3"
                      >
                        <div>
                          <div className="font-semibold text-[#F8FAFC]">{chk.label}</div>
                          <div className="text-[11px] text-[#94A3B8] mt-0.5">{chk.detail}</div>
                        </div>
                        <span
                          className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                            chk.status === 'pass'
                              ? 'bg-[#00E5FF]/20 text-[#00E5FF]'
                              : chk.status === 'warn'
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-red-500/20 text-red-300'
                          }`}
                        >
                          {chk.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Anomaly Alerts & Session Revocation */}
                <div className="space-y-5">
                  <div className="rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-3">
                    <h4 className="font-display text-sm font-bold text-[#F8FAFC]">
                      Security Anomaly Alerts
                    </h4>
                    {(!securityOverview?.alerts || securityOverview.alerts.length === 0) && (
                      <p className="text-[#94A3B8]">No suspicious alerts recorded.</p>
                    )}
                    <div className="space-y-2 max-h-60 overflow-y-auto">
                      {(securityOverview?.alerts || []).map((al) => (
                        <div
                          key={al.id}
                          className={`rounded-lg border p-3 flex items-start justify-between gap-3 ${
                            al.acknowledged
                              ? 'border-white/10 bg-[#080B16]/60 opacity-60'
                              : 'border-red-400/35 bg-red-500/10'
                          }`}
                        >
                          <div>
                            <div className="font-semibold text-[#F8FAFC]">
                              [{al.severity.toUpperCase()}] {al.title} (×{al.count})
                            </div>
                            <div className="text-[11px] text-[#CBD5E1] mt-0.5">
                              {al.description}
                            </div>
                          </div>
                          {!al.acknowledged && (
                            <button
                              type="button"
                              disabled={savingFlag}
                              onClick={() => void handleAcknowledgeAlert(al.id)}
                              className="shrink-0 rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-1 text-[11px] text-[#F8FAFC] hover:border-[#00E5FF] cursor-pointer"
                            >
                              Acknowledge
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Force Session Revocation */}
                  <div className="rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-3">
                    <h4 className="font-display text-sm font-bold text-[#F8FAFC]">
                      Force User Session Revocation
                    </h4>
                    <p className="text-[11px] text-[#94A3B8]">
                      Immediately invalidate all active JWT cookies and tokens for a user account on suspicion of compromise.
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        value={revokeTargetInput}
                        onChange={(e) => setRevokeTargetInput(e.target.value)}
                        placeholder="User email or UUID..."
                        className="flex-1 min-w-0 rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 min-h-[40px]"
                      />
                      <button
                        type="button"
                        disabled={savingFlag || !revokeTargetInput.trim()}
                        onClick={() => void handleRevokeUserSessions()}
                        className="min-h-[40px] rounded-lg bg-amber-400 px-4 py-2 font-bold text-[#080B16] cursor-pointer disabled:opacity-50 shrink-0"
                      >
                        Revoke Sessions
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Rate Limits, Brute-Force & IP Blocking Policy */}
              {securitySettings && (
                <div className="rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-4">
                  <h4 className="font-display text-sm font-bold text-[#F8FAFC]">
                    Rate Limits, Brute-Force Protection & IP Blocklist
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[#94A3B8] mb-1">
                        General API Limit (/min)
                      </label>
                      <input
                        type="number"
                        min={20}
                        max={600}
                        value={securitySettings.apiRateLimitPerMinute ?? 120}
                        onChange={(e) =>
                          setSecuritySettings({
                            ...securitySettings,
                            apiRateLimitPerMinute: Number(e.target.value) || 120,
                          })
                        }
                        className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular"
                      />
                    </div>
                    <div>
                      <label className="block text-[#94A3B8] mb-1">
                        Max Logins / Min
                      </label>
                      <input
                        type="number"
                        min={3}
                        max={120}
                        value={securitySettings.maxLoginAttemptsPerMinute}
                        onChange={(e) =>
                          setSecuritySettings({
                            ...securitySettings,
                            maxLoginAttemptsPerMinute: Number(e.target.value) || 20,
                          })
                        }
                        className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular"
                      />
                    </div>
                    <div>
                      <label className="block text-[#94A3B8] mb-1">
                        Register Limit (/15min)
                      </label>
                      <input
                        type="number"
                        min={2}
                        max={60}
                        value={securitySettings.registerRateLimitPerMinute ?? 10}
                        onChange={(e) =>
                          setSecuritySettings({
                            ...securitySettings,
                            registerRateLimitPerMinute: Number(e.target.value) || 10,
                          })
                        }
                        className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular"
                      />
                    </div>
                    <div>
                      <label className="block text-[#94A3B8] mb-1">
                        Brute-Force Lockout (Failures / Mins)
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="number"
                          min={3}
                          max={30}
                          value={securitySettings.bruteForceMaxFailures ?? 6}
                          onChange={(e) =>
                            setSecuritySettings({
                              ...securitySettings,
                              bruteForceMaxFailures: Number(e.target.value) || 6,
                            })
                          }
                          className="w-1/2 rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular"
                        />
                        <input
                          type="number"
                          min={1}
                          max={120}
                          value={securitySettings.bruteForceLockoutMinutes ?? 15}
                          onChange={(e) =>
                            setSecuritySettings({
                              ...securitySettings,
                              bruteForceLockoutMinutes: Number(e.target.value) || 15,
                            })
                          }
                          className="w-1/2 rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[#94A3B8] mb-1">
                        Default Session (Hours)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={168}
                        value={securitySettings.sessionDefaultHours}
                        onChange={(e) =>
                          setSecuritySettings({
                            ...securitySettings,
                            sessionDefaultHours: Number(e.target.value) || 24,
                          })
                        }
                        className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular"
                      />
                    </div>
                    <div>
                      <label className="block text-[#94A3B8] mb-1">
                        Remember Me (Days)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={90}
                        value={securitySettings.rememberMeDays}
                        onChange={(e) =>
                          setSecuritySettings({
                            ...securitySettings,
                            rememberMeDays: Number(e.target.value) || 30,
                          })
                        }
                        className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular"
                      />
                    </div>
                    <div className="sm:col-span-2 flex items-end pb-2">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={securitySettings.requireVerifiedEmailForActions}
                          onChange={(e) =>
                            setSecuritySettings({
                              ...securitySettings,
                              requireVerifiedEmailForActions: e.target.checked,
                            })
                          }
                          className="accent-[#00E5FF]"
                        />
                        <span>Require Verified Email Account for Protected Actions</span>
                      </label>
                    </div>
                  </div>

                  <div className="space-y-2 pt-3 border-t border-white/10">
                    <div className="font-semibold text-[#F8FAFC]">Blocked IPs</div>
                    <div className="flex flex-col sm:flex-row gap-2 max-w-md">
                      <input
                        value={newBlockedIp}
                        onChange={(e) => setNewBlockedIp(e.target.value)}
                        placeholder="Add IP address..."
                        className="flex-1 min-w-0 rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular min-h-[40px]"
                      />
                      <button
                        type="button"
                        disabled={savingFlag || !newBlockedIp.trim()}
                        onClick={() => {
                          const ip = newBlockedIp.trim();
                          setNewBlockedIp('');
                          void handleBlockOrUnblockIp(ip, true);
                        }}
                        className="min-h-[40px] rounded-lg border border-white/10 px-3 py-2 cursor-pointer shrink-0"
                      >
                        Block IP
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {securitySettings.blockedIps.map((ip) => (
                        <button
                          key={ip}
                          type="button"
                          onClick={() => void handleBlockOrUnblockIp(ip, false)}
                          className="rounded-lg border border-red-400/35 bg-red-500/10 px-2.5 py-1 font-mono-tabular text-red-200 cursor-pointer"
                        >
                          {ip} ×
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={savingFlag}
                    onClick={() =>
                      void handleSaveJsonSetting<{ security?: SecuritySettings }>(
                        '/api/admin/settings/security',
                        { security: securitySettings },
                        'Security policy saved.',
                        (data) => {
                          if (data?.security) setSecuritySettings(data.security);
                        }
                      )
                    }
                    className="rounded-xl bg-[#00E5FF] px-5 py-2 font-bold text-[#080B16] cursor-pointer"
                  >
                    Save Security Policy
                  </button>
                </div>
              )}

              {/* Top Offending IPs */}
              {(securityOverview?.topOffendingIps?.length || 0) > 0 && (
                <div className="rounded-xl border border-white/10 bg-[#0E1326] overflow-hidden">
                  <div className="px-4 py-3 border-b border-white/10 font-display text-sm font-bold text-[#F8FAFC]">
                    Top Suspicious / Offending IPs
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead className="bg-[#080B16] text-[#94A3B8] border-b border-white/10">
                        <tr>
                          <th className="px-4 py-2.5">IP</th>
                          <th className="px-4 py-2.5">Suspicious Events</th>
                          <th className="px-4 py-2.5">Failed Logins</th>
                          <th className="px-4 py-2.5">Last Category</th>
                          <th className="px-4 py-2.5">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {securityOverview!.topOffendingIps.map((row) => (
                          <tr key={row.ip}>
                            <td className="px-4 py-2.5 font-mono-tabular text-[#F8FAFC]">
                              {row.ip}
                            </td>
                            <td className="px-4 py-2.5 font-mono-tabular text-amber-300">
                              {row.suspiciousCount}
                            </td>
                            <td className="px-4 py-2.5 font-mono-tabular text-red-300">
                              {row.failedLogins}
                            </td>
                            <td className="px-4 py-2.5 text-[#94A3B8]">{row.lastCategory}</td>
                            <td className="px-4 py-2.5">
                              <button
                                type="button"
                                disabled={savingFlag}
                                onClick={() => void handleBlockOrUnblockIp(row.ip, !row.blocked)}
                                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                                  row.blocked
                                    ? 'border border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                                    : 'border border-red-400/40 bg-red-500/15 text-red-200'
                                }`}
                              >
                                {row.blocked ? 'Unblock' : 'Block IP'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Recent Login Attempts & Security Event Log */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                <div className="rounded-xl border border-white/10 bg-[#0E1326] overflow-hidden">
                  <div className="px-4 py-3 border-b border-white/10 font-display text-sm font-bold text-[#F8FAFC]">
                    Login Audit History
                  </div>
                  <div className="overflow-x-auto max-h-80 overflow-y-auto">
                    <table className="w-full text-left">
                      <thead className="bg-[#080B16] text-[#94A3B8] border-b border-white/10">
                        <tr>
                          <th className="px-3 py-2">Time (UTC)</th>
                          <th className="px-3 py-2">Email</th>
                          <th className="px-3 py-2">Result</th>
                          <th className="px-3 py-2">Device (Reported)</th>
                          <th className="px-3 py-2">Approx Location</th>
                          <th className="px-3 py-2">Method</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {(securityOverview?.recentLogins || []).map((l) => (
                          <tr key={l.id}>
                            <td className="px-3 py-2 text-[#94A3B8] font-mono-tabular whitespace-nowrap">
                              {l.createdAt.slice(11, 19)}
                            </td>
                            <td className="px-3 py-2 text-[#F8FAFC]">{l.email}</td>
                            <td className="px-3 py-2 whitespace-nowrap">
                              <span
                                className={
                                  l.success ? 'text-[#00E5FF]' : 'text-red-300'
                                }
                              >
                                {l.success ? 'SUCCESS' : `FAIL (${l.reason || 'denied'})`}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-[#E2E8F0] whitespace-nowrap">
                              {l.browser || l.os
                                ? `${l.browser || 'Unknown'} / ${l.os || 'Unknown'}`
                                : '—'}
                            </td>
                            <td className="px-3 py-2 text-[#94A3B8] whitespace-nowrap">
                              {[l.city, l.country].filter(Boolean).join(', ') || '—'}
                            </td>
                            <td className="px-3 py-2 text-[#94A3B8]">{l.method}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#0E1326] overflow-hidden">
                  <div className="px-4 py-3 border-b border-white/10 font-display text-sm font-bold text-[#F8FAFC]">
                    Masked Security Event Log (Admin Only)
                  </div>
                  <div className="overflow-x-auto max-h-80 overflow-y-auto">
                    <table className="w-full text-left">
                      <thead className="bg-[#080B16] text-[#94A3B8] border-b border-white/10">
                        <tr>
                          <th className="px-3 py-2">Time</th>
                          <th className="px-3 py-2">Severity</th>
                          <th className="px-3 py-2">Category</th>
                          <th className="px-3 py-2">IP</th>
                          <th className="px-3 py-2">Detail</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {(securityOverview?.recentEvents || []).map((ev) => (
                          <tr key={ev.id}>
                            <td className="px-3 py-2 text-[#94A3B8] font-mono-tabular">
                              {ev.createdAt.slice(11, 19)}
                            </td>
                            <td className="px-3 py-2">
                              <span
                                className={
                                  ev.severity === 'high' || ev.severity === 'critical'
                                    ? 'text-red-300 font-bold'
                                    : ev.severity === 'medium'
                                    ? 'text-amber-300'
                                    : 'text-[#94A3B8]'
                                }
                              >
                                {ev.severity.toUpperCase()}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-[#E2E8F0]">{ev.category}</td>
                            <td className="px-3 py-2 font-mono-tabular text-[#94A3B8]">
                              {ev.ipMasked}
                            </td>
                            <td className="px-3 py-2 text-[#F8FAFC]">{ev.message}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 16.5. FEATURE & SERVICE MANAGEMENT */}
          {activeSection === 'features' && (
            <div className="space-y-6">
              <AdminFeatureManagerPanel
                authToken={authToken}
                mode="all"
                onChanged={() => {
                  void onCatalogUpdated();
                }}
                onNotice={showNotice}
                onError={(msg) => setError(msg)}
                onNavigateSection={(sec) => setActiveSection(sec)}
              />
              <AdminStudioBiosPanel
                authToken={authToken}
                onNotice={showNotice}
                onError={(msg) => setError(msg)}
              />
            </div>
          )}

          {/* 16.6. DISABLED & TESTING FEATURES (ADMIN ONLY) */}
          {activeSection === 'disabled_features' && (
            <AdminFeatureManagerPanel
              authToken={authToken}
              mode="disabled_only"
              onChanged={() => {
                void onCatalogUpdated();
              }}
              onNotice={showNotice}
              onError={(msg) => setError(msg)}
              onNavigateSection={(sec) => setActiveSection(sec)}
            />
          )}

          {/* 17. CENTRAL ADMIN SETTINGS */}
          {activeSection === 'settings' && (
            <AdminCentralSettingsPanel
              authToken={authToken}
              lang={lang}
              initialSettings={systemSettings}
              supabaseConnected={Boolean(overview?.supabaseConnected)}
              supabaseDiag={supabaseDiag}
              supabaseHealthMsg={supabaseHealthMsg}
              onRunSupabaseCheck={() => handleCheckSupabaseHealth()}
              onSettingsSaved={(next) => {
                setSystemSettings(next);
                setOverview((prev) => (prev ? { ...prev, systemSettings: next } : prev));
                void fetchLiveStatus({ live: false });
              }}
              onToggleMaintenance={handleToggleMaintenanceEmergency}
              onNavigateSection={(sec) => setActiveSection(sec)}
              onNotice={showNotice}
              onError={(msg) => setError(msg)}
            />
          )}
          </Suspense>
        </main>
      </div>
    </div>
  );
}
