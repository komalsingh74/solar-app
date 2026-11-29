import { z } from "zod";
import { requiredText } from "../common";

export const companyProfileSchema = z.object({
  companyName: requiredText("Company name zaroori hai."), ownerName: z.string(),
  email: z.string().refine((value) => !value || /^\S+@\S+\.\S+$/.test(value), "Company email sahi format me daalo."),
  phone: z.string().refine((value) => !value || value.replace(/\D/g, "").length >= 10, "Company phone kam se kam 10 digit ka hona chahiye."),
  address: z.string(),
});
