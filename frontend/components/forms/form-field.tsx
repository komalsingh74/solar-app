import type { ReactNode } from "react";
import { Label } from "@/components/ui/label";

export function RequiredIndicator() {
  return <span aria-hidden="true" className="ml-1 text-rose-600">*</span>;
}

export function RequiredFieldLegend() {
  return (
    <p className="text-xs text-slate-500">
      <RequiredIndicator /> Required
    </p>
  );
}

export function FormFieldLabel({
  htmlFor,
  required = false,
  children,
}: {
  htmlFor: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <Label htmlFor={htmlFor} className="text-sm font-semibold text-slate-800">
      {children}{required && <RequiredIndicator />}
    </Label>
  );
}

export function FieldError({ id, children }: { id: string; children?: ReactNode }) {
  if (!children) return null;
  return <p id={id} role="alert" className="text-xs text-rose-600">{children}</p>;
}
