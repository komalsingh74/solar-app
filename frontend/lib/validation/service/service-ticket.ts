import { z } from "zod";
import { requiredText } from "../common";

export const serviceTicketSchema = z.object({
  customerId: requiredText("Select a customer."), projectId: z.string(), category: requiredText("Select a category."),
  priority: z.enum(["Critical", "High", "Medium", "Low"]), warranty: z.enum(["In warranty", "AMC", "Out of warranty"]),
  technicianId: z.string(), desc: requiredText("Describe the problem."),
});

export const resolutionSchema = z.object({ note: requiredText("Enter a resolution note.") });
