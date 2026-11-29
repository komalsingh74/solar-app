import { Router } from "express";
import { createPayment, listPaymentAccounts, paymentOptions, savePaymentPlan } from "../controllers/payment.controller.js";
import requireAuth from "../middleware/requireAuth.js";
import requirePermission from "../middleware/requirePermission.js";

const router = Router();
router.use(requireAuth);
router.get("/options", requirePermission("payments.view"), paymentOptions);
router.get("/accounts", requirePermission("payments.view"), listPaymentAccounts);
router.put("/accounts/:projectId/plan", requirePermission("payments.manage-plans"), savePaymentPlan);
router.post("/", requirePermission("payments.create"), createPayment);
export default router;
