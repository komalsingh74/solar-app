import { Router } from "express";
import { advancePurchaseOrder, createPurchaseOrder, deletePurchaseOrder, listPurchaseOrders, purchaseOrderOptions, updatePurchaseOrder } from "../controllers/purchaseOrder.controller.js";
import requireAuth from "../middleware/requireAuth.js";
import requirePermission from "../middleware/requirePermission.js";

const router = Router();
router.use(requireAuth);
router.get("/options", requirePermission("purchase-orders.view"), purchaseOrderOptions);
router.route("/")
  .get(requirePermission("purchase-orders.view"), listPurchaseOrders)
  .post(requirePermission("purchase-orders.create"), createPurchaseOrder);
router.post("/:id/advance", requirePermission("purchase-orders.advance"), advancePurchaseOrder);
router.route("/:id")
  .patch(requirePermission("purchase-orders.edit"), updatePurchaseOrder)
  .delete(requirePermission("purchase-orders.delete"), deletePurchaseOrder);
export default router;
