import { z } from "zod";
import { optionalEmail, optionalGstin, optionalText, requiredText } from "./common";

export const supplierSchema = z.object({
  id: z.union([z.string(), z.number()]).optional(),
  name: requiredText("Supplier name is required."),
  contact: optionalText,
  phone: optionalText,
  email: optionalEmail,
  gstin: optionalGstin,
  supplies: optionalText,
  address: optionalText,
  city: optionalText,
  terms: z.enum(["Advance", "Immediate", "7 Days", "15 Days", "30 Days", "45 Days", "60 Days", "Net 15", "Net 30", "Net 45"]).default("Advance"),
  status: z.enum(["Active", "Inactive"]).default("Active"),
});

export type SupplierFormValues = z.input<typeof supplierSchema>;
export type ValidSupplierFormValues = z.output<typeof supplierSchema>;
