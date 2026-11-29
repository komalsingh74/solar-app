import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { test } from "node:test";
import Role from "../models/roleSchema.js";
import User from "../models/userSchema.js";
import requireAuth from "../middleware/requireAuth.js";

const secret = "phase-two-a-test-secret-that-is-long-enough";

const runAuth = (userId, tokenRole) => {
  const token = jwt.sign(
    { role: tokenRole },
    secret,
    { algorithm: "HS256", subject: String(userId), expiresIn: "1m" }
  );
  const req = { get: () => `Bearer ${token}` };

  return new Promise((resolve) => {
    requireAuth(req, {}, (error) => resolve({ error, auth: req.auth }));
  });
};

test("requireAuth derives role and permissions from the active database Role", async () => {
  const originalSecret = process.env.JWT_SECRET;
  const originalUserFindById = User.findById;
  const originalRoleFindById = Role.findById;
  const userId = new mongoose.Types.ObjectId();
  const roleId = new mongoose.Types.ObjectId();
  let user = { _id: userId, status: "Active", roleId };
  let role = {
    _id: roleId,
    slug: "employee",
    status: "Active",
    isSystem: false,
    permissions: ["customers.view"],
  };

  process.env.JWT_SECRET = secret;
  User.findById = () => ({
    select: () => ({ lean: async () => user }),
  });
  Role.findById = () => ({
    select: () => ({ lean: async () => role }),
  });

  try {
    const result = await runAuth(userId, "SuperAdmin");
    assert.equal(result.error, undefined);
    assert.deepEqual(result.auth, {
      userId: String(userId),
      roleId: String(roleId),
      role: "employee",
      permissions: ["customers.view"],
      authorizationVerified: true,
      isSuperAdmin: false,
    });

    role = {
      ...role,
      slug: "super-admin",
      permissions: [],
    };
    const unprotectedSuperAdminSlug = await runAuth(userId, "Employee");
    assert.equal(unprotectedSuperAdminSlug.error, undefined);
    assert.equal(unprotectedSuperAdminSlug.auth.isSuperAdmin, false);

    role.isSystem = true;
    const superAdmin = await runAuth(userId, "Employee");
    assert.equal(superAdmin.error, undefined);
    assert.equal(superAdmin.auth.role, "super-admin");
    assert.equal(superAdmin.auth.isSuperAdmin, true);

    role = { ...role, status: "Inactive" };
    const inactiveRole = await runAuth(userId, "SuperAdmin");
    assert.equal(inactiveRole.error.code, "ROLE_INACTIVE");

    user = { ...user, status: "Inactive" };
    const inactiveUser = await runAuth(userId, "SuperAdmin");
    assert.equal(inactiveUser.error.code, "AUTH_INVALID");

    user = { _id: userId, status: "Active", roleId: null };
    const unassignedUser = await runAuth(userId, "SuperAdmin");
    assert.equal(unassignedUser.error, undefined);
    assert.equal(unassignedUser.auth.roleId, null);
    assert.equal(unassignedUser.auth.role, null);
    assert.deepEqual(unassignedUser.auth.permissions, []);
    assert.equal(unassignedUser.auth.authorizationVerified, true);
    assert.equal(unassignedUser.auth.isSuperAdmin, false);
  } finally {
    User.findById = originalUserFindById;
    Role.findById = originalRoleFindById;
    if (originalSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalSecret;
  }
});
