import { Router } from "express";
import {
  assignEmployeeUserRole,
  createEmployee,
  deactivateEmployee,
  employeeOptions,
  listEmployees,
  updateEmployee,
} from "../controllers/employee.controller.js";
import requireAuth from "../middleware/requireAuth.js";
import requirePermission from "../middleware/requirePermission.js";

const router = Router();
router.use(requireAuth);
router.get("/options", requirePermission("employees.view"), employeeOptions);
router.route("/")
  .get(requirePermission("employees.view"), listEmployees)
  .post(requirePermission("employees.create"), createEmployee);
router.patch(
  "/:employeeId/user-role",
  requirePermission("users.assign-role"),
  assignEmployeeUserRole
);
router.route("/:id")
  .patch(requirePermission("employees.edit"), updateEmployee)
  .delete(requirePermission("employees.deactivate"), deactivateEmployee);

export default router;
