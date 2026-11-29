import assert from "node:assert/strict";
import { test } from "node:test";
import User from "../models/userSchema.js";
import { bootstrapSuperAdmin } from "../scripts/bootstrap-super-admin.js";

const makeEnvironment = (overrides = {}) => ({
  MONGO_URI: "mongodb://example.invalid:27017/solar-test",
  SUPER_ADMIN_BOOTSTRAP_ENABLED: "true",
  SUPER_ADMIN_BOOTSTRAP_BACKUP_CONFIRMED: "true",
  SUPER_ADMIN_BOOTSTRAP_EXPECTED_DB: "solar-test",
  SUPER_ADMIN_NAME: "Solar System Admin",
  SUPER_ADMIN_EMAIL: "super-admin@example.com",
  SUPER_ADMIN_PASSWORD: "test-password-123",
  ...overrides,
});

const makeQuery = (resolveValue) => {
  let session;
  return {
    session(value) {
      session = value;
      return this;
    },
    then(resolve, reject) {
      return Promise.resolve()
        .then(() => resolveValue(session))
        .then(resolve, reject);
    },
  };
};

const makeHarness = ({
  mode = "standalone",
  roles = [],
  users = [],
  failUserCreate = false,
  failTransaction = false,
  databaseName = "solar-test",
  wireVersion = 21,
} = {}) => {
  const state = {
    roles: roles.map((role) => ({ ...role, permissions: [...role.permissions] })),
    users: users.map((user) => ({ ...user })),
  };
  const calls = {
    connect: 0,
    disconnect: 0,
    roleCreate: 0,
    userCreate: 0,
    roleDelete: 0,
    transaction: 0,
    roleCreatePayloads: [],
    userCreatePayloads: [],
  };

  const matches = (user, filter) => {
    if (filter.$or) return filter.$or.some((clause) => matches(user, clause));
    if (filter.email) return user.email === filter.email;
    if (filter.role) return user.role === filter.role;
    if (filter.roleId) return String(user.roleId) === String(filter.roleId);
    return false;
  };

  const RoleModel = {
    findOne(filter) {
      return makeQuery(() => state.roles.find((role) => role.slug === filter.slug) ?? null);
    },
    async create(input) {
      calls.roleCreate += 1;
      const isArray = Array.isArray(input);
      const payload = isArray ? input[0] : input;
      calls.roleCreatePayloads.push(payload);
      const role = { ...payload, permissions: [...payload.permissions], _id: "role-1" };
      state.roles.push(role);
      return isArray ? [role] : role;
    },
    async deleteOne(filter) {
      calls.roleDelete += 1;
      const index = state.roles.findIndex((role) =>
        role._id === filter._id &&
        role.name === filter.name &&
        role.slug === filter.slug &&
        role.isSystem === filter.isSystem &&
        role.status === filter.status &&
        role.permissions.length === filter.permissions.length
      );
      if (index < 0) return { deletedCount: 0 };
      state.roles.splice(index, 1);
      return { deletedCount: 1 };
    },
  };

  const UserModel = {
    exists(filter) {
      return makeQuery(() => state.users.some((user) => matches(user, filter)));
    },
    async create(input) {
      calls.userCreate += 1;
      const isArray = Array.isArray(input);
      const payload = isArray ? input[0] : input;
      calls.userCreatePayloads.push(payload);
      if (failUserCreate) throw new Error("Private persistence failure");
      const user = { ...payload, _id: `user-${calls.userCreate}` };
      state.users.push(user);
      return isArray ? [user] : user;
    },
  };

  const connection = {
    name: databaseName,
    db: {
      admin: () => ({
        command: async () => mode === "transactional"
          ? { setName: "test-replica-set", maxWireVersion: wireVersion }
          : mode === "sharded"
            ? { msg: "isdbgrid", maxWireVersion: wireVersion }
            : mode === "unknown"
              ? { isreplicaset: true, isWritablePrimary: false, maxWireVersion: wireVersion }
              : { isWritablePrimary: true, maxWireVersion: wireVersion },
      }),
    },
    async startSession() {
      return {
        async withTransaction(callback) {
          calls.transaction += 1;
          const previousRoles = state.roles.map((role) => ({
            ...role,
            permissions: [...role.permissions],
          }));
          const previousUsers = state.users.map((user) => ({ ...user }));
          try {
            await callback();
            if (failTransaction) throw new Error("Private transaction failure");
          } catch (error) {
            state.roles = previousRoles;
            state.users = previousUsers;
            throw error;
          }
        },
        async endSession() {},
      };
    },
  };

  const run = (env = makeEnvironment()) => bootstrapSuperAdmin({
    env,
    connection,
    connect: async () => {
      calls.connect += 1;
      return connection;
    },
    disconnect: async () => {
      calls.disconnect += 1;
    },
    RoleModel,
    UserModel,
  });

  return { calls, run, state };
};

const matchingRole = () => ({
  _id: "role-existing",
  name: "Super Admin",
  slug: "super-admin",
  isSystem: true,
  status: "Active",
  permissions: [],
});

test("bootstrap refuses to run without the explicit enable and backup flags", async () => {
  for (const env of [
    makeEnvironment({ SUPER_ADMIN_BOOTSTRAP_ENABLED: "false" }),
    makeEnvironment({ SUPER_ADMIN_BOOTSTRAP_BACKUP_CONFIRMED: "false" }),
  ]) {
    const harness = makeHarness();
    await assert.rejects(harness.run(env));
    assert.equal(harness.calls.connect, 0);
    assert.equal(harness.state.roles.length, 0);
    assert.equal(harness.state.users.length, 0);
  }
});

test("bootstrap rejects each missing required environment value before connecting", async () => {
  const required = [
    "MONGO_URI",
    "SUPER_ADMIN_BOOTSTRAP_EXPECTED_DB",
    "SUPER_ADMIN_NAME",
    "SUPER_ADMIN_EMAIL",
    "SUPER_ADMIN_PASSWORD",
  ];

  for (const key of required) {
    const env = makeEnvironment({ [key]: "" });
    const harness = makeHarness();
    await assert.rejects(harness.run(env), { code: "BOOTSTRAP_CONFIG_MISSING" });
    assert.equal(harness.calls.connect, 0);
  }
});

test("bootstrap verifies the connected database before any write", async () => {
  const harness = makeHarness({ databaseName: "unexpected-database" });

  await assert.rejects(
    harness.run(),
    { code: "DATABASE_NAME_MISMATCH" }
  );
  assert.equal(harness.calls.roleCreate, 0);
  assert.equal(harness.calls.userCreate, 0);
  assert.equal(harness.calls.disconnect, 1);
});

test("bootstrap creates a separate Super Admin account in a transaction when supported", async () => {
  const harness = makeHarness({ mode: "transactional", wireVersion: 7 });

  const result = await harness.run();
  const createdUser = harness.state.users[0];

  assert.equal(result.mode, "transaction");
  assert.equal(harness.calls.transaction, 1);
  assert.equal(harness.state.roles.length, 1);
  assert.deepEqual(harness.state.roles[0], {
    ...matchingRole(),
    _id: "role-1",
  });
  assert.equal(createdUser.name, "Solar System Admin");
  assert.equal(createdUser.email, "super-admin@example.com");
  assert.equal(createdUser.password, "test-password-123");
  assert.equal(createdUser.role, "SuperAdmin");
  assert.equal(createdUser.roleId, "role-1");
  assert.deepEqual(createdUser.permissions, []);
  assert.equal(createdUser.status, "Active");
  assert.equal(createdUser.employeeId, null);
  assert.equal(harness.calls.disconnect, 1);
});

test("bootstrap uses transactions for a supported sharded deployment", async () => {
  const harness = makeHarness({ mode: "sharded", wireVersion: 8 });

  const result = await harness.run();

  assert.equal(result.mode, "transaction");
  assert.equal(harness.calls.transaction, 1);
  assert.equal(harness.state.roles.length, 1);
  assert.equal(harness.state.users.length, 1);
});

test("bootstrap creates a separate Super Admin account on a confirmed standalone deployment", async () => {
  const harness = makeHarness();

  const result = await harness.run();

  assert.equal(result.mode, "standalone");
  assert.equal(harness.calls.transaction, 0);
  assert.equal(harness.state.roles.length, 1);
  assert.equal(harness.state.users.length, 1);
});

test("bootstrap rejects transaction topologies without a sufficient wire version before writes", async () => {
  for (const deployment of [
    { mode: "transactional", wireVersion: 6 },
    { mode: "sharded", wireVersion: 7 },
  ]) {
    const harness = makeHarness(deployment);

    await assert.rejects(
      harness.run(),
      { code: "TRANSACTION_SUPPORT_UNCONFIRMED" }
    );
    assert.equal(harness.calls.transaction, 0);
    assert.equal(harness.calls.roleCreate, 0);
    assert.equal(harness.calls.userCreate, 0);
  }
});

test("bootstrap rejects an unconfirmed topology instead of using standalone writes", async () => {
  const harness = makeHarness({ mode: "unknown" });

  await assert.rejects(
    harness.run(),
    { code: "DATABASE_TOPOLOGY_UNKNOWN" }
  );
  assert.equal(harness.calls.transaction, 0);
  assert.equal(harness.calls.roleCreate, 0);
  assert.equal(harness.calls.userCreate, 0);
});

test("bootstrap verifies and reuses only an exact existing Super Admin Role", async () => {
  const role = matchingRole();
  const harness = makeHarness({ roles: [role] });

  const result = await harness.run();

  assert.equal(result.roleId, role._id);
  assert.equal(harness.calls.roleCreate, 0);
  assert.equal(harness.calls.roleDelete, 0);
  assert.equal(harness.state.roles.length, 1);
  assert.equal(harness.state.users.length, 1);
});

test("bootstrap aborts on a mismatched existing Super Admin Role without modifying it", async () => {
  const role = { ...matchingRole(), status: "Inactive", permissions: ["leads.view"] };
  const harness = makeHarness({ roles: [role] });

  await assert.rejects(
    harness.run(),
    { code: "SUPER_ADMIN_ROLE_MISMATCH" }
  );
  assert.equal(harness.calls.roleCreate, 0);
  assert.equal(harness.calls.roleDelete, 0);
  assert.equal(harness.calls.userCreate, 0);
  assert.deepEqual(harness.state.roles, [role]);
});

test("bootstrap aborts for existing active or inactive Super Admin accounts", async () => {
  for (const status of ["Active", "Inactive"]) {
    const role = matchingRole();
    const harness = makeHarness({
      roles: [role],
      users: [{
        _id: `existing-${status}`,
        role: "Employee",
        roleId: role._id,
        status,
      }],
    });

    await assert.rejects(
      harness.run(),
      { code: "SUPER_ADMIN_EXISTS" }
    );
    assert.equal(harness.calls.roleCreate, 0);
    assert.equal(harness.calls.userCreate, 0);
    assert.equal(harness.calls.roleDelete, 0);
  }
});

test("bootstrap also detects a legacy SuperAdmin User with no Role link", async () => {
  const harness = makeHarness({
    users: [{
      _id: "legacy-super-admin",
      role: "SuperAdmin",
      roleId: null,
      status: "Inactive",
    }],
  });

  await assert.rejects(
    harness.run(),
    { code: "SUPER_ADMIN_EXISTS" }
  );
  assert.equal(harness.calls.roleCreate, 0);
  assert.equal(harness.calls.userCreate, 0);
});

test("bootstrap aborts when the normalized email already exists", async () => {
  const harness = makeHarness({
    users: [{
      _id: "existing-user",
      email: "super-admin@example.com",
      role: "Employee",
      roleId: null,
      status: "Active",
    }],
  });

  await assert.rejects(
    harness.run(makeEnvironment({ SUPER_ADMIN_EMAIL: "  SUPER-ADMIN@example.com " })),
    { code: "SUPER_ADMIN_EMAIL_EXISTS" }
  );
  assert.equal(harness.calls.roleCreate, 0);
  assert.equal(harness.calls.userCreate, 0);
});

test("a transaction failure never falls back to sequential writes", async () => {
  const harness = makeHarness({
    mode: "transactional",
    failUserCreate: true,
  });

  await assert.rejects(
    harness.run(),
    { code: "TRANSACTION_FAILED" }
  );
  assert.equal(harness.calls.transaction, 1);
  assert.equal(harness.calls.roleDelete, 0);
  assert.equal(harness.state.roles.length, 0);
  assert.equal(harness.state.users.length, 0);
});

test("standalone User creation failure compensates only the Role created by this run", async () => {
  const harness = makeHarness({ failUserCreate: true });

  await assert.rejects(
    harness.run(),
    { code: "STANDALONE_WRITE_FAILED" }
  );
  assert.equal(harness.calls.roleDelete, 1);
  assert.equal(harness.state.roles.length, 0);
  assert.equal(harness.state.users.length, 0);
});

test("standalone failure never deletes a Role that existed before this run", async () => {
  const role = matchingRole();
  const harness = makeHarness({
    roles: [role],
    failUserCreate: true,
  });

  await assert.rejects(
    harness.run(),
    { code: "STANDALONE_WRITE_FAILED" }
  );
  assert.equal(harness.calls.roleDelete, 0);
  assert.deepEqual(harness.state.roles, [role]);
});

test("a successful run is safe to rerun and does not overwrite existing records", async () => {
  const harness = makeHarness();
  await harness.run();
  const existingRoles = harness.state.roles.map((role) => ({ ...role }));
  const existingUsers = harness.state.users.map((user) => ({ ...user }));

  await assert.rejects(
    harness.run(),
    { code: "SUPER_ADMIN_EXISTS" }
  );

  assert.deepEqual(harness.state.roles, existingRoles);
  assert.deepEqual(harness.state.users, existingUsers);
  assert.equal(harness.calls.roleCreate, 1);
  assert.equal(harness.calls.userCreate, 1);
  assert.equal(harness.calls.roleDelete, 0);
});

test("bootstrap leaves existing Employee Users untouched", async () => {
  const employee = {
    _id: "employee-user",
    name: "Existing Employee",
    email: "employee@example.com",
    role: "Employee",
    roleId: null,
    employeeId: "employee-record",
    status: "Active",
  };
  const harness = makeHarness({ users: [employee] });

  await harness.run();

  assert.deepEqual(harness.state.users[0], employee);
  assert.equal(harness.calls.userCreatePayloads[0].employeeId, null);
  assert.equal(harness.calls.userCreatePayloads[0].roleId, "role-1");
});

test("the legacy User schema allows SuperAdmin and its save hook hashes passwords", async () => {
  assert.ok(User.schema.path("role").enumValues.includes("SuperAdmin"));

  const password = "test-password-123";
  const user = new User({
    name: "Hash Hook Test",
    email: "hash-hook@example.com",
    password,
    role: "SuperAdmin",
  });
  await User.schema.s.hooks.execPre("save", user, []);

  assert.notEqual(user.password, password);
  assert.equal(await user.comparePassword(password), true);
});
