import { z } from "zod";
import { requiredText } from "@/lib/validation/common";

export const subsidySchema = z.object({
  customer: requiredText("Select an active customer."), project: z.string().default(""), owner: z.string().default(""),
  kw: z.coerce.number().min(0.1, "System size must be at least 0.1 kW."),
  scheme: z.enum(["PM Surya Ghar", "PM-KUSUM", "State subsidy", "No subsidy"]),
  stage: z.enum(["Documents", "Applied", "Inspection", "Net meter", "Commissioned", "Subsidy received"]).default("Documents"),
  discom: requiredText("DISCOM is required."), appNo: z.string().default(""),
  subsidy: z.coerce.number().min(0, "Expected subsidy cannot be negative."),
});
