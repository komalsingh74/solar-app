import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import ts from "typescript";
const require = createRequire(import.meta.url);
async function load(path) { const src = await readFile(new URL(path, import.meta.url), "utf8"); const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText; const mod = { exports: {} }; new Function("require", "module", "exports", js)((name) => name === "@/lib/validation/common" ? require("../../lib/validation/common.ts") : require(name), mod, mod.exports); return mod.exports; }
const { paymentSchema, paymentPlanSchema, expenseSchema } = await load("../../lib/validation/finance.ts");
test("Phase 9 schemas cover payments, plans and expenses", () => {
  const p = { account: "project", amount: "1", mode: "UPI", date: "2026-11-23", ref: "UTR" };
  assert.equal(paymentSchema.safeParse(p).success, true, JSON.stringify(paymentSchema.safeParse(p))); assert.equal(paymentSchema.safeParse({ ...p, amount: "0" }).success, false); assert.equal(paymentSchema.safeParse({ ...p, amount: "-1" }).success, false); assert.equal(paymentSchema.safeParse({ ...p, date: "2026-02-30" }).success, false); assert.equal(paymentSchema.safeParse({ ...p, account: "" }).success, false);
  const plan = { account: "project", type: "Finance", total: "100", advance: "0", loan: "100", provider: "Bank", appNo: "", count: "6", first: "2026-11-23" }; assert.equal(paymentPlanSchema.safeParse(plan).success, true); assert.equal(paymentPlanSchema.safeParse({ ...plan, advance: "-1" }).success, false); assert.equal(paymentPlanSchema.safeParse({ ...plan, count: "1" }).success, false); assert.equal(paymentPlanSchema.safeParse({ ...plan, first: "bad" }).success, false);
  const expense = { title: "Parts", amount: "1", date: "2026-11-23", category: "cat", paidTo: "", mode: "Cash", project: "" }; assert.equal(expenseSchema.safeParse(expense).success, true); assert.equal(expenseSchema.safeParse({ ...expense, amount: 0 }).success, false); assert.equal(expenseSchema.safeParse({ ...expense, title: " " }).success, false); assert.equal(expenseSchema.safeParse({ ...expense, date: "bad" }).success, false);
});
test("Phase 9 API form mappings are retained", async () => { const page = await readFile(new URL("../../app/(dashboard)/payment-outstanding/page.tsx", import.meta.url), "utf8"); assert.match(page, /api\.post\("\/payments"/); assert.match(page, /projectId:\s*payTarget\.id/); assert.match(page, /api\.put\(`\/payments\/accounts\/\$\{planTarget\.id\}\/plan`/); const expense = await readFile(new URL("../../app/(dashboard)/expenses/page.tsx", import.meta.url), "utf8"); assert.match(expense, /api\.post\("\/expenses"/); assert.match(expense, /expenseDate:/); });
