import { z } from "zod";
import { requiredText } from "@/lib/validation/common";

const dateOnly = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(new Date(`${value}T00:00:00`).getTime());
const photoSchema = z.object({
  id: z.string(), name: z.string(), src: z.string(), lat: z.number().min(-90).max(90).nullable(), lng: z.number().min(-180).max(180).nullable(),
  source: z.enum(["exif", "device", "none"]), addedAt: z.string().optional(),
});

export const siteSurveySchema = z.object({
  id: z.string().default(""), customerId: requiredText("Select an active customer."), engineerId: requiredText("Select an active engineer."),
  phone: requiredText("Customer phone is required.").refine((phone) => { const digits = phone.replace(/\D/g, ""); return digits.length === 10 || (digits.length === 12 && digits.startsWith("91")); }, "Enter a valid 10-digit phone number."),
  address: requiredText("Site address is required."), date: requiredText("Survey date is required.").refine(dateOnly, "Enter a valid survey date."),
  time: requiredText("Visit time is required.").regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a valid visit time."),
  status: z.enum(["Scheduled", "In Progress", "Completed", "Cancelled", "Rescheduled"]),
  cancelReason: z.string().default(""), roofType: z.enum(["RCC", "Metal Sheet", "Tiled", "Asbestos", "Ground Mount", "Other"]),
  roofArea: z.string().default(""), shadow: z.enum(["None", "Partial", "Heavy"]), load: z.string().default(""),
  phase: z.enum(["Single phase", "Three phase"]), units: z.string().default(""), notes: z.string().default(""),
  checklist: z.record(z.string(), z.boolean()).default({}), photos: z.array(photoSchema).max(12, "A survey may contain at most 12 photos."),
}).superRefine((value, ctx) => {
  for (const field of ["roofArea", "load", "units"] as const) {
    if (value[field] !== "" && (!Number.isFinite(Number(value[field])) || Number(value[field]) < 0)) {
      ctx.addIssue({ code: "custom", path: [field], message: "Enter a non-negative number." });
    }
  }
  if (!value.id && dateOnly(value.date) && value.date < new Date().toISOString().slice(0, 10)) {
    ctx.addIssue({ code: "custom", path: ["date"], message: "Visit date cannot be in the past." });
  }
  if (value.status === "Cancelled" && !value.cancelReason.trim()) ctx.addIssue({ code: "custom", path: ["cancelReason"], message: "Add a cancellation reason." });
  if (value.status === "Completed") {
    if (!Number(value.roofArea)) ctx.addIssue({ code: "custom", path: ["roofArea"], message: "Add shadow-free roof area before completing the survey." });
    if (!Number(value.units)) ctx.addIssue({ code: "custom", path: ["units"], message: "Add average monthly units before completing the survey." });
    if (value.photos.length === 0) ctx.addIssue({ code: "custom", path: ["photos"], message: "Add at least one site photo before completing the survey." });
  }
  if (value.photos.some((photo) => !/^data:image\/(?:jpeg|png|webp);base64,/.test(photo.src))) {
    ctx.addIssue({ code: "custom", path: ["photos"], message: "Survey photos must be JPEG, PNG or WebP data URLs." });
  }
  if (value.photos.reduce((total, photo) => total + photo.src.length, 0) > 10 * 1024 * 1024) {
    ctx.addIssue({ code: "custom", path: ["photos"], message: "Survey photos exceed the 10 MB limit." });
  }
});
