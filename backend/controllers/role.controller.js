import mongoose from "mongoose";
import Role from "../models/roleSchema.js";
import User from "../models/userSchema.js";
import { PERMISSIONS, validatePermissions } from "../constants/permissions.js";
import { deactivateRole } from "../services/roleAssignment.service.js";
import AppError from "../utils/AppError.js";
import asyncHandler from "../utils/asyncHandler.js";

const roleFields = "_id name slug description permissions isSystem status createdAt updatedAt";
const sortFields = new Set(["name", "slug", "status", "createdAt", "updatedAt"]);
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const validId = (id) => {
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError("Invalid Role ID", 400, "INVALID_ID");
  }
};

const assertObjectBody = (body) => {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new AppError("A JSON object is required", 400, "INVALID_BODY");
  }
};

const assertAllowedFields = (body, allowed) => {
  const unknown = Object.keys(body).filter((key) => !allowed.includes(key));
  if (unknown.length) {
    throw new AppError(`Unsupported field: ${unknown[0]}`, 400, "UNKNOWN_FIELD");
  }
};

const parseName = (value) => {
  if (typeof value !== "string" || !value.trim()) {
    throw new AppError("Role name is required", 400, "ROLE_NAME_REQUIRED");
  }
  const name = value.trim();
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (!slugPattern.test(slug)) {
    throw new AppError("Role name cannot produce a valid slug", 400, "INVALID_ROLE_NAME");
  }
  return name;
};

const parseDescription = (value) => {
  if (value === undefined) return undefined;
  if (typeof value !== "string") {
    throw new AppError("Description must be a string", 400, "INVALID_DESCRIPTION");
  }
  return value.trim();
};

const isProtectedRole = (role) => role.isSystem === true || role.slug === "super-admin";

const loadRole = async (id) => {
  validId(id);
  const role = await Role.findById(id).select(roleFields);
  if (!role) throw new AppError("Role not found", 404, "ROLE_NOT_FOUND");
  return role;
};

const assignedCounts = async (roles) => {
  if (roles.length === 0) return new Map();
  const ids = roles.map((role) => role._id);
  const counts = await User.aggregate([
    { $match: { roleId: { $in: ids } } },
    { $group: { _id: "$roleId", count: { $sum: 1 } } },
  ]);
  return new Map(counts.map((entry) => [String(entry._id), entry.count]));
};

const safeRole = (role, userCount = 0) => ({
  _id: String(role._id),
  name: role.name,
  slug: role.slug,
  description: role.description,
  permissions: role.permissions,
  isSystem: role.isSystem === true,
  status: role.status,
  createdAt: role.createdAt,
  updatedAt: role.updatedAt,
  assignedUserCount: userCount,
});

const duplicateConflict = (error) => {
  if (error?.code === 11000) {
    throw new AppError("A Role with this name or generated slug already exists", 409, "DUPLICATE_ROLE");
  }
  throw error;
};

export const listRoles = asyncHandler(async (req, res) => {
  const pageRaw = req.query.page ?? "1";
  const limitRaw = req.query.limit ?? "20";
  if (!/^\d+$/.test(String(pageRaw)) || Number(pageRaw) < 1) {
    throw new AppError("Page must be a positive integer", 400, "INVALID_PAGINATION");
  }
  if (!/^\d+$/.test(String(limitRaw)) || Number(limitRaw) < 1 || Number(limitRaw) > 100) {
    throw new AppError("Limit must be between 1 and 100", 400, "INVALID_PAGINATION");
  }
  const page = Number(pageRaw);
  const limit = Number(limitRaw);
  const status = req.query.status ?? "All";
  if (!(["All", "Active", "Inactive"].includes(status))) {
    throw new AppError("Status must be Active, Inactive, or All", 400, "INVALID_STATUS_FILTER");
  }
  const sort = req.query.sort ?? "name";
  if (typeof sort !== "string" || !sortFields.has(sort)) {
    throw new AppError("Unsupported Role sort field", 400, "INVALID_SORT");
  }
  const direction = req.query.direction ?? "asc";
  if (direction !== "asc" && direction !== "desc") {
    throw new AppError("Sort direction must be asc or desc", 400, "INVALID_SORT");
  }
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  if (req.query.q !== undefined && typeof req.query.q !== "string") {
    throw new AppError("Search query must be a string", 400, "INVALID_SEARCH");
  }
  const filter = {};
  if (status !== "All") filter.status = status;
  if (q) {
    const expression = new RegExp(escapeRegex(q), "i");
    filter.$or = [{ name: expression }, { slug: expression }];
  }
  const sortSpec = { [sort]: direction === "asc" ? 1 : -1, _id: 1 };
  const [total, roles] = await Promise.all([
    Role.countDocuments(filter),
    Role.find(filter).select(roleFields).sort(sortSpec).skip((page - 1) * limit).limit(limit).lean(),
  ]);
  const counts = await assignedCounts(roles);
  res.json({
    success: true,
    data: {
      roles: roles.map((role) => safeRole(role, counts.get(String(role._id)) ?? 0)),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      permissionRegistry: PERMISSIONS,
    },
  });
});

export const getRole = asyncHandler(async (req, res) => {
  const role = await loadRole(req.params.id);
  const assignedUserCount = await User.countDocuments({ roleId: role._id });
  res.json({ success: true, data: { item: safeRole(role, assignedUserCount) } });
});

export const createRole = asyncHandler(async (req, res) => {
  assertObjectBody(req.body);
  assertAllowedFields(req.body, ["name", "description"]);
  const name = parseName(req.body.name);
  const description = parseDescription(req.body.description) ?? "";
  try {
    const role = await Role.create({
      name,
      description,
      isSystem: false,
      permissions: [],
      status: "Active",
    });
    res.status(201).json({ success: true, data: { item: safeRole(role, 0) } });
  } catch (error) {
    duplicateConflict(error);
  }
});

export const updateRole = asyncHandler(async (req, res) => {
  validId(req.params.id);
  assertObjectBody(req.body);
  assertAllowedFields(req.body, ["name", "description"]);
  if (!Object.keys(req.body).length) {
    throw new AppError("Provide a Role name or description to update", 400, "EMPTY_UPDATE");
  }
  const role = await loadRole(req.params.id);
  if (isProtectedRole(role)) {
    throw new AppError("System Roles cannot be changed", 403, "SYSTEM_ROLE_IMMUTABLE");
  }
  if (Object.hasOwn(req.body, "name")) role.name = parseName(req.body.name);
  if (Object.hasOwn(req.body, "description")) role.description = parseDescription(req.body.description);
  try {
    await role.save();
  } catch (error) {
    duplicateConflict(error);
  }
  const assignedUserCount = await User.countDocuments({ roleId: role._id });
  res.json({ success: true, data: { item: safeRole(role, assignedUserCount) } });
});

export const updateRolePermissions = asyncHandler(async (req, res) => {
  validId(req.params.id);
  assertObjectBody(req.body);
  assertAllowedFields(req.body, ["permissions"]);
  if (!Object.hasOwn(req.body, "permissions")) {
    throw new AppError("Permissions array is required", 400, "PERMISSIONS_REQUIRED");
  }
  const validation = validatePermissions(req.body.permissions);
  if (!validation.valid) {
    throw new AppError(
      validation.errors.map((error) => error.message).join(" "),
      400,
      "INVALID_PERMISSIONS"
    );
  }
  const role = await loadRole(req.params.id);
  if (isProtectedRole(role)) {
    throw new AppError("System Role permissions cannot be changed", 403, "SYSTEM_ROLE_IMMUTABLE");
  }
  role.permissions = req.body.permissions;
  await role.save();
  const assignedUserCount = await User.countDocuments({ roleId: role._id });
  res.json({ success: true, data: { item: safeRole(role, assignedUserCount) } });
});

export const updateRoleStatus = asyncHandler(async (req, res) => {
  validId(req.params.id);
  assertObjectBody(req.body);
  assertAllowedFields(req.body, ["status"]);
  if (!["Active", "Inactive"].includes(req.body.status)) {
    throw new AppError("Status must be Active or Inactive", 400, "INVALID_STATUS");
  }
  const role = await loadRole(req.params.id);
  if (isProtectedRole(role)) {
    throw new AppError("System Roles cannot be changed", 403, "SYSTEM_ROLE_IMMUTABLE");
  }
  if (req.body.status === role.status && req.body.status === "Active") {
    const assignedUserCount = await User.countDocuments({ roleId: role._id });
    return res.json({ success: true, data: { item: safeRole(role, assignedUserCount) } });
  }

  if (req.body.status === "Inactive") {
    await deactivateRole({ roleId: req.params.id });
  } else {
    const result = await Role.updateOne(
      {
        _id: role._id,
        status: "Inactive",
        isSystem: { $ne: true },
        slug: { $ne: "super-admin" },
      },
      { $set: { status: "Active" } },
      { runValidators: true, upsert: false }
    );
    if (result.matchedCount !== 1) {
      throw new AppError("Role changed while activation was in progress", 409, "ROLE_STATUS_CONFLICT");
    }
  }

  const updatedRole = await loadRole(req.params.id);
  const assignedUserCount = await User.countDocuments({ roleId: updatedRole._id });
  res.json({ success: true, data: { item: safeRole(updatedRole, assignedUserCount) } });
});
