import {
  Bell,
  Bot,
  CheckCircle2,
  Loader2,
  Lock,
  MessageSquarePlus,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { apiUrl, getAuthHeaders, readJsonSafe } from '../lib/api.ts';
import type {
  AuthUser,
  Complaint,
  ComplaintCategory,
  UserNotification,
} from '../types/krypton.ts';

interface ComplaintsSectionProps {
  currentUser: AuthUser | null;
  authToken: string | null;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onNotificationsSynced: (unreadCount: number) => void;
}

const CATEGORY_OPTIONS: { id: ComplaintCategory; label: string }[] = [
  { id: 'account_checker', label: 'مشكلة فحص حساب Free Fire UID' },
  { id: 'pubg_checker', label: 'مشكلة فحص حساب PUBG Mobile' },
  { id: 'dna_card', label: 'مشكلة بطاقة KRYPTON DNA' },
  { id: 'points_referral', label: 'النقاط ومكافآت الإحالة' },
  { id: 'account_access', label: 'الحساب وتسجيل الدخول' },
  { id: 'other', label: 'استفسار أو شكوى أخرى' },
];

const STATUS_LABELS: Record<
  Complaint['status'],
  { label: string; colorClass: string }
> = {
  new: { label: 'جديدة — قيد انتظار رد الإدارة', colorClass: 'text-[#F5F1E6]' },
  in_progress: { label: 'قيد المعالجة', colorClass: 'text-amber-300' },
  replied: { label: 'تم رد الإدارة', colorClass: 'text-[#D4AF37]' },
  closed: { label: 'مغلقة', colorClass: 'text-[#94A3B8]' },
};

export function ComplaintsSection({
  currentUser,
  authToken,
  onOpenAuth,
  onNotificationsSynced,
}: ComplaintsSectionProps) {
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [loadingList, setLoadingList] = useState(false);

  const [category, setCategory] =
    useState<ComplaintCategory>('account_checker');
  const [title, setTitle] = useState('');
  const [orderCode, setOrderCode] = useState('');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [replyTextMap, setReplyTextMap] = useState<Record<string, string>>({});
  const [sendingFollowUpId, setSendingFollowUpId] = useState<string | null>(
    null
  );

  const getHeaders = useCallback((): Record<string, string> => {
    return getAuthHeaders(authToken, { 'Content-Type': 'application/json' });
  }, [authToken]);

  const loadData = useCallback(async () => {
    if (!currentUser) {
      setComplaints([]);
      setNotifications([]);
      onNotificationsSynced(0);
      return;
    }
    setLoadingList(true);
    try {
      const [compRes, noteRes] = await Promise.all([
        fetch(apiUrl('/api/complaints/my'), {
          credentials: 'include',
          headers: getHeaders(),
        }),
        fetch(apiUrl('/api/notifications/my'), {
          credentials: 'include',
          headers: getHeaders(),
        }),
      ]);
      const parsedComp = await readJsonSafe<{ complaints?: Complaint[] }>(compRes);
      if (parsedComp.ok && parsedComp.data) {
        setComplaints(parsedComp.data.complaints || []);
      }
      const parsedNote = await readJsonSafe<{
        notifications?: UserNotification[];
        unreadCount?: number;
      }>(noteRes);
      if (parsedNote.ok && parsedNote.data) {
        setNotifications(parsedNote.data.notifications || []);
        onNotificationsSynced(parsedNote.data.unreadCount || 0);
      }
    } catch {
      // ignore transient error
    } finally {
      setLoadingList(false);
    }
  }, [currentUser, getHeaders, onNotificationsSynced]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSubmitComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch(apiUrl('/api/complaints'), {
        method: 'POST',
        credentials: 'include',
        headers: getHeaders(),
        body: JSON.stringify({
          category,
          title: title.trim(),
          orderCode: orderCode.trim() || undefined,
          details: details.trim(),
        }),
      });
      const parsed = await readJsonSafe<{
        complaint?: Complaint;
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data?.complaint) {
        setError(parsed.error || parsed.data?.error || 'تعذّر إرسال الشكوى.');
      } else {
        setSuccessMsg(
          `تم تسجيل شكواك برقم ${parsed.data.complaint.complaintCode} وإصدار الرد الآلي الفوري.`
        );
        setTitle('');
        setOrderCode('');
        setDetails('');
        await loadData();
      }
    } catch {
      setError('خطأ في الشبكة أثناء إرسال الشكوى.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendFollowUp = async (complaintId: string) => {
    const body = (replyTextMap[complaintId] || '').trim();
    if (body.length < 2) return;
    setSendingFollowUpId(complaintId);
    try {
      const res = await fetch(
        apiUrl(`/api/complaints/${complaintId}/messages`),
        {
        method: 'POST',
        credentials: 'include',
        headers: getHeaders(),
        body: JSON.stringify({ body }),
      });
      if (res.ok) {
        setReplyTextMap((prev) => ({ ...prev, [complaintId]: '' }));
        await loadData();
      }
    } catch {
      // ignore
    } finally {
      setSendingFollowUpId(null);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await fetch(apiUrl('/api/notifications/read'), {
        method: 'POST',
        credentials: 'include',
        headers: getHeaders(),
        body: JSON.stringify({}),
      });
      await loadData();
    } catch {
      // ignore
    }
  };

  const unreadNotesCount = notifications.filter((n) => !n.read).length;

  return (
    <section
      id="complaints"
      dir="rtl"
      className="relative z-10 py-14 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-wider text-[#D4AF37]">
              SUPPORT & COMPLAINTS CENTER
            </p>
            <h2 className="mt-1 font-display text-2xl sm:text-4xl font-bold text-[#F8FAFC] text-balance">
              قسم الشكاوى والإشعارات
            </h2>
          </div>
          <p className="max-w-md text-sm text-[#94A3B8]">
            أرسل شكواك ليتم حفظها في قاعدة البيانات برقم متابعة، مع رد استلام تلقائي فوري
            وإشعار داخل حسابك فور رد الإدارة.
          </p>
        </div>

        {!currentUser ? (
          <div className="rounded-2xl krypton-surface-elevated p-5 sm:p-10 text-center space-y-5 max-w-2xl mx-auto">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-[#D4AF37]/15 text-[#D4AF37] flex items-center justify-center">
              <Lock className="h-6 w-6" />
            </div>
            <div className="space-y-2">
              <h3 className="font-display text-xl font-bold text-[#F8FAFC]">
                سجّل الدخول لإرسال ومتابعة الشكاوى
              </h3>
              <p className="text-sm text-[#94A3B8]">
                نظام الشكاوى والإشعارات مرتبط بحسابك المسجّل لحماية خصوصية طلباتك وضمان
                وصول إشعارات ردود الإدارة إليك مباشرة.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="min-h-[44px] rounded-xl bg-[#D4AF37] px-6 py-3 text-sm font-bold text-[#171717] hover:bg-[#E5C158] cursor-pointer"
              >
                تسجيل الدخول
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('register')}
                className="min-h-[44px] rounded-xl border border-white/15 bg-[#1F1F1F] px-6 py-3 text-sm font-semibold text-[#F8FAFC] hover:border-[#F5F1E6] cursor-pointer"
              >
                إنشاء حساب جديد
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Submit New Complaint + Notifications */}
            <div className="lg:col-span-5 min-w-0 space-y-6">
              <div className="rounded-2xl krypton-surface-elevated p-4 sm:p-6 space-y-4">
                <div className="flex items-center gap-2.5">
                  <MessageSquarePlus className="h-5 w-5 text-[#D4AF37]" />
                  <h3 className="font-display text-lg font-bold text-[#F8FAFC]">
                    إرسال شكوى جديدة
                  </h3>
                </div>

                <form onSubmit={handleSubmitComplaint} className="space-y-4">
                  <div>
                    <label
                      htmlFor="cmp-cat"
                      className="block text-xs text-[#94A3B8] mb-1.5"
                    >
                      تصنيف الشكوى
                    </label>
                    <select
                      id="cmp-cat"
                      value={category}
                      onChange={(e) =>
                        setCategory(e.target.value as ComplaintCategory)
                      }
                      className="w-full rounded-xl border border-white/15 bg-[#171717] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:border-[#D4AF37] focus:outline-none"
                    >
                      {CATEGORY_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="cmp-title"
                      className="block text-xs text-[#94A3B8] mb-1.5"
                    >
                      عنوان الشكوى
                    </label>
                    <input
                      id="cmp-title"
                      type="text"
                      required
                      minLength={4}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="مثال: تعذّر فحص معرف PUBG Mobile أو مشكلة في بطاقة DNA"
                      className="w-full rounded-xl border border-white/15 bg-[#171717] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:border-[#D4AF37] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="cmp-order"
                      className="block text-xs text-[#94A3B8] mb-1.5"
                    >
                      مرجع البطاقة / معرف اللاعب (اختياري)
                    </label>
                    <input
                      id="cmp-order"
                      type="text"
                      value={orderCode}
                      onChange={(e) => setOrderCode(e.target.value.toUpperCase())}
                      placeholder="DNA-XXXXXX أو Player UID"
                      className="w-full rounded-xl border border-white/15 bg-[#171717] px-3.5 py-2.5 text-sm font-mono-tabular text-[#F8FAFC] focus:border-[#D4AF37] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="cmp-details"
                      className="block text-xs text-[#94A3B8] mb-1.5"
                    >
                      تفاصيل المشكلة
                    </label>
                    <textarea
                      id="cmp-details"
                      required
                      minLength={10}
                      rows={4}
                      value={details}
                      onChange={(e) => setDetails(e.target.value)}
                      placeholder="اشرح تفاصيل المشكلة، معرف اللاعب (UID)، أو رمز شهادة DNA..."
                      className="w-full rounded-xl border border-white/15 bg-[#171717] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:border-[#D4AF37] focus:outline-none"
                    />
                  </div>

                  {error && (
                    <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
                      {error}
                    </div>
                  )}

                  {successMsg && (
                    <div className="rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-3.5 py-2.5 text-xs text-[#D4AF37] flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>{successMsg}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#D4AF37] py-3 text-sm font-bold text-[#171717] hover:bg-[#E5C158] disabled:opacity-60 cursor-pointer"
                  >
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    <span>{submitting ? 'جاري التسجيل...' : 'إرسال الشكوى'}</span>
                  </button>
                </form>
              </div>

              {/* Notifications Panel */}
              <div className="rounded-2xl krypton-surface p-4 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Bell className="h-4 w-4 text-[#F5F1E6]" />
                    <h3 className="font-display text-base font-bold text-[#F8FAFC]">
                      الإشعارات ({unreadNotesCount} غير مقروءة)
                    </h3>
                  </div>
                  {unreadNotesCount > 0 && (
                    <button
                      type="button"
                      onClick={() => void handleMarkAllRead()}
                      className="text-xs text-[#D4AF37] hover:underline cursor-pointer"
                    >
                      تحديد الكل كمقروء
                    </button>
                  )}
                </div>

                {notifications.length === 0 ? (
                  <p className="text-xs text-[#94A3B8]">
                    لا توجد إشعارات بعد. ستظهر هنا إشعارات ردود الإدارة على شكاواك
                    وتحديثات النقاط والإحالات.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto">
                    {notifications.map((note) => (
                      <div
                        key={note.id}
                        className={`rounded-xl border p-3 text-xs space-y-1 ${
                          note.read
                            ? 'border-white/10 bg-[#171717]/60'
                            : 'border-[#D4AF37]/50 bg-[#D4AF37]/10'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#F8FAFC]">
                            {note.title}
                          </span>
                          {!note.read && (
                            <span className="text-[10px] font-semibold text-[#D4AF37]">
                              جديد
                            </span>
                          )}
                        </div>
                        <p className="text-[#94A3B8]">{note.body}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Right: User's Complaints List + Conversation Threads */}
            <div className="lg:col-span-7 min-w-0 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-lg font-bold text-[#F8FAFC]">
                  شكاواي ومتابعة الردود ({complaints.length})
                </h3>
                {loadingList && (
                  <Loader2 className="h-4 w-4 animate-spin text-[#D4AF37]" />
                )}
              </div>

              {complaints.length === 0 ? (
                <div className="rounded-2xl krypton-surface p-6 sm:p-8 text-center text-sm text-[#94A3B8]">
                  لم تقم بإرسال أي شكوى بعد. يمكنك إرسال شكوى من النموذج المجاور وسيقوم
                  النظام بتسجيلها وإصدار رد استلام فوري.
                </div>
              ) : (
                <div className="space-y-4">
                  {complaints.map((c) => {
                    const statusMeta = STATUS_LABELS[c.status];
                    return (
                      <div
                        key={c.id}
                        className="rounded-2xl krypton-surface-elevated p-4 sm:p-6 space-y-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-white/10 pb-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-mono-tabular font-bold text-[#D4AF37]">
                                {c.complaintCode}
                              </span>
                              {c.orderCode && (
                                <span className="font-mono-tabular text-[#F5F1E6]">
                                  · {c.orderCode}
                                </span>
                              )}
                              {c.unreadByUser && (
                                <span className="text-[#D4AF37] font-bold">
                                  · رد جديد من الإدارة
                                </span>
                              )}
                            </div>
                            <h4 className="mt-1 text-base font-bold text-[#F8FAFC]">
                              {c.title}
                            </h4>
                          </div>
                          <span
                            className={`text-xs font-semibold ${statusMeta.colorClass}`}
                          >
                            {statusMeta.label}
                          </span>
                        </div>

                        <div className="space-y-2.5">
                          {c.messages.map((m) => (
                            <div
                              key={m.id}
                              className={`rounded-xl border p-3.5 text-xs space-y-1.5 ${
                                m.senderRole === 'admin'
                                  ? 'border-[#D4AF37]/40 bg-[#D4AF37]/10'
                                  : m.senderRole === 'ai'
                                  ? 'border-[#F5F1E6]/35 bg-[#F5F1E6]/10'
                                  : 'border-white/10 bg-[#171717]'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                                <span className="inline-flex items-center gap-1.5 font-bold text-[#F8FAFC]">
                                  {m.senderRole === 'admin' && (
                                    <ShieldCheck className="h-3.5 w-3.5 text-[#D4AF37]" />
                                  )}
                                  {m.senderRole === 'ai' && (
                                    <Bot className="h-3.5 w-3.5 text-[#F5F1E6]" />
                                  )}
                                  <span>{m.senderName}</span>
                                </span>
                                <span className="text-[#94A3B8] font-mono-tabular">
                                  {new Date(m.createdAt).toLocaleString()}
                                </span>
                              </div>
                              <p className="whitespace-pre-wrap leading-relaxed text-[#F8FAFC]">
                                {m.body}
                              </p>
                            </div>
                          ))}
                        </div>

                        {c.status !== 'closed' && (
                          <div className="flex flex-col sm:flex-row gap-2 pt-2">
                            <input
                              type="text"
                              value={replyTextMap[c.id] || ''}
                              onChange={(e) =>
                                setReplyTextMap((prev) => ({
                                  ...prev,
                                  [c.id]: e.target.value,
                                }))
                              }
                              placeholder="أضف متابعة أو توضيحاً للإدارة..."
                              className="flex-1 min-w-0 min-h-[44px] rounded-xl border border-white/15 bg-[#171717] px-3.5 py-2 text-xs text-[#F8FAFC] focus:border-[#D4AF37] focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={sendingFollowUpId === c.id}
                              onClick={() => void handleSendFollowUp(c.id)}
                              className="min-h-[44px] rounded-xl bg-[#1F1F1F] border border-white/15 px-4 py-2 text-xs font-semibold text-[#F8FAFC] hover:border-[#D4AF37] cursor-pointer"
                            >
                              إرسال
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
