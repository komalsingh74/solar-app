import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CURRENT_PERMISSIONS,
  FUTURE_PERMISSIONS,
  PERMISSIONS,
  isRegisteredPermission,
  validatePermissions,
} from "../constants/permissions.js";

const permissionPattern =
  /^[a-z0-9]+(?:-[a-z0-9]+)*\.[a-z0-9]+(?:-[a-z0-9]+)*$/;

const expectedCurrentPermissions = [
  "customers.view",
  "customers.create",
  "customers.edit",
  "customers.delete",
  "customers.upload-documents",
  "items.view",
  "items.create",
  "items.edit",
  "items.delete",
  "product-categories.view",
  "lead-sources.view",
  "lead-sources.create",
  "lead-sources.edit",
  "lead-sources.delete",
  "suppliers.view",
  "suppliers.create",
  "suppliers.edit",
  "suppliers.delete",
  "warehouses.view",
  "warehouses.create",
  "warehouses.edit",
  "warehouses.delete",
  "expense-categories.view",
  "expense-categories.create",
  "expense-categories.edit",
  "expense-categories.delete",
  "employees.view",
  "employees.create",
  "employees.edit",
  "employees.deactivate",
  "leads.view",
  "leads.create",
  "leads.edit",
  "leads.delete",
  "leads.assign",
  "follow-ups.view",
  "follow-ups.create",
  "follow-ups.edit",
  "follow-ups.delete",
  "follow-ups.assign",
  "follow-ups.change-status",
  "quotations.view",
  "quotations.create",
  "quotations.edit",
  "quotations.delete",
  "quotations.change-status",
  "site-surveys.view",
  "site-surveys.create",
  "site-surveys.edit",
  "site-surveys.delete",
  "site-surveys.assign",
  "site-surveys.change-status",
  "solar-projects.view",
  "solar-projects.create",
  "solar-projects.edit",
  "solar-projects.delete",
  "solar-projects.assign",
  "solar-projects.change-stage",
  "subsidy-applications.view",
  "subsidy-applications.create",
  "subsidy-applications.edit",
  "subsidy-applications.delete",
  "subsidy-applications.assign",
  "subsidy-applications.change-stage",
  "installation-teams.view",
  "installation-teams.create",
  "installation-teams.edit",
  "installation-teams.delete",
  "installation-teams.assign",
  "stock-balances.view",
  "stock-movements.view",
  "stock-movements.create",
  "purchase-orders.view",
  "purchase-orders.create",
  "purchase-orders.edit",
  "purchase-orders.delete",
  "purchase-orders.advance",
  "invoices.view",
  "invoices.create",
  "invoices.edit",
  "invoices.delete",
  "invoices.send",
  "payments.view",
  "payments.create",
  "payments.manage-plans",
  "expenses.view",
  "expenses.create",
  "expenses.approve",
  "expenses.reject",
  "expenses.mark-paid",
  "expenses.upload-receipt",
  "service-tickets.view",
  "service-tickets.create",
  "service-tickets.edit",
  "service-tickets.delete",
  "service-tickets.assign",
  "service-tickets.change-status",
  "amcs.view",
  "amcs.create",
  "amcs.edit",
  "amcs.delete",
  "amcs.log-visit",
  "amcs.renew",
  "warranties.view",
  "warranties.create",
  "warranties.edit",
  "warranties.delete",
  "calls.view",
  "calls.lookup",
  "ivr-settings.view",
  "ivr-settings.edit",
  "uploads.upload-image",
  "users.view",
  "users.create",
  "users.edit",
  "users.change-status",
  "users.assign-role",
  "roles.view",
  "roles.create",
  "roles.edit",
  "roles.manage-permissions",
  "roles.change-status",
];

const expectedFuturePermissions = [
  "roles.delete",
];

test("registry exactly matches the approved current and future permission lists", () => {
  assert.equal(expectedCurrentPermissions.length, 122);
  assert.equal(expectedFuturePermissions.length, 1);
  assert.deepEqual(CURRENT_PERMISSIONS, expectedCurrentPermissions);
  assert.deepEqual(FUTURE_PERMISSIONS, expectedFuturePermissions);
  assert.deepEqual(PERMISSIONS, [
    ...expectedCurrentPermissions,
    ...expectedFuturePermissions,
  ]);
});

test("all registered permissions use the exact resource.action format and are unique", () => {
  assert.equal(new Set(PERMISSIONS).size, PERMISSIONS.length);
  assert.ok(PERMISSIONS.every((permission) => permissionPattern.test(permission)));
  assert.ok(PERMISSIONS.every((permission) => !permission.includes(":")));
  assert.ok(PERMISSIONS.every((permission) => !permission.includes("*")));
  assert.deepEqual(PERMISSIONS, [...CURRENT_PERMISSIONS, ...FUTURE_PERMISSIONS]);
});

test("current and future permissions are separately registered", () => {
  assert.ok(CURRENT_PERMISSIONS.length > 0);
  assert.ok(FUTURE_PERMISSIONS.length > 0);
  assert.ok(CURRENT_PERMISSIONS.every(isRegisteredPermission));
  assert.ok(FUTURE_PERMISSIONS.every(isRegisteredPermission));
  assert.ok(FUTURE_PERMISSIONS.every(
    (permission) => !CURRENT_PERMISSIONS.includes(permission)
  ));
  assert.equal(isRegisteredPermission("roles.manage-permissions"), true);
  assert.equal(isRegisteredPermission("users.assign-role"), true);
  assert.ok(CURRENT_PERMISSIONS.includes("users.assign-role"));
  assert.ok(!FUTURE_PERMISSIONS.includes("users.assign-role"));
  assert.equal(isRegisteredPermission("users.view"), true);
});

test("isRegisteredPermission requires an exact registered string", () => {
  assert.equal(isRegisteredPermission("leads.view"), true);
  assert.equal(isRegisteredPermission("Leads.view"), false);
  assert.equal(isRegisteredPermission("leads:view"), false);
  assert.equal(isRegisteredPermission("leads.*"), false);
  assert.equal(isRegisteredPermission("leads.archive"), false);
  assert.equal(isRegisteredPermission(null), false);
});

test("validatePermissions accepts canonical permission arrays without changing input", () => {
  const permissions = ["leads.view", "leads.assign"];
  const result = validatePermissions(permissions);

  assert.deepEqual(result, { valid: true, errors: [] });
  assert.deepEqual(permissions, ["leads.view", "leads.assign"]);
  assert.deepEqual(validatePermissions([]), { valid: true, errors: [] });
});

test("validatePermissions reports malformed, unknown, duplicate, and non-string entries", () => {
  const result = validatePermissions([
    "leads:view",
    "Leads.view",
    "leads.*",
    "leads.archive",
    "leads.view",
    "leads.view",
    42,
  ]);

  assert.equal(result.valid, false);
  assert.deepEqual(result.errors.map((error) => error.code), [
    "malformed_permission",
    "malformed_permission",
    "malformed_permission",
    "unknown_permission",
    "duplicate_permission",
    "non_string_permission",
  ]);
  assert.ok(result.errors.every((error) => typeof error.message === "string"));
});

test("validatePermissions rejects non-array input with a structured error", () => {
  const result = validatePermissions("leads.view");

  assert.equal(result.valid, false);
  assert.deepEqual(result.errors, [{
    code: "not_array",
    message: "Permissions must be provided as an array.",
  }]);
});

test("validatePermissions rejects missing sparse-array slots", () => {
  const permissions = [];
  permissions.length = 2;
  permissions[1] = "leads.view";

  const result = validatePermissions(permissions);

  assert.equal(result.valid, false);
  assert.deepEqual(result.errors, [{
    code: "missing_permission",
    index: 0,
    message: "Permission at index 0 is missing.",
  }]);
});
