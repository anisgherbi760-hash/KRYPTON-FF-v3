import {
  Activity,
  ArrowLeft,
  BarChart3,
  Bell,
  Bot,
  CheckCircle2,
  CreditCard,
  Database,
  Download,
  Eye,
  FileText,
  Globe,
  HelpCircle,
  Image as ImageIcon,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  Menu,
  Package,
  RefreshCw,
  Search,
  Send,
  Server,
  Settings,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiUrl, getAuthHeaders, readJsonSafe } from '../lib/api.ts';
import {
  NFTOKEN_SUPPORTED_REGIONS,
  type AdminAuditLog,
  type AdminOverviewData,
  type AdminPermission,
  type AdminUserDetail,
  type AdminUserSummary,
  type ApiProviderPublicConfig,
  type AuthUser,
  type CheckerRegion,
  type CmsFaqItem,
  type ComplaintStatus,
  type FreeFireAccountProfile,
  type GalleryMediaItem,
  type HumanVerificationSettings,
  type KnowledgeBaseItem,
  type OpenAiCompatibleProviderConfig,
  type OrderStatus,
  type ProviderDiagnosticsResult,
  type PublicAppConfig,
  type SecurityCenterOverview,
  type SecuritySelfScanResult,
  type SecuritySettings,
  type SupabaseDiagnosticStatus,
  type SystemSettings,
  type TopUpOrder,
  type WebsiteContentConfig,
} from '../types/krypton.ts';
import { AdminAdminsManager } from './AdminAdminsManager.tsx';
import { AdminCharts } from './AdminCharts.tsx';
import { BrandLogo } from './BrandLogo.tsx';
import {
  TurnstileWidget,
  type CaptchaPayload,
} from './TurnstileWidget.tsx';

export type AdminSectionId = AdminPermission;

interface AdminDashboardPageProps {
  currentUser: AuthUser;
  authToken: string | null;
  publicConfig: PublicAppConfig | null;
  onBackToSite: () => void;
  onLogout: () => void;
  onCatalogUpdated: () => void;
}

const SIDEBAR_ITEMS: {
  id: AdminSectionId;
  label: { ar: string; en: string; fr: string };
  icon: typeof LayoutDashboard;
}[] = [
  { id: 'overview', label: { ar: 'نظرة عامة', en: 'Overview', fr: 'Vue générale' }, icon: LayoutDashboard },
  { id: 'users', label: { ar: 'المستخدمون', en: 'Users', fr: 'Utilisateurs' }, icon: Users },
  { id: 'admins', label: { ar: 'المشرفون', en: 'Administrators', fr: 'Administrateurs' }, icon: ShieldCheck },
  { id: 'uid_checker', label: { ar: 'فحص UID', en: 'Free Fire UID Checker', fr: 'Vérif. UID FF' }, icon: Search },
  { id: 'orders', label: { ar: 'الطلبات والشكاوى', en: 'Orders & Support', fr: 'Commandes & Support' }, icon: ShoppingBag },
  { id: 'payments', label: { ar: 'المدفوعات والباقات', en: 'Payments & Packs', fr: 'Paiements & Packs' }, icon: CreditCard },
  { id: 'ai', label: { ar: 'الذكاء الاصطناعي', en: 'AI Management', fr: 'Gestion IA' }, icon: Bot },
  { id: 'providers', label: { ar: 'إعدادات مزود API', en: 'Provider API Settings', fr: 'Paramètres API' }, icon: Server },
  { id: 'verification', label: { ar: 'التحقق البشري', en: 'Human Verification', fr: 'Vérif. Humaine' }, icon: ShieldAlert },
  { id: 'gallery', label: { ar: 'إدارة المعرض', en: 'Gallery Management', fr: 'Galerie' }, icon: ImageIcon },
  { id: 'faqs', label: { ar: 'الأسئلة الشائعة', en: 'FAQ Management', fr: 'FAQ' }, icon: HelpCircle },
  { id: 'content', label: { ar: 'محتوى الموقع', en: 'Website Content', fr: 'Contenu Site' }, icon: Globe },
  { id: 'notifications', label: { ar: 'الإشعارات', en: 'Notifications', fr: 'Notifications' }, icon: Bell },
  { id: 'analytics', label: { ar: 'التحليلات', en: 'Analytics', fr: 'Analytiques' }, icon: BarChart3 },
  { id: 'logs', label: { ar: 'سجلات النشاط', en: 'Activity Logs', fr: "Journaux d'activité" }, icon: FileText },
  { id: 'security', label: { ar: 'مركز الأمان', en: 'Security Center', fr: 'Sécurité' }, icon: Lock },
  { id: 'settings', label: { ar: 'إعدادات النظام', en: 'System Settings', fr: 'Paramètres' }, icon: Settings },
];

export function AdminDashboardPage({
  currentUser,
  authToken,
  publicConfig,
  onBackToSite,
  onLogout,
  onCatalogUpdated,
}: AdminDashboardPageProps) {
  const allowedPerms = currentUser.adminPermissions || [];
  const isSuperAdmin = currentUser.adminRole === 'super_admin';
  const hasPerm = useCallback(
    (perm: AdminPermission) => isSuperAdmin || allowedPerms.includes(perm),
    [isSuperAdmin, allowedPerms]
  );

  const visibleSections = SIDEBAR_ITEMS.filter((item) => hasPerm(item.id));
  const [activeSection, setActiveSection] = useState<AdminSectionId>(
    visibleSections[0]?.id || 'overview'
  );
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [lang, setLang] = useState<'en' | 'ar' | 'fr'>('en');

  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Users section state
  const [usersList, setUsersList] = useState<AdminUserSummary[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [confirmUserToggle, setConfirmUserToggle] = useState<AdminUserSummary | null>(null);
  const [userDetail, setUserDetail] = useState<AdminUserDetail | null>(null);
  const [loadingUserDetail, setLoadingUserDetail] = useState(false);

  // UID checker section state
  const [testUid, setTestUid] = useState('');
  const [testRegion, setTestRegion] = useState<CheckerRegion>('AUTO');
  const [testCaptcha, setTestCaptcha] = useState<CaptchaPayload>({});
  const [testCaptchaRefresh, setTestCaptchaRefresh] = useState(0);
  const [uidCheckLoading, setUidCheckLoading] = useState(false);
  const [uidCheckProfile, setUidCheckProfile] = useState<FreeFireAccountProfile | null>(null);
  const [uidLogFilter, setUidLogFilter] = useState<'all' | 'success' | 'failed'>('all');

  // Orders & Complaints state
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | OrderStatus>('all');
  const [orderNoteMap, setOrderNoteMap] = useState<Record<string, string>>({});
  const [previewProofSrc, setPreviewProofSrc] = useState<string | null>(null);
  const proofObjRef = useRef<string | null>(null);
  const [complaintReplyMap, setComplaintReplyMap] = useState<Record<string, string>>({});

  // Payments & Packages state
  const [pkgPriceDrafts, setPkgPriceDrafts] = useState<Record<string, string>>({});
  const [newPkgId, setNewPkgId] = useState('');
  const [newPkgName, setNewPkgName] = useState('');
  const [newPkgCategory, setNewPkgCategory] = useState<'diamonds' | 'membership' | 'pass'>('diamonds');
  const [newPkgDiamonds, setNewPkgDiamonds] = useState('');
  const [newPkgBonus, setNewPkgBonus] = useState('0');
  const [newPkgPrice, setNewPkgPrice] = useState('');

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

  // Provider state (Single Provider: NFTOKEN API)
  const [providerInfo, setProviderInfo] = useState<ApiProviderPublicConfig | null>(null);
  const [providerEnabledDraft, setProviderEnabledDraft] = useState(true);
  const [providerTimeoutDraft, setProviderTimeoutDraft] = useState(8000);
  const [providerRateLimitDraft, setProviderRateLimitDraft] = useState(30);
  const [providerCacheTtlDraft, setProviderCacheTtlDraft] = useState(300);
  const [testingProvider, setTestingProvider] = useState(false);
  const [providerTestMsg, setProviderTestMsg] = useState<string | null>(null);
  const [providerDiagResult, setProviderDiagResult] = useState<ProviderDiagnosticsResult | null>(null);
  const [confirmResetProvider, setConfirmResetProvider] = useState(false);
  const [resettingProvider, setResettingProvider] = useState(false);

  // Provider Test Account state
  const [providerTestUid, setProviderTestUid] = useState('');
  const [providerTestRegion, setProviderTestRegion] = useState<CheckerRegion>('AUTO');
  const [providerTestAccountLoading, setProviderTestAccountLoading] = useState(false);
  const [providerTestAccountResult, setProviderTestAccountResult] = useState<FreeFireAccountProfile | null>(null);
  const [providerTestAccountError, setProviderTestAccountError] = useState<string | null>(null);
  const [providerTestAccountMeta, setProviderTestAccountMeta] = useState<{
    httpStatus: number;
    contentType: string;
    latencyMs: number;
  } | null>(null);
  const [providerTestBannerErr, setProviderTestBannerErr] = useState(false);
  const [uidCheckBannerErr, setUidCheckBannerErr] = useState(false);

  // Verification settings
  const [verifSettings, setVerifSettings] = useState<HumanVerificationSettings | null>(null);

  // Gallery CMS
  const [galleryItems, setGalleryItems] = useState<GalleryMediaItem[]>([]);
  const [newGalleryTitle, setNewGalleryTitle] = useState('');
  const [newGalleryCategory, setNewGalleryCategory] = useState<'banners' | 'characters'>('banners');
  const [newGallerySrc, setNewGallerySrc] = useState('');
  const [newGallerySubtitle, setNewGallerySubtitle] = useState('');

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

  useEffect(() => {
    return () => {
      if (proofObjRef.current) {
        URL.revokeObjectURL(proofObjRef.current);
      }
    };
  }, []);

  const syncProviderDrafts = (prov: ApiProviderPublicConfig) => {
    setProviderInfo(prov);
    setProviderEnabledDraft(prov.enabled);
    setProviderTimeoutDraft(prov.timeoutMs || 8000);
    setProviderRateLimitDraft(prov.rateLimitPerMinute || 30);
    setProviderCacheTtlDraft(
      typeof prov.cacheTtlSeconds === 'number' ? prov.cacheTtlSeconds : 300
    );
  };

  const loadOverview = useCallback(async () => {
    setLoadingOverview(true);
    setError(null);
    try {
      const res = await fetch(apiUrl('/api/admin/overview'), {
        credentials: 'include',
        headers: getAuthHeaders(authToken),
      });
      const parsed = await readJsonSafe<AdminOverviewData & { error?: string }>(res);
      if (!parsed.ok || !parsed.data?.stats) {
        setError(parsed.error || 'تعذّر تحميل بيانات لوحة التحكم.');
        return;
      }
      setOverview(parsed.data);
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
      if (parsed.data.apiProvider) syncProviderDrafts(parsed.data.apiProvider);
      const drafts: Record<string, string> = {};
      for (const p of parsed.data.packages) drafts[p.id] = String(p.priceDzd);
      setPkgPriceDrafts(drafts);
    } catch {
      setError('تعذّر الاتصال بخادم الإدارة.');
    } finally {
      setLoadingOverview(false);
    }
  }, [authToken]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  // Lazy load per-section endpoints cleanly on tab switch
  useEffect(() => {
    const hdrs = getAuthHeaders(authToken);
    if (activeSection === 'users' && hasPerm('users')) {
      setLoadingUsers(true);
      fetch(apiUrl('/api/admin/users'), { credentials: 'include', headers: hdrs })
        .then((r) => readJsonSafe<{ users?: AdminUserSummary[] }>(r))
        .then((p) => {
          if (p.ok && p.data?.users) setUsersList(p.data.users);
        })
        .finally(() => setLoadingUsers(false));
    } else if (activeSection === 'verification' && hasPerm('verification')) {
      fetch(apiUrl('/api/admin/settings/verification'), { credentials: 'include', headers: hdrs })
        .then((r) => readJsonSafe<{ verification?: HumanVerificationSettings }>(r))
        .then((p) => {
          if (p.ok && p.data?.verification) setVerifSettings(p.data.verification);
        });
    } else if (activeSection === 'gallery' && hasPerm('gallery')) {
      fetch(apiUrl('/api/admin/cms/gallery'), { credentials: 'include', headers: hdrs })
        .then((r) => readJsonSafe<{ gallery?: GalleryMediaItem[] }>(r))
        .then((p) => {
          if (p.ok && p.data?.gallery) setGalleryItems(p.data.gallery);
        });
    } else if (activeSection === 'faqs' && hasPerm('faqs')) {
      fetch(apiUrl('/api/admin/cms/faqs'), { credentials: 'include', headers: hdrs })
        .then((r) => readJsonSafe<{ faqs?: CmsFaqItem[] }>(r))
        .then((p) => {
          if (p.ok && p.data?.faqs) setFaqItems(p.data.faqs);
        });
    } else if (activeSection === 'content' && hasPerm('content')) {
      fetch(apiUrl('/api/admin/cms/content'), { credentials: 'include', headers: hdrs })
        .then((r) => readJsonSafe<{ websiteContent?: WebsiteContentConfig }>(r))
        .then((p) => {
          if (p.ok && p.data?.websiteContent) setWebsiteContent(p.data.websiteContent);
        });
    } else if (activeSection === 'logs' && hasPerm('logs')) {
      fetch(apiUrl('/api/admin/logs'), { credentials: 'include', headers: hdrs })
        .then((r) => readJsonSafe<{ logs?: AdminAuditLog[] }>(r))
        .then((p) => {
          if (p.ok && p.data?.logs) setAuditLogs(p.data.logs);
        });
    } else if (activeSection === 'security' && hasPerm('security')) {
      setLoadingSecurity(true);
      fetch(apiUrl('/api/admin/security/overview'), { credentials: 'include', headers: hdrs })
        .then((r) =>
          readJsonSafe<{ overview?: SecurityCenterOverview; security?: SecuritySettings }>(r)
        )
        .then((p) => {
          if (p.ok && p.data) {
            if (p.data.overview) setSecurityOverview(p.data.overview);
            if (p.data.security) setSecuritySettings(p.data.security);
          }
        })
        .finally(() => setLoadingSecurity(false));
    } else if (activeSection === 'settings' && hasPerm('settings')) {
      fetch(apiUrl('/api/admin/settings/system'), { credentials: 'include', headers: hdrs })
        .then((r) => readJsonSafe<{ system?: SystemSettings }>(r))
        .then((p) => {
          if (p.ok && p.data?.system) setSystemSettings(p.data.system);
        });
    }
  }, [activeSection, authToken, hasPerm]);

  const showNotice = (msg: string) => {
    setError(null);
    setNotice(msg);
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
    if (
      publicConfig?.humanVerificationEnabled !== false &&
      !(testCaptcha.turnstileToken || testCaptcha.challengeProof)
    ) {
      setError('يرجى إكمال التحقق البشري (Cloudflare Turnstile) أولاً.');
      return;
    }
    setUidCheckLoading(true);
    setError(null);
    setUidCheckProfile(null);
    try {
      const res = await fetch(apiUrl('/api/freefire/check-account'), {
        method: 'POST',
        credentials: 'include',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          uid: testUid.trim(),
          region: testRegion,
          ...testCaptcha,
        }),
      });
      const parsed = await readJsonSafe<{
        profile?: FreeFireAccountProfile;
        error?: string;
      }>(res);
      setTestCaptcha({});
      setTestCaptchaRefresh((n) => n + 1);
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

  const handlePreviewProof = async (proofUrl: string) => {
    setError(null);
    try {
      const res = await fetch(apiUrl(proofUrl), {
        credentials: 'include',
        headers: getAuthHeaders(authToken),
      });
      if (!res.ok) {
        setError('تعذّر تحميل صورة إثبات الدفع.');
        return;
      }
      const blob = await res.blob();
      if (proofObjRef.current) URL.revokeObjectURL(proofObjRef.current);
      const objUrl = URL.createObjectURL(blob);
      proofObjRef.current = objUrl;
      setPreviewProofSrc(objUrl);
    } catch {
      setError('تعذّر تحميل الإثبات.');
    }
  };

  const handleUpdateOrderStatus = async (order: TopUpOrder, status: OrderStatus) => {
    setSavingFlag(true);
    setError(null);
    try {
      const res = await fetch(
        apiUrl(`/api/admin/orders/${encodeURIComponent(order.id)}`),
        {
          method: 'PATCH',
          headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
          credentials: 'include',
          body: JSON.stringify({
            status,
            adminNote: orderNoteMap[order.id]?.trim() || undefined,
          }),
        }
      );
      const parsed = await readJsonSafe<{ error?: string }>(res);
      if (!parsed.ok) {
        setError(parsed.error || 'تعذّر تحديث الطلب.');
        return;
      }
      showNotice(`Order ${order.orderCode} updated to ${status}.`);
      await loadOverview();
    } finally {
      setSavingFlag(false);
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
      await loadOverview();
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

  const handleSavePackagePrice = async (pkgId: string, active?: boolean) => {
    const priceDzd = Number(pkgPriceDrafts[pkgId]);
    setSavingFlag(true);
    try {
      const payload: Record<string, unknown> = {};
      if (Number.isFinite(priceDzd) && priceDzd >= 10) payload.priceDzd = priceDzd;
      if (active !== undefined) payload.active = active;
      const res = await fetch(
        apiUrl(`/api/admin/packages/${encodeURIComponent(pkgId)}`),
        {
          method: 'PATCH',
          headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
          credentials: 'include',
          body: JSON.stringify(payload),
        }
      );
      const parsed = await readJsonSafe<{ error?: string }>(res);
      if (!parsed.ok) {
        setError(parsed.error || 'تعذّر تحديث الباقة.');
        return;
      }
      onCatalogUpdated();
      showNotice(`Package ${pkgId} saved.`);
      await loadOverview();
    } finally {
      setSavingFlag(false);
    }
  };

  const handleCreatePackage = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingFlag(true);
    try {
      const res = await fetch(apiUrl('/api/admin/packages'), {
        method: 'POST',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          id: newPkgId.trim(),
          name: newPkgName.trim(),
          category: newPkgCategory,
          diamonds: Number(newPkgDiamonds),
          bonusDiamonds: Number(newPkgBonus || 0),
          priceDzd: Number(newPkgPrice),
          active: true,
        }),
      });
      const parsed = await readJsonSafe<{ error?: string }>(res);
      if (!parsed.ok) {
        setError(parsed.error || 'تعذّر إضافة الباقة.');
        return;
      }
      setNewPkgId('');
      setNewPkgName('');
      setNewPkgDiamonds('');
      setNewPkgPrice('');
      onCatalogUpdated();
      showNotice('New diamond pack created.');
      await loadOverview();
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
      await loadOverview();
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

  const handleSaveProvider = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSavingFlag(true);
    setError(null);
    try {
      const payload = {
        enabled: providerEnabledDraft,
        timeoutMs: providerTimeoutDraft,
        rateLimitPerMinute: providerRateLimitDraft,
        cacheTtlSeconds: providerCacheTtlDraft,
      };
      const res = await fetch(apiUrl('/api/admin/provider'), {
        method: 'PUT',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const parsed = await readJsonSafe<{
        provider?: ApiProviderPublicConfig;
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data?.provider) {
        setError(parsed.error || 'تعذّر تحديث إعدادات مزود NFTOKEN API.');
        return;
      }
      syncProviderDrafts(parsed.data.provider);
      setProviderDiagResult(null);
      setProviderTestMsg(null);
      onCatalogUpdated();
      showNotice('تم حفظ إعدادات مزود NFTOKEN API بنجاح.');
    } finally {
      setSavingFlag(false);
    }
  };

  const handleTestProvider = async () => {
    setTestingProvider(true);
    setProviderTestMsg(null);
    setError(null);
    try {
      const res = await fetch(apiUrl('/api/admin/provider/test'), {
        method: 'POST',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          enabled: providerEnabledDraft,
          timeoutMs: providerTimeoutDraft,
        }),
      });
      const parsed = await readJsonSafe<{
        provider?: ApiProviderPublicConfig;
        test?: ProviderDiagnosticsResult;
        error?: string;
      }>(res);
      if (parsed.data?.provider) {
        syncProviderDrafts(parsed.data.provider);
      }
      if (parsed.data?.test) {
        setProviderDiagResult(parsed.data.test);
        setProviderTestMsg(
          `${parsed.data.test.statusLabel} · HTTP ${parsed.data.test.httpStatus} · ${parsed.data.test.contentType} · ${parsed.data.test.latencyMs}ms`
        );
        await loadOverview();
      } else if (!parsed.ok) {
        setError(parsed.error || 'فشل اختبار الاتصال بمزود NFTOKEN API.');
      }
    } finally {
      setTestingProvider(false);
    }
  };

  const handleResetProvider = async () => {
    setResettingProvider(true);
    setConfirmResetProvider(false);
    setError(null);
    try {
      const res = await fetch(apiUrl('/api/admin/provider/reset'), {
        method: 'POST',
        headers: getAuthHeaders(authToken),
        credentials: 'include',
      });
      const parsed = await readJsonSafe<{
        provider?: ApiProviderPublicConfig;
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data?.provider) {
        setError(parsed.error || 'تعذّر إعادة تعيين إعدادات مزود NFTOKEN API.');
        return;
      }
      syncProviderDrafts(parsed.data.provider);
      setProviderDiagResult(null);
      setProviderTestMsg(null);
      setProviderTestAccountResult(null);
      setProviderTestAccountError(null);
      setProviderTestAccountMeta(null);
      onCatalogUpdated();
      await loadOverview();
      showNotice('تمت إعادة تعيين إعدادات NFTOKEN API إلى القيم الافتراضية.');
    } finally {
      setResettingProvider(false);
    }
  };

  const handleProviderTestAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUid = providerTestUid.trim();
    if (!/^\d{6,12}$/.test(cleanUid)) {
      setProviderTestAccountError('أدخل معرف Free Fire UID صحيح (6 إلى 12 رقماً).');
      return;
    }
    setProviderTestAccountLoading(true);
    setProviderTestAccountResult(null);
    setProviderTestAccountError(null);
    setProviderTestAccountMeta(null);
    setProviderTestBannerErr(false);
    try {
      const res = await fetch(apiUrl('/api/admin/provider/test-account'), {
        method: 'POST',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          uid: cleanUid,
          region: providerTestRegion,
          timeoutMs: providerTimeoutDraft,
        }),
      });
      const parsed = await readJsonSafe<{
        ok?: boolean;
        profile?: FreeFireAccountProfile;
        httpStatus?: number;
        contentType?: string;
        latencyMs?: number;
        error?: string;
      }>(res);
      setProviderTestAccountMeta({
        httpStatus: parsed.data?.httpStatus ?? res.status,
        contentType: parsed.data?.contentType ?? 'unknown',
        latencyMs: parsed.data?.latencyMs ?? 0,
      });
      if (!parsed.ok || !parsed.data?.profile) {
        setProviderTestAccountError(
          parsed.data?.error || parsed.error || 'فشل فحص الحساب التجريبي عبر NFTOKEN API.'
        );
        await loadOverview();
        return;
      }
      setProviderTestAccountResult(parsed.data.profile);
      await loadOverview();
    } finally {
      setProviderTestAccountLoading(false);
    }
  };

  const handleSaveJsonSetting = async (
    endpoint: string,
    payload: unknown,
    successMsg: string
  ) => {
    setSavingFlag(true);
    setError(null);
    try {
      const res = await fetch(apiUrl(endpoint), {
        method: 'PUT',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const parsed = await readJsonSafe<{ error?: string }>(res);
      if (!parsed.ok) {
        setError(parsed.error || 'تعذّر الحفظ.');
        return;
      }
      onCatalogUpdated();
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
            credentials: 'include',
            headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
            body: JSON.stringify({ ip }),
          })
        : await fetch(apiUrl(`/api/admin/security/ip-block/${encodeURIComponent(ip)}`), {
            method: 'DELETE',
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
        credentials: 'include',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ enabled }),
      });
      const parsed = await readJsonSafe<{ system?: SystemSettings; error?: string }>(res);
      if (!parsed.ok) {
        setError(parsed.error || 'تعذّر تبديل وضع الصيانة.');
        return;
      }
      if (parsed.data?.system) setSystemSettings(parsed.data.system);
      await refreshSecurityCenter();
      showNotice(enabled ? 'Emergency Maintenance Mode ACTIVATED.' : 'Maintenance Mode deactivated.');
    } finally {
      setSavingFlag(false);
    }
  };

  const stats = overview?.stats;
  const activeNavMeta =
    SIDEBAR_ITEMS.find((s) => s.id === activeSection) || SIDEBAR_ITEMS[0];

  return (
    <div
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className="min-h-screen bg-[#090D12] text-[#F8FAFC] flex"
    >
      {/* Desktop Sidebar (260px) */}
      <aside className="hidden lg:flex lg:w-[260px] lg:flex-col lg:shrink-0 border-r border-white/10 bg-[#06090D]">
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
          <BrandLogo size="sm" showWordmark />
          <span className="text-[10px] font-mono-tabular uppercase text-[#18B982]">
            {currentUser.adminRole?.replace('_', ' ') || 'ADMIN'}
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {visibleSections.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveSection(item.id);
                  setNotice(null);
                  setError(null);
                }}
                className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#18B982] text-[#06090D] font-bold'
                    : 'text-[#94A3B8] hover:bg-[#111820] hover:text-[#F8FAFC]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label[lang]}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10 space-y-2">
          <button
            type="button"
            onClick={onBackToSite}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#111820] py-2 text-xs text-[#F8FAFC] hover:border-[#22D3EE] cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Public Site</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-red-400/30 py-2 text-xs text-red-300 hover:bg-red-500/10 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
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
          <aside className="relative z-10 w-72 max-w-[85vw] bg-[#06090D] border-r border-white/10 flex flex-col h-full">
            <div className="px-4 py-4 border-b border-white/10 flex items-center justify-between">
              <BrandLogo size="sm" showWordmark />
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="p-1.5 text-[#94A3B8]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {visibleSections.map((item) => {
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
                    className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-xs font-medium cursor-pointer ${
                      active
                        ? 'bg-[#18B982] text-[#06090D] font-bold'
                        : 'text-[#94A3B8] hover:bg-[#111820]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label[lang]}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-white/10 flex gap-2">
              <button
                type="button"
                onClick={onBackToSite}
                className="flex-1 rounded-xl border border-white/15 py-2 text-xs text-[#F8FAFC]"
              >
                Public Site
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="rounded-xl border border-red-400/30 px-3 py-2 text-xs text-red-300"
              >
                Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 border-b border-white/10 bg-[#090D12]/95 backdrop-blur-md px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open admin menu"
              className="lg:hidden rounded-lg border border-white/15 bg-[#111820] p-2 text-[#F8FAFC]"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <div className="text-[11px] font-mono-tabular text-[#94A3B8]">
                KRYPTON FF ADMIN / {activeNavMeta.label[lang].toUpperCase()}
              </div>
              <h1 className="font-display text-base sm:text-lg font-bold text-[#F8FAFC]">
                {activeNavMeta.label[lang]}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#06090D] p-0.5">
              {(['en', 'ar', 'fr'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  className={`rounded px-2 py-1 text-[10px] font-bold uppercase cursor-pointer ${
                    lang === code
                      ? 'bg-[#18B982] text-[#06090D]'
                      : 'text-[#94A3B8]'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void loadOverview()}
              disabled={loadingOverview}
              className="rounded-lg border border-white/15 bg-[#111820] px-3 py-1.5 text-xs text-[#F8FAFC] hover:border-[#22D3EE] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingOverview ? 'animate-spin' : ''}`}
              />
              <span>Refresh</span>
            </button>

            <div className="hidden sm:block text-right text-[11px] font-mono-tabular">
              <div className="text-[#F8FAFC]">{currentUser.email}</div>
              <div className="text-[#18B982]">
                {currentUser.adminRole?.replace('_', ' ')}
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 space-y-6 max-w-[1440px] w-full mx-auto">
          {error && (
            <div className="rounded-xl border border-red-400/35 bg-red-500/10 px-4 py-3 text-xs text-red-200 flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {notice && (
            <div className="rounded-xl border border-[#18B982]/35 bg-[#18B982]/10 px-4 py-3 text-xs text-[#18B982] flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {/* 1. OVERVIEW */}
          {activeSection === 'overview' && overview && stats && (
            <div className="space-y-6">
              {/* KPI Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {[
                  { label: 'Total Users', value: stats.totalUsers, tone: 'text-[#F8FAFC]' },
                  { label: 'Active Users', value: stats.activeUsers, tone: 'text-[#18B982]' },
                  { label: 'New Users (24h)', value: stats.newRegistrations24h, tone: 'text-[#22D3EE]' },
                  { label: 'New Users (7d)', value: stats.newRegistrations7d, tone: 'text-[#22D3EE]' },
                  { label: 'Total Revenue', value: `${stats.totalRevenueDzd.toLocaleString()} DZD`, tone: 'text-[#18B982]' },
                  { label: 'Total Orders', value: stats.totalOrders, tone: 'text-[#F8FAFC]' },
                  { label: 'Pending Orders', value: stats.pendingOrders, tone: 'text-amber-300' },
                  { label: 'Completed Orders', value: stats.completedOrders, tone: 'text-[#18B982]' },
                  { label: 'Rejected Orders', value: stats.rejectedOrders, tone: 'text-red-300' },
                  { label: 'UID Checks Total', value: stats.totalAccountChecks, tone: 'text-[#F8FAFC]' },
                  { label: 'UID Checks OK', value: stats.successfulAccountChecks, tone: 'text-[#18B982]' },
                  { label: 'UID Checks Failed', value: stats.failedAccountChecks, tone: 'text-red-300' },
                  { label: 'AI Requests', value: stats.aiRequestsTotal, tone: 'text-[#9333EA]' },
                  { label: 'Open Complaints', value: stats.openComplaints, tone: 'text-amber-300' },
                  {
                    label: 'FF API Provider',
                    value: stats.providerAvailable ? 'ONLINE' : 'OFFLINE',
                    tone: stats.providerAvailable ? 'text-[#18B982]' : 'text-red-300',
                  },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className="rounded-xl border border-white/10 bg-[#0B1117] p-3.5"
                  >
                    <div className="text-[11px] text-[#94A3B8]">{kpi.label}</div>
                    <div
                      className={`mt-1 text-lg font-bold font-mono-tabular ${kpi.tone}`}
                    >
                      {kpi.value}
                    </div>
                  </div>
                ))}
              </div>

              {/* System Health Strip */}
              <div className="rounded-xl border border-white/10 bg-[#0B1117] p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8] mb-3 flex items-center gap-2">
                  <Activity className="h-3.5 w-3.5 text-[#18B982]" />
                  <span>System Health Indicators</span>
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs font-mono-tabular">
                  {Object.entries(overview.systemHealth).map(([k, v]) => (
                    <div
                      key={k}
                      className="rounded-lg border border-white/10 bg-[#06090D] px-3 py-2 flex items-center justify-between"
                    >
                      <span className="text-[#94A3B8] truncate">{k}</span>
                      <span
                        className={
                          v === 'healthy' || v === 'active' || v === 'configured'
                            ? 'text-[#18B982] font-bold'
                            : v === 'error'
                            ? 'text-red-300 font-bold'
                            : 'text-amber-300'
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

              {/* Recent Registrations, Orders & Audit Logs */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="rounded-xl border border-white/10 bg-[#0B1117] p-4 space-y-3">
                  <h3 className="text-xs font-bold text-[#F8FAFC]">
                    Recent Registrations
                  </h3>
                  <div className="space-y-2 text-xs">
                    {overview.recentUsers.slice(0, 6).map((u) => (
                      <div
                        key={u.id}
                        className="flex items-center justify-between border-b border-white/5 pb-2"
                      >
                        <div className="truncate">
                          <div className="font-semibold text-[#F8FAFC] truncate">
                            {u.fullName || u.username}
                          </div>
                          <div className="text-[11px] text-[#94A3B8] truncate">
                            {u.email}
                          </div>
                        </div>
                        <span className="font-mono-tabular text-[11px] text-[#18B982]">
                          {u.createdAt.slice(0, 10)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#0B1117] p-4 space-y-3">
                  <h3 className="text-xs font-bold text-[#F8FAFC]">
                    Recent Top-Up Orders
                  </h3>
                  <div className="space-y-2 text-xs">
                    {overview.orders.slice(0, 6).map((ord) => (
                      <div
                        key={ord.id}
                        className="flex items-center justify-between border-b border-white/5 pb-2"
                      >
                        <div>
                          <div className="font-mono-tabular font-semibold text-[#F8FAFC]">
                            {ord.orderCode} · {ord.amountDzd} DZD
                          </div>
                          <div className="text-[11px] text-[#94A3B8]">
                            UID {ord.playerUid}
                          </div>
                        </div>
                        <span
                          className={`font-mono-tabular text-[11px] ${
                            ord.status === 'completed'
                              ? 'text-[#18B982]'
                              : ord.status === 'rejected'
                              ? 'text-red-300'
                              : 'text-amber-300'
                          }`}
                        >
                          {ord.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#0B1117] p-4 space-y-3">
                  <h3 className="text-xs font-bold text-[#F8FAFC]">
                    Recent Admin Audit Logs
                  </h3>
                  <div className="space-y-2 text-xs">
                    {overview.recentAuditLogs.slice(0, 6).map((log) => (
                      <div
                        key={log.id}
                        className="border-b border-white/5 pb-2"
                      >
                        <div className="font-mono-tabular text-[#22D3EE]">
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
                <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search by email, name, phone, or UID..."
                    className="flex-1 min-w-[200px] max-w-md rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-2 text-xs text-[#F8FAFC]"
                  />
                  <select
                    value={userStatusFilter}
                    onChange={(e) =>
                      setUserStatusFilter(e.target.value as 'all' | 'active' | 'suspended')
                    }
                    className="rounded-xl border border-white/15 bg-[#06090D] px-3 py-2 text-xs text-[#F8FAFC]"
                  >
                    <option value="all">All Statuses</option>
                    <option value="active">Active</option>
                    <option value="suspended">Suspended</option>
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void handleExportDownload(
                        '/api/admin/export/users?format=csv',
                        'krypton-users.csv'
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#18B982]/40 bg-[#06090D] px-3 py-2 text-xs font-semibold text-[#18B982] hover:bg-[#18B982]/10 cursor-pointer"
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
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#06090D] px-3 py-2 text-xs font-semibold text-[#F8FAFC] hover:border-[#22D3EE] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export JSON</span>
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#0B1117] overflow-hidden">
                {loadingUsers ? (
                  <div className="p-8 text-center text-xs text-[#94A3B8]">
                    <Loader2 className="h-4 w-4 animate-spin inline mr-2 text-[#18B982]" />
                    Loading registered users...
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-white/10 bg-[#06090D] text-[#94A3B8]">
                        <tr>
                          <th className="px-4 py-3">User</th>
                          <th className="px-4 py-3">Verified / Role</th>
                          <th className="px-4 py-3">Orders & Spend</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/10">
                        {usersList
                          .filter((u) => {
                            if (
                              userStatusFilter !== 'all' &&
                              u.status !== userStatusFilter
                            ) {
                              return false;
                            }
                            if (!userSearch.trim()) return true;
                            const q = userSearch.trim().toLowerCase();
                            return (
                              u.email.toLowerCase().includes(q) ||
                              (u.fullName || u.username).toLowerCase().includes(q) ||
                              u.phone.includes(q) ||
                              (u.favoriteUid || '').includes(q)
                            );
                          })
                          .map((u) => (
                            <tr key={u.id} className="hover:bg-white/[0.02]">
                              <td className="px-4 py-3">
                                <div className="font-semibold text-[#F8FAFC]">
                                  {u.fullName || u.username}
                                </div>
                                <div className="text-[11px] text-[#94A3B8] font-mono-tabular">
                                  {u.email} · {u.phone}
                                </div>
                              </td>
                              <td className="px-4 py-3 font-mono-tabular text-[11px]">
                                <div
                                  className={
                                    u.emailVerified ? 'text-[#18B982]' : 'text-amber-300'
                                  }
                                >
                                  {u.emailVerified ? 'Verified' : 'Unverified'} ({u.authProvider})
                                </div>
                                <div className="text-[#94A3B8]">
                                  {u.adminRole ? u.adminRole : 'player'}
                                </div>
                              </td>
                              <td className="px-4 py-3 font-mono-tabular">
                                <div>{u.ordersCount} orders</div>
                                <div className="text-[#18B982]">
                                  {u.totalSpentDzd.toLocaleString()} DZD
                                </div>
                              </td>
                              <td className="px-4 py-3 font-mono-tabular">
                                <span
                                  className={
                                    u.status === 'active'
                                      ? 'text-[#18B982]'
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
                                    className="rounded-lg border border-[#22D3EE]/35 px-2.5 py-1 text-[11px] text-[#22D3EE] hover:bg-[#22D3EE]/10 cursor-pointer inline-flex items-center gap-1"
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
                                          : 'border-[#18B982]/35 text-[#18B982]'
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
                )}
              </div>

              {(loadingUserDetail || userDetail) && (
                <div
                  onClick={() => setUserDetail(null)}
                  className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
                >
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl border border-white/15 bg-[#090D12] p-5 space-y-4 text-xs"
                  >
                    <div className="flex items-center justify-between border-b border-white/10 pb-3">
                      <h4 className="font-display text-sm font-bold text-[#F8FAFC]">
                        User Account Activity & Details
                      </h4>
                      <button
                        type="button"
                        onClick={() => setUserDetail(null)}
                        className="text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    {loadingUserDetail ? (
                      <div className="py-8 text-center text-[#94A3B8]">
                        <Loader2 className="h-4 w-4 animate-spin inline mr-2 text-[#18B982]" />
                        Loading user history...
                      </div>
                    ) : userDetail ? (
                      <div className="space-y-4">
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 rounded-xl border border-white/10 bg-[#0B1117] p-3.5 font-mono-tabular">
                          <div>
                            <div className="text-[#94A3B8]">Name</div>
                            <div className="font-bold text-[#F8FAFC]">
                              {userDetail.user.fullName || userDetail.user.username}
                            </div>
                          </div>
                          <div>
                            <div className="text-[#94A3B8]">Email</div>
                            <div className="text-[#22D3EE] truncate">
                              {userDetail.user.email}
                            </div>
                          </div>
                          <div>
                            <div className="text-[#94A3B8]">Phone / UID</div>
                            <div>
                              {userDetail.user.phone} ·{' '}
                              {userDetail.user.favoriteUid || '-'}
                            </div>
                          </div>
                          <div>
                            <div className="text-[#94A3B8]">Status</div>
                            <div
                              className={
                                userDetail.user.status === 'active'
                                  ? 'text-[#18B982]'
                                  : 'text-red-300'
                              }
                            >
                              {userDetail.user.status}
                            </div>
                          </div>
                          <div>
                            <div className="text-[#94A3B8]">Total Spent</div>
                            <div className="text-[#18B982] font-bold">
                              {userDetail.user.totalSpentDzd.toLocaleString()} DZD
                            </div>
                          </div>
                          <div>
                            <div className="text-[#94A3B8]">Last Login</div>
                            <div>
                              {userDetail.user.lastLoginAt
                                ? userDetail.user.lastLoginAt
                                    .slice(0, 16)
                                    .replace('T', ' ')
                                : 'Never'}
                            </div>
                          </div>
                        </div>

                        <div className="space-y-2">
                          <h5 className="font-bold text-[#F8FAFC]">
                            Orders ({userDetail.orders.length})
                          </h5>
                          {userDetail.orders.length === 0 ? (
                            <p className="text-[#94A3B8]">No top-up orders recorded.</p>
                          ) : (
                            <div className="space-y-1.5 max-h-36 overflow-y-auto">
                              {userDetail.orders.map((o) => (
                                <div
                                  key={o.id}
                                  className="flex justify-between rounded-lg border border-white/10 bg-[#0B1117] px-3 py-2 font-mono-tabular"
                                >
                                  <span>
                                    {o.orderCode} · UID {o.playerUid} · {o.packageName}
                                  </span>
                                  <span className="text-[#18B982]">
                                    {o.amountDzd} DZD ({o.status})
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
                                  className="flex justify-between rounded-lg border border-white/10 bg-[#0B1117] px-3 py-2 font-mono-tabular"
                                >
                                  <span>
                                    {l.uid} ({l.region}) · {l.nickname}
                                  </span>
                                  <span
                                    className={
                                      l.success === false
                                        ? 'text-red-300'
                                        : 'text-[#18B982]'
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
                                  className="flex justify-between rounded-lg border border-white/10 bg-[#0B1117] px-3 py-2"
                                >
                                  <span>
                                    {cmp.complaintCode} · {cmp.title}
                                  </span>
                                  <span className="text-[#22D3EE] font-mono-tabular">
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
                  <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#090D12] p-5 space-y-4">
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
                        className="rounded-xl border border-white/15 px-4 py-2 text-xs text-[#94A3B8]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={savingFlag}
                        onClick={() => void handleToggleUserStatus(confirmUserToggle)}
                        className="rounded-xl bg-[#18B982] px-4 py-2 text-xs font-bold text-[#06090D]"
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
                className="rounded-xl border border-white/10 bg-[#0B1117] p-5 space-y-4"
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
                    className="rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-2.5 text-sm font-mono-tabular text-[#F8FAFC]"
                  />
                  <select
                    value={testRegion}
                    onChange={(e) => setTestRegion(e.target.value as CheckerRegion)}
                    className="rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-2.5 text-sm text-[#F8FAFC]"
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
                    className="rounded-xl bg-[#18B982] py-2.5 px-4 text-sm font-bold text-[#06090D] cursor-pointer"
                  >
                    {uidCheckLoading ? 'Checking...' : 'Run UID Check'}
                  </button>
                </div>
                {publicConfig?.humanVerificationEnabled !== false && (
                  <TurnstileWidget
                    config={publicConfig}
                    refreshSignal={testCaptchaRefresh}
                    action="uid_check"
                    onChange={setTestCaptcha}
                  />
                )}
                {uidCheckProfile && (
                  <div className="rounded-xl border border-[#18B982]/35 bg-[#06090D] overflow-hidden text-xs">
                    <div className="relative h-28 w-full overflow-hidden border-b border-white/10 bg-[#0B1117]">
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
                      <div className="absolute inset-0 bg-gradient-to-t from-[#06090D] via-transparent to-transparent" />
                      <div className="absolute bottom-2 left-3 font-display text-base font-bold text-[#F8FAFC]">
                        {uidCheckProfile.nickname} ({uidCheckProfile.accountRegion || uidCheckProfile.region})
                      </div>
                    </div>
                    <div className="p-3.5 grid grid-cols-2 sm:grid-cols-3 gap-3 font-mono-tabular">
                      <div>
                        <span className="text-[#94A3B8] block">Level:</span>
                        <strong className="text-[#18B982]">
                          {typeof uidCheckProfile.level === 'number' && uidCheckProfile.level > 0
                            ? `Lv. ${uidCheckProfile.level}`
                            : 'غير متاح'}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[#94A3B8] block">Likes:</span>
                        <strong className="text-[#22D3EE]">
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
                              ? 'text-[#18B982]'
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

              <div className="rounded-xl border border-white/10 bg-[#0B1117] p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-xs font-bold text-[#F8FAFC]">
                    Recent UID Check History ({overview?.recentChecks.length || 0})
                  </h3>
                  <select
                    value={uidLogFilter}
                    onChange={(e) =>
                      setUidLogFilter(e.target.value as 'all' | 'success' | 'failed')
                    }
                    className="rounded-lg border border-white/15 bg-[#06090D] px-2.5 py-1.5 text-xs"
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
                            <td className="py-2 px-3 text-[#22D3EE]">{c.region}</td>
                            <td className="py-2 px-3">{c.nickname}</td>
                            <td className="py-2 px-3">
                              <span
                                className={
                                  c.success === false ? 'text-red-300' : 'text-[#18B982]'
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

          {/* 5. ORDERS & SUPPORT COMPLAINTS */}
          {activeSection === 'orders' && overview && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-display text-sm font-bold text-[#F8FAFC]">
                  Top-Up Orders ({overview.orders.length})
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void handleExportDownload(
                        '/api/admin/export/orders?format=csv',
                        'krypton-orders.csv'
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#18B982]/40 bg-[#06090D] px-3 py-2 text-xs font-semibold text-[#18B982] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void handleExportDownload(
                        '/api/admin/export/orders?format=json',
                        'krypton-orders.json'
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#06090D] px-3 py-2 text-xs font-semibold text-[#F8FAFC] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export JSON</span>
                  </button>
                  <select
                    value={orderStatusFilter}
                    onChange={(e) =>
                      setOrderStatusFilter(e.target.value as 'all' | OrderStatus)
                    }
                    className="rounded-xl border border-white/15 bg-[#06090D] px-3 py-2 text-xs text-[#F8FAFC]"
                  >
                    <option value="all">All Orders</option>
                    <option value="awaiting_verification">Awaiting Verification</option>
                    <option value="completed">Completed</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </div>
              </div>

              <div className="space-y-3">
                {overview.orders
                  .filter(
                    (o) => orderStatusFilter === 'all' || o.status === orderStatusFilter
                  )
                  .map((ord) => (
                    <div
                      key={ord.id}
                      className="rounded-xl border border-white/10 bg-[#0B1117] p-4 space-y-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-mono-tabular">
                          <span className="font-bold text-[#F8FAFC]">
                            {ord.orderCode}
                          </span>{' '}
                          · {ord.packageName} ({ord.totalDiamonds} Diamonds) ·{' '}
                          <span className="text-[#18B982]">{ord.amountDzd} DZD</span>
                        </div>
                        <span
                          className={`font-mono-tabular font-bold uppercase ${
                            ord.status === 'completed'
                              ? 'text-[#18B982]'
                              : ord.status === 'rejected'
                              ? 'text-red-300'
                              : 'text-amber-300'
                          }`}
                        >
                          {ord.status}
                        </span>
                      </div>
                      <div className="text-[#94A3B8] font-mono-tabular">
                        UID: {ord.playerUid} ({ord.region}) · Phone: {ord.customerPhone} ·
                        Ref: {ord.paymentReference}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {ord.proofUrl && (
                          <button
                            type="button"
                            onClick={() => void handlePreviewProof(ord.proofUrl!)}
                            className="rounded-lg border border-[#22D3EE]/40 px-3 py-1.5 text-[#22D3EE] inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>View Proof</span>
                          </button>
                        )}
                        <input
                          type="text"
                          value={orderNoteMap[ord.id] ?? ord.adminNote ?? ''}
                          onChange={(e) =>
                            setOrderNoteMap((prev) => ({
                              ...prev,
                              [ord.id]: e.target.value,
                            }))
                          }
                          placeholder="Optional admin note..."
                          className="flex-1 min-w-[180px] rounded-lg border border-white/15 bg-[#06090D] px-3 py-1.5 text-xs text-[#F8FAFC]"
                        />
                        {ord.status !== 'completed' && (
                          <button
                            type="button"
                            disabled={savingFlag}
                            onClick={() => void handleUpdateOrderStatus(ord, 'completed')}
                            className="rounded-lg bg-[#18B982] px-3 py-1.5 font-bold text-[#06090D] cursor-pointer"
                          >
                            Approve
                          </button>
                        )}
                        {ord.status === 'awaiting_verification' && (
                          <button
                            type="button"
                            disabled={savingFlag}
                            onClick={() => void handleUpdateOrderStatus(ord, 'rejected')}
                            className="rounded-lg border border-red-400/40 px-3 py-1.5 text-red-300 cursor-pointer"
                          >
                            Reject
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
              </div>

              {/* Support Complaints */}
              <div className="pt-4 border-t border-white/10 space-y-3">
                <h3 className="font-display text-sm font-bold text-[#F8FAFC]">
                  Player Complaints Desk ({overview.complaints.length})
                </h3>
                {overview.complaints.map((cmp) => (
                  <div
                    key={cmp.id}
                    className="rounded-xl border border-white/10 bg-[#0B1117] p-4 space-y-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono-tabular font-bold text-[#22D3EE]">
                          {cmp.complaintCode}
                        </span>{' '}
                        · <strong className="text-[#F8FAFC]">{cmp.title}</strong> ·{' '}
                        <span className="text-[#94A3B8]">{cmp.userEmail}</span>
                      </div>
                      <select
                        value={cmp.status}
                        onChange={(e) =>
                          void handleComplaintStatus(
                            cmp.id,
                            e.target.value as ComplaintStatus
                          )
                        }
                        className="rounded-lg border border-white/15 bg-[#06090D] px-2.5 py-1 text-xs"
                      >
                        <option value="new">New</option>
                        <option value="in_progress">In Progress</option>
                        <option value="replied">Replied</option>
                        <option value="closed">Closed</option>
                      </select>
                    </div>
                    <p className="text-[#94A3B8]">{cmp.details}</p>
                    <div className="flex gap-2">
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
                        className="flex-1 rounded-lg border border-white/15 bg-[#06090D] px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        disabled={savingFlag}
                        onClick={() => void handleReplyComplaint(cmp.id)}
                        className="rounded-lg bg-[#22D3EE] px-3 py-1.5 font-bold text-[#06090D] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Send className="h-3 w-3" />
                        <span>Reply</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 6. PAYMENTS & PACKAGES */}
          {activeSection === 'payments' && overview && (
            <div className="space-y-6">
              <div className="rounded-xl border border-white/10 bg-[#0B1117] p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs text-[#94A3B8]">
                    Configured Flexy Ooredoo Merchant Number (Server Env)
                  </div>
                  <div className="text-lg font-mono-tabular font-bold text-[#18B982]">
                    {publicConfig?.flexyOoredooNumber || 'Not configured in FLEXY_OOREDOO_NUMBER'}
                  </div>
                </div>
                <Package className="h-6 w-6 text-[#22D3EE]" />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {overview.packages.map((pkg) => (
                  <div
                    key={pkg.id}
                    className="rounded-xl border border-white/10 bg-[#0B1117] p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-bold text-[#F8FAFC]">{pkg.name}</div>
                      <div className="text-[#94A3B8] font-mono-tabular">
                        {pkg.id} · {pkg.diamonds + pkg.bonusDiamonds} Diamonds ·{' '}
                        {pkg.active ? 'Active' : 'Hidden'}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        value={pkgPriceDrafts[pkg.id] ?? String(pkg.priceDzd)}
                        onChange={(e) =>
                          setPkgPriceDrafts((prev) => ({
                            ...prev,
                            [pkg.id]: e.target.value,
                          }))
                        }
                        className="w-24 rounded-lg border border-white/15 bg-[#06090D] px-2.5 py-1.5 font-mono-tabular"
                      />
                      <button
                        type="button"
                        onClick={() => void handleSavePackagePrice(pkg.id)}
                        className="rounded-lg bg-[#18B982] px-3 py-1.5 font-bold text-[#06090D] cursor-pointer"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSavePackagePrice(pkg.id, !pkg.active)}
                        className="rounded-lg border border-white/15 px-2.5 py-1.5 text-[#94A3B8] cursor-pointer"
                      >
                        {pkg.active ? 'Hide' : 'Show'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <form
                onSubmit={handleCreatePackage}
                className="rounded-xl border border-white/10 bg-[#0B1117] p-5 space-y-3 text-xs"
              >
                <h4 className="font-bold text-[#F8FAFC]">Add New Diamond Package</h4>
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
                  <input
                    required
                    value={newPkgId}
                    onChange={(e) => setNewPkgId(e.target.value)}
                    placeholder="id (e.g. ff-999)"
                    className="rounded-lg border border-white/15 bg-[#06090D] px-3 py-2"
                  />
                  <input
                    required
                    value={newPkgName}
                    onChange={(e) => setNewPkgName(e.target.value)}
                    placeholder="Pack Name"
                    className="rounded-lg border border-white/15 bg-[#06090D] px-3 py-2"
                  />
                  <select
                    value={newPkgCategory}
                    onChange={(e) =>
                      setNewPkgCategory(
                        e.target.value as 'diamonds' | 'membership' | 'pass'
                      )
                    }
                    className="rounded-lg border border-white/15 bg-[#06090D] px-3 py-2"
                  >
                    <option value="diamonds">Diamonds</option>
                    <option value="membership">Membership</option>
                    <option value="pass">Pass</option>
                  </select>
                  <input
                    required
                    type="number"
                    value={newPkgDiamonds}
                    onChange={(e) => setNewPkgDiamonds(e.target.value)}
                    placeholder="Diamonds"
                    className="rounded-lg border border-white/15 bg-[#06090D] px-3 py-2"
                  />
                  <input
                    type="number"
                    value={newPkgBonus}
                    onChange={(e) => setNewPkgBonus(e.target.value)}
                    placeholder="Bonus"
                    className="rounded-lg border border-white/15 bg-[#06090D] px-3 py-2"
                  />
                  <input
                    required
                    type="number"
                    value={newPkgPrice}
                    onChange={(e) => setNewPkgPrice(e.target.value)}
                    placeholder="Price DZD"
                    className="rounded-lg border border-white/15 bg-[#06090D] px-3 py-2"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingFlag}
                  className="rounded-xl bg-[#22D3EE] px-4 py-2 font-bold text-[#06090D] cursor-pointer"
                >
                  Create Package
                </button>
              </form>
            </div>
          )}

          {/* 7. AI MANAGEMENT */}
          {activeSection === 'ai' && overview && (
            <div className="space-y-6 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono-tabular">
                <div className="rounded-xl border border-white/10 bg-[#0B1117] p-4">
                  <div className="text-[#94A3B8]">KRYPTON AI Engine</div>
                  <div className="mt-1 font-bold text-[#22D3EE]">
                    {overview.aiSettings.metrics?.model || 'Krypton AI Engine (Intent + Semantic KB)'}
                  </div>
                  <div className="mt-1 text-[11px] text-[#94A3B8]">
                    Mode:{' '}
                    {aiProviderConfig.enabled && aiProviderConfig.apiKey
                      ? `Local Engine + ${aiProviderConfig.model}`
                      : '100% Local Intent & KB Engine'}
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#0B1117] p-4">
                  <div className="text-[#94A3B8]">AI Requests / Errors</div>
                  <div className="mt-1 font-bold text-[#F8FAFC]">
                    {overview.aiSettings.metrics?.requestsTotal ?? 0} req ·{' '}
                    <span className="text-red-300">
                      {overview.aiSettings.metrics?.errorsTotal ?? 0} err
                    </span>
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#0B1117] p-4">
                  <div className="text-[#94A3B8]">Avg / Last Latency</div>
                  <div className="mt-1 font-bold text-[#18B982]">
                    {overview.aiSettings.metrics?.avgLatencyMs ?? 0}ms /{' '}
                    {overview.aiSettings.metrics?.lastLatencyMs ?? '-'}ms
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#0B1117] p-4 flex flex-col justify-between gap-2">
                  <div className="text-[#94A3B8]">Health Probe</div>
                  <button
                    type="button"
                    disabled={testingAi}
                    onClick={() => void handleTestAi()}
                    className="rounded-lg bg-[#22D3EE] px-3 py-1.5 font-bold text-[#06090D] cursor-pointer disabled:opacity-60"
                  >
                    {testingAi ? 'Testing...' : 'Test KRYPTON AI'}
                  </button>
                </div>
              </div>

              {aiTestMsg && (
                <div className="rounded-xl border border-[#22D3EE]/35 bg-[#0B1117] px-4 py-2.5 font-mono-tabular text-[#22D3EE]">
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
                className="rounded-xl border border-white/10 bg-[#0B1117] p-5 space-y-4"
              >
                <div className="flex flex-wrap gap-6">
                  <label className="flex items-center gap-2.5 text-sm font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={aiEnabled}
                      onChange={(e) => setAiEnabled(e.target.checked)}
                      className="h-4 w-4 accent-[#18B982]"
                    />
                    <span>Enable KRYPTON AI Engine Assistant</span>
                  </label>
                  <label className="flex items-center gap-2.5 text-sm font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoReplyEnabled}
                      onChange={(e) => setAutoReplyEnabled(e.target.checked)}
                      className="h-4 w-4 accent-[#18B982]"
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
                      className="w-full rounded-lg border border-white/15 bg-[#06090D] px-3 py-2 font-mono-tabular"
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
                    className="w-full rounded-xl border border-white/15 bg-[#06090D] p-3 text-xs text-[#F8FAFC]"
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
                        className="h-4 w-4 accent-[#22D3EE]"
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
                        className="w-full rounded-lg border border-white/15 bg-[#06090D] px-3 py-2 font-mono-tabular"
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
                        className="w-full rounded-lg border border-white/15 bg-[#06090D] px-3 py-2 font-mono-tabular"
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
                        className="w-full rounded-lg border border-white/15 bg-[#06090D] px-3 py-2 font-mono-tabular"
                      />
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingFlag}
                  className="rounded-xl bg-[#18B982] px-4 py-2 font-bold text-[#06090D] cursor-pointer"
                >
                  Save AI Settings & Provider
                </button>
              </form>

              {/* Knowledge Base Manager Card */}
              <div className="rounded-xl border border-white/10 bg-[#0B1117] p-5 space-y-4">
                <h4 className="font-bold text-[#F8FAFC] flex items-center justify-between">
                  <span>Manual Knowledge Base Engine ({knowledgeBaseItems.length} items)</span>
                  <span className="text-[11px] text-[#18B982] font-mono-tabular">Searched first before external API</span>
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
                  className="rounded-lg border border-white/10 bg-[#06090D] p-3 space-y-3"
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
                        className="w-full rounded-lg border border-white/15 bg-[#090D12] px-3 py-2 text-xs"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[#94A3B8] mb-1">Topic Category</label>
                      <select
                        value={newKbCategory}
                        onChange={(e) => setNewKbCategory(e.target.value)}
                        className="w-full rounded-lg border border-white/15 bg-[#090D12] px-3 py-2 text-xs"
                      >
                        <option value="platform">platform (KRYPTON FF)</option>
                        <option value="payment">payment (Flexy Ooredoo)</option>
                        <option value="topup">topup (Prices & Packs)</option>
                        <option value="checker">checker (UID Checker)</option>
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
                        placeholder="flexy, ooredoo, شحن"
                        className="w-full rounded-lg border border-white/15 bg-[#090D12] px-3 py-2 text-xs"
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
                      className="w-full rounded-lg border border-white/15 bg-[#090D12] p-2.5 text-xs text-[#F8FAFC]"
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={savingFlag}
                    className="rounded-lg bg-[#22D3EE] px-3 py-1.5 font-bold text-[#06090D] cursor-pointer"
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
                    className="rounded-lg border border-[#22D3EE]/40 bg-[#090D12] p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#22D3EE]">Editing KB Item: {editingKbItem.id}</span>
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
                          className="w-full rounded-lg border border-white/15 bg-[#06090D] px-3 py-2 text-xs"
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
                          className="w-full rounded-lg border border-white/15 bg-[#06090D] px-3 py-2 text-xs"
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
                          className="w-full rounded-lg border border-white/15 bg-[#06090D] px-3 py-2 text-xs"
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
                        className="w-full rounded-lg border border-white/15 bg-[#06090D] p-2.5 text-xs text-[#F8FAFC]"
                        required
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={savingFlag}
                      className="rounded-lg bg-[#18B982] px-3 py-1.5 font-bold text-[#06090D] cursor-pointer"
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
                      className="rounded-lg border border-white/10 bg-[#06090D] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-[#18B982]/10 text-[#18B982] px-2 py-0.5 text-[10px] font-mono-tabular uppercase">
                            {item.category || 'general'}
                          </span>
                          {item.source === 'admin' && (
                            <span className="rounded bg-[#22D3EE]/10 text-[#22D3EE] px-2 py-0.5 text-[10px] font-mono-tabular">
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
                                  headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
                                  credentials: 'include',
                                  body: JSON.stringify(updated),
                                });
                                const parsed = await readJsonSafe<{ knowledgeBase?: KnowledgeBaseItem[] }>(res);
                                if (parsed.ok && parsed.data?.knowledgeBase) {
                                  setKnowledgeBaseItems(parsed.data.knowledgeBase);
                                  await loadOverview();
                                }
                              } finally {
                                setSavingFlag(false);
                              }
                            }}
                            className="h-3.5 w-3.5 accent-[#18B982]"
                          />
                          <span className="text-[10px] text-[#94A3B8]">Active</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingKbItem({ ...item });
                            setEditKbKeywordsText((item.keywords || []).join(', '));
                          }}
                          className="rounded border border-[#22D3EE]/35 px-2 py-1 text-[11px] text-[#22D3EE] hover:bg-[#22D3EE]/10 cursor-pointer"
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
                                  headers: getAuthHeaders(authToken),
                                  credentials: 'include',
                                });
                                const parsed = await readJsonSafe<{ knowledgeBase?: KnowledgeBaseItem[] }>(res);
                                if (parsed.ok && parsed.data?.knowledgeBase) {
                                  setKnowledgeBaseItems(parsed.data.knowledgeBase);
                                  showNotice('Knowledge base item deleted.');
                                  await loadOverview();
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

              <div className="rounded-xl border border-white/10 bg-[#0B1117] p-4 space-y-3">
                <h4 className="font-bold text-[#F8FAFC]">
                  Recent KRYPTON AI Sessions ({overview.aiConversations.length})
                </h4>
                <div className="space-y-2 max-h-96 overflow-y-auto">
                  {overview.aiConversations.map((conv) => (
                    <div
                      key={conv.id}
                      className="rounded-lg border border-white/10 bg-[#06090D] p-3 space-y-1"
                    >
                      <div className="flex justify-between font-mono-tabular text-[#22D3EE]">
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

          {/* 8. PROVIDER API SETTINGS (NFTOKEN API ONLY) */}
          {activeSection === 'providers' && (
            <div className="space-y-5 text-xs">
              {/* Overview Metrics: Provider Name, Live Online Status, Last Successful Test, Latency, Success/Failed Counts */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 font-mono-tabular">
                <div className="rounded-xl border border-white/10 bg-[#0B1117] p-4">
                  <div className="text-[#94A3B8]">Provider Name</div>
                  <div className="mt-1 font-bold text-[#F8FAFC]">
                    {providerInfo?.name || 'NFTOKEN API'}
                  </div>
                  <div className="mt-1 text-[10px] text-[#22D3EE] truncate">
                    {providerInfo?.baseUrl || 'https://api2.nftoken.info'} · Keyless
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#0B1117] p-4">
                  <div className="text-[#94A3B8]">Connection Status</div>
                  <div
                    className={`mt-1 font-bold uppercase ${
                      providerInfo?.lastStatus === 'ok'
                        ? 'text-[#18B982]'
                        : providerInfo?.lastStatus === 'error'
                        ? 'text-red-400'
                        : 'text-amber-300'
                    }`}
                  >
                    {providerInfo?.lastStatus === 'ok'
                      ? 'Online'
                      : providerInfo?.lastStatus === 'error'
                      ? 'Offline (Error)'
                      : 'Not Tested'}
                  </div>
                  <div className="mt-1 text-[10px] text-[#94A3B8]">
                    {providerInfo?.enabled ? 'Service Enabled' : 'Service Paused'}
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#0B1117] p-4">
                  <div className="text-[#94A3B8]">Last Successful Test</div>
                  <div className="mt-1 font-bold text-[#F8FAFC]">
                    {providerInfo?.lastSuccessAt
                      ? providerInfo.lastSuccessAt.slice(0, 19).replace('T', ' ')
                      : 'لم يُختبر بنجاح بعد'}
                  </div>
                  {providerInfo?.lastTestedAt && (
                    <div className="mt-1 text-[10px] text-[#94A3B8]">
                      Last Attempt: {providerInfo.lastTestedAt.slice(0, 19).replace('T', ' ')}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-white/10 bg-[#0B1117] p-4">
                  <div className="text-[#94A3B8]">Response Latency</div>
                  <div className="mt-1 font-bold text-[#22D3EE]">
                    {providerInfo?.lastLatencyMs ?? '-'}ms{' '}
                    <span className="text-[11px] font-normal text-[#94A3B8]">
                      (Avg {providerInfo?.avgLatencyMs ?? 0}ms)
                    </span>
                  </div>
                  <div className="mt-1 text-[10px] text-[#94A3B8]">
                    Cache: {providerInfo?.cacheTtlSeconds ?? 300}s (5m)
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#0B1117] p-4">
                  <div className="text-[#94A3B8]">Checks (Success / Failed)</div>
                  <div className="mt-1 font-bold text-[#F8FAFC]">
                    <span className="text-[#18B982]">
                      {providerInfo?.successCount ?? overview?.stats.successfulAccountChecks ?? 0} OK
                    </span>
                    {' / '}
                    <span className="text-red-400">
                      {providerInfo?.failedCount ?? overview?.stats.failedAccountChecks ?? 0} Failed
                    </span>
                  </div>
                  <div className="mt-1 text-[10px] text-[#94A3B8]">
                    Total Requests: {providerInfo?.requestsTotal ?? 0}
                  </div>
                </div>
              </div>

              {/* Last Error Card */}
              <div className="rounded-xl border border-white/10 bg-[#0B1117] px-4 py-3 flex flex-wrap items-center justify-between gap-2 font-mono-tabular">
                <span className="text-[#94A3B8]">Last Provider Error:</span>
                <span
                  className={
                    providerInfo?.lastError ? 'text-red-300 font-medium' : 'text-[#18B982]'
                  }
                >
                  {providerInfo?.lastError || 'لا يوجد أخطاء مسجلة · No errors'}
                </span>
              </div>

              {/* NFTOKEN Provider Settings Form */}
              <form
                onSubmit={(e) => void handleSaveProvider(e)}
                className="rounded-xl border border-white/10 bg-[#0B1117] p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-sm font-bold text-[#F8FAFC]">
                      NFTOKEN API Configuration (المزود الوحيد المعتمد)
                    </h3>
                    <p className="mt-0.5 text-[11px] text-[#94A3B8]">
                      يعمل الخادم مباشرة مع NFTOKEN API عبر HTTPS دون الحاجة إلى مفتاح API ودون أي حدود شهرية مصطنعة. حالة Online لا تظهر إلا بعد نجاح اختبار اتصال فعلي.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={testingProvider}
                      onClick={() => void handleTestProvider()}
                      className="rounded-xl bg-[#22D3EE] px-4 py-2 font-bold text-[#06090D] hover:bg-[#38bdf8] disabled:opacity-60 cursor-pointer"
                    >
                      {testingProvider ? 'Testing Live...' : 'Test Connection'}
                    </button>
                    <button
                      type="button"
                      disabled={resettingProvider}
                      onClick={() => setConfirmResetProvider(true)}
                      className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-3.5 py-2 font-semibold text-amber-200 hover:bg-amber-500/20 cursor-pointer"
                    >
                      {resettingProvider ? 'Resetting...' : 'Reset Settings'}
                    </button>
                  </div>
                </div>

                {confirmResetProvider && (
                  <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3.5 flex flex-wrap items-center justify-between gap-3 text-amber-100">
                    <span>
                      هل تريد إعادة تعيين إعدادات NFTOKEN API والعدادات إلى القيم الافتراضية؟
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void handleResetProvider()}
                        className="rounded-lg bg-amber-400 px-3 py-1.5 font-bold text-[#06090D] cursor-pointer"
                      >
                        تأكيد إعادة التعيين
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmResetProvider(false)}
                        className="rounded-lg border border-white/15 px-3 py-1.5 text-[#F8FAFC] cursor-pointer"
                      >
                        إلغاء
                      </button>
                    </div>
                  </div>
                )}

                {/* Provider Diagnostics Card */}
                {(providerDiagResult || providerTestMsg) && (
                  <div
                    className={`rounded-xl border p-4 space-y-2 font-mono-tabular ${
                      providerDiagResult
                        ? providerDiagResult.ok
                          ? 'border-[#18B982]/40 bg-[#06090D] text-[#18B982]'
                          : 'border-red-400/40 bg-red-500/10 text-red-200'
                        : 'border-white/15 bg-[#06090D] text-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold">
                        Live Connection Result: {providerDiagResult?.statusLabel || 'Tested'}
                      </span>
                      <div className="flex flex-wrap gap-3 text-[11px]">
                        <span>
                          HTTP: {providerDiagResult?.httpStatus ?? providerInfo?.lastHttpStatus ?? '-'}
                        </span>
                        <span>
                          Content-Type:{' '}
                          {providerDiagResult?.contentType ?? providerInfo?.lastContentType ?? '-'}
                        </span>
                        <span>
                          Latency:{' '}
                          {providerDiagResult?.latencyMs ?? providerInfo?.lastLatencyMs ?? '-'}ms
                        </span>
                      </div>
                    </div>
                    {providerDiagResult?.endpointTested && (
                      <div className="text-[11px] text-[#94A3B8]">
                        Tested Endpoint: {providerDiagResult.endpointTested}
                      </div>
                    )}
                    <div className="text-xs">
                      {providerDiagResult?.message || providerTestMsg}
                    </div>
                    {providerDiagResult?.diagnosticDetail && (
                      <div className="text-[11px] opacity-85">
                        Detail: {providerDiagResult.diagnosticDetail}
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#94A3B8] mb-1">Provider Name (Fixed)</label>
                    <input
                      readOnly
                      value="NFTOKEN API"
                      className="w-full rounded-lg border border-white/10 bg-[#06090D]/60 px-3 py-2 text-[#94A3B8]"
                    />
                  </div>
                  <div>
                    <label className="block text-[#94A3B8] mb-1">
                      Base URL (Fixed · SSRF Protected)
                    </label>
                    <input
                      readOnly
                      value="https://api2.nftoken.info"
                      className="w-full rounded-lg border border-white/10 bg-[#06090D]/60 px-3 py-2 font-mono-tabular text-[#22D3EE]"
                    />
                  </div>
                  <div>
                    <label className="block text-[#94A3B8] mb-1">Authentication</label>
                    <input
                      readOnly
                      value="Keyless (No API Key Required)"
                      className="w-full rounded-lg border border-white/10 bg-[#06090D]/60 px-3 py-2 text-[#18B982]"
                    />
                  </div>
                  <div>
                    <label className="block text-[#94A3B8] mb-1">Confirmed Regions</label>
                    <input
                      readOnly
                      value="AUTO (All Active), IND, BD"
                      className="w-full rounded-lg border border-white/10 bg-[#06090D]/60 px-3 py-2 font-mono-tabular text-[#F8FAFC]"
                    />
                  </div>

                  <div className="sm:col-span-2 grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[#94A3B8] mb-1">Timeout (ms)</label>
                      <input
                        type="number"
                        min={1500}
                        max={30000}
                        value={providerTimeoutDraft}
                        onChange={(e) =>
                          setProviderTimeoutDraft(Number(e.target.value) || 8000)
                        }
                        className="w-full rounded-lg border border-white/15 bg-[#06090D] px-2.5 py-2 font-mono-tabular text-[#F8FAFC]"
                      />
                    </div>
                    <div>
                      <label className="block text-[#94A3B8] mb-1">Rate Limit / Min</label>
                      <input
                        type="number"
                        min={1}
                        max={300}
                        value={providerRateLimitDraft}
                        onChange={(e) =>
                          setProviderRateLimitDraft(Number(e.target.value) || 30)
                        }
                        className="w-full rounded-lg border border-white/15 bg-[#06090D] px-2.5 py-2 font-mono-tabular text-[#F8FAFC]"
                      />
                    </div>
                    <div>
                      <label className="block text-[#94A3B8] mb-1">Cache TTL (Sec, 300=5m)</label>
                      <input
                        type="number"
                        min={0}
                        max={3600}
                        value={providerCacheTtlDraft}
                        onChange={(e) =>
                          setProviderCacheTtlDraft(Number(e.target.value) || 300)
                        }
                        className="w-full rounded-lg border border-white/15 bg-[#06090D] px-2.5 py-2 font-mono-tabular text-[#F8FAFC]"
                      />
                    </div>
                  </div>
                </div>

                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={providerEnabledDraft}
                    onChange={(e) => setProviderEnabledDraft(e.target.checked)}
                    className="h-4 w-4 accent-[#18B982]"
                  />
                  <span>Enable NFTOKEN API Free Fire UID Checker</span>
                </label>

                <button
                  type="submit"
                  disabled={savingFlag}
                  className="rounded-xl bg-[#18B982] px-5 py-2.5 font-bold text-[#06090D] hover:bg-[#1fd195] cursor-pointer"
                >
                  {savingFlag ? 'Saving...' : 'Save Changes'}
                </button>
              </form>

              {/* Inline Test Account Tool inside NFTOKEN Provider Settings */}
              <form
                onSubmit={(e) => void handleProviderTestAccount(e)}
                className="rounded-xl border border-white/10 bg-[#0B1117] p-5 space-y-4"
              >
                <div>
                  <h3 className="font-display text-sm font-bold text-[#F8FAFC]">
                    Test Account (تجربة فحص حساب مباشر عبر NFTOKEN API)
                  </h3>
                  <p className="mt-0.5 text-[11px] text-[#94A3B8]">
                    يختبر الاتصال الفعلي بـ https://api2.nftoken.info ويعرض البيانات الحقيقية الكاملة المرجعة فقط.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={providerTestUid}
                    onChange={(e) =>
                      setProviderTestUid(e.target.value.replace(/\D/g, '').slice(0, 12))
                    }
                    placeholder="Player UID (e.g. 338277714)"
                    className="rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-2.5 text-sm font-mono-tabular text-[#F8FAFC]"
                  />
                  <select
                    value={providerTestRegion}
                    onChange={(e) =>
                      setProviderTestRegion(e.target.value as CheckerRegion)
                    }
                    className="rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-2.5 text-sm text-[#F8FAFC]"
                  >
                    {NFTOKEN_SUPPORTED_REGIONS.map((r) => (
                      <option key={r.code} value={r.code}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    disabled={providerTestAccountLoading}
                    className="rounded-xl bg-[#18B982] py-2.5 px-4 text-sm font-bold text-[#06090D] hover:bg-[#1fd195] disabled:opacity-60 cursor-pointer"
                  >
                    {providerTestAccountLoading ? 'Testing...' : 'Test Account'}
                  </button>
                </div>

                {providerTestAccountMeta && (
                  <div className="text-[11px] font-mono-tabular text-[#94A3B8] flex flex-wrap gap-4">
                    <span>HTTP Status: {providerTestAccountMeta.httpStatus}</span>
                    <span>Content-Type: {providerTestAccountMeta.contentType}</span>
                    <span>Latency: {providerTestAccountMeta.latencyMs}ms</span>
                  </div>
                )}

                {providerTestAccountError && (
                  <div className="rounded-lg border border-red-400/35 bg-red-500/10 px-3.5 py-2.5 text-red-200">
                    {providerTestAccountError}
                  </div>
                )}

                {providerTestAccountResult && (
                  <div className="rounded-xl border border-[#18B982]/35 bg-[#06090D] overflow-hidden">
                    <div className="relative h-28 w-full overflow-hidden border-b border-white/10 bg-[#0B1117]">
                      <img
                        src={
                          providerTestAccountResult.bannerUrl && !providerTestBannerErr
                            ? apiUrl(providerTestAccountResult.bannerUrl)
                            : '/assets/freefire/ff_hero_bg.jpg'
                        }
                        alt={`${providerTestAccountResult.nickname} banner`}
                        referrerPolicy="no-referrer"
                        onError={() => setProviderTestBannerErr(true)}
                        className="h-full w-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#06090D] via-transparent to-transparent" />
                      <div className="absolute bottom-2 left-3 font-display text-base font-bold text-[#F8FAFC]">
                        {providerTestAccountResult.nickname} ({providerTestAccountResult.accountRegion || providerTestAccountResult.region})
                      </div>
                    </div>
                    <div className="p-3.5 grid grid-cols-2 sm:grid-cols-3 gap-3 font-mono-tabular">
                      <div>
                        <span className="text-[#94A3B8] block">Level:</span>
                        <strong className="text-[#18B982]">
                          {typeof providerTestAccountResult.level === 'number' &&
                          providerTestAccountResult.level > 0
                            ? `Lv. ${providerTestAccountResult.level}`
                            : 'غير متاح'}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[#94A3B8] block">Likes:</span>
                        <strong className="text-[#22D3EE]">
                          {typeof providerTestAccountResult.likes === 'number' &&
                          providerTestAccountResult.likes >= 0
                            ? providerTestAccountResult.likes.toLocaleString()
                            : 'غير متاح'}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[#94A3B8] block">Rank (BR / CS):</span>
                        <strong className="text-[#F8FAFC]">
                          {providerTestAccountResult.brRank
                            ? `BR #${providerTestAccountResult.brRank}`
                            : 'N/A'}{' '}
                          /{' '}
                          {providerTestAccountResult.csRank
                            ? `CS #${providerTestAccountResult.csRank}`
                            : 'N/A'}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[#94A3B8] block">Guild:</span>
                        <strong className="text-[#F8FAFC]">
                          {providerTestAccountResult.guildName || 'غير متاح'}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[#94A3B8] block">Created:</span>
                        <strong className="text-[#F8FAFC]">
                          {providerTestAccountResult.accountCreatedAt
                            ? providerTestAccountResult.accountCreatedAt.slice(0, 10)
                            : 'غير متاح'}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[#94A3B8] block">Ban Status:</span>
                        <strong
                          className={
                            providerTestAccountResult.banStatus === 'Banned'
                              ? 'text-red-400'
                              : providerTestAccountResult.banStatus === 'Clean'
                              ? 'text-[#18B982]'
                              : 'text-amber-300'
                          }
                        >
                          {providerTestAccountResult.banStatus === 'Unknown'
                            ? 'غير متاح من المزوّد'
                            : providerTestAccountResult.banStatus}
                        </strong>
                      </div>
                    </div>
                  </div>
                )}
              </form>
            </div>
          )}

          {/* 9. HUMAN VERIFICATION */}
          {activeSection === 'verification' && verifSettings && (
            <div className="rounded-xl border border-white/10 bg-[#0B1117] p-5 space-y-5 text-xs">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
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
                      : 'bg-[#18B982]/20 border-[#18B982]/40 text-[#18B982]'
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
                    ['requireOnUidCheck', 'إلزام التحقق عند فحص معرّف Free Fire UID'],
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
                      className="h-4 w-4 accent-[#18B982]"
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
                  <div className="rounded-lg border border-white/10 bg-[#06090D] p-3">
                    <span className="text-[#94A3B8] block mb-1">Site Key (الواجهة الأمامية):</span>
                    <code className="text-[#22D3EE] font-mono">
                      {publicConfig?.turnstileSiteKey || 'Not configured (Production key required)'}
                    </code>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-[#06090D] p-3">
                    <span className="text-[#94A3B8] block mb-1">Secret Key (الخادم الخلفي):</span>
                    <code className="text-[#18B982] font-mono">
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
                  void handleSaveJsonSetting(
                    '/api/admin/settings/verification',
                    { verification: verifSettings },
                    'Verification policy saved.'
                  )
                }
                className="rounded-xl bg-[#18B982] px-4 py-2 font-bold text-[#06090D] cursor-pointer"
              >
                Save Verification Settings
              </button>
            </div>
          )}

          {/* 10. GALLERY MANAGEMENT */}
          {activeSection === 'gallery' && (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {galleryItems.map((item, idx) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-white/10 bg-[#0B1117] p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <strong className="text-[#F8FAFC]">{item.title}</strong>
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
                          className="rounded border border-white/15 px-2 py-0.5 text-[11px] cursor-pointer"
                        >
                          {item.active ? 'Active' : 'Hidden'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setGalleryItems((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="rounded border border-red-400/35 px-2 py-0.5 text-[11px] text-red-300 cursor-pointer"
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

              <div className="rounded-xl border border-white/10 bg-[#0B1117] p-4 grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <input
                  value={newGalleryTitle}
                  onChange={(e) => setNewGalleryTitle(e.target.value)}
                  placeholder="Title"
                  className="rounded-lg border border-white/15 bg-[#06090D] px-3 py-2"
                />
                <select
                  value={newGalleryCategory}
                  onChange={(e) =>
                    setNewGalleryCategory(e.target.value as 'banners' | 'characters')
                  }
                  className="rounded-lg border border-white/15 bg-[#06090D] px-3 py-2"
                >
                  <option value="banners">Banners</option>
                  <option value="characters">Characters</option>
                </select>
                <input
                  value={newGallerySrc}
                  onChange={(e) => setNewGallerySrc(e.target.value)}
                  placeholder="/assets/freefire/..."
                  className="rounded-lg border border-white/15 bg-[#06090D] px-3 py-2"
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
                  className="rounded-lg border border-[#22D3EE]/45 text-[#22D3EE] font-semibold py-2 cursor-pointer"
                >
                  + Add Item
                </button>
              </div>

              <button
                type="button"
                disabled={savingFlag || galleryItems.length === 0}
                onClick={() =>
                  void handleSaveJsonSetting(
                    '/api/admin/cms/gallery',
                    { gallery: galleryItems },
                    'Gallery media saved.'
                  )
                }
                className="rounded-xl bg-[#18B982] px-5 py-2.5 font-bold text-[#06090D] cursor-pointer"
              >
                Save Gallery Changes
              </button>
            </div>
          )}

          {/* 11. FAQ MANAGEMENT */}
          {activeSection === 'faqs' && (
            <div className="space-y-4 text-xs">
              <div className="space-y-2.5">
                {faqItems.map((faq, idx) => (
                  <div
                    key={faq.id}
                    className="rounded-xl border border-white/10 bg-[#0B1117] p-4 flex flex-wrap items-center justify-between gap-3"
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
                        className="rounded border border-white/15 px-2.5 py-1 cursor-pointer"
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

              <div className="rounded-xl border border-white/10 bg-[#0B1117] p-4 space-y-2.5">
                <h4 className="font-bold text-[#F8FAFC]">Add Multilingual FAQ</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    value={newFaqEnQ}
                    onChange={(e) => setNewFaqEnQ(e.target.value)}
                    placeholder="Question (EN)"
                    className="rounded-lg border border-white/15 bg-[#06090D] px-3 py-2"
                  />
                  <input
                    value={newFaqEnA}
                    onChange={(e) => setNewFaqEnA(e.target.value)}
                    placeholder="Answer (EN)"
                    className="rounded-lg border border-white/15 bg-[#06090D] px-3 py-2"
                  />
                  <input
                    value={newFaqArQ}
                    onChange={(e) => setNewFaqArQ(e.target.value)}
                    placeholder="السؤال (AR)"
                    className="rounded-lg border border-white/15 bg-[#06090D] px-3 py-2"
                  />
                  <input
                    value={newFaqArA}
                    onChange={(e) => setNewFaqArA(e.target.value)}
                    placeholder="الإجابة (AR)"
                    className="rounded-lg border border-white/15 bg-[#06090D] px-3 py-2"
                  />
                  <input
                    value={newFaqFrQ}
                    onChange={(e) => setNewFaqFrQ(e.target.value)}
                    placeholder="Question (FR)"
                    className="rounded-lg border border-white/15 bg-[#06090D] px-3 py-2"
                  />
                  <input
                    value={newFaqFrA}
                    onChange={(e) => setNewFaqFrA(e.target.value)}
                    placeholder="Réponse (FR)"
                    className="rounded-lg border border-white/15 bg-[#06090D] px-3 py-2"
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
                  className="rounded-lg border border-[#22D3EE]/45 px-4 py-1.5 text-[#22D3EE] cursor-pointer"
                >
                  + Add FAQ Item
                </button>
              </div>

              <button
                type="button"
                disabled={savingFlag || faqItems.length === 0}
                onClick={() =>
                  void handleSaveJsonSetting(
                    '/api/admin/cms/faqs',
                    { faqs: faqItems },
                    'FAQ list saved.'
                  )
                }
                className="rounded-xl bg-[#18B982] px-5 py-2.5 font-bold text-[#06090D] cursor-pointer"
              >
                Save FAQs
              </button>
            </div>
          )}

          {/* 12. WEBSITE CONTENT */}
          {activeSection === 'content' && websiteContent && (
            <div className="rounded-xl border border-white/10 bg-[#0B1117] p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#94A3B8] mb-1">Hero Eyebrow</label>
                  <input
                    value={websiteContent.heroEyebrow}
                    onChange={(e) =>
                      setWebsiteContent({ ...websiteContent, heroEyebrow: e.target.value })
                    }
                    className="w-full rounded-lg border border-white/15 bg-[#06090D] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-[#94A3B8] mb-1">Support Email</label>
                  <input
                    value={websiteContent.supportEmail}
                    onChange={(e) =>
                      setWebsiteContent({ ...websiteContent, supportEmail: e.target.value })
                    }
                    className="w-full rounded-lg border border-white/15 bg-[#06090D] px-3 py-2"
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
                    className="w-full rounded-lg border border-white/15 bg-[#06090D] px-3 py-2"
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
                    className="w-full rounded-lg border border-white/15 bg-[#06090D] px-3 py-2"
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
                  className="w-full rounded-lg border border-white/15 bg-[#06090D] p-3"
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
                  className="accent-[#18B982]"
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
                className="w-full rounded-lg border border-white/15 bg-[#06090D] px-3 py-2"
              />
              <button
                type="button"
                disabled={savingFlag}
                onClick={() =>
                  void handleSaveJsonSetting(
                    '/api/admin/cms/content',
                    { websiteContent },
                    'Website content updated.'
                  )
                }
                className="rounded-xl bg-[#18B982] px-5 py-2 font-bold text-[#06090D] cursor-pointer"
              >
                Save Website Content
              </button>
            </div>
          )}

          {/* 13. NOTIFICATIONS */}
          {activeSection === 'notifications' && (
            <form
              onSubmit={handleSendBroadcast}
              className="rounded-xl border border-white/10 bg-[#0B1117] p-5 space-y-4 text-xs max-w-2xl"
            >
              <h3 className="font-display text-sm font-bold text-[#F8FAFC]">
                Broadcast System Notification
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={notifTarget}
                  onChange={(e) => setNotifTarget(e.target.value as 'all' | 'user')}
                  className="rounded-lg border border-white/15 bg-[#06090D] px-3 py-2"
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
                    className="rounded-lg border border-white/15 bg-[#06090D] px-3 py-2 font-mono-tabular"
                  />
                )}
              </div>
              <input
                required
                value={notifTitle}
                onChange={(e) => setNotifTitle(e.target.value)}
                placeholder="Notification Title"
                className="w-full rounded-lg border border-white/15 bg-[#06090D] px-3 py-2"
              />
              <textarea
                required
                rows={3}
                value={notifBody}
                onChange={(e) => setNotifBody(e.target.value)}
                placeholder="Notification message..."
                className="w-full rounded-lg border border-white/15 bg-[#06090D] p-3"
              />
              <button
                type="submit"
                disabled={savingFlag}
                className="rounded-xl bg-[#18B982] px-5 py-2.5 font-bold text-[#06090D] cursor-pointer"
              >
                Send Notification
              </button>
            </form>
          )}

          {/* 14. ANALYTICS */}
          {activeSection === 'analytics' && overview && stats && (
            <div className="space-y-6">
              <AdminCharts charts={overview.charts} lang={lang} />
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono-tabular">
                <div className="rounded-xl border border-white/10 bg-[#0B1117] p-4">
                  <div className="text-[#94A3B8]">Order Approval Rate</div>
                  <div className="mt-1 text-lg font-bold text-[#18B982]">
                    {stats.totalOrders > 0
                      ? Math.round((stats.completedOrders / stats.totalOrders) * 100)
                      : 0}
                    %
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#0B1117] p-4">
                  <div className="text-[#94A3B8]">UID Check Success Rate</div>
                  <div className="mt-1 text-lg font-bold text-[#22D3EE]">
                    {stats.totalAccountChecks > 0
                      ? Math.round(
                          (stats.successfulAccountChecks / stats.totalAccountChecks) * 100
                        )
                      : 0}
                    %
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#0B1117] p-4">
                  <div className="text-[#94A3B8]">Verified Users Ratio</div>
                  <div className="mt-1 text-lg font-bold text-[#18B982]">
                    {stats.totalUsers > 0
                      ? Math.round((stats.verifiedUsers / stats.totalUsers) * 100)
                      : 0}
                    %
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#0B1117] p-4">
                  <div className="text-[#94A3B8]">Avg Completed Order</div>
                  <div className="mt-1 text-lg font-bold text-[#F8FAFC]">
                    {stats.completedOrders > 0
                      ? Math.round(
                          stats.totalRevenueDzd / stats.completedOrders
                        ).toLocaleString()
                      : 0}{' '}
                    DZD
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 15. ACTIVITY LOGS (Immutable Read-Only) */}
          {activeSection === 'logs' && (
            <div className="space-y-4 text-xs">
              <input
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder="Filter immutable audit logs by action or email..."
                className="w-full max-w-md rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-2"
              />
              <div className="rounded-xl border border-white/10 bg-[#0B1117] overflow-x-auto">
                <table className="w-full text-left font-mono-tabular">
                  <thead className="border-b border-white/10 bg-[#06090D] text-[#94A3B8]">
                    <tr>
                      <th className="px-4 py-3">Timestamp</th>
                      <th className="px-4 py-3">Actor</th>
                      <th className="px-4 py-3">Action</th>
                      <th className="px-4 py-3">Target</th>
                      <th className="px-4 py-3">IP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {auditLogs
                      .filter((l) => {
                        if (!logSearch.trim()) return true;
                        const q = logSearch.trim().toLowerCase();
                        return (
                          l.action.toLowerCase().includes(q) ||
                          l.actorEmail.toLowerCase().includes(q) ||
                          (l.targetEmail || '').toLowerCase().includes(q)
                        );
                      })
                      .map((l) => (
                        <tr key={l.id}>
                          <td className="px-4 py-2.5 text-[#94A3B8]">
                            {l.createdAt.slice(0, 19).replace('T', ' ')}
                          </td>
                          <td className="px-4 py-2.5 text-[#F8FAFC]">
                            {l.actorEmail} ({l.actorRole})
                          </td>
                          <td className="px-4 py-2.5 text-[#22D3EE]">{l.action}</td>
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
            </div>
          )}

          {/* 16. SECURITY CENTER */}
          {activeSection === 'security' && (
            <div className="space-y-6 text-xs">
              {/* Top Status & Self-Scan Bar */}
              <div className="rounded-xl border border-white/10 bg-[#0B1117] p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div
                    className={`h-14 w-14 rounded-2xl border flex flex-col items-center justify-center font-mono-tabular ${
                      securityOverview?.overallStatus === 'under_attack'
                        ? 'border-red-400/50 bg-red-500/15 text-red-200'
                        : securityOverview?.overallStatus === 'elevated'
                        ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                        : 'border-[#18B982]/50 bg-[#18B982]/15 text-[#18B982]'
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
                            : 'bg-[#18B982]/20 text-[#18B982] border border-[#18B982]/40'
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
                    className="rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-2 font-medium text-[#F8FAFC] hover:border-[#22D3EE] flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${loadingSecurity ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                  <button
                    type="button"
                    disabled={scanningSecurity}
                    onClick={() => void handleRunSecurityScan()}
                    className="rounded-xl bg-[#22D3EE] px-4 py-2 font-bold text-[#06090D] flex items-center gap-1.5 cursor-pointer"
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
                    color: 'text-[#18B982]',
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
                    color: 'text-[#22D3EE]',
                  },
                ].map((m) => (
                  <div
                    key={m.label}
                    className="rounded-xl border border-white/10 bg-[#0B1117] p-3.5"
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
                <div className="rounded-xl border border-white/10 bg-[#0B1117] p-5 space-y-3">
                  <h4 className="font-display text-sm font-bold text-[#F8FAFC]">
                    Automated Security Controls Verification
                  </h4>
                  <div className="space-y-2">
                    {(securityOverview?.lastScan?.checks || []).map((chk) => (
                      <div
                        key={chk.id}
                        className="rounded-lg border border-white/10 bg-[#06090D] p-3 flex items-start justify-between gap-3"
                      >
                        <div>
                          <div className="font-semibold text-[#F8FAFC]">{chk.label}</div>
                          <div className="text-[11px] text-[#94A3B8] mt-0.5">{chk.detail}</div>
                        </div>
                        <span
                          className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                            chk.status === 'pass'
                              ? 'bg-[#18B982]/20 text-[#18B982]'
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
                  <div className="rounded-xl border border-white/10 bg-[#0B1117] p-5 space-y-3">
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
                              ? 'border-white/10 bg-[#06090D]/60 opacity-60'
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
                              className="shrink-0 rounded-lg border border-white/20 bg-[#06090D] px-2.5 py-1 text-[11px] text-[#F8FAFC] hover:border-[#18B982] cursor-pointer"
                            >
                              Acknowledge
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Force Session Revocation */}
                  <div className="rounded-xl border border-white/10 bg-[#0B1117] p-5 space-y-3">
                    <h4 className="font-display text-sm font-bold text-[#F8FAFC]">
                      Force User Session Revocation
                    </h4>
                    <p className="text-[11px] text-[#94A3B8]">
                      Immediately invalidate all active JWT cookies and tokens for a user account on suspicion of compromise.
                    </p>
                    <div className="flex gap-2">
                      <input
                        value={revokeTargetInput}
                        onChange={(e) => setRevokeTargetInput(e.target.value)}
                        placeholder="User email or UUID..."
                        className="flex-1 rounded-lg border border-white/15 bg-[#06090D] px-3 py-2"
                      />
                      <button
                        type="button"
                        disabled={savingFlag || !revokeTargetInput.trim()}
                        onClick={() => void handleRevokeUserSessions()}
                        className="rounded-lg bg-amber-400 px-4 py-2 font-bold text-[#06090D] cursor-pointer disabled:opacity-50"
                      >
                        Revoke Sessions
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Rate Limits, Brute-Force & IP Blocking Policy */}
              {securitySettings && (
                <div className="rounded-xl border border-white/10 bg-[#0B1117] p-5 space-y-4">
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
                        className="w-full rounded-lg border border-white/15 bg-[#06090D] px-3 py-2 font-mono-tabular"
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
                        className="w-full rounded-lg border border-white/15 bg-[#06090D] px-3 py-2 font-mono-tabular"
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
                        className="w-full rounded-lg border border-white/15 bg-[#06090D] px-3 py-2 font-mono-tabular"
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
                          className="w-1/2 rounded-lg border border-white/15 bg-[#06090D] px-3 py-2 font-mono-tabular"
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
                          className="w-1/2 rounded-lg border border-white/15 bg-[#06090D] px-3 py-2 font-mono-tabular"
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
                        className="w-full rounded-lg border border-white/15 bg-[#06090D] px-3 py-2 font-mono-tabular"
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
                        className="w-full rounded-lg border border-white/15 bg-[#06090D] px-3 py-2 font-mono-tabular"
                      />
                    </div>
                    <div className="sm:col-span-2 flex items-end pb-2">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={securitySettings.requireVerifiedEmailForOrders}
                          onChange={(e) =>
                            setSecuritySettings({
                              ...securitySettings,
                              requireVerifiedEmailForOrders: e.target.checked,
                            })
                          }
                          className="accent-[#18B982]"
                        />
                        <span>Require Verified Email Account to Place Top-Up Orders</span>
                      </label>
                    </div>
                  </div>

                  <div className="space-y-2 pt-3 border-t border-white/10">
                    <div className="font-semibold text-[#F8FAFC]">Blocked IPs</div>
                    <div className="flex gap-2 max-w-md">
                      <input
                        value={newBlockedIp}
                        onChange={(e) => setNewBlockedIp(e.target.value)}
                        placeholder="Add IP address..."
                        className="flex-1 rounded-lg border border-white/15 bg-[#06090D] px-3 py-2 font-mono-tabular"
                      />
                      <button
                        type="button"
                        disabled={savingFlag || !newBlockedIp.trim()}
                        onClick={() => {
                          const ip = newBlockedIp.trim();
                          setNewBlockedIp('');
                          void handleBlockOrUnblockIp(ip, true);
                        }}
                        className="rounded-lg border border-white/15 px-3 py-2 cursor-pointer"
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
                      void handleSaveJsonSetting(
                        '/api/admin/settings/security',
                        { security: securitySettings },
                        'Security policy saved.'
                      )
                    }
                    className="rounded-xl bg-[#18B982] px-5 py-2 font-bold text-[#06090D] cursor-pointer"
                  >
                    Save Security Policy
                  </button>
                </div>
              )}

              {/* Top Offending IPs */}
              {(securityOverview?.topOffendingIps?.length || 0) > 0 && (
                <div className="rounded-xl border border-white/10 bg-[#0B1117] overflow-hidden">
                  <div className="px-4 py-3 border-b border-white/10 font-display text-sm font-bold text-[#F8FAFC]">
                    Top Suspicious / Offending IPs
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead className="bg-[#06090D] text-[#94A3B8] border-b border-white/10">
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
                <div className="rounded-xl border border-white/10 bg-[#0B1117] overflow-hidden">
                  <div className="px-4 py-3 border-b border-white/10 font-display text-sm font-bold text-[#F8FAFC]">
                    Login Audit History
                  </div>
                  <div className="overflow-x-auto max-h-80 overflow-y-auto">
                    <table className="w-full text-left">
                      <thead className="bg-[#06090D] text-[#94A3B8] border-b border-white/10">
                        <tr>
                          <th className="px-3 py-2">Time</th>
                          <th className="px-3 py-2">Email</th>
                          <th className="px-3 py-2">Result</th>
                          <th className="px-3 py-2">Method</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {(securityOverview?.recentLogins || []).map((l) => (
                          <tr key={l.id}>
                            <td className="px-3 py-2 text-[#94A3B8] font-mono-tabular">
                              {l.createdAt.slice(11, 19)}
                            </td>
                            <td className="px-3 py-2 text-[#F8FAFC]">{l.email}</td>
                            <td className="px-3 py-2">
                              <span
                                className={
                                  l.success ? 'text-[#18B982]' : 'text-red-300'
                                }
                              >
                                {l.success ? 'SUCCESS' : `FAIL (${l.reason || 'denied'})`}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-[#94A3B8]">{l.method}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#0B1117] overflow-hidden">
                  <div className="px-4 py-3 border-b border-white/10 font-display text-sm font-bold text-[#F8FAFC]">
                    Masked Security Event Log (Admin Only)
                  </div>
                  <div className="overflow-x-auto max-h-80 overflow-y-auto">
                    <table className="w-full text-left">
                      <thead className="bg-[#06090D] text-[#94A3B8] border-b border-white/10">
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
                            <td className="px-3 py-2 text-[#22D3EE]">{ev.category}</td>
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

          {/* 17. SYSTEM SETTINGS */}
          {activeSection === 'settings' && systemSettings && (
            <div className="space-y-6 text-xs max-w-2xl">
              <div className="rounded-xl border border-white/10 bg-[#0B1117] p-5 space-y-4">
                <h3 className="font-display text-sm font-bold text-[#F8FAFC]">
                  Platform Feature Flags & Maintenance
                </h3>
                {(
                  [
                    ['maintenanceMode', 'Enable Maintenance Mode Banner'],
                    ['registrationEnabled', 'Allow New User Registrations'],
                    ['topupEnabled', 'Enable Diamond Top-Up Orders'],
                    ['checkerEnabled', 'Enable Free Fire UID Checker'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(systemSettings[key])}
                      onChange={(e) =>
                        setSystemSettings({ ...systemSettings, [key]: e.target.checked })
                      }
                      className="h-4 w-4 accent-[#18B982]"
                    />
                    <span>{label}</span>
                  </label>
                ))}
                <div>
                  <label className="block text-[#94A3B8] mb-1">
                    Maintenance Message
                  </label>
                  <input
                    value={systemSettings.maintenanceMessage}
                    onChange={(e) =>
                      setSystemSettings({
                        ...systemSettings,
                        maintenanceMessage: e.target.value,
                      })
                    }
                    className="w-full rounded-lg border border-white/15 bg-[#06090D] px-3 py-2"
                  />
                </div>
                <button
                  type="button"
                  disabled={savingFlag}
                  onClick={() =>
                    void handleSaveJsonSetting(
                      '/api/admin/settings/system',
                      { system: systemSettings },
                      'System settings updated.'
                    )
                  }
                  className="rounded-xl bg-[#18B982] px-5 py-2 font-bold text-[#06090D] cursor-pointer"
                >
                  Save System Settings
                </button>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#0B1117] p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Database className="h-5 w-5 text-[#22D3EE]" />
                    <div>
                      <div className="font-bold text-[#F8FAFC]">
                        Supabase Connection & Schema Diagnostics
                      </div>
                      <div className="text-[#94A3B8] font-mono-tabular">
                        {supabaseHealthMsg ||
                          (overview?.supabaseConnected
                            ? 'Connected'
                            : 'Click to verify live database tables & bucket')}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCheckSupabaseHealth()}
                    className="rounded-xl border border-[#22D3EE]/40 px-4 py-2 text-[#22D3EE] cursor-pointer"
                  >
                    Run Check
                  </button>
                </div>

                {supabaseDiag && (
                  <div className="rounded-lg border border-white/10 bg-[#06090D] p-3 space-y-1.5 font-mono-tabular text-[11px]">
                    <div>
                      Status: <strong className="text-[#22D3EE]">{supabaseDiag.status}</strong> ·
                      Latency: {supabaseDiag.latencyMs ?? '-'}ms · Storage Bucket:{' '}
                      {supabaseDiag.storageBucketOk === null
                        ? 'N/A'
                        : supabaseDiag.storageBucketOk
                        ? 'OK'
                        : 'Missing/Inaccessible'}
                    </div>
                    {supabaseDiag.missingEnvVars.length > 0 && (
                      <div className="text-amber-300">
                        Missing Env: {supabaseDiag.missingEnvVars.join(', ')}
                      </div>
                    )}
                    {supabaseDiag.missingTables.length > 0 && (
                      <div className="text-red-300">
                        Missing Tables (run supabase/schema.sql):{' '}
                        {supabaseDiag.missingTables.join(', ')}
                      </div>
                    )}
                    {supabaseDiag.details && (
                      <div className="text-[#94A3B8]">{supabaseDiag.details}</div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Proof Image Lightbox Modal */}
      {previewProofSrc && (
        <div
          onClick={() => setPreviewProofSrc(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-2xl w-full rounded-2xl border border-white/15 bg-[#090D12] p-4"
          >
            <div className="flex justify-between items-center pb-2 mb-2 border-b border-white/10">
              <span className="text-xs font-bold">Flexy Payment Proof</span>
              <button
                type="button"
                onClick={() => setPreviewProofSrc(null)}
                className="text-[#94A3B8] hover:text-[#F8FAFC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={previewProofSrc}
              alt="Payment Proof"
              className="max-h-[75vh] w-auto mx-auto rounded-lg object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
