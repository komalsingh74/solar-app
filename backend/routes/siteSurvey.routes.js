import { Router } from "express";
import { createSiteSurvey, deleteSiteSurvey, listSiteSurveys, surveyOptions, updateSiteSurvey } from "../controllers/siteSurvey.controller.js";
import requireAuth from "../middleware/requireAuth.js";
import requirePermission from "../middleware/requirePermission.js";

const router = Router();
router.use(requireAuth);
router.get("/options", requirePermission("site-surveys.view"), surveyOptions);
router.route("/")
  .get(requirePermission("site-surveys.view"), listSiteSurveys)
  .post(requirePermission("site-surveys.create"), createSiteSurvey);
router.route("/:id")
  .patch(requirePermission("site-surveys.edit"), updateSiteSurvey)
  .delete(requirePermission("site-surveys.delete"), deleteSiteSurvey);
export default router;
