import { Router } from "express";
import {
  createFollowUpTask,
  deleteFollowUpTask,
  followUpOptions,
  listFollowUpTasks,
  updateFollowUpTask,
} from "../controllers/followUp.controller.js";
import requireAuth from "../middleware/requireAuth.js";
import requirePermission from "../middleware/requirePermission.js";

const router = Router();
router.use(requireAuth);
router.get("/options", requirePermission("follow-ups.view"), followUpOptions);
router.route("/")
  .get(requirePermission("follow-ups.view"), listFollowUpTasks)
  .post(requirePermission("follow-ups.create"), createFollowUpTask);
router.route("/:id")
  .patch(requirePermission("follow-ups.edit"), updateFollowUpTask)
  .delete(requirePermission("follow-ups.delete"), deleteFollowUpTask);
export default router;
