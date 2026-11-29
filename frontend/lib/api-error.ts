import type { FieldPath, FieldValues, UseFormSetError } from "react-hook-form";
import { showError } from "@/lib/toast";

type ApiErrorLike = {
  userMessage?: string;
  message?: string;
  response?: {
    data?: {
      message?: unknown;
      errors?: unknown;
      error?: { message?: unknown; details?: unknown; fields?: unknown; errors?: unknown };
    };
  };
};

const safePath = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*|\.\d+)*$/.test(value) &&
  !value.split(".").some((part) => ["__proto__", "prototype", "constructor"].includes(part));

const pathString = (value: unknown) => {
  const candidate = Array.isArray(value) ? value.join(".") : value;
  return safePath(candidate) ? candidate : undefined;
};

const extractFieldErrors = (error: ApiErrorLike): Array<[string, string]> => {
  const data = error.response?.data;
  const details = data?.error?.details;
  const detailRecord = details && typeof details === "object" && !Array.isArray(details)
    ? details as Record<string, unknown>
    : undefined;
  const candidates = [
    data?.error?.fields,
    data?.error?.errors,
    data?.errors,
    detailRecord?.fields,
    detailRecord?.errors,
    details,
  ];
  for (const candidate of candidates) {
    const entries: Array<[string, string]> = [];
    const visit = (node: unknown, prefix = "") => {
      if (Array.isArray(node)) {
        node.forEach((item, index) => visit(item, prefix ? `${prefix}.${index}` : String(index)));
        return;
      }
      if (!node || typeof node !== "object") {
        if (prefix && typeof node === "string" && safePath(prefix)) entries.push([prefix, node]);
        return;
      }
      const record = node as Record<string, unknown>;
      const explicitPath = pathString(record.path ?? record.field);
      if (explicitPath && typeof record.message === "string") {
        entries.push([explicitPath, record.message]);
        return;
      }
      for (const [key, value] of Object.entries(record)) {
        if (key === "message" || key === "path" || key === "field") continue;
        const path = prefix ? `${prefix}.${key}` : key;
        if (typeof value === "string" && safePath(path)) entries.push([path, value]);
        else visit(value, path);
      }
    };
    visit(candidate);
    if (entries.length) return entries;
  }
  return [];
};

export function handleApiFormError<T extends FieldValues>(
  value: unknown,
  options: { setError: UseFormSetError<T>; fallback: string },
) {
  const error = (value ?? {}) as ApiErrorLike;
  const fields = extractFieldErrors(error);
  for (const [path, message] of fields) {
    options.setError(path as FieldPath<T>, { type: "server", message });
  }

  const data = error.response?.data;
  const readable = error.userMessage ??
    (typeof data?.error?.message === "string" ? data.error.message : undefined) ??
    (typeof data?.message === "string" ? data.message : undefined) ??
    options.fallback;

  if (!fields.length) showError(readable);
  return { message: readable, hasFieldErrors: fields.length > 0 };
}
