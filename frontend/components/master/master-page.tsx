"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { FormProvider, Controller, useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { ZodType } from "zod";
import { ArrowDown, ArrowUp, ArrowUpDown, Eye, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { Chip, StatusBadge, Tone, ViewDialog } from "@/components/ui/page-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import TableExportActions from "@/components/layout/TableExportActions";
import TableSkeleton from "@/components/common/TableSkeleton";
import DataPagination from "@/components/common/data-pagination";
import Loader from "@/components/common/Loader";
import api from "@/lib/api";
import { showSuccess } from "@/lib/toast";
import { handleApiFormError } from "@/lib/api-error";
import { FieldError, FormFieldLabel, RequiredFieldLegend } from "@/components/forms/form-field";

export const card = "rounded-2xl border border-slate-200 bg-white shadow-none";
export const darkBtn = "h-10 rounded-xl bg-slate-950 px-4 text-white shadow-sm hover:bg-slate-800";
export const inr = (n: number) => "₹" + Number(n).toLocaleString("en-IN");
const pillTabs = "mb-6 grid h-12 w-full rounded-full border-0 bg-slate-100 p-1";
const pillTab = "rounded-full border-0 text-sm text-slate-600 shadow-none outline-none focus-visible:ring-0 focus-visible:outline-none data-[state=active]:bg-white data-[state=active]:text-slate-950 data-[state=active]:shadow-sm";
const inputCls = "h-12 w-full rounded-xl border border-slate-200 bg-white px-4 text-sm shadow-none placeholder:text-slate-400 focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/20";
const initials = (n: string) => String(n).split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

export type Row = { id: number | string; [k: string]: string | number };
export type Field = {
  key: string; label: string;
  type?: "text" | "number" | "tel" | "email" | "date" | "select" | "textarea";
  options?: string[]; creatable?: boolean; span?: boolean; placeholder?: string; required?: boolean;
};
export type Column = { key: string; label: string; kind?: "primary" | "chip" | "chips" | "status" | "money" | "text"; sub?: string[] };
export type MasterConfig = {
  title: string; subtitle: string; addLabel: string; entity: string;
  endpoint: string;
  fromApi: (value: Record<string, unknown>) => Row;
  toApi: (row: Row) => Record<string, unknown>;
  stats: { icon: ReactNode; label: string; value: (rows: Row[]) => ReactNode }[];
  columns: Column[];
  groups: { label: string; fields: Field[] }[];
  searchKeys: string[]; searchPlaceholder: string;
  filterKey?: string; filterOptions?: string[]; filterAll?: string;
  tones?: Record<string, Tone>;
  schema?: ZodType;
};

function FieldBox({ label, className = "", children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      <label className="text-sm font-semibold text-slate-800">{label}</label>
      {children}
    </div>
  );
}

export function MasterPage({ cfg }: { cfg: MasterConfig }) {
  const allFields = cfg.groups.flatMap((g) => g.fields);
  const blank: Row = { id: 0 };
  allFields.forEach((f) => { blank[f.key] = f.type === "number" ? 0 : f.type === "select" ? f.options?.[0] ?? "" : ""; });

  const [list, setList] = useState<Row[]>([]);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [sort, setSort] = useState<{ key: string; direction: "asc" | "desc" }>({
    key: cfg.columns[0]?.key ?? "",
    direction: "asc",
  });
  const [draft, setDraft] = useState<Row>(blank);
  const [open, setOpen] = useState(false);
  const [viewRow, setViewRow] = useState<Row | null>(null);
  const [viewOpen, setViewOpen] = useState(false);
  const [detailBusy, setDetailBusy] = useState(false);
  const [detailFailed, setDetailFailed] = useState(false);
  const detailRequestId = useRef(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<string | number | null>(null);
  const [requestError, setRequestError] = useState("");
  const [extras, setExtras] = useState<Record<string, string[]>>({});
  const [adding, setAdding] = useState<string | null>(null);
  const [newVal, setNewVal] = useState("");
  const formMethods = useForm<Row>({
    defaultValues: blank,
    mode: "onSubmit",
    resolver: cfg.schema ? zodResolver(cfg.schema as never) as unknown as Resolver<Row> : undefined,
  });

  const tones: Record<string, Tone> = { Active: "green", Inactive: "amber", ...cfg.tones };
  const serverFilter = cfg.filterKey === "status" ? filter : "all";
  const rows = useMemo(
    () => list.filter((r) =>
      !cfg.filterKey || filter === "all" || r[cfg.filterKey] === filter),
    [list, filter, cfg.filterKey],
  );
  const sortedRows = useMemo(() => {
    if (!sort.key) return rows;
    const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
    return [...rows].sort((a, b) => {
      const left = a[sort.key];
      const right = b[sort.key];
      const comparison =
        typeof left === "number" && typeof right === "number"
          ? left - right
          : collator.compare(String(left ?? ""), String(right ?? ""));
      return sort.direction === "asc" ? comparison : -comparison;
    });
  }, [rows, sort]);
  const pageCount = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const visiblePage = Math.min(page, pageCount);
  const pageRows = useMemo(
    () => sortedRows.slice((visiblePage - 1) * pageSize, visiblePage * pageSize),
    [sortedRows, visiblePage, pageSize],
  );

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const params = {
      page: 1,
      limit: 100,
      ...(q.trim() ? { q: q.trim() } : {}),
      ...(serverFilter !== "all" ? { status: serverFilter } : {}),
    };
    api.get(cfg.endpoint, { params, signal: controller.signal })
      .then(async (response) => {
        const items = response.data?.data?.items;
        if (!Array.isArray(items)) throw new Error("The server returned an invalid master list.");
        const pages = Number(response.data?.data?.pagination?.pages) || 1;
        if (!Number.isSafeInteger(pages) || pages < 1) throw new Error("The server returned invalid pagination data.");
        const remaining = await Promise.all(
          Array.from({ length: Math.max(0, pages - 1) }, (_, index) =>
            api.get(cfg.endpoint, {
              params: { ...params, page: index + 2 },
              signal: controller.signal,
            })
          )
        );
        const allItems = [
          ...items,
          ...remaining.flatMap((pageResponse) => {
            const pageItems = pageResponse.data?.data?.items;
            if (!Array.isArray(pageItems)) throw new Error("The server returned an invalid master list.");
            return pageItems;
          }),
        ];
        if (active) setList(allItems.map((item: Record<string, unknown>) => cfg.fromApi(item)));
      })
      .catch((error: { userMessage?: string; message?: string; code?: string }) => {
        if (active && error.code !== "ERR_CANCELED") {
          setRequestError(error.userMessage || error.message || `Could not load ${cfg.entity} records.`);
        }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; controller.abort(); };
  }, [cfg, q, serverFilter]);

  const fetchRecord = async (id: string | number) => {
    const response = await api.get(`${cfg.endpoint}/${id}`);
    const item = response.data?.data?.item;
    if (!item || typeof item !== "object") {
      throw new Error("The server returned an invalid record.");
    }
    return cfg.fromApi(item as Record<string, unknown>);
  };
  const openForm = async (row: Row) => {
    const requestId = ++detailRequestId.current;
    setAdding(null);
    setRequestError("");
    setDetailFailed(false);
    if (!row.id) {
      setDetailBusy(false);
      setDraft({ ...blank });
      formMethods.reset({ ...blank });
      setOpen(true);
      return;
    }

    setDraft({ ...blank });
    setOpen(true);
    setDetailBusy(true);
    try {
      const record = await fetchRecord(row.id);
      if (requestId === detailRequestId.current) {
        setDraft(record);
        formMethods.reset(record);
      }
    } catch (error) {
      const err = error as { userMessage?: string; message?: string };
      if (requestId === detailRequestId.current) {
        setDetailFailed(true);
        setRequestError(err.userMessage || err.message || `Could not load ${cfg.entity} details.`);
      }
    } finally {
      if (requestId === detailRequestId.current) setDetailBusy(false);
    }
  };
  const openDetails = async (row: Row) => {
    const requestId = ++detailRequestId.current;
    setViewRow(null);
    setViewOpen(true);
    setDetailBusy(true);
    setDetailFailed(false);
    setRequestError("");
    try {
      const record = await fetchRecord(row.id);
      if (requestId === detailRequestId.current) setViewRow(record);
    } catch (error) {
      const err = error as { userMessage?: string; message?: string };
      if (requestId === detailRequestId.current) {
        setDetailFailed(true);
        setRequestError(err.userMessage || err.message || `Could not load ${cfg.entity} details.`);
      }
    } finally {
      if (requestId === detailRequestId.current) setDetailBusy(false);
    }
  };
  const closeForm = () => {
    detailRequestId.current += 1;
    setOpen(false);
    setDetailBusy(false);
  };
  const closeDetails = () => {
    detailRequestId.current += 1;
    setViewOpen(false);
    setViewRow(null);
    setDetailBusy(false);
  };
  const set = (k: string, v: string | number) => setDraft((s) => ({ ...s, [k]: v }));
  const normalizeOption = (value: string) => value.trim().toLowerCase();
  const getFieldOptions = (field: Field) => {
    const recordOptions = field.creatable
      ? list.map((row) => row[field.key]).filter((value): value is string => typeof value === "string")
      : [];
    const uniqueOptions = new Map<string, string>();
    for (const value of [...(field.options ?? []), ...recordOptions, ...(extras[field.key] ?? [])]) {
      const trimmed = value.trim();
      const normalized = normalizeOption(trimmed);
      if (normalized && !uniqueOptions.has(normalized)) uniqueOptions.set(normalized, trimmed);
    }
    return [...uniqueOptions.values()];
  };
  const invalid = allFields.some((f) => f.required && !String(draft[f.key] ?? "").trim());
  const save = async (values: Row = draft) => {
    if ((!cfg.schema && invalid) || detailBusy || detailFailed) return;
    setSaving(true);
    setRequestError("");
    const isEditing = Boolean(values.id);
    try {
      const requestConfig = cfg.schema ? { suppressGlobalErrorToast: true } : undefined;
      const response = values.id
        ? await api.patch(`${cfg.endpoint}/${values.id}`, cfg.toApi(values), requestConfig)
        : await api.post(cfg.endpoint, cfg.toApi(values), requestConfig);
      const saved = cfg.fromApi(response.data?.data?.item);
      setList((current) => values.id
        ? current.map((row) => row.id === values.id ? saved : row)
        : [saved, ...current]);
      setPage(1);
      setOpen(false);
      const entity = cfg.entity.charAt(0).toUpperCase() + cfg.entity.slice(1);
      showSuccess(`${entity} ${isEditing ? "updated" : "added"} successfully.`);
    } catch (error) {
      if (cfg.schema) {
        const result = handleApiFormError<Row>(error, {
          setError: formMethods.setError,
          fallback: `Could not save ${cfg.entity}.`,
        });
        setRequestError(result.hasFieldErrors ? "Correct the highlighted fields and try again." : "");
      } else {
        const err = error as { userMessage?: string; message?: string };
        setRequestError(err.userMessage || err.message || `Could not save ${cfg.entity}.`);
      }
    } finally {
      setSaving(false);
    }
  };
  const remove = async (row: Row) => {
    if (!window.confirm(`Delete this ${cfg.entity}? This action cannot be undone.`)) return;
    setDeleting(row.id);
    setRequestError("");
    try {
      await api.delete(`${cfg.endpoint}/${row.id}`);
      setList((current) => current.filter((entry) => entry.id !== row.id));
      setPage(1);
      if (viewRow?.id === row.id) setViewRow(null);
    } catch (error) {
      const err = error as { userMessage?: string; message?: string };
      setRequestError(err.userMessage || err.message || `Could not delete ${cfg.entity}.`);
    } finally {
      setDeleting(null);
    }
  };
  const addOption = (key: string) => {
    const v = newVal.trim();
    if (!v) return;
    const field = allFields.find((candidate) => candidate.key === key);
    const existing = field && getFieldOptions(field).find(
      (option) => normalizeOption(option) === normalizeOption(v),
    );
    if (existing) {
      set(key, existing);
      setNewVal("");
      setAdding(null);
      return;
    }
    setExtras((e) => ({ ...e, [key]: [...(e[key] ?? []), v] }));
    set(key, v); setNewVal(""); setAdding(null);
  };

  const renderField = (f: Field) => {
    const span = f.span || f.type === "textarea" ? "sm:col-span-2" : "";
    if (f.type === "textarea")
      return (
        <FieldBox key={f.key} className={span} label={f.label}>
          <textarea rows={3} className={`${inputCls} h-auto py-3 outline-none`} value={String(draft[f.key])} placeholder={f.placeholder} onChange={(e) => set(f.key, e.target.value)} />
        </FieldBox>
      );
    if (f.type === "select") {
      const cur = String(draft[f.key]);
      const opts = getFieldOptions(f);
      const selected = opts.find((option) => normalizeOption(option) === normalizeOption(cur)) ?? cur;
      if (cur && !opts.some((option) => normalizeOption(option) === normalizeOption(cur))) opts.push(cur);
      return (
        <FieldBox key={f.key} className={span} label={f.label}>
          <Select value={selected} onValueChange={(v) => { if (v !== null) set(f.key, v); }}>
            <SelectTrigger className={inputCls}><SelectValue placeholder="Select" /></SelectTrigger>
            <SelectContent>{opts.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
          </Select>
          {f.creatable && (adding === f.key ? (
            <div className="flex gap-2">
              <Input autoFocus className="h-10 rounded-xl border-slate-200 text-sm" placeholder={`New ${f.label.toLowerCase()}`} value={newVal}
                onChange={(e) => setNewVal(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addOption(f.key); } }} />
              <Button type="button" size="sm" className="h-10 rounded-xl bg-slate-950 text-white hover:bg-slate-800" onClick={() => addOption(f.key)}>Add</Button>
            </div>
          ) : (
            <button type="button" className="w-fit text-sm font-medium text-indigo-600 hover:underline" onClick={() => { setAdding(f.key); setNewVal(""); }}>+ Add new {f.label.toLowerCase()}</button>
          ))}
        </FieldBox>
      );
    }
    return (
      <FieldBox key={f.key} className={span} label={f.label}>
        <Input className={inputCls} type={f.type ?? "text"} min={f.type === "number" ? 0 : undefined} value={draft[f.key]} placeholder={f.placeholder}
          onChange={(e) => set(f.key, f.type === "number" ? Number(e.target.value) : e.target.value)} />
      </FieldBox>
    );
  };

  const renderValidatedField = (f: Field) => {
    const span = f.span || f.type === "textarea" ? "sm:col-span-2" : "";
    const id = `${cfg.entity}-${f.key}`;
    return (
      <Controller
        key={f.key}
        name={f.key}
        control={formMethods.control}
        render={({ field, fieldState }) => {
          const errorId = `${id}-error`;
          const invalidField = Boolean(fieldState.error);
          const describedBy = invalidField ? errorId : undefined;
          return (
            <div className={`flex flex-col gap-2 ${span}`}>
              <FormFieldLabel htmlFor={id} required={f.required}>{f.label}</FormFieldLabel>
              {f.type === "textarea" ? (
                <Textarea id={id} rows={3} className={`${inputCls} h-auto py-3 ${invalidField ? "border-rose-500 focus-visible:border-rose-500 focus-visible:ring-rose-500/20" : ""}`} value={String(field.value ?? "")} placeholder={f.placeholder} onChange={field.onChange} onBlur={field.onBlur} name={field.name} ref={field.ref} aria-invalid={invalidField} aria-describedby={describedBy} />
              ) : f.type === "select" ? (
                <Select value={String(field.value ?? "")} onValueChange={(value) => { if (value !== null) field.onChange(value); }}>
                  <SelectTrigger id={id} className={`${inputCls} ${invalidField ? "border-rose-500 focus-visible:border-rose-500 focus-visible:ring-rose-500/20" : ""}`} aria-invalid={invalidField} aria-describedby={describedBy} onBlur={field.onBlur}>
                    <SelectValue placeholder="Select" />
                  </SelectTrigger>
                  <SelectContent>{(f.options ?? []).map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}</SelectContent>
                </Select>
              ) : (
                <Input id={id} name={field.name} ref={field.ref} onBlur={field.onBlur} className={`${inputCls} ${invalidField ? "border-rose-500 focus-visible:border-rose-500 focus-visible:ring-rose-500/20" : ""}`} type={f.type ?? "text"} value={String(field.value ?? "")} placeholder={f.placeholder} onChange={field.onChange} aria-invalid={invalidField} aria-describedby={describedBy} />
              )}
              <FieldError id={errorId}>{fieldState.error?.message}</FieldError>
            </div>
          );
        }}
      />
    );
  };

  const toggleSort = (key: string) => {
    setSort((current) => ({
      key,
      direction: current.key === key && current.direction === "asc" ? "desc" : "asc",
    }));
    setPage(1);
  };
  const exportRows = sortedRows.map((row) =>
    Object.fromEntries(cfg.columns.map(({ key }) => [key, String(row[key] ?? "")])),
  );

  const cell = (c: Column, r: Row) => {
    const v = r[c.key];
    switch (c.kind) {
      case "primary":
        return (
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-slate-950 text-sm font-bold text-white">{initials(String(v))}</span>
            <div>
              <p className="text-sm font-semibold">{v}</p>
              {c.sub && <p className="text-sm text-muted-foreground">{c.sub.map((k) => r[k]).filter(Boolean).join(" · ")}</p>}
            </div>
          </div>
        );
      case "chip": return <Chip>{v}</Chip>;
      case "chips":
        return <div className="flex flex-wrap gap-1.5">{String(v).split(",").map((s) => s.trim()).filter(Boolean).map((s) => <Chip key={s}>{s}</Chip>)}</div>;
      case "status": return <StatusBadge tone={tones[String(v)] ?? "indigo"}>{v}</StatusBadge>;
      case "money": return <span className="text-sm font-semibold">{inr(Number(v))}</span>;
      default: return <span className="text-sm text-slate-600">{v || "—"}</span>;
    }
  };

  const Form = cfg.groups.length > 1 ? (
    <Tabs defaultValue={cfg.groups[0].label}>
      <TabsList className={pillTabs} style={{ gridTemplateColumns: `repeat(${cfg.groups.length}, minmax(0, 1fr))` }}>
        {cfg.groups.map((g) => <TabsTrigger key={g.label} value={g.label} className={pillTab}>{g.label}</TabsTrigger>)}
      </TabsList>
      {cfg.groups.map((g) => (
        <TabsContent key={g.label} value={g.label} className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">{g.fields.map(renderField)}</TabsContent>
      ))}
    </Tabs>
  ) : (
    <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">{cfg.groups[0].fields.map(renderField)}</div>
  );
  const ValidatedForm = (
    <FormProvider {...formMethods}>
      <form id="master-validation-form" onSubmit={formMethods.handleSubmit((values) => save(values))} noValidate className="space-y-4">
        <RequiredFieldLegend />
        {cfg.groups.length > 1 ? (
          <Tabs defaultValue={cfg.groups[0].label}>
            <TabsList className={pillTabs} style={{ gridTemplateColumns: `repeat(${cfg.groups.length}, minmax(0, 1fr))` }}>
              {cfg.groups.map((group) => <TabsTrigger key={group.label} value={group.label} className={pillTab}>{group.label}</TabsTrigger>)}
            </TabsList>
            {cfg.groups.map((group) => <TabsContent key={group.label} value={group.label} className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">{group.fields.map(renderValidatedField)}</TabsContent>)}
          </Tabs>
        ) : <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">{cfg.groups[0].fields.map(renderValidatedField)}</div>}
      </form>
    </FormProvider>
  );

  return (
    <div className="space-y-2">
      {requestError && !open && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{requestError}</p>}
      <div className={`${card} flex flex-wrap items-center justify-between gap-4 px-4 py-3`}>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{cfg.title}</h1>
          <p className="mt-1 text-muted-foreground">{cfg.subtitle}</p>
        </div>
        <Button size="lg" className={darkBtn} onClick={() => openForm(blank)}><Plus /> {cfg.addLabel}</Button>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {cfg.stats.map((s) => (
          <div key={s.label} className={`${card} flex items-center gap-4 p-4`}>
            <div className="grid h-12 w-12 flex-none place-items-center rounded-xl bg-indigo-50 text-indigo-600">{s.icon}</div>
            <div>
              <p className="text-2xl font-bold leading-none tracking-tight">{s.value(list)}</p>
              <p className="mt-1.5 text-sm text-muted-foreground">{s.label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className={`${card} overflow-hidden`}>
        <div className="flex flex-wrap items-center gap-3 p-4">
          <div className="relative min-w-[240px] flex-1">
            <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); setLoading(true); setRequestError(""); }} placeholder={cfg.searchPlaceholder} aria-label="Search" className="h-10 rounded-xl border-slate-200 bg-slate-50 pl-11 text-sm" />
          </div>
          {cfg.filterKey && (
            <Select value={filter || null} onValueChange={(value) => {
              const nextFilter = value ?? "all";
              setFilter(nextFilter);
              setPage(1);
              if (cfg.filterKey === "status") {
                setLoading(true);
                setRequestError("");
              }
            }}>
              <SelectTrigger className="h-10 w-[180px] rounded-xl border-slate-200 bg-slate-50 text-sm" aria-label="Filter"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{cfg.filterAll ?? "All"}</SelectItem>
                {[...new Set([
                  ...(cfg.filterOptions ?? []),
                  ...list.map((row) => row[cfg.filterKey ?? ""]).filter((value): value is string => typeof value === "string" && Boolean(value)),
                ])].map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          <TableExportActions
            rows={exportRows}
            columns={cfg.columns.map(({ key, label }) => ({ key, label }))}
          />
        </div>
        <Table>
          <TableHeader className="bg-slate-50/70">
            <TableRow className="hover:bg-transparent">
              {cfg.columns.map((c) => (
                <TableHead key={c.key} className="h-14 px-4 text-sm font-medium text-slate-900">
                  <button type="button" className="inline-flex items-center gap-1.5 hover:text-indigo-700" onClick={() => toggleSort(c.key)}>
                    {c.label}
                    {sort.key !== c.key ? <ArrowUpDown size={14} /> : sort.direction === "asc" ? <ArrowUp size={14} /> : <ArrowDown size={14} />}
                  </button>
                </TableHead>
              ))}
              <TableHead className="w-24 text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {!loading && pageRows.map((r) => (
              <TableRow key={r.id}>
                {cfg.columns.map((c) => <TableCell key={c.key} className="px-4 py-3">{cell(c, r)}</TableCell>)}
                <TableCell className="px-4 text-right">
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="icon" aria-label={`View details for ${r[cfg.columns[0].key]}`} title="View details" className="text-slate-500 hover:text-indigo-600 hover:bg-indigo-50" onClick={() => void openDetails(r)}><Eye /></Button>
                    <Button variant="ghost" size="icon" aria-label={`Edit ${r[cfg.columns[0].key]}`} title={`Edit ${cfg.entity}`} className="text-slate-500" onClick={() => openForm(r)}><Pencil /></Button>
                    <Button variant="ghost" size="icon" aria-label={`Delete ${r[cfg.columns[0].key]}`} title={`Delete ${cfg.entity}`} className="text-slate-500 hover:bg-rose-50 hover:text-rose-600" disabled={deleting === r.id} onClick={() => void remove(r)}><Trash2 /></Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {loading && <TableRow><TableCell colSpan={cfg.columns.length + 1} className="p-0"><TableSkeleton rows={cfg.endpoint.endsWith("/items") ? 8 : 5} columns={cfg.endpoint.endsWith("/items") ? 6 : cfg.columns.length + 1} embedded /></TableCell></TableRow>}
            {!loading && pageRows.length === 0 && <TableRow><TableCell colSpan={cfg.columns.length + 1} className="py-14 text-center text-muted-foreground">{`No ${cfg.entity} found. Try a different search.`}</TableCell></TableRow>}
          </TableBody>
        </Table>
        <DataPagination
          page={visiblePage}
          pageSize={pageSize}
          totalItems={sortedRows.length}
          onPageChange={setPage}
          onPageSizeChange={(size) => { setPageSize(size); setPage(1); }}
          itemLabel={cfg.entity}
        />
      </div>

      <Sheet open={open} onOpenChange={(next) => { if (next) setOpen(true); else closeForm(); }}>
        <SheetContent side="right" className="flex w-full flex-col gap-0 border-l border-slate-200 bg-white p-0 !max-w-2xl">
          <SheetHeader className="border-b border-slate-200 px-4 py-3 text-left">
            <SheetTitle className="text-xl font-bold">{draft.id ? `Edit ${cfg.entity}` : `New ${cfg.entity}`}</SheetTitle>
            <SheetDescription>{draft.id ? "Update the details, then save." : `Fill in the ${cfg.entity} details, then save.`}</SheetDescription>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto px-4 py-6">
            {detailBusy ? <Loader type="inline" text="Loading record from server..." /> : detailFailed ? <p role="alert" className="text-sm text-rose-600">{requestError}</p> : cfg.schema ? ValidatedForm : Form}
          </div>
          <SheetFooter className="flex-col gap-3 border-t border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-end">
            {(invalid || requestError) && <span role={requestError ? "alert" : undefined} className={`text-sm sm:mr-auto ${requestError ? "text-rose-600" : "text-muted-foreground"}`}>{requestError || "Fill the required fields."}</span>}
            <div className="flex gap-3">
              <Button variant="outline" size="lg" className="h-10 flex-1 rounded-xl border-slate-200 px-4 sm:flex-none" onClick={closeForm}>Cancel</Button>
              <Button size="lg" className={`${darkBtn} flex-1 sm:flex-none disabled:opacity-50`} type={cfg.schema ? "submit" : "button"} form={cfg.schema ? "master-validation-form" : undefined} disabled={(!cfg.schema && invalid) || saving || detailBusy || detailFailed} onClick={cfg.schema ? undefined : () => void save()}>{saving ? <Loader type="inline" size="sm" text={`Saving ${cfg.entity}...`} className="!text-white" /> : `Save ${cfg.entity}`}</Button>
            </div>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <ViewDialog
        open={viewOpen}
        onOpenChange={(next) => { if (next) setViewOpen(true); else closeDetails(); }}
        title={`${cfg.entity} details`}
        description="Complete record information."
        size="sm:max-w-3xl"
        footer={viewRow && (
          <div className="flex w-full justify-end gap-2 border-t border-slate-100 pt-3">
              <Button variant="outline" className="h-9 rounded-lg border-slate-200 px-3 text-xs" onClick={closeDetails}>Close</Button>
              <Button className="h-9 rounded-xl bg-slate-950 px-3.5 text-xs text-white shadow-sm hover:bg-slate-800" onClick={() => { const row = viewRow; closeDetails(); void openForm(row); }}><Pencil size={14} /> Edit {cfg.entity}</Button>
          </div>
        )}
      >
        {detailBusy && !viewRow && <div className="relative min-h-28"><Loader type="overlay" text={`Loading ${cfg.entity} details...`} /></div>}
        {detailFailed && !viewRow && <p role="alert" className="py-4 text-sm text-rose-600">{requestError}</p>}
        {viewRow && <div className="space-y-4 py-2">
          <div className="flex items-center gap-2.5 rounded-xl bg-slate-50/70 p-2.5">
            <span className="grid h-10 w-10 flex-none place-items-center rounded-lg bg-indigo-50 text-sm font-bold text-indigo-700">
              {initials(String(viewRow[cfg.columns[0].key] ?? cfg.entity))}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-semibold text-slate-900">{String(viewRow[cfg.columns[0].key] ?? cfg.entity)}</p>
              <p className="mt-0.5 text-xs text-slate-500">{cfg.title}{viewRow.status ? ` · ${String(viewRow.status)}` : ""}</p>
            </div>
            {viewRow.status && <StatusBadge tone={tones[String(viewRow.status)] ?? "indigo"}>{String(viewRow.status)}</StatusBadge>}
          </div>
          {cfg.groups.map((g) => <section key={g.label}>
            <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">{g.label}</h3>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {g.fields.map((f) => <div key={f.key} className="min-w-0 rounded-lg bg-slate-50/70 p-2.5">
                <p className="text-[11px] font-medium text-slate-400">{f.label}</p>
                <p className="mt-1 break-words text-xs font-semibold text-slate-800">{String(viewRow[f.key] ?? "").trim() || "—"}</p>
              </div>)}
            </div>
          </section>)}
        </div>}
      </ViewDialog>
    </div>
  );
}
