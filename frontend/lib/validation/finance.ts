import { z } from "zod";
import { requiredText } from "@/lib/validation/common";

const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(new Date(`${value}T00:00:00Z`).getTime()) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
const date = requiredText("Choose a valid date.").refine(validDate, "Choose a valid date.");
const nonnegative = z.coerce.number().finite().min(0, "Amount cannot be negative.");
export const paymentSchema = z.object({ account: requiredText("Select a customer."), amount: z.coerce.number().finite().gt(0, "Amount must be greater than zero."), mode: z.enum(["UPI", "Bank transfer", "Cheque", "Cash", "Subsidy (DBT)", "Loan disbursement"]), date, ref: z.string().default("") }).superRefine((value, ctx) => {
  if (value.mode !== "Cash" && !value.ref.trim()) ctx.addIssue({ code: "custom", path: ["ref"], message: "Add UTR / cheque / reference number." });
});
export const paymentPlanSchema = z.object({ account: requiredText("Select a project."), type: z.enum(["Cash", "Milestone", "Kisht", "Finance"]), total: z.coerce.number().finite().gt(0, "Project value must be greater than zero."), advance: nonnegative, loan: nonnegative, provider: z.string().default(""), appNo: z.string().default(""), count: z.coerce.number().int().min(2).max(36), first: date }).superRefine((value, ctx) => {
  if (value.type === "Finance" && !(value.loan > 0)) ctx.addIssue({ code: "custom", path: ["loan"], message: "Loan amount must be greater than zero." });
  if (value.type === "Finance" && !value.provider.trim()) ctx.addIssue({ code: "custom", path: ["provider"], message: "Bank / finance company ka naam daalo." });
  if (value.type === "Finance" && value.advance + value.loan > value.total) ctx.addIssue({ code: "custom", path: ["loan"], message: "Advance + loan must not exceed project value." });
  if ((value.type === "Milestone" || value.type === "Kisht") && value.advance >= value.total) ctx.addIssue({ code: "custom", path: ["advance"], message: "Advance must be less than project value." });
});
export const expenseSchema = z.object({ title: requiredText("Enter what the expense was for."), amount: z.coerce.number().finite().gt(0, "Amount must be greater than zero."), date, category: requiredText("Select a category."), paidTo: z.string().default(""), mode: z.enum(["Cash", "UPI", "Bank transfer", "Cheque"]), project: z.string().default("") });
