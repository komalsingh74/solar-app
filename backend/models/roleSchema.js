
import mongoose from "mongoose";
import { validatePermissions } from "../constants/permissions.js";

const roleSchema = new mongoose.Schema(
  {
    // Role display name
    name: {
      type: String,
      required: [true, "Role name is required"],
      trim: true,
    },

    // Unique identifier for backend
    slug: {
      type: String,
      required: [true, "Role slug is required"],
      lowercase: true,
      trim: true,
      unique: true,
      match: [
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
        "Role slug must be lowercase kebab-case",
      ],
    },

    // Role description
    description: {
      type: String,
      trim: true,
      default: "",
    },

    // Permissions assigned to this role
    permissions: {
      type: [
        {
          type: String,
          trim: true,
          lowercase: true,
        },
      ],
      castNonArrays: false,
      default: [],
      validate: {
        validator: (permissions) => validatePermissions(permissions).valid,
        message: ({ value }) => {
          const result = validatePermissions(value);
          return `Invalid role permissions: ${result.errors
            .map((error) => error.message)
            .join(" ")}`;
        },
      },
    },

    // Internal coordination counter for User Role assignment transactions.
    assignmentVersion: {
      type: Number,
      default: 0,
      min: 0,
      select: false,
    },

    // true = Default/System role
    // false = Custom role created by admin
    isSystem: {
      type: Boolean,
      default: false,
    },

    // Role activation status
    status: {
      type: String,
      enum: ["Active", "Inactive"],
      default: "Active",
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Generate slug automatically from role name
roleSchema.pre("validate", function () {
  if (!this.slug && this.name) {
    this.slug = this.name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  }
});

// Prevent duplicate role names (case-insensitive)
roleSchema.index(
  { name: 1 },
  {
    unique: true,
    collation: {
      locale: "en",
      strength: 2,
    },
  }
);

const Role =
  mongoose.models.Role ||
  mongoose.model("Role", roleSchema);

export default Role;
