import assert from "node:assert/strict";
import { test } from "node:test";
import FollowUp from "../models/FollowUp.js";
import FollowUpTask from "../models/FollowUpTask.js";
import User from "../models/userSchema.js";
import { listFollowUps, setFollowUpStatus } from "../controllers/call.controller.js";
import { deleteFollowUpTask, listFollowUpTasks, updateFollowUpTask } from "../controllers/followUp.controller.js";

const emptyFindQuery = {
  populate() {
    return this;
  },
  sort() {
    return this;
  },
  limit() {
    return this;
  },
  lean() {
    return Promise.resolve([]);
  },
};

const invoke = async (handler, req) => {
  let response;
  await handler(req, {
    json(value) {
      response = value;
      return value;
    },
  }, (error) => {
    if (error) throw error;
  });
  return response;
};

const invokeScopedMutation = (handler, req) => new Promise((resolve) => {
  handler(req, {
    json(value) {
      resolve({ response: value });
    },
  }, (error) => resolve({ error }));
});

const makeAuth = (role, isSuperAdmin = role === "super-admin") => ({
  userId: "user-1",
  roleId: `${role}-role`,
  role,
  authorizationVerified: true,
  isSuperAdmin,
});

const callbackFilter = (id, employeeId) => ({
  ...(id ? { _id: id } : {}),
  callLogId: { $ne: null },
  $or: [
    ...(employeeId ? [{ assignedTo: employeeId }] : []),
    { assignedToUserId: "user-1" },
    { assignedTo: "user-1" },
    { createdBy: "user-1" },
  ],
});

const taskFilter = (employeeId) => ({
  $and: [{
    $or: [
      ...(employeeId ? [{ assignedTo: employeeId }] : []),
      { assignedTo: "user-1" },
      { assignedToUserId: "user-1" },
      { createdBy: "user-1" },
    ],
  }],
});

const withCallMocks = async (employee, run) => {
  const originalUserFindById = User.findById;
  const originalFollowUpFind = FollowUp.find;
  const originalFindOneAndUpdate = FollowUp.findOneAndUpdate;
  const captured = {};

  User.findById = () => ({
    select: () => ({ lean: async () => employee }),
  });
  FollowUp.find = (filter) => {
    captured.listFilter = filter;
    return emptyFindQuery;
  };
  FollowUp.findOneAndUpdate = (filter) => {
    captured.statusFilter = filter;
    return Promise.resolve({ _id: "callback-1" });
  };

  try {
    await run(captured);
  } finally {
    User.findById = originalUserFindById;
    FollowUp.find = originalFollowUpFind;
    FollowUp.findOneAndUpdate = originalFindOneAndUpdate;
  }
};

const withTaskMocks = async (employee, run) => {
  const originalUserFindById = User.findById;
  const originalFollowUpFind = FollowUp.find;
  const originalFollowUpFindOne = FollowUp.findOne;
  const originalTaskFind = FollowUpTask.find;
  const originalTaskFindOne = FollowUpTask.findOne;
  const originalTaskFindOneAndDelete = FollowUpTask.findOneAndDelete;
  const originalFollowUpCount = FollowUp.countDocuments;
  const originalTaskCount = FollowUpTask.countDocuments;
  const captured = {};

  User.findById = () => ({
    select: () => ({ lean: async () => employee }),
  });
  FollowUp.find = (filter) => {
    captured.followUpFilter = filter;
    return emptyFindQuery;
  };
  FollowUp.findOne = (filter) => {
    captured.followUpOneFilter = filter;
    return Promise.resolve(null);
  };
  FollowUpTask.find = (filter) => {
    captured.legacyTaskFilter = filter;
    return emptyFindQuery;
  };
  FollowUpTask.findOne = (filter) => {
    captured.legacyOneFilter = filter;
    return Promise.resolve(null);
  };
  FollowUpTask.findOneAndDelete = (filter) => {
    captured.legacyDeleteFilter = filter;
    return Promise.resolve(null);
  };
  FollowUp.countDocuments = async () => 0;
  FollowUpTask.countDocuments = async () => 0;

  try {
    await run(captured);
  } finally {
    User.findById = originalUserFindById;
    FollowUp.find = originalFollowUpFind;
    FollowUp.findOne = originalFollowUpFindOne;
    FollowUpTask.find = originalTaskFind;
    FollowUpTask.findOne = originalTaskFindOne;
    FollowUpTask.findOneAndDelete = originalTaskFindOneAndDelete;
    FollowUp.countDocuments = originalFollowUpCount;
    FollowUpTask.countDocuments = originalTaskCount;
  }
};

test("Admin and Super Admin can access all call callback tasks", async () => {
  for (const role of ["admin", "super-admin"]) {
    await withCallMocks(null, async (captured) => {
      const req = { auth: makeAuth(role), query: {} };
      await invoke(listFollowUps, req);
      await invoke(setFollowUpStatus, {
        ...req,
        params: { id: "callback-1" },
        body: { status: "completed" },
      });

      assert.deepEqual(captured.listFilter, { callLogId: { $ne: null } });
      assert.deepEqual(captured.statusFilter, {
        _id: "callback-1",
        callLogId: { $ne: null },
      });
    });
  }
});

test("Employees see and update callback tasks they are assigned to or created", async () => {
  await withCallMocks({ employeeId: "employee-1" }, async (captured) => {
    const req = { auth: makeAuth("employee"), query: {} };
    await invoke(listFollowUps, req);
    await invoke(setFollowUpStatus, {
      ...req,
      params: { id: "callback-1" },
      body: { status: "completed" },
    });

    assert.deepEqual(captured.listFilter, callbackFilter(null, "employee-1"));
    assert.deepEqual(captured.statusFilter, callbackFilter("callback-1", "employee-1"));
  });
});

test("Employees without an Employee record retain User assignment and creator scope for call callbacks", async () => {
  await withCallMocks(null, async (captured) => {
    const req = { auth: makeAuth("employee"), query: {} };
    await invoke(listFollowUps, req);
    await invoke(setFollowUpStatus, {
      ...req,
      params: { id: "callback-1" },
      body: { status: "completed" },
    });

    assert.deepEqual(captured.listFilter, callbackFilter(null, null));
    assert.deepEqual(captured.statusFilter, callbackFilter("callback-1", null));
  });
});

test("a non-system Super Admin slug remains within callback and follow-up ownership scope", async () => {
  await withCallMocks({ employeeId: "employee-1" }, async (captured) => {
    const req = { auth: makeAuth("super-admin", false), query: {} };
    await invoke(listFollowUps, req);
    await invoke(setFollowUpStatus, {
      ...req,
      params: { id: "callback-1" },
      body: { status: "completed" },
    });

    assert.deepEqual(captured.listFilter, callbackFilter(null, "employee-1"));
    assert.deepEqual(captured.statusFilter, callbackFilter("callback-1", "employee-1"));
  });

  await withTaskMocks({ employeeId: "employee-1" }, async (captured) => {
    const req = {
      auth: makeAuth("super-admin", false),
      params: { id: "64a000000000000000000001" },
      body: {},
      query: {},
    };
    await invoke(listFollowUpTasks, {
      ...req,
      query: {},
    });
    const update = await invokeScopedMutation(updateFollowUpTask, req);
    const remove = await invokeScopedMutation(deleteFollowUpTask, req);

    assert.deepEqual(captured.followUpFilter, taskFilter("employee-1"));
    assert.deepEqual(captured.legacyTaskFilter, taskFilter("employee-1"));
    assert.deepEqual(captured.followUpOneFilter, { _id: req.params.id, ...taskFilter("employee-1") });
    assert.deepEqual(captured.legacyOneFilter, { _id: req.params.id, ...taskFilter("employee-1") });
    assert.deepEqual(captured.legacyDeleteFilter, { _id: req.params.id, ...taskFilter("employee-1") });
    assert.equal(update.error?.code, "TASK_NOT_FOUND");
    assert.equal(remove.error?.code, "TASK_NOT_FOUND");
  });
});

test("Admin and Super Admin can access both FollowUp and FollowUpTask records", async () => {
  for (const role of ["admin", "super-admin"]) {
    await withTaskMocks(null, async (captured) => {
      await invoke(listFollowUpTasks, {
        auth: makeAuth(role),
        query: {},
      });

      assert.deepEqual(captured.followUpFilter, {});
      assert.deepEqual(captured.legacyTaskFilter, {});
    });
  }
});

test("Employees see assigned and created FollowUp and FollowUpTask records", async () => {
  await withTaskMocks({ employeeId: "employee-1" }, async (captured) => {
    await invoke(listFollowUpTasks, {
      auth: makeAuth("employee"),
      query: {},
    });

    assert.deepEqual(captured.followUpFilter, taskFilter("employee-1"));
    assert.deepEqual(captured.legacyTaskFilter, taskFilter("employee-1"));
  });
});

test("Employees without an Employee record retain User assignment and creator scope for both task models", async () => {
  await withTaskMocks(null, async (captured) => {
    await invoke(listFollowUpTasks, {
      auth: makeAuth("employee"),
      query: {},
    });

    assert.deepEqual(captured.followUpFilter, taskFilter(null));
    assert.deepEqual(captured.legacyTaskFilter, taskFilter(null));
  });
});
