import { z } from "zod";
import { requiredText } from "@/lib/validation/common";

export const warehouseSchema = z.object({
  name: requiredText("Location name is required.").max(100, "Location name cannot exceed 100 characters."),
  type: z.enum(["Main warehouse", "Office stock", "Site stock", "Factory", "Branch warehouse"]).default("Main warehouse"),
  rack: z.string().max(100, "Rack / zone cannot exceed 100 characters.").default(""),
  incharge: z.string().max(100, "In-charge name cannot exceed 100 characters.").default(""),
  address: z.string().max(300, "Address cannot exceed 300 characters.").default(""),
  city: z.string().max(100, "City cannot exceed 100 characters.").default(""),
  status: z.enum(["Active", "Inactive"]).default("Active"),
});
