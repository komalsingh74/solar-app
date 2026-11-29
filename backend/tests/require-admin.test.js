import assert from "node:assert/strict";
import { test } from "node:test";
import requireAdmin from "../middleware/requireAdmin.js";

const check = (auth) => new Promise((resolve) => {
  requireAdmin({ auth }, {}, resolve);
});

test("requireAdmin remains compatible but requires an explicit role-management permission", async () => {
  assert.equal(await check({
    userId: "admin",
    roleId: "admin-role",
    role: "admin",
    permissions: ["roles.manage-permissions"],
    authorizationVerified: true,
    isSuperAdmin: false,
  }), undefined);

  const denied = await check({
    userId: "admin",
    roleId: "admin-role",
    role: "admin",
    permissions: [],
    authorizationVerified: true,
    isSuperAdmin: false,
  });
  assert.equal(denied.statusCode, 403);
  assert.equal(denied.code, "PERMISSION_DENIED");
});
