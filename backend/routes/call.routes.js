import { Router } from "express";
import requireAuth from "../middleware/requireAuth.js";
import requirePermission from "../middleware/requirePermission.js";
import { dashboard, listCalls, lookupCaller, createFollowUp, listFollowUps, setFollowUpStatus } from "../controllers/call.controller.js";

const router = Router();
router.use(requireAuth);
router.get("/dashboard", requirePermission("calls.view"), dashboard);
router.get("/logs", requirePermission("calls.view"), listCalls);
router.get("/lookup", requirePermission("calls.lookup"), lookupCaller);
router.get("/follow-ups", requirePermission("follow-ups.view"), listFollowUps);
router.post("/follow-ups", requirePermission("follow-ups.create"), createFollowUp);
router.patch("/follow-ups/:id", requirePermission("follow-ups.change-status"), setFollowUpStatus);
export default router;
