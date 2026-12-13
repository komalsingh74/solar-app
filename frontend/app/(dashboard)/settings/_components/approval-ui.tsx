"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Info } from "lucide-react";
import api from "@/lib/api";
import { DEMO_APPROVER_ROLES } from "@/lib/approval-demo-data";
import { StatusBadge, type Tone } from "@/components/ui/page-layout";

type RoleRecord = { name?: unknown; status?: unknown };

export function useApprovalRoles() {
  const [roleNames, setRoleNames] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const loadRoles = async () => {
      try {
        const params = { limit: 100, status: "Active", sort: "name", direction: "asc" };
        const firstResponse = await api.get("/roles", { params: { ...params, page: 1 }, signal: controller.signal });
        const firstData = firstResponse.data?.data;
        if (!Array.isArray(firstData?.roles)) throw new Error("The existing Role list returned an unexpected response.");
        const pageCount = Math.max(1, Number(firstData.pagination?.pages) || 1);
        const otherResponses = await Promise.all(Array.from({ length: pageCount - 1 }, (_, index) =>
          api.get("/roles", { params: { ...params, page: index + 2 }, signal: controller.signal }),
        ));
        const otherRoleLists = otherResponses.map((response) => response.data?.data?.roles);
        if (otherRoleLists.some((items) => !Array.isArray(items))) throw new Error("The existing Role list returned an unexpected response.");
        const allRoles: unknown[] = [...firstData.roles, ...otherRoleLists.flat()];
        const names = allRoles.flatMap((item) => {
          if (!item || typeof item !== "object" || Array.isArray(item)) return [];
          const role = item as RoleRecord;
          return role.status === "Active" && typeof role.name === "string" && role.name.trim()
            ? [role.name.trim()]
            : [];
        });
        if (active) {
          setRoleNames([...new Set(names)].sort((left, right) => left.localeCompare(right)));
          setError("");
        }
      } catch (requestError: unknown) {
        if (!active || (requestError as { code?: string })?.code === "ERR_CANCELED") return;
        const errorRecord = requestError as {
          userMessage?: string;
          response?: { data?: { error?: { message?: string }; message?: string } };
          message?: string;
        };
        setError(
          errorRecord.userMessage
          || errorRecord.response?.data?.error?.message
          || errorRecord.response?.data?.message
          || errorRecord.message
          || "Active Roles could not be loaded.",
        );
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadRoles();
    return () => { active = false; controller.abort(); };
  }, []);

  return {
    roleNames,
    loading,
    error,
    usingIllustrativeRoles: roleNames.length === 0,
    availableRoleNames: roleNames.length ? roleNames : DEMO_APPROVER_ROLES,
  };
}

const STATUS_TONE: Record<string, Tone> = {
  Pending: "amber",
  Approved: "green",
  Rejected: "red",
  Active: "green",
  Inactive: "slate",
};

export function ApprovalStatusBadge({ status }: { status: string }) {
  return <StatusBadge tone={STATUS_TONE[status] ?? "slate"}>{status}</StatusBadge>;
}

export function DemoDataNotice({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-3 text-xs leading-5 text-blue-900">
      <Info size={16} className="mt-0.5 shrink-0" />
      <p>{children}</p>
    </div>
  );
}

export function RoleSourceNotice({ error, loading, usingIllustrativeRoles }: { error: string; loading: boolean; usingIllustrativeRoles: boolean }) {
  if (loading || !usingIllustrativeRoles) return null;
  return (
    <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800" role={error ? "status" : undefined}>
      {error
        ? `The existing Role list is unavailable (${error}). Illustrative role names are shown for this UI preview only.`
        : "No active Roles were returned. Illustrative role names are shown for this UI preview only."}
    </p>
  );
}

export function formatApprovalDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export function formatApprovalAmount(value: number | null) {
  return value === null ? "—" : `₹${Math.round(value).toLocaleString("en-IN")}`;
}
