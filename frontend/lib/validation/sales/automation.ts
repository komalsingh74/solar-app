import { z } from "zod";

export const salesAutomationDealSchema = z.object({ stage: z.enum(["New", "Contacted", "Site visit", "Quoted", "Won", "Lost"]), lostReason: z.string() }).superRefine((value, ctx) => { if (value.stage === "Lost" && !["Price too high", "Chose competitor", "No roof space", "Not interested now", "Loan rejected"].includes(value.lostReason)) ctx.addIssue({ code: "custom", path: ["lostReason"], message: "Select a reason for marking this lead lost." }); });


