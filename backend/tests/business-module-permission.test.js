import assert from "node:assert/strict";
import { test } from "node:test";
import followUpRoutes from "../routes/followUp.routes.js";
import installationTeamRoutes from "../routes/installationTeam.routes.js";
import leadRoutes from "../routes/lead.routes.js";
import quotationRoutes from "../routes/quotation.routes.js";
import siteSurveyRoutes from "../routes/siteSurvey.routes.js";
import solarProjectRoutes from "../routes/solarProject.routes.js";
import subsidyRoutes from "../routes/subsidy.routes.js";
import requireAuth from "../middleware/requireAuth.js";
import { isRegisteredPermission } from "../constants/permissions.js";
import { assertPermission } from "../middleware/requirePermission.js";

const routePermissions = [
  [leadRoutes, "/options", "get", "leads.view"],
  [leadRoutes, "/", "get", "leads.view"],
  [leadRoutes, "/", "post", "leads.create"],
  [leadRoutes, "/:id", "patch", "leads.edit"],
  [leadRoutes, "/:id", "delete", "leads.delete"],
  [followUpRoutes, "/options", "get", "follow-ups.view"],
  [followUpRoutes, "/", "get", "follow-ups.view"],
  [followUpRoutes, "/", "post", "follow-ups.create"],
  [followUpRoutes, "/:id", "patch", "follow-ups.edit"],
  [followUpRoutes, "/:id", "delete", "follow-ups.delete"],
  [quotationRoutes, "/", "get", "quotations.view"],
  [quotationRoutes, "/", "post", "quotations.create"],
  [quotationRoutes, "/:id", "patch", "quotations.edit"],
  [quotationRoutes, "/:id", "delete", "quotations.delete"],
  [siteSurveyRoutes, "/options", "get", "site-surveys.view"],
  [siteSurveyRoutes, "/", "get", "site-surveys.view"],
  [siteSurveyRoutes, "/", "post", "site-surveys.create"],
  [siteSurveyRoutes, "/:id", "patch", "site-surveys.edit"],
  [siteSurveyRoutes, "/:id", "delete", "site-surveys.delete"],
  [solarProjectRoutes, "/options", "get", "solar-projects.view"],
  [solarProjectRoutes, "/", "get", "solar-projects.view"],
  [solarProjectRoutes, "/", "post", "solar-projects.create"],
  [solarProjectRoutes, "/:id", "patch", "solar-projects.edit"],
  [solarProjectRoutes, "/:id", "delete", "solar-projects.delete"],
  [subsidyRoutes, "/options", "get", "subsidy-applications.view"],
  [subsidyRoutes, "/", "get", "subsidy-applications.view"],
  [subsidyRoutes, "/", "post", "subsidy-applications.create"],
  [subsidyRoutes, "/:id", "patch", "subsidy-applications.edit"],
  [subsidyRoutes, "/:id", "delete", "subsidy-applications.delete"],
  [installationTeamRoutes, "/options", "get", "installation-teams.view"],
  [installationTeamRoutes, "/", "get", "installation-teams.view"],
  [installationTeamRoutes, "/", "post", "installation-teams.create"],
  [installationTeamRoutes, "/:id", "patch", "installation-teams.edit"],
  [installationTeamRoutes, "/:id", "delete", "installation-teams.delete"],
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

const runMiddleware = (middleware, permissions, role = "employee") => new Promise((resolve) => {
  middleware({
    auth: {
      userId: `${role}-user`,
      role,
      authorizationVerified: true,
      isSuperAdmin: false,
      permissions,
    },
  }, {}, resolve);
});

test("business module routers retain requireAuth before route-level permissions", () => {
  for (const router of [
    leadRoutes,
    followUpRoutes,
    quotationRoutes,
    siteSurveyRoutes,
    solarProjectRoutes,
    subsidyRoutes,
    installationTeamRoutes,
  ]) {
    assert.equal(router.stack[0].handle, requireAuth);
  }
});

test("every business route accepts its exact permission and denies a missing grant", async () => {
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
    assert.equal(
      granted,
      undefined,
      `${method.toUpperCase()} ${path} should accept ${permission}`
    );
  }
});

test("operation-level permissions are registered and require an exact grant", () => {
  const operationPermissions = [
    "leads.assign",
    "follow-ups.assign",
    "follow-ups.change-status",
    "quotations.change-status",
    "site-surveys.assign",
    "site-surveys.change-status",
    "solar-projects.assign",
    "solar-projects.change-stage",
    "subsidy-applications.assign",
    "subsidy-applications.change-stage",
    "installation-teams.assign",
  ];

  for (const permission of operationPermissions) {
    assert.equal(isRegisteredPermission(permission), true);
    assert.doesNotThrow(() => assertPermission({
      auth: {
        userId: "employee-user",
        authorizationVerified: true,
        isSuperAdmin: false,
        permissions: [permission],
      },
    }, permission));
  }
});

test("Admin has no implicit permission bypass and verified Super Admin still bypasses", async () => {
  const middleware = routePermissionMiddleware(leadRoutes, "/", "post");

  const adminResult = await runMiddleware(middleware, [], "admin");
  assert.equal(adminResult?.code, "PERMISSION_DENIED");

  const superAdminResult = await new Promise((resolve) => {
    middleware({
      auth: {
        userId: "super-admin-user",
        role: "super-admin",
        authorizationVerified: true,
        isSuperAdmin: true,
        permissions: [],
      },
    }, {}, resolve);
  });
  assert.equal(superAdminResult, undefined);
});
