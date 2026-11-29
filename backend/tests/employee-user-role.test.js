import assert from "node:assert/strict";
import { test } from "node:test";
import mongoose from "mongoose";
import Employee from "../models/hrms/Employee.js";
import Role from "../models/roleSchema.js";
import User from "../models/userSchema.js";
import employeeRoutes from "../routes/employee.routes.js";
import { assignEmployeeUserRole } from "../controllers/employee.controller.js";

const employeeId = "64a000000000000000000001";
const userId = "64a000000000000000000002";
const targetRoleId = "64a000000000000000000003";

const makeQuery = (value, calls, operation) => ({
  select(selection) {
    calls.querySelect.push({ operation, selection });
    return this;
  },
  session(session) {
    calls.querySessions.push({ operation, session });
    return this;
  },
  lean: async () => value,
  then(resolve, reject) {
    return Promise.resolve(value).then(resolve, reject);
  },
});

const makeState = ({
  employee = { _id: employeeId, systemRole: "Employee" },
  users = [{
    _id: userId,
    employeeId,
    roleId: null,
    role: "Employee",
    permissions: ["legacy.permission"],
  }],
  role = { _id: targetRoleId, slug: "employee", status: "Active" },
} = {}) => ({ employee, users, role });

const withModelMocks = async (state, run, options = {}) => {
  const originalEmployeeFindById = Employee.findById;
  const originalUserFind = User.find;
  const originalUserUpdateOne = User.updateOne;
  const originalRoleFindById = Role.findById;
  const originalRoleUpdateOne = Role.updateOne;
  const originalStartSession = mongoose.connection.startSession;
  let session;
  const calls = {
    employeeFindById: 0,
    employeeIds: [],
    userFind: [],
    userUpdate: [],
    roleFindById: [],
    roleUpdate: [],
    querySelect: [],
    querySessions: [],
    transaction: [],
  };

  mongoose.connection.startSession = async () => {
    session = {
      async withTransaction(callback) {
        calls.transaction.push("begin");
        try {
          await callback();
          calls.transaction.push("commit");
        } catch (error) {
          calls.transaction.push("abort");
          throw error;
        }
      },
      async endSession() {
        calls.transaction.push("end");
      },
    };
    return session;
  };

  Employee.findById = (id) => {
    calls.employeeFindById += 1;
    calls.employeeIds.push(id);
    return makeQuery(
      String(id) === String(state.employee?._id) ? state.employee : null,
      calls,
      "Employee.findById"
    );
  };
  User.find = (filter) => {
    calls.userFind.push(filter);
    const matchingUsers = state.users.filter(
      (user) => String(user.employeeId) === String(filter.employeeId)
    );
    let fields = [];
    return {
      select(selection) {
        fields = selection.split(" ");
        calls.querySelect.push({ operation: "User.find", selection });
        return this;
      },
      session(value) {
        calls.querySessions.push({ operation: "User.find", session: value });
        return this;
      },
      lean: async () => matchingUsers.map((user) => {
        if (fields.length === 0) return user;
        return Object.fromEntries(
          Object.entries(user).filter(([key]) => fields.includes(key))
        );
      }),
    };
  };
  User.updateOne = async (filter, update, updateOptions) => {
    calls.userUpdate.push({ filter, update, updateOptions });
    if (options.updateMatchedCount === 0) {
      if (options.concurrentRoleId !== undefined) {
        const user = state.users.find(
          (item) => String(item._id) === String(filter._id)
        );
        if (user) user.roleId = options.concurrentRoleId;
      }
      return { matchedCount: 0, modifiedCount: 0 };
    }
    const user = state.users.find(
      (item) => String(item._id) === String(filter._id)
        && String(item.employeeId) === String(filter.employeeId)
        && (item.roleId ?? null) === filter.roleId
    );
    if (!user) return { matchedCount: 0, modifiedCount: 0 };
    user.roleId = update.$set.roleId;
    return { matchedCount: 1, modifiedCount: 1 };
  };
  Role.findById = (id) => {
    calls.roleFindById.push(id);
    return makeQuery(
      String(id) === String(state.role?._id) ? state.role : null,
      calls,
      "Role.findById"
    );
  };
  Role.updateOne = async (filter, update, updateOptions) => {
    calls.roleUpdate.push({ filter, update, updateOptions });
    if (
      String(filter._id) !== String(state.role?._id) ||
      filter.status !== state.role?.status
    ) return { matchedCount: 0 };
    state.role.assignmentVersion = (state.role.assignmentVersion ?? 0) + update.$inc.assignmentVersion;
    return { matchedCount: 1 };
  };

  try {
    await run(calls);
  } finally {
    Employee.findById = originalEmployeeFindById;
    User.find = originalUserFind;
    User.updateOne = originalUserUpdateOne;
    Role.findById = originalRoleFindById;
    Role.updateOne = originalRoleUpdateOne;
    mongoose.connection.startSession = originalStartSession;
  }
};

const invoke = async (req) => new Promise((resolve) => {
  let statusCode = 200;
  assignEmployeeUserRole(req, {
    status(code) {
      statusCode = code;
      return this;
    },
    json(body) {
      resolve({ statusCode, body });
      return body;
    },
  }, (error) => resolve({ error }));
});

const assertAppError = (result, code, statusCode) => {
  assert.equal(result.error?.code, code);
  assert.equal(result.error?.statusCode, statusCode);
};

const validRequest = (overrides = {}) => ({
  params: { employeeId },
  body: { roleId: targetRoleId },
  ...overrides,
});

test("assigns Role to the uniquely linked User without changing legacy fields or Employee", async () => {
  const state = makeState();
  const employeeBefore = { ...state.employee };
  const userBefore = { ...state.users[0] };

  await withModelMocks(state, async (calls) => {
    const result = await invoke(validRequest());

    assert.equal(result.statusCode, 200);
    assert.deepEqual(result.body, {
      success: true,
      data: { employeeId, userId, roleId: targetRoleId },
    });
    assert.deepEqual(calls.userFind[0], { employeeId });
    assert.deepEqual(calls.employeeIds, [employeeId]);
    assert.deepEqual(calls.roleFindById, [targetRoleId]);
    assert.deepEqual(calls.userUpdate[0], {
      filter: { _id: userId, employeeId, roleId: null },
      update: { $set: { roleId: targetRoleId } },
      updateOptions: {
        session: calls.querySessions[0].session,
        runValidators: true,
        upsert: false,
      },
    });
    assert.deepEqual(calls.roleUpdate[0], {
      filter: { _id: targetRoleId, status: "Active" },
      update: { $inc: { assignmentVersion: 1 } },
      updateOptions: {
        session: calls.querySessions[0].session,
        runValidators: true,
        upsert: false,
      },
    });
    assert.deepEqual(calls.transaction, ["begin", "commit", "end"]);
    assert.ok(calls.querySessions.every(
      (entry) => entry.session === calls.querySessions[0].session
    ));
  });

  assert.deepEqual(state.employee, employeeBefore);
  assert.deepEqual(state.users[0], {
    ...userBefore,
    roleId: targetRoleId,
  });
});

test("returns not found when the Employee does not exist", async () => {
  const state = makeState({ employee: null });

  await withModelMocks(state, async (calls) => {
    const result = await invoke(validRequest());
    assertAppError(result, "EMPLOYEE_NOT_FOUND", 404);
    assert.equal(calls.userFind.length, 0);
    assert.equal(calls.userUpdate.length, 0);
  });
});

test("rejects missing or ambiguous linked Users without updating", async () => {
  for (const [users, code, status] of [
    [[], "LINKED_USER_NOT_FOUND", 404],
    [
      [
        { _id: userId, employeeId, roleId: null },
        { _id: "64a000000000000000000004", employeeId, roleId: null },
      ],
      "AMBIGUOUS_LINKED_USERS",
      409,
    ],
  ]) {
    const state = makeState({ users });
    await withModelMocks(state, async (calls) => {
      const result = await invoke(validRequest());
      assertAppError(result, code, status);
      assert.equal(calls.userUpdate.length, 0);
      assert.equal(calls.roleFindById.length, 0);
    });
  }
});

test("rejects invalid, missing, and inactive target Roles", async () => {
  const invalidIdState = makeState();
  await withModelMocks(invalidIdState, async (calls) => {
    const result = await invoke(validRequest({ body: { roleId: "invalid" } }));
    assertAppError(result, "INVALID_ROLE_ID", 400);
    assert.equal(calls.roleFindById.length, 0);
    assert.equal(calls.userUpdate.length, 0);
  });

  for (const [role, code, status] of [
    [null, "ROLE_NOT_FOUND", 404],
    [{ _id: targetRoleId, slug: "employee", status: "Inactive" }, "ROLE_INACTIVE", 409],
  ]) {
    const state = makeState({ role });
    await withModelMocks(state, async (calls) => {
      const result = await invoke(validRequest());
      assertAppError(result, code, status);
      assert.equal(calls.userUpdate.length, 0);
    });
  }
});

test("rejects the Super Admin Role", async () => {
  const state = makeState({
    role: { _id: targetRoleId, slug: "super-admin", status: "Active" },
  });

  await withModelMocks(state, async (calls) => {
    const result = await invoke(validRequest());
    assertAppError(result, "SUPER_ADMIN_ASSIGNMENT_FORBIDDEN", 403);
    assert.equal(calls.userUpdate.length, 0);
  });
});

test("rejects a conflicting existing Role without replacing it", async () => {
  const state = makeState({
    users: [{
      _id: userId,
      employeeId,
      roleId: "64a000000000000000000005",
      role: "Employee",
      permissions: ["legacy.permission"],
    }],
  });
  const assignedRoleId = state.users[0].roleId;

  await withModelMocks(state, async (calls) => {
    const result = await invoke(validRequest());
    assertAppError(result, "ROLE_ALREADY_ASSIGNED", 409);
    assert.equal(calls.userUpdate.length, 0);
  });

  assert.equal(state.users[0].roleId, assignedRoleId);
});

test("repeated assignment of the same Role is idempotent", async () => {
  const state = makeState({
    users: [{
      _id: userId,
      employeeId,
      roleId: targetRoleId,
      role: "Employee",
      permissions: ["legacy.permission"],
    }],
  });

  await withModelMocks(state, async (calls) => {
    const result = await invoke(validRequest());
    assert.equal(result.statusCode, 200);
    assert.equal(calls.userUpdate.length, 0);
  });
});

test("a failed conditional User update is forwarded and aborts the transaction", async () => {
  const state = makeState();

  await withModelMocks(state, async (calls) => {
    const result = await invoke(validRequest());
    assertAppError(result, "ROLE_ALREADY_ASSIGNED", 409);
    assert.equal(calls.userUpdate.length, 1);
    assert.deepEqual(calls.transaction, ["begin", "abort", "end"]);
  }, { updateMatchedCount: 0, concurrentRoleId: targetRoleId });
});

test("the endpoint requires users.assign-role before reaching the controller", async () => {
  const routeLayer = employeeRoutes.stack.find(
    (layer) => layer.route?.path === "/:employeeId/user-role"
  );
  assert.ok(routeLayer);
  assert.equal(routeLayer.route.methods.patch, true);
  assert.equal(routeLayer.route.stack.length, 2);

  const requireAssignmentPermission = routeLayer.route.stack[0].handle;
  const req = {
    auth: {
      userId: "authenticated-user",
      authorizationVerified: true,
      isSuperAdmin: false,
      permissions: [],
    },
  };
  const error = await new Promise((resolve) => {
    requireAssignmentPermission(req, {}, resolve);
  });

  assert.equal(error?.code, "PERMISSION_DENIED");
});
