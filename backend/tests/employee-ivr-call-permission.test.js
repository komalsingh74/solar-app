import assert from "node:assert/strict";
import { test } from "node:test";
import CallLog from "../models/CallLog.js";
import Customer from "../models/customerSchema.js";
import Employee from "../models/hrms/Employee.js";
import Lead from "../models/lead.js";
import FollowUp from "../models/FollowUp.js";
import User from "../models/userSchema.js";
import { createFollowUp } from "../controllers/call.controller.js";
import callRoutes from "../routes/call.routes.js";
import employeeRoutes from "../routes/employee.routes.js";
import ivrRoutes from "../routes/ivr.routes.js";
import requireAuth from "../middleware/requireAuth.js";
import { isRegisteredPermission } from "../constants/permissions.js";

const routePermissions = [
  [employeeRoutes, "/options", "get", "employees.view"],
  [employeeRoutes, "/", "get", "employees.view"],
  [employeeRoutes, "/", "post", "employees.create"],
  [employeeRoutes, "/:id", "patch", "employees.edit"],
  [employeeRoutes, "/:id", "delete", "employees.deactivate"],
  [employeeRoutes, "/:employeeId/user-role", "patch", "users.assign-role"],
  [ivrRoutes, "/configuration", "get", "ivr-settings.view"],
  [ivrRoutes, "/configuration", "put", "ivr-settings.edit"],
  [ivrRoutes, "/settings/status", "get", "ivr-settings.view"],
  [ivrRoutes, "/settings/provider", "put", "ivr-settings.edit"],
  [ivrRoutes, "/mapping", "get", "ivr-settings.view"],
  [ivrRoutes, "/mapping", "put", "ivr-settings.edit"],
  [callRoutes, "/dashboard", "get", "calls.view"],
  [callRoutes, "/logs", "get", "calls.view"],
  [callRoutes, "/lookup", "get", "calls.lookup"],
  [callRoutes, "/follow-ups", "get", "follow-ups.view"],
  [callRoutes, "/follow-ups", "post", "follow-ups.create"],
  [callRoutes, "/follow-ups/:id", "patch", "follow-ups.change-status"],
];

const routePermissionMiddleware = (router, path, method) => {
  const routeLayer = router.stack.find(
    (layer) => layer.route?.path === path && layer.route.methods[method]
  );
  assert.ok(routeLayer, `Expected ${method.toUpperCase()} ${path} to be registered`);

  const permissionLayer = routeLayer.route.stack.find(
    (layer) => layer.method === method
  );
  assert.ok(permissionLayer, `Expected permission middleware for ${method.toUpperCase()} ${path}`);
  return permissionLayer.handle;
};

const runMiddleware = (middleware, permissions, role = "employee", isSuperAdmin = false) => new Promise((resolve) => {
  middleware({
    auth: {
      userId: `${role}-user`,
      role,
      authorizationVerified: true,
      isSuperAdmin,
      permissions,
    },
  }, {}, resolve);
});

test("Employee, IVR and Call routes preserve auth-first order", () => {
  for (const router of [employeeRoutes, ivrRoutes, callRoutes]) {
    assert.equal(router.stack[0].handle, requireAuth);
  }
});

test("Employee, IVR and Call routes enforce their exact registered permissions", async () => {
  for (const [router, path, method, permission] of routePermissions) {
    assert.equal(isRegisteredPermission(permission), true);
    const middleware = routePermissionMiddleware(router, path, method);
    const denied = await runMiddleware(middleware, []);
    assert.equal(
      denied?.code,
      "PERMISSION_DENIED",
      `${method.toUpperCase()} ${path} should require ${permission}`
    );

    const granted = await runMiddleware(middleware, [permission]);
    assert.equal(granted, undefined, `${method.toUpperCase()} ${path} should accept ${permission}`);
  }
});

test("Admin has no implicit bypass and verified Super Admin retains the bypass", async () => {
  const middleware = routePermissionMiddleware(callRoutes, "/dashboard", "get");
  assert.equal((await runMiddleware(middleware, [], "admin"))?.code, "PERMISSION_DENIED");
  assert.equal(await runMiddleware(middleware, [], "super-admin", true), undefined);
});

const callId = "64a000000000000000000001";
const creatorEmployeeId = "64a000000000000000000002";
const targetEmployeeId = "64a000000000000000000003";
const leadId = "64a000000000000000000004";

const queryResult = (value) => ({
  select() {
    return this;
  },
  sort() {
    return this;
  },
  populate() {
    return this;
  },
  lean() {
    return Promise.resolve(value);
  },
});

const matchesScope = (item, filter) => !filter.$or || filter.$or.some((condition) =>
  Object.entries(condition).every(([field, value]) =>
    String(item[field] ?? "") === String(value ?? "")
  )
);

const withCreateFollowUpMocks = async ({ existing = null, assignedTo = targetEmployeeId, create } = {}, run) => {
  const originals = {
    callFindById: CallLog.findById,
    customerFindOne: Customer.findOne,
    leadFindOne: Lead.findOne,
    userFindById: User.findById,
    employeeExists: Employee.exists,
    followUpFindOne: FollowUp.findOne,
    followUpCreate: FollowUp.create,
  };
  let findOneCalls = 0;
  const created = [];
  const findOneFilters = [];

  CallLog.findById = async () => ({
    _id: callId,
    direction: "inbound",
    status: "missed",
    normalizedFrom: "+15551234567",
    from: "+15551234567",
  });
  Customer.findOne = () => queryResult(null);
  Lead.findOne = () => queryResult(assignedTo ? {
    _id: leadId,
    name: "Matched lead",
    phone: "+15551234567",
    stage: "New",
    customerId: null,
    assignedEmployee: assignedTo,
  } : null);
  User.findById = () => ({
    select: () => ({ lean: async () => ({ employeeId: creatorEmployeeId }) }),
  });
  Employee.exists = async () => ({ _id: creatorEmployeeId });
  FollowUp.findOne = async (filter) => {
    findOneCalls += 1;
    findOneFilters.push(filter);
    const candidate = typeof existing === "function"
      ? existing(findOneCalls)
      : existing;
    return candidate && matchesScope(candidate, filter) ? candidate : null;
  };
  FollowUp.create = async (values) => {
    created.push(values);
    if (create) return create(values);
    return { _id: "callback-1", ...values };
  };

  try {
    await run({
      created,
      findOneFilters,
      get findOneCalls() { return findOneCalls; },
    });
  } finally {
    CallLog.findById = originals.callFindById;
    Customer.findOne = originals.customerFindOne;
    Lead.findOne = originals.leadFindOne;
    User.findById = originals.userFindById;
    Employee.exists = originals.employeeExists;
    FollowUp.findOne = originals.followUpFindOne;
    FollowUp.create = originals.followUpCreate;
  }
};

const invoke = (handler, req) => new Promise((resolve, reject) => {
  let statusCode = 200;
  handler(req, {
    status(code) {
      statusCode = code;
      return this;
    },
    json(response) {
      resolve({ statusCode, response });
      return response;
    },
  }, (error) => {
    if (error) reject(error);
    else resolve(undefined);
  });
});

const request = (permissions = []) => ({
  auth: {
    userId: "user-1",
    role: "employee",
    authorizationVerified: true,
    isSuperAdmin: false,
    permissions,
  },
  body: { callLogId: callId },
});

test("creating a callback assigned to another employee requires follow-ups.assign", async () => {
  await withCreateFollowUpMocks({}, async ({ created }) => {
    await assert.rejects(
      invoke(createFollowUp, request(["follow-ups.create"])),
      { code: "PERMISSION_DENIED" }
    );
    assert.equal(created.length, 0);
  });
});

test("callback creation accepts follow-ups.assign for a different employee", async () => {
  await withCreateFollowUpMocks({}, async ({ created }) => {
    const result = await invoke(
      createFollowUp,
      request(["follow-ups.create", "follow-ups.assign"])
    );
    assert.equal(result.statusCode, 201);
    assert.equal(created.length, 1);
    assert.equal(created[0].assignedTo, targetEmployeeId);
  });
});

test("callback creation does not require assignment permission for the creator's own employee", async () => {
  await withCreateFollowUpMocks({ assignedTo: null }, async ({ created }) => {
    const result = await invoke(createFollowUp, request(["follow-ups.create"]));
    assert.equal(result.statusCode, 201);
    assert.equal(created[0].assignedTo, creatorEmployeeId);
  });
});

test("an existing callback is returned idempotently without assignment permission", async () => {
  const existing = { _id: "existing-callback", assignedTo: creatorEmployeeId };
  await withCreateFollowUpMocks({ existing, assignedTo: null }, async (captured) => {
    const result = await invoke(createFollowUp, request(["follow-ups.create"]));
    assert.equal(result.statusCode, 200);
    assert.equal(result.response.data.item, existing);
    assert.equal(result.response.data.alreadyExisted, true);
    assert.equal(captured.created.length, 0);
    assert.deepEqual(captured.findOneFilters[0], {
      callLogId: callId,
      $or: [
        { assignedTo: creatorEmployeeId },
        { assignedToUserId: "user-1" },
        { assignedTo: "user-1" },
        { createdBy: "user-1" },
      ],
    });
  });
});

test("a concurrent duplicate callback insert returns an in-scope callback", async () => {
  const raced = { _id: "raced-callback", assignedTo: creatorEmployeeId };
  await withCreateFollowUpMocks({
    existing: (call) => call === 1 ? null : raced,
    assignedTo: null,
    create: async () => {
      const error = new Error("duplicate callLogId");
      error.code = 11000;
      error.keyPattern = { callLogId: 1 };
      throw error;
    },
  }, async (captured) => {
    const result = await invoke(createFollowUp, request(["follow-ups.create"]));
    assert.equal(result.statusCode, 200);
    assert.equal(result.response.data.item, raced);
    assert.equal(result.response.data.alreadyExisted, true);
    assert.equal(captured.created.length, 1);
    assert.equal(captured.findOneCalls, 2);
  });
});

test("an out-of-scope existing callback is not returned on duplicate-key recovery", async () => {
  const raced = {
    _id: "other-employee-callback",
    assignedTo: targetEmployeeId,
    createdBy: "another-user",
  };
  await withCreateFollowUpMocks({
    existing: (call) => call === 1 ? null : raced,
    assignedTo: null,
    create: async () => {
      const error = new Error("duplicate callLogId");
      error.code = 11000;
      error.keyPattern = { callLogId: 1 };
      throw error;
    },
  }, async (captured) => {
    await assert.rejects(
      invoke(createFollowUp, request(["follow-ups.create"])),
      { code: "FOLLOW_UP_NOT_FOUND" }
    );
    assert.equal(captured.created.length, 1);
    assert.equal(captured.findOneCalls, 2);
  });
});
