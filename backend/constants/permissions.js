export const CURRENT_PERMISSIONS = Object.freeze([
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
]);

export const FUTURE_PERMISSIONS = Object.freeze([
  "roles.delete",
]);

export const PERMISSIONS = Object.freeze([
  ...CURRENT_PERMISSIONS,
  ...FUTURE_PERMISSIONS,
]);

const permissionSet = new Set(PERMISSIONS);
const permissionFormat = /^[a-z0-9]+(?:-[a-z0-9]+)*\.[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isRegisteredPermission(permission) {
  return typeof permission === "string" && permissionSet.has(permission);
}

export function validatePermissions(input) {
  if (!Array.isArray(input)) {
    return {
      valid: false,
      errors: [{
        code: "not_array",
        message: "Permissions must be provided as an array.",
      }],
    };
  }

  const errors = [];
  const seen = new Set();

  for (let index = 0; index < input.length; index += 1) {
    if (!Object.prototype.hasOwnProperty.call(input, index)) {
      errors.push({
        code: "missing_permission",
        index,
        message: `Permission at index ${index} is missing.`,
      });
      continue;
    }

    const permission = input[index];

    if (typeof permission !== "string") {
      errors.push({
        code: "non_string_permission",
        index,
        message: `Permission at index ${index} must be a string.`,
      });
      continue;
    }

    if (seen.has(permission)) {
      errors.push({
        code: "duplicate_permission",
        index,
        permission,
        message: `Permission "${permission}" is duplicated.`,
      });
    } else {
      seen.add(permission);
    }

    if (!permissionFormat.test(permission)) {
      errors.push({
        code: "malformed_permission",
        index,
        permission,
        message: `Permission "${permission}" must use lowercase resource.action format.`,
      });
      continue;
    }

    if (!permissionSet.has(permission)) {
      errors.push({
        code: "unknown_permission",
        index,
        permission,
        message: `Permission "${permission}" is not registered.`,
      });
    }
  }

  return { valid: errors.length === 0, errors };
}
