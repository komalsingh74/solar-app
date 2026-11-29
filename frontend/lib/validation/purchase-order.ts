import { z } from "zod";

const purchaseOrderLineSchema = z.object({
  itemId: z.string().trim().min(1, "Select an active item."),
  quantity: z.coerce.number().finite().positive("Quantity must be greater than zero."),
  rate: z.coerce.number().finite().min(0, "Rate cannot be negative."),
});

export const purchaseOrderSchema = z.object({
  supplier: z.string().trim().min(1, "Select an active supplier."),
  warehouse: z.string().trim().min(1, "Select an active warehouse."),
  expected: z.string().min(1, "Select an expected delivery date.").refine((value) => !Number.isNaN(Date.parse(value)), "Enter a valid delivery date."),
  lines: z.array(purchaseOrderLineSchema).min(1, "Add at least one item.").max(100, "A purchase order can have at most 100 items."),
});

export type PurchaseOrderValues = z.input<typeof purchaseOrderSchema>;
