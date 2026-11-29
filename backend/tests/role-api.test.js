import assert from "node:assert/strict";
import { test } from "node:test";
import mongoose from "mongoose";
import Role from "../models/roleSchema.js";
import User from "../models/userSchema.js";
import roleRoutes from "../routes/role.routes.js";
import {
  createRole,
  getRole,
  listRoles,
  updateRole,
  updateRolePermissions,
  updateRoleStatus,
} from "../controllers/role.controller.js";

const roleId = "64a000000000000000000003";
const userId = "64a000000000000000000004";

const makeRole = (overrides = {}) => ({
  _id: roleId,
  name: "Sales Executive",
  slug: "sales-executive",
  description: "Handles sales",
  permissions: ["leads.view"],
  isSystem: false,
  status: "Active",
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-01T00:00:00Z"),
  ...overrides,
});

const withModels = async (state, run, options = {}) => {
  const originals = {
    roleFind: Role.find,
    roleFindById: Role.findById,
    roleCreate: Role.create,
    roleUpdateOne: Role.updateOne,
    roleCount: Role.countDocuments,
    userCount: User.countDocuments,
    userAggregate: User.aggregate,
    startSession: mongoose.connection.startSession,
  };
  const calls = { roleFind: [], roleFindById: [], creates: [], saves: [], roleUpdates: [], userCounts: [], aggregates: [], transactions: [] };
  const query = (value) => ({
    select() { return this; },
    sort(spec) { calls.sort = spec; return this; },
    skip(value) { calls.skip = value; return this; },
    limit(value) { calls.limit = value; return this; },
    session(value) { calls.sessions.push(value); return this; },
    lean: async () => value,
    then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); },
  });
  calls.sessions = [];
  Role.findById = (id) => {
    calls.roleFindById.push(String(id));
    const record = state.roles.find((role) => String(role._id) === String(id));
    if (!record) return query(null);
    const doc = { ...record };
    doc.save = async () => {
      calls.saves.push({ id: String(doc._id), changes: { ...doc } });
      Object.assign(record, doc);
      return doc;
    };
    return query(doc);
  };
  Role.find = (filter) => {
    calls.roleFind.push(filter);
    let filtered = [...state.roles];
    if (filter.status) filtered = filtered.filter((role) => role.status === filter.status);
    if (filter.$or) {
      const regex = filter.$or[0].name;
      filtered = filtered.filter((role) => regex.test(role.name) || regex.test(role.slug));
    }
    const queryBuilder = query(null);
    queryBuilder.lean = async () => filtered;
    return queryBuilder;
  };
  Role.countDocuments = async (filter) => {
    if (filter.roleId) return state.users.filter((user) => String(user.roleId) === String(filter.roleId)).length;
    if (filter.status) return state.roles.filter((role) => role.status === filter.status).length;
    return state.roles.length;
  };
  User.countDocuments = async (filter, queryOptions) => {
    calls.userCounts.push({ filter, options: queryOptions });
    if (options.statusUpdate) return state.users.filter((user) => String(user.roleId) === String(filter.roleId)).length;
    return state.users.filter((user) => String(user.roleId) === String(filter.roleId)).length;
  };
  User.aggregate = async (pipeline) => {
    calls.aggregates.push(pipeline);
    const ids = pipeline[0].$match.roleId.$in.map(String);
    const grouped = new Map();
    state.users.forEach((user) => {
      const id = String(user.roleId);
      if (ids.includes(id)) grouped.set(id, (grouped.get(id) ?? 0) + 1);
    });
    return [...grouped.entries()].map(([_id, count]) => ({ _id, count }));
  };
  Role.create = async (data) => {
    calls.creates.push(data);
    if (options.createError) throw options.createError;
    const doc = new Role(data);
    await doc.validate();
    return doc;
  };
  Role.updateOne = async (filter, update, queryOptions) => {
    calls.roleUpdates.push({ filter, update, options: queryOptions });
    const record = state.roles.find((role) => (
      String(role._id) === String(filter._id)
      && role.status === filter.status
      && (filter.isSystem?.$ne !== true || role.isSystem !== true)
      && (filter.slug?.$ne !== "super-admin" || role.slug !== "super-admin")
    ));
    if (!record) return { matchedCount: 0 };
    Object.assign(record, update.$set ?? {});
    if (update.$inc?.assignmentVersion) record.assignmentVersion = (record.assignmentVersion ?? 0) + update.$inc.assignmentVersion;
    return { matchedCount: 1 };
  };
  mongoose.connection.startSession = async () => ({
    async withTransaction(callback) {
      calls.transactions.push("begin");
      await callback();
      calls.transactions.push("commit");
    },
    async endSession() { calls.transactions.push("end"); },
  });

  try {
    await run(calls);
  } finally {
    Role.find = originals.roleFind;
    Role.findById = originals.roleFindById;
    Role.create = originals.roleCreate;
    Role.updateOne = originals.roleUpdateOne;
    Role.countDocuments = originals.roleCount;
    User.countDocuments = originals.userCount;
    User.aggregate = originals.userAggregate;
    mongoose.connection.startSession = originals.startSession;
  }
};

const invoke = (handler, req) => new Promise((resolve) => {
  let statusCode = 200;
  handler(req, {
    status(code) { statusCode = code; return this; },
    json(body) { resolve({ statusCode, body }); return body; },
  }, (error) => resolve({ error }));
});

const assertError = (result, code, statusCode) => {
  assert.equal(result.error?.code, code);
  assert.equal(result.error?.statusCode, statusCode);
};

test("Role routes require authentication and their exact registered permissions", async () => {
  const expected = new Map([
    ["GET /", "roles.view"],
    ["GET /:id", "roles.view"],
    ["POST /", "roles.create"],
    ["PATCH /:id", "roles.edit"],
    ["PUT /:id/permissions", "roles.manage-permissions"],
    ["PATCH /:id/status", "roles.change-status"],
  ]);
  assert.ok(roleRoutes.stack.some((layer) => !layer.route));
  for (const layer of roleRoutes.stack.filter((item) => item.route)) {
    const route = layer.route;
    const method = Object.keys(route.methods).find((key) => route.methods[key]).toUpperCase();
    const key = `${method} ${route.path}`;
    assert.equal(route.stack.length, 2);
    const permissionGuard = route.stack[0].handle;
    const denied = await new Promise((resolve) => permissionGuard({
      auth: { userId: "u", authorizationVerified: true, isSuperAdmin: false, permissions: [] },
    }, {}, resolve));
    assert.equal(denied?.code, "PERMISSION_DENIED", key);
    let advanced = false;
    await new Promise((resolve) => permissionGuard({
      auth: { userId: "u", authorizationVerified: true, isSuperAdmin: false, permissions: [expected.get(key)] },
    }, {}, (error) => { advanced = !error; resolve(); }));
    assert.equal(advanced, true, key);
    expected.delete(key);
  }
  assert.equal(expected.size, 0);
});

test("creates custom Role with backend-generated slug and protected defaults", async () => {
  await withModels({ roles: [], users: [] }, async (calls) => {
    const result = await invoke(createRole, { body: { name: "  SALES Executive  ", description: "  Handles sales  " } });
    assert.equal(result.statusCode, 201);
    assert.equal(result.body.data.item.slug, "sales-executive");
    assert.equal(result.body.data.item.name, "SALES Executive");
    assert.equal(result.body.data.item.description, "Handles sales");
    assert.equal(result.body.data.item.isSystem, false);
    assert.deepEqual(result.body.data.item.permissions, []);
    assert.equal(result.body.data.item.status, "Active");
    assert.equal(Object.hasOwn(result.body.data.item, "assignmentVersion"), false);
    assert.deepEqual(Object.keys(calls.creates[0]).sort(), ["description", "isSystem", "name", "permissions", "status"]);
  });
});

test("rejects missing names, invalid generated slugs, protected fields, and duplicate indexes", async () => {
  for (const body of [{ description: "No name" }, { name: "東京" }]) {
    const result = await invoke(createRole, { body });
    assert.equal(result.error?.statusCode, 400);
  }
  for (const field of ["slug", "isSystem", "permissions", "status", "assignmentVersion"]) {
    const result = await invoke(createRole, { body: { name: "Sales", [field]: field === "permissions" ? [] : "injected" } });
    assertError(result, "UNKNOWN_FIELD", 400);
  }
  await withModels({ roles: [], users: [] }, async () => {
    const result = await invoke(createRole, { body: { name: "Sales" } });
    assertError(result, "DUPLICATE_ROLE", 409);
  }, { createError: { code: 11000 } });
});

test("lists Roles with escaped search, pagination, assigned counts, and canonical permissions", async () => {
  const role = makeRole({ name: "Sales+ Executive" });
  await withModels({ roles: [role], users: [{ _id: userId, roleId }] }, async (calls) => {
    const result = await invoke(listRoles, { query: { page: "1", limit: "10", q: "sales+", status: "All", sort: "name", direction: "asc" } });
    assert.equal(result.body.data.roles[0].assignedUserCount, 1);
    assert.ok(result.body.data.permissionRegistry.includes("leads.view"));
    assert.equal(result.body.data.roles[0].assignmentVersion, undefined);
    assert.equal(calls.aggregates.length, 1);
    assert.equal(calls.sort.name, 1);
    assert.equal(calls.skip, 0);
    assert.equal(calls.limit, 10);
    assert.ok(String(calls.roleFind[0].$or[0].name).includes("\\+"));
  });
  for (const query of [{ page: "0" }, { limit: "101" }, { status: "Disabled" }, { sort: "permissions" }, { q: ["x"] }]) {
    const result = await invoke(listRoles, { query });
    assert.equal(result.error?.statusCode, 400);
  }
});

test("returns Role details with assigned count and validates IDs", async () => {
  const role = makeRole();
  await withModels({ roles: [role], users: [{ _id: userId, roleId }] }, async () => {
    const result = await invoke(getRole, { params: { id: roleId } });
    assert.equal(result.body.data.item.assignedUserCount, 1);
    assert.equal(result.body.data.item.slug, "sales-executive");
    assert.equal(Object.hasOwn(result.body.data.item, "assignmentVersion"), false);
    assertError(await invoke(getRole, { params: { id: "invalid" } }), "INVALID_ID", 400);
    assertError(await invoke(getRole, { params: { id: "64a000000000000000000099" } }), "ROLE_NOT_FOUND", 404);
  });
});

test("metadata edits preserve slug and reject protected fields and system Roles", async () => {
  const role = makeRole();
  await withModels({ roles: [role], users: [] }, async (calls) => {
    const result = await invoke(updateRole, { params: { id: roleId }, body: { name: "New Sales Name", description: "Updated" } });
    assert.equal(result.body.data.item.slug, "sales-executive");
    assert.equal(calls.saves.length, 1);
  });
  for (const field of ["slug", "isSystem", "permissions", "status", "assignmentVersion"]) {
    const result = await invoke(updateRole, { params: { id: roleId }, body: { [field]: "injected" } });
    assertError(result, "UNKNOWN_FIELD", 400);
  }
  const system = makeRole({ isSystem: true });
  await withModels({ roles: [system], users: [] }, async () => {
    assertError(await invoke(updateRole, { params: { id: roleId }, body: { name: "Changed" } }), "SYSTEM_ROLE_IMMUTABLE", 403);
  });
});

test("permission replacement validates canonical unique arrays and protects system Roles", async () => {
  const role = makeRole();
  await withModels({ roles: [role], users: [] }, async () => {
    const result = await invoke(updateRolePermissions, { params: { id: roleId }, body: { permissions: [] } });
    assert.deepEqual(result.body.data.item.permissions, []);
  });
  for (const permissions of ["leads.view", ["leads:read"], ["leads.view", "leads.view"], ["leads.archive"]]) {
    const result = await invoke(updateRolePermissions, { params: { id: roleId }, body: { permissions } });
    assertError(result, "INVALID_PERMISSIONS", 400);
  }
  const system = makeRole({ isSystem: true });
  await withModels({ roles: [system], users: [] }, async () => {
    assertError(await invoke(updateRolePermissions, { params: { id: roleId }, body: { permissions: [] } }), "SYSTEM_ROLE_IMMUTABLE", 403);
  });
});

test("activates custom Roles conditionally and delegates deactivation to transaction service", async () => {
  const inactive = makeRole({ status: "Inactive" });
  await withModels({ roles: [inactive], users: [] }, async (calls) => {
    const result = await invoke(updateRoleStatus, { params: { id: roleId }, body: { status: "Active" } });
    assert.equal(result.body.data.item.status, "Active");
    assert.equal(calls.roleUpdates.length, 1);
  });

  const active = makeRole();
  await withModels({ roles: [active], users: [] }, async (calls) => {
    const result = await invoke(updateRoleStatus, { params: { id: roleId }, body: { status: "Inactive" } });
    assert.equal(result.body.data.item.status, "Inactive");
    assert.deepEqual(calls.transactions, ["begin", "commit", "end"]);
    assert.equal(calls.roleUpdates[0].update.$inc.assignmentVersion, 1);
    assert.equal(calls.roleUpdates[1].update.$set.status, "Inactive");
  });

  const assigned = makeRole();
  await withModels({ roles: [assigned], users: [{ _id: userId, roleId }] }, async (calls) => {
    const result = await invoke(updateRoleStatus, { params: { id: roleId }, body: { status: "Inactive" } });
    assertError(result, "ROLE_IN_USE", 409);
    assert.equal(assigned.status, "Active");
    assert.deepEqual(calls.transactions, ["begin", "end"]);
  });

  const system = makeRole({ isSystem: true });
  await withModels({ roles: [system], users: [] }, async () => {
    assertError(await invoke(updateRoleStatus, { params: { id: roleId }, body: { status: "Inactive" } }), "SYSTEM_ROLE_IMMUTABLE", 403);
  });
});
