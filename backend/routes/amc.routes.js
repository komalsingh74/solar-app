import { Router } from "express";
import { amcOptions, createAmcContract, deleteAmcContract, listAmcContracts, logAmcVisit, renewAmcContract, updateAmcContract } from "../controllers/amc.controller.js";
import requireAuth from "../middleware/requireAuth.js";
import requirePermission from "../middleware/requirePermission.js";

const router = Router();
router.use(requireAuth);
router.get("/options", requirePermission("amcs.view"), amcOptions);
router.route("/")
  .get(requirePermission("amcs.view"), listAmcContracts)
  .post(requirePermission("amcs.create"), createAmcContract);
router.post("/:id/visits", requirePermission("amcs.log-visit"), logAmcVisit);
router.post("/:id/renew", requirePermission("amcs.renew"), renewAmcContract);
router.route("/:id")
  .patch(requirePermission("amcs.edit"), updateAmcContract)
  .delete(requirePermission("amcs.delete"), deleteAmcContract);
export default router;
