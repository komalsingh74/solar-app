import mongoose from "mongoose";
import AppError from "../utils/AppError.js";
import asyncHandler from "../utils/asyncHandler.js";
import { verifyAuthToken } from "../utils/authToken.js";
import User from "../models/userSchema.js";
import Role from "../models/roleSchema.js";

const requireAuth = asyncHandler(async (req, res, next) => {
  const [scheme, token, ...extra] = (req.get("authorization") || "").split(" ");
  if (scheme !== "Bearer" || !token || extra.length) {
    throw new AppError("Authentication required", 401, "AUTH_REQUIRED");
  }

  const claims = verifyAuthToken(token);
  if (typeof claims.sub !== "string" || !mongoose.isValidObjectId(claims.sub)) {
    throw new AppError("Invalid or expired authentication token", 401, "AUTH_INVALID");
  }

  const user = await User.findById(claims.sub)
    .select("status roleId")
    .lean();

  if (!user || user.status !== "Active") {
    throw new AppError("User account is unavailable", 401, "AUTH_INVALID");
  }

  let role = null;
  if (user.roleId) {
    if (!mongoose.isValidObjectId(user.roleId)) {
      throw new AppError("Assigned role is unavailable", 403, "ROLE_INACTIVE");
    }

    role = await Role.findById(user.roleId)
      .select("slug permissions status isSystem")
      .lean();

    if (!role || role.status !== "Active") {
      throw new AppError("Assigned role is unavailable", 403, "ROLE_INACTIVE");
    }
  }

  const permissions = Array.isArray(role?.permissions)
    ? role.permissions.filter((permission) => typeof permission === "string")
    : [];

  req.auth = {
    userId: String(user._id),
    roleId: role ? String(user.roleId) : null,
    role: role?.slug ?? null,
    permissions,
    authorizationVerified: true,
    isSuperAdmin: Boolean(
      role?.slug === "super-admin" &&
      role.isSystem === true
    ),
  };

  return next();
});

export default requireAuth;
