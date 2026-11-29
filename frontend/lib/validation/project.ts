import { z } from "zod";
import { requiredText } from "@/lib/validation/common";

const dateOnly = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(new Date(`${value}T00:00:00`).getTime());
export const projectSchema = z.object({
  id: z.string().default(""), customerId: requiredText("Select an active customer."),
  surveyId: z.string().default(""), engineerId: z.string().default(""), teamId: z.string().default(""),
  location: requiredText("Project site address is required."), kw: z.coerce.number().min(0.1, "System size must be at least 0.1 kW."),
  stage: z.enum(["Survey approved", "Material dispatched", "Structure", "Panels mounted", "Wiring & inverter", "Net-meter & inspection", "Commissioned"]),
  start: requiredText("Start date is required.").refine(dateOnly, "Enter a valid start date."),
  target: requiredText("Target date is required.").refine(dateOnly, "Enter a valid target date."),
  netMeter: z.enum(["Not applied", "Applied", "Approved", "Installed"]),
  subsidy: z.enum(["Not applicable", "Applied", "Approved", "Received"]), notes: z.string().default(""),
}).superRefine((value, ctx) => {
  if (dateOnly(value.start) && dateOnly(value.target) && value.target <value.start) ctx.addIssue({ code: "custom", path: ["target"], message: "Target date must be on or after the start date." });
});
