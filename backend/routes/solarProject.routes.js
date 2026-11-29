import { Router } from "express";
import { createSolarProject, deleteSolarProject, listSolarProjects, solarProjectOptions, updateSolarProject } from "../controllers/solarProject.controller.js";
import requireAuth from "../middleware/requireAuth.js";
import requirePermission from "../middleware/requirePermission.js";

const router = Router();
router.use(requireAuth);
router.get("/options", requirePermission("solar-projects.view"), solarProjectOptions);
router.route("/")
  .get(requirePermission("solar-projects.view"), listSolarProjects)
  .post(requirePermission("solar-projects.create"), createSolarProject);
router.route("/:id")
  .patch(requirePermission("solar-projects.edit"), updateSolarProject)
  .delete(requirePermission("solar-projects.delete"), deleteSolarProject);
export default router;
