import { Router } from "express";
import { createWarranty, deleteWarranty, listWarranties, updateWarranty, warrantyOptions } from "../controllers/warranty.controller.js";
import requireAuth from "../middleware/requireAuth.js";
import requirePermission from "../middleware/requirePermission.js";

const router = Router();
router.use(requireAuth);
router.get("/options", requirePermission("warranties.view"), warrantyOptions);
router.route("/")
  .get(requirePermission("warranties.view"), listWarranties)
  .post(requirePermission("warranties.create"), createWarranty);
router.route("/:id")
  .patch(requirePermission("warranties.edit"), updateWarranty)
  .delete(requirePermission("warranties.delete"), deleteWarranty);
export default router;
