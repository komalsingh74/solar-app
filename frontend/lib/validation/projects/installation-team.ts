import { z } from "zod";
import { requiredText } from "../common";

export const installationTeamSchema = z.object({
  name: requiredText("Team name is required."), lead: requiredText("Choose a team lead."), members: z.array(z.string()).min(1, "Select at least one active user."),
  vehicle: z.string(), skills: z.string(), status: z.enum(["Available", "On site", "On leave"]), projectId: z.string(), project: z.string(),
  kwMonth: z.coerce.number().finite().min(0, "Installed kW cannot be negative."), rate: z.coerce.number().finite().min(0, "Incentive rate cannot be negative."),
}).superRefine((value, ctx) => {
  if (!value.members.includes(value.lead)) ctx.addIssue({ code: "custom", path: ["lead"], message: "Choose a team lead from the selected members." });
  if (value.status === "On site" && !value.projectId) ctx.addIssue({ code: "custom", path: ["projectId"], message: "Assign a project to an on-site team." });
});
