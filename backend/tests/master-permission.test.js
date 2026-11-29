import assert from "node:assert/strict";
import { test } from "node:test";
import { CURRENT_PERMISSIONS } from "../constants/permissions.js";
import masterRoutes from "../routes/master.routes.js";
import requireAuth from "../middleware/requireAuth.js";
import requirePermission from "../middleware/requirePermission.js";

const check = (auth, permission) => new Promise((resolve) => {
  requirePermission(permission)(
    { auth },
    {},
    resolve
  );
});

const routePermissions = [
  ["/product-categories", "get", "product-categories.view"],
  ["/customers", "get", "customers.view"],
  ["/customers", "post", "customers.create"],
  ["/customers/:id", "get", "customers.view"],
  ["/customers/:id", "patch", "customers.edit"],
  ["/customers/:id", "delete", "customers.delete"],
  ["/customers/:id/documents", "post", "customers.upload-documents"],
  ["/customers/:id/documents/:documentId/content", "get", "customers.view"],
  ["/items", "get", "items.view"],
  ["/items", "post", "items.create"],
  ["/items/:id", "get", "items.view"],
  ["/items/:id", "patch", "items.edit"],
  ["/items/:id", "delete", "items.delete"],
  ...["lead-sources", "suppliers", "warehouses", "expense-categories"].flatMap((resource) => [
    [`/${resource}`, "get", `${resource}.view`],
    [`/${resource}`, "post", `${resource}.create`],
    [`/${resource}/:id`, "get", `${resource}.view`],
    [`/${resource}/:id`, "patch", `${resource}.edit`],
    [`/${resource}/:id`, "delete", `${resource}.delete`],
  ]),
];

const routePermissionMiddleware = (path, method) => {
  const routeLayer = masterRoutes.stack.find(
    (layer) => layer.route?.path === path && layer.route.methods[method]
  );
  assert.ok(routeLayer, `Expected ${method.toUpperCase()} ${path} to be registered`);

  const permissionLayer = routeLayer.route.stack.find(
    (layer) => layer.method === method
  );
  assert.ok(permissionLayer, `Expected ${method.toUpperCase()} ${path} permission middleware`);
  return permissionLayer.handle;
};

const runMiddleware = (middleware, auth) => new Promise((resolve) => {
  middleware({ auth }, {}, resolve);
});

test("master routes retain authentication before operation-level permissions", () => {
  assert.equal(masterRoutes.stack[0].handle, requireAuth);
});

test("each master route operation requires its exact registered permission", async () => {
  for (const [path, method, permission] of routePermissions) {
    assert.ok(CURRENT_PERMISSIONS.includes(permission), `${permission} must be current`);

    const middleware = routePermissionMiddleware(path, method);
    const denied = await runMiddleware(middleware, {
      userId: "employee",
      authorizationVerified: true,
      isSuperAdmin: false,
      permissions: [],
    });
    assert.equal(
      denied?.code,
      "PERMISSION_DENIED",
      `${method.toUpperCase()} ${path} should deny a missing ${permission} grant`
    );

    const granted = await runMiddleware(middleware, {
      userId: "employee",
      authorizationVerified: true,
      isSuperAdmin: false,
      permissions: [permission],
    });
    assert.equal(
      granted,
      undefined,
      `${method.toUpperCase()} ${path} should accept ${permission}`
    );
  }
});

test("product categories require product-categories.view rather than items.view", async () => {
  const middleware = routePermissionMiddleware("/product-categories", "get");

  const itemGrant = await runMiddleware(middleware, {
    userId: "employee",
    authorizationVerified: true,
    isSuperAdmin: false,
    permissions: ["items.view"],
  });
  assert.equal(itemGrant?.code, "PERMISSION_DENIED");

  const categoryGrant = await runMiddleware(middleware, {
    userId: "employee",
    authorizationVerified: true,
    isSuperAdmin: false,
    permissions: ["product-categories.view"],
  });
  assert.equal(categoryGrant, undefined);
});

test("master routes preserve verified Super Admin bypass and no Admin bypass", async () => {
  const middleware = routePermissionMiddleware("/customers/:id", "delete");

  const adminResult = await runMiddleware(middleware, {
    userId: "admin",
    role: "admin",
    authorizationVerified: true,
    isSuperAdmin: false,
    permissions: [],
  });
  assert.equal(adminResult?.code, "PERMISSION_DENIED");

  const superAdminResult = await runMiddleware(middleware, {
    userId: "super-admin",
    role: "super-admin",
    authorizationVerified: true,
    isSuperAdmin: true,
    permissions: [],
  });
  assert.equal(superAdminResult, undefined);
});

test("permissions require an exact role grant; Admin has no implicit bypass", async () => {
  assert.equal(
    await check({
      userId: "admin",
      roleId: "admin-role",
      role: "admin",
      permissions: ["customers.view"],
      authorizationVerified: true,
      isSuperAdmin: false,
    }, "customers.view"),
    undefined
  );

  const denied = await check({
    userId: "admin",
    roleId: "admin-role",
    role: "admin",
    permissions: [],
    authorizationVerified: true,
    isSuperAdmin: false,
  }, "customers.view");
  assert.equal(denied.statusCode, 403);
  assert.equal(denied.code, "PERMISSION_DENIED");
});

test("only verified Super Admin context bypasses explicit permissions", async () => {
  assert.equal(
    await check({
      userId: "super-admin",
      roleId: "super-admin-role",
      role: "super-admin",
      permissions: [],
      authorizationVerified: true,
      isSuperAdmin: true,
    }, "customers.delete"),
    undefined
  );

  const denied = await check({
    userId: "employee",
    roleId: "employee-role",
    role: "employee",
    permissions: [],
    authorizationVerified: true,
    isSuperAdmin: false,
  }, "customers.delete");
  assert.equal(denied.statusCode, 403);
  assert.equal(denied.code, "PERMISSION_DENIED");
});

test("permission middleware rejects requests without authenticated DB context", async () => {
  const denied = await check(null, "customers.view");
  assert.equal(denied.statusCode, 401);
  assert.equal(denied.code, "AUTH_REQUIRED");

  const unverified = await check({
    userId: "employee",
    roleId: "employee-role",
    role: "employee",
    permissions: ["customers.view"],
    authorizationVerified: false,
    isSuperAdmin: false,
  }, "customers.view");
  assert.equal(unverified.statusCode, 401);
  assert.equal(unverified.code, "AUTH_REQUIRED");
});
