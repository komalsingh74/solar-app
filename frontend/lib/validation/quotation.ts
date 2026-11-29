import { z } from "zod";
import { requiredText } from "@/lib/validation/common";

const amount = z.coerce.number().finite();
export const quotationLineSchema = z.object({
  id: requiredText("Select a product."),
  name: z.string().default(""),
  qty: amount.gt(0, "Quantity must be greater than zero."),
  rate: amount.min(0, "Rate cannot be negative."),
});

export const quotationSchema = z.object({
  id: z.string().default(""), no: z.string().default(""),
  customerId: requiredText("Select a customer."), customer: z.string().default(""),
  kw: amount.min(0.1, "Solar capacity must be at least 0.1 kW."),
  phase: z.enum(["Single phase", "Three phase"], { error: "Choose a valid phase." }),
  items: z.array(quotationLineSchema).min(1, "Add at least one quotation item."),
  discount: amount.min(0, "Discount cannot be negative.").max(100, "Percentage discount cannot exceed 100%"),
  gst: amount.min(0, "GST cannot be negative.").max(100, "GST cannot exceed 100%"),
  validDays: amount.int("Validity must be a whole number of days.").min(1, "Validity must be at least one day."),
  status: z.enum(["Draft", "Sent", "Accepted", "Rejected", "Expired", "Cancelled"]),
  date: requiredText("Issue date is required.").refine((value) => !Number.isNaN(new Date(value).getTime()), "Enter a valid issue date."),
  notes: z.string().default(""),
});
