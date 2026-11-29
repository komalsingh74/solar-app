"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Loader2, LockKeyhole, Pencil, Plus, RefreshCw, Search, ShieldCheck, SlidersHorizontal, Users, Check } from "lucide-react";
import api from "@/lib/api";
import { showSuccess } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import DataPagination from "@/components/common/data-pagination";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";

type Role = {
  _id: string;
  name: string;
  slug: string;
  description: string;
  permissions: string[];
  isSystem: boolean;
  status: "Active" | "Inactive";
  assignedUserCount: number;
};
type FormMode = "create" | "edit" | null;
type PageTab = "roles" | "permissions";

const card = "rounded-2xl border border-slate-200 bg-white shadow-none";
const fieldClass = "mt-1 h-10 rounded-xl";
const permissionLabel = (permission: string) => permission
  .split(".")[1]
  .split("-")
  .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
  .join(" ");
const resourceLabel = (resource: string) => resource
  .split("-")
  .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
  .join(" ");
const errorMessage = (error: unknown) => {
  const response = (error as { response?: { data?: { error?: { message?: string }; message?: string } } })?.response;
  return response?.data?.error?.message ?? response?.data?.message ?? "The request could not be completed. Please try again.";
};

export default function RolesPage() {
  const [roles, setRoles] = useState<Role[]>([]);
  const [allRoles, setAllRoles] = useState<Role[]>([]);
  const [allRolesLoading, setAllRolesLoading] = useState(false);
  const [allRolesError, setAllRolesError] = useState("");
  const [activeTab, setActiveTab] = useState<PageTab>("roles");
  const [matrixRoleId, setMatrixRoleId] = useState("");
  const [matrixPermissions, setMatrixPermissions] = useState<string[]>([]);
  const [matrixSaving, setMatrixSaving] = useState(false);
  const [matrixError, setMatrixError] = useState("");
  const [permissionRegistry, setPermissionRegistry] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("name");
  const [loading, setLoading] = useState(true);
  const [requestError, setRequestError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const [formMode, setFormMode] = useState<FormMode>(null);
  const [formRole, setFormRole] = useState<Role | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [permissionsRole, setPermissionsRole] = useState<Role | null>(null);
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([]);
  const [permissionSearch, setPermissionSearch] = useState("");
  const [statusRole, setStatusRole] = useState<Role | null>(null);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    api.get("/roles", {
      params: { page, limit: pageSize, q: query, status: statusFilter, sort, direction: "asc" },
      signal: controller.signal,
    }).then((response) => {
      const data = response.data?.data;
      if (!Array.isArray(data?.roles) || !Array.isArray(data?.permissionRegistry)) {
        throw new Error("The server returned an invalid Role list.");
      }
      setRoles(data.roles);
      setPermissionRegistry(data.permissionRegistry);
      setTotal(Number(data.pagination?.total) || 0);
      setRequestError("");
    }).catch((error: unknown) => {
      if ((error as { code?: string })?.code === "ERR_CANCELED") return;
      setRequestError(errorMessage(error));
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [page, pageSize, query, statusFilter, sort, refreshKey]);

  const permissionGroups = useMemo(() => {
    const grouped = new Map<string, string[]>();
    permissionRegistry.forEach((permission) => {
      const [resource] = permission.split(".");
      grouped.set(resource, [...(grouped.get(resource) ?? []), permission]);
    });
    const q = permissionSearch.trim().toLowerCase();
    return [...grouped.entries()]
      .map(([resource, permissions]) => [
        resource,
        permissions.filter((permission) => !q || `${resource} ${permissionLabel(permission)}`.toLowerCase().includes(q)),
      ] as const)
      .filter(([, permissions]) => permissions.length > 0);
  }, [permissionRegistry, permissionSearch]);

  const matrixGroups = useMemo(() => {
    const grouped = new Map<string, string[]>();
    permissionRegistry.forEach((permission) => {
      const [resource] = permission.split(".");
      grouped.set(resource, [...(grouped.get(resource) ?? []), permission]);
    });
    return [...grouped.entries()];
  }, [permissionRegistry]);
  const matrixActions = useMemo(() => [...new Set(matrixGroups.flatMap(([, permissions]) => permissions.map((permission) => permission.split(".")[1])))], [matrixGroups]);
  const matrixRole = allRoles.find((role) => role._id === matrixRoleId) ?? null;

  useEffect(() => {
    if (activeTab !== "permissions") return;
    const controller = new AbortController();
    api.get("/roles", { params: { page: 1, limit: 100, status: "All", sort: "name", direction: "asc" }, signal: controller.signal })
      .then(async (response) => {
        const data = response.data?.data;
        if (!Array.isArray(data?.roles) || !Array.isArray(data?.permissionRegistry)) throw new Error("The server returned an invalid Role list.");
        let collected: Role[] = data.roles;
        const pages = Number(data.pagination?.pages) || 1;
        if (pages > 1) {
          const rest = await Promise.all(Array.from({ length: pages - 1 }, (_, index) => api.get("/roles", {
            params: { page: index + 2, limit: 100, status: "All", sort: "name", direction: "asc" }, signal: controller.signal,
          })));
          collected = [...collected, ...rest.flatMap((item) => Array.isArray(item.data?.data?.roles) ? item.data.data.roles : [])];
        }
        setAllRoles(collected);
        setPermissionRegistry(data.permissionRegistry);
        const selectedRole = collected[0];
        setMatrixRoleId(selectedRole?._id ?? "");
        setMatrixPermissions(selectedRole ? [...selectedRole.permissions] : []);
      })
      .catch((error: unknown) => {
        if ((error as { code?: string })?.code === "ERR_CANCELED") return;
        setAllRolesError(errorMessage(error));
      })
      .finally(() => { if (!controller.signal.aborted) setAllRolesLoading(false); });
    return () => controller.abort();
  }, [activeTab, refreshKey]);

  const refresh = () => {
    setLoading(true);
    setRequestError("");
    setRefreshKey((current) => current + 1);
  };
  const changePage = (nextPage: number) => {
    setLoading(true);
    setRequestError("");
    setPage(nextPage);
  };
  const openCreate = () => {
    setFormMode("create");
    setFormRole(null);
    setName("");
    setDescription("");
    setActionError("");
  };
  const openEdit = (role: Role) => {
    setFormMode("edit");
    setFormRole(role);
    setName(role.name);
    setDescription(role.description ?? "");
    setActionError("");
  };
  const openPermissions = (role: Role) => {
    setPermissionsRole(role);
    setSelectedPermissions([...role.permissions]);
    setPermissionSearch("");
    setActionError("");
  };
  const closeForm = (open: boolean) => {
    if (!open && !saving) setFormMode(null);
  };

  const saveRole = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setActionError("");
    try {
      if (formMode === "create") {
        await api.post("/roles", { name, description });
        showSuccess("Role created successfully.");
      } else if (formMode === "edit" && formRole) {
        await api.patch(`/roles/${formRole._id}`, { name, description });
        showSuccess("Role updated successfully.");
      }
      setFormMode(null);
      refresh();
    } catch (error) {
      setActionError(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const savePermissions = async () => {
    if (!permissionsRole || saving) return;
    setSaving(true);
    setActionError("");
    try {
      await api.put(`/roles/${permissionsRole._id}/permissions`, { permissions: selectedPermissions });
      showSuccess("Role permissions saved.");
      setPermissionsRole(null);
      refresh();
    } catch (error) {
      setActionError(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const saveMatrixPermissions = async () => {
    if (!matrixRole || matrixRole.isSystem || matrixSaving) return;
    setMatrixSaving(true);
    setMatrixError("");
    try {
      const response = await api.put(`/roles/${matrixRole._id}/permissions`, { permissions: matrixPermissions });
      const saved = response.data?.data?.item?.permissions;
      if (!Array.isArray(saved)) throw new Error("The server did not confirm the saved permissions.");
      setMatrixPermissions(saved);
      setAllRoles((current) => current.map((role) => role._id === matrixRole._id ? { ...role, permissions: saved } : role));
      setRoles((current) => current.map((role) => role._id === matrixRole._id ? { ...role, permissions: saved } : role));
      showSuccess("Role permissions saved.");
    } catch (error) {
      setMatrixError(errorMessage(error));
    } finally {
      setMatrixSaving(false);
    }
  };

  const toggleMatrixPermission = (permission: string, checked: boolean) => {
    setMatrixPermissions((current) => checked ? [...new Set([...current, permission])] : current.filter((item) => item !== permission));
  };

  const toggleResourcePermissions = (permissions: string[], checked: boolean) => {
    setMatrixPermissions((current) => checked
      ? [...new Set([...current, ...permissions])]
      : current.filter((permission) => !permissions.includes(permission)));
  };

  const changeStatus = async () => {
    if (!statusRole || saving) return;
    setSaving(true);
    setActionError("");
    try {
      const nextStatus = statusRole.status === "Active" ? "Inactive" : "Active";
      await api.patch(`/roles/${statusRole._id}/status`, { status: nextStatus });
      showSuccess(`Role ${nextStatus.toLowerCase()} successfully.`);
      setStatusRole(null);
      refresh();
    } catch (error) {
      const message = errorMessage(error);
      setActionError(message.includes("Reassign Users") || message.includes("assigned")
        ? "This Role still has assigned Users. Reassign them before deactivating it."
        : message);
    } finally {
      setSaving(false);
    }
  };

  const togglePermission = (permission: string, checked: boolean) => {
    setSelectedPermissions((current) => checked
      ? [...new Set([...current, permission])]
      : current.filter((item) => item !== permission));
  };

  return (
    <div className="space-y-2">
      <header className={`${card} flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5`}>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Roles &amp; permissions</h1>
          <p className="mt-1 text-sm text-muted-foreground">Create Roles and control access to Solar ERP modules.</p>
        </div>
        {activeTab === "roles" && <Button onClick={openCreate} className="h-10 rounded-xl bg-slate-950 px-4 text-white hover:bg-slate-800">
          <Plus /> Create Role
        </Button>}
      </header>

      <div role="tablist" aria-label="Role management sections" className={`${card} flex gap-2 p-2`}>
        {([['roles', 'Roles'], ['permissions', 'Permissions']] as const).map(([tab, label]) => <button key={tab} type="button" role="tab" aria-selected={activeTab === tab} onClick={() => { if (tab !== activeTab) { setActiveTab(tab); if (tab === "permissions") { setAllRolesLoading(true); setAllRolesError(""); } } }} className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ${activeTab === tab ? "bg-slate-950 text-white" : "text-slate-600 hover:bg-slate-50"}`}>{label}</button>)}
      </div>

      {activeTab === "roles" && <section className={`${card} overflow-hidden`}>
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4">
          <div className="relative min-w-[220px] flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); setLoading(true); setRequestError(""); }} placeholder="Search Roles by name or slug" aria-label="Search Roles" className="h-10 rounded-xl pl-9" />
          </div>
          <select aria-label="Filter by status" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); setLoading(true); setRequestError(""); }} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm">
            <option value="All">All statuses</option><option value="Active">Active</option><option value="Inactive">Inactive</option>
          </select>
          <select aria-label="Sort Roles" value={sort} onChange={(event) => { setSort(event.target.value); setPage(1); setLoading(true); setRequestError(""); }} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm">
            <option value="name">Name</option><option value="slug">Slug</option><option value="status">Status</option><option value="createdAt">Created</option><option value="updatedAt">Updated</option>
          </select>
          <Button type="button" variant="outline" onClick={refresh} disabled={loading} aria-label="Refresh Roles" className="h-10 rounded-xl">
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} /> Refresh
          </Button>
        </div>

        {requestError && <div role="alert" className="m-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{requestError}</div>}
        {loading ? (
          <div className="flex min-h-56 items-center justify-center gap-2 text-sm text-slate-500"><Loader2 className="animate-spin" size={18} /> Loading Roles…</div>
        ) : requestError ? (
          <div className="p-8 text-center text-sm text-slate-500">Role list unavailable.</div>
        ) : roles.length === 0 ? (
          <div className="p-12 text-center"><ShieldCheck className="mx-auto mb-3 text-slate-300" size={30} /><p className="font-semibold">No Roles found</p><p className="mt-1 text-sm text-muted-foreground">Try a different search or create a custom Role.</p></div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader><TableRow>
                <TableHead>Role</TableHead><TableHead>Description</TableHead><TableHead>Assigned Users</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Actions</TableHead>
              </TableRow></TableHeader>
              <TableBody>{roles.map((role) => (
                <TableRow key={role._id}>
                  <TableCell className="min-w-48">
                    <div className="flex items-center gap-2 font-semibold">{role.isSystem ? <LockKeyhole size={15} className="text-slate-500" /> : <ShieldCheck size={15} className="text-indigo-600" />}{role.name}</div>
                    <p className="mt-1 pl-6 text-xs text-slate-500">{role.slug}{role.isSystem ? " · System Role" : ""}</p>
                  </TableCell>
                  <TableCell className="min-w-48 max-w-sm text-sm text-slate-600">{role.description || "—"}</TableCell>
                  <TableCell><span className="inline-flex items-center gap-1.5 text-sm"><Users size={15} />{role.assignedUserCount}</span></TableCell>
                  <TableCell><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${role.status === "Active" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{role.status}</span></TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1.5">
                      {!role.isSystem && <>
                        <Button type="button" variant="outline" size="sm" onClick={() => openEdit(role)} aria-label={`Edit ${role.name}`}><Pencil size={14} /> Edit</Button>
                        <Button type="button" variant="outline" size="sm" onClick={() => openPermissions(role)} aria-label={`Manage ${role.name} permissions`}><SlidersHorizontal size={14} /> Permissions</Button>
                        <Button type="button" variant={role.status === "Active" ? "destructive" : "outline"} size="sm" onClick={() => { setActionError(""); setStatusRole(role); }} aria-label={`${role.status === "Active" ? "Deactivate" : "Activate"} ${role.name}`}>{role.status === "Active" ? "Deactivate" : "Activate"}</Button>
                      </>}
                      {role.isSystem && <span className="px-2 text-xs font-medium text-slate-500">Read only</span>}
                    </div>
                  </TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
          </div>
        )}
        {!loading && !requestError && <div className="border-t border-slate-100 px-4 py-3"><DataPagination page={page} pageSize={pageSize} totalItems={total} showPageSize={false} onPageChange={changePage} itemLabel="Roles" /></div>}
      </section>}

      {activeTab === "permissions" && <section className={`${card} overflow-hidden`}>
        {allRolesError && <div role="alert" className="m-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{allRolesError}</div>}
        {allRolesLoading ? <div className="flex min-h-56 items-center justify-center gap-2 text-sm text-slate-500"><Loader2 className="animate-spin" size={18} /> Loading Roles…</div> : allRolesError ? <div className="p-8 text-center text-sm text-slate-500">Permission editor unavailable.</div> : allRoles.length === 0 ? <div className="p-12 text-center text-sm text-slate-500">No Roles found.</div> : <div className="grid min-h-[560px] lg:grid-cols-[300px_minmax(0,1fr)]">
          <aside className="space-y-2 border-b border-slate-200 p-4 lg:border-b-0 lg:border-r">
            <h2 className="px-1 pb-1 text-sm font-semibold text-slate-500">ALL ROLES ({allRoles.length})</h2>
            <div className="max-h-[70vh] space-y-2 overflow-y-auto">{allRoles.map((role) => <button key={role._id} type="button" onClick={() => { setMatrixRoleId(role._id); setMatrixPermissions([...role.permissions]); setMatrixError(""); }} className={`w-full rounded-2xl border p-3 text-left transition-colors ${matrixRoleId === role._id ? "border-slate-950 bg-slate-950 text-white" : "border-slate-200 hover:bg-slate-50"}`}>
              <span className="flex items-center justify-between gap-2 font-semibold">{role.name}{role.isSystem && <LockKeyhole size={14} />}</span>
              <span className={`mt-1 block text-xs ${matrixRoleId === role._id ? "text-slate-300" : "text-slate-500"}`}>♙ {role.assignedUserCount} users · {role.permissions.length} permissions</span>
            </button>)}</div>
          </aside>
          <div className="min-w-0">
            {matrixRole && <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-5"><div><h2 className="text-xl font-bold">{matrixRole.name}</h2><p className="mt-1 text-sm text-slate-500">{matrixRole.description || "Manage module access for this Role."}</p></div><span className={`rounded-full px-3 py-1 text-xs font-semibold ${matrixRole.status === "Active" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{matrixRole.status}{matrixRole.isSystem ? " · Read only" : ""}</span></div>
              <div className="relative border-b border-slate-200 p-4"><Search size={15} className="absolute left-7 top-1/2 -translate-y-1/2 text-slate-400" /><Input value={permissionSearch} onChange={(event) => setPermissionSearch(event.target.value)} placeholder="Search permissions or modules" aria-label="Search permissions or modules" className="h-10 rounded-xl pl-9" /></div>
              <div className="max-h-[65vh] overflow-auto">
                <Table><TableHeader><TableRow><TableHead className="sticky left-0 z-20 min-w-48 bg-slate-50">Module</TableHead>{matrixActions.map((action) => <TableHead key={action} className="min-w-28 text-center">{permissionLabel(`x.${action}`)}</TableHead>)}<TableHead className="sticky right-0 z-20 min-w-24 bg-slate-50 text-center">All</TableHead></TableRow></TableHeader>
                  <TableBody>{matrixGroups.filter(([resource, permissions]) => { const query = permissionSearch.trim().toLowerCase(); return !query || `${resource} ${resourceLabel(resource)} ${permissions.map((permission) => `${permission} ${permissionLabel(permission)}`).join(" ")}`.toLowerCase().includes(query); }).map(([resource, permissions]) => <TableRow key={resource}><TableCell className="sticky left-0 z-10 bg-white font-semibold">{resourceLabel(resource)}</TableCell>{matrixActions.map((action) => { const permission = `${resource}.${action}`; const exists = permissions.includes(permission); return <TableCell key={action} className="text-center">{exists ? <Checkbox aria-label={`${resourceLabel(resource)} ${permissionLabel(permission)}`} checked={matrixPermissions.includes(permission)} disabled={matrixRole.isSystem || matrixSaving} onCheckedChange={(checked) => toggleMatrixPermission(permission, checked === true)} /> : <span className="text-slate-200">—</span>}</TableCell>; })}<TableCell className="sticky right-0 bg-white text-center"><Checkbox aria-label={`Select all ${resourceLabel(resource)} permissions`} checked={permissions.length > 0 && permissions.every((permission) => matrixPermissions.includes(permission))} disabled={matrixRole.isSystem || matrixSaving} onCheckedChange={(checked) => toggleResourcePermissions(permissions, checked === true)} /></TableCell></TableRow>)}{matrixGroups.filter(([resource, permissions]) => { const query = permissionSearch.trim().toLowerCase(); return !query || `${resource} ${resourceLabel(resource)} ${permissions.map((permission) => `${permission} ${permissionLabel(permission)}`).join(" ")}`.toLowerCase().includes(query); }).length === 0 && <TableRow><TableCell colSpan={matrixActions.length + 2} className="py-10 text-center text-sm text-slate-500">No matching permissions.</TableCell></TableRow>}</TableBody>
                </Table>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 p-4"><span className="text-sm text-slate-500"><Check size={14} className="mr-1 inline" />{matrixPermissions.length} permissions selected</span>{matrixError && <p role="alert" className="w-full rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{matrixError}</p>}<Button type="button" disabled={matrixRole.isSystem || matrixSaving || matrixPermissions.length === matrixRole.permissions.length && matrixPermissions.every((permission) => matrixRole.permissions.includes(permission))} onClick={saveMatrixPermissions} className="bg-slate-950 text-white hover:bg-slate-800">{matrixSaving && <Loader2 className="animate-spin" />} Save permissions</Button></div>
            </>}
          </div>
        </div>}
      </section>}

      <Dialog open={formMode !== null} onOpenChange={closeForm}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader><DialogTitle>{formMode === "create" ? "Create Role" : "Edit Role"}</DialogTitle><DialogDescription>{formMode === "create" ? "Create a custom Role. Its slug is generated automatically." : "Update the name or description. The Role slug stays unchanged."}</DialogDescription></DialogHeader>
          <form onSubmit={saveRole} className="space-y-4 py-2">
            {formRole && <div className="rounded-lg bg-slate-50 px-3 py-2 text-sm"><span className="text-slate-500">Slug: </span><span className="font-mono">{formRole.slug}</span></div>}
            <div><Label htmlFor="role-name">Role Name</Label><Input id="role-name" autoFocus required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} className={fieldClass} placeholder="Sales Executive" /></div>
            <div><Label htmlFor="role-description">Description <span className="font-normal text-slate-400">(optional)</span></Label><Textarea id="role-description" maxLength={500} value={description} onChange={(event) => setDescription(event.target.value)} className="mt-1 min-h-24 rounded-xl" placeholder="Handles sales operations" /></div>
            {actionError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{actionError}</p>}
            <DialogFooter><Button type="button" variant="outline" disabled={saving} onClick={() => setFormMode(null)}>Cancel</Button><Button type="submit" disabled={saving || !name.trim()}>{saving && <Loader2 className="animate-spin" />} {saving ? "Saving…" : formMode === "create" ? "Create Role" : "Save changes"}</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={permissionsRole !== null} onOpenChange={(open) => { if (!open && !saving) setPermissionsRole(null); }}>
        <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-3xl">
          <DialogHeader><DialogTitle>Permissions · {permissionsRole?.name}</DialogTitle><DialogDescription>Select the complete set of permissions for this Role. No permissions are granted automatically.</DialogDescription></DialogHeader>
          <div className="relative"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><Input value={permissionSearch} onChange={(event) => setPermissionSearch(event.target.value)} placeholder="Search permissions" aria-label="Search permissions" className="h-10 rounded-xl pl-9" /></div>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto py-1">
            {permissionGroups.map(([resource, permissions]) => <section key={resource} className="rounded-xl border border-slate-200 p-3">
              <h3 className="mb-2 text-sm font-semibold">{resourceLabel(resource)}</h3>
              <div className="grid gap-2 sm:grid-cols-2">{permissions.map((permission) => <label key={permission} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50">
                <Checkbox checked={selectedPermissions.includes(permission)} disabled={saving} onCheckedChange={(checked) => togglePermission(permission, checked === true)} />
                <span>{permissionLabel(permission)} <span className="ml-1 font-mono text-xs text-slate-400">{permission}</span></span>
              </label>)}</div>
            </section>)}
            {permissionGroups.length === 0 && <p className="p-8 text-center text-sm text-slate-500">No matching permissions.</p>}
          </div>
          {actionError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{actionError}</p>}
          <DialogFooter><span className="mr-auto text-xs text-slate-500">{selectedPermissions.length} selected</span><Button type="button" variant="outline" disabled={saving} onClick={() => setPermissionsRole(null)}>Cancel</Button><Button type="button" disabled={saving} onClick={savePermissions}>{saving && <Loader2 className="animate-spin" />} Save permissions</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={statusRole !== null} onOpenChange={(open) => { if (!open && !saving) setStatusRole(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>{statusRole?.status === "Active" ? "Deactivate Role?" : "Activate Role?"}</DialogTitle><DialogDescription>{statusRole?.status === "Active" ? `Deactivate ${statusRole?.name}. Users assigned to it must be reassigned first.` : `Allow users assigned to ${statusRole?.name} to authenticate again.`}</DialogDescription></DialogHeader>
          {statusRole?.status === "Active" && statusRole.assignedUserCount > 0 && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{statusRole.assignedUserCount} User{statusRole.assignedUserCount === 1 ? " is" : "s are"} assigned. Reassign them before deactivation.</p>}
          {actionError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{actionError}</p>}
          <DialogFooter><Button type="button" variant="outline" disabled={saving} onClick={() => setStatusRole(null)}>Cancel</Button><Button type="button" variant={statusRole?.status === "Active" ? "destructive" : "default"} disabled={saving} onClick={changeStatus}>{saving && <Loader2 className="animate-spin" />} Confirm</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
