import {
  CheckCircle2,
  Loader2,
  MailPlus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiUrl, getAuthHeaders, readJsonSafe } from '../lib/api.ts';
import { formatAlgiersDate, formatAlgiersDateTime } from '../lib/dateTime.ts';
import type {
  AdminAllowlistEntry,
  AdminPermission,
  AdminRole,
} from '../types/krypton.ts';

interface AdminAdminsManagerProps {
  authToken: string | null;
  currentAdminEmail: string | null;
  currentAdminRole: AdminRole | null | undefined;
}

type ConfirmActionState =
  | { type: 'suspend'; entry: AdminAllowlistEntry }
  | { type: 'reactivate'; entry: AdminAllowlistEntry }
  | { type: 'revoke'; entry: AdminAllowlistEntry }
  | null;

const ROLE_LABELS: Record<AdminRole, string> = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  moderator: 'Moderator',
};

export function AdminAdminsManager({
  authToken,
  currentAdminEmail,
  currentAdminRole,
}: AdminAdminsManagerProps) {
  const [admins, setAdmins] = useState<AdminAllowlistEntry[]>([]);
  const [ownerEmails, setOwnerEmails] = useState<string[]>([]);
  const [allPermissions, setAllPermissions] = useState<AdminPermission[]>([]);
  const [defaultRolePerms, setDefaultRolePerms] = useState<
    Record<AdminRole, AdminPermission[]>
  >({
    super_admin: [],
    admin: [],
    moderator: [],
  });
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | AdminRole>('all');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'active' | 'pending_invite' | 'revoked' | 'suspended'
  >('all');

  // Invite form
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<AdminRole>('admin');
  const [invitePerms, setInvitePerms] = useState<AdminPermission[]>([]);

  // Edit role/permissions drawer modal
  const [editingEntry, setEditingEntry] = useState<AdminAllowlistEntry | null>(
    null
  );
  const [editRole, setEditRole] = useState<AdminRole>('admin');
  const [editPerms, setEditPerms] = useState<AdminPermission[]>([]);

  // Confirmation modal
  const [confirmAction, setConfirmAction] = useState<ConfirmActionState>(null);

  const permsInitializedRef = useRef(false);

  const loadAdmins = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(apiUrl('/api/admin/admins'), {
        cache: 'no-store',
        credentials: 'include',
        headers: getAuthHeaders(authToken),
      });
      const parsed = await readJsonSafe<{
        admins?: AdminAllowlistEntry[];
        ownerEmails?: string[];
        allPermissions?: AdminPermission[];
        defaultRolePermissions?: Record<AdminRole, AdminPermission[]>;
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data?.admins) {
        setError(parsed.error || 'تعذّر تحميل قائمة المشرفين.');
        return;
      }
      setAdmins(parsed.data.admins);
      setOwnerEmails(parsed.data.ownerEmails || []);
      if (parsed.data.allPermissions) {
        setAllPermissions(parsed.data.allPermissions);
      }
      if (parsed.data.defaultRolePermissions) {
        setDefaultRolePerms(parsed.data.defaultRolePermissions);
        if (!permsInitializedRef.current) {
          permsInitializedRef.current = true;
          setInvitePerms(parsed.data.defaultRolePermissions[inviteRole] || []);
        }
      }
    } catch {
      setError('تعذّر الاتصال بخادم إدارة المشرفين.');
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authToken]);

  useEffect(() => {
    void loadAdmins();
  }, [loadAdmins]);

  const handleRolePresetChange = (nextRole: AdminRole) => {
    setInviteRole(nextRole);
    setInvitePerms(defaultRolePerms[nextRole] || []);
  };

  const toggleInvitePerm = (perm: AdminPermission) => {
    setInvitePerms((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const toggleEditPerm = (perm: AdminPermission) => {
    setEditPerms((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      const res = await fetch(apiUrl('/api/admin/admins/invite'), {
        method: 'POST',
        cache: 'no-store',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          email: inviteEmail.trim(),
          adminRole: inviteRole,
          permissions: inviteRole === 'super_admin' ? undefined : invitePerms,
        }),
      });
      const parsed = await readJsonSafe<{
        message?: string;
        error?: string;
      }>(res);
      if (!parsed.ok) {
        setError(parsed.error || 'تعذّر إرسال دعوة المشرف.');
        return;
      }
      setNotice(parsed.data?.message || 'تمت دعوة المشرف بنجاح.');
      setInviteEmail('');
      await loadAdmins();
    } catch {
      setError('تعذّر إرسال دعوة المشرف.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendInvite = async (entry: AdminAllowlistEntry) => {
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      const res = await fetch(
        apiUrl(`/api/admin/admins/${encodeURIComponent(entry.id)}/resend-invite`),
        {
          method: 'POST',
          cache: 'no-store',
          headers: getAuthHeaders(authToken),
          credentials: 'include',
        }
      );
      const parsed = await readJsonSafe<{ message?: string; error?: string }>(
        res
      );
      if (!parsed.ok) {
        setError(parsed.error || 'تعذّر إعادة إرسال الدعوة.');
        return;
      }
      setNotice(parsed.data?.message || 'تمت إعادة إرسال الدعوة.');
      await loadAdmins();
    } catch {
      setError('تعذّر إعادة إرسال الدعوة.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveRoleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEntry) return;
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      const res = await fetch(
        apiUrl(`/api/admin/admins/${encodeURIComponent(editingEntry.id)}`),
        {
          method: 'PATCH',
          cache: 'no-store',
          headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
          credentials: 'include',
          body: JSON.stringify({
            adminRole: editRole,
            permissions: editRole === 'super_admin' ? undefined : editPerms,
          }),
        }
      );
      const parsed = await readJsonSafe<{ error?: string }>(res);
      if (!parsed.ok) {
        setError(parsed.error || 'تعذّر تحديث صلاحيات المشرف.');
        return;
      }
      setNotice(`تم تحديث صلاحيات ${editingEntry.email} بنجاح.`);
      setEditingEntry(null);
      await loadAdmins();
    } catch {
      setError('تعذّر حفظ الصلاحيات.');
    } finally {
      setSubmitting(false);
    }
  };

  const executeConfirmedAction = async () => {
    if (!confirmAction) return;
    setError(null);
    setNotice(null);
    setSubmitting(true);
    const { type, entry } = confirmAction;
    try {
      if (type === 'revoke') {
        const res = await fetch(
          apiUrl(`/api/admin/admins/${encodeURIComponent(entry.id)}`),
          {
            method: 'DELETE',
            cache: 'no-store',
            headers: getAuthHeaders(authToken),
            credentials: 'include',
          }
        );
        const parsed = await readJsonSafe<{ error?: string }>(res);
        if (!parsed.ok) {
          setError(parsed.error || 'تعذّر سحب الصلاحيات.');
          return;
        }
        setNotice(`تم سحب صلاحيات الإدارة من ${entry.email}.`);
      } else {
        const nextStatus = type === 'suspend' ? 'suspended' : 'active';
        const res = await fetch(
          apiUrl(`/api/admin/admins/${encodeURIComponent(entry.id)}`),
          {
            method: 'PATCH',
            cache: 'no-store',
            headers: getAuthHeaders(authToken, {
              'Content-Type': 'application/json',
            }),
            credentials: 'include',
            body: JSON.stringify({ accountStatus: nextStatus }),
          }
        );
        const parsed = await readJsonSafe<{ error?: string }>(res);
        if (!parsed.ok) {
          setError(parsed.error || 'تعذّر تحديث حالة حساب المشرف.');
          return;
        }
        setNotice(
          nextStatus === 'suspended'
            ? `تم تعليق صلاحية ${entry.email}.`
            : `تم تفعيل صلاحية ${entry.email}.`
        );
      }
      setConfirmAction(null);
      await loadAdmins();
    } catch {
      setError('حدث خطأ أثناء تنفيذ الإجراء.');
    } finally {
      setSubmitting(false);
    }
  };

  const activeSuperAdminCount = admins.filter(
    (a) =>
      a.adminRole === 'super_admin' &&
      a.inviteStatus === 'active' &&
      a.accountStatus === 'active'
  ).length;

  const filteredAdmins = admins.filter((a) => {
    if (roleFilter !== 'all' && a.adminRole !== roleFilter) return false;
    if (statusFilter === 'suspended' && a.accountStatus !== 'suspended') {
      return false;
    }
    if (
      statusFilter !== 'all' &&
      statusFilter !== 'suspended' &&
      a.inviteStatus !== statusFilter
    ) {
      return false;
    }
    if (
      search.trim() &&
      !a.email.toLowerCase().includes(search.trim().toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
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

      {/* Invite New Admin Form */}
      <form
        onSubmit={handleInviteSubmit}
        className="rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-bold text-[#F8FAFC] flex items-center gap-2">
              <MailPlus className="h-4 w-4 text-[#00E5FF]" />
              <span>Invite Admin or Moderator by Verified Email</span>
            </h3>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Invited accounts receive a signed invitation email and activate automatically when they sign in with a verified email.
            </p>
          </div>
          {ownerEmails.length > 0 && (
            <div className="text-[11px] font-mono-tabular text-[#94A3B8]">
              Bootstrap Owner: {ownerEmails.join(', ')}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6">
            <label className="block text-xs text-[#94A3B8] mb-1">
              Admin Email Address
            </label>
            <input
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="moderator@krypton-ff.dz"
              className="w-full rounded-xl border border-white/10 bg-[#080B16] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none"
            />
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs text-[#94A3B8] mb-1">
              Admin Role
            </label>
            <select
              value={inviteRole}
              onChange={(e) =>
                handleRolePresetChange(e.target.value as AdminRole)
              }
              className="w-full rounded-xl border border-white/10 bg-[#080B16] px-3 py-2.5 text-sm text-[#F8FAFC]"
            >
              {currentAdminRole === 'super_admin' && (
                <option value="super_admin">Super Admin (Full)</option>
              )}
              <option value="admin">Admin</option>
              <option value="moderator">Moderator</option>
            </select>
          </div>

          <div className="md:col-span-3 flex items-end">
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-[#00E5FF] py-2.5 px-4 text-sm font-bold text-[#080B16] hover:bg-[#38EEFF] disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <MailPlus className="h-4 w-4" />
              )}
              <span>Send Invite</span>
            </button>
          </div>
        </div>

        {inviteRole !== 'super_admin' && allPermissions.length > 0 && (
          <div className="pt-2 border-t border-white/10">
            <p className="text-xs text-[#94A3B8] mb-2">
              Granular Section Permissions ({invitePerms.length} selected)
            </p>
            <div className="grid grid-cols-1 min-[360px]:grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2">
              {allPermissions.map((perm) => (
                <label
                  key={perm}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-2 min-h-[38px] text-[11px] text-[#F8FAFC] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={invitePerms.includes(perm)}
                    onChange={() => toggleInvitePerm(perm)}
                    className="accent-[#00E5FF]"
                  />
                  <span className="truncate">{perm.replace('_', ' ')}</span>
                </label>
              ))}
            </div>
          </div>
        )}
      </form>

      {/* Search & Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:flex-1 sm:min-w-[220px] sm:max-w-sm">
          <Search className="h-4 w-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by admin email..."
            className="w-full min-h-[42px] rounded-xl border border-white/10 bg-[#080B16] pl-9 pr-3 py-2 text-xs text-[#F8FAFC]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as 'all' | AdminRole)}
            className="rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-xs text-[#F8FAFC]"
          >
            <option value="all">All Roles</option>
            <option value="super_admin">Super Admin</option>
            <option value="admin">Admin</option>
            <option value="moderator">Moderator</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(
                e.target.value as
                  | 'all'
                  | 'active'
                  | 'pending_invite'
                  | 'revoked'
                  | 'suspended'
              )
            }
            className="rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-xs text-[#F8FAFC]"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="pending_invite">Pending Invite</option>
            <option value="suspended">Suspended</option>
            <option value="revoked">Revoked</option>
          </select>

          <button
            type="button"
            onClick={() => void loadAdmins()}
            className="rounded-xl border border-white/10 bg-[#0E1326] px-3 py-2 text-xs text-[#F8FAFC] hover:border-[#E2E8F0] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Admins Table */}
      <div className="rounded-xl border border-white/10 bg-[#0E1326] overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-[#94A3B8] flex items-center justify-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin text-[#00E5FF]" />
            <span>Loading admin access control list...</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 bg-[#080B16] text-[#94A3B8]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Admin Email</th>
                  <th className="px-4 py-3 font-semibold">Role & Perms</th>
                  <th className="px-4 py-3 font-semibold">Invite Status</th>
                  <th className="px-4 py-3 font-semibold">Account</th>
                  <th className="px-4 py-3 font-semibold">Added / Last Login</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {filteredAdmins.map((entry) => {
                  const isSelf =
                    entry.email.toLowerCase() ===
                    currentAdminEmail?.toLowerCase();
                  const isLastSuper =
                    entry.adminRole === 'super_admin' &&
                    entry.inviteStatus === 'active' &&
                    entry.accountStatus === 'active' &&
                    activeSuperAdminCount <= 1;
                  const canManageTarget =
                    !isSelf &&
                    (entry.adminRole !== 'super_admin' ||
                      currentAdminRole === 'super_admin');

                  return (
                    <tr key={entry.id} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-3">
                        <div className="font-mono-tabular font-semibold text-[#F8FAFC]">
                          {entry.email}
                          {isSelf && (
                            <span className="ml-2 text-[10px] text-[#00E5FF]">
                              (You)
                            </span>
                          )}
                        </div>
                        {entry.invitedByEmail && (
                          <div className="text-[11px] text-[#94A3B8]">
                            Invited by {entry.invitedByEmail}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#E2E8F0]">
                          {ROLE_LABELS[entry.adminRole]}
                        </div>
                        <div className="text-[11px] text-[#94A3B8] font-mono-tabular">
                          {entry.adminRole === 'super_admin'
                            ? `All ${allPermissions.length || 20} sections`
                            : `${entry.permissions.length} sections`}
                        </div>
                      </td>

                      <td className="px-4 py-3 font-mono-tabular">
                        <span
                          className={
                            entry.inviteStatus === 'active'
                              ? 'text-[#00E5FF]'
                              : entry.inviteStatus === 'pending_invite'
                              ? 'text-amber-300'
                              : 'text-red-300'
                          }
                        >
                          {entry.inviteStatus.replace('_', ' ')}
                        </span>
                      </td>

                      <td className="px-4 py-3 font-mono-tabular">
                        <span
                          className={
                            entry.accountStatus === 'active'
                              ? 'text-[#00E5FF]'
                              : 'text-red-300'
                          }
                        >
                          {entry.accountStatus}
                        </span>
                      </td>

                      <td className="px-4 py-3 font-mono-tabular text-[11px] text-[#94A3B8]">
                        <div>Added: {formatAlgiersDate(entry.addedAt)}</div>
                        <div>
                          Login:{' '}
                          {entry.lastLoginAt
                            ? formatAlgiersDateTime(entry.lastLoginAt, {
                                includeSeconds: false,
                                includeTz: true,
                              })
                            : 'Never'}
                        </div>
                      </td>

                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          {isLastSuper && (
                            <span className="text-[10px] text-amber-300 mr-1">
                              Protected Owner
                            </span>
                          )}
                          {entry.inviteStatus === 'pending_invite' && (
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => void handleResendInvite(entry)}
                              className="rounded-lg border border-[#E2E8F0]/35 px-2.5 py-1 text-[11px] text-[#E2E8F0] hover:bg-[#E2E8F0]/10 cursor-pointer"
                            >
                              Resend
                            </button>
                          )}
                          {canManageTarget && entry.inviteStatus !== 'revoked' && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingEntry(entry);
                                setEditRole(entry.adminRole);
                                setEditPerms(entry.permissions);
                              }}
                              className="rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-[#F8FAFC] hover:border-[#00E5FF] cursor-pointer"
                            >
                              Edit Role
                            </button>
                          )}
                          {canManageTarget &&
                            !isLastSuper &&
                            entry.inviteStatus !== 'revoked' && (
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmAction({
                                    type:
                                      entry.accountStatus === 'active'
                                        ? 'suspend'
                                        : 'reactivate',
                                    entry,
                                  })
                                }
                                className={`rounded-lg border px-2.5 py-1 text-[11px] inline-flex items-center gap-1 cursor-pointer ${
                                  entry.accountStatus === 'active'
                                    ? 'border-amber-400/35 text-amber-300 hover:bg-amber-500/10'
                                    : 'border-[#00E5FF]/35 text-[#00E5FF] hover:bg-[#00E5FF]/10'
                                }`}
                              >
                                {entry.accountStatus === 'active' ? (
                                  <>
                                    <UserX className="h-3 w-3" />
                                    <span>Suspend</span>
                                  </>
                                ) : (
                                  <>
                                    <UserCheck className="h-3 w-3" />
                                    <span>Activate</span>
                                  </>
                                )}
                              </button>
                            )}
                          {canManageTarget && !isLastSuper && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmAction({ type: 'revoke', entry })
                              }
                              className="rounded-lg border border-red-400/35 px-2.5 py-1 text-[11px] text-red-300 hover:bg-red-500/10 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" />
                              <span>
                                {entry.inviteStatus === 'revoked'
                                  ? 'Delete'
                                  : 'Revoke'}
                              </span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Edit Role & Permissions Modal */}
      {editingEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form
            onSubmit={handleSaveRoleEdit}
            className="w-full max-w-lg max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-[#080B16] p-4 sm:p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-display text-sm font-bold text-[#F8FAFC] flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#00E5FF]" />
                <span>Edit Access · {editingEntry.email}</span>
              </h4>
            </div>
            <div>
              <label className="block text-xs text-[#94A3B8] mb-1">Role</label>
              <select
                value={editRole}
                onChange={(e) => {
                  const next = e.target.value as AdminRole;
                  setEditRole(next);
                  setEditPerms(defaultRolePerms[next] || []);
                }}
                className="w-full rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-sm text-[#F8FAFC]"
              >
                {currentAdminRole === 'super_admin' && (
                  <option value="super_admin">Super Admin</option>
                )}
                <option value="admin">Admin</option>
                <option value="moderator">Moderator</option>
              </select>
            </div>
            {editRole !== 'super_admin' && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-52 overflow-y-auto">
                {allPermissions.map((perm) => (
                  <label
                    key={perm}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-1.5 text-[11px] text-[#F8FAFC] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={editPerms.includes(perm)}
                      onChange={() => toggleEditPerm(perm)}
                      className="accent-[#00E5FF]"
                    />
                    <span>{perm.replace('_', ' ')}</span>
                  </label>
                ))}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingEntry(null)}
                className="rounded-xl border border-white/10 px-4 py-2 text-xs text-[#94A3B8] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-xl bg-[#00E5FF] px-4 py-2 text-xs font-bold text-[#080B16] cursor-pointer"
              >
                {submitting ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirmation Modal */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-[#080B16] p-4 sm:p-5 space-y-4">
            <h4 className="font-display text-base font-bold text-[#F8FAFC]">
              Confirm Admin Security Action
            </h4>
            <p className="text-xs leading-relaxed text-[#94A3B8]">
              {confirmAction.type === 'revoke'
                ? `Are you sure you want to revoke administrative access for ${confirmAction.entry.email}? This action is recorded in the immutable audit log.`
                : confirmAction.type === 'suspend'
                ? `Suspend admin privileges for ${confirmAction.entry.email}? They will immediately lose access to /admin and /api/admin/*.`
                : `Reactivate admin access for ${confirmAction.entry.email}?`}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="rounded-xl border border-white/10 px-4 py-2 text-xs text-[#94A3B8] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void executeConfirmedAction()}
                className={`rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
                  confirmAction.type === 'reactivate'
                    ? 'bg-[#00E5FF] text-[#080B16]'
                    : 'bg-red-500 text-white'
                }`}
              >
                {submitting ? 'Processing...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
