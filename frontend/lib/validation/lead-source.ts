import { z } from "zod";
import { requiredText } from "@/lib/validation/common";

export const leadSourceSchema = z.object({
  name: requiredText("Source name is required."),
  channel: z.enum(["Online", "Offline", "Referral", "Partner", "Other"]).default("Online"),
  status: z.enum(["Active", "Inactive"]).default("Active"),
  description: z.string().default(""),
});
