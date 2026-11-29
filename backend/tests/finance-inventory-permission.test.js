import assert from "node:assert/strict";
import { test } from "node:test";
import expenseRoutes from "../routes/expense.routes.js";
import inventoryRoutes from "../routes/inventory.routes.js";
import invoiceRoutes from "../routes/invoice.routes.js";
import paymentRoutes from "../routes/payment.routes.js";
import purchaseOrderRoutes from "../routes/purchaseOrder.routes.js";
import requireAuth from "../middleware/requireAuth.js";
import { isRegisteredPermission } from "../constants/permissions.js";
import Expense from "../models/Expense.js";
import { createExpense, updateExpenseStatus } from "../controllers/expense.controller.js";

const routePermissions = [
  [inventoryRoutes, "/options", "get", "stock-movements.view"],
  [inventoryRoutes, "/stock", "get", "stock-balances.view"],
  [inventoryRoutes, "/movements", "get", "stock-movements.view"],
  [inventoryRoutes, "/movements", "post", "stock-movements.create"],
  [purchaseOrderRoutes, "/options", "get", "purchase-orders.view"],
  [purchaseOrderRoutes, "/", "get", "purchase-orders.view"],
  [purchaseOrderRoutes, "/", "post", "purchase-orders.create"],
  [purchaseOrderRoutes, "/:id/advance", "post", "purchase-orders.advance"],
  [purchaseOrderRoutes, "/:id", "patch", "purchase-orders.edit"],
  [purchaseOrderRoutes, "/:id", "delete", "purchase-orders.delete"],
  [invoiceRoutes, "/options", "get", "invoices.view"],
  [invoiceRoutes, "/", "get", "invoices.view"],
  [invoiceRoutes, "/", "post", "invoices.create"],
  [invoiceRoutes, "/:id/send", "post", "invoices.send"],
  [invoiceRoutes, "/:id", "patch", "invoices.edit"],
  [invoiceRoutes, "/:id", "delete", "invoices.delete"],
  [paymentRoutes, "/options", "get", "payments.view"],
  [paymentRoutes, "/accounts", "get", "payments.view"],
  [paymentRoutes, "/accounts/:projectId/plan", "put", "payments.manage-plans"],
  [paymentRoutes, "/", "post", "payments.create"],
  [expenseRoutes, "/options", "get", "expenses.view"],
  [expenseRoutes, "/receipts", "post", "expenses.upload-receipt"],
  [expenseRoutes, "/", "get", "expenses.view"],
  [expenseRoutes, "/", "post", "expenses.create"],
];

const routeLayerFor = (router, path, method) => {
  const layer = router.stack.find(
    (entry) => entry.route?.path === path && entry.route.methods[method]
  );
  assert.ok(layer, `Expected ${method.toUpperCase()} ${path}`);
  return layer;
};

const permissionMiddlewareFor = (router, path, method) => {
  const routeLayer = routeLayerFor(router, path, method);
  const layer = routeLayer.route.stack.find((entry) => entry.method === method);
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

const invoke = (handler, req) => new Promise((resolve) => {
  handler(req, {
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      resolve({ statusCode: this.statusCode ?? 200, body });
    },
  }, (error) => resolve({ error }));
});

const auth = (permissions, role = "employee", isSuperAdmin = false) => ({
  userId: `${role}-user`,
  role,
  authorizationVerified: true,
  isSuperAdmin,
  permissions,
});

const runExpenseTransition = async (initialStatus, targetStatus, permissions, role = "employee", isSuperAdmin = false) => {
  const originalFindById = Expense.findById;
  let saves = 0;
  const expense = {
    _id: "64a000000000000000000001",
    status: initialStatus,
    async save() { saves += 1; },
  };
  let reads = 0;
  Expense.findById = () => {
    reads += 1;
    if (reads === 1) return expense;
    return {
      populate() { return this; },
      then(resolve, reject) {
        return Promise.resolve({ _id: expense._id, status: expense.status }).then(resolve, reject);
      },
    };
  };

  try {
    const result = await invoke(updateExpenseStatus, {
      auth: auth(permissions, role, isSuperAdmin),
      params: { id: expense._id },
      body: { status: targetStatus },
    });
    return { result, expense, saves };
  } finally {
    Expense.findById = originalFindById;
  }
};

test("finance and inventory routers retain authentication before route permissions", () => {
  for (const router of [
    inventoryRoutes,
    purchaseOrderRoutes,
    invoiceRoutes,
    paymentRoutes,
    expenseRoutes,
  ]) {
    assert.equal(router.stack[0].handle, requireAuth);
  }
});

test("finance and inventory routes accept their exact registered grant and deny a missing grant", async () => {
  for (const [router, path, method, permission] of routePermissions) {
    assert.equal(isRegisteredPermission(permission), true);
    const middleware = permissionMiddlewareFor(router, path, method);
    assert.equal((await runMiddleware(middleware, []))?.code, "PERMISSION_DENIED");
    assert.equal(await runMiddleware(middleware, [permission]), undefined);
  }
});

test("Admin has no route-level bypass and verified Super Admin still bypasses", async () => {
  const middleware = permissionMiddlewareFor(invoiceRoutes, "/:id/send", "post");
  assert.equal((await runMiddleware(middleware, [], "admin"))?.code, "PERMISSION_DENIED");
  assert.equal(await runMiddleware(middleware, [], "super-admin", true), undefined);
});

test("expense receipt permission runs before multer and status remains transition-specific", async () => {
  const receiptRoute = routeLayerFor(expenseRoutes, "/receipts", "post");
  assert.equal(receiptRoute.route.stack[0].handle, permissionMiddlewareFor(expenseRoutes, "/receipts", "post"));

  const statusRoute = routeLayerFor(expenseRoutes, "/:id/status", "patch");
  assert.equal(statusRoute.route.stack.length, 1);
  assert.equal(statusRoute.route.stack[0].handle, updateExpenseStatus);
});

test("attaching receipt metadata during expense creation also requires upload permission", async () => {
  const body = { receipt: { url: "https://example.invalid/receipt.pdf", publicId: "receipt-1", name: "receipt.pdf" } };
  const denied = await invoke(createExpense, {
    auth: auth(["expenses.create"]),
    body,
  });
  assert.equal(denied.error?.code, "PERMISSION_DENIED");

  const allowedByUploadGrant = await invoke(createExpense, {
    auth: auth(["expenses.create", "expenses.upload-receipt"]),
    body,
  });
  assert.equal(allowedByUploadGrant.error?.code, "REQUIRED_FIELDS");
});

test("expense approval, rejection, and payment transitions require only their matching grants", async () => {
  const cases = [
    { from: "pending", to: "approved", permission: "expenses.approve", wrong: "expenses.reject" },
    { from: "pending", to: "rejected", permission: "expenses.reject", wrong: "expenses.approve" },
    { from: "approved", to: "paid", permission: "expenses.mark-paid", wrong: "expenses.approve" },
  ];

  for (const { from, to, permission, wrong } of cases) {
    const denied = await runExpenseTransition(from, to, [wrong]);
    assert.equal(denied.result.error?.code, "PERMISSION_DENIED");
    assert.equal(denied.expense.status, from);
    assert.equal(denied.saves, 0);

    const allowed = await runExpenseTransition(from, to, [permission]);
    assert.equal(allowed.result.error, undefined);
    assert.equal(allowed.expense.status, to);
    assert.equal(allowed.saves, 1);
  }
});

test("invalid expense transitions are rejected and Admin receives no implicit bypass", async () => {
  const invalid = await runExpenseTransition("pending", "paid", []);
  assert.equal(invalid.result.error?.code, "INVALID_TRANSITION");
  assert.equal(invalid.saves, 0);

  const admin = await runExpenseTransition("pending", "approved", [], "admin");
  assert.equal(admin.result.error?.code, "PERMISSION_DENIED");
  assert.equal(admin.saves, 0);
});

test("verified Super Admin bypass remains available for expense transitions", async () => {
  const result = await runExpenseTransition("pending", "approved", [], "super-admin", true);
  assert.equal(result.result.error, undefined);
  assert.equal(result.expense.status, "approved");
  assert.equal(result.saves, 1);
});
