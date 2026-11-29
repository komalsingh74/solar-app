import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { test } from "node:test";
import ts from "typescript";

const require = createRequire(import.meta.url);
async function loadTsModule(path, aliases = {}) {
  const source = await readFile(new URL(path, import.meta.url), "utf8");
  const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const moduleRecord = { exports: {} };
  new Function("require", "module", "exports", output)((name) => Object.hasOwn(aliases, name) ? aliases[name] : require(name), moduleRecord, moduleRecord.exports);
  return moduleRecord.exports;
}

const common = await loadTsModule("../../lib/validation/common.ts");
const load = (path) => loadTsModule(path, { "@/lib/validation/common": common, "./common": common });
const [{ productSchema }, { warehouseSchema }, { expenseCategorySchema }, { leadSourceSchema }, { leadSchema }, { followUpSchema }, { supplierSchema }] = await Promise.all([
  load("../../lib/validation/product.ts"), load("../../lib/validation/warehouse.ts"), load("../../lib/validation/expense-category.ts"),
  load("../../lib/validation/lead-source.ts"), load("../../lib/validation/lead.ts"), load("../../lib/validation/follow-up.ts"), load("../../lib/validation/supplier.ts"),
]);

test("Supplier schema smoke check still requires supplier name and accepts valid GSTIN", () => {
  assert.equal(supplierSchema.safeParse({}).success, false);
  assert.equal(supplierSchema.safeParse({ name: "Supplier", gstin: "27AAPFU0939F1ZV" }).success, true);
});

test("Product requires name, SKU, category and unit; defaults and payload fields remain as configured", () => {
  assert.equal(productSchema.safeParse({}).success, false);
  const parsed = productSchema.safeParse({ name: " Panel ", sku: "pnl-540", category: "Solar panel", unit: "Nos" });
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.sku, "PNL-540");
  assert.equal(parsed.data.price, 0);
  assert.equal(parsed.data.gst, "5%");
  assert.equal(parsed.data.minStock, 0);
  assert.equal(productSchema.safeParse({ name: "A", sku: "A", category: "C", unit: "Nos", price: -1 }).success, false);
});

test("Warehouse enforces backend name limit and leaves optional address fields optional", () => {
  assert.equal(warehouseSchema.safeParse({}).success, false);
  const parsed = warehouseSchema.safeParse({ name: "North site" });
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.address, "");
  assert.equal(warehouseSchema.safeParse({ name: "x".repeat(101) }).success, false);
});

test("Expense categories require name and group while budget cannot be negative", () => {
  assert.equal(expenseCategorySchema.safeParse({ name: "Travel" }).success, false);
  const parsed = expenseCategorySchema.safeParse({ name: "Travel", group: "Operations" });
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.budget, 0);
  assert.equal(expenseCategorySchema.safeParse({ name: "Travel", group: "Ops", budget: -1 }).success, false);
});

test("Lead source requires name and accepts the backend channel enum", () => {
  assert.equal(leadSourceSchema.safeParse({}).success, false);
  assert.equal(leadSourceSchema.safeParse({ name: "Web" }).success, true);
  assert.equal(leadSourceSchema.safeParse({ name: "Web", channel: "Partner" }).success, true);
});

test("Lead requires name and phone, supports optional values, and requires a reason only when Lost", () => {
  assert.equal(leadSchema.safeParse({}).success, false);
  assert.equal(leadSchema.safeParse({ name: "Asha", phone: "98765 43210" }).success, true);
  assert.equal(leadSchema.safeParse({ name: "Asha", phone: "98765 43210", stage: "Lost" }).success, false);
  assert.equal(leadSchema.safeParse({ name: "Asha", phone: "98765 43210", stage: "Lost", lostReason: "Price too high" }).success, true);
  assert.equal(leadSchema.safeParse({ name: "Asha", phone: "98765 43210", kw: "-1" }).success, false);
});

test("Follow-up requires title, linked record name and due date; optional assignment and notes remain optional", () => {
  const base = { title: "Call back", linkName: "Asha", due: "2026-11-24" };
  assert.equal(followUpSchema.safeParse({}).success, false);
  const parsed = followUpSchema.safeParse(base);
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.assigneeId, "");
  assert.equal(followUpSchema.safeParse({ ...base, due: "" }).success, false);
  assert.equal(followUpSchema.safeParse({ ...base, linkKind: "Invalid" }).success, false);
});

test("master request endpoints and existing form payload mappings are retained", async () => {
  const [product, warehouse, expense, source, leads, tasks] = await Promise.all([
    "../../app/(dashboard)/master/product-item/page.tsx", "../../app/(dashboard)/master/warehouse-stock-location/page.tsx",
    "../../app/(dashboard)/master/expanse-category/expense-category-client.tsx", "../../app/(dashboard)/master/lead-source/lead-source-client.tsx",
    "../../app/(dashboard)/leads/page.tsx", "../../app/(dashboard)/follow-ups-my-task/page.tsx",
  ].map((path) => readFile(new URL(path, import.meta.url), "utf8")));
  assert.match(product, /itemName:\s*row\.name/); assert.match(product, /categoryName:\s*row\.category/);
  assert.match(warehouse, /locationName:\s*row\.name/); assert.match(expense, /categoryName:\s*row\.name/);
  assert.match(source, /sourceName:\s*row\.name/); assert.match(leads, /leadToApi\(draft, includeAssignment\)/);
  assert.match(leads, /api\.post\("\/leads"/); assert.match(tasks, /dueAt,/); assert.match(tasks, /assignedTo:/);
});
