import { z } from "zod";
import { requiredText } from "../common";

export const ivrConfigurationSchema = z.object({
  name: requiredText("Enter a menu name."), virtualNumber: z.string(), language: requiredText("Select a language."),
  greeting: requiredText("Enter a welcome greeting."), enabled: z.boolean(),
  options: z.array(z.object({ digit: z.string().regex(/^[0-9]$/, "Use one keypad digit."), label: requiredText("Enter a department."), prompt: requiredText("Enter a caller prompt."), destinationType: z.enum(["department", "number", "queue"]), destination: requiredText("Enter a destination."), enabled: z.boolean() })).max(10, "Use no more than 10 keypad options."),
  invalidInput: z.enum(["replay_once", "operator", "hangup"]), fallbackNumber: z.string(), businessHours: z.string(),
});

export const callerLookupSchema = z.object({ phone: requiredText("Enter a caller phone number.").min(7, "Enter a valid phone number.").max(20, "Enter a valid phone number.").regex(/^\+?[0-9 ()-]+$/, "Enter a valid phone number.") });
