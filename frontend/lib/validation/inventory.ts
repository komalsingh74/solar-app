import { z } from "zod";

export const inventoryMovementSchema = z.object({
  type: z.enum(["Received", "Issued", "Transfer", "Returned"]),
  item: z.string().trim().min(1, "Select an active item."),
  qty: z.coerce.number().finite().positive("Enter a quantity greater than zero."),
  from: z.string().trim().optional().default(""),
  to: z.string().trim().min(1, "Select a destination warehouse."),
  projectId: z.string().optional().default(""),
  ref: z.string().optional().default(""),
  date: z.string().min(1, "Select a movement date.").refine((value) => !Number.isNaN(Date.parse(value)), "Enter a valid movement date."),
}).superRefine((value, context) => {
  if (value.type !== "Received" && !value.from) context.addIssue({ code: "custom", path: ["from"], message: "Select a source warehouse." });
  if (value.type !== "Received" && value.from && value.from === value.to) context.addIssue({ code: "custom", path: ["to"], message: "Source and destination must differ." });
  if (["Issued", "Returned"].includes(value.type) && !value.projectId) context.addIssue({ code: "custom", path: ["projectId"], message: "Select the related solar project." });
});

export type InventoryMovementValues = z.input<typeof inventoryMovementSchema>;
