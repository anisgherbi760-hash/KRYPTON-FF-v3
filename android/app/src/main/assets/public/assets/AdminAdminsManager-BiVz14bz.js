import { r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import { L as Search, M as ShieldAlert, V as RefreshCw, _n as require_react, d as UserX, f as UserCheck, it as MailPlus, j as ShieldCheck, lt as LoaderCircle, qt as CircleCheck, y as Trash2 } from "./vendor-icons-BDpXabJv.js";
import { A as apiUrl, M as getAuthHeaders, P as readJsonSafe } from "./index-Dlnp3fb6.js";
import { t as require_jsx_runtime } from "./vendor-react-D7WaWjj5.js";
// src/components/AdminAdminsManager.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
var ROLE_LABELS = {
	super_admin: "Super Admin",
	admin: "Admin",
	moderator: "Moderator"
};
function AdminAdminsManager({ authToken, currentAdminEmail, currentAdminRole }) {
	const [admins, setAdmins] = (0, import_react.useState)([]);
	const [ownerEmails, setOwnerEmails] = (0, import_react.useState)([]);
	const [allPermissions, setAllPermissions] = (0, import_react.useState)([]);
	const [defaultRolePerms, setDefaultRolePerms] = (0, import_react.useState)({
		super_admin: [],
		admin: [],
		moderator: []
	});
	const [loading, setLoading] = (0, import_react.useState)(true);
	const [submitting, setSubmitting] = (0, import_react.useState)(false);
	const [error, setError] = (0, import_react.useState)(null);
	const [notice, setNotice] = (0, import_react.useState)(null);
	const [search, setSearch] = (0, import_react.useState)("");
	const [roleFilter, setRoleFilter] = (0, import_react.useState)("all");
	const [statusFilter, setStatusFilter] = (0, import_react.useState)("all");
	const [inviteEmail, setInviteEmail] = (0, import_react.useState)("");
	const [inviteRole, setInviteRole] = (0, import_react.useState)("admin");
	const [invitePerms, setInvitePerms] = (0, import_react.useState)([]);
	const [editingEntry, setEditingEntry] = (0, import_react.useState)(null);
	const [editRole, setEditRole] = (0, import_react.useState)("admin");
	const [editPerms, setEditPerms] = (0, import_react.useState)([]);
	const [confirmAction, setConfirmAction] = (0, import_react.useState)(null);
	const permsInitializedRef = (0, import_react.useRef)(false);
	const loadAdmins = (0, import_react.useCallback)(async () => {
		setLoading(true);
		setError(null);
		try {
			const res = await fetch(apiUrl("/api/admin/admins"), {
				cache: "no-store",
				credentials: "include",
				headers: getAuthHeaders(authToken)
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok || !parsed.data?.admins) {
				setError(parsed.error || "تعذّر تحميل قائمة المشرفين.");
				return;
			}
			setAdmins(parsed.data.admins);
			setOwnerEmails(parsed.data.ownerEmails || []);
			if (parsed.data.allPermissions) setAllPermissions(parsed.data.allPermissions);
			if (parsed.data.defaultRolePermissions) {
				setDefaultRolePerms(parsed.data.defaultRolePermissions);
				if (!permsInitializedRef.current) {
					permsInitializedRef.current = true;
					setInvitePerms(parsed.data.defaultRolePermissions[inviteRole] || []);
				}
			}
		} catch {
			setError("تعذّر الاتصال بخادم إدارة المشرفين.");
		} finally {
			setLoading(false);
		}
	}, [authToken]);
	(0, import_react.useEffect)(() => {
		loadAdmins();
	}, [loadAdmins]);
	const handleRolePresetChange = (nextRole) => {
		setInviteRole(nextRole);
		setInvitePerms(defaultRolePerms[nextRole] || []);
	};
	const toggleInvitePerm = (perm) => {
		setInvitePerms((prev) => prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]);
	};
	const toggleEditPerm = (perm) => {
		setEditPerms((prev) => prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]);
	};
	const handleInviteSubmit = async (e) => {
		e.preventDefault();
		setError(null);
		setNotice(null);
		setSubmitting(true);
		try {
			const res = await fetch(apiUrl("/api/admin/admins/invite"), {
				method: "POST",
				cache: "no-store",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				credentials: "include",
				body: JSON.stringify({
					email: inviteEmail.trim(),
					adminRole: inviteRole,
					permissions: inviteRole === "super_admin" ? void 0 : invitePerms
				})
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok) {
				setError(parsed.error || "تعذّر إرسال دعوة المشرف.");
				return;
			}
			setNotice(parsed.data?.message || "تمت دعوة المشرف بنجاح.");
			setInviteEmail("");
			await loadAdmins();
		} catch {
			setError("تعذّر إرسال دعوة المشرف.");
		} finally {
			setSubmitting(false);
		}
	};
	const handleResendInvite = async (entry) => {
		setError(null);
		setNotice(null);
		setSubmitting(true);
		try {
			const res = await fetch(apiUrl(`/api/admin/admins/${encodeURIComponent(entry.id)}/resend-invite`), {
				method: "POST",
				cache: "no-store",
				headers: getAuthHeaders(authToken),
				credentials: "include"
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok) {
				setError(parsed.error || "تعذّر إعادة إرسال الدعوة.");
				return;
			}
			setNotice(parsed.data?.message || "تمت إعادة إرسال الدعوة.");
			await loadAdmins();
		} catch {
			setError("تعذّر إعادة إرسال الدعوة.");
		} finally {
			setSubmitting(false);
		}
	};
	const handleSaveRoleEdit = async (e) => {
		e.preventDefault();
		if (!editingEntry) return;
		setError(null);
		setNotice(null);
		setSubmitting(true);
		try {
			const res = await fetch(apiUrl(`/api/admin/admins/${encodeURIComponent(editingEntry.id)}`), {
				method: "PATCH",
				cache: "no-store",
				headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
				credentials: "include",
				body: JSON.stringify({
					adminRole: editRole,
					permissions: editRole === "super_admin" ? void 0 : editPerms
				})
			});
			const parsed = await readJsonSafe(res);
			if (!parsed.ok) {
				setError(parsed.error || "تعذّر تحديث صلاحيات المشرف.");
				return;
			}
			setNotice(`تم تحديث صلاحيات ${editingEntry.email} بنجاح.`);
			setEditingEntry(null);
			await loadAdmins();
		} catch {
			setError("تعذّر حفظ الصلاحيات.");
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
			if (type === "revoke") {
				const res = await fetch(apiUrl(`/api/admin/admins/${encodeURIComponent(entry.id)}`), {
					method: "DELETE",
					cache: "no-store",
					headers: getAuthHeaders(authToken),
					credentials: "include"
				});
				const parsed = await readJsonSafe(res);
				if (!parsed.ok) {
					setError(parsed.error || "تعذّر سحب الصلاحيات.");
					return;
				}
				setNotice(`تم سحب صلاحيات الإدارة من ${entry.email}.`);
			} else {
				const nextStatus = type === "suspend" ? "suspended" : "active";
				const res = await fetch(apiUrl(`/api/admin/admins/${encodeURIComponent(entry.id)}`), {
					method: "PATCH",
					cache: "no-store",
					headers: getAuthHeaders(authToken, { "Content-Type": "application/json" }),
					credentials: "include",
					body: JSON.stringify({ accountStatus: nextStatus })
				});
				const parsed = await readJsonSafe(res);
				if (!parsed.ok) {
					setError(parsed.error || "تعذّر تحديث حالة حساب المشرف.");
					return;
				}
				setNotice(nextStatus === "suspended" ? `تم تعليق صلاحية ${entry.email}.` : `تم تفعيل صلاحية ${entry.email}.`);
			}
			setConfirmAction(null);
			await loadAdmins();
		} catch {
			setError("حدث خطأ أثناء تنفيذ الإجراء.");
		} finally {
			setSubmitting(false);
		}
	};
	const activeSuperAdminCount = admins.filter((a) => a.adminRole === "super_admin" && a.inviteStatus === "active" && a.accountStatus === "active").length;
	const filteredAdmins = admins.filter((a) => {
		if (roleFilter !== "all" && a.adminRole !== roleFilter) return false;
		if (statusFilter === "suspended" && a.accountStatus !== "suspended") return false;
		if (statusFilter !== "all" && statusFilter !== "suspended" && a.inviteStatus !== statusFilter) return false;
		if (search.trim() && !a.email.toLowerCase().includes(search.trim().toLowerCase())) return false;
		return true;
	});
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-6",
		children: [
			error && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-xl border border-red-400/35 bg-red-500/10 px-4 py-3 text-xs text-red-200 flex items-center gap-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldAlert, { className: "h-4 w-4 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: error })]
			}),
			notice && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-4 py-3 text-xs text-[#00E5FF] flex items-center gap-2",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CircleCheck, { className: "h-4 w-4 shrink-0" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: notice })]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
				onSubmit: handleInviteSubmit,
				className: "rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-4",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap items-center justify-between gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", {
							className: "font-display text-sm font-bold text-[#F8FAFC] flex items-center gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(MailPlus, { className: "h-4 w-4 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Invite Admin or Moderator by Verified Email" })]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-xs text-[#94A3B8] mt-0.5",
							children: "Invited accounts receive a signed invitation email and activate automatically when they sign in with a verified email."
						})] }), ownerEmails.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "text-[11px] font-mono-tabular text-[#94A3B8]",
							children: ["Bootstrap Owner: ", ownerEmails.join(", ")]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-1 md:grid-cols-12 gap-3",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "md:col-span-6",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "block text-xs text-[#94A3B8] mb-1",
									children: "Admin Email Address"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "email",
									required: true,
									value: inviteEmail,
									onChange: (e) => setInviteEmail(e.target.value),
									placeholder: "moderator@krypton-ff.dz",
									className: "w-full rounded-xl border border-white/10 bg-[#080B16] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none"
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "md:col-span-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "block text-xs text-[#94A3B8] mb-1",
									children: "Admin Role"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
									value: inviteRole,
									onChange: (e) => handleRolePresetChange(e.target.value),
									className: "w-full rounded-xl border border-white/10 bg-[#080B16] px-3 py-2.5 text-sm text-[#F8FAFC]",
									children: [
										currentAdminRole === "super_admin" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
											value: "super_admin",
											children: "Super Admin (Full)"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
											value: "admin",
											children: "Admin"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
											value: "moderator",
											children: "Moderator"
										})
									]
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "md:col-span-3 flex items-end",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "submit",
									disabled: submitting,
									className: "w-full rounded-xl bg-[#00E5FF] py-2.5 px-4 text-sm font-bold text-[#080B16] hover:bg-[#38EEFF] disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer",
									children: [submitting ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-4 w-4 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(MailPlus, { className: "h-4 w-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Send Invite" })]
								})
							})
						]
					}),
					inviteRole !== "super_admin" && allPermissions.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "pt-2 border-t border-white/10",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
							className: "text-xs text-[#94A3B8] mb-2",
							children: [
								"Granular Section Permissions (",
								invitePerms.length,
								" selected)"
							]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "grid grid-cols-1 min-[360px]:grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2",
							children: allPermissions.map((perm) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: "inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-2 min-h-[38px] text-[11px] text-[#F8FAFC] cursor-pointer",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "checkbox",
									checked: invitePerms.includes(perm),
									onChange: () => toggleInvitePerm(perm),
									className: "accent-[#00E5FF]"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "truncate",
									children: perm.replace("_", " ")
								})]
							}, perm))
						})]
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex flex-wrap items-center justify-between gap-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "relative w-full sm:flex-1 sm:min-w-[220px] sm:max-w-sm",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Search, { className: "h-4 w-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						type: "text",
						value: search,
						onChange: (e) => setSearch(e.target.value),
						placeholder: "Filter by admin email...",
						className: "w-full min-h-[42px] rounded-xl border border-white/10 bg-[#080B16] pl-9 pr-3 py-2 text-xs text-[#F8FAFC]"
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex flex-wrap items-center gap-2",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
							value: roleFilter,
							onChange: (e) => setRoleFilter(e.target.value),
							className: "rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-xs text-[#F8FAFC]",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "all",
									children: "All Roles"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "super_admin",
									children: "Super Admin"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "admin",
									children: "Admin"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "moderator",
									children: "Moderator"
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
							value: statusFilter,
							onChange: (e) => setStatusFilter(e.target.value),
							className: "rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-xs text-[#F8FAFC]",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "all",
									children: "All Statuses"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "active",
									children: "Active"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "pending_invite",
									children: "Pending Invite"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "suspended",
									children: "Suspended"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "revoked",
									children: "Revoked"
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							onClick: () => void loadAdmins(),
							className: "rounded-xl border border-white/10 bg-[#0E1326] px-3 py-2 text-xs text-[#F8FAFC] hover:border-[#E2E8F0] inline-flex items-center gap-1.5 cursor-pointer",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: "h-3.5 w-3.5" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Refresh" })]
						})
					]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "rounded-xl border border-white/10 bg-[#0E1326] overflow-hidden",
				children: loading ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "p-8 text-center text-xs text-[#94A3B8] flex items-center justify-center gap-2",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "h-4 w-4 animate-spin text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Loading admin access control list..." })]
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "overflow-x-auto",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", {
						className: "w-full text-left text-xs",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", {
							className: "border-b border-white/10 bg-[#080B16] text-[#94A3B8]",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-4 py-3 font-semibold",
									children: "Admin Email"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-4 py-3 font-semibold",
									children: "Role & Perms"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-4 py-3 font-semibold",
									children: "Invite Status"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-4 py-3 font-semibold",
									children: "Account"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-4 py-3 font-semibold",
									children: "Added / Last Login"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", {
									className: "px-4 py-3 font-semibold text-right",
									children: "Actions"
								})
							] })
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", {
							className: "divide-y divide-white/10",
							children: filteredAdmins.map((entry) => {
								const isSelf = entry.email.toLowerCase() === currentAdminEmail?.toLowerCase();
								const isLastSuper = entry.adminRole === "super_admin" && entry.inviteStatus === "active" && entry.accountStatus === "active" && activeSuperAdminCount <= 1;
								const canManageTarget = !isSelf && (entry.adminRole !== "super_admin" || currentAdminRole === "super_admin");
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", {
									className: "hover:bg-white/[0.02]",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
											className: "px-4 py-3",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "font-mono-tabular font-semibold text-[#F8FAFC]",
												children: [entry.email, isSelf && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "ml-2 text-[10px] text-[#00E5FF]",
													children: "(You)"
												})]
											}), entry.invitedByEmail && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "text-[11px] text-[#94A3B8]",
												children: ["Invited by ", entry.invitedByEmail]
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
											className: "px-4 py-3",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "font-semibold text-[#E2E8F0]",
												children: ROLE_LABELS[entry.adminRole]
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
												className: "text-[11px] text-[#94A3B8] font-mono-tabular",
												children: entry.adminRole === "super_admin" ? `All ${allPermissions.length || 20} sections` : `${entry.permissions.length} sections`
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "px-4 py-3 font-mono-tabular",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: entry.inviteStatus === "active" ? "text-[#00E5FF]" : entry.inviteStatus === "pending_invite" ? "text-amber-300" : "text-red-300",
												children: entry.inviteStatus.replace("_", " ")
											})
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "px-4 py-3 font-mono-tabular",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: entry.accountStatus === "active" ? "text-[#00E5FF]" : "text-red-300",
												children: entry.accountStatus
											})
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", {
											className: "px-4 py-3 font-mono-tabular text-[11px] text-[#94A3B8]",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: ["Added: ", entry.addedAt.slice(0, 10)] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
												"Login:",
												" ",
												entry.lastLoginAt ? entry.lastLoginAt.slice(0, 16).replace("T", " ") : "Never"
											] })]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", {
											className: "px-4 py-3 text-right",
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "inline-flex flex-wrap items-center justify-end gap-1.5",
												children: [
													isLastSuper && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
														className: "text-[10px] text-amber-300 mr-1",
														children: "Protected Owner"
													}),
													entry.inviteStatus === "pending_invite" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
														type: "button",
														disabled: submitting,
														onClick: () => void handleResendInvite(entry),
														className: "rounded-lg border border-[#E2E8F0]/35 px-2.5 py-1 text-[11px] text-[#E2E8F0] hover:bg-[#E2E8F0]/10 cursor-pointer",
														children: "Resend"
													}),
													canManageTarget && entry.inviteStatus !== "revoked" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
														type: "button",
														onClick: () => {
															setEditingEntry(entry);
															setEditRole(entry.adminRole);
															setEditPerms(entry.permissions);
														},
														className: "rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-[#F8FAFC] hover:border-[#00E5FF] cursor-pointer",
														children: "Edit Role"
													}),
													canManageTarget && !isLastSuper && entry.inviteStatus !== "revoked" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
														type: "button",
														onClick: () => setConfirmAction({
															type: entry.accountStatus === "active" ? "suspend" : "reactivate",
															entry
														}),
														className: `rounded-lg border px-2.5 py-1 text-[11px] inline-flex items-center gap-1 cursor-pointer ${entry.accountStatus === "active" ? "border-amber-400/35 text-amber-300 hover:bg-amber-500/10" : "border-[#00E5FF]/35 text-[#00E5FF] hover:bg-[#00E5FF]/10"}`,
														children: entry.accountStatus === "active" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(UserX, { className: "h-3 w-3" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Suspend" })] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(UserCheck, { className: "h-3 w-3" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Activate" })] })
													}),
													canManageTarget && !isLastSuper && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
														type: "button",
														onClick: () => setConfirmAction({
															type: "revoke",
															entry
														}),
														className: "rounded-lg border border-red-400/35 px-2.5 py-1 text-[11px] text-red-300 hover:bg-red-500/10 inline-flex items-center gap-1 cursor-pointer",
														children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "h-3 w-3" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: entry.inviteStatus === "revoked" ? "Delete" : "Revoke" })]
													})
												]
											})
										})
									]
								}, entry.id);
							})
						})]
					})
				})
			}),
			editingEntry && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
					onSubmit: handleSaveRoleEdit,
					className: "w-full max-w-lg max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-[#080B16] p-4 sm:p-5 space-y-4",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "flex items-center justify-between",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h4", {
								className: "font-display text-sm font-bold text-[#F8FAFC] flex items-center gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, { className: "h-4 w-4 text-[#00E5FF]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: ["Edit Access · ", editingEntry.email] })]
							})
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
							className: "block text-xs text-[#94A3B8] mb-1",
							children: "Role"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
							value: editRole,
							onChange: (e) => {
								const next = e.target.value;
								setEditRole(next);
								setEditPerms(defaultRolePerms[next] || []);
							},
							className: "w-full rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-sm text-[#F8FAFC]",
							children: [
								currentAdminRole === "super_admin" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "super_admin",
									children: "Super Admin"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "admin",
									children: "Admin"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "moderator",
									children: "Moderator"
								})
							]
						})] }),
						editRole !== "super_admin" && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-52 overflow-y-auto",
							children: allPermissions.map((perm) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: "inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-1.5 text-[11px] text-[#F8FAFC] cursor-pointer",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "checkbox",
									checked: editPerms.includes(perm),
									onChange: () => toggleEditPerm(perm),
									className: "accent-[#00E5FF]"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: perm.replace("_", " ") })]
							}, perm))
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex justify-end gap-2 pt-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setEditingEntry(null),
								className: "rounded-xl border border-white/10 px-4 py-2 text-xs text-[#94A3B8] cursor-pointer",
								children: "Cancel"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "submit",
								disabled: submitting,
								className: "rounded-xl bg-[#00E5FF] px-4 py-2 text-xs font-bold text-[#080B16] cursor-pointer",
								children: submitting ? "Saving..." : "Save Changes"
							})]
						})
					]
				})
			}),
			confirmAction && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "w-full max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-[#080B16] p-4 sm:p-5 space-y-4",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h4", {
							className: "font-display text-base font-bold text-[#F8FAFC]",
							children: "Confirm Admin Security Action"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-xs leading-relaxed text-[#94A3B8]",
							children: confirmAction.type === "revoke" ? `Are you sure you want to revoke administrative access for ${confirmAction.entry.email}? This action is recorded in the immutable audit log.` : confirmAction.type === "suspend" ? `Suspend admin privileges for ${confirmAction.entry.email}? They will immediately lose access to /admin and /api/admin/*.` : `Reactivate admin access for ${confirmAction.entry.email}?`
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex justify-end gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => setConfirmAction(null),
								className: "rounded-xl border border-white/10 px-4 py-2 text-xs text-[#94A3B8] cursor-pointer",
								children: "Cancel"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								disabled: submitting,
								onClick: () => void executeConfirmedAction(),
								className: `rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${confirmAction.type === "reactivate" ? "bg-[#00E5FF] text-[#080B16]" : "bg-red-500 text-white"}`,
								children: submitting ? "Processing..." : "Confirm"
							})]
						})
					]
				})
			})
		]
	});
}
export { AdminAdminsManager };
