import { Router } from "express";
import { createLead, deleteLead, leadOptions, listLeads, updateLead } from "../controllers/lead.controller.js";
import requireAuth from "../middleware/requireAuth.js";
import requirePermission from "../middleware/requirePermission.js";

const router = Router();
router.use(requireAuth);
router.get("/options", requirePermission("leads.view"), leadOptions);
router.route("/")
  .get(requirePermission("leads.view"), listLeads)
  .post(requirePermission("leads.create"), createLead);
router.route("/:id")
  .patch(requirePermission("leads.edit"), updateLead)
  .delete(requirePermission("leads.delete"), deleteLead);
export default router;
