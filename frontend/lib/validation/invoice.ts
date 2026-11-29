import { z } from "zod";
import { requiredText } from "@/lib/validation/common";

const amount = z.coerce.number().finite();
const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(new Date(`${value}T00:00:00`).getTime());

export const invoiceSchema = z.object({
  customer: requiredText("Select an active customer."),
  project: z.string().default(""),
  type: z.enum(["Tax invoice", "Proforma"]),
  taxable: amount.gt(0, "Taxable amount must be greater than zero."),
  gstRate: amount.min(0, "GST rate cannot be negative.").max(100, "GST rate cannot exceed 100%"),
  issued: requiredText("Issue date is required.").refine(validDate, "Enter a valid issue date."),
  due: requiredText("Due date is required.").refine(validDate, "Enter a valid due date."),
}).superRefine((value, ctx) => {
  if (validDate(value.issued) && validDate(value.due) && value.due < value.issued) {
    ctx.addIssue({ code: "custom", path: ["due"], message: "Due date must be on or after the issue date." });
  }
});
