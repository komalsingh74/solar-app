import mongoose from "mongoose";
import Employee from "../models/hrms/Employee.js";
import Role from "../models/roleSchema.js";
import User from "../models/userSchema.js";
import AppError from "../utils/AppError.js";

const validId = mongoose.isValidObjectId;

const assertId = (value, label, code) => {
  if (typeof value !== "string" || !validId(value)) {
    throw new AppError(`A valid ${label} is required`, 400, code);
  }
};

const queryInSession = (query, session) => query.session(session);

const loadEmployeeAndLinkedUser = async ({ employeeId, session, models }) => {
  const employee = await queryInSession(
    models.Employee.findById(employeeId),
    session
  );
  if (!employee) {
    throw new AppError("Employee not found", 404, "EMPLOYEE_NOT_FOUND");
  }

  const linkedUsers = await queryInSession(
    models.User.find({ employeeId: employee._id }).select("_id employeeId roleId"),
    session
  ).lean();

  if (linkedUsers.length === 0) {
    throw new AppError(
      "No User account is linked to this Employee",
      404,
      "LINKED_USER_NOT_FOUND"
    );
  }
  if (linkedUsers.length !== 1) {
    throw new AppError(
      "The Employee has an ambiguous User relationship",
      409,
      "AMBIGUOUS_LINKED_USERS"
    );
  }

  return { employee, user: linkedUsers[0] };
};

const loadRole = async ({ roleId, session, models }) => queryInSession(
  models.Role.findById(roleId).select("slug status isSystem"),
  session
).lean();

const assertActiveRole = (role, { missingCode = "ROLE_NOT_FOUND", label = "Role" } = {}) => {
  if (!role) throw new AppError(`${label} not found`, 404, missingCode);
  if (role.status !== "Active") {
    throw new AppError(`${label} is not active`, 409, "ROLE_INACTIVE");
  }
};

const incrementActiveRoleVersion = async ({ roleId, session, models, label }) => {
  const result = await models.Role.updateOne(
    { _id: roleId, status: "Active" },
    { $inc: { assignmentVersion: 1 } },
    { session, runValidators: true, upsert: false }
  );

  if (result.matchedCount !== 1) {
    throw new AppError(`${label} is no longer active`, 409, "ROLE_INACTIVE");
  }
};

const withTransaction = async (connection, operation) => {
  let session;
  try {
    session = await connection.startSession();
    let result;
    await session.withTransaction(async () => {
      result = await operation(session);
    });
    return result;
  } catch (error) {
    if (error instanceof AppError) throw error;
    // The driver retries transient transaction failures and uncertain commits
    // through withTransaction. Anything escaping it is surfaced safely; callers
    // must not retry the writes outside a transaction.
    throw new AppError(
      "Role assignment could not be completed transactionally",
      503,
      "ROLE_ASSIGNMENT_TRANSACTION_FAILED"
    );
  } finally {
    if (session) {
      try {
        await session.endSession();
      } catch {
        // Do not replace the operation result/error with session cleanup noise.
      }
    }
  }
};

export function createRoleAssignmentService({
  connection = mongoose.connection,
  EmployeeModel = Employee,
  RoleModel = Role,
  UserModel = User,
} = {}) {
  const models = {
    Employee: EmployeeModel,
    Role: RoleModel,
    User: UserModel,
  };

  const assignInitialRole = async ({ employeeId, roleId }) => {
    assertId(employeeId, "employee ID", "INVALID_ID");
    assertId(roleId, "role ID", "INVALID_ROLE_ID");

    return withTransaction(connection, async (session) => {
      const { employee, user } = await loadEmployeeAndLinkedUser({
        employeeId,
        session,
        models,
      });
      const role = await loadRole({ roleId, session, models });
      assertActiveRole(role);
      if (role.slug === "super-admin") {
        throw new AppError(
          "The Super Admin Role cannot be assigned through this endpoint",
          403,
          "SUPER_ADMIN_ASSIGNMENT_FORBIDDEN"
        );
      }

      const targetRoleId = String(role._id);
      const currentRoleId = user.roleId ? String(user.roleId) : null;
      if (currentRoleId === targetRoleId) {
        return { employeeId: String(employee._id), userId: String(user._id), roleId: targetRoleId };
      }
      if (currentRoleId !== null) {
        throw new AppError(
          "A different Role is already assigned to this User",
          409,
          "ROLE_ALREADY_ASSIGNED"
        );
      }

      await incrementActiveRoleVersion({
        roleId: role._id,
        session,
        models,
        label: "Role",
      });

      const updateResult = await models.User.updateOne(
        {
          _id: user._id,
          employeeId: employee._id,
          roleId: null,
        },
        { $set: { roleId: role._id } },
        { session, runValidators: true, upsert: false }
      );
      if (updateResult.matchedCount !== 1) {
        throw new AppError(
          "A different Role is already assigned to this User",
          409,
          "ROLE_ALREADY_ASSIGNED"
        );
      }

      return { employeeId: String(employee._id), userId: String(user._id), roleId: targetRoleId };
    });
  };

  const reassignRole = async ({ employeeId, roleId, expectedCurrentRoleId }) => {
    assertId(employeeId, "employee ID", "INVALID_ID");
    assertId(roleId, "role ID", "INVALID_ROLE_ID");
    assertId(expectedCurrentRoleId, "expected current role ID", "INVALID_CURRENT_ROLE_ID");

    return withTransaction(connection, async (session) => {
      const { employee, user } = await loadEmployeeAndLinkedUser({
        employeeId,
        session,
        models,
      });
      const currentRoleId = user.roleId ? String(user.roleId) : null;
      if (currentRoleId !== expectedCurrentRoleId) {
        throw new AppError(
          "The User Role assignment has changed",
          409,
          "ROLE_ASSIGNMENT_CHANGED"
        );
      }

      const sourceRole = await loadRole({
        roleId: expectedCurrentRoleId,
        session,
        models,
      });
      assertActiveRole(sourceRole, { label: "Current Role" });
      const targetRole = expectedCurrentRoleId === roleId
        ? sourceRole
        : await loadRole({ roleId, session, models });
      assertActiveRole(targetRole, { label: "Target Role" });

      if (sourceRole.slug === "super-admin" || targetRole.slug === "super-admin") {
        throw new AppError(
          "The Super Admin Role cannot be assigned through this endpoint",
          403,
          "SUPER_ADMIN_ASSIGNMENT_FORBIDDEN"
        );
      }

      if (expectedCurrentRoleId === roleId) {
        return { employeeId: String(employee._id), userId: String(user._id), roleId };
      }

      const rolesInWriteOrder = [sourceRole, targetRole]
        .sort((left, right) => String(left._id).localeCompare(String(right._id)));
      for (const role of rolesInWriteOrder) {
        await incrementActiveRoleVersion({
          roleId: role._id,
          session,
          models,
          label: String(role._id) === String(sourceRole._id)
            ? "Current Role"
            : "Target Role",
        });
      }

      const updateResult = await models.User.updateOne(
        {
          _id: user._id,
          employeeId: employee._id,
          roleId: expectedCurrentRoleId,
        },
        { $set: { roleId: targetRole._id } },
        { session, runValidators: true, upsert: false }
      );
      if (updateResult.matchedCount !== 1) {
        throw new AppError(
          "The User Role assignment has changed",
          409,
          "ROLE_ASSIGNMENT_CHANGED"
        );
      }

      return { employeeId: String(employee._id), userId: String(user._id), roleId: String(targetRole._id) };
    });
  };

  const deactivateRole = async ({ roleId }) => {
    assertId(roleId, "role ID", "INVALID_ROLE_ID");

    return withTransaction(connection, async (session) => {
      const role = await loadRole({ roleId, session, models });
      if (!role) throw new AppError("Role not found", 404, "ROLE_NOT_FOUND");
      if (role.isSystem === true) {
        throw new AppError("System Roles cannot be changed", 403, "SYSTEM_ROLE_IMMUTABLE");
      }
      if (role.slug === "super-admin") {
        throw new AppError("The Super Admin Role cannot be changed", 403, "SUPER_ADMIN_ROLE_PROTECTED");
      }
      if (role.status !== "Active") {
        throw new AppError("Role is not active", 409, "ROLE_INACTIVE");
      }

      const activeCustomRoleFilter = {
        _id: role._id,
        status: "Active",
        isSystem: { $ne: true },
        slug: { $ne: "super-admin" },
      };
      const coordinationResult = await models.Role.updateOne(
        activeCustomRoleFilter,
        { $inc: { assignmentVersion: 1 } },
        { session, runValidators: true, upsert: false }
      );
      if (coordinationResult.matchedCount !== 1) {
        throw new AppError(
          "Role changed while deactivation was in progress",
          409,
          "ROLE_DEACTIVATION_CONFLICT"
        );
      }

      const assignedUserCount = await models.User.countDocuments(
        { roleId: role._id },
        { session }
      );
      if (assignedUserCount > 0) {
        throw new AppError(
          "Reassign Users before deactivating this Role",
          409,
          "ROLE_IN_USE"
        );
      }

      const statusResult = await models.Role.updateOne(
        activeCustomRoleFilter,
        { $set: { status: "Inactive" } },
        { session, runValidators: true, upsert: false }
      );
      if (statusResult.matchedCount !== 1) {
        throw new AppError(
          "Role changed while deactivation was in progress",
          409,
          "ROLE_DEACTIVATION_CONFLICT"
        );
      }

      return { roleId: String(role._id), status: "Inactive" };
    });
  };

  return { assignInitialRole, reassignRole, deactivateRole };
}

const defaultService = createRoleAssignmentService();

export const assignInitialEmployeeUserRole = (input) => defaultService.assignInitialRole(input);
export const reassignEmployeeUserRole = (input) => defaultService.reassignRole(input);
export const deactivateRole = (input) => defaultService.deactivateRole(input);

