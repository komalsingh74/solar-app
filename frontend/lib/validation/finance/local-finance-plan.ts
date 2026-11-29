import { z } from "zod";
import { requiredText } from "../common";

export const localFinancePlanSchema = z.object({ account: requiredText("Select a project."), total: z.number().finite().gt(0), advance: z.coerce.number().finite().min(0, "Amount negative nahi ho sakta."), loan: z.coerce.number().finite().min(0, "Amount negative nahi ho sakta."), provider: z.string(), rest: z.enum(["2 milestones (dispatch + commissioning)", "Monthly kisht"]), count: z.coerce.number().int(), first: requiredText("Choose a valid date.").refine((value) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(new Date(`${value}T00:00:00`).getTime()), "Choose a valid date.") }).superRefine((value, ctx) => {
  if (value.loan > 0 && !value.provider.trim()) ctx.addIssue({ code: "custom", path: ["provider"], message: "Bank / finance company ka naam daalo." });
  if (value.advance + value.loan > value.total) ctx.addIssue({ code: "custom", path: ["loan"], message: "Advance + loan cannot exceed project value." });
  if (value.rest === "Monthly kisht" && (value.count < 2 || value.count > 36)) ctx.addIssue({ code: "custom", path: ["count"], message: "Kisht 2 se 36 ke beech rakho." });
  if (value.rest === "Monthly kisht" && value.total - value.advance - value.loan <= 0) ctx.addIssue({ code: "custom", path: ["advance"], message: "Kisht ke liye baaki amount bachna chahiye." });
});
