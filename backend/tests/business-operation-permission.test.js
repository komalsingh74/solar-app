import assert from "node:assert/strict";
import { test } from "node:test";
import Employee from "../models/hrms/Employee.js";
import FollowUp from "../models/FollowUp.js";
import InstallationTeam from "../models/InstallationTeam.js";
import Lead from "../models/lead.js";
import Quotation from "../models/quotation.js";
import SiteSurvey from "../models/siteSurvey.js";
import SolarProject from "../models/SolarProject.js";
import SubsidyApplication from "../models/SubsidyApplication.js";
import User from "../models/userSchema.js";
import { createLead, updateLead } from "../controllers/lead.controller.js";
import { updateFollowUpTask } from "../controllers/followUp.controller.js";
import { createQuotation, updateQuotation } from "../controllers/quotation.controller.js";
import { createSiteSurvey, updateSiteSurvey } from "../controllers/siteSurvey.controller.js";
import { createSolarProject, updateSolarProject } from "../controllers/solarProject.controller.js";
import { createSubsidyApplication, updateSubsidyApplication } from "../controllers/subsidy.controller.js";
import { createInstallationTeam, updateInstallationTeam } from "../controllers/installationTeam.controller.js";

const employeeId = "64a000000000000000000001";
const secondEmployeeId = "64a000000000000000000002";
const recordId = "64a000000000000000000003";

const withMocks = async (overrides, run) => {
  const originals = Object.fromEntries(
    Object.keys(overrides).map((key) => {
      const [modelName, method] = key.split(".");
      const model = {
        Employee,
        FollowUp,
        InstallationTeam,
        Lead,
        Quotation,
        SiteSurvey,
        SolarProject,
        SubsidyApplication,
        User,
      }[modelName];
      return [key, model[method]];
    })
  );
  const models = {
    Employee,
    FollowUp,
    InstallationTeam,
    Lead,
    Quotation,
    SiteSurvey,
    SolarProject,
    SubsidyApplication,
    User,
  };

  for (const [key, implementation] of Object.entries(overrides)) {
    const [modelName, method] = key.split(".");
    models[modelName][method] = implementation;
  }
  try {
    await run();
  } finally {
    for (const [key, original] of Object.entries(originals)) {
      const [modelName, method] = key.split(".");
      models[modelName][method] = original;
    }
  }
};

const auth = (permissions) => ({
  userId: "employee-user",
  role: "employee",
  authorizationVerified: true,
  isSuperAdmin: false,
  permissions,
});

const invoke = (handler, req) => new Promise((resolve) => {
  let statusCode = 200;
  handler(req, {
    status(code) {
      statusCode = code;
      return this;
    },
    json(body) {
      resolve({ statusCode, body });
    },
  }, (error) => resolve({ error }));
});

const assertPermissionDenied = (result) => {
  assert.equal(result.error?.code, "PERMISSION_DENIED");
  assert.equal(result.error?.statusCode, 403);
};

const pendingFollowUpQuery = (result = null) => ({
  sort() {
    return Promise.resolve(result);
  },
});

test("Lead assignee changes require leads.assign, but unchanged assignment does not", async () => {
  const lead = {
    _id: recordId,
    assignedEmployee: employeeId,
    assignedEmployeeUserId: null,
    stage: "Lead",
    name: "Lead",
    phone: "5550000",
    leadCode: "LEAD-1",
    isActive: true,
    toObject() {
      return {
        _id: this._id,
        assignedEmployee: this.assignedEmployee,
        assignedEmployeeUserId: this.assignedEmployeeUserId,
        stage: this.stage,
        name: this.name,
        phone: this.phone,
        leadCode: this.leadCode,
        isActive: this.isActive,
      };
    },
    async save() {},
    async populate() { return this; },
  };
  let saves = 0;

  await withMocks({
    "Lead.findOne": async () => lead,
    "Employee.exists": async () => true,
    "FollowUp.findOne": () => pendingFollowUpQuery(),
    "FollowUp.find": () => ({
      sort() { return this; },
      lean: async () => [],
    }),
  }, async () => {
    const denied = await invoke(updateLead, {
      auth: auth(["leads.edit"]),
      params: { id: recordId },
      body: { assignedEmployeeId: secondEmployeeId },
      query: {},
    });
    assertPermissionDenied(denied);

    lead.save = async () => { saves += 1; };
    const unchanged = await invoke(updateLead, {
      auth: auth(["leads.edit"]),
      params: { id: recordId },
      body: { assignedEmployeeId: employeeId },
      query: {},
    });
    assert.equal(unchanged.error, undefined);
    assert.equal(saves, 1);

    const allowedAssignment = await invoke(updateLead, {
      auth: auth(["leads.edit", "leads.assign"]),
      params: { id: recordId },
      body: { assignedEmployeeId: secondEmployeeId },
      query: {},
    });
    assert.equal(allowedAssignment.error, undefined);
    assert.equal(saves, 2);
  });
});

test("Lead routes require Follow-up permissions for nested Follow-up creation", async () => {
  let leadCreates = 0;
  await withMocks({
    "Lead.create": async () => { leadCreates += 1; },
  }, async () => {
    const result = await invoke(createLead, {
      auth: auth(["leads.create"]),
      body: {
        name: "New lead",
        phone: "5550000",
        stage: "Lead",
        nextFollowUp: { date: "2030-01-01T10:00:00.000Z" },
      },
    });
    assertPermissionDenied(result);
    assert.equal(leadCreates, 0);
  });
});

test("Follow-up assignment and status changes require their specific permissions", async () => {
  let saves = 0;
  const followUp = {
    _id: recordId,
    assignedTo: employeeId,
    assignedToUserId: null,
    status: "pending",
    title: "Call",
    linkName: "Lead",
    dueAt: new Date("2030-01-01T10:00:00.000Z"),
    activity: [],
    async save() { saves += 1; },
    async populate() { return this; },
  };
  const userQuery = {
    select() { return this; },
    lean: async () => null,
  };

  await withMocks({
    "User.findById": () => userQuery,
    "FollowUp.findOne": async () => followUp,
    "Employee.exists": async () => true,
  }, async () => {
    const assignment = await invoke(updateFollowUpTask, {
      auth: auth(["follow-ups.edit"]),
      params: { id: recordId },
      body: { assignedTo: secondEmployeeId },
      query: {},
    });
    assertPermissionDenied(assignment);

    const status = await invoke(updateFollowUpTask, {
      auth: auth(["follow-ups.edit"]),
      params: { id: recordId },
      body: { status: "completed" },
      query: {},
    });
    assertPermissionDenied(status);

    const unchangedStatus = await invoke(updateFollowUpTask, {
      auth: auth(["follow-ups.edit"]),
      params: { id: recordId },
      body: { status: "pending" },
      query: {},
    });
    assert.equal(unchangedStatus.error, undefined);
    assert.equal(saves, 1);

    const allowedAssignment = await invoke(updateFollowUpTask, {
      auth: auth(["follow-ups.edit", "follow-ups.assign"]),
      params: { id: recordId },
      body: { assignedTo: secondEmployeeId },
      query: {},
    });
    assert.equal(allowedAssignment.error, undefined);
    assert.equal(saves, 2);

    const allowedStatus = await invoke(updateFollowUpTask, {
      auth: auth(["follow-ups.edit", "follow-ups.change-status"]),
      params: { id: recordId },
      body: { status: "completed" },
      query: {},
    });
    assert.equal(allowedStatus.error, undefined);
    assert.equal(saves, 3);
  });
});

test("quotation status changes require quotations.change-status", async () => {
  const quotation = { _id: recordId, status: "Draft" };
  await withMocks({
    "Quotation.findOne": async () => quotation,
  }, async () => {
    const result = await invoke(updateQuotation, {
      auth: auth(["quotations.edit"]),
      params: { id: recordId },
      body: { status: "Sent" },
    });
    assertPermissionDenied(result);
  });
});

test("site survey assignment and status changes require their specific permissions", async () => {
  const survey = {
    _id: recordId,
    engineer: employeeId,
    engineerUserId: null,
    status: "Scheduled",
  };
  await withMocks({
    "SiteSurvey.findById": async () => survey,
  }, async () => {
    const assignment = await invoke(updateSiteSurvey, {
      auth: auth(["site-surveys.edit"]),
      params: { id: recordId },
      body: { engineerId: secondEmployeeId },
    });
    assertPermissionDenied(assignment);

    const status = await invoke(updateSiteSurvey, {
      auth: auth(["site-surveys.edit"]),
      params: { id: recordId },
      body: { status: "In Progress" },
    });
    assertPermissionDenied(status);
  });
});

test("site survey creation requires assignment and non-default status permissions", async () => {
  const createRequest = (permissions) => invoke(createSiteSurvey, {
    auth: auth(permissions),
    body: { status: "Completed" },
  });

  assertPermissionDenied(await createRequest(["site-surveys.create"]));
  assertPermissionDenied(await createRequest(["site-surveys.create", "site-surveys.assign"]));
});

test("solar project assignment and stage changes require their specific permissions", async () => {
  const project = {
    _id: recordId,
    engineer: employeeId,
    engineerUserId: null,
    installationTeam: null,
    stage: "Survey approved",
    isActive: true,
  };
  await withMocks({
    "SolarProject.findOne": async () => project,
  }, async () => {
    const assignment = await invoke(updateSolarProject, {
      auth: auth(["solar-projects.edit"]),
      params: { id: recordId },
      body: { engineerId: secondEmployeeId },
    });
    assertPermissionDenied(assignment);

    const stage = await invoke(updateSolarProject, {
      auth: auth(["solar-projects.edit"]),
      params: { id: recordId },
      body: { stage: "Commissioned" },
    });
    assertPermissionDenied(stage);
  });
});

test("subsidy owner and stage changes require their specific permissions", async () => {
  const application = {
    _id: recordId,
    owner: employeeId,
    ownerUserId: null,
    currentStage: "Application pending",
    isActive: true,
  };
  await withMocks({
    "SubsidyApplication.findOne": async () => application,
  }, async () => {
    const assignment = await invoke(updateSubsidyApplication, {
      auth: auth(["subsidy-applications.edit"]),
      params: { id: recordId },
      body: { ownerId: secondEmployeeId },
    });
    assertPermissionDenied(assignment);

    const stage = await invoke(updateSubsidyApplication, {
      auth: auth(["subsidy-applications.edit"]),
      params: { id: recordId },
      body: { currentStage: "Documents required" },
    });
    assertPermissionDenied(stage);
  });
});

test("installation team membership assignment requires installation-teams.assign", async () => {
  const team = {
    _id: recordId,
    members: [employeeId],
    lead: employeeId,
    leadUserId: null,
    project: null,
    isActive: true,
  };
  await withMocks({
    "InstallationTeam.findOne": async () => team,
  }, async () => {
    const result = await invoke(updateInstallationTeam, {
      auth: auth(["installation-teams.edit"]),
      params: { id: recordId },
      body: { memberIds: [secondEmployeeId] },
    });
    assertPermissionDenied(result);
  });
});

test("installation team creation requires installation-teams.assign", async () => {
  const result = await invoke(createInstallationTeam, {
    auth: auth(["installation-teams.create"]),
    body: {},
  });
  assertPermissionDenied(result);
});
