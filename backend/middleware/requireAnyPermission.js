import asyncHandler from "../utils/asyncHandler.js";
import AppError from "../utils/AppError.js";

export default function requireAnyPermission(...permissions) {
  return asyncHandler(async (req, res, next) => {
    if (!req.auth?.userId || req.auth.authorizationVerified !== true) {
      throw new AppError("Authentication required", 401, "AUTH_REQUIRED");
    }
    if (req.auth.isSuperAdmin || permissions.some((permission) => req.auth.permissions?.includes(permission))) return next();
    throw new AppError("You do not have permission to perform this action", 403, "PERMISSION_DENIED");
  });
}
