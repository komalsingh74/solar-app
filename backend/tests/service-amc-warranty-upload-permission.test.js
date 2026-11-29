import assert from "node:assert/strict";
import { test } from "node:test";
import Customer from "../models/customerSchema.js";
import Employee from "../models/hrms/Employee.js";
import ServiceTicket from "../models/ServiceTicket.js";
import SolarProject from "../models/SolarProject.js";
import { createServiceTicket, updateServiceTicket, updateServiceTicketStatus } from "../controllers/serviceTicket.controller.js";
import amcRoutes from "../routes/amc.routes.js";
import serviceTicketRoutes from "../routes/serviceTicket.routes.js";
import uploadRoutes from "../routes/upload.routes.js";
import warrantyRoutes from "../routes/warranty.routes.js";
import requireAuth from "../middleware/requireAuth.js";
import { uploadImage } from "../controllers/upload.controller.js";
import { isRegisteredPermission } from "../constants/permissions.js";

const routePermissions = [
  [serviceTicketRoutes, "/options", "get", "service-tickets.view"],
  [serviceTicketRoutes, "/", "get", "service-tickets.view"],
  [serviceTicketRoutes, "/", "post", "service-tickets.create"],
  [serviceTicketRoutes, "/:id/status", "patch", "service-tickets.change-status"],
  [serviceTicketRoutes, "/:id", "patch", "service-tickets.edit"],
  [serviceTicketRoutes, "/:id", "delete", "service-tickets.delete"],
  [amcRoutes, "/options", "get", "amcs.view"],
  [amcRoutes, "/", "get", "amcs.view"],
  [amcRoutes, "/", "post", "amcs.create"],
  [amcRoutes, "/:id/visits", "post", "amcs.log-visit"],
  [amcRoutes, "/:id/renew", "post", "amcs.renew"],
  [amcRoutes, "/:id", "patch", "amcs.edit"],
  [amcRoutes, "/:id", "delete", "amcs.delete"],
  [warrantyRoutes, "/options", "get", "warranties.view"],
  [warrantyRoutes, "/", "get", "warranties.view"],
  [warrantyRoutes, "/", "post", "warranties.create"],
  [warrantyRoutes, "/:id", "patch", "warranties.edit"],
  [warrantyRoutes, "/:id", "delete", "warranties.delete"],
  [uploadRoutes, "/image", "post", "uploads.upload-image"],
];

const routeLayerFor = (router, path, method) => {
  const layer = router.stack.find(
    (entry) => entry.route?.path === path && entry.route.methods[method]
  );
  assert.ok(layer, `Expected ${method.toUpperCase()} ${path}`);
  return layer;
};

const permissionMiddlewareFor = (router, path, method) => {
  const route = routeLayerFor(router, path, method);
  if (router === uploadRoutes) return route.route.stack[1].handle;
  const layer = route.route.stack.find((entry) => entry.method === method);
  assert.ok(layer, `Expected permission middleware for ${method.toUpperCase()} ${path}`);
  return layer.handle;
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

test("Service Ticket, AMC and Warranty routers retain authentication before permissions", () => {
  for (const router of [serviceTicketRoutes, amcRoutes, warrantyRoutes]) {
    assert.equal(router.stack[0].handle, requireAuth);
  }
  const uploadRoute = routeLayerFor(uploadRoutes, "/image", "post");
  assert.equal(uploadRoute.route.stack[0].handle, requireAuth);
});

test("all Batch 5 routes accept the exact registered permission and deny a missing grant", async () => {
  for (const [router, path, method, permission] of routePermissions) {
    assert.equal(isRegisteredPermission(permission), true);
    const middleware = permissionMiddlewareFor(router, path, method);
    assert.equal(
      (await runMiddleware(middleware, []))?.code,
      "PERMISSION_DENIED",
      `${method.toUpperCase()} ${path} should require ${permission}`
    );
    assert.equal(
      await runMiddleware(middleware, [permission]),
      undefined,
      `${method.toUpperCase()} ${path} should accept ${permission}`
    );
  }
});

test("Admin has no implicit bypass and verified Super Admin retains the bypass", async () => {
  const middleware = permissionMiddlewareFor(amcRoutes, "/:id/renew", "post");
  assert.equal((await runMiddleware(middleware, [], "admin"))?.code, "PERMISSION_DENIED");
  assert.equal(await runMiddleware(middleware, [], "super-admin", true), undefined);
});

test("image upload permission runs after authentication and before Multer", async () => {
  const route = routeLayerFor(uploadRoutes, "/image", "post").route;
  assert.equal(route.stack.length, 4);
  assert.equal(route.stack[0].handle, requireAuth);
  assert.notEqual(route.stack[1].handle, uploadImage);
  assert.notEqual(route.stack[2].handle, uploadImage);
  assert.equal(route.stack[3].handle, uploadImage);

  let continued = false;
  const denied = await new Promise((resolve) => {
    route.stack[1].handle({
      auth: {
        userId: "employee-user",
        authorizationVerified: true,
        isSuperAdmin: false,
        permissions: [],
      },
    }, {}, (error) => {
      if (!error) continued = true;
      resolve(error);
    });
  });
  assert.equal(denied?.code, "PERMISSION_DENIED");
  assert.equal(continued, false);
});

const employeeId = "64a000000000000000000001";
const secondEmployeeId = "64a000000000000000000002";
const customerId = "64a000000000000000000003";
const ticketId = "64a000000000000000000004";

const auth = (permissions) => ({
  userId: "employee-user",
  role: "employee",
  authorizationVerified: true,
  isSuperAdmin: false,
  permissions,
});

const invoke = (handler, req) => new Promise((resolve) => {
  let statusCode = 200;
  handler(req, {
    status(code) {
      statusCode = code;
      return this;
    },
    json(body) {
      resolve({ statusCode, body });
    },
  }, (error) => resolve({ error }));
});

const createTicket = (overrides = {}) => ({
  _id: ticketId,
  customer: customerId,
  project: null,
  category: "Inverter error",
  priority: "Medium",
  warrantyStatus: "In warranty",
  technician: employeeId,
  technicianUserId: null,
  status: "Assigned",
  description: "Inverter needs inspection",
  activity: [],
  saves: 0,
  async save() { this.saves += 1; },
  ...overrides,
});

const withTicketMocks = async (ticket, run) => {
  const originals = {
    ticketFindOne: ServiceTicket.findOne,
    ticketFindById: ServiceTicket.findById,
    ticketCreate: ServiceTicket.create,
    customerExists: Customer.exists,
    projectExists: SolarProject.exists,
    employeeExists: Employee.exists,
  };
  ServiceTicket.findOne = async () => ticket;
  ServiceTicket.findById = () => ({
    populate() { return this; },
    lean: async () => ticket,
  });
  ServiceTicket.create = async (values) => ({ _id: ticketId, ...values });
  Customer.exists = async () => true;
  SolarProject.exists = async () => true;
  Employee.exists = async () => true;

  try {
    await run();
  } finally {
    ServiceTicket.findOne = originals.ticketFindOne;
    ServiceTicket.findById = originals.ticketFindById;
    ServiceTicket.create = originals.ticketCreate;
    Customer.exists = originals.customerExists;
    SolarProject.exists = originals.projectExists;
    Employee.exists = originals.employeeExists;
  }
};

test("Service Ticket edit requires assign only when technician assignment changes", async () => {
  const ticket = createTicket();
  await withTicketMocks(ticket, async () => {
    const denied = await invoke(updateServiceTicket, {
      auth: auth(["service-tickets.edit"]),
      params: { id: ticketId },
      body: { technicianId: secondEmployeeId },
    });
    assert.equal(denied.error?.code, "PERMISSION_DENIED");
    assert.equal(ticket.saves, 0);

    const unchanged = await invoke(updateServiceTicket, {
      auth: auth(["service-tickets.edit"]),
      params: { id: ticketId },
      body: { technicianId: employeeId },
    });
    assert.equal(unchanged.error, undefined);
    assert.equal(ticket.saves, 1);

    const allowed = await invoke(updateServiceTicket, {
      auth: auth(["service-tickets.edit", "service-tickets.assign"]),
      params: { id: ticketId },
      body: { technicianId: secondEmployeeId },
    });
    assert.equal(allowed.error, undefined);
    assert.equal(ticket.technician, secondEmployeeId);
    assert.equal(ticket.saves, 2);
  });
});

test("Service Ticket status operation checks technician assignment changes separately", async () => {
  const ticket = createTicket();
  await withTicketMocks(ticket, async () => {
    const denied = await invoke(updateServiceTicketStatus, {
      auth: auth(["service-tickets.change-status"]),
      params: { id: ticketId },
      body: { technicianId: secondEmployeeId },
    });
    assert.equal(denied.error?.code, "PERMISSION_DENIED");
    assert.equal(ticket.saves, 0);

    const unchanged = await invoke(updateServiceTicketStatus, {
      auth: auth(["service-tickets.change-status"]),
      params: { id: ticketId },
      body: { technicianId: employeeId },
    });
    assert.equal(unchanged.error, undefined);
    assert.equal(ticket.saves, 1);

    const allowed = await invoke(updateServiceTicketStatus, {
      auth: auth(["service-tickets.change-status", "service-tickets.assign"]),
      params: { id: ticketId },
      body: { technicianId: secondEmployeeId },
    });
    assert.equal(allowed.error, undefined);
    assert.equal(ticket.technician, secondEmployeeId);
    assert.equal(ticket.saves, 2);
  });
});

test("Service Ticket creation requires assign permission when a technician is supplied", async () => {
  const result = await invoke(createServiceTicket, {
    auth: auth(["service-tickets.create"]),
    body: { technicianId: employeeId },
  });
  assert.equal(result.error?.code, "PERMISSION_DENIED");
});

test("clearing a legacy User technician link also requires assignment permission", async () => {
  const ticket = createTicket({ technician: null, technicianUserId: "64a000000000000000000005" });
  await withTicketMocks(ticket, async () => {
    const result = await invoke(updateServiceTicket, {
      auth: auth(["service-tickets.edit"]),
      params: { id: ticketId },
      body: { technicianId: null },
    });
    assert.equal(result.error?.code, "PERMISSION_DENIED");
    assert.equal(ticket.saves, 0);
    assert.equal(ticket.technicianUserId, "64a000000000000000000005");
  });
});
