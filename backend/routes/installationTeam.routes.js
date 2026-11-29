import { Router } from "express";
import { createInstallationTeam, deleteInstallationTeam, installationTeamOptions, listInstallationTeams, updateInstallationTeam } from "../controllers/installationTeam.controller.js";
import requireAuth from "../middleware/requireAuth.js";
import requirePermission from "../middleware/requirePermission.js";

const router = Router();
router.use(requireAuth);
router.get("/options", requirePermission("installation-teams.view"), installationTeamOptions);
router.route("/")
  .get(requirePermission("installation-teams.view"), listInstallationTeams)
  .post(requirePermission("installation-teams.create"), createInstallationTeam);
router.route("/:id")
  .patch(requirePermission("installation-teams.edit"), updateInstallationTeam)
  .delete(requirePermission("installation-teams.delete"), deleteInstallationTeam);
export default router;
