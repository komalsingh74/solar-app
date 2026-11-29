"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Check, Copy, Loader2, Mail, Pencil, Plus, Power, RefreshCw, Send, ShieldCheck, UserCheck, UserX, Users, X } from "lucide-react";
import { Avatar, Btn, Card, Chip, EmptyState, Field, Modal, PageHeader, SearchBox, StatCard, StatGrid, TableToolbar, Tabs, daysBetween, fmtDate, inputCls, type Tone } from "@/components/erp/erp-ui";
import DataPagination from "@/components/common/data-pagination";
import api from "@/lib/api";

type Role = { id: string; name: string; slug: string; description: string; permissions: string[]; isSystem: boolean; status: "Active" | "Inactive" };
type UserStatus = "Active" | "Invited" | "Inactive";
type User = { id: string; name: string; email: string; phone: string; roleId: string; role: { id: string; name: string; slug: string } | null; employeeId: string; status: UserStatus; lastLoginAt: string | null; invitedAt: string | null };
type StatusFilter = "all" | UserStatus;
type Draft = { name: string; email: string; phone: string; roleId: string };

const statusTone: Record<UserStatus, Tone> = { Active: "emerald", Invited: "sky", Inactive: "slate" };
const roleTones: Tone[] = ["indigo", "sky", "emerald", "amber", "red", "slate"];
const userStatus = (status: string): UserStatus => status === "Active" || status === "Invited" ? status : "Inactive";
const statusLabel: Record<UserStatus, string> = { Active: "Active", Invited: "Invited", Inactive: "Inactive" };
const prettyDate = (value: string | null) => value ? fmtDate(value.slice(0, 10)) : "—";
const lastSeen = (value: string | null) => {
  if (!value) return "Never logged in";
  const date = value.slice(0, 10);
  const days = daysBetween(date, new Date().toISOString().slice(0, 10));
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 30) return `${days} days ago`;
  return fmtDate(date);
};
const messageFor = (error: unknown) => {
  const e = error as { userMessage?: string; response?: { data?: { error?: { message?: string }; message?: string } } };
  return e.userMessage || e.response?.data?.error?.message || e.response?.data?.message || "The request could not be completed. Please try again.";
};
const readAllRoles = async () => {
  const first = await api.get("/roles", { params: { page: 1, limit: 100, status: "All", sort: "name", direction: "asc" } });
  const data = first.data?.data;
  if (!Array.isArray(data?.roles) || !Array.isArray(data?.permissionRegistry)) throw new Error("The server returned an invalid Role list.");
  const pages = Number(data.pagination?.pages) || 1;
  const rest = await Promise.all(Array.from({ length: pages - 1 }, (_, index) => api.get("/roles", { params: { page: index + 2, limit: 100, status: "All", sort: "name", direction: "asc" } })));
  return [...data.roles, ...rest.flatMap((response) => Array.isArray(response.data?.data?.roles) ? response.data.data.roles : [])].map((role) => ({
    id: String(role._id), name: role.name, slug: role.slug, description: role.description || "", permissions: Array.isArray(role.permissions) ? role.permissions : [], isSystem: role.isSystem === true, status: role.status,
  } satisfies Role));
};
const readAllUsers = async () => {
  const first = await api.get("/users", { params: { page: 1, limit: 100 } });
  const data = first.data?.data;
  if (!Array.isArray(data?.users)) throw new Error("The server returned an invalid User list.");
  const pages = Number(data.pagination?.pages) || 1;
  const rest = await Promise.all(Array.from({ length: pages - 1 }, (_, index) => api.get("/users", { params: { page: index + 2, limit: 100 } })));
  return [...data.users, ...rest.flatMap((response) => Array.isArray(response.data?.data?.users) ? response.data.data.users : [])].map((user) => ({ ...user, status: userStatus(user.status), roleId: user.roleId || "" } as User));
};

export default function UsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [currentUserId, setCurrentUserId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [requestError, setRequestError] = useState("");
  const [actionError, setActionError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [tab, setTab] = useState("all");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [dialogUser, setDialogUser] = useState<User | null | undefined>(undefined);
  const [inviteLink, setInviteLink] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [userRows, roleRows, meResponse] = await Promise.all([readAllUsers(), readAllRoles(), api.get("/users/me")]);
        if (!active) return;
        setUsers(userRows);
        setRoles(roleRows);
        setCurrentUserId(String(meResponse.data?.data?.user?.id || meResponse.data?.data?.user?._id || ""));
        setRequestError("");
      } catch (error) {
        if (active) setRequestError(messageFor(error));
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [refreshKey]);
  const refresh = () => { setLoading(true); setRequestError(""); setRefreshKey((value) => value + 1); };

  const counts = useMemo(() => ({
    Active: users.filter((user) => user.status === "Active").length,
    Invited: users.filter((user) => user.status === "Invited").length,
    Inactive: users.filter((user) => user.status === "Inactive").length,
  }), [users]);
  const visible = useMemo(() => users.filter((user) => {
    if (tab !== "all" && user.roleId !== tab) return false;
    if (status !== "all" && user.status !== status) return false;
    const q = query.trim().toLowerCase();
    return !q || `${user.name} ${user.email} ${user.phone} ${user.role?.name || ""}`.toLowerCase().includes(q);
  }), [users, tab, status, query]);
  const pageSize = 10;
  const pages = Math.max(1, Math.ceil(visible.length / pageSize));
  const currentPage = Math.min(page, pages);
  const pageItems = visible.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const roleTabs = [{ key: "all", label: "All", count: users.length }, ...roles.map((role) => ({ key: role.id, label: role.name, count: users.filter((user) => user.roleId === role.id).length }))];
  const activeRoles = roles.filter((role) => role.status === "Active" && !role.isSystem && role.slug !== "super-admin");

  const showInvite = (token: string) => {
    setInviteLink(`${window.location.origin}/accept-invite?token=${encodeURIComponent(token)}`);
    setNotice("Invitation link created. Share it with the user so they can set a password and activate their account.");
    setDialogUser(undefined);
    setLoading(true);
    setRefreshKey((value) => value + 1);
  };
  const resend = async (user: User) => {
    setSaving(true);
    setActionError("");
    try {
      const response = await api.post(`/users/${user.id}/resend-invitation`);
      showInvite(response.data?.data?.inviteToken);
    } catch (error) { setActionError(messageFor(error)); }
    finally { setSaving(false); }
  };
  const changeStatus = async (user: User) => {
    const next = user.status === "Active" ? "Inactive" : "Active";
    if (!window.confirm(`${next === "Inactive" ? "Deactivate" : "Activate"} ${user.name}?`)) return;
    setSaving(true);
    setActionError("");
    try {
      await api.patch(`/users/${user.id}/status`, { status: next });
      setUsers((current) => current.map((item) => item.id === user.id ? { ...item, status: next } : item));
      setNotice(`${user.name} is now ${next.toLowerCase()}.`);
    } catch (error) { setActionError(messageFor(error)); }
    finally { setSaving(false); }
  };
  const saveUser = async (draft: Draft, existing?: User) => {
    setSaving(true);
    setActionError("");
    try {
      if (!existing) {
        const response = await api.post("/users/invitations", draft);
        const token = response.data?.data?.inviteToken;
        if (typeof token !== "string" || !token) throw new Error("The server did not return an invitation link.");
        showInvite(token);
        return;
      }
      if (draft.roleId !== existing.roleId) await api.patch(`/users/${existing.id}/role`, { roleId: draft.roleId });
      await api.patch(`/users/${existing.id}`, { name: draft.name, phone: draft.phone });
      setDialogUser(undefined);
      setNotice("User details saved.");
      setLoading(true);
      setRefreshKey((value) => value + 1);
    } catch (error) { setActionError(messageFor(error)); }
    finally { setSaving(false); }
  };

  return <div className="min-w-0 space-y-6">
    <PageHeader eyebrow="Settings" title="Users" desc="Add team members, assign an active Role and manage account access." actions={<>
      <Link href="/master/role-permissions" className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50"><ShieldCheck size={16} /> Roles &amp; permissions</Link>
      <Btn variant="primary" icon={Plus} disabled={loading || activeRoles.length === 0} onClick={() => { setActionError(""); setDialogUser(null); }}>Add user</Btn>
      <Btn icon={RefreshCw} disabled={loading} onClick={refresh}>Refresh</Btn>
    </>} />

    {notice && <div role="status" className="flex items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"><span>{notice}</span><button type="button" aria-label="Dismiss notice" onClick={() => setNotice("")}><X size={16} /></button></div>}
    {actionError && <div role="alert" className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"><span>{actionError}</span><button type="button" aria-label="Dismiss error" onClick={() => setActionError("")}><X size={16} /></button></div>}
    {requestError ? <Card><EmptyState icon={Users} title="Users could not be loaded" text={requestError} /><div className="pb-5 text-center"><Btn icon={RefreshCw} onClick={refresh}>Try again</Btn></div></Card> : <>
      <StatGrid>
        <StatCard dark label="Total users" value={loading ? "—" : String(users.length)} sub={`Across ${roles.length} Roles`} icon={Users} />
        <StatCard label="Active" value={loading ? "—" : String(counts.Active)} sub="Can log in today" icon={UserCheck} tint="bg-emerald-50 text-emerald-600" />
        <StatCard label="Invited" value={loading ? "—" : String(counts.Invited)} sub="Waiting to accept invitation" icon={Mail} tint="bg-sky-50 text-sky-600" />
        <StatCard label="Inactive" value={loading ? "—" : String(counts.Inactive)} sub="Cannot log in" icon={UserX} tint="bg-slate-100 text-slate-600" />
      </StatGrid>
      <Card>
        <TableToolbar>
          <Tabs items={roleTabs} value={tab} onChange={(next) => { setTab(next); setPage(1); }} />
          <div className="flex flex-col gap-2.5 sm:flex-row"><SearchBox value={query} onChange={(value) => { setQuery(value); setPage(1); }} placeholder="Search name, email, phone..." /><select value={status} onChange={(event) => { setStatus(event.target.value as StatusFilter); setPage(1); }} className={`${inputCls} sm:w-40`} aria-label="Filter by status"><option value="all">All status</option><option value="Active">Active</option><option value="Invited">Invited</option><option value="Inactive">Inactive</option></select></div>
        </TableToolbar>
        {loading ? <div className="flex min-h-64 items-center justify-center gap-2 text-sm text-slate-500"><Loader2 size={18} className="animate-spin" /> Loading users…</div> : <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm"><thead><tr className="border-b border-slate-100 text-xs font-medium text-slate-500"><th className="px-5 py-3 sm:px-6">User</th><th className="px-3 py-3">Role</th><th className="px-3 py-3">Phone</th><th className="px-3 py-3">Last active</th><th className="px-3 py-3">Status</th><th className="px-5 py-3 text-right sm:px-6">Actions</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{pageItems.map((user) => {
              const isSelf = user.id === currentUserId;
              const isLastActiveAdmin = user.status === "Active" && user.role?.slug === "admin" && users.filter((item) => item.status === "Active" && item.roleId === user.roleId).length <= 1;
              const roleIndex = Math.max(0, roles.findIndex((role) => role.id === user.roleId));
              return <tr key={user.id} className="transition hover:bg-slate-50/60"><td className="px-5 py-4 sm:px-6"><div className="flex items-center gap-3"><Avatar name={user.name} /><div className="min-w-0"><p className="flex items-center gap-2 truncate font-semibold text-slate-900">{user.name}{isSelf && <span className="text-xs font-medium text-slate-400">(You)</span>}</p><p className="mt-0.5 truncate text-xs text-slate-500">{user.email}</p></div></div></td>
                <td className="px-3 py-4">{user.role ? <Chip tone={roleTones[roleIndex % roleTones.length]}>{user.role.name}</Chip> : <span className="text-slate-500">Unassigned</span>}</td><td className="px-3 py-4 tabular-nums text-slate-600">{user.phone || "—"}</td><td className="px-3 py-4 text-slate-600">{lastSeen(user.lastLoginAt)}</td><td className="px-3 py-4"><Chip tone={statusTone[user.status]}>{statusLabel[user.status]}</Chip>{user.status === "Invited" && user.invitedAt && <p className="mt-1 text-xs text-slate-400">Sent {prettyDate(user.invitedAt)}</p>}</td>
                <td className="px-5 py-4 sm:px-6"><div className="flex justify-end gap-1.5">{user.status === "Invited" && <Btn size="sm" icon={Send} disabled={saving} onClick={() => void resend(user)}>Resend invite</Btn>}<Btn size="sm" icon={Pencil} disabled={saving || !activeRoles.length} onClick={() => { setActionError(""); setDialogUser(user); }}>Edit</Btn>{user.status !== "Invited" && <Btn size="sm" icon={Power} disabled={saving || isSelf || isLastActiveAdmin || user.role?.slug === "super-admin"} onClick={() => void changeStatus(user)}>{user.status === "Active" ? "Deactivate" : "Activate"}</Btn>}</div></td>
              </tr>;
            })}</tbody></table>
          {visible.length === 0 && <EmptyState icon={Users} title="No users found" text="Change the Role, status or search." />}
        </div>}
        {!loading && <DataPagination page={currentPage} pageSize={pageSize} totalItems={visible.length} onPageChange={setPage} itemLabel="users" showPageSize={false} />}
      </Card>
    </>}

    {dialogUser !== undefined && <UserDialog key={dialogUser?.id || "new-user"} user={dialogUser || undefined} lockedRole={dialogUser?.id === currentUserId || dialogUser?.role?.slug === "super-admin"} roles={activeRoles} saving={saving} error={actionError} onClose={() => { if (!saving) { setDialogUser(undefined); setActionError(""); } }} onSave={(draft) => void saveUser(draft, dialogUser || undefined)} />}
    {inviteLink && <InviteLinkDialog link={inviteLink} onClose={() => setInviteLink("")} />}
  </div>;
}

function UserDialog({ user, roles, saving, error, lockedRole, onClose, onSave }: { user?: User; roles: Role[]; saving: boolean; error: string; lockedRole: boolean; onClose: () => void; onSave: (draft: Draft) => void }) {
  const [draft, setDraft] = useState<Draft>({ name: user?.name ?? "", email: user?.email ?? "", phone: user?.phone ?? "", roleId: user?.roleId || roles[0]?.id || "" });
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim());
  const valid = draft.name.trim().length >= 2 && emailValid && Boolean(draft.roleId) && !saving;
  const field = (key: keyof Draft, value: string) => setDraft((current) => ({ ...current, [key]: value }));
  return <Modal title={user ? "Edit user" : "Add user"} desc={user ? `${user.email} · update profile and Role access.` : "Create a secure invitation link for this team member."} submitLabel={saving ? <><Loader2 size={15} className="animate-spin" /> Saving…</> : user ? "Save changes" : "Create invitation"} disabled={!valid} onClose={onClose} onSubmit={() => onSave(draft)}>
    <Field label="Full name" wide><input className={inputCls} value={draft.name} maxLength={120} onChange={(event) => field("name", event.target.value)} placeholder="e.g. Rahul Verma" autoFocus /></Field>
    <Field label="Email"><input type="email" className={inputCls} value={draft.email} disabled={!!user} onChange={(event) => field("email", event.target.value)} placeholder="name@company.com" /></Field>
    <Field label="Phone (optional)"><input className={inputCls} value={draft.phone} maxLength={32} onChange={(event) => field("phone", event.target.value)} placeholder="98xxx xxxxx" /></Field>
    <Field label="Role" wide><select className={inputCls} value={draft.roleId} disabled={lockedRole} onChange={(event) => field("roleId", event.target.value)}>{user?.roleId && !roles.some((role) => role.id === user.roleId) && <option value={user.roleId} disabled>{user.role?.name || "Unavailable Role"}</option>}{roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}</select></Field>
    {lockedRole && <p className="text-xs text-amber-700 sm:col-span-2">System administrator Roles and your own Role cannot be changed here.</p>}
    {draft.roleId && <div className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600 sm:col-span-2"><p className="font-medium text-slate-900">{roles.find((role) => role.id === draft.roleId)?.name} permissions</p><p className="mt-1">{roles.find((role) => role.id === draft.roleId)?.permissions.length ?? 0} permissions currently assigned. Manage detailed access in Roles &amp; Permissions.</p></div>}
    {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800 sm:col-span-2">{error}</p>}
  </Modal>;
}

function InviteLinkDialog({ link, onClose }: { link: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true); }
    catch { setCopied(false); }
  };
  return <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/40 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section role="dialog" aria-modal="true" aria-labelledby="invite-link-title" className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl"><div className="flex items-start justify-between gap-3"><div><h2 id="invite-link-title" className="text-lg font-semibold">Invitation link ready</h2><p className="mt-1 text-sm text-slate-500">Share this secure link with the user. It expires in 7 days and can only be used once.</p></div><button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"><X size={18} /></button></div><div className="mt-5 flex gap-2"><input readOnly value={link} className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700" onFocus={(event) => event.currentTarget.select()} /><Btn variant="primary" icon={copied ? Check : Copy} onClick={() => void copy()}>{copied ? "Copied" : "Copy link"}</Btn></div><div className="mt-5 flex justify-end"><Btn onClick={onClose}>Done</Btn></div></section></div>;
}
