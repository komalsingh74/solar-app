import assert from "node:assert/strict";
import { test } from "node:test";
import Role from "../models/roleSchema.js";
import User from "../models/userSchema.js";

test("users can share a role and roles store permissions", () => {
  const roleId = new Role({
    name: "Sales",
    permissions: ["leads.view", "leads.create"],
  })._id;
  const firstUser = new User({
    name: "First User",
    email: "first@example.com",
    password: "password123",
    roleId,
  });
  const secondUser = new User({
    name: "Second User",
    email: "second@example.com",
    password: "password123",
    roleId,
  });

  assert.equal(User.schema.path("roleId").options.ref, "Role");
  assert.equal(firstUser.roleId.toString(), secondUser.roleId.toString());
  const role = new Role({ name: "Sales", permissions: ["leads.view"] });
  assert.deepEqual(role.permissions, ["leads.view"]);
  assert.equal(firstUser.validateSync(), undefined);
  assert.equal(secondUser.validateSync(), undefined);
});

test("Role accepts lowercase kebab-case slugs", async () => {
  const role = new Role({ name: "Sales", slug: "sales-team" });
  await role.validate();

  assert.equal(role.slug, "sales-team");
});

test("Role slug validator rejects uppercase and malformed slug formats", async () => {
  const slugValidator = Role.schema.path("slug").validators.find(
    (validator) => validator.type === "regexp"
  );
  assert.ok(slugValidator);
  assert.equal(slugValidator.validator("Sales-Team"), false);
  assert.equal(slugValidator.validator("sales_team"), false);
  assert.equal(slugValidator.validator("-sales"), false);
  assert.equal(slugValidator.validator("sales--team"), false);

  const invalidRole = new Role({ name: "Sales", slug: "sales_team" });
  await assert.rejects(invalidRole.validate(), { name: "ValidationError" });
});

test("Role slug preserves lowercase normalization, trimming, and generation", async () => {
  const explicitSlug = new Role({
    name: "Sales",
    slug: "  SALES-TEAM  ",
  });
  await explicitSlug.validate();
  assert.equal(explicitSlug.slug, "sales-team");

  const generatedSlug = new Role({ name: "Field Service Team" });
  await generatedSlug.validate();
  assert.equal(generatedSlug.slug, "field-service-team");
});

test("Role accepts registered permissions and rejects unknown or duplicate permissions", async () => {
  const validRole = new Role({
    name: "Sales Team",
    slug: "sales-team",
    permissions: ["leads.view", "leads.assign"],
  });
  await validRole.validate();

  const unknownRole = new Role({
    name: "Unknown Permission",
    slug: "unknown-permission",
    permissions: ["leads.archive"],
  });
  await assert.rejects(unknownRole.validate(), (error) => {
    assert.equal(error.name, "ValidationError");
    assert.match(error.errors.permissions.message, /not registered/);
    return true;
  });

  const duplicateRole = new Role({
    name: "Duplicate Permission",
    slug: "duplicate-permission",
    permissions: ["leads.view", "leads.view"],
  });
  await assert.rejects(duplicateRole.validate(), (error) => {
    assert.equal(error.name, "ValidationError");
    assert.match(error.errors.permissions.message, /duplicated/);
    return true;
  });

  const malformedRole = new Role({
    name: "Malformed Permission",
    slug: "malformed-permission",
    permissions: ["leads:view"],
  });
  await assert.rejects(malformedRole.validate(), (error) => {
    assert.equal(error.name, "ValidationError");
    assert.match(error.errors.permissions.message, /resource\.action/);
    return true;
  });
});

test("Role rejects scalar permission input instead of casting it to an array", async () => {
  const role = new Role({
    name: "Scalar Permission",
    slug: "scalar-permission",
    permissions: "leads.view",
  });

  await assert.rejects(role.validate(), (error) => {
    assert.equal(error.name, "ValidationError");
    assert.match(error.errors.permissions.message, /Cast to Array failed/);
    return true;
  });
});

test("Role preserves permission lowercase and trim normalization for arrays", async () => {
  const role = new Role({
    name: "Normalized Permission",
    slug: "normalized-permission",
    permissions: ["  LEADS.VIEW  "],
  });

  await role.validate();
  assert.deepEqual(role.permissions, ["leads.view"]);
});
