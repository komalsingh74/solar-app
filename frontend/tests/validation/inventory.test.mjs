import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { test } from "node:test";
import ts from "typescript";

const require = createRequire(import.meta.url);
async function load(path) {
  const source = await readFile(new URL(path, import.meta.url), "utf8");
  const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const record = { exports: {} };
  new Function("require", "module", "exports", output)((name) => require(name), record, record.exports);
  return record.exports;
}
const [{ inventoryMovementSchema }, { purchaseOrderSchema }] = await Promise.all([
  load("../../lib/validation/inventory.ts"), load("../../lib/validation/purchase-order.ts"),
]);

test("inventory movement enforces type, active selectors, positive quantity, date, source and project rules", () => {
  const valid = { type: "Received", item: "item-id", qty: "1", from: "", to: "warehouse-id", projectId: "", ref: "", date: "2026-11-23" };
  assert.equal(inventoryMovementSchema.safeParse({}).success, false);
  assert.equal(inventoryMovementSchema.safeParse(valid).success, true);
  assert.equal(inventoryMovementSchema.safeParse({ ...valid, type: "Issued", from: "warehouse-a", projectId: "project-id" }).success, true);
  assert.equal(inventoryMovementSchema.safeParse({ ...valid, type: "Returned", from: "warehouse-a", projectId: "project-id" }).success, true);
  assert.equal(inventoryMovementSchema.safeParse({ ...valid, type: "Issued", from: "", projectId: "project-id" }).success, false);
  assert.equal(inventoryMovementSchema.safeParse({ ...valid, qty: 0 }).success, false);
  assert.equal(inventoryMovementSchema.safeParse({ ...valid, qty: "" }).success, false);
  assert.equal(inventoryMovementSchema.safeParse({ ...valid, item: "" }).success, false);
  assert.equal(inventoryMovementSchema.safeParse({ ...valid, to: "" }).success, false);
  assert.equal(inventoryMovementSchema.safeParse({ ...valid, type: "Transfer", from: "" }).success, false);
  assert.equal(inventoryMovementSchema.safeParse({ ...valid, type: "Issued", from: "warehouse-id", projectId: "" }).success, false);
  assert.equal(inventoryMovementSchema.safeParse({ ...valid, type: "Returned", from: "warehouse-id", projectId: "" }).success, false);
  assert.equal(inventoryMovementSchema.safeParse({ ...valid, type: "Transfer", from: "warehouse-id" }).success, false);
  assert.equal(inventoryMovementSchema.safeParse({ ...valid, date: "not-a-date" }).success, false);
});

test("purchase order requires suppliers, warehouse, date and between one and 100 valid lines", () => {
  const valid = { supplier: "supplier-id", warehouse: "warehouse-id", expected: "2026-11-30", lines: [{ itemId: "item-id", quantity: 1, rate: 0 }] };
  assert.equal(purchaseOrderSchema.safeParse({}).success, false);
  assert.equal(purchaseOrderSchema.safeParse(valid).success, true);
  assert.equal(purchaseOrderSchema.safeParse({ ...valid, lines: [] }).success, false);
  assert.equal(purchaseOrderSchema.safeParse({ ...valid, lines: Array.from({ length: 101 }, () => valid.lines[0]) }).success, false);
  assert.equal(purchaseOrderSchema.safeParse({ ...valid, lines: [{ ...valid.lines[0], quantity: 0 }] }).success, false);
  assert.equal(purchaseOrderSchema.safeParse({ ...valid, lines: [{ ...valid.lines[0], rate: -1 }] }).success, false);
  assert.equal(purchaseOrderSchema.safeParse({ ...valid, expected: "bad" }).success, false);
});

test("purchase form retains existing endpoints and payload keys", async () => {
  const page = await readFile(new URL("../../app/(dashboard)/purchase/page.tsx", import.meta.url), "utf8");
  assert.match(page, /api\.post\("\/purchase-orders", payload\)/);
  assert.match(page, /api\.patch\(`\/purchase-orders\/\$\{order\.id\}`, payload\)/);
  assert.match(page, /supplierId:\s*values\.supplier/);
  assert.match(page, /warehouseId:\s*values\.warehouse/);
  assert.match(page, /expectedAt:\s*values\.expected/);
});

test("inventory form uses RHF/Zod and preserves the movement endpoint and request mapping", async () => {
  const page = await readFile(new URL("../../app/(dashboard)/inventory-stock/page.tsx", import.meta.url), "utf8");
  assert.match(page, /zodResolver\(inventoryMovementSchema\)/);
  assert.match(page, /form\.handleSubmit\(async \(values\)/);
  assert.match(page, /api\.post\("\/inventory\/movements"/);
  assert.match(page, /itemId:\s*selectedItem\.id/);
  assert.match(page, /fromWarehouseId:\s*needFrom\(values\.type\)\s*\?\s*values\.from\s*\|\|\s*null\s*:\s*null/);
  assert.match(page, /toWarehouseId:\s*values\.to/);
  assert.match(page, /projectId:\s*values\.projectId\s*\|\|\s*null/);
  assert.match(page, /movementDate:\s*values\.date/);
});
