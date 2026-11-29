import { z } from "zod";
import { requiredText } from "../common";

export const salaryStructureSchema = z.object({
  name: requiredText("Structure name is required."), basic: z.coerce.number().finite().min(30, "Basic must be at least 30%.").max(100, "Basic cannot exceed 100%."),
  hra: z.coerce.number().finite().min(0).max(100, "HRA cannot exceed 100%."), conv: z.coerce.number().finite().min(0, "Conveyance cannot be negative."), pf: z.boolean(), esi: z.boolean(),
}).superRefine((value, ctx) => { if (value.basic + value.hra > 100) ctx.addIssue({ code: "custom", path: ["hra"], message: "Basic % + HRA % cannot exceed 100." }); });

export const salaryAdvanceSchema = z.object({ emp: requiredText("Select an employee."), gross: z.number().finite().min(0), amount: z.coerce.number().finite().gt(0, "Enter an amount greater than zero."), date: requiredText("Choose a date.").refine((value) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(new Date(`${value}T00:00:00`).getTime()), "Enter a valid date."), reason: z.string(), emi: z.coerce.number().finite().gt(0, "Enter monthly recovery greater than zero.") }).superRefine((value, ctx) => { if (value.emi > value.amount) ctx.addIssue({ code: "custom", path: ["emi"], message: "EMI cannot exceed the advance." }); if (value.amount > value.gross * 2) ctx.addIssue({ code: "custom", path: ["amount"], message: "Advance exceeds the existing two-month salary limit." }); });

export const salaryDeductionSchema = z.object({ emp: requiredText("Select an employee."), month: requiredText("Select a month."), type: z.enum(["Penalty", "Damage / loss", "Other"]), amount: z.coerce.number().finite().gt(0, "Enter an amount greater than zero."), note: requiredText("Add a note so the employee can see why.") });

export const statutorySettingsSchema = z.object({
  company: requiredText("Company name is required."), pfOn: z.boolean(), pfRate: z.number().finite().min(0).max(100, "Rates must be between 0 and 100."), pfCeilingOn: z.boolean(), pfCeiling: z.number().finite().min(0),
  esiOn: z.boolean(), esiRate: z.number().finite().min(0).max(100, "Rates must be between 0 and 100."), esiEmployerRate: z.number().finite().min(0).max(100, "Rates must be between 0 and 100."), esiLimit: z.number().finite().min(0),
  ptOn: z.boolean(), ptAmount: z.number().finite().min(0), ptAbove: z.number().finite().min(0), tdsOn: z.boolean(), pfNo: z.string(), esiNo: z.string(), tan: z.string(), pan: z.string(),
}).superRefine((value, ctx) => { if (value.pfCeilingOn && value.pfCeiling <= 0) ctx.addIssue({ code: "custom", path: ["pfCeiling"], message: "Enter the PF wage ceiling." }); });

export const payrollIncentiveSchema = z.number().finite().min(0, "Incentive cannot be negative.");
