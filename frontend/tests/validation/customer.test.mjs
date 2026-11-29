import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { test } from "node:test";
import ts from "typescript";

const require = createRequire(import.meta.url);

async function loadTsModule(relativePath, aliases = {}) {
  const source = await readFile(new URL(relativePath, import.meta.url), "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const moduleRecord = { exports: {} };
  const localRequire = (name) => Object.hasOwn(aliases, name) ? aliases[name] : require(name);
  new Function("require", "module", "exports", output)(localRequire, moduleRecord, moduleRecord.exports);
  return moduleRecord.exports;
}

const common = await loadTsModule("../../lib/validation/common.ts");
const { customerSchema } = await loadTsModule("../../lib/validation/customer.ts", {
  "@/lib/validation/common": common,
});

const residential = { name: "Asha Verma", phone: "9876543210", type: "Residential" };
const validGstin = "27AAPFU0939F1ZV";

test("customer name and phone are required", () => {
  const parsed = customerSchema.safeParse({});
  assert.equal(parsed.success, false);
  assert.deepEqual(parsed.error.issues.map((issue) => issue.path[0]).sort(), ["name", "phone", "type"]);
});

test("valid residential customers may omit GSTIN", () => {
  const parsed = customerSchema.safeParse(residential);
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.gstin, "");
});

test("valid commercial and industrial customers accept GSTIN", () => {
  for (const type of ["Commercial", "Industrial", "Government", "Mixed"]) {
    assert.equal(customerSchema.safeParse({ ...residential, type, gstin: validGstin }).success, true);
  }
});

test("non-residential workflows require GSTIN", () => {
  for (const type of ["Commercial", "Industrial", "Government", "Mixed"]) {
    const parsed = customerSchema.safeParse({ ...residential, type });
    assert.equal(parsed.success, false);
    assert.ok(parsed.error.issues.some((issue) => issue.path.join(".") === "gstin"));
  }
});

test("supplied GSTIN is validated, trimmed, and uppercased", () => {
  assert.equal(customerSchema.safeParse({ ...residential, gstin: "not-a-gstin" }).success, false);
  const parsed = customerSchema.safeParse({ ...residential, gstin: `  ${validGstin.toLowerCase()}  ` });
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.gstin, validGstin);
});

test("optional fields receive create defaults and existing edit values remain valid", () => {
  const created = customerSchema.safeParse(residential);
  assert.equal(created.success, true);
  assert.equal(created.data.code, "");
  assert.equal(created.data.email, "");
  assert.deepEqual(created.data.billing, { line: "", city: "", state: "Uttar Pradesh", pincode: "" });

  const edited = customerSchema.safeParse({
    ...residential,
    code: "CUS-017",
    address: "12 Market Road",
    billingSame: false,
    billing: { line: "PO Box 12", city: "Agra", state: "Uttar Pradesh", pincode: "282001" },
  });
  assert.equal(edited.success, true);
  assert.equal(edited.data.code, "CUS-017");
  assert.equal(edited.data.billing.city, "Agra");
});

test("customer API mapping and endpoints remain in the existing customer store", async () => {
  const store = await readFile(new URL("../../components/crm/customer-store.tsx", import.meta.url), "utf8");
  assert.match(store, /customerId:\s*customer\.code/);
  assert.match(store, /customerType:\s*customer\.type/);
  assert.match(store, /customerName:\s*customer\.name/);
  assert.match(store, /installationAddress:\s*\{/);
  assert.match(store, /billingSameAsInstallation:\s*customer\.billingSame/);
  assert.match(store, /siteData:\s*\{/);
  assert.match(store, /api\.patch\(`\/masters\/customers\/\$\{customer\.apiId\}`/);
  assert.match(store, /api\.post\("\/masters\/customers"/);
});
