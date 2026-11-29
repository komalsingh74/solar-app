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
const load = (path) => loadTsModule(path, { "@/lib/validation/common": common });
const [{ quotationSchema }, { invoiceSchema }, { siteSurveySchema }, { projectSchema }, { subsidySchema }] = await Promise.all([
  load("../../lib/validation/quotation.ts"), load("../../lib/validation/invoice.ts"), load("../../lib/validation/site-survey.ts"),
  load("../../lib/validation/project.ts"), load("../../lib/validation/subsidy.ts"),
]);

test("quotation validates reference, minimum capacity, valid phase, validity and at least one valid line", () => {
  assert.equal(quotationSchema.safeParse({}).success, false);
  const valid = { id: "", no: "New", customerId: "cust-id", customer: "Asha", kw: 3, phase: "Single phase", items: [{ id: "item-id", name: "Panel", qty: 1, rate: 0 }], discount: 0, gst: 5, validDays: 15, status: "Draft", date: "2026-11-24", notes: "" };
  assert.equal(quotationSchema.safeParse(valid).success, true);
  assert.equal(quotationSchema.safeParse({ ...valid, customerId: "" }).success, false);
  assert.equal(quotationSchema.safeParse({ ...valid, kw: 0.09 }).success, false);
  assert.equal(quotationSchema.safeParse({ ...valid, phase: "Other" }).success, false);
  assert.equal(quotationSchema.safeParse({ ...valid, validDays: 0 }).success, false);
  assert.equal(quotationSchema.safeParse({ ...valid, items: [] }).success, false);
  assert.equal(quotationSchema.safeParse({ ...valid, items: [{ id: "", qty: 0, rate: -1 }] }).success, false);
  assert.equal(quotationSchema.safeParse({ ...valid, items: [valid.items[0], { id: "item-2", qty: 2, rate: 10 }] }).success, true);
  assert.equal(quotationSchema.safeParse({ ...valid, discount: 101 }).success, false);
  assert.equal(quotationSchema.safeParse({ ...valid, gst: 101 }).success, false);
});

test("invoice validates active-customer reference, dates, taxable amount and GST; project stays optional", () => {
  const valid = { customer: "customer-id", project: "", type: "Tax invoice", taxable: "1000", gstRate: "5", issued: "2026-11-20", due: "2026-11-25" };
  assert.equal(invoiceSchema.safeParse({}).success, false);
  assert.equal(invoiceSchema.safeParse(valid).success, true);
  assert.equal(invoiceSchema.safeParse({ ...valid, customer: "" }).success, false);
  assert.equal(invoiceSchema.safeParse({ ...valid, issued: "bad" }).success, false);
  assert.equal(invoiceSchema.safeParse({ ...valid, due: "2026-11-19" }).success, false);
  assert.equal(invoiceSchema.safeParse({ ...valid, taxable: "-1" }).success, false);
  assert.equal(invoiceSchema.safeParse({ ...valid, gstRate: "101" }).success, false);
});

test("site survey requires customer, engineer, phone, address, valid visit date/time; cancellation is conditional", () => {
  const valid = { id: "", customerId: "customer-id", engineerId: "employee-id", phone: "9876543210", address: "Agra", date: "2026-11-25", time: "11:00", status: "Scheduled", cancelReason: "", roofType: "RCC", roofArea: "", shadow: "None", load: "", phase: "Single phase", units: "", notes: "", checklist: {}, photos: [] };
  assert.equal(siteSurveySchema.safeParse({}).success, false);
  assert.equal(siteSurveySchema.safeParse(valid).success, true);
  for (const field of ["customerId", "engineerId", "phone", "address", "date", "time"]) assert.equal(siteSurveySchema.safeParse({ ...valid, [field]: "" }).success, false);
  assert.equal(siteSurveySchema.safeParse({ ...valid, status: "Cancelled" }).success, false);
  assert.equal(siteSurveySchema.safeParse({ ...valid, status: "Cancelled", cancelReason: "Customer unavailable" }).success, true);
  assert.equal(siteSurveySchema.safeParse({ ...valid, phone: "123" }).success, false);
  assert.equal(siteSurveySchema.safeParse({ ...valid, photos: Array.from({ length: 13 }, (_, i) => ({ id: String(i), name: "photo", src: "data:image/jpeg;base64,abc", lat: null, lng: null, source: "none" })) }).success, false);
});

test("solar project validates customer, capacity, stage, dates and site address", () => {
  const valid = { id: "", customerId: "customer-id", surveyId: "", engineerId: "", teamId: "", location: "Agra", kw: "5", stage: "Survey approved", start: "2026-11-20", target: "2026-11-25", netMeter: "Not applied", subsidy: "Not applicable", notes: "" };
  assert.equal(projectSchema.safeParse({}).success, false);
  assert.equal(projectSchema.safeParse(valid).success, true);
  assert.equal(projectSchema.safeParse({ ...valid, customerId: "" }).success, false);
  assert.equal(projectSchema.safeParse({ ...valid, kw: "0.09" }).success, false);
  assert.equal(projectSchema.safeParse({ ...valid, stage: "Unknown" }).success, false);
  assert.equal(projectSchema.safeParse({ ...valid, target: "2026-11-19" }).success, false);
  assert.equal(projectSchema.safeParse({ ...valid, location: " " }).success, false);
});

test("subsidy requires customer, scheme, stage and DISCOM; capacity and amount limits are enforced", () => {
  const valid = { customer: "customer-id", project: "", owner: "", kw: "3", scheme: "PM Surya Ghar", stage: "Documents", discom: "PVVNL", appNo: "", subsidy: "0" };
  assert.equal(subsidySchema.safeParse({}).success, false);
  assert.equal(subsidySchema.safeParse(valid).success, true);
  for (const field of ["customer", "scheme", "stage", "discom"]) assert.equal(subsidySchema.safeParse({ ...valid, [field]: "" }).success, false);
  assert.equal(subsidySchema.safeParse({ ...valid, kw: "0.09" }).success, false);
  assert.equal(subsidySchema.safeParse({ ...valid, subsidy: "-1" }).success, false);
});

test("sales and operations endpoints, payload mapping, and workflow actions remain present", async () => {
  const paths = [
    "../../app/(dashboard)/quotations/page.tsx", "../../app/(dashboard)/invoices/page.tsx", "../../app/(dashboard)/site-survey/page.tsx",
    "../../app/(dashboard)/projects/page.tsx", "../../app/(dashboard)/subsidy/page.tsx",
  ];
  const [quotation, invoice, survey, project, subsidy] = await Promise.all(paths.map((path) => readFile(new URL(path, import.meta.url), "utf8")));
  assert.match(quotation, /api\.post\("\/quotations"/); assert.match(quotation, /itemId:\s*item\.id/); assert.match(quotation, /quantity:\s*item\.qty/);
  assert.match(invoice, /api\.post\("\/invoices"/); assert.match(invoice, /api\.patch\(`\/invoices\/\$\{editing\.dbId\}`/);
  assert.match(invoice, /api\.post\(`\/invoices\/\$\{invoice\.dbId\}\/send`/); assert.match(invoice, /api\.post\("\/payments"/);
  assert.match(survey, /api\.post\("\/site-surveys"/); assert.match(survey, /photos:\s*values\.photos/); assert.match(survey, /completionIssues/);
  assert.match(project, /api\.post\("\/solar-projects"/); assert.match(project, /siteSurveyId:\s*values\.surveyId/); assert.match(project, /installationTeamId:/);
  assert.match(subsidy, /api\.post\("\/subsidy-applications"/); assert.match(subsidy, /currentStage:/); assert.match(subsidy, /const advance/);
});
