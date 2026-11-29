import asyncHandler from "../utils/asyncHandler.js";
import AppError from "../utils/AppError.js";

export function assertPermission(req, permission) {
  if (!req.auth?.userId || req.auth.authorizationVerified !== true) {
    throw new AppError("Authentication required", 401, "AUTH_REQUIRED");
  }

  if (req.auth.isSuperAdmin) return;

  if (
    !Array.isArray(req.auth.permissions) ||
    !req.auth.permissions.includes(permission)
  ) {
    throw new AppError(
      "You do not have permission to perform this action",
      403,
      "PERMISSION_DENIED"
    );
  }
}

export default function requirePermission(permission) {
  return asyncHandler(async (req, res, next) => {
    assertPermission(req, permission);
    return next();
  });
}