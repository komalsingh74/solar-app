import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcrypt";
import mongoose from "mongoose";
import User from "../models/userSchema.js";
import Role from "../models/roleSchema.js";
import Employee from "../models/hrms/Employee.js";
import AppError from "../utils/AppError.js";
import asyncHandler from "../utils/asyncHandler.js";

const hashToken = (token) => createHash("sha256").update(token).digest("hex");
const validId = (id) => mongoose.isValidObjectId(id);
const inviteLifetimeMs = 7 * 24 * 60 * 60 * 1000;
const fields = "_id name email phone role roleId employeeId status lastLoginAt invitedAt createdAt";
const safeUser = (user) => ({
  id: String(user._id), name: user.name, email: user.email, phone: user.phone || "",
  roleId: user.roleId ? String(user.roleId._id ?? user.roleId) : "",
  role: user.roleId && typeof user.roleId === "object" ? { id: String(user.roleId._id), name: user.roleId.name, slug: user.roleId.slug } : null,
  employeeId: user.employeeId ? String(user.employeeId._id ?? user.employeeId) : "",
  status: user.status, lastLoginAt: user.lastLoginAt ?? null, invitedAt: user.invitedAt ?? null,
});
const assertObjectBody = (body) => {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new AppError("A JSON object is required", 400, "INVALID_BODY");
};
const assertValidRole = async (roleId, session) => {
  if (typeof roleId !== "string" || !validId(roleId)) throw new AppError("Choose a valid Role", 400, "INVALID_ROLE_ID");
  const query = Role.findById(roleId).select("slug status isSystem");
  if (session) query.session(session);
  const role = await query.lean();
  if (!role) throw new AppError("Role not found", 404, "ROLE_NOT_FOUND");
  if (role.status !== "Active") throw new AppError("Choose an active Role", 409, "ROLE_INACTIVE");
  if (role.isSystem || role.slug === "super-admin") throw new AppError("System Roles cannot be assigned", 403, "SYSTEM_ROLE_IMMUTABLE");
  return role;
};
const newInviteToken = () => randomBytes(32).toString("base64url");
const sendInvite = (res, user, token, status = 200) => res.status(status).json({
  success: true,
  data: { user: safeUser(user), inviteToken: token, inviteExpiresAt: user.inviteExpiresAt },
});

export const listUsers = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
  const filter = {};
  if (["Active", "Inactive", "Suspended", "Invited"].includes(req.query.status)) filter.status = req.query.status;
  if (typeof req.query.roleId === "string" && req.query.roleId && req.query.roleId !== "all") {
    if (!validId(req.query.roleId)) throw new AppError("Invalid Role filter", 400, "INVALID_ROLE_ID");
    filter.roleId = req.query.roleId;
  }
  if (typeof req.query.q === "string" && req.query.q.trim()) {
    const escaped = req.query.q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const expression = new RegExp(escaped, "i");
    filter.$or = [{ name: expression }, { email: expression }, { phone: expression }];
  }
  const [users, total] = await Promise.all([
    User.find(filter).select(fields).populate("roleId", "name slug").sort({ name: 1, _id: 1 }).skip((page - 1) * limit).limit(limit).lean(),
    User.countDocuments(filter),
  ]);
  res.json({ success: true, data: { users: users.map(safeUser), pagination: { page, limit, total, pages: Math.ceil(total / limit) } } });
});

export const createInvitation = asyncHandler(async (req, res) => {
  assertObjectBody(req.body);
  const { name, email, phone = "", roleId } = req.body;
  if (typeof name !== "string" || name.trim().length < 2) throw new AppError("Enter the user's full name", 400, "INVALID_NAME");
  if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) throw new AppError("Enter a valid email address", 400, "INVALID_EMAIL");
  if (typeof phone !== "string") throw new AppError("Phone must be a string", 400, "INVALID_PHONE");
  const normalizedEmail = email.trim().toLowerCase();
  if (await User.exists({ email: normalizedEmail })) throw new AppError("An account with this email already exists", 409, "EMAIL_ALREADY_EXISTS");
  const matchingEmployees = await Employee.find({ email: normalizedEmail, status: "Active" }).select("_id").limit(2).lean();
  const token = newInviteToken();
  const now = new Date();
  let session;
  let user;
  try {
    session = await mongoose.startSession();
    await session.withTransaction(async () => {
      const role = await assertValidRole(roleId, session);
      const coordination = await Role.updateOne({ _id: role._id, status: "Active" }, { $inc: { assignmentVersion: 1 } }, { session, runValidators: true });
      if (coordination.matchedCount !== 1) throw new AppError("Role changed while creating the invitation", 409, "ROLE_ASSIGNMENT_CHANGED");
      [user] = await User.create([{
        name: name.trim(), email: normalizedEmail, phone: phone.trim(), password: randomBytes(48).toString("base64url"),
        role: "Employee", roleId: role._id, employeeId: matchingEmployees.length === 1 ? matchingEmployees[0]._id : null,
        status: "Invited", invitedAt: now, inviteTokenHash: hashToken(token), inviteExpiresAt: new Date(now.getTime() + inviteLifetimeMs),
        createdBy: req.auth.userId,
      }], { session });
    });
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error?.code === 11000) throw new AppError("An account with this email already exists", 409, "EMAIL_ALREADY_EXISTS");
    throw new AppError("Invitation could not be created transactionally", 503, "INVITATION_CREATE_FAILED");
  } finally {
    await session?.endSession();
  }
  await user.populate("roleId", "name slug");
  sendInvite(res, user, token, 201);
});

export const updateUser = asyncHandler(async (req, res) => {
  if (!validId(req.params.id)) throw new AppError("Invalid User ID", 400, "INVALID_ID");
  assertObjectBody(req.body);
  const unknown = Object.keys(req.body).filter((key) => !["name", "phone"].includes(key));
  if (unknown.length) throw new AppError(`Unsupported field: ${unknown[0]}`, 400, "UNKNOWN_FIELD");
  const user = await User.findById(req.params.id);
  if (!user) throw new AppError("User not found", 404, "USER_NOT_FOUND");
  if (Object.hasOwn(req.body, "name")) {
    if (typeof req.body.name !== "string" || req.body.name.trim().length < 2) throw new AppError("Enter the user's full name", 400, "INVALID_NAME");
    user.name = req.body.name.trim();
  }
  if (Object.hasOwn(req.body, "phone")) {
    if (typeof req.body.phone !== "string") throw new AppError("Phone must be a string", 400, "INVALID_PHONE");
    user.phone = req.body.phone.trim();
  }
  user.updatedBy = req.auth.userId;
  await user.save();
  await user.populate("roleId", "name slug");
  res.json({ success: true, data: { user: safeUser(user) } });
});

export const updateUserRole = asyncHandler(async (req, res) => {
  if (!validId(req.params.id)) throw new AppError("Invalid User ID", 400, "INVALID_ID");
  assertObjectBody(req.body);
  if (Object.keys(req.body).length !== 1 || !Object.hasOwn(req.body, "roleId")) throw new AppError("Only roleId is accepted", 400, "UNKNOWN_FIELD");
  if (String(req.auth.userId) === req.params.id) throw new AppError("You cannot change your own Role", 403, "SELF_ROLE_CHANGE_FORBIDDEN");
  let session;
  try {
    session = await mongoose.startSession();
    await session.withTransaction(async () => {
      const user = await User.findById(req.params.id).session(session);
      if (!user) throw new AppError("User not found", 404, "USER_NOT_FOUND");
      const currentRoleId = user.roleId ? String(user.roleId) : "";
      if (currentRoleId === req.body.roleId) return;
      if (currentRoleId) {
        const currentRole = await Role.findById(currentRoleId).select("slug isSystem").session(session).lean();
        if (currentRole?.isSystem || currentRole?.slug === "super-admin") throw new AppError("System administrator accounts cannot be reassigned", 403, "SYSTEM_USER_IMMUTABLE");
      }
      const targetRole = await assertValidRole(req.body.roleId, session);
      const coordination = await Role.updateOne({ _id: targetRole._id, status: "Active" }, { $inc: { assignmentVersion: 1 } }, { session, runValidators: true });
      if (coordination.matchedCount !== 1) throw new AppError("Role changed while assigning it", 409, "ROLE_ASSIGNMENT_CHANGED");
      user.roleId = targetRole._id;
      user.updatedBy = req.auth.userId;
      await user.save({ session });
    });
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError("Role assignment could not be completed transactionally", 503, "ROLE_ASSIGNMENT_TRANSACTION_FAILED");
  } finally {
    await session?.endSession();
  }
  const user = await User.findById(req.params.id).select(fields).populate("roleId", "name slug").lean();
  res.json({ success: true, data: { user: safeUser(user) } });
});

export const updateUserStatus = asyncHandler(async (req, res) => {
  if (!validId(req.params.id)) throw new AppError("Invalid User ID", 400, "INVALID_ID");
  assertObjectBody(req.body);
  if (Object.keys(req.body).length !== 1 || !["Active", "Inactive"].includes(req.body.status)) throw new AppError("Status must be Active or Inactive", 400, "INVALID_STATUS");
  if (String(req.auth.userId) === req.params.id) throw new AppError("You cannot deactivate your own account", 403, "SELF_DEACTIVATION_FORBIDDEN");
  const user = await User.findById(req.params.id).populate("roleId", "isSystem slug");
  if (!user) throw new AppError("User not found", 404, "USER_NOT_FOUND");
  if (user.roleId?.isSystem || user.roleId?.slug === "super-admin") throw new AppError("System administrator accounts cannot be changed here", 403, "SYSTEM_USER_IMMUTABLE");
  if (user.status === "Invited") throw new AppError("An invited User must accept the invitation before activation", 409, "INVITE_NOT_ACCEPTED");
  if (req.body.status === "Inactive" && user.status === "Active" && user.roleId?.slug === "admin") {
    let session;
    try {
      session = await mongoose.startSession();
      await session.withTransaction(async () => {
        const coordination = await Role.updateOne({ _id: user.roleId._id, status: "Active", slug: "admin" }, { $inc: { assignmentVersion: 1 } }, { session, runValidators: true });
        if (coordination.matchedCount !== 1) throw new AppError("Admin Role changed during this request", 409, "ROLE_ASSIGNMENT_CHANGED");
        const otherActiveAdmins = await User.countDocuments({ roleId: user.roleId._id, status: "Active", _id: { $ne: user._id } }).session(session);
        if (otherActiveAdmins === 0) throw new AppError("The last active Admin cannot be deactivated", 409, "LAST_ACTIVE_ADMIN");
        const result = await User.updateOne({ _id: user._id, status: "Active", roleId: user.roleId._id }, { $set: { status: "Inactive", updatedBy: req.auth.userId } }, { session, runValidators: true });
        if (result.matchedCount !== 1) throw new AppError("User status changed while processing this request", 409, "USER_STATUS_CHANGED");
      });
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError("User status could not be changed transactionally", 503, "USER_STATUS_UPDATE_FAILED");
    } finally { await session?.endSession(); }
    const updated = await User.findById(user._id).select(fields).populate("roleId", "name slug").lean();
    return res.json({ success: true, data: { user: safeUser(updated) } });
  }
  user.status = req.body.status;
  user.updatedBy = req.auth.userId;
  await user.save();
  res.json({ success: true, data: { user: safeUser(user) } });
});

export const resendInvitation = asyncHandler(async (req, res) => {
  if (!validId(req.params.id)) throw new AppError("Invalid User ID", 400, "INVALID_ID");
  const user = await User.findById(req.params.id);
  if (!user) throw new AppError("User not found", 404, "USER_NOT_FOUND");
  if (user.status !== "Invited") throw new AppError("Only pending invitations can be resent", 409, "INVITE_NOT_PENDING");
  const token = newInviteToken();
  const now = new Date();
  user.inviteTokenHash = hashToken(token);
  user.inviteExpiresAt = new Date(now.getTime() + inviteLifetimeMs);
  user.invitedAt = now;
  user.updatedBy = req.auth.userId;
  await user.save();
  await user.populate("roleId", "name slug");
  sendInvite(res, user, token);
});

export const acceptInvitation = asyncHandler(async (req, res) => {
  assertObjectBody(req.body);
  const { token, password } = req.body;
  if (typeof token !== "string" || !token || typeof password !== "string" || password.length < 8) throw new AppError("A valid invitation and a password of at least 8 characters are required", 400, "INVALID_INVITATION_INPUT");
  const invitationFilter = { inviteTokenHash: hashToken(token), status: "Invited", inviteExpiresAt: { $gt: new Date() } };
  if (!await User.exists(invitationFilter)) throw new AppError("This invitation is invalid or expired. Ask your administrator to resend it.", 400, "INVITATION_EXPIRED");
  const passwordHash = await bcrypt.hash(password, 12);
  const result = await User.updateOne(
    invitationFilter,
    { $set: { password: passwordHash, status: "Active", inviteTokenHash: null, inviteExpiresAt: null, permissions: [] } },
    { runValidators: true },
  );
  if (result.modifiedCount !== 1) throw new AppError("This invitation is invalid or expired. Ask your administrator to resend it.", 400, "INVITATION_EXPIRED");
  res.json({ success: true, message: "Invitation accepted. You can now sign in." });
});
