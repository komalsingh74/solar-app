import { Router } from "express";
import {
  createRole,
  getRole,
  listRoles,
  updateRole,
  updateRolePermissions,
  updateRoleStatus,
} from "../controllers/role.controller.js";
import requireAuth from "../middleware/requireAuth.js";
import requirePermission from "../middleware/requirePermission.js";

const router = Router();
router.use(requireAuth);
router.get("/", requirePermission("roles.view"), listRoles);
router.get("/:id", requirePermission("roles.view"), getRole);
router.post("/", requirePermission("roles.create"), createRole);
router.patch("/:id", requirePermission("roles.edit"), updateRole);
router.put("/:id/permissions", requirePermission("roles.manage-permissions"), updateRolePermissions);
router.patch("/:id/status", requirePermission("roles.change-status"), updateRoleStatus);

export default router;
