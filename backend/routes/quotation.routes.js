import { Router } from "express";
import {
  createQuotation,
  deleteQuotation,
  listQuotations,
  updateQuotation,
} from "../controllers/quotation.controller.js";
import requireAuth from "../middleware/requireAuth.js";
import requirePermission from "../middleware/requirePermission.js";

const router = Router();
router.use(requireAuth);
router.route("/")
  .get(requirePermission("quotations.view"), listQuotations)
  .post(requirePermission("quotations.create"), createQuotation);
router.route("/:id")
  .patch(requirePermission("quotations.edit"), updateQuotation)
  .delete(requirePermission("quotations.delete"), deleteQuotation);
export default router;
