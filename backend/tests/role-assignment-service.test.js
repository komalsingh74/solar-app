import assert from "node:assert/strict";
import { test } from "node:test";
import Role from "../models/roleSchema.js";
import { createRoleAssignmentService } from "../services/roleAssignment.service.js";

const employeeId = "64a000000000000000000001";
const userId = "64a000000000000000000002";
const sourceRoleId = "64a000000000000000000003";
const targetRoleId = "64a000000000000000000004";
const query = (value, calls, name) => ({
  select(selection) {
    calls.push({ operation: `${name}.select`, selection });
    return this;
  },
  session(valueSession) {
    calls.push({ operation: `${name}.session`, session: valueSession });
    return this;
  },
  lean: async () => value,
  then(resolve, reject) {
    return Promise.resolve(value).then(resolve, reject);
  },
});

const makeHarness = ({
  userRoleId = null,
  roles = null,
  users = null,
  failStatusUpdate = false,
  transactionError = null,
} = {}) => {
  const calls = [];
  const state = {
    employee: { _id: employeeId, systemRole: "Employee" },
    users: users ?? [{
      _id: userId,
      employeeId,
      roleId: userRoleId,
      role: "Employee",
      permissions: ["legacy.permission"],
    }],
    roles: roles ?? [
      { _id: sourceRoleId, slug: "source", status: "Active" },
      { _id: targetRoleId, slug: "target", status: "Active" },
    ],
  };
  let sessionCount = 0;
  let activeSession;

  const connection = {
    async startSession() {
      sessionCount += 1;
      activeSession = {
        id: "session",
        async withTransaction(callback) {
          calls.push({ operation: "transaction.begin", session: activeSession });
          const snapshot = structuredClone(state);
          if (transactionError) throw transactionError;
          try {
            await callback();
            calls.push({ operation: "transaction.commit", session: activeSession });
          } catch (error) {
            Object.assign(state, snapshot);
            calls.push({ operation: "transaction.abort", session: activeSession });
            throw error;
          }
        },
        async endSession() {
          calls.push({ operation: "session.end", session: activeSession });
        },
      };
      return activeSession;
    },
  };

  const EmployeeModel = {
    findById(id) {
      calls.push({ operation: "Employee.findById", id });
      return query(state.employee, calls, "Employee.findById");
    },
  };
  const UserModel = {
    find(filter) {
      calls.push({ operation: "User.find", filter });
      return {
        select(selection) {
          calls.push({ operation: "User.find.select", selection });
          return this;
        },
        session(valueSession) {
          calls.push({ operation: "User.find.session", session: valueSession });
          return this;
        },
        lean: async () => state.users.filter(
          (user) => String(user.employeeId) === String(filter.employeeId)
        ),
      };
    },
    async updateOne(filter, update, options) {
      calls.push({ operation: "User.updateOne", filter, update, options });
      const user = state.users.find((entry) => (
        String(entry._id) === String(filter._id)
        && String(entry.employeeId) === String(filter.employeeId)
        && (entry.roleId ?? null) === filter.roleId
      ));
      if (!user) return { matchedCount: 0 };
      user.roleId = update.$set.roleId;
      return { matchedCount: 1 };
    },
    async countDocuments(filter, options) {
      calls.push({ operation: "User.countDocuments", filter, options });
      return state.users.filter(
        (user) => String(user.roleId) === String(filter.roleId)
      ).length;
    },
  };
  const RoleModel = {
    findById(id) {
      calls.push({ operation: "Role.findById", id });
      const found = state.roles.find((role) => String(role._id) === String(id)) ?? null;
      return query(found, calls, "Role.findById");
    },
    async updateOne(filter, update, options) {
      calls.push({ operation: "Role.updateOne", filter, update, options });
      const role = state.roles.find((entry) => (
        String(entry._id) === String(filter._id) && entry.status === filter.status
        && (filter.isSystem?.$ne !== true || entry.isSystem !== true)
        && (filter.slug?.$ne !== "super-admin" || entry.slug !== "super-admin")
      ));
      if (!role) return { matchedCount: 0 };
      if (failStatusUpdate && update.$set?.status === "Inactive") return { matchedCount: 0 };
      if (update.$inc?.assignmentVersion) {
        role.assignmentVersion = (role.assignmentVersion ?? 0) + update.$inc.assignmentVersion;
      }
      if (update.$set) Object.assign(role, update.$set);
      return { matchedCount: 1 };
    },
  };

  return {
    calls,
    state,
    get sessionCount() { return sessionCount; },
    get session() { return activeSession; },
    service: createRoleAssignmentService({ connection, EmployeeModel, RoleModel, UserModel }),
  };
};

const findCalls = (calls, operation) => calls.filter((call) => call.operation === operation);

test("Role assignmentVersion is internal, non-negative, and defaults to zero", () => {
  const path = Role.schema.path("assignmentVersion");
  assert.equal(path.instance, "Number");
  assert.equal(path.options.default, 0);
  assert.equal(path.options.min, 0);
  assert.equal(path.options.select, false);
  assert.equal(new Role({ name: "Counter Role" }).assignmentVersion, 0);
  assert.ok(new Role({ name: "Negative Counter", assignmentVersion: -1 }).validateSync());
});

test("initial assignment coordinates the Role and conditionally assigns the linked User in one session", async () => {
  const harness = makeHarness();
  const result = await harness.service.assignInitialRole({ employeeId, roleId: targetRoleId });

  assert.deepEqual(result, { employeeId, userId, roleId: targetRoleId });
  assert.equal(harness.state.users[0].roleId, targetRoleId);
  assert.equal(harness.state.roles.find((role) => role._id === targetRoleId).assignmentVersion, 1);
  assert.deepEqual(findCalls(harness.calls, "Role.updateOne")[0], {
    operation: "Role.updateOne",
    filter: { _id: targetRoleId, status: "Active" },
    update: { $inc: { assignmentVersion: 1 } },
    options: { session: harness.session, runValidators: true, upsert: false },
  });
  assert.deepEqual(findCalls(harness.calls, "User.updateOne")[0], {
    operation: "User.updateOne",
    filter: { _id: userId, employeeId, roleId: null },
    update: { $set: { roleId: targetRoleId } },
    options: { session: harness.session, runValidators: true, upsert: false },
  });
  assert.ok(harness.calls.filter((call) => call.session).every((call) => call.session === harness.session));
  assert.equal(findCalls(harness.calls, "transaction.commit").length, 1);
  assert.equal(harness.sessionCount, 1);
});

test("same initial Role assignment is idempotent and a different Role is rejected", async () => {
  const same = makeHarness({ userRoleId: targetRoleId });
  assert.deepEqual(await same.service.assignInitialRole({ employeeId, roleId: targetRoleId }), {
    employeeId, userId, roleId: targetRoleId,
  });
  assert.equal(findCalls(same.calls, "Role.updateOne").length, 0);
  assert.equal(findCalls(same.calls, "User.updateOne").length, 0);

  const other = makeHarness({ userRoleId: sourceRoleId });
  await assert.rejects(
    other.service.assignInitialRole({ employeeId, roleId: targetRoleId }),
    { code: "ROLE_ALREADY_ASSIGNED", statusCode: 409 }
  );
  assert.equal(findCalls(other.calls, "transaction.abort").length, 1);
});

test("initial assignment rejects missing, inactive, and Super Admin target Roles", async () => {
  const missing = makeHarness({ roles: [] });
  await assert.rejects(
    missing.service.assignInitialRole({ employeeId, roleId: targetRoleId }),
    { code: "ROLE_NOT_FOUND", statusCode: 404 }
  );

  const inactive = makeHarness({ roles: [{ _id: targetRoleId, slug: "target", status: "Inactive" }] });
  await assert.rejects(
    inactive.service.assignInitialRole({ employeeId, roleId: targetRoleId }),
    { code: "ROLE_INACTIVE", statusCode: 409 }
  );

  const superAdmin = makeHarness({ roles: [{ _id: targetRoleId, slug: "super-admin", status: "Active" }] });
  await assert.rejects(
    superAdmin.service.assignInitialRole({ employeeId, roleId: targetRoleId }),
    { code: "SUPER_ADMIN_ASSIGNMENT_FORBIDDEN", statusCode: 403 }
  );
});

test("reassignment writes both Roles in deterministic order and conditions User update on expected Role", async () => {
  const harness = makeHarness({ userRoleId: sourceRoleId });
  const result = await harness.service.reassignRole({
    employeeId,
    roleId: targetRoleId,
    expectedCurrentRoleId: sourceRoleId,
  });

  assert.deepEqual(result, { employeeId, userId, roleId: targetRoleId });
  assert.deepEqual(findCalls(harness.calls, "Role.updateOne").map((call) => String(call.filter._id)), [sourceRoleId, targetRoleId]);
  assert.deepEqual(findCalls(harness.calls, "User.updateOne")[0], {
    operation: "User.updateOne",
    filter: { _id: userId, employeeId, roleId: sourceRoleId },
    update: { $set: { roleId: targetRoleId } },
    options: { session: harness.session, runValidators: true, upsert: false },
  });
  assert.ok(harness.calls.filter((call) => call.session).every((call) => call.session === harness.session));
});

test("reassignment rejects stale expected Role and Super Admin source or target", async () => {
  const stale = makeHarness({ userRoleId: targetRoleId });
  await assert.rejects(
    stale.service.reassignRole({ employeeId, roleId: targetRoleId, expectedCurrentRoleId: sourceRoleId }),
    { code: "ROLE_ASSIGNMENT_CHANGED", statusCode: 409 }
  );
  assert.equal(findCalls(stale.calls, "Role.updateOne").length, 0);

  const sourceSuperAdmin = makeHarness({
    userRoleId: sourceRoleId,
    roles: [
      { _id: sourceRoleId, slug: "super-admin", status: "Active" },
      { _id: targetRoleId, slug: "target", status: "Active" },
    ],
  });
  await assert.rejects(
    sourceSuperAdmin.service.reassignRole({ employeeId, roleId: targetRoleId, expectedCurrentRoleId: sourceRoleId }),
    { code: "SUPER_ADMIN_ASSIGNMENT_FORBIDDEN", statusCode: 403 }
  );
});

test("reassignment to the same active Role is idempotent", async () => {
  const harness = makeHarness({ userRoleId: sourceRoleId });
  assert.deepEqual(await harness.service.reassignRole({
    employeeId,
    roleId: sourceRoleId,
    expectedCurrentRoleId: sourceRoleId,
  }), { employeeId, userId, roleId: sourceRoleId });
  assert.equal(findCalls(harness.calls, "Role.updateOne").length, 0);
  assert.equal(findCalls(harness.calls, "User.updateOne").length, 0);
});

test("deactivation coordinates, counts references, and updates status in one session", async () => {
  const harness = makeHarness({
    roles: [{ _id: targetRoleId, slug: "target", status: "Active", isSystem: false }],
    users: [],
  });
  const result = await harness.service.deactivateRole({ roleId: targetRoleId });

  assert.deepEqual(result, { roleId: targetRoleId, status: "Inactive" });
  assert.deepEqual(findCalls(harness.calls, "Role.updateOne").map(({ filter, update, options }) => ({ filter, update, options })), [
    {
      filter: {
        _id: targetRoleId,
        status: "Active",
        isSystem: { $ne: true },
        slug: { $ne: "super-admin" },
      },
      update: { $inc: { assignmentVersion: 1 } },
      options: { session: harness.session, runValidators: true, upsert: false },
    },
    {
      filter: {
        _id: targetRoleId,
        status: "Active",
        isSystem: { $ne: true },
        slug: { $ne: "super-admin" },
      },
      update: { $set: { status: "Inactive" } },
      options: { session: harness.session, runValidators: true, upsert: false },
    },
  ]);
  assert.deepEqual(findCalls(harness.calls, "User.countDocuments")[0], {
    operation: "User.countDocuments",
    filter: { roleId: targetRoleId },
    options: { session: harness.session },
  });
  assert.deepEqual(harness.calls.filter((call) => call.operation === "Role.findById").length, 1);
  assert.ok(harness.calls.some((call) => (
    call.operation === "Role.findById.session" && call.session === harness.session
  )));
  assert.equal(harness.state.roles[0].assignmentVersion, 1);
  assert.equal(harness.state.roles[0].status, "Inactive");
  assert.deepEqual(harness.calls.filter((call) => call.operation.startsWith("transaction.")).map((call) => call.operation), [
    "transaction.begin",
    "transaction.commit",
  ]);
  assert.equal(findCalls(harness.calls, "session.end").length, 1);
});

test("deactivation rejects missing, system, Super Admin, and already inactive Roles", async () => {
  for (const [roles, code, statusCode] of [
    [[], "ROLE_NOT_FOUND", 404],
    [[{ _id: targetRoleId, slug: "system", status: "Active", isSystem: true }], "SYSTEM_ROLE_IMMUTABLE", 403],
    [[{ _id: targetRoleId, slug: "super-admin", status: "Active", isSystem: false }], "SUPER_ADMIN_ROLE_PROTECTED", 403],
    [[{ _id: targetRoleId, slug: "target", status: "Inactive", isSystem: false }], "ROLE_INACTIVE", 409],
  ]) {
    const harness = makeHarness({ roles, users: [] });
    await assert.rejects(
      harness.service.deactivateRole({ roleId: targetRoleId }),
      { code, statusCode }
    );
    assert.equal(findCalls(harness.calls, "Role.updateOne").length, 0);
    assert.equal(findCalls(harness.calls, "User.countDocuments").length, 0);
    assert.equal(findCalls(harness.calls, "session.end").length, 1);
  }
});

test("deactivation aborts with ROLE_IN_USE and leaves the Role unchanged", async () => {
  const harness = makeHarness({
    roles: [{ _id: targetRoleId, slug: "target", status: "Active", isSystem: false }],
    users: [{ _id: userId, employeeId, roleId: targetRoleId }],
  });

  await assert.rejects(
    harness.service.deactivateRole({ roleId: targetRoleId }),
    { code: "ROLE_IN_USE", statusCode: 409 }
  );
  assert.deepEqual(harness.state.roles[0], {
    _id: targetRoleId,
    slug: "target",
    status: "Active",
    isSystem: false,
  });
  assert.deepEqual(harness.calls.filter((call) => call.operation.startsWith("transaction.")).map((call) => call.operation), [
    "transaction.begin",
    "transaction.abort",
  ]);
  assert.equal(findCalls(harness.calls, "session.end").length, 1);
});

test("deactivation aborts if the conditional status update fails", async () => {
  const harness = makeHarness({
    roles: [{ _id: targetRoleId, slug: "target", status: "Active", isSystem: false }],
    users: [],
    failStatusUpdate: true,
  });

  await assert.rejects(
    harness.service.deactivateRole({ roleId: targetRoleId }),
    { code: "ROLE_DEACTIVATION_CONFLICT", statusCode: 409 }
  );
  assert.equal(harness.state.roles[0].status, "Active");
  assert.equal(harness.state.roles[0].assignmentVersion, undefined);
  assert.deepEqual(harness.calls.filter((call) => call.operation.startsWith("transaction.")).map((call) => call.operation), [
    "transaction.begin",
    "transaction.abort",
  ]);
  assert.equal(findCalls(harness.calls, "session.end").length, 1);
});

test("transaction infrastructure failures become safe 503 errors without sequential fallback", async () => {
  const harness = makeHarness({
    roles: [{ _id: targetRoleId, slug: "target", status: "Active", isSystem: false }],
    users: [],
    transactionError: new Error("Private database error"),
  });

  await assert.rejects(
    harness.service.deactivateRole({ roleId: targetRoleId }),
    (error) => {
      assert.equal(error.statusCode, 503);
      assert.equal(error.code, "ROLE_ASSIGNMENT_TRANSACTION_FAILED");
      assert.doesNotMatch(error.message, /Private database error/);
      return true;
    }
  );
  assert.equal(findCalls(harness.calls, "Role.findById").length, 0);
  assert.equal(findCalls(harness.calls, "Role.updateOne").length, 0);
  assert.equal(findCalls(harness.calls, "User.countDocuments").length, 0);
  assert.equal(findCalls(harness.calls, "session.end").length, 1);
});

