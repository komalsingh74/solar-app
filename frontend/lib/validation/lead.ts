import { z } from "zod";
import { requiredText } from "@/lib/validation/common";

const optionalNumberText = z.string().default("").refine((value) => !value || (Number.isFinite(Number(value)) && Number(value) >= 0), "Enter a valid non-negative amount.");
export const leadSchema = z.object({
  id: z.string().default(""), name: requiredText("Lead name is required."), phone: requiredText("Phone number is required."),
  type: z.enum(["Residential", "Commercial", "Industrial", "Government"]).default("Residential"),
  location: z.string().default(""), stage: z.enum(["Lead", "Follow-up", "Site Visit", "Site Survey", "Quotation", "Converted", "Lost"]).default("Lead"),
  sourceId: z.string().default(""), employeeId: z.string().default(""), followUp: z.string().default("").refine((v) => !v || !Number.isNaN(new Date(v).getTime()), "Enter a valid follow-up date."),
  followUpType: z.enum(["Call", "WhatsApp", "Visit", "Email"]).default("Call"), priority: z.enum(["Low", "Medium", "High"]).default("Medium"),
  reminder: z.boolean().default(false), followUpNotes: z.string().default(""), kw: optionalNumberText, amount: optionalNumberText,
  installDate: z.string().default(""), lostReason: z.string().default(""), requirement: z.string().default(""), monthlyBill: optionalNumberText,
  roofType: z.string().default(""), budget: z.string().default(""), notes: z.string().default(""),
}).superRefine((value, ctx) => {
  if (value.stage === "Lost" && !value.lostReason.trim()) ctx.addIssue({ code: "custom", path: ["lostReason"], message: "Choose a lost reason." });
});
