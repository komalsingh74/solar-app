import { Router } from "express";
import { createSubsidyApplication, deleteSubsidyApplication, listSubsidyApplications, subsidyOptions, updateSubsidyApplication } from "../controllers/subsidy.controller.js";
import requireAuth from "../middleware/requireAuth.js";
import requirePermission from "../middleware/requirePermission.js";

const router = Router();
router.use(requireAuth);
router.get("/options", requirePermission("subsidy-applications.view"), subsidyOptions);
router.route("/")
  .get(requirePermission("subsidy-applications.view"), listSubsidyApplications)
  .post(requirePermission("subsidy-applications.create"), createSubsidyApplication);
router.route("/:id")
  .patch(requirePermission("subsidy-applications.edit"), updateSubsidyApplication)
  .delete(requirePermission("subsidy-applications.delete"), deleteSubsidyApplication);
export default router;
