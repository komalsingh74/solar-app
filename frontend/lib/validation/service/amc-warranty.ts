import { z } from "zod";
import { requiredText } from "../common";

const dateOnly = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(new Date(`${value}T00:00:00`).getTime());

export const amcSchema = z.object({
  projectId: requiredText("Select a project."), plan: requiredText("Select a plan."),
  visits: z.string().regex(/^\d+$/, "Enter a whole number of visits.").refine((v) => Number(v) >= 1 && Number(v) <= 365, "Visits must be between 1 and 365."),
  start: requiredText("Select a start date.").refine(dateOnly, "Enter a valid start date."),
  end: requiredText("Select an end date.").refine(dateOnly, "Enter a valid end date."),
  fee: z.string().regex(/^\d+(?:\.\d{1,2})?$/, "Enter a valid annual fee.").refine((v) => Number(v) >= 0, "Fee cannot be negative."),
}).superRefine((v, ctx) => { if (dateOnly(v.start) && dateOnly(v.end) && v.end < v.start) ctx.addIssue({ code: "custom", path: ["end"], message: "End date must be on or after the start date." }); });

export const warrantySchema = z.object({
  customerId: requiredText("Select a customer."), projectId: z.string(), item: requiredText("Enter the equipment name."),
  brand: requiredText("Enter the brand or model."), serial: requiredText("Enter the serial number."),
  installed: requiredText("Select an installation date.").refine(dateOnly, "Enter a valid installation date."),
  years: z.string().regex(/^\d+$/, "Enter a whole number of years.").refine((v) => Number(v) >= 1 && Number(v) <= 100, "Warranty duration must be between 1 and 100 years."),
});
