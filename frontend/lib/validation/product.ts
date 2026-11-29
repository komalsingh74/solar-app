import { z } from "zod";
import { requiredText } from "@/lib/validation/common";

export const productSchema = z.object({
  name: requiredText("Item name is required."),
  sku: requiredText("SKU / code is required.").transform((value) => value.toUpperCase()),
  hsn: z.string().default(""),
  category: requiredText("Category is required."),
  unit: requiredText("Unit is required."),
  status: z.enum(["Active", "Inactive"]).default("Active"),
  price: z.coerce.number().min(0, "Unit price cannot be negative.").default(0),
  gst: z.string().default("5%").refine((value) => ["0%", "5%", "12%", "18%", "28%"].includes(value), "Choose a valid GST rate."),
  minStock: z.coerce.number().min(0, "Minimum stock cannot be negative.").default(0),
});
