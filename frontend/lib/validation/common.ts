import { z } from "zod";

export const requiredText = (message: string) =>
  z.string().trim().min(1, message);

export const optionalText = z.string().default("");

export const optionalEmail = z
  .string()
  .trim()
  .refine((value) => !value || z.email().safeParse(value).success, "Enter a valid email address.")
  .default("");

// Indian GSTIN structure: state code, PAN, entity/check characters, and Z marker.
export const optionalGstin = z
  .string()
  .trim()
  .transform((value) => value.toUpperCase())
  .refine(
    (value) => !value || /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/.test(value),
    "Enter a valid 15-character GSTIN.",
  )
  .default("");
