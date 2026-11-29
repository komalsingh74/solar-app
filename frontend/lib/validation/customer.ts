import { z } from "zod";
import { optionalGstin, optionalText, requiredText } from "@/lib/validation/common";

const customerTypes = ["Residential", "Commercial", "Industrial", "Government", "Mixed"] as const;
const digits = (value: string) => value.replace(/\D/g, "");
const optionalSixDigitPin = z.string().refine(
  (value) => !value || digits(value).length === 6,
  "Pincode must be 6 digits.",
).default("");
const optionalPan = z.string().transform((value) => value.trim().toUpperCase()).refine(
  (value) => !value || /^[A-Z]{5}\d{4}[A-Z]$/.test(value),
  "PAN format looks wrong.",
).default("");

export const customerSchema = z.object({
  // The API creates the canonical customer ID. The UI's current draft code is retained for compatibility.
  code: optionalText,
  name: requiredText("Customer / business name is required."),
  contact: optionalText,
  phone: z.string().refine(
    (value) => digits(value).length === 10,
    "Enter a 10-digit phone number.",
  ),
  email: optionalText,
  type: z.enum(customerTypes),
  gstin: optionalGstin,
  pan: optionalPan,
  status: z.enum(["Active", "Inactive"]).default("Active"),
  address: optionalText,
  city: optionalText,
  state: z.string().default("Uttar Pradesh"),
  pincode: optionalSixDigitPin,
  billingSame: z.boolean().default(true),
  billing: z.object({
    line: optionalText,
    city: optionalText,
    state: z.string().default("Uttar Pradesh"),
    pincode: optionalText,
  }).default({ line: "", city: "", state: "Uttar Pradesh", pincode: "" }),
  consumerNo: optionalText,
  discom: z.string().default("DVVNL"),
  load: z.string().refine(
    (value) => !value || (Number.isFinite(Number(value)) && Number(value) >= 0),
    "Sanctioned load must be a non-negative number.",
  ).default(""),
  roof: z.string().default("RCC"),
}).superRefine((customer, context) => {
  // Preserve the existing frontend workflow: every non-residential type requests GSTIN.
  if (customer.type !== "Residential" && !customer.gstin) {
    context.addIssue({
      code: "custom",
      path: ["gstin"],
      message: "GSTIN is required for commercial and industrial customers.",
    });
  }
  if (!customer.billingSame && customer.billing.pincode && digits(customer.billing.pincode).length !== 6) {
    context.addIssue({
      code: "custom",
      path: ["billing", "pincode"],
      message: "Billing address: pincode must be 6 digits.",
    });
  }
});

export type CustomerFormValues = z.input<typeof customerSchema>;
export type ValidCustomerFormValues = z.output<typeof customerSchema>;
