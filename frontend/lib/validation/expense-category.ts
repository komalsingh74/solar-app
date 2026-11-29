import { z } from "zod";
import { requiredText } from "@/lib/validation/common";

export const expenseCategorySchema = z.object({
  name: requiredText("Category name is required.").max(100, "Category name cannot exceed 100 characters."),
  group: requiredText("Category group is required.").max(100, "Group cannot exceed 100 characters."),
  budget: z.coerce.number().min(0, "Monthly budget cannot be negative.").default(0),
  receipt: z.enum(["Yes", "No"]).default("Yes"),
  status: z.enum(["Active", "Inactive"]).default("Active"),
  description: z.string().max(500, "Description cannot exceed 500 characters.").default(""),
});
