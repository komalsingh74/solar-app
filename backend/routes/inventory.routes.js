import { Router } from "express";
import { createInventoryMovement, inventoryOptions, listInventoryMovements, listStock } from "../controllers/inventory.controller.js";
import requireAuth from "../middleware/requireAuth.js";
import requirePermission from "../middleware/requirePermission.js";

const router = Router();
router.use(requireAuth);
router.get("/options", requirePermission("stock-movements.view"), inventoryOptions);
router.get("/stock", requirePermission("stock-balances.view"), listStock);
router.route("/movements")
  .get(requirePermission("stock-movements.view"), listInventoryMovements)
  .post(requirePermission("stock-movements.create"), createInventoryMovement);
export default router;
