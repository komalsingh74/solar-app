import { z } from "zod";
import { requiredText } from "@/lib/validation/common";

export const followUpSchema = z.object({
  title: requiredText("Task title is required."),
  linkKind: z.enum(["Lead", "Customer", "Project", "IVR"]).default("Lead"),
  linkName: requiredText("Linked record name is required."),
  linkId: z.string().default(""), phone: z.string().default(""),
  type: z.enum(["Call", "WhatsApp", "Visit", "Email", "Site visit", "Quotation follow-up", "Payment reminder", "Document collection"]).default("Call"),
  priority: z.enum(["High", "Medium", "Low"]).default("Medium"),
  due: z.string().min(1, "Pick a due date.").refine((value) => !Number.isNaN(new Date(`${value}T00:00:00`).getTime()), "Enter a valid due date."),
  time: z.string().default("11:00"), assigneeId: z.string().default(""), assignee: z.string().default(""), assigneeSecondary: z.string().default(""),
  status: z.enum(["Open", "Done"]).default("Open"), notes: z.string().default(""), reminder: z.boolean().default(false), stage: z.string().default(""), source: z.string().default(""),
  id: z.string().default(""), log: z.array(z.object({ text: z.string(), at: z.string() })).default([]),
});
