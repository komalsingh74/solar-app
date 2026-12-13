"use client";

import { useMemo, useState } from "react";
import {
  Check, Circle, Clock3, FileText, Search, ShieldCheck, UserRound, X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import DataPagination, { usePagination } from "@/components/common/data-pagination";
import { DetailDialog } from "@/components/master/module-kit";
import { Avatar, KV, PageHeader, Panel, StatCard } from "@/components/ui/page-layout";
import {
  INITIAL_APPROVAL_REQUESTS, type ApprovalRequest, type ApprovalStatus,
} from "@/lib/approval-demo-data";
import { ApprovalStatusBadge, DemoDataNotice, formatApprovalAmount, formatApprovalDate, RoleSourceNotice, useApprovalRoles } from "../_components/approval-ui";

const ALL = "All";
const statuses = [ALL, "Pending", "Approved", "Rejected"] as const;
const activities = [ALL, ...new Set(INITIAL_APPROVAL_REQUESTS.map((request) => request.activity))];

export default function ApprovalHistoryPage() {
  const { availableRoleNames, error: roleError, loading: rolesLoading, usingIllustrativeRoles } = useApprovalRoles();
  const [requests] = useState<ApprovalRequest[]>(INITIAL_APPROVAL_REQUESTS);
  const [search, setSearch] = useState("");
  const [activityFilter, setActivityFilter] = useState(ALL);
  const [statusFilter, setStatusFilter] = useState<ApprovalStatus | typeof ALL>(ALL);
  const [roleFilter, setRoleFilter] = useState(ALL);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [selectedRequest, setSelectedRequest] = useState<ApprovalRequest | null>(null);

  const counts = {
    total: requests.length,
    pending: requests.filter((request) => request.status === "Pending").length,
    approved: requests.filter((request) => request.status === "Approved").length,
    rejected: requests.filter((request) => request.status === "Rejected").length,
  };
  const roleOptions = [...new Set([...availableRoleNames, ...requests.map((request) => request.approverRole)])].sort((a, b) => a.localeCompare(b));
  const filteredRequests = useMemo(() => requests.filter((request) => {
    const text = `${request.id} ${request.requestedBy} ${request.description} ${request.activity} ${request.module}`.toLowerCase();
    return text.includes(search.trim().toLowerCase())
      && (activityFilter === ALL || request.activity === activityFilter)
      && (statusFilter === ALL || request.status === statusFilter)
      && (roleFilter === ALL || request.approverRole === roleFilter)
      && (!dateFrom || request.submittedAt >= dateFrom)
      && (!dateTo || request.submittedAt <= dateTo);
  }), [requests, search, activityFilter, statusFilter, roleFilter, dateFrom, dateTo]);
  const pagination = usePagination(filteredRequests, {
    initialPageSize: 10,
    resetKey: `${search}|${activityFilter}|${statusFilter}|${roleFilter}|${dateFrom}|${dateTo}`,
  });

  const clearFilters = () => {
    setSearch("");
    setActivityFilter(ALL);
    setStatusFilter(ALL);
    setRoleFilter(ALL);
    setDateFrom("");
    setDateTo("");
  };

  return (
    <div className="min-w-0 space-y-3">
      <PageHeader title="Approval History" subtitle="Track all submitted, approved and rejected requests." />
      <DemoDataNotice>
        These approval requests are illustrative sample records for this UI preview and are not fetched from or saved to an approval API.
      </DemoDataNotice>
      <RoleSourceNotice error={roleError} loading={rolesLoading} usingIllustrativeRoles={usingIllustrativeRoles} />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Requests" value={String(counts.total)} icon={<FileText size={20} />} />
        <StatCard label="Pending" value={String(counts.pending)} icon={<Clock3 size={20} />} />
        <StatCard label="Approved" value={String(counts.approved)} icon={<Check size={20} />} />
        <StatCard label="Rejected" value={String(counts.rejected)} icon={<X size={20} />} />
      </section>

      <Panel className="p-4">
        <div className="mb-3">
          <h2 className="text-sm font-bold text-slate-900">Find approval requests</h2>
          <p className="mt-1 text-xs text-slate-500">Filter the sample history by requester, activity, approver role, status or submitted date.</p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative min-w-0 lg:col-span-2">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ID, employee or description" aria-label="Search approval history" className="h-10 rounded-xl pl-9" />
          </div>
          <select aria-label="Filter by activity type" value={activityFilter} onChange={(event) => setActivityFilter(event.target.value)} className="h-10 min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700">
            {activities.map((activity) => <option key={activity} value={activity}>{activity === ALL ? "All activity types" : activity}</option>)}
          </select>
          <select aria-label="Filter by approval status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as ApprovalStatus | typeof ALL)} className="h-10 min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700">
            {statuses.map((status) => <option key={status} value={status}>{status === ALL ? "All statuses" : status}</option>)}
          </select>
          <select aria-label="Filter by approver role" value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)} className="h-10 min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700">
            <option value={ALL}>All approver roles</option>
            {roleOptions.map((role) => <option key={role} value={role}>{role}</option>)}
          </select>
          <div className="grid grid-cols-2 gap-2 lg:col-span-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
            <label className="grid min-w-0 gap-1 text-[11px] font-medium text-slate-500">Submitted from<Input type="date" value={dateFrom} max={dateTo || undefined} onChange={(event) => setDateFrom(event.target.value)} aria-label="Submitted from date" className="h-9 min-w-0 rounded-lg text-sm" /></label>
            <label className="grid min-w-0 gap-1 text-[11px] font-medium text-slate-500">Submitted to<Input type="date" value={dateTo} min={dateFrom || undefined} onChange={(event) => setDateTo(event.target.value)} aria-label="Submitted to date" className="h-9 min-w-0 rounded-lg text-sm" /></label>
            <Button type="button" variant="outline" onClick={clearFilters} className="mt-auto h-9 rounded-lg"><X size={14} /> Clear filters</Button>
          </div>
        </div>
      </Panel>

      <Panel className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          <div><h2 className="text-sm font-bold text-slate-900">Approval Requests</h2><p className="mt-0.5 text-xs text-slate-500">Request details are available for the illustrative records shown below.</p></div>
          <span className="text-xs text-slate-500">{filteredRequests.length} matching {filteredRequests.length === 1 ? "request" : "requests"}</span>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader><TableRow>
              <TableHead className="min-w-36">Request ID</TableHead>
              <TableHead className="min-w-44">Activity</TableHead>
              <TableHead className="min-w-40">Requested By</TableHead>
              <TableHead className="min-w-28 text-right">Amount</TableHead>
              <TableHead className="min-w-44">Approver</TableHead>
              <TableHead className="min-w-32">Submitted Date</TableHead>
              <TableHead className="min-w-32">Decision Date</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {pagination.pageItems.map((request) => (
                <TableRow key={request.id}>
                  <TableCell className="font-mono text-xs font-semibold text-slate-700">{request.id}</TableCell>
                  <TableCell><p className="font-medium text-slate-800">{request.activity}</p><p className="mt-0.5 text-xs text-slate-500">{request.module}</p></TableCell>
                  <TableCell><p className="font-medium text-slate-800">{request.requestedBy}</p><p className="mt-0.5 text-xs text-slate-500">{request.requesterRole}</p></TableCell>
                  <TableCell className="text-right font-semibold tabular-nums text-slate-800">{formatApprovalAmount(request.amount)}</TableCell>
                  <TableCell><p className="font-medium text-slate-800">{request.approver}</p><p className="mt-0.5 text-xs text-slate-500">{request.approverRole}</p></TableCell>
                  <TableCell className="text-sm text-slate-600">{formatApprovalDate(request.submittedAt)}</TableCell>
                  <TableCell className="text-sm text-slate-600">{formatApprovalDate(request.decisionAt)}</TableCell>
                  <TableCell><ApprovalStatusBadge status={request.status} /></TableCell>
                  <TableCell className="text-right"><Button type="button" variant="outline" size="sm" onClick={() => setSelectedRequest(request)}>View Details</Button></TableCell>
                </TableRow>
              ))}
              {pagination.pageItems.length === 0 && <TableRow><TableCell colSpan={9} className="py-12 text-center"><div className="mx-auto max-w-sm"><p className="font-semibold text-slate-800">No approval requests found</p><p className="mt-1 text-sm text-slate-500">Adjust or clear the filters to see matching sample history.</p></div></TableCell></TableRow>}
            </TableBody>
          </Table>
        </div>
        <DataPagination {...pagination.props} itemLabel="requests" />
      </Panel>

      <RequestDetailsDialog request={selectedRequest} onClose={() => setSelectedRequest(null)} />
    </div>
  );
}

function RequestDetailsDialog({ request, onClose }: { request: ApprovalRequest | null; onClose: () => void }) {
  const pending = request?.status === "Pending";
  const timeline = request ? [
    { label: "Requested", detail: "Request submitted", date: request.submittedAt, state: "done" },
    { label: "Pending Approval", detail: pending ? "Awaiting approver review" : "Sent to approver", date: request.submittedAt, state: pending ? "current" : "done" },
    { label: pending ? "Approved / Rejected" : request.status, detail: pending ? "Decision not recorded" : request.remarks, date: request.decisionAt, state: pending ? "upcoming" : "decision" },
  ] : [];

  return (
    <DetailDialog
      open={request !== null}
      onOpenChange={(open) => { if (!open) onClose(); }}
      title={request ? `Request ${request.id}` : "Request details"}
      description={request ? `${request.activity} · ${request.module}` : ""}
      wide
      footer={<Button type="button" variant="outline" onClick={onClose}>Close</Button>}
    >
      {request && <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
          <div className="flex min-w-0 items-center gap-3"><Avatar name={request.requestedBy} className="h-9 w-9 rounded-lg bg-indigo-700" /><div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-900">{request.requestedBy}</p><p className="text-xs text-slate-500">{request.requesterRole}</p></div></div>
          <ApprovalStatusBadge status={request.status} />
        </div>

        <section>
          <h3 className="mb-2 text-sm font-semibold text-slate-900">Request information</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            <KV label="Request ID">{request.id}</KV>
            <KV label="Module">{request.module}</KV>
            <KV label="Requested by">{request.requestedBy} · {request.requesterRole}</KV>
            <KV label="Requested amount">{formatApprovalAmount(request.amount)}</KV>
            <KV label="Submitted">{formatApprovalDate(request.submittedAt)}</KV>
            <KV label="Decision date">{formatApprovalDate(request.decisionAt)}</KV>
            <div className="sm:col-span-2"><KV label="Description">{request.description}</KV></div>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 p-3">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900"><ShieldCheck size={16} className="text-indigo-600" /> Approval timeline</h3>
          <ol className="space-y-0">
            {timeline.map((step, index) => {
              const isDecision = step.state === "decision";
              const isCurrent = step.state === "current";
              const isDone = step.state === "done" || isDecision;
              return <li key={`${step.label}-${index}`} className="relative flex gap-3 pb-4 last:pb-0">
                {index < timeline.length - 1 && <span aria-hidden="true" className={`absolute bottom-0 left-[9px] top-5 w-px ${isDone ? "bg-emerald-200" : "bg-slate-200"}`} />}
                <span className={`relative z-10 mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full ${isDecision && request.status === "Rejected" ? "bg-rose-100 text-rose-700" : isDone ? "bg-emerald-100 text-emerald-700" : isCurrent ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-400"}`}>
                  {isDone ? <Check size={12} /> : isCurrent ? <Clock3 size={12} /> : <Circle size={7} />}
                </span>
                <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center justify-between gap-1"><p className="text-xs font-semibold text-slate-800">{step.label}</p><span className="text-[11px] text-slate-500">{formatApprovalDate(step.date)}</span></div><p className="mt-0.5 text-xs leading-5 text-slate-500">{step.detail}</p></div>
              </li>;
            })}
          </ol>
        </section>

        <div className="grid gap-3 sm:grid-cols-2">
          <section className="rounded-xl border border-slate-200 p-3">
            <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-900"><UserRound size={15} className="text-indigo-600" /> Approver details</h3>
            <p className="text-sm font-medium text-slate-800">{request.approver}</p>
            <p className="mt-0.5 text-xs text-slate-500">{request.approverRole}</p>
            <p className="mt-3 text-[11px] text-slate-500">Reviewer contact information is not connected in this preview.</p>
          </section>
          <section className="rounded-xl border border-slate-200 p-3">
            <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-900"><FileText size={15} className="text-indigo-600" /> Supporting documents</h3>
            <p className="text-xs leading-5 text-slate-500">Document uploads and links are not available in the current approval UI preview.</p>
            <p className="mt-2 text-xs text-slate-400">No files attached</p>
          </section>
        </div>

        <section className="rounded-xl border border-slate-200 p-3">
          <h3 className="mb-2 text-sm font-semibold text-slate-900">Approval / rejection remarks</h3>
          <p className="text-sm leading-6 text-slate-600">{request.remarks || "No remarks provided."}</p>
          <p className="mt-2 text-xs text-slate-500">{request.status === "Pending" ? "No decision timestamp recorded." : `${request.status} on ${formatApprovalDate(request.decisionAt)}.`}</p>
        </section>
      </div>}
    </DetailDialog>
  );
}
