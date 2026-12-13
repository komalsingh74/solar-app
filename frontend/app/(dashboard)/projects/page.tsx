"use client";

import { Avatar, Chip, KV, PageHeader, Panel, StatusBadge, Tone, AreaField, SelectField, TextField, tabCls, tabsListCls } from "@/components/ui/page-layout";
import { DetailDialog, SideSheet, d, darkBtn, dayLabel, fmtDate, outBtn, thCls } from "@/components/master/module-kit";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowUpRight, BarChart3, CalendarDays, Check, CircleDollarSign, Download, Eye, FileText, FolderKanban, Hammer, IndianRupee, Pencil, Plus, Search, Trash2, TrendingUp, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import api from "@/lib/api";
import { getAllPages } from "@/lib/api-pagination";
import TableSkeleton from "@/components/common/TableSkeleton";
import DataPagination, { usePagination } from "@/components/common/data-pagination";
import EmployeePicker, { type EmployeeOption } from "@/components/hr/employee-picker";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { projectSchema } from "@/lib/validation/project";
import { FieldError, RequiredFieldLegend, RequiredIndicator } from "@/components/forms/form-field";
import { handleApiFormError } from "@/lib/api-error";

const STAGES = ["Survey approved", "Material dispatched", "Structure", "Panels mounted", "Wiring & inverter", "Net-meter & inspection", "Commissioned"];
const NET = ["Not applied", "Applied", "Approved", "Installed"];
const SUBSIDY = ["Not applicable", "Applied", "Approved", "Received"];
const FILTERS = ["On track", "Delayed", "Completed"];
const statusTone: Record<string, Tone> = { "On track": "indigo", Delayed: "red", Completed: "green" };
const netTone: Record<string, Tone> = { "Not applied": "slate", Applied: "amber", Approved: "indigo", Installed: "green" };

type Option = { id: string; name: string };
type SurveyOption = { id: string; customerId: string; name: string };
type Project = { id: string; customerId: string; surveyId: string; engineerId: string; engineerSecondary: string; teamId: string; code: string; customer: string; location: string; kw: string; stage: string; engineer: string; crew: string; start: string; target: string; netMeter: string; subsidy: string; notes: string };
type ProjectExpense = { id: string; projectId: string; date: string; category: string; amount: number; status: string };
type ProjectTab = "overview" | "projects" | "costing" | "budget" | "reports";
type DemoProject = {
  id: string; code: string; customer: string; location: string; kw: number;
  status: string; revenue: number; budget: number;
  categories: { name: string; amount: number }[];
};
const PROJECT_TABS: { id: ProjectTab; label: string; icon: typeof FolderKanban }[] = [
  { id: "overview", label: "Project Overview", icon: FolderKanban },
  { id: "projects", label: "All Projects", icon: Hammer },
  { id: "costing", label: "Project Costing & Profitability", icon: IndianRupee },
  { id: "budget", label: "Budget vs Actual", icon: BarChart3 },
  { id: "reports", label: "Financial Reports", icon: FileText },
];
const COST_COLORS = ["bg-blue-600", "bg-emerald-500", "bg-amber-500", "bg-violet-500", "bg-rose-500", "bg-cyan-500"];
const DEMO_CATEGORIES = [
  { name: "Material", amount: 1_820_000, budget: 2_000_000 },
  { name: "Labour", amount: 750_000, budget: 800_000 },
  { name: "Transportation", amount: 420_000, budget: 500_000 },
  { name: "Other expenses", amount: 580_000, budget: 550_000 },
];
const DEMO_MONTHS = [
  { label: "Jan", actual: 90000, budget: 100000 },
  { label: "Feb", actual: 180000, budget: 200000 },
  { label: "Mar", actual: 220000, budget: 250000 },
  { label: "Apr", actual: 270000, budget: 300000 },
  { label: "May", actual: 290000, budget: 310000 },
  { label: "Jun", actual: 300000, budget: 320000 },
  { label: "Jul", actual: 310000, budget: 340000 },
  { label: "Aug", actual: 330000, budget: 350000 },
  { label: "Sep", actual: 340000, budget: 360000 },
  { label: "Oct", actual: 360000, budget: 380000 },
  { label: "Nov", actual: 400000, budget: 420000 },
  { label: "Dec", actual: 480000, budget: 520000 },
];
const DEMO_PROJECTS: DemoProject[] = [
  { id: "demo-agra", code: "SP-2025-014", customer: "Solar Plant – Agra", location: "Agra, Uttar Pradesh", kw: 25, status: "Completed", revenue: 1_850_000, budget: 1_400_000, categories: [{ name: "Material", amount: 620_000 }, { name: "Labour", amount: 280_000 }, { name: "Transportation", amount: 150_000 }, { name: "Other expenses", amount: 200_000 }] },
  { id: "demo-noida", code: "SP-2025-021", customer: "Rooftop Project – Noida", location: "Noida, Uttar Pradesh", kw: 18, status: "On track", revenue: 1_600_000, budget: 1_250_000, categories: [{ name: "Material", amount: 600_000 }, { name: "Labour", amount: 250_000 }, { name: "Transportation", amount: 140_000 }, { name: "Other expenses", amount: 180_000 }] },
  { id: "demo-delhi", code: "SP-2025-028", customer: "Commercial Plant – Delhi", location: "Delhi, NCR", kw: 32, status: "Delayed", revenue: 1_400_000, budget: 1_200_000, categories: [{ name: "Material", amount: 600_000 }, { name: "Labour", amount: 220_000 }, { name: "Transportation", amount: 130_000 }, { name: "Other expenses", amount: 200_000 }] },
];
const inr = (amount: number) => `₹${Math.round(amount).toLocaleString("en-IN")}`;
const expenseFromApi = (record: Record<string, unknown>): ProjectExpense => {
  const project = record.project && typeof record.project === "object" ? record.project as Record<string, unknown> : null;
  const category = record.category && typeof record.category === "object" ? record.category as Record<string, unknown> : null;
  return {
    id: String(record._id ?? ""),
    projectId: String(project?._id ?? record.project ?? ""),
    date: String(record.expenseDate ?? "").slice(0, 10),
    category: String(category?.categoryName ?? "Uncategorized"),
    amount: Number(record.amount ?? 0),
    status: String(record.status ?? "pending"),
  };
};
const blank = (): Project => ({ id: "", customerId: "", surveyId: "", engineerId: "", engineerSecondary: "", teamId: "", code: "", customer: "", location: "", kw: "5", stage: STAGES[0], engineer: "", crew: "", start: d(0), target: d(14), netMeter: "Not applied", subsidy: "Not applicable", notes: "" });
const asDate = (value: unknown) => value ? new Date(String(value)).toISOString().slice(0, 10) : "";
const fromApi = (record: Record<string, unknown>): Project => {
  const customer = record.customer && typeof record.customer === "object" ? record.customer as Record<string, unknown> : null;
  const engineer = record.engineer && typeof record.engineer === "object" ? record.engineer as Record<string, unknown> : null;
  const legacyEngineer = record.engineerUserId && typeof record.engineerUserId === "object" ? record.engineerUserId as Record<string, unknown> : null;
  const team = record.installationTeam && typeof record.installationTeam === "object" ? record.installationTeam as Record<string, unknown> : null;
  const survey = record.siteSurvey && typeof record.siteSurvey === "object" ? record.siteSurvey as Record<string, unknown> : null;
  return {
    ...blank(), id: String(record._id ?? ""), code: String(record.projectCode ?? ""),
    customerId: String(customer?._id ?? record.customer ?? ""), customer: String(customer?.customerName ?? ""),
    surveyId: String(survey?._id ?? record.siteSurvey ?? ""),
    location: String(record.siteAddress ?? ""), kw: String(record.systemSizeKw ?? "5"),
    stage: String(record.stage ?? STAGES[0]), engineerId: String(engineer?._id ?? legacyEngineer?._id ?? record.engineer ?? record.engineerUserId ?? ""),
    engineer: String(engineer?.fullName ?? legacyEngineer?.name ?? ""),
    engineerSecondary: engineer ? `${String(engineer.employeeCode ?? "")}${engineer.designation ? ` · ${String(engineer.designation)}` : ""}` : "",
    teamId: String(team?._id ?? record.installationTeam ?? ""),
    crew: String(team?.teamName ?? ""), start: asDate(record.startDate), target: asDate(record.targetDate),
    netMeter: String(record.netMeteringStatus ?? "Not applied"), subsidy: String(record.subsidyStatus ?? "Not applicable"),
    notes: String(record.notes ?? ""),
  };
};

const idx = (p: Project) => STAGES.indexOf(p.stage);
const pct = (p: Project) => Math.round(((idx(p) + 1) / STAGES.length) * 100);
const state = (p: Project) => (idx(p) === STAGES.length - 1 ? "Completed" : p.target < d(0) ? "Delayed" : "On track");

function SectionHeading({ title, subtitle, icon: Icon }: { title: string; subtitle?: string; icon: typeof FolderKanban }) {
  return <div className="mb-4 flex items-start gap-2.5"><span className="mt-0.5 text-blue-700"><Icon size={18} /></span><div><h2 className="text-sm font-bold text-slate-900">{title}</h2>{subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}</div></div>;
}

function FinanceStat({ label, value, note, icon: Icon, tone }: { label: string; value: string; note: string; icon: typeof FolderKanban; tone: string }) {
  return <Panel className="flex min-w-0 items-center gap-3 p-3.5"><span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${tone}`}><Icon size={19} /></span><div className="min-w-0"><p className="text-[11px] text-slate-500">{label}</p><p className="truncate text-base font-bold tracking-tight text-slate-900">{value}</p><p className="truncate text-[10px] text-slate-500">{note}</p></div></Panel>;
}

function NoFinancialData({ title, detail }: { title: string; detail: string }) {
  return <div className="flex min-h-40 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-5 py-7 text-center"><span className="mb-2 grid h-9 w-9 place-items-center rounded-full bg-white text-slate-400 shadow-sm"><CircleDollarSign size={17} /></span><p className="text-sm font-semibold text-slate-700">{title}</p><p className="mt-1 max-w-md text-xs leading-5 text-slate-500">{detail}</p></div>;
}

export default function ProjectsPage() {
  const [list, setList] = useState<Project[]>([]);
  const [expenses, setExpenses] = useState<ProjectExpense[]>([]);
  const [customers, setCustomers] = useState<Option[]>([]);
  const [surveys, setSurveys] = useState<SurveyOption[]>([]);
  const [engineers, setEngineers] = useState<EmployeeOption[]>([]);
  const [teams, setTeams] = useState<Option[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [requestError, setRequestError] = useState("");
  const [expenseError, setExpenseError] = useState("");
  const [expensesLoading, setExpensesLoading] = useState(true);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("all");
  const [tab, setTab] = useState<ProjectTab>("overview");
  const [dateRange, setDateRange] = useState("12");
  const [financialProjectId, setFinancialProjectId] = useState("");
  const [sampleMode, setSampleMode] = useState<boolean | null>(null);
  const [draft, setDraft] = useState<Project>(blank());
  const form = useForm<Project>({ defaultValues: blank(), resolver: zodResolver(projectSchema) as unknown as Resolver<Project>, mode: "onSubmit" });
  const [formOpen, setFormOpen] = useState(false);
  const [viewId, setViewId] = useState<string | null>(null);
  const view = list.find((p) => p.id === viewId);

  const load = async () => {
    const [records, optionsResponse] = await Promise.all([getAllPages<Record<string, unknown>>("/solar-projects"), api.get("/solar-projects/options")]);
    setList(records.map((record) => fromApi(record)));
    const options = optionsResponse.data?.data;
    setCustomers((options?.customers ?? []).map((item: Record<string, unknown>) => ({ id: String(item._id), name: String(item.customerName) })));
    setSurveys((options?.surveys ?? []).map((item: Record<string, unknown>) => {
      const customer = item.customer && typeof item.customer === "object" ? item.customer as Record<string, unknown> : null;
      return { id: String(item._id), customerId: String(customer?._id ?? ""), name: String(item.surveyNumber ?? item._id) };
    }));
    setEngineers((options?.engineers ?? []).map((item: Record<string, unknown>) => ({
      id: String(item._id), name: String(item.fullName ?? item.name ?? ""),
      code: String(item.employeeCode ?? ""), designation: String(item.designation ?? ""),
      department: String(item.department ?? ""), role: String(item.systemRole ?? ""),
    })));
    setTeams((options?.teams ?? []).map((item: Record<string, unknown>) => ({ id: String(item._id), name: String(item.teamName) })));
    setRequestError("");
  };

  useEffect(() => {
    let active = true;
    load().catch((error: { userMessage?: string; message?: string }) => { if (active) setRequestError(error.userMessage || error.message || "Could not load projects."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    getAllPages<Record<string, unknown>>("/expenses")
      .then((records) => { if (active) { setExpenses(records.map(expenseFromApi)); setExpenseError(""); } })
      .catch((error: { userMessage?: string; message?: string }) => {
        if (active) setExpenseError(error.userMessage || error.message || "Project expense data is unavailable.");
      })
      .finally(() => { if (active) setExpensesLoading(false); });
    return () => { active = false; };
  }, []);

  const rows = useMemo(
    () => list.filter((p) => (filter === "all" || state(p) === filter) && `${p.code} ${p.customer} ${p.location} ${p.engineer}`.toLowerCase().includes(q.toLowerCase())),
    [list, q, filter],
  );
  const rangeStart = useMemo(() => {
    if (dateRange === "all") return "";
    const date = new Date();
    date.setMonth(date.getMonth() - Number(dateRange));
    return date.toISOString().slice(0, 10);
  }, [dateRange]);
  const financialExpenses = useMemo(
    () => expenses.filter((expense) => expense.projectId && /^\d{4}-\d{2}-\d{2}$/.test(expense.date) && expense.status !== "rejected" && (!rangeStart || expense.date >= rangeStart) && expense.date <= d(0)),
    [expenses, rangeStart],
  );
  const projectExpenses = useMemo(() => {
    const projectIds = new Set(list.map((project) => project.id));
    return financialExpenses.filter((expense) => projectIds.has(expense.projectId));
  }, [financialExpenses, list]);
  const useDemoData = sampleMode ?? (!expensesLoading && projectExpenses.length === 0);
  const demoMonthCount = dateRange === "all" ? DEMO_MONTHS.length : Math.min(Number(dateRange), DEMO_MONTHS.length);
  const demoMonths = DEMO_MONTHS.slice(-demoMonthCount);
  const demoActualRatio = demoMonths.reduce((sum, month) => sum + month.actual, 0) / DEMO_MONTHS.reduce((sum, month) => sum + month.actual, 0);
  const demoBudgetRatio = demoMonths.reduce((sum, month) => sum + month.budget, 0) / DEMO_MONTHS.reduce((sum, month) => sum + month.budget, 0);
  const expenseByProject = useMemo(() => {
    const totals = new Map<string, number>();
    projectExpenses.forEach((expense) => totals.set(expense.projectId, (totals.get(expense.projectId) ?? 0) + expense.amount));
    return totals;
  }, [projectExpenses]);
  const expensesByCategory = useMemo(() => {
    const totals = new Map<string, number>();
    projectExpenses.forEach((expense) => totals.set(expense.category, (totals.get(expense.category) ?? 0) + expense.amount));
    return [...totals.entries()].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount);
  }, [projectExpenses]);
  const selectedProject = list.find((project) => project.id === financialProjectId) ?? rows[0] ?? list[0];
  const selectedExpenses = selectedProject ? projectExpenses.filter((expense) => expense.projectId === selectedProject.id) : [];
  const selectedTotal = selectedExpenses.reduce((sum, expense) => sum + expense.amount, 0);
  const selectedCategories = useMemo(() => {
    const totals = new Map<string, number>();
    selectedExpenses.forEach((expense) => totals.set(expense.category, (totals.get(expense.category) ?? 0) + expense.amount));
    return [...totals.entries()].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount);
  }, [selectedExpenses]);
  const financeCategories = useDemoData
    ? DEMO_CATEGORIES.map((category) => ({ ...category, amount: Math.round(category.amount * demoActualRatio), budget: Math.round(category.budget * demoBudgetRatio) }))
    : expensesByCategory.map((category) => ({ ...category, budget: null }));
  const financeCost = financeCategories.reduce((sum, category) => sum + category.amount, 0);
  const financeBudget = financeCategories.reduce((sum, category) => sum + (category.budget ?? 0), 0);
  const demoRevenue = DEMO_PROJECTS.reduce((sum, project) => sum + project.revenue, 0) * demoActualRatio;
  const demoProfit = demoRevenue - financeCost;
  const demoMargin = demoRevenue ? demoProfit / demoRevenue * 100 : 0;
  const selectedDemoProject = DEMO_PROJECTS.find((project) => project.id === financialProjectId) ?? DEMO_PROJECTS[0];
  const selectedDemoCategories = selectedDemoProject.categories.map((category) => ({ ...category, amount: Math.round(category.amount * demoActualRatio) }));
  const selectedDemoCost = selectedDemoCategories.reduce((sum, category) => sum + category.amount, 0);
  const selectedDemoRevenue = selectedDemoProject.revenue * demoActualRatio;
  const selectedDemoProfit = selectedDemoRevenue - selectedDemoCost;
  const selectedDemoMargin = selectedDemoRevenue ? selectedDemoProfit / selectedDemoRevenue * 100 : 0;
  const demoProjectsVisible = DEMO_PROJECTS.filter((project) => (filter === "all" || project.status === filter) && `${project.code} ${project.customer} ${project.location}`.toLowerCase().includes(q.toLowerCase()));
  const pagination = usePagination(rows, { resetKey: `${q}|${filter}` });
  const set = (k: keyof Project) => (v: string) => { setDraft((s) => ({ ...s, [k]: v })); form.setValue(k, v as never, { shouldDirty: true, shouldValidate: true }); };
  const openForm = (p: Project) => { setDraft({ ...p }); form.reset({ ...p }); setFormOpen(true); };
  const save = form.handleSubmit(async (values) => {
    setBusy(true);
    setRequestError("");
    try {
      const payload = {
        customerId: values.customerId, siteSurveyId: values.surveyId || null, siteAddress: values.location, systemSizeKw: Number(values.kw),
        stage: values.stage,
        engineerId: !values.engineerId ? null : engineers.some((engineer) => engineer.id === values.engineerId) ? values.engineerId : values.id ? undefined : null,
        installationTeamId: values.teamId || null,
        startDate: values.start, targetDate: values.target, netMeteringStatus: values.netMeter,
        subsidyStatus: values.subsidy, notes: values.notes,
      };
      const response = values.id ? await api.patch(`/solar-projects/${values.id}`, payload, { suppressGlobalErrorToast: true }) : await api.post("/solar-projects", payload, { suppressGlobalErrorToast: true });
      const saved = fromApi(response.data?.data?.item);
      setList((current) => values.id ? current.map((item) => item.id === saved.id ? saved : item) : [saved, ...current]);
      setFormOpen(false);
    } catch (error) {
      const result = handleApiFormError<Project>(error, { setError: form.setError, fallback: "Could not save project." });
      setRequestError(result.hasFieldErrors ? "Correct the highlighted fields and try again." : "");
    } finally { setBusy(false); }
  });
  const advance = async (project: Project) => {
    const next = STAGES[idx(project) + 1];
    if (!next) return;
    try {
      const response = await api.patch(`/solar-projects/${project.id}`, { stage: next });
      const saved = fromApi(response.data?.data?.item);
      setList((current) => current.map((item) => item.id === saved.id ? saved : item));
      if (viewId === project.id) setViewId(saved.id);
    } catch (error) {
      const err = error as { userMessage?: string; message?: string };
      setRequestError(err.userMessage || err.message || "Could not update project stage.");
    }
  };
  const exportFinancialReport = () => {
    const header = ["Data type", "Project code", "Customer", "Status", "Revenue", "Budget / recorded cost", "Gross profit", "Profit margin"];
    const lines = useDemoData
      ? demoProjectsVisible.map((project) => {
        const cost = project.categories.reduce((sum, category) => sum + category.amount, 0) * demoActualRatio;
        const revenue = project.revenue * demoActualRatio;
        return ["DEMO SAMPLE — NOT REAL DATA", project.code, project.customer, project.status, Math.round(revenue), Math.round(project.budget * demoBudgetRatio), Math.round(revenue - cost), `${revenue ? ((revenue - cost) / revenue * 100).toFixed(1) : "0.0"}%`];
      })
      : rows.map((project) => [
        "Live API",
        project.code,
        project.customer,
        state(project),
        "Not configured",
        expenseByProject.get(project.id) ?? "Not recorded",
        "Not configured",
        "Not configured",
      ]);
    const csv = [header, ...lines].map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "solar-project-financial-report.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  };
  const remove = async (project: Project) => {
    if (!window.confirm(`Delete ${project.code}?`)) return;
    try {
      await api.delete(`/solar-projects/${project.id}`);
      setList((current) => current.filter((item) => item.id !== project.id));
      if (viewId === project.id) setViewId(null);
    } catch (error) {
      const err = error as { userMessage?: string; message?: string };
      setRequestError(err.userMessage || err.message || "Could not delete project.");
    }
  };

  return (
    <div className="!space-y-2">
      <PageHeader title="Solar Projects / Installations" subtitle="Track project delivery, recorded costs and financial performance.">
        <Button size="lg" className={darkBtn} onClick={() => openForm(blank())}><Plus /> New project</Button>
      </PageHeader>

      {requestError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{requestError}</p>}

      <Panel className="overflow-hidden">
        <div role="tablist" aria-label="Project finance sections" className="flex gap-1 overflow-x-auto border-b border-slate-100 p-1.5">
          {PROJECT_TABS.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
              className={`inline-flex min-h-9 shrink-0 items-center gap-2 rounded-lg px-3 text-xs font-medium transition sm:text-sm ${tab === id ? "bg-blue-50 text-blue-800 shadow-sm" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"}`}>
              <Icon size={15} />{label}
            </button>
          ))}
        </div>
      </Panel>

      <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Search projects, customers, engineers..." aria-label="Search projects" className="h-10 rounded-xl border-slate-200 bg-slate-50 pl-10" />
        </div>
        <Select value={filter || null} onValueChange={(value) => setFilter(value ?? "")}>
          <SelectTrigger className="h-10 w-full rounded-xl border-slate-200 bg-white sm:w-40" aria-label="Filter projects by status"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">All statuses</SelectItem>{FILTERS.map((status) => <SelectItem key={status} value={status}>{status}</SelectItem>)}</SelectContent>
        </Select>
        <div className="relative flex items-center">
          <CalendarDays size={15} className="pointer-events-none absolute left-3 text-slate-400" />
          <select aria-label="Financial date range" value={dateRange} onChange={(event) => setDateRange(event.target.value)} className="h-10 w-full appearance-none rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-700 outline-none focus-visible:ring-2 focus-visible:ring-blue-500/30 sm:w-44">
            <option value="3">Last 3 months</option><option value="6">Last 6 months</option><option value="12">Last 12 months</option><option value="all">All time</option>
          </select>
        </div>
      </div>

      <div className={`flex flex-col gap-2 rounded-xl border px-3 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between ${useDemoData ? "border-amber-200 bg-amber-50 text-amber-900" : "border-slate-200 bg-white text-slate-600"}`}>
        <p role="status"><strong>{expensesLoading && !useDemoData ? "Loading financial data." : useDemoData ? "Demo data · illustrative only." : projectExpenses.length ? "Live financial data." : "No financial data selected."}</strong>{" "}{useDemoData ? `${expenseError ? "The linked expense feed is unavailable. " : ""}Sample figures are for UI preview only; they are not saved or sent to the API. Project CRUD remains connected to live data.` : projectExpenses.length ? "Financial figures shown are sourced from linked project expenses." : "No linked expenses are available. You can show the sample preview without changing project data."}</p>
        <button type="button" onClick={() => setSampleMode(!useDemoData)} className="shrink-0 self-start rounded-lg border border-current/20 px-2.5 py-1.5 font-semibold hover:bg-white/70 sm:self-auto">
          {useDemoData ? "Hide sample data" : projectExpenses.length ? "Preview sample data" : "Show sample data"}
        </button>
      </div>

      {tab === "overview" && <>
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <FinanceStat icon={FolderKanban} tone="bg-blue-50 text-blue-600" label="Total Projects" value={useDemoData ? String(DEMO_PROJECTS.length) : loading ? "Loading…" : String(list.length)} note={useDemoData ? "Sample portfolio" : `${list.filter((project) => state(project) !== "Completed").length} active`} />
          <FinanceStat icon={IndianRupee} tone="bg-emerald-50 text-emerald-600" label="Total Project Value" value={useDemoData ? inr(demoRevenue) : "Not available"} note={useDemoData ? "Sample revenue" : "No revenue field in project data"} />
          <FinanceStat icon={Wallet} tone="bg-amber-50 text-amber-600" label="Recorded Project Cost" value={useDemoData ? inr(financeCost) : expensesLoading ? "Loading…" : expenseError ? "Unavailable" : inr([...expenseByProject.values()].reduce((sum, amount) => sum + amount, 0))} note={useDemoData ? "Sample cost total" : "Non-rejected linked expenses"} />
          <FinanceStat icon={TrendingUp} tone="bg-green-50 text-green-600" label="Gross Profit" value={useDemoData ? inr(demoProfit) : "Not available"} note={useDemoData ? "Sample revenue minus cost" : "Requires project revenue data"} />
          <FinanceStat icon={CircleDollarSign} tone="bg-violet-50 text-violet-600" label="Profit Margin" value={useDemoData ? `${demoMargin.toFixed(1)}%` : "Not configured"} note={useDemoData ? "Sample portfolio margin" : "Requires revenue and cost basis"} />
        </section>

        <div className="grid gap-3 xl:grid-cols-12">
          <Panel className="p-4 xl:col-span-4">
            <SectionHeading title="Project Financial Summary" subtitle={useDemoData ? "Sample project portfolio · selected date range" : "Recorded expense totals · selected date range"} icon={BarChart3} />
            {useDemoData ? <>
              <div className="divide-y divide-slate-100">
                <div className="flex justify-between gap-3 py-2 text-xs"><span className="text-slate-600">Customer order value / revenue</span><span className="font-semibold tabular-nums text-slate-800">{inr(demoRevenue)}</span></div>
                {financeCategories.map((category, index) => (
                  <div key={category.name} className="flex items-center justify-between gap-3 py-2 text-xs">
                    <span className="flex min-w-0 items-center gap-2 text-slate-600"><i className={`h-2 w-2 shrink-0 rounded-full ${COST_COLORS[index % COST_COLORS.length]}`} /> <span className="truncate">{category.name}</span></span>
                    <span className="shrink-0 font-semibold tabular-nums text-slate-800">{inr(category.amount)}</span>
                  </div>
                ))}
                <div className="flex justify-between gap-3 pt-2 text-sm font-bold text-slate-900"><span>Total project cost</span><span>{inr(financeCost)}</span></div>
                <div className="flex justify-between gap-3 pt-2 text-sm font-bold text-emerald-700"><span>Gross profit · sample</span><span>{inr(demoProfit)}</span></div>
              </div>
            </> : expensesLoading ? <p className="py-8 text-center text-sm text-slate-500">Loading project expenses…</p> : expenseError ? <p role="status" className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">{expenseError}</p> : financeCategories.length ? <>
              <div className="divide-y divide-slate-100">{financeCategories.slice(0, 5).map((category, index) => <div key={category.name} className="flex items-center justify-between gap-3 py-2 text-xs"><span className="flex min-w-0 items-center gap-2 text-slate-600"><i className={`h-2 w-2 shrink-0 rounded-full ${COST_COLORS[index % COST_COLORS.length]}`} />{category.name}</span><span className="font-semibold tabular-nums text-slate-800">{inr(category.amount)}</span></div>)}<div className="flex justify-between gap-3 pt-2 text-sm font-bold text-slate-900"><span>Total recorded expenses</span><span>{inr(financeCost)}</span></div></div>
              <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-[11px] leading-4 text-slate-500">Revenue, material/labour splits and other expense allocations are not separately available in current project data.</p>
            </> : <NoFinancialData title="No linked expenses in this period" detail="Project costs will appear here when expenses are recorded against a solar project." />}
          </Panel>

          <Panel className="p-4 xl:col-span-5">
            <SectionHeading title="Budget vs Actual" subtitle={useDemoData ? "Illustrative budget and cost comparison" : "Project expenses by recorded category"} icon={BarChart3} />
            {!financeCategories.length ? <NoFinancialData title={expenseError ? "Expense data unavailable" : "No recorded expense data"} detail={expenseError || "Recorded project expenses will populate this chart. Budget values are not currently available."} /> : <>
              <div className="mb-3 flex justify-end gap-4 text-[11px] text-slate-500"><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-blue-600" /> Actual cost</span><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-emerald-500" />{useDemoData ? "Budget · sample" : "Budget unavailable"}</span></div>
              <div className="space-y-3">
                {financeCategories.slice(0, 5).map((category, index) => {
                  const max = Math.max(...financeCategories.map((item) => Math.max(item.amount, item.budget ?? 0)), 1);
                  return <div key={category.name} className="grid grid-cols-[78px_1fr_auto] items-center gap-2 text-[11px]">
                    <span className="truncate text-slate-600" title={category.name}>{category.name}</span>
                    <div className="space-y-1"><div className="h-2 rounded bg-slate-50"><div className={`h-2 rounded ${COST_COLORS[index % COST_COLORS.length]}`} style={{ width: `${Math.max(3, category.amount / max * 100)}%` }} /></div><div className="h-2 rounded bg-slate-50">{category.budget !== null && category.budget !== undefined && <div className="h-2 rounded bg-emerald-500" style={{ width: `${Math.max(3, category.budget / max * 100)}%` }} />}</div></div>
                    <span className="w-24 text-right font-semibold tabular-nums text-slate-700">{inr(category.amount)}<small className="block font-normal text-slate-400">{category.budget == null ? "Budget —" : `Budget ${inr(category.budget)}`}</small></span>
                  </div>;
                })}
              </div>
              {!useDemoData && <p className="mt-4 text-[11px] text-slate-500">Budget bars and cost variance are unavailable because no project budget data is configured.</p>}
            </>}
          </Panel>

          <Panel className="p-4 xl:col-span-3">
            <SectionHeading title="Cost Variance" subtitle="Budget comparison status" icon={CircleDollarSign} />
            {useDemoData ? (() => {
              const under = financeCategories.reduce((sum, category) => sum + Math.max(0, (category.budget ?? 0) - category.amount), 0);
              const over = financeCategories.reduce((sum, category) => sum + Math.max(0, category.amount - (category.budget ?? 0)), 0);
              const totalVariance = under + over || 1;
              const underPercent = under / totalVariance * 100;
              return <div className="flex flex-col items-center py-2">
                <div className="grid h-32 w-32 place-items-center rounded-full" style={{ background: `conic-gradient(#22c55e 0% ${underPercent}%, #ef4444 ${underPercent}% 100%)` }}>
                  <div className="grid h-24 w-24 place-items-center rounded-full bg-white text-center"><div><p className="text-base font-bold text-slate-900">{inr(financeBudget - financeCost)}</p><p className="text-[10px] text-slate-500">Net savings</p></div></div>
                </div>
                <div className="mt-4 w-full space-y-2 text-xs"><p className="flex justify-between text-emerald-700"><span>Under budget</span><strong>{inr(under)}</strong></p><p className="flex justify-between text-rose-600"><span>Over budget</span><strong>{inr(over)}</strong></p><p className="text-center text-[10px] text-slate-400">Illustrative sample variance</p></div>
              </div>;
            })() : <div className="flex flex-col items-center justify-center py-2"><div className="grid h-32 w-32 place-items-center rounded-full border-[14px] border-slate-100"><div className="text-center"><p className="text-xl font-bold text-slate-400">—</p><p className="text-[10px] text-slate-500">Variance</p></div></div><p className="mt-4 text-sm font-semibold text-slate-700">Budget not configured</p><p className="mt-1 text-center text-[11px] leading-4 text-slate-500">Add budget data to calculate under/over budget performance.</p></div>}
          </Panel>

          <Panel className="p-4 xl:col-span-8">
            <SectionHeading title="Monthly Cumulative Budget vs Actual" subtitle={useDemoData ? "Illustrative sample budget and actual trend" : "Cumulative linked expenses · budget series unavailable"} icon={TrendingUp} />
            {useDemoData || projectExpenses.length ? (() => {
              const chartMonths = useDemoData
                ? demoMonths.map((month, index) => ({ key: `sample-${index}`, label: month.label, actual: month.actual, budget: month.budget }))
                : (() => {
                  const today = new Date();
                  const monthCount = dateRange === "all" ? 12 : Math.min(Number(dateRange), 12);
                  const months = Array.from({ length: monthCount }, (_, index) => {
                    const date = new Date(today.getFullYear(), today.getMonth() - monthCount + 1 + index, 1);
                    return { key: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`, label: date.toLocaleDateString("en-IN", { month: "short" }), actual: 0, budget: null as number | null };
                  });
                  projectExpenses.forEach((expense) => {
                    const month = months.find((entry) => entry.key === expense.date.slice(0, 7));
                    if (month) month.actual += expense.amount;
                  });
                  return months;
                })();
              let cumulativeActual = 0;
              let cumulativeBudget = 0;
              const points = chartMonths.map((month, index) => {
                cumulativeActual += month.actual;
                if (month.budget !== null) cumulativeBudget += month.budget;
                return { ...month, cumulativeActual, cumulativeBudget, x: 24 + index * 500 / Math.max(1, chartMonths.length - 1) };
              });
              const maxCumulative = Math.max(1, ...points.map((point) => Math.max(point.cumulativeActual, point.cumulativeBudget)));
              const normalized = points.map((point) => ({ ...point, actualY: 118 - point.cumulativeActual / maxCumulative * 92, budgetY: 118 - point.cumulativeBudget / maxCumulative * 92 }));
              return <div className="overflow-x-auto">
                <div className="mb-2 flex justify-end gap-4 text-[11px] text-slate-500"><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-emerald-500" /> Actual cost</span>{useDemoData ? <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-blue-600" /> Budget · sample</span> : <span className="text-slate-400">Budget unavailable</span>}</div>
                <svg viewBox="0 0 540 150" role="img" aria-label="Monthly cumulative budget and actual project costs" className="h-40 min-w-[500px] w-full">
                  {[0, 1, 2, 3].map((line) => <g key={line}><line x1="25" x2="525" y1={25 + line * 31} y2={25 + line * 31} stroke="#e2e8f0" strokeDasharray="3 4" /><text x="0" y={29 + line * 31} fill="#94a3b8" fontSize="9">{inr(maxCumulative * (3 - line) / 3)}</text></g>)}
                  {useDemoData && <polyline fill="none" stroke="#2563eb" strokeWidth="2" strokeDasharray="5 4" strokeLinecap="round" strokeLinejoin="round" points={normalized.map((point) => `${point.x},${point.budgetY}`).join(" ")} />}
                  <polyline fill="none" stroke="#10b981" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" points={normalized.map((point) => `${point.x},${point.actualY}`).join(" ")} />
                  {normalized.map((point) => <g key={point.key}><circle cx={point.x} cy={point.actualY} r="3" fill="#10b981"><title>{point.label} actual: {inr(point.cumulativeActual)}</title></circle>{useDemoData && <circle cx={point.x} cy={point.budgetY} r="2.5" fill="#2563eb"><title>{point.label} budget: {inr(point.cumulativeBudget)}</title></circle>}<text x={point.x} y="142" textAnchor="middle" fill="#64748b" fontSize="9">{point.label}</text></g>)}
                </svg>
              </div>;
            })() : <NoFinancialData title={expenseError ? "Expense data unavailable" : "Expense trend unavailable"} detail={expenseError || "A cumulative expense trend will appear when linked project expenses are recorded."} />}
          </Panel>

          <Panel className="p-4 xl:col-span-4">
            <SectionHeading title="Top Cost Categories" subtitle="Based on linked project expenses" icon={Wallet} />
            {financeCategories.length ? <div className="space-y-3">{financeCategories.slice(0, 5).map((category, index) => {
              const total = financeCategories.reduce((sum, item) => sum + item.amount, 0) || 1;
              const share = Math.round(category.amount / total * 100);
              return <div key={category.name}>
                <div className="mb-1 flex justify-between gap-2 text-xs"><span className="truncate text-slate-600">{category.name}</span><span className="shrink-0 font-medium text-slate-700">{share}% · {inr(category.amount)}</span></div>
                <div className="h-1.5 rounded-full bg-slate-100"><div className={`h-1.5 rounded-full ${COST_COLORS[index % COST_COLORS.length]}`} style={{ width: `${share}%` }} /></div>
              </div>;
            })}</div> : <NoFinancialData title={expenseError ? "Expense data unavailable" : expensesLoading ? "Loading project expenses" : "No cost categories yet"} detail={expenseError || (expensesLoading ? "Category totals will appear when expense records load." : "Expense categories will be summarized here.")} />}
          </Panel>

          <Panel className="p-4 xl:col-span-5">
            <SectionHeading title="Key Insights" subtitle="Insights based on current project and expense records" icon={TrendingUp} />
            <ul className="space-y-3 text-xs">
              <li className="flex gap-2.5 text-slate-700"><span className="mt-0.5 text-emerald-600"><Check size={14} /></span><span>{financeCategories[0] ? `Highest cost category: ${financeCategories[0].name} (${inr(financeCategories[0].amount)}).` : "No project-linked expenses found for this period."}</span></li>
              <li className="flex gap-2.5 text-slate-700"><span className="mt-0.5 text-blue-600"><ArrowUpRight size={14} /></span><span>{useDemoData ? `${DEMO_PROJECTS.filter((project) => project.status === "Delayed").length} sample project(s) show delayed status.` : `${list.filter((project) => state(project) === "Delayed").length} project(s) currently show delayed status.`}</span></li>
              <li className="flex gap-2.5 text-slate-700"><span className="mt-0.5 text-amber-600"><AlertTriangle size={14} /></span><span>{useDemoData ? `${inr(Math.max(0, financeBudget - financeCost))} illustrative net budget savings in the sample portfolio.` : "Revenue and approved project budgets are not present in the available project data."}</span></li>
            </ul>
          </Panel>

          <Panel className="p-4 xl:col-span-7">
            <div className="mb-3 flex items-center justify-between gap-3"><SectionHeading title="Recent Projects" subtitle="Project delivery overview" icon={FolderKanban} /><button type="button" onClick={() => setTab("projects")} className="shrink-0 text-xs font-semibold text-blue-700 hover:text-blue-900">View all <span aria-hidden="true">→</span></button></div>
            {useDemoData ? demoProjectsVisible.slice(0, 3).map((project) => <button key={project.id} type="button" onClick={() => { setFinancialProjectId(project.id); setTab("costing"); }} className="flex w-full items-center justify-between gap-3 border-b border-slate-100 py-2 text-left hover:bg-slate-50"><span className="min-w-0"><span className="block truncate text-xs font-semibold text-slate-800">{project.customer}</span><span className="block truncate text-[11px] text-slate-500">{project.code} · {project.location}</span></span><span className="flex shrink-0 items-center gap-2"><span className={`rounded-full px-2 py-1 text-[10px] ${project.status === "Delayed" ? "bg-rose-50 text-rose-700" : project.status === "Completed" ? "bg-emerald-50 text-emerald-700" : "bg-blue-50 text-blue-700"}`}>{project.status}</span><span className="text-xs font-semibold text-slate-700">{inr(project.categories.reduce((sum, category) => sum + category.amount, 0) * demoActualRatio)}</span></span></button>) : rows.slice(0, 3).map((project) => <button key={project.id} type="button" onClick={() => { setFinancialProjectId(project.id); setViewId(project.id); }} className="flex w-full items-center justify-between gap-3 border-b border-slate-100 py-2 text-left hover:bg-slate-50"><span className="min-w-0"><span className="block truncate text-xs font-semibold text-slate-800">{project.customer || project.code}</span><span className="block truncate text-[11px] text-slate-500">{project.code} · {project.location}</span></span><span className="flex shrink-0 items-center gap-2"><span className={`rounded-full px-2 py-1 text-[10px] ${state(project) === "Delayed" ? "bg-rose-50 text-rose-700" : state(project) === "Completed" ? "bg-emerald-50 text-emerald-700" : "bg-blue-50 text-blue-700"}`}>{state(project)}</span><span className="text-xs font-semibold text-slate-700">{expenseByProject.has(project.id) ? inr(expenseByProject.get(project.id) ?? 0) : "—"}</span></span></button>)}
            {!(useDemoData ? demoProjectsVisible.length : rows.length) && <p className="py-6 text-center text-sm text-slate-500">No projects match your filters.</p>}
          </Panel>
        </div>
      </>}

      {tab === "projects" && <Panel className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3"><div><h2 className="text-sm font-bold">All Projects</h2><p className="text-xs text-slate-500">Manage project delivery and open project details.</p></div><div className="flex items-center gap-2 text-xs text-slate-500"><Hammer size={14} /> {rows.length} projects</div></div>
        <div className="overflow-x-auto">
        <Table>
          <TableHeader className="bg-slate-50/70">
            <TableRow>{["Project", "Size", "Site engineer", "Progress", "Target", "Net-meter", "Status", "Recorded cost"].map((heading) => <TableHead key={heading} className={thCls}>{heading}</TableHead>)}<TableHead /></TableRow>
          </TableHeader>
          <TableBody>
            {pagination.pageItems.map((project) => (
              <TableRow key={project.id}>
                <TableCell className="px-4 py-3"><div className="flex items-center gap-3"><Avatar name={project.customer} /><div><p className="font-semibold">{project.customer}</p><p className="text-sm text-muted-foreground">{project.code} · {project.location}</p></div></div></TableCell>
                <TableCell className="px-4"><Chip>{project.kw} kW</Chip></TableCell>
                <TableCell className="px-4"><p>{project.engineer || "—"}</p>{project.crew && <p className="text-sm text-muted-foreground">{project.crew}</p>}</TableCell>
                <TableCell className="px-4"><div className="h-2 w-28 rounded-full bg-slate-100"><div className={`h-2 rounded-full ${state(project) === "Completed" ? "bg-green-600" : "bg-indigo-600"}`} style={{ width: `${pct(project)}%` }} /></div><p className="mt-1 text-xs text-muted-foreground">{project.stage}</p></TableCell>
                <TableCell className={`px-4 ${state(project) === "Delayed" ? "font-semibold text-red-600" : ""}`}>{fmtDate(project.target)}</TableCell>
                <TableCell className="px-4"><StatusBadge tone={netTone[project.netMeter]}>{project.netMeter}</StatusBadge></TableCell>
                <TableCell className="px-4"><StatusBadge tone={statusTone[state(project)]}>{state(project)}</StatusBadge></TableCell>
                <TableCell className="px-4 text-right font-semibold tabular-nums">{expenseByProject.has(project.id) ? inr(expenseByProject.get(project.id) ?? 0) : "—"}</TableCell>
                <TableCell className="px-4 text-right"><Button variant="ghost" size="icon" aria-label={`View ${project.code}`} onClick={() => setViewId(project.id)}><Eye /></Button><Button variant="ghost" size="icon" aria-label={`Edit ${project.code}`} onClick={() => openForm(project)}><Pencil /></Button><Button variant="ghost" size="icon" aria-label={`Delete ${project.code}`} onClick={() => void remove(project)}><Trash2 /></Button></TableCell>
              </TableRow>
            ))}
            {loading && rows.length === 0 && <TableRow><TableCell colSpan={9} className="p-0"><TableSkeleton rows={5} columns={9} embedded /></TableCell></TableRow>}
            {!loading && rows.length === 0 && <TableRow><TableCell colSpan={9} className="py-14 text-center text-muted-foreground">No projects match. Change the filter or add a new project.</TableCell></TableRow>}
          </TableBody>
        </Table>
        </div>
        <DataPagination {...pagination.props} itemLabel="projects" />
      </Panel>}

      {tab === "costing" && <div className="space-y-3">
        <Panel className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div><h2 className="text-sm font-bold text-slate-900">Project Costing & Profitability</h2><p className="mt-1 text-xs text-slate-500">{useDemoData ? "Illustrative project financial detail · sample only." : "Financial detail from project-linked expenses. Missing values are not estimated."}</p></div>
          <select aria-label="Select project financial detail" value={useDemoData ? selectedDemoProject.id : selectedProject?.id ?? ""} onChange={(event) => setFinancialProjectId(event.target.value)} className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm sm:w-80">
            {useDemoData ? DEMO_PROJECTS.map((project) => <option key={project.id} value={project.id}>{project.code} · {project.customer}</option>) : !list.length ? <option value="">No projects available</option> : list.map((project) => <option key={project.id} value={project.id}>{project.code} · {project.customer || "Customer not set"}</option>)}
          </select>
        </Panel>
        {useDemoData ? <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <FinanceStat icon={IndianRupee} tone="bg-blue-50 text-blue-600" label="Project Revenue" value={inr(selectedDemoRevenue)} note="Illustrative sample value" />
            <FinanceStat icon={Wallet} tone="bg-amber-50 text-amber-600" label="Total Project Cost" value={inr(selectedDemoCost)} note="Sample expense categories" />
            <FinanceStat icon={TrendingUp} tone="bg-emerald-50 text-emerald-600" label="Gross Profit" value={inr(selectedDemoProfit)} note="Sample revenue minus cost" />
            <FinanceStat icon={CircleDollarSign} tone="bg-violet-50 text-violet-600" label="Profit Margin" value={`${selectedDemoMargin.toFixed(1)}%`} note="Illustrative project margin" />
          </div>
          <div className="grid gap-3 xl:grid-cols-5">
            <Panel className="p-4 xl:col-span-2">
              <SectionHeading title={`${selectedDemoProject.customer} · Financial Summary`} subtitle={`${selectedDemoProject.code} · ${selectedDemoProject.kw} kW · ${selectedDemoProject.location}`} icon={CircleDollarSign} />
              <div className="divide-y divide-slate-100 text-xs">
                <div className="flex justify-between gap-3 py-2 text-slate-600"><span>Customer order value / revenue</span><span>{inr(selectedDemoRevenue)}</span></div>
                {selectedDemoCategories.map((category) => <div key={category.name} className="flex justify-between gap-3 py-2 text-slate-600"><span>{category.name}</span><span>{inr(category.amount)}</span></div>)}
                <div className="flex justify-between gap-3 py-2 text-slate-600"><span>Project budget</span><span>{inr(selectedDemoProject.budget * demoBudgetRatio)}</span></div>
                <div className="flex justify-between gap-3 py-2 font-bold text-slate-900"><span>Total project cost</span><span>{inr(selectedDemoCost)}</span></div>
                <div className="flex justify-between gap-3 py-2 font-bold text-emerald-700"><span>Gross profit · sample</span><span>{inr(selectedDemoProfit)}</span></div>
              </div>
            </Panel>
            <Panel className="p-4 xl:col-span-3">
              <SectionHeading title="Cost Category Breakdown" subtitle="Sample values for preview only" icon={BarChart3} />
              <div className="space-y-4">{selectedDemoCategories.map((category, index) => <div key={category.name}><div className="mb-1.5 flex justify-between text-xs"><span className="text-slate-600">{category.name}</span><span className="font-semibold tabular-nums text-slate-800">{inr(category.amount)}</span></div><div className="h-2 rounded-full bg-slate-100"><div className={`h-2 rounded-full ${COST_COLORS[index % COST_COLORS.length]}`} style={{ width: `${Math.max(3, category.amount / (selectedDemoCategories[0]?.amount || 1) * 100)}%` }} /></div></div>)}</div>
              <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-[11px] text-amber-800">Illustrative sample figures only. They are not associated with a live project or saved to the system.</p>
            </Panel>
          </div>
        </> : selectedProject ? <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <FinanceStat icon={IndianRupee} tone="bg-blue-50 text-blue-600" label="Project Revenue" value="Not available" note="Not supplied by project data" />
            <FinanceStat icon={Wallet} tone="bg-amber-50 text-amber-600" label="Recorded Project Cost" value={expensesLoading ? "Loading…" : expenseError ? "Unavailable" : inr(selectedTotal)} note={`${selectedExpenses.length} linked expense records`} />
            <FinanceStat icon={TrendingUp} tone="bg-emerald-50 text-emerald-600" label="Gross Profit" value="Not available" note="Requires project revenue data" />
            <FinanceStat icon={CircleDollarSign} tone="bg-violet-50 text-violet-600" label="Profit Margin" value="Not configured" note="Requires revenue and cost basis" />
          </div>
          <div className="grid gap-3 xl:grid-cols-5">
            <Panel className="p-4 xl:col-span-2">
              <SectionHeading title={`${selectedProject.customer || selectedProject.code} · Financial Summary`} subtitle={`${selectedProject.code} · ${selectedProject.kw} kW · ${selectedProject.location}`} icon={CircleDollarSign} />
              <div className="divide-y divide-slate-100 text-xs">
                {[["Customer order value / revenue", "Not available"], ["Material cost", "Not separately tracked"], ["Labour cost", "Not separately tracked"], ["Transportation", "Not separately tracked"], ["Other expenses", "Use recorded categories below"], ["Total recorded project cost", expensesLoading ? "Loading…" : expenseError ? "Unavailable" : inr(selectedTotal)]].map(([label, value], index) => <div key={label} className={`flex justify-between gap-3 py-2 ${index === 5 ? "font-bold text-slate-900" : "text-slate-600"}`}><span>{label}</span><span className="text-right">{value}</span></div>)}
              </div>
            </Panel>
            <Panel className="p-4 xl:col-span-3">
              <SectionHeading title="Project Expense Categories" subtitle="Category labels and amounts from existing expense records" icon={BarChart3} />
              {expenseError ? <p role="status" className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">{expenseError}</p> : selectedCategories.length ? <div className="space-y-3">{selectedCategories.map((category, index) => <div key={category.name} className="grid grid-cols-[minmax(90px,1fr)_2fr_auto] items-center gap-3 text-xs"><span className="truncate text-slate-600">{category.name}</span><div className="h-2 rounded-full bg-slate-100"><div className={`h-2 rounded-full ${COST_COLORS[index % COST_COLORS.length]}`} style={{ width: `${Math.max(2, category.amount / (selectedCategories[0]?.amount || 1) * 100)}%` }} /></div><span className="w-24 text-right font-semibold tabular-nums text-slate-800">{inr(category.amount)}</span></div>)}</div> : <NoFinancialData title="No project expenses recorded" detail="Only expenses linked to this project are included in this financial detail." />}
            </Panel>
          </div>
        </> : <NoFinancialData title="No projects available" detail="Create a project to view its financial detail." />}
      </div>}

      {tab === "budget" && <div className="grid gap-3 xl:grid-cols-5">
        <Panel className="p-4 xl:col-span-3">
          <SectionHeading title="Budget vs Actual Cost Breakdown" subtitle={useDemoData ? "Illustrative sample budget compared with sample actuals" : "Recorded amounts are sourced from non-rejected project expenses"} icon={BarChart3} />
          {expenseError && <p role="status" className="mb-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">{expenseError}</p>}
          {!useDemoData && expensesLoading ? <p className="py-8 text-center text-sm text-slate-500">Loading project expenses…</p> : financeCategories.length ? <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-xs">
            <thead><tr className="border-b border-slate-100 text-slate-500"><th className="py-2 font-medium">Cost category</th><th className="py-2 text-right font-medium">Budget</th><th className="py-2 text-right font-medium">Recorded expenses</th><th className="py-2 text-right font-medium">Variance</th><th className="w-32 py-2 pl-4 font-medium">Progress</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{financeCategories.map((category) => {
              const variance = category.budget == null ? null : category.budget - category.amount;
              const progress = category.budget == null ? category.amount / Math.max(1, ...financeCategories.map((item) => item.amount)) * 100 : Math.min(category.amount / Math.max(1, category.budget) * 100, 100);
              return <tr key={category.name}><td className="py-3 font-medium text-slate-700">{category.name}</td><td className={`py-3 text-right ${category.budget == null ? "text-slate-400" : "text-slate-700"}`}>{category.budget == null ? "Not configured" : inr(category.budget)}</td><td className="py-3 text-right font-semibold tabular-nums">{inr(category.amount)}</td><td className={`py-3 text-right font-semibold ${variance == null ? "text-slate-400" : variance >= 0 ? "text-emerald-700" : "text-rose-600"}`}>{variance == null ? "—" : `${variance >= 0 ? "Under " : "Over "}${inr(Math.abs(variance))}`}</td><td className="py-3 pl-4"><div className="h-2 rounded-full bg-slate-100"><div className={`h-2 rounded-full ${variance == null ? "bg-blue-600" : variance >= 0 ? "bg-emerald-500" : "bg-rose-500"}`} style={{ width: `${Math.max(4, progress)}%` }} /></div><span className="mt-1 block text-[10px] text-slate-400">{category.budget == null ? "Actual only" : `${Math.round(category.amount / category.budget * 100)}% used`}</span></td></tr>;
            })}</tbody>
          </table></div> : <NoFinancialData title={expenseError ? "Expense data unavailable" : "No recorded expense data"} detail={expenseError || "Expense breakdowns will appear when expenses are linked to projects."} />}
        </Panel>
        <Panel className="p-4 xl:col-span-2">
          <SectionHeading title="Variance Summary" subtitle="Green/red variance requires a configured budget" icon={AlertTriangle} />
          <div className="space-y-3">
            <div className="rounded-xl border border-slate-100 bg-slate-50 p-3"><p className="text-[11px] text-slate-500">Budget allocation</p><p className="mt-1 text-sm font-semibold text-slate-700">{useDemoData ? inr(financeBudget) : "Not configured"}</p></div>
            <div className="rounded-xl border border-slate-100 bg-slate-50 p-3"><p className="text-[11px] text-slate-500">{useDemoData ? "Sample actual cost" : "Recorded project expenses"}</p><p className="mt-1 text-sm font-semibold text-slate-800">{useDemoData ? inr(financeCost) : expensesLoading ? "Loading…" : expenseError ? "Unavailable" : inr([...expenseByProject.values()].reduce((sum, amount) => sum + amount, 0))}</p></div>
            <div className={`rounded-xl border p-3 text-xs leading-5 ${useDemoData ? financeBudget >= financeCost ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-800" : "border-amber-200 bg-amber-50 text-amber-800"}`}>{useDemoData ? `${inr(Math.abs(financeBudget - financeCost))} ${financeBudget >= financeCost ? "under" : "over"} budget in this illustrative sample.` : "Variance, under-budget savings and over-budget indicators are unavailable because no budget values are configured."}</div>
          </div>
        </Panel>
      </div>}

      {tab === "reports" && <div className="space-y-3">
        <Panel className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div><h2 className="text-sm font-bold text-slate-900">Financial Reports</h2><p className="mt-1 text-xs text-slate-500">{useDemoData ? "Illustrative sample project profitability for the selected date range." : "Project-linked expense totals for the selected date range. Revenue and margin are unavailable."}</p></div>
          <Button type="button" variant="outline" className="h-9 rounded-xl border-slate-200" onClick={exportFinancialReport}><Download size={15} /> Export CSV</Button>
        </Panel>
        <Panel className="overflow-hidden">
          <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-xs">
            <thead className="bg-slate-50 text-slate-500"><tr><th className="px-4 py-3 font-medium">Project</th><th className="px-3 py-3 font-medium">Status</th><th className="px-3 py-3 text-right font-medium">Revenue</th><th className="px-3 py-3 text-right font-medium">Recorded expenses</th><th className="px-3 py-3 text-right font-medium">Gross profit</th><th className="px-4 py-3 text-right font-medium">Margin</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {useDemoData ? demoProjectsVisible.map((project) => {
                const cost = project.categories.reduce((sum, category) => sum + category.amount, 0) * demoActualRatio;
                const revenue = project.revenue * demoActualRatio;
                const profit = revenue - cost;
                return <tr key={project.id} className="hover:bg-slate-50/60"><td className="px-4 py-3"><button type="button" onClick={() => { setFinancialProjectId(project.id); setTab("costing"); }} className="text-left"><span className="block font-semibold text-slate-800">{project.customer}</span><span className="text-[11px] text-slate-500">{project.code} · {project.kw} kW</span></button></td><td className="px-3 py-3"><StatusBadge tone={statusTone[project.status]}>{project.status}</StatusBadge></td><td className="px-3 py-3 text-right tabular-nums">{inr(revenue)}</td><td className="px-3 py-3 text-right font-semibold tabular-nums text-slate-800">{inr(cost)}</td><td className="px-3 py-3 text-right font-semibold tabular-nums text-emerald-700">{inr(profit)}</td><td className="px-4 py-3 text-right tabular-nums">{revenue ? `${(profit / revenue * 100).toFixed(1)}%` : "—"}</td></tr>;
              }) : rows.map((project) => <tr key={project.id} className="hover:bg-slate-50/60"><td className="px-4 py-3"><button type="button" onClick={() => { setFinancialProjectId(project.id); setTab("costing"); }} className="text-left"><span className="block font-semibold text-slate-800">{project.customer || project.code}</span><span className="text-[11px] text-slate-500">{project.code} · {project.kw} kW</span></button></td><td className="px-3 py-3"><StatusBadge tone={statusTone[state(project)]}>{state(project)}</StatusBadge></td><td className="px-3 py-3 text-right text-slate-400">Not available</td><td className="px-3 py-3 text-right font-semibold tabular-nums text-slate-800">{expensesLoading ? "Loading…" : expenseError ? "Unavailable" : expenseByProject.has(project.id) ? inr(expenseByProject.get(project.id) ?? 0) : "—"}</td><td className="px-3 py-3 text-right text-slate-400">Not available</td><td className="px-4 py-3 text-right text-slate-400">—</td></tr>)}
              {!(useDemoData ? demoProjectsVisible.length : rows.length) && <tr><td colSpan={6} className="py-12 text-center text-slate-500">{loading ? "Loading projects…" : "No projects match your filters."}</td></tr>}
            </tbody>
          </table></div>
          <div className="border-t border-slate-100 px-4 py-3 text-[11px] text-slate-500">{useDemoData ? "All figures are illustrative sample values and are marked as DEMO SAMPLE in the CSV export." : "CSV export includes the current project search/status filter and clearly identifies unavailable profitability fields."}</div>
        </Panel>
      </div>}

      <SideSheet open={formOpen} onOpenChange={setFormOpen} title={draft.id ? "Edit project" : "New project"} description="Site, schedule and approval details." error="" busy={busy} saveLabel="Save project" onSave={save}>
        <RequiredFieldLegend />
        <Tabs defaultValue="project">
          <TabsList className={tabsListCls}>
            <TabsTrigger value="project" className={tabCls}>Project</TabsTrigger>
            <TabsTrigger value="schedule" className={tabCls}>Schedule</TabsTrigger>
            <TabsTrigger value="approvals" className={tabCls}>Approvals</TabsTrigger>
          </TabsList>
          <TabsContent value="project" className="grid gap-4 sm:grid-cols-2">
            {draft.code && <TextField label="Project code" value={draft.code} onChange={() => undefined} disabled />}
            <div><TextField label={<>System size (kW)<RequiredIndicator /></>} type="number" min={0} value={draft.kw} onChange={set("kw")} /><FieldError id="project-capacity-error">{form.formState.errors.kw?.message}</FieldError></div>
            <div className="grid gap-2 sm:col-span-2">
              <label className="text-sm font-semibold text-slate-800">Customer<RequiredIndicator /></label>
              <Select value={draft.customerId || null} onValueChange={(id) => {
                const customer = customers.find((entry) => entry.id === id);
                setDraft((current) => ({ ...current, customerId: id ?? "", customer: customer?.name ?? "", surveyId: "" }));
                form.setValue("customerId", id ?? "", { shouldDirty: true, shouldValidate: true });
                form.setValue("surveyId", "", { shouldDirty: true });
              }}>
                <SelectTrigger className="h-12 rounded-xl border-slate-200 bg-white"><SelectValue placeholder="Select customer" /></SelectTrigger>
                <SelectContent>{customers.map((entry) => <SelectItem key={entry.id} value={entry.id}>{entry.name}</SelectItem>)}</SelectContent>
              </Select>
              <FieldError id="project-customer-error">{form.formState.errors.customerId?.message}</FieldError>
            </div>
            <div className="grid gap-2 sm:col-span-2"><label className="text-sm font-semibold text-slate-800">Completed site survey (optional)</label><Select value={draft.surveyId || null} onValueChange={(id) => { setDraft((current) => ({ ...current, surveyId: id ?? "" })); form.setValue("surveyId", id ?? "", { shouldDirty: true }); }}><SelectTrigger className="h-12 rounded-xl border-slate-200 bg-white"><SelectValue placeholder="Select a completed survey" /></SelectTrigger><SelectContent>{surveys.filter((survey) => survey.customerId === draft.customerId).map((survey) => <SelectItem key={survey.id} value={survey.id}>{survey.name}</SelectItem>)}</SelectContent></Select></div>
            <div className="sm:col-span-2"><TextField label={<>Site address<RequiredIndicator /></>} value={draft.location} onChange={set("location")} placeholder="Area, city" /><FieldError id="project-address-error">{form.formState.errors.location?.message}</FieldError></div>
            <EmployeePicker label="Site engineer" value={draft.engineerId} options={engineers} includeUnassigned fallbackName={draft.engineer} fallbackSecondary={draft.engineerSecondary} onChange={(engineerId) => {
              const selected = engineers.find((entry) => entry.id === engineerId);
              setDraft((current) => ({ ...current, engineerId, engineer: selected?.name ?? "", engineerSecondary: selected ? `${selected.code}${selected.designation ? ` · ${selected.designation}` : ""}` : "" }));
              form.setValue("engineerId", engineerId, { shouldDirty: true, shouldValidate: true });
            }} />
            <div className="grid gap-2"><label className="text-sm font-semibold text-slate-800">Installation team</label><Select value={draft.teamId || null} onValueChange={(id) => { setDraft((current) => ({ ...current, teamId: id ?? "", crew: teams.find((entry) => entry.id === id)?.name ?? "" })); form.setValue("teamId", id ?? "", { shouldDirty: true }); }}><SelectTrigger className="h-12 rounded-xl border-slate-200 bg-white"><SelectValue placeholder="Select team" /></SelectTrigger><SelectContent>{teams.map((entry) => <SelectItem key={entry.id} value={entry.id}>{entry.name}</SelectItem>)}</SelectContent></Select></div>
          </TabsContent>
          <TabsContent value="schedule" className="grid gap-4 sm:grid-cols-2">
            <SelectField className="sm:col-span-2" label="Current stage" value={draft.stage} onChange={set("stage")} options={STAGES} />
            <div><TextField label={<>Start date<RequiredIndicator /></>} type="date" value={draft.start} onChange={set("start")} /><FieldError id="project-start-error">{form.formState.errors.start?.message}</FieldError></div>
            <div><TextField label={<>Target completion<RequiredIndicator /></>} type="date" value={draft.target} onChange={set("target")} /><FieldError id="project-target-error">{form.formState.errors.target?.message}</FieldError></div>
          </TabsContent>
          <TabsContent value="approvals" className="grid gap-4 sm:grid-cols-2">
            <SelectField label="Net-meter" value={draft.netMeter} onChange={set("netMeter")} options={NET} />
            <SelectField label="Subsidy" value={draft.subsidy} onChange={set("subsidy")} options={SUBSIDY} />
            <div className="sm:col-span-2"><AreaField label="Notes" rows={5} value={draft.notes} onChange={set("notes")} placeholder="Material pending, customer requests, issues…" /></div>
          </TabsContent>
        </Tabs>
      </SideSheet>

      {view && (
        <DetailDialog wide open onOpenChange={() => setViewId(null)} title={`${view.customer} · ${view.kw} kW`} description={`${view.code} · ${view.location}`}
          footer={<>
            <Button variant="outline" size="lg" className={outBtn} onClick={() => setViewId(null)}>Close</Button>
            <Button variant="outline" size="lg" className={outBtn} onClick={() => { setViewId(null); openForm(view); }}><Pencil /> Edit</Button>
            {idx(view) < STAGES.length - 1 && <Button size="lg" className={darkBtn} onClick={() => void advance(view)}><Check /> Mark “{STAGES[idx(view) + 1]}”</Button>}
          </>}>
          <div className="grid gap-6 sm:grid-cols-[1fr_1.1fr]">
            <div className="space-y-3">
              <KV label="Status"><StatusBadge tone={statusTone[state(view)]}>{state(view)}</StatusBadge></KV>
              <KV label="Site engineer"><span>{view.engineer || "Unassigned"}{view.engineerSecondary && <span className="block text-sm text-muted-foreground">{view.engineerSecondary}</span>}{view.crew ? ` · ${view.crew}` : ""}</span></KV>
              <KV label="Start → target">{fmtDate(view.start)} → {fmtDate(view.target)} ({dayLabel(view.target)})</KV>
              <KV label="Net-meter"><StatusBadge tone={netTone[view.netMeter]}>{view.netMeter}</StatusBadge></KV>
              <KV label="Subsidy">{view.subsidy}</KV>
              {view.notes && <KV label="Notes">{view.notes}</KV>}
            </div>
            <ol className="ml-2 border-l-2">
              {STAGES.map((s, i) => {
                const done = i < idx(view) + 1, current = i === idx(view);
                return (
                  <li key={s} className="relative pb-4 pl-6 last:pb-0">
                    <span className={`absolute -left-[9px] top-0.5 grid h-4 w-4 place-items-center rounded-full border-2 border-background ${done ? "bg-indigo-600" : "bg-slate-300"} ${current && idx(view) < STAGES.length - 1 ? "ring-4 ring-indigo-100" : ""}`}>
                      {done && <Check size={10} className="text-white" />}
                    </span>
                    <p className={`text-sm ${done ? "font-semibold" : "text-muted-foreground"}`}>{s}</p>
                    {current && idx(view) < STAGES.length - 1 && <p className="text-xs text-indigo-600">In progress</p>}
                  </li>
                );
              })}
            </ol>
          </div>
        </DetailDialog>
      )}
    </div>
  );
}
