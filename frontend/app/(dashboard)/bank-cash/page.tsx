"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Banknote, BookOpenText,
  CalendarDays, CircleDollarSign, ClipboardCheck, CreditCard,
  Download, FileClock, FileText, Landmark, Plus, Receipt, Search,
  ShieldAlert, TrendingDown, TrendingUp, Wallet,
} from "lucide-react";
import { getAllPages } from "@/lib/api-pagination";
import { PageHeader, Panel, StatusBadge, type Tone } from "@/components/ui/page-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SideSheet, d, darkBtn, outBtn, thCls } from "@/components/master/module-kit";
import TableSkeleton from "@/components/common/TableSkeleton";
import DataPagination, { usePagination } from "@/components/common/data-pagination";
import { showSuccess } from "@/lib/toast";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type Activity = {
  id: string;
  date: string;
  title: string;
  party: string;
  project: string;
  method: string;
  reference: string;
  amount: number;
  direction: "income" | "expense";
  type: "Customer receipt" | "Loan disbursement" | "Expense" | "Cash deposit" | "Bank withdrawal" | "Bank transfer";
  status: string;
};
type BankAccount = {
  id: string;
  name: string;
  bank: string;
  lastFour: string;
  balance: number;
  type: string;
};
type AccountDraft = { name: string; bank: string; lastFour: string; balance: string; type: string };
type SectionTab = "overview" | "accounts" | "transactions" | "reconciliation" | "cashbook";
type TransactionFilter = "all" | "receipts" | "expenses" | "upi" | "cash" | "deposits" | "withdrawals" | "transfers";

const SECTION_TABS: { id: SectionTab; label: string; icon: typeof Landmark }[] = [
  { id: "overview", label: "Overview", icon: CircleDollarSign },
  { id: "accounts", label: "Bank Accounts", icon: Landmark },
  { id: "transactions", label: "Transactions", icon: FileText },
  { id: "reconciliation", label: "Bank Reconciliation", icon: ClipboardCheck },
  { id: "cashbook", label: "Cashbook", icon: BookOpenText },
];
const TRANSACTION_FILTERS: { id: TransactionFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "receipts", label: "Customer receipts" },
  { id: "expenses", label: "Expenses" },
  { id: "upi", label: "UPI" },
  { id: "cash", label: "Cash" },
  { id: "deposits", label: "Cash deposits" },
  { id: "withdrawals", label: "Bank withdrawals" },
  { id: "transfers", label: "Bank transfers" },
];
const ACCOUNT_TYPES = ["Current account", "Savings account", "Business account"];
const STATUS_TONE: Record<string, Tone> = {
  paid: "green", approved: "indigo", pending: "amber", rejected: "red",
  Recorded: "green", Cleared: "green", "In review": "amber",
};
const inr = (amount: number) => `₹${Math.round(amount).toLocaleString("en-IN")}`;
const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === "object";
const asArray = (value: unknown): Record<string, unknown>[] => Array.isArray(value) ? value.filter(isRecord) : [];
const formatDate = (value: string) => value ? new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—";
const blankDraft = (): AccountDraft => ({ name: "", bank: "", lastFour: "", balance: "", type: ACCOUNT_TYPES[0] });

function paymentActivities(records: Record<string, unknown>[]): Activity[] {
  return records.flatMap((record, accountIndex) => {
    const project = isRecord(record.project) ? record.project : {};
    const customer = isRecord(project.customer) ? project.customer : {};
    const projectName = String(project.projectCode ?? "Project");
    const customerName = String(customer.customerName ?? "Customer");
    return asArray(record.payments).map((payment, paymentIndex) => {
      const source = payment.source === "Loan" ? "Loan disbursement" : "Customer receipt";
      return {
        id: String(payment._id ?? `${record._id ?? accountIndex}-payment-${paymentIndex}`),
        date: String(payment.paymentDate ?? "").slice(0, 10),
        title: source,
        party: customerName,
        project: projectName,
        method: String(payment.mode ?? "—"),
        reference: String(payment.reference ?? ""),
        amount: Number(payment.amount ?? 0),
        direction: "income" as const,
        type: source as Activity["type"],
        status: "Recorded",
      };
    });
  });
}

function expenseActivities(records: Record<string, unknown>[]): Activity[] {
  return records.map((record, index) => {
    const project = isRecord(record.project) ? record.project : {};
    const category = isRecord(record.category) ? record.category : {};
    return {
      id: String(record._id ?? `expense-${index}`),
      date: String(record.expenseDate ?? "").slice(0, 10),
      title: String(record.title ?? category.categoryName ?? "Expense"),
      party: String(record.paidTo ?? "—"),
      project: String(project.projectCode ?? "General"),
      method: String(record.paymentMode ?? "—"),
      reference: String(record.expenseNumber ?? ""),
      amount: Number(record.amount ?? 0),
      direction: "expense",
      type: "Expense",
      status: String(record.status ?? "pending"),
    };
  });
}

function EmptyState({ title, description, children }: { title: string; description: string; children?: ReactNode }) {
  return <div className="flex min-h-44 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-5 py-8 text-center">
    <span className="mb-2 grid h-10 w-10 place-items-center rounded-xl bg-white text-slate-400 shadow-sm"><Landmark size={18} /></span>
    <p className="text-sm font-semibold text-slate-800">{title}</p>
    <p className="mt-1 max-w-md text-xs leading-5 text-slate-500">{description}</p>
    {children && <div className="mt-4">{children}</div>}
  </div>;
}

function KpiCard({ label, value, note, icon: Icon, tone }: { label: string; value: string; note: string; icon: typeof Landmark; tone: string }) {
  return <Panel className="flex min-w-0 items-center gap-3 p-3.5">
    <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${tone}`}><Icon size={19} /></span>
    <div className="min-w-0"><p className="text-[11px] text-slate-500">{label}</p><p className="truncate text-base font-bold tracking-tight text-slate-900">{value}</p><p className="truncate text-[10px] text-slate-500">{note}</p></div>
  </Panel>;
}

function SectionHeading({ title, subtitle, icon: Icon }: { title: string; subtitle?: string; icon: typeof Landmark }) {
  return <div className="mb-4 flex items-start gap-2.5"><span className="mt-0.5 text-blue-700"><Icon size={18} /></span><div><h2 className="text-sm font-bold text-slate-900">{title}</h2>{subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}</div></div>;
}

function IncomeExpenseChart({ months }: { months: { label: string; income: number; expense: number }[] }) {
  if (!months.some((month) => month.income || month.expense)) return <EmptyState title="No transaction history yet" description="Income and expense activity from Payments and Expenses will appear here." />;
  const max = Math.max(1, ...months.map((month) => Math.max(month.income, month.expense)));
  const slot = 500 / months.length;
  return <div className="overflow-x-auto">
    <div className="mb-2 flex justify-end gap-4 text-[11px] text-slate-500"><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-emerald-500" /> Income</span><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-rose-500" /> Expenses</span></div>
    <svg viewBox="0 0 540 190" role="img" aria-label="Monthly income and expense comparison" className="h-48 min-w-[500px] w-full">
      {[0, 1, 2, 3].map((line) => <g key={line}><line x1="25" x2="525" y1={20 + line * 38} y2={20 + line * 38} stroke="#e2e8f0" strokeDasharray="3 4" /><text x="0" y={24 + line * 38} fill="#94a3b8" fontSize="9">{inr(max * (3 - line) / 3)}</text></g>)}
      {months.map((month, index) => {
        const x = 30 + index * slot;
        const incomeHeight = month.income / max * 112;
        const expenseHeight = month.expense / max * 112;
        return <g key={`${month.label}-${index}`}><rect x={x + 5} y={150 - incomeHeight} width={Math.min(13, slot / 3)} height={incomeHeight} rx="3" fill="#10b981"><title>{month.label} income: {inr(month.income)}</title></rect><rect x={x + 21} y={150 - expenseHeight} width={Math.min(13, slot / 3)} height={expenseHeight} rx="3" fill="#f43f5e"><title>{month.label} expenses: {inr(month.expense)}</title></rect><text x={x + 15} y="174" textAnchor="middle" fill="#64748b" fontSize="9">{month.label}</text></g>;
      })}
    </svg>
  </div>;
}

function CashFlowChart({ months }: { months: { label: string; income: number; expense: number }[] }) {
  let running = 0;
  const points = months.map((month, index) => {
    running += month.income - month.expense;
    return { label: month.label, value: running, x: 25 + index * 500 / Math.max(1, months.length - 1) };
  });
  if (!points.some((point) => point.value)) return <EmptyState title="Cash flow not available" description="Add payment and expense activity to see the cumulative cash movement." />;
  const low = Math.min(0, ...points.map((point) => point.value));
  const high = Math.max(1, ...points.map((point) => point.value));
  const y = (value: number) => 125 - ((value - low) / (high - low || 1)) * 100;
  return <div className="overflow-x-auto"><svg viewBox="0 0 540 165" role="img" aria-label="Cumulative monthly cash flow" className="h-40 min-w-[500px] w-full">
    <line x1="25" x2="525" y1={y(0)} y2={y(0)} stroke="#cbd5e1" strokeDasharray="4 4" />
    <polyline fill="none" stroke="#2563eb" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" points={points.map((point) => `${point.x},${y(point.value)}`).join(" ")} />
    {points.map((point) => <g key={point.label}><circle cx={point.x} cy={y(point.value)} r="3" fill="#2563eb"><title>{point.label}: {inr(point.value)}</title></circle><text x={point.x} y="152" textAnchor="middle" fill="#64748b" fontSize="9">{point.label}</text></g>)}
  </svg></div>;
}

export default function BankCashPage() {
  const [paymentRows, setPaymentRows] = useState<Activity[]>([]);
  const [expenseRows, setExpenseRows] = useState<Activity[]>([]);
  const [accounts, setAccounts] = useState<BankAccount[]>([]);
  const [paymentsLoading, setPaymentsLoading] = useState(true);
  const [expensesLoading, setExpensesLoading] = useState(true);
  const [paymentError, setPaymentError] = useState("");
  const [expenseError, setExpenseError] = useState("");
  const [tab, setTab] = useState<SectionTab>("overview");
  const [transactionFilter, setTransactionFilter] = useState<TransactionFilter>("all");
  const [methodFilter, setMethodFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [dateRange, setDateRange] = useState("12");
  const [accountSheetOpen, setAccountSheetOpen] = useState(false);
  const [accountDraft, setAccountDraft] = useState<AccountDraft>(blankDraft());
  const [accountError, setAccountError] = useState("");
  const [infoDialog, setInfoDialog] = useState("");
  const [viewActivity, setViewActivity] = useState<Activity | null>(null);

  useEffect(() => {
    let active = true;
    getAllPages<Record<string, unknown>>("/payments/accounts")
      .then((records) => { if (active) { setPaymentRows(paymentActivities(records)); setPaymentError(""); } })
      .catch((error: { userMessage?: string; message?: string }) => { if (active) setPaymentError(error.userMessage || error.message || "Payment records are unavailable."); })
      .finally(() => { if (active) setPaymentsLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    getAllPages<Record<string, unknown>>("/expenses")
      .then((records) => { if (active) { setExpenseRows(expenseActivities(records)); setExpenseError(""); } })
      .catch((error: { userMessage?: string; message?: string }) => { if (active) setExpenseError(error.userMessage || error.message || "Expense records are unavailable."); })
      .finally(() => { if (active) setExpensesLoading(false); });
    return () => { active = false; };
  }, []);

  const rangeStart = useMemo(() => {
    if (dateRange === "all") return "";
    const from = new Date();
    from.setMonth(from.getMonth() - Number(dateRange));
    return from.toISOString().slice(0, 10);
  }, [dateRange]);
  const rangeRows = useMemo(
    () => [...paymentRows, ...expenseRows].filter((row) => row.date && (!rangeStart || row.date >= rangeStart) && row.date <= d(0)).sort((a, b) => b.date.localeCompare(a.date)),
    [paymentRows, expenseRows, rangeStart],
  );
  const validExpenses = rangeRows.filter((row) => row.direction === "expense" && row.status !== "rejected");
  const incomeRows = rangeRows.filter((row) => row.direction === "income");
  const totalIncome = incomeRows.reduce((sum, row) => sum + row.amount, 0);
  const totalExpenses = validExpenses.reduce((sum, row) => sum + row.amount, 0);
  const upiRows = rangeRows.filter((row) => row.method.toLowerCase() === "upi" && row.status !== "rejected");
  const upiVolume = upiRows.reduce((sum, row) => sum + row.amount, 0);
  const cashIncome = incomeRows.filter((row) => row.method.toLowerCase() === "cash").reduce((sum, row) => sum + row.amount, 0);
  const cashExpenses = validExpenses.filter((row) => row.method.toLowerCase() === "cash").reduce((sum, row) => sum + row.amount, 0);
  const cashNet = cashIncome - cashExpenses;
  const bankBalance = accounts.reduce((sum, account) => sum + account.balance, 0);
  const months = useMemo(() => {
    const today = new Date();
    const monthCount = dateRange === "all" ? 12 : Math.min(Number(dateRange), 12);
    const monthRows = Array.from({ length: monthCount }, (_, index) => {
      const current = new Date(today.getFullYear(), today.getMonth() - monthCount + 1 + index, 1);
      return { key: `${current.getFullYear()}-${String(current.getMonth() + 1).padStart(2, "0")}`, label: current.toLocaleDateString("en-IN", { month: "short" }), income: 0, expense: 0 };
    });
    rangeRows.forEach((row) => {
      const month = monthRows.find((item) => item.key === row.date.slice(0, 7));
      if (!month) return;
      if (row.direction === "income") month.income += row.amount;
      else if (row.status !== "rejected") month.expense += row.amount;
    });
    return monthRows;
  }, [dateRange, rangeRows]);
  const methods = useMemo(() => [...new Set(rangeRows.map((row) => row.method).filter((method) => method && method !== "—"))].sort(), [rangeRows]);
  const visibleTransactions = rangeRows.filter((row) => {
    const text = `${row.title} ${row.party} ${row.project} ${row.method} ${row.reference}`.toLowerCase();
    const matchQuery = text.includes(query.trim().toLowerCase());
    const matchMethod = methodFilter === "all" || row.method === methodFilter;
    const matchFilter = transactionFilter === "all"
      || (transactionFilter === "receipts" && row.direction === "income")
      || (transactionFilter === "expenses" && row.direction === "expense")
      || (transactionFilter === "upi" && row.method.toLowerCase() === "upi")
      || (transactionFilter === "cash" && row.method.toLowerCase() === "cash")
      || (transactionFilter === "deposits" && row.type === "Cash deposit")
      || (transactionFilter === "withdrawals" && row.type === "Bank withdrawal")
      || (transactionFilter === "transfers" && row.type === "Bank transfer");
    return matchQuery && matchMethod && matchFilter;
  });
  const pagination = usePagination(visibleTransactions, { resetKey: `${transactionFilter}|${methodFilter}|${query}|${dateRange}` });
  const accountDraftChange = (key: keyof AccountDraft) => (value: string) => setAccountDraft((draft) => ({ ...draft, [key]: value }));
  const saveAccount = () => {
    const balance = Number(accountDraft.balance);
    if (!accountDraft.name.trim() || !accountDraft.bank.trim()) { setAccountError("Enter the account name and bank name."); return; }
    if (!/^\d{4}$/.test(accountDraft.lastFour)) { setAccountError("Enter the last 4 digits of the account number."); return; }
    if (!Number.isFinite(balance) || balance < 0) { setAccountError("Enter a valid non-negative current balance."); return; }
    setAccounts((current) => [...current, { id: crypto.randomUUID(), name: accountDraft.name.trim(), bank: accountDraft.bank.trim(), lastFour: accountDraft.lastFour, balance, type: accountDraft.type }]);
    setAccountDraft(blankDraft());
    setAccountError("");
    setAccountSheetOpen(false);
    showSuccess("Bank account added for this session only. It has not been saved to the server.");
  };
  const exportTransactions = () => {
    const header = ["Date", "Transaction", "Party", "Project", "Method", "Reference", "Direction", "Amount", "Status"];
    const data = visibleTransactions.map((row) => [row.date, row.title, row.party, row.project, row.method, row.reference, row.direction, row.amount, row.status]);
    const csv = [header, ...data].map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "bank-cash-transactions.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  return (
    <div className="!space-y-2">
      <PageHeader title="Bank & Cash Management" subtitle="Track collection activity, expenses and manually entered account balances in one place.">
        <Button size="lg" variant="outline" className={outBtn} onClick={() => setInfoDialog("Only customer receipts and expenses can currently be recorded through existing APIs. Cash deposits, bank withdrawals and transfers are shown here as unavailable until supported by the application.")}><ArrowLeftRight /> Other transactions</Button>
        <Button size="lg" className={darkBtn} onClick={() => { setAccountError(""); setAccountSheetOpen(true); }}><Plus /> Add Bank Account</Button>
      </PageHeader>

      <div className="flex flex-col gap-2 rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-3 text-xs text-blue-900 sm:flex-row sm:items-center">
        <ShieldAlert size={16} className="shrink-0" />
        <p>Bank account balances and reconciliation are not connected to an API. Accounts added here are temporary, stored only in this browser session; transaction history below uses existing Payments and Expenses data.</p>
      </div>

      <Panel className="overflow-hidden">
        <div role="tablist" aria-label="Bank and cash sections" className="flex gap-1 overflow-x-auto p-1.5">
          {SECTION_TABS.map(({ id, label, icon: Icon }) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`inline-flex min-h-9 shrink-0 items-center gap-2 rounded-lg px-3 text-xs font-medium transition sm:text-sm ${tab === id ? "bg-blue-50 text-blue-800 shadow-sm" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"}`}><Icon size={15} />{label}</button>)}
        </div>
      </Panel>

      <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1"><Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" /><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search transactions, party, project or reference..." aria-label="Search transactions" className="h-10 rounded-xl border-slate-200 bg-slate-50 pl-10" /></div>
        <Select value={methodFilter} onValueChange={(value) => setMethodFilter(value ?? "all")}><SelectTrigger className="h-10 w-full rounded-xl border-slate-200 bg-white sm:w-44" aria-label="Filter by payment method"><SelectValue placeholder="All methods" /></SelectTrigger><SelectContent><SelectItem value="all">All methods</SelectItem>{methods.map((method) => <SelectItem key={method} value={method}>{method}</SelectItem>)}</SelectContent></Select>
        <div className="relative flex items-center"><CalendarDays size={15} className="pointer-events-none absolute left-3 text-slate-400" /><select aria-label="Transaction date range" value={dateRange} onChange={(event) => setDateRange(event.target.value)} className="h-10 w-full appearance-none rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-700 outline-none focus-visible:ring-2 focus-visible:ring-blue-500/30 sm:w-44"><option value="3">Last 3 months</option><option value="6">Last 6 months</option><option value="12">Last 12 months</option><option value="all">All time</option></select></div>
      </div>

      {tab === "overview" && <>
        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <KpiCard icon={Landmark} tone="bg-blue-50 text-blue-700" label="Total Bank Balance" value={accounts.length ? inr(bankBalance) : "Not configured"} note={accounts.length ? "Session-only manual account entries" : "No bank balance API connected"} />
          <KpiCard icon={Banknote} tone="bg-amber-50 text-amber-700" label="Total Cash in Hand" value="Not available" note={`Cash net flow this period: ${inr(cashNet)}`} />
          <KpiCard icon={CreditCard} tone="bg-violet-50 text-violet-700" label="UPI Volume" value={paymentsLoading && expensesLoading ? "Loading…" : inr(upiVolume)} note={`${upiRows.length} recorded UPI transactions`} />
          <KpiCard icon={ArrowDownLeft} tone="bg-emerald-50 text-emerald-700" label="Total Income" value={paymentsLoading ? "Loading…" : paymentError ? "Unavailable" : inr(totalIncome)} note="Recorded customer and loan receipts" />
          <KpiCard icon={TrendingDown} tone="bg-rose-50 text-rose-600" label="Total Expenses" value={expensesLoading ? "Loading…" : expenseError ? "Unavailable" : inr(totalExpenses)} note="Excludes rejected expenses" />
          <KpiCard icon={CircleDollarSign} tone="bg-slate-100 text-slate-700" label="Net Available Balance" value="Not available" note="No unified account ledger or opening balance" />
        </section>

        {(paymentError || expenseError) && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">{[paymentError, expenseError].filter(Boolean).join(" ")}</p>}

        <div className="grid gap-3 xl:grid-cols-12">
          <Panel className="p-4 xl:col-span-8"><SectionHeading title="Income vs Expenses" subtitle="Monthly totals from existing payment and expense records" icon={TrendingUp} /><IncomeExpenseChart months={months} /></Panel>
          <Panel className="p-4 xl:col-span-4">
            <SectionHeading title="Account-wise Balance" subtitle="Manual session entries only" icon={Landmark} />
            {accounts.length ? <div className="space-y-4">{accounts.map((account) => <div key={account.id}><div className="mb-1.5 flex justify-between gap-3 text-xs"><span className="truncate font-medium text-slate-700">{account.name}</span><span className="shrink-0 font-semibold tabular-nums text-slate-900">{inr(account.balance)}</span></div><div className="h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-blue-600" style={{ width: `${Math.max(3, account.balance / Math.max(1, bankBalance) * 100)}%` }} /></div><p className="mt-1 text-[10px] text-slate-500">{account.bank} · •••• {account.lastFour}</p></div>)}</div> : <EmptyState title="No bank accounts added" description="The current API does not provide bank account balances. You can add session-only account previews." ><Button variant="outline" className={outBtn} onClick={() => setAccountSheetOpen(true)}><Plus /> Add account</Button></EmptyState>}
          </Panel>
          <Panel className="p-4 xl:col-span-7"><SectionHeading title="Monthly Cash Flow" subtitle="Cumulative recorded income less expenses · opening balance unavailable" icon={ArrowLeftRight} /><CashFlowChart months={months} /></Panel>
          <Panel className="p-4 xl:col-span-5">
            <div className="mb-3 flex items-start justify-between gap-3"><SectionHeading title="Recent Transactions" subtitle="Latest receipts and expenses" icon={FileClock} /><button type="button" onClick={() => setTab("transactions")} className="shrink-0 text-xs font-semibold text-blue-700 hover:text-blue-900">View all →</button></div>
            <div className="space-y-1">{rangeRows.filter((row) => row.direction === "income" || row.status !== "rejected").slice(0, 5).map((row) => <button key={`${row.type}-${row.id}`} type="button" onClick={() => setViewActivity(row)} className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-2 text-left hover:bg-slate-50"><span className="flex min-w-0 items-center gap-2.5"><span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${row.direction === "income" ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-600"}`}>{row.direction === "income" ? <ArrowDownLeft size={15} /> : <ArrowUpRight size={15} />}</span><span className="min-w-0"><span className="block truncate text-xs font-semibold text-slate-800">{row.title}</span><span className="block truncate text-[10px] text-slate-500">{row.party} · {formatDate(row.date)}</span></span></span><span className={`shrink-0 text-xs font-bold tabular-nums ${row.direction === "income" ? "text-emerald-700" : "text-rose-600"}`}>{row.direction === "income" ? "+" : "−"}{inr(row.amount)}</span></button>)}</div>
            {!rangeRows.some((row) => row.direction === "income" || row.status !== "rejected") && <EmptyState title={paymentsLoading || expensesLoading ? "Loading transactions" : "No recent transactions"} description={paymentError || expenseError || "New receipts from Payments and expenses from Expenses will appear here."} />}
          </Panel>
        </div>

        <Panel className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div><h2 className="text-sm font-semibold text-slate-900">Quick actions</h2><p className="mt-1 text-xs text-slate-500">Use existing workflows so payment and expense records stay consistent.</p></div>
          <div className="flex flex-wrap gap-2"><Link href="/payment-outstanding" className="inline-flex h-9 items-center gap-2 rounded-xl bg-slate-950 px-3 text-xs font-semibold text-white hover:bg-slate-800"><Plus size={14} /> Record customer receipt</Link><Link href="/expenses" className="inline-flex h-9 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"><Receipt size={14} /> Add expense</Link><Button variant="outline" className="h-9 rounded-xl border-slate-200 text-xs" onClick={() => setInfoDialog("Cash deposits, bank withdrawals, and internal transfers are not supported by the current finance APIs. No transaction will be created here.")}><ArrowLeftRight size={14} /> Deposit / transfer</Button></div>
        </Panel>
      </>}

      {tab === "accounts" && <div className="space-y-3">
        <Panel className="flex flex-wrap items-center justify-between gap-3 p-4"><div><h2 className="text-sm font-bold text-slate-900">Bank Accounts</h2><p className="mt-1 text-xs text-slate-500">Account entries are temporary browser-session previews, not synced to the server.</p></div><Button className={darkBtn} onClick={() => { setAccountError(""); setAccountSheetOpen(true); }}><Plus /> Add Bank Account</Button></Panel>
        {accounts.length ? <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{accounts.map((account) => <Panel key={account.id} className="p-4"><div className="flex items-start justify-between gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-blue-700"><Landmark size={19} /></span><StatusBadge tone="amber">Session only</StatusBadge></div><p className="mt-4 text-sm font-bold text-slate-900">{account.name}</p><p className="text-xs text-slate-500">{account.bank} · {account.type}</p><p className="mt-3 font-mono text-sm tracking-wider text-slate-600">•••• •••• •••• {account.lastFour}</p><div className="mt-4 flex items-end justify-between border-t border-slate-100 pt-3"><span className="text-xs text-slate-500">Current balance</span><strong className="text-lg tabular-nums text-slate-900">{inr(account.balance)}</strong></div></Panel>)}</section> : <Panel className="p-4"><EmptyState title="No bank accounts connected" description="There is no bank-account API in the current frontend. Add a temporary account preview to see how account cards and balances will look." ><Button className={darkBtn} onClick={() => setAccountSheetOpen(true)}><Plus /> Add a temporary account</Button></EmptyState></Panel>}
        <p className="text-xs text-slate-500">Temporary accounts are cleared when you leave or reload this page. Account balances do not affect transaction totals or available-balance calculations.</p>
      </div>}

      {tab === "transactions" && <Panel className="overflow-hidden">
        <div className="border-b border-slate-100 p-4"><div className="mb-3 flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-sm font-bold text-slate-900">Transaction History</h2><p className="mt-1 text-xs text-slate-500">Read-only activity from Payments and Expenses. New entries use their existing modules.</p></div><Button variant="outline" className="h-9 rounded-xl border-slate-200" onClick={exportTransactions}><Download size={15} /> Export CSV</Button></div><div className="flex gap-1 overflow-x-auto pb-1">{TRANSACTION_FILTERS.map((item) => <button key={item.id} type="button" onClick={() => setTransactionFilter(item.id)} className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium ${transactionFilter === item.id ? "bg-slate-950 text-white" : "text-slate-600 hover:bg-slate-100"}`}>{item.label}</button>)}</div></div>
        {(paymentError || expenseError) && <p role="alert" className="mx-4 mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">{[paymentError, expenseError].filter(Boolean).join(" ")}</p>}
        <div className="overflow-x-auto"><Table><TableHeader className="bg-slate-50/70"><TableRow>{["Transaction", "Party / project", "Date", "Method", "Type", "Amount", "Status"].map((heading) => <TableHead key={heading} className={thCls}>{heading}</TableHead>)}</TableRow></TableHeader><TableBody>
          {pagination.pageItems.map((row) => <TableRow key={`${row.type}-${row.id}`} className="cursor-pointer" onClick={() => setViewActivity(row)}><TableCell className="px-4 py-3"><div className="flex items-center gap-2.5"><span className={`grid h-8 w-8 place-items-center rounded-lg ${row.direction === "income" ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-600"}`}>{row.direction === "income" ? <ArrowDownLeft size={15} /> : <ArrowUpRight size={15} />}</span><span><span className="block font-semibold text-slate-800">{row.title}</span><span className="text-xs text-slate-500">{row.reference || row.project}</span></span></div></TableCell><TableCell className="px-4"><span className="block">{row.party}</span><span className="text-xs text-slate-500">{row.project}</span></TableCell><TableCell className="px-4 text-slate-600">{formatDate(row.date)}</TableCell><TableCell className="px-4"><span className="inline-flex items-center gap-1.5"><CreditCard size={13} className="text-slate-400" />{row.method}</span></TableCell><TableCell className="px-4"><span className={`text-xs font-medium ${row.direction === "income" ? "text-emerald-700" : "text-rose-600"}`}>{row.type}</span></TableCell><TableCell className={`px-4 text-right font-semibold tabular-nums ${row.direction === "income" ? "text-emerald-700" : "text-slate-900"}`}>{row.direction === "income" ? "+" : "−"}{inr(row.amount)}</TableCell><TableCell className="px-4"><StatusBadge tone={STATUS_TONE[row.status] ?? "slate"}>{row.status}</StatusBadge></TableCell></TableRow>)}
          {(paymentsLoading || expensesLoading) && pagination.pageItems.length === 0 && <TableRow><TableCell colSpan={7} className="p-0"><TableSkeleton rows={5} columns={7} embedded /></TableCell></TableRow>}
          {!paymentsLoading && !expensesLoading && pagination.pageItems.length === 0 && <TableRow><TableCell colSpan={7} className="py-12"><EmptyState title="No matching transactions" description={transactionFilter === "deposits" || transactionFilter === "withdrawals" || transactionFilter === "transfers" ? "This transaction type is not available in the existing APIs." : "Try changing the date range, method or search terms."} /></TableCell></TableRow>}
        </TableBody></Table></div>
        <DataPagination {...pagination.props} itemLabel="transactions" />
      </Panel>}

      {tab === "reconciliation" && <div className="grid gap-3 xl:grid-cols-3">
        <Panel className="p-4 xl:col-span-2"><SectionHeading title="Bank Reconciliation" subtitle="Compare imported bank statement lines with recorded transactions" icon={ClipboardCheck} /><EmptyState title="Bank statement data is not connected" description="The current frontend has no bank-statement import, account ledger or reconciliation API. Existing payment and expense records cannot be safely matched to an external statement." ><Button variant="outline" className={outBtn} onClick={() => setInfoDialog("Reconciliation is unavailable until a bank statement and account-ledger data source is provided. No matching or reconciliation status has been fabricated.")}><ShieldAlert size={15} /> Why unavailable?</Button></EmptyState></Panel>
        <Panel className="p-4"><SectionHeading title="Reconciliation Status" subtitle="No statements imported" icon={FileClock} /><div className="space-y-3"><div className="flex justify-between rounded-lg bg-slate-50 p-3 text-xs"><span className="text-slate-600">Statement lines</span><strong>—</strong></div><div className="flex justify-between rounded-lg bg-slate-50 p-3 text-xs"><span className="text-slate-600">Matched transactions</span><strong>—</strong></div><div className="flex justify-between rounded-lg bg-slate-50 p-3 text-xs"><span className="text-slate-600">Unmatched transactions</span><strong>—</strong></div><p className="text-[11px] leading-5 text-slate-500">Connect statement data before using reconciliation status.</p></div></Panel>
      </div>}

      {tab === "cashbook" && <div className="space-y-3">
        <section className="grid gap-3 md:grid-cols-3"><KpiCard icon={ArrowDownLeft} tone="bg-emerald-50 text-emerald-700" label="Cash Receipts" value={paymentsLoading ? "Loading…" : inr(cashIncome)} note="Recorded as Cash in Payments" /><KpiCard icon={ArrowUpRight} tone="bg-rose-50 text-rose-600" label="Cash Expenses" value={expensesLoading ? "Loading…" : inr(cashExpenses)} note="Non-rejected cash expenses" /><KpiCard icon={Wallet} tone="bg-blue-50 text-blue-700" label="Net Cash Activity" value={paymentsLoading || expensesLoading ? "Loading…" : inr(cashNet)} note="Period activity only; not cash on hand" /></section>
        <Panel className="overflow-hidden"><div className="border-b border-slate-100 p-4"><SectionHeading title="Cashbook Entries" subtitle="Cash-mode receipts and expenses recorded in the existing modules" icon={BookOpenText} /></div><div className="overflow-x-auto"><Table><TableHeader className="bg-slate-50/70"><TableRow>{["Date", "Description", "Party", "Reference", "Cash in", "Cash out"].map((heading) => <TableHead key={heading} className={thCls}>{heading}</TableHead>)}</TableRow></TableHeader><TableBody>
          {rangeRows.filter((row) => row.method.toLowerCase() === "cash" && row.status !== "rejected" && `${row.title} ${row.party} ${row.project} ${row.reference}`.toLowerCase().includes(query.trim().toLowerCase())).map((row) => <TableRow key={`cash-${row.type}-${row.id}`}><TableCell className="px-4">{formatDate(row.date)}</TableCell><TableCell className="px-4 font-medium">{row.title}</TableCell><TableCell className="px-4">{row.party}</TableCell><TableCell className="px-4 text-slate-500">{row.reference || "—"}</TableCell><TableCell className="px-4 text-right font-semibold text-emerald-700">{row.direction === "income" ? inr(row.amount) : "—"}</TableCell><TableCell className="px-4 text-right font-semibold text-rose-600">{row.direction === "expense" ? inr(row.amount) : "—"}</TableCell></TableRow>)}
          {!rangeRows.some((row) => row.method.toLowerCase() === "cash" && row.status !== "rejected" && `${row.title} ${row.party} ${row.project} ${row.reference}`.toLowerCase().includes(query.trim().toLowerCase())) && <TableRow><TableCell colSpan={6} className="py-10 text-center text-sm text-slate-500">No cash-mode transactions in the selected date range.</TableCell></TableRow>}
        </TableBody></Table></div><div className="border-t border-slate-100 px-4 py-3 text-[11px] text-slate-500">Opening cash balance and physical cash counts are not provided by current APIs, so closing cash in hand cannot be calculated.</div></Panel>
      </div>}

      <SideSheet open={accountSheetOpen} onOpenChange={setAccountSheetOpen} title="Add bank account preview" description="Session-only account data; not saved or synced to an API." error={accountError} saveLabel="Add preview account" onSave={saveAccount}>
        <div className="space-y-4">
          <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800">Use only a display name and the last 4 digits. This temporary entry clears when you leave or reload the page.</p>
          <div><label className="mb-1.5 block text-sm font-semibold text-slate-800">Account name</label><Input autoComplete="off" value={accountDraft.name} onChange={(event) => { accountDraftChange("name")(event.target.value); setAccountError(""); }} placeholder="e.g. Operations account" className="h-10 rounded-xl" /></div>
          <div><label className="mb-1.5 block text-sm font-semibold text-slate-800">Bank name</label><Input autoComplete="off" value={accountDraft.bank} onChange={(event) => { accountDraftChange("bank")(event.target.value); setAccountError(""); }} placeholder="Bank name" className="h-10 rounded-xl" /></div>
          <div><label className="mb-1.5 block text-sm font-semibold text-slate-800">Account number · last 4 digits</label><Input inputMode="numeric" maxLength={4} value={accountDraft.lastFour} onChange={(event) => { accountDraftChange("lastFour")(event.target.value.replace(/\D/g, "").slice(0, 4)); setAccountError(""); }} placeholder="1234" className="h-10 rounded-xl" /></div>
          <div><label className="mb-1.5 block text-sm font-semibold text-slate-800">Account type</label><select value={accountDraft.type} onChange={(event) => accountDraftChange("type")(event.target.value)} className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm">{ACCOUNT_TYPES.map((type) => <option key={type}>{type}</option>)}</select></div>
          <div><label className="mb-1.5 block text-sm font-semibold text-slate-800">Current balance</label><Input type="number" min="0" step="0.01" value={accountDraft.balance} onChange={(event) => { accountDraftChange("balance")(event.target.value); setAccountError(""); }} placeholder="0.00" className="h-10 rounded-xl" /></div>
        </div>
      </SideSheet>

      <Dialog open={Boolean(infoDialog)} onOpenChange={(open) => { if (!open) setInfoDialog(""); }}><DialogContent className="sm:max-w-md"><DialogHeader><DialogTitle>Not available in current finance APIs</DialogTitle><DialogDescription>{infoDialog}</DialogDescription></DialogHeader><DialogFooter><Button variant="outline" onClick={() => setInfoDialog("")}>Close</Button></DialogFooter></DialogContent></Dialog>

      <Dialog open={Boolean(viewActivity)} onOpenChange={(open) => { if (!open) setViewActivity(null); }}><DialogContent className="sm:max-w-md"><DialogHeader><DialogTitle>{viewActivity?.title ?? "Transaction details"}</DialogTitle><DialogDescription>{viewActivity ? `${viewActivity.party} · ${viewActivity.project}` : ""}</DialogDescription></DialogHeader>
        {viewActivity && <div className="grid grid-cols-2 gap-2 text-xs"><div className="rounded-lg bg-slate-50 p-3"><p className="text-slate-500">Amount</p><p className="mt-1 font-bold text-slate-900">{inr(viewActivity.amount)}</p></div><div className="rounded-lg bg-slate-50 p-3"><p className="text-slate-500">Direction</p><p className="mt-1 font-bold capitalize text-slate-900">{viewActivity.direction}</p></div><div className="rounded-lg bg-slate-50 p-3"><p className="text-slate-500">Date / method</p><p className="mt-1 font-semibold text-slate-800">{formatDate(viewActivity.date)} · {viewActivity.method}</p></div><div className="rounded-lg bg-slate-50 p-3"><p className="text-slate-500">Reference / status</p><p className="mt-1 font-semibold text-slate-800">{viewActivity.reference || "—"} · {viewActivity.status}</p></div></div>}
        <DialogFooter><Button variant="outline" onClick={() => setViewActivity(null)}>Close</Button></DialogFooter></DialogContent></Dialog>
    </div>
  );
}
