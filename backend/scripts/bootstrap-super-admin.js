import "dotenv/config";

import mongoose from "mongoose";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import Role from "../models/roleSchema.js";
import User from "../models/userSchema.js";

const SUPER_ADMIN_ROLE = Object.freeze({
  name: "Super Admin",
  slug: "super-admin",
  isSystem: true,
  status: "Active",
  permissions: [],
});

class BootstrapError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "BootstrapError";
    this.code = code;
  }
}

const bootstrapError = (code, message) => new BootstrapError(code, message);

function readConfig(env) {
  if (env.SUPER_ADMIN_BOOTSTRAP_ENABLED !== "true") {
    throw bootstrapError(
      "BOOTSTRAP_DISABLED",
      "Set SUPER_ADMIN_BOOTSTRAP_ENABLED=true to run this one-time bootstrap."
    );
  }

  if (env.SUPER_ADMIN_BOOTSTRAP_BACKUP_CONFIRMED !== "true") {
    throw bootstrapError(
      "BACKUP_NOT_CONFIRMED",
      "Confirm a verified target-database backup before running the bootstrap."
    );
  }

  const required = [
    "MONGO_URI",
    "SUPER_ADMIN_BOOTSTRAP_EXPECTED_DB",
    "SUPER_ADMIN_NAME",
    "SUPER_ADMIN_EMAIL",
    "SUPER_ADMIN_PASSWORD",
  ];
  const missing = required.filter(
    (key) => typeof env[key] !== "string" || !env[key].trim()
  );
  if (missing.length > 0) {
    throw bootstrapError(
      "BOOTSTRAP_CONFIG_MISSING",
      `Missing required environment variables: ${missing.join(", ")}.`
    );
  }

  const email = env.SUPER_ADMIN_EMAIL.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw bootstrapError(
      "BOOTSTRAP_EMAIL_INVALID",
      "SUPER_ADMIN_EMAIL must be a valid email address."
    );
  }

  if (env.SUPER_ADMIN_PASSWORD.length < 8) {
    throw bootstrapError(
      "BOOTSTRAP_PASSWORD_INVALID",
      "SUPER_ADMIN_PASSWORD must meet the User schema's minimum length of 8."
    );
  }

  return {
    mongoUri: env.MONGO_URI,
    expectedDatabase: env.SUPER_ADMIN_BOOTSTRAP_EXPECTED_DB.trim(),
    name: env.SUPER_ADMIN_NAME.trim(),
    email,
    password: env.SUPER_ADMIN_PASSWORD,
  };
}

async function detectDeploymentMode(connection) {
  let hello;
  try {
    hello = await connection.db.admin().command({ hello: 1 });
  } catch {
    throw bootstrapError(
      "DATABASE_TOPOLOGY_UNKNOWN",
      "Could not verify MongoDB topology; no database writes were attempted."
    );
  }

  if (!Number.isInteger(hello.maxWireVersion)) {
    throw bootstrapError(
      "DATABASE_TOPOLOGY_UNKNOWN",
      "MongoDB transaction capability could not be verified; no database writes were attempted."
    );
  }

  if (hello.msg === "isdbgrid") {
    if (hello.maxWireVersion >= 8) return "transactional";
    throw bootstrapError(
      "TRANSACTION_SUPPORT_UNCONFIRMED",
      "This sharded MongoDB deployment does not confirm transaction support; no database writes were attempted."
    );
  }

  if (hello.setName) {
    if (hello.maxWireVersion >= 7) return "transactional";
    throw bootstrapError(
      "TRANSACTION_SUPPORT_UNCONFIRMED",
      "This replica set does not confirm transaction support; no database writes were attempted."
    );
  }

  if (
    hello.isreplicaset !== true &&
    hello.msg !== "isdbgrid" &&
    (hello.isWritablePrimary === true || hello.ismaster === true)
  ) {
    return "standalone";
  }

  throw bootstrapError(
    "DATABASE_TOPOLOGY_UNKNOWN",
    "MongoDB topology is not recognized; no database writes were attempted."
  );
}

async function resolveQuery(query, session) {
  if (session && typeof query?.session === "function") {
    query.session(session);
  }
  return query;
}

async function findRole(RoleModel, session) {
  const query = await resolveQuery(
    RoleModel.findOne({ slug: SUPER_ADMIN_ROLE.slug }),
    session
  );
  return query;
}

async function userExists(UserModel, filter, session) {
  const query = await resolveQuery(UserModel.exists(filter), session);
  return Boolean(await query);
}

function verifyExistingRole(role) {
  const matches =
    role.name === SUPER_ADMIN_ROLE.name &&
    role.slug === SUPER_ADMIN_ROLE.slug &&
    role.isSystem === SUPER_ADMIN_ROLE.isSystem &&
    role.status === SUPER_ADMIN_ROLE.status &&
    Array.isArray(role.permissions) &&
    role.permissions.length === 0;

  if (!matches) {
    throw bootstrapError(
      "SUPER_ADMIN_ROLE_MISMATCH",
      "A Role with slug super-admin exists but does not match the protected configuration. It was not changed."
    );
  }
}

async function checkExistingRecords({ RoleModel, UserModel, config, session }) {
  const existingRole = await findRole(RoleModel, session);
  if (existingRole) verifyExistingRole(existingRole);

  const superAdminFilters = [{ role: "SuperAdmin" }];
  if (existingRole) superAdminFilters.push({ roleId: existingRole._id });

  if (await userExists(UserModel, { $or: superAdminFilters }, session)) {
    throw bootstrapError(
      "SUPER_ADMIN_EXISTS",
      "A Super Admin account already exists, including inactive accounts. No records were changed."
    );
  }

  if (await userExists(UserModel, { email: config.email }, session)) {
    throw bootstrapError(
      "SUPER_ADMIN_EMAIL_EXISTS",
      "An account with the configured email already exists. No records were changed."
    );
  }

  return existingRole;
}

async function createDocument(Model, data, session) {
  if (session) {
    const [document] = await Model.create([data], { session });
    return document;
  }
  return Model.create(data);
}

function makeUserData(config, role) {
  return {
    name: config.name,
    email: config.email,
    password: config.password,
    role: "SuperAdmin",
    roleId: role._id,
    permissions: [],
    status: "Active",
    employeeId: null,
  };
}

async function createWithinTransaction({
  connection,
  RoleModel,
  UserModel,
  config,
}) {
  let session;
  let result;
  let failure;

  try {
    session = await connection.startSession();
    await session.withTransaction(async () => {
      let role = await checkExistingRecords({
        RoleModel,
        UserModel,
        config,
        session,
      });

      if (!role) {
        role = await createDocument(RoleModel, SUPER_ADMIN_ROLE, session);
      }

      const user = await createDocument(
        UserModel,
        makeUserData(config, role),
        session
      );
      result = { roleId: String(role._id), userId: String(user._id) };
    });
  } catch (error) {
    failure = error instanceof BootstrapError
      ? error
      : bootstrapError(
        "TRANSACTION_FAILED",
        "The transaction failed. No sequential fallback was attempted; verify the database before retrying."
      );
  }

  if (session) {
    try {
      await session.endSession();
    } catch {
      if (!failure) {
        failure = bootstrapError(
          "SESSION_CLEANUP_FAILED",
          "Bootstrap outcome is uncertain because the transaction session could not be closed. Verify the database before retrying."
        );
      }
    }
  }

  if (failure) throw failure;
  return { ...result, mode: "transaction" };
}

async function createOnStandalone({
  RoleModel,
  UserModel,
  config,
}) {
  let role;
  let roleCreatedByThisRun = false;

  try {
    role = await checkExistingRecords({ RoleModel, UserModel, config });
    if (!role) {
      role = await createDocument(RoleModel, SUPER_ADMIN_ROLE);
      roleCreatedByThisRun = true;
    }

    const user = await createDocument(
      UserModel,
      makeUserData(config, role)
    );
    return {
      roleId: String(role._id),
      userId: String(user._id),
      mode: "standalone",
    };
  } catch (error) {
    if (roleCreatedByThisRun) {
      try {
        const accountExists = await userExists(UserModel, {
          $or: [
            { roleId: role._id },
            { role: "SuperAdmin" },
          ],
        });

        if (accountExists) {
          throw new Error("A Super Admin account may have been created.");
        }

        const deletion = await RoleModel.deleteOne({
          _id: role._id,
          name: SUPER_ADMIN_ROLE.name,
          slug: SUPER_ADMIN_ROLE.slug,
          isSystem: true,
          status: "Active",
          permissions: [],
        });
        if (deletion.deletedCount !== 1) {
          throw new Error("The newly created Role was not safely removable.");
        }
      } catch {
        throw bootstrapError(
          "PARTIAL_FAILURE",
          "Bootstrap partially failed. Inspect the target database before retrying; no pre-existing Role was deleted."
        );
      }
    }

    if (error instanceof BootstrapError) throw error;
    throw bootstrapError(
      "STANDALONE_WRITE_FAILED",
      "Bootstrap failed on a standalone deployment. Verify the database state before retrying."
    );
  }
}

const connectMongo = async (mongoUri) => {
  await mongoose.connect(mongoUri, {
    serverSelectionTimeoutMS: 10000,
    connectTimeoutMS: 10000,
  });
  return mongoose.connection;
};

export async function bootstrapSuperAdmin({
  env = process.env,
  connect = connectMongo,
  disconnect = () => mongoose.disconnect(),
  connection = mongoose.connection,
  RoleModel = Role,
  UserModel = User,
} = {}) {
  const config = readConfig(env);
  let shouldDisconnect = false;
  let result;
  let failure;

  try {
    shouldDisconnect = true;
    const connected = await connect(config.mongoUri);
    const activeConnection = connected?.db ? connected : connection;

    if (activeConnection.name !== config.expectedDatabase) {
      throw bootstrapError(
        "DATABASE_NAME_MISMATCH",
        "The connected database does not match SUPER_ADMIN_BOOTSTRAP_EXPECTED_DB. No database writes were attempted."
      );
    }

    const mode = await detectDeploymentMode(activeConnection);
    const dependencies = {
      connection: activeConnection,
      RoleModel,
      UserModel,
      config,
    };

    result = mode === "transactional"
      ? await createWithinTransaction(dependencies)
      : await createOnStandalone(dependencies);
  } catch (error) {
    failure = error instanceof BootstrapError
      ? error
      : bootstrapError(
        "BOOTSTRAP_FAILED",
        "Bootstrap failed. Verify the target database state before retrying."
      );
  }

  if (shouldDisconnect) {
    try {
      await disconnect();
    } catch {
      if (!failure) {
        failure = bootstrapError(
          "DATABASE_CLEANUP_FAILED",
          "Bootstrap may have completed, but the database connection could not be closed. Verify the target database before retrying."
        );
      }
    }
  }

  if (failure) throw failure;
  return result;
}

const isDirectExecution =
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url;

if (isDirectExecution) {
  bootstrapSuperAdmin()
    .then(() => {
      console.info("Super Admin bootstrap completed.");
    })
    .catch((error) => {
      const code = error instanceof BootstrapError
        ? error.code
        : "BOOTSTRAP_FAILED";
      const message = error instanceof BootstrapError
        ? error.message
        : "Bootstrap failed. Verify the target database state before retrying.";
      console.error(`Super Admin bootstrap failed [${code}]: ${message}`);
      process.exitCode = 1;
    });
}
