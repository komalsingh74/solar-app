import express from "express";
import { currentUser, login, register } from "../controllers/userController.js";
import {
  acceptInvitation,
  createInvitation,
  listUsers,
  resendInvitation,
  updateUser,
  updateUserRole,
  updateUserStatus,
} from "../controllers/userAdmin.controller.js";
import requireAuth from "../middleware/requireAuth.js";
import requirePermission from "../middleware/requirePermission.js";
import requireAnyPermission from "../middleware/requireAnyPermission.js";

const userRoutes = express.Router();

userRoutes.post("/register", register);
userRoutes.post("/login", login);
userRoutes.post("/invitations/accept", acceptInvitation);
userRoutes.get("/me", requireAuth, currentUser);
userRoutes.get("/", requireAuth, requireAnyPermission("users.view", "roles.view"), listUsers);
userRoutes.post("/invitations", requireAuth, requireAnyPermission("users.create", "users.assign-role"), createInvitation);
userRoutes.post("/:id/resend-invitation", requireAuth, requireAnyPermission("users.create", "users.assign-role"), resendInvitation);
userRoutes.patch("/:id/role", requireAuth, requirePermission("users.assign-role"), updateUserRole);
userRoutes.patch("/:id/status", requireAuth, requireAnyPermission("users.change-status", "users.assign-role"), updateUserStatus);
userRoutes.patch("/:id", requireAuth, requireAnyPermission("users.edit", "users.assign-role"), updateUser);

export default userRoutes;
