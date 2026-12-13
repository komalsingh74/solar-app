"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  Check, CircleCheck, Clock3, FileText, ListChecks, Pencil, Plus, Power,
  Search, ShieldCheck, X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import DataPagination, { usePagination } from "@/components/common/data-pagination";
import { PageHeader, Panel, StatCard } from "@/components/ui/page-layout";
import {
  APPROVAL_MODULES, DEMO_APPROVER_ROLES, INITIAL_APPROVAL_REQUESTS,
  INITIAL_APPROVAL_RULES, type ApprovalModule, type ApprovalRule,
} from "@/lib/approval-demo-data";
import { showSuccess } from "@/lib/toast";
import { ApprovalStatusBadge, DemoDataNotice, formatApprovalAmount, formatApprovalDate, RoleSourceNotice, useApprovalRoles } from "../_components/approval-ui";

type RuleStatus = "Active" | "Inactive";
type RuleSave = Omit<ApprovalRule, "id" | "lastUpdated">;
type RuleFormValues = Omit<RuleSave, "minAmount" | "maxAmount"> & { minAmount: string; maxAmount: string };
type DisablePrompt = { rule: ApprovalRule; draft?: RuleSave };

const LEVELS = ["Level 1", "Level 2", "Level 3"];
const STATUS_FILTERS = ["All statuses", "Active", "Inactive"] as const;
const MODULE_FILTERS = ["All modules", ...APPROVAL_MODULES] as const;

const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

const formValues = (rule: ApprovalRule | null, defaultRole: string): RuleFormValues => ({
  name: rule?.name ?? "",
  module: rule?.module ?? "Quotations",
  approverRole: rule?.approverRole ?? defaultRole,
  minAmount: rule?.minAmount === null || rule?.minAmount === undefined ? "" : String(rule.minAmount),
  maxAmount: rule?.maxAmount === null || rule?.maxAmount === undefined ? "" : String(rule.maxAmount),
  level: rule?.level ?? "Level 1",
  requireRemarks: rule?.requireRemarks ?? true,
  status: rule?.status ?? "Active",
  description: rule?.description ?? "",
});

function amountCondition(rule: ApprovalRule) {
  const min = rule.minAmount === null ? null : formatApprovalAmount(rule.minAmount);
  const max = rule.maxAmount === null ? null : formatApprovalAmount(rule.maxAmount);
  if (min && max) return `${min} – ${max}`;
  if (min) return `At least ${min}`;
  if (max) return `Up to ${max}`;
  return "Any amount";
}

function amountFromInput(value: string) {
  if (!value.trim()) return null;
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : Number.NaN;
}

function RuleDialog({
  open,
  initialRule,
  roles,
  onOpenChange,
  onSave,
}: {
  open: boolean;
  initialRule: ApprovalRule | null;
  roles: string[];
  onOpenChange: (open: boolean) => void;
  onSave: (draft: RuleSave) => void;
}) {
  const [values, setValues] = useState<RuleFormValues>(() => formValues(initialRule, roles[0] ?? DEMO_APPROVER_ROLES[0]));
  const [error, setError] = useState("");
  const roleOptions = [...new Set([...(initialRule ? [initialRule.approverRole] : []), ...roles])];
  const update = <Key extends keyof RuleFormValues>(key: Key, value: RuleFormValues[Key]) => {
    setValues((current) => ({ ...current, [key]: value }));
    setError("");
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const minAmount = amountFromInput(values.minAmount);
    const maxAmount = amountFromInput(values.maxAmount);
    if (values.name.trim().length < 3) { setError("Enter a rule name with at least 3 characters."); return; }
    if (!values.module) { setError("Select an activity or module."); return; }
    if (!values.approverRole) { setError("Select an approver role."); return; }
    if (!LEVELS.includes(values.level)) { setError("Select an approval level."); return; }
    if (minAmount !== null && (!Number.isFinite(minAmount) || minAmount < 0)) { setError("Minimum amount must be a valid non-negative number."); return; }
    if (maxAmount !== null && (!Number.isFinite(maxAmount) || maxAmount < 0)) { setError("Maximum amount must be a valid non-negative number."); return; }
    if (minAmount !== null && maxAmount !== null && minAmount > maxAmount) { setError("Minimum amount cannot be greater than maximum amount."); return; }
    onSave({ ...values, name: values.name.trim(), minAmount, maxAmount, description: values.description.trim() });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{initialRule ? "Edit approval rule" : "Add approval rule"}</DialogTitle>
          <DialogDescription>Configure an illustrative rule for this browser session. No approval settings are sent to the server.</DialogDescription>
        </DialogHeader>
        <form id="approval-rule-form" onSubmit={submit} className="space-y-4 py-1">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="approval-rule-name">Rule name <span className="text-rose-600">*</span></Label>
              <Input id="approval-rule-name" value={values.name} maxLength={120} onChange={(event) => update("name", event.target.value)} placeholder="e.g. Purchase Order Approval" className="h-10 rounded-xl" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="approval-rule-module">Activity / Module <span className="text-rose-600">*</span></Label>
              <Select value={values.module} onValueChange={(value) => { if (value) update("module", value as ApprovalModule); }}>
                <SelectTrigger id="approval-rule-module" className="h-10 w-full rounded-xl"><SelectValue placeholder="Choose a module" /></SelectTrigger>
                <SelectContent>{APPROVAL_MODULES.map((module) => <SelectItem key={module} value={module}>{module}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="approval-rule-role">Approver role <span className="text-rose-600">*</span></Label>
              <Select value={values.approverRole || null} onValueChange={(value) => update("approverRole", value ?? "")}>
                <SelectTrigger id="approval-rule-role" className="h-10 w-full rounded-xl"><SelectValue placeholder="Choose an active role" /></SelectTrigger>
                <SelectContent>{roleOptions.map((role) => <SelectItem key={role} value={role}>{role}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="approval-rule-min">Minimum amount <span className="font-normal text-slate-400">(optional)</span></Label>
              <Input id="approval-rule-min" type="number" min="0" step="0.01" value={values.minAmount} onChange={(event) => update("minAmount", event.target.value)} placeholder="No minimum" className="h-10 rounded-xl" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="approval-rule-max">Maximum amount <span className="font-normal text-slate-400">(optional)</span></Label>
              <Input id="approval-rule-max" type="number" min="0" step="0.01" value={values.maxAmount} onChange={(event) => update("maxAmount", event.target.value)} placeholder="No maximum" className="h-10 rounded-xl" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="approval-rule-level">Approval level <span className="text-rose-600">*</span></Label>
              <Select value={values.level} onValueChange={(value) => update("level", value ?? "")}>
                <SelectTrigger id="approval-rule-level" className="h-10 w-full rounded-xl"><SelectValue placeholder="Choose a level" /></SelectTrigger>
                <SelectContent>{LEVELS.map((level) => <SelectItem key={level} value={level}>{level}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="approval-rule-status">Status</Label>
              <select id="approval-rule-status" value={values.status} onChange={(event) => update("status", event.target.value as RuleStatus)} className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/30">
                <option value="Active">Active</option><option value="Inactive">Inactive</option>
              </select>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 sm:col-span-2">
              <div><Label htmlFor="approval-rule-remarks" className="cursor-pointer">Require remarks</Label><p className="mt-0.5 text-xs text-slate-500">Ask the approver to include a note with their decision.</p></div>
              <Switch id="approval-rule-remarks" checked={values.requireRemarks} onCheckedChange={(checked) => update("requireRemarks", checked)} aria-label="Require remarks" />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="approval-rule-description">Description <span className="font-normal text-slate-400">(optional)</span></Label>
              <Textarea id="approval-rule-description" value={values.description} maxLength={500} onChange={(event) => update("description", event.target.value)} rows={3} className="min-h-24 rounded-xl" placeholder="Describe when this approval rule should apply." />
            </div>
          </div>
          {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p>}
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}><X size={15} /> Cancel</Button>
          <Button type="submit" form="approval-rule-form" className="bg-slate-950 text-white hover:bg-slate-800"><Check size={15} /> Save rule</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function ApprovalRulesPage() {
  const { availableRoleNames, error: roleError, loading: rolesLoading, usingIllustrativeRoles } = useApprovalRoles();
  const [rules, setRules] = useState<ApprovalRule[]>(INITIAL_APPROVAL_RULES);
  const [search, setSearch] = useState("");
  const [moduleFilter, setModuleFilter] = useState("All modules");
  const [statusFilter, setStatusFilter] = useState("All statuses");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<ApprovalRule | null>(null);
  const [dialogVersion, setDialogVersion] = useState(0);
  const [disablePrompt, setDisablePrompt] = useState<DisablePrompt | null>(null);

  const pendingCount = INITIAL_APPROVAL_REQUESTS.filter((request) => request.status === "Pending").length;
  const counts = {
    total: rules.length,
    active: rules.filter((rule) => rule.status === "Active").length,
    inactive: rules.filter((rule) => rule.status === "Inactive").length,
  };
  const filteredRules = useMemo(() => rules.filter((rule) => {
    const text = `${rule.name} ${rule.module} ${rule.approverRole} ${rule.description}`.toLowerCase();
    return text.includes(search.trim().toLowerCase())
      && (moduleFilter === "All modules" || rule.module === moduleFilter)
      && (statusFilter === "All statuses" || rule.status === statusFilter);
  }), [rules, search, moduleFilter, statusFilter]);
  const pagination = usePagination(filteredRules, { initialPageSize: 10, resetKey: `${search}|${moduleFilter}|${statusFilter}` });

  const openCreate = () => { setEditingRule(null); setDialogVersion((version) => version + 1); setDialogOpen(true); };
  const openEdit = (rule: ApprovalRule) => { setEditingRule(rule); setDialogVersion((version) => version + 1); setDialogOpen(true); };
  const applyRule = (draft: RuleSave, existing?: ApprovalRule) => {
    const lastUpdated = today();
    if (existing) {
      setRules((current) => current.map((rule) => rule.id === existing.id ? { ...rule, ...draft, lastUpdated } : rule));
      showSuccess("Approval rule updated in this local preview only; it was not saved to the server.");
    } else {
      setRules((current) => [{ ...draft, id: crypto.randomUUID(), lastUpdated }, ...current]);
      showSuccess("Approval rule added to this local preview only; it was not saved to the server.");
    }
    setDialogOpen(false);
    setEditingRule(null);
  };
  const saveRule = (draft: RuleSave) => {
    if (editingRule?.status === "Active" && draft.status === "Inactive") {
      setDisablePrompt({ rule: editingRule, draft });
      return;
    }
    applyRule(draft, editingRule ?? undefined);
  };
  const askToDisable = (rule: ApprovalRule) => setDisablePrompt({ rule });
  const confirmDisable = () => {
    if (!disablePrompt) return;
    if (disablePrompt.draft) {
      applyRule({ ...disablePrompt.draft, status: "Inactive" }, disablePrompt.rule);
    } else {
      setRules((current) => current.map((rule) => rule.id === disablePrompt.rule.id ? { ...rule, status: "Inactive", lastUpdated: today() } : rule));
      showSuccess("Approval rule disabled in this local preview only; it was not changed on the server.");
    }
    setDisablePrompt(null);
  };
  const setRuleStatus = (rule: ApprovalRule) => {
    if (rule.status === "Active") { askToDisable(rule); return; }
    setRules((current) => current.map((item) => item.id === rule.id ? { ...item, status: "Active", lastUpdated: today() } : item));
    showSuccess("Approval rule enabled in this local preview only; it was not changed on the server.");
  };

  return (
    <div className="min-w-0 space-y-3">
      <PageHeader title="Approval Rules" subtitle="Configure approval requirements for business operations.">
        <Button disabled={rolesLoading} onClick={openCreate} className="h-10 rounded-xl bg-slate-950 px-4 text-white hover:bg-slate-800"><Plus size={16} /> {rolesLoading ? "Loading roles…" : "Add Approval Rule"}</Button>
      </PageHeader>

      <DemoDataNotice>
        The rules and approval counts on this page are illustrative UI data. Creating, editing, or changing status only updates this page’s local state; no approval rule API is connected.
      </DemoDataNotice>
      <RoleSourceNotice error={roleError} loading={rolesLoading} usingIllustrativeRoles={usingIllustrativeRoles} />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Rules" value={String(counts.total)} icon={<ListChecks size={20} />} />
        <StatCard label="Active Rules" value={String(counts.active)} icon={<CircleCheck size={20} />} />
        <StatCard label="Inactive Rules" value={String(counts.inactive)} icon={<Power size={20} />} />
        <StatCard label="Pending Approvals" value={String(pendingCount)} icon={<Clock3 size={20} />} />
      </section>

      <Panel className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center">
          <div className="relative min-w-0 flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search rules, modules or approver roles…" aria-label="Search approval rules" className="h-10 rounded-xl pl-9" />
          </div>
          <select aria-label="Filter rules by module" value={moduleFilter} onChange={(event) => setModuleFilter(event.target.value)} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700">
            {MODULE_FILTERS.map((module) => <option key={module} value={module}>{module}</option>)}
          </select>
          <select aria-label="Filter rules by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700">
            {STATUS_FILTERS.map((status) => <option key={status} value={status}>{status}</option>)}
          </select>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader><TableRow>
              <TableHead className="min-w-56">Rule Name</TableHead>
              <TableHead className="min-w-36">Activity / Module</TableHead>
              <TableHead className="min-w-40">Approver Role</TableHead>
              <TableHead className="min-w-36">Amount Condition</TableHead>
              <TableHead className="min-w-28">Approval Level</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="min-w-32">Last Updated</TableHead>
              <TableHead className="min-w-40 text-right">Actions</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {pagination.pageItems.map((rule) => (
                <TableRow key={rule.id}>
                  <TableCell className="max-w-64"><p className="font-semibold text-slate-900">{rule.name}</p><p className="mt-1 truncate text-xs text-slate-500">{rule.description || "No description"}</p></TableCell>
                  <TableCell><span className="inline-flex items-center gap-1.5 text-sm text-slate-700"><FileText size={14} className="text-slate-400" />{rule.module}</span></TableCell>
                  <TableCell className="font-medium text-slate-700">{rule.approverRole}</TableCell>
                  <TableCell className="text-sm text-slate-600">{amountCondition(rule)}</TableCell>
                  <TableCell><span className="inline-flex rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">{rule.level}</span></TableCell>
                  <TableCell><ApprovalStatusBadge status={rule.status} /></TableCell>
                  <TableCell className="text-sm text-slate-600">{formatApprovalDate(rule.lastUpdated)}</TableCell>
                  <TableCell><div className="flex justify-end gap-1.5">
                    <Button type="button" variant="outline" size="sm" onClick={() => openEdit(rule)} aria-label={`Edit ${rule.name}`}><Pencil size={14} /> Edit</Button>
                    <Button type="button" variant="outline" size="sm" onClick={() => setRuleStatus(rule)} aria-label={`${rule.status === "Active" ? "Disable" : "Enable"} ${rule.name}`}><Power size={14} /> {rule.status === "Active" ? "Disable" : "Enable"}</Button>
                  </div></TableCell>
                </TableRow>
              ))}
              {pagination.pageItems.length === 0 && <TableRow><TableCell colSpan={8} className="py-12 text-center"><div className="mx-auto max-w-sm"><p className="font-semibold text-slate-800">No approval rules found</p><p className="mt-1 text-sm text-slate-500">Try another search or filter, or add a new rule to this preview.</p></div></TableCell></TableRow>}
            </TableBody>
          </Table>
        </div>
        <DataPagination {...pagination.props} itemLabel="approval rules" />
      </Panel>

      <RuleDialog
        key={`${editingRule?.id ?? "new-rule"}-${dialogVersion}`}
        open={dialogOpen}
        initialRule={editingRule}
        roles={availableRoleNames}
        onOpenChange={(open) => { setDialogOpen(open); if (!open) setEditingRule(null); }}
        onSave={saveRule}
      />

      <Dialog open={disablePrompt !== null} onOpenChange={(open) => { if (!open) setDisablePrompt(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Disable approval rule?</DialogTitle><DialogDescription>{disablePrompt?.rule.name} will be marked inactive in this local preview. Existing backend configuration, if any, will not be changed.</DialogDescription></DialogHeader>
          {disablePrompt?.draft && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Your other edits will also be applied if you confirm.</p>}
          <DialogFooter><Button type="button" variant="outline" onClick={() => setDisablePrompt(null)}>Cancel</Button><Button type="button" variant="destructive" onClick={confirmDisable}><Power size={15} /> Disable rule</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
