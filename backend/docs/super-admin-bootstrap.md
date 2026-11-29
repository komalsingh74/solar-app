# One-time Super Admin bootstrap

This procedure creates one separate Super Admin account for the single-client
Solar ERP. It does not promote or modify the existing Employee account.

The script is not part of server startup. Run it manually from the backend
directory only after approval:

```text
node scripts/bootstrap-super-admin.js
```

## Before running

1. Take and verify a restorable backup of the intended MongoDB database using
   the deployment's approved backup process. Store it securely.
2. Set `MONGO_URI` to the intended database and set
   `SUPER_ADMIN_BOOTSTRAP_EXPECTED_DB` to its exact database name. The script
   compares that value with the connected database before any write.
3. Temporarily set `SUPER_ADMIN_BOOTSTRAP_ENABLED=true` and
   `SUPER_ADMIN_BOOTSTRAP_BACKUP_CONFIRMED=true`.
4. Supply `SUPER_ADMIN_NAME`, `SUPER_ADMIN_EMAIL`, and
   `SUPER_ADMIN_PASSWORD` through a protected environment or secrets manager.
   Do not put credentials in source control, command history, tickets, or logs.
   The password must satisfy the User schema's minimum length of eight.

The script does not print `MONGO_URI`, email, name, or password. It fails closed
if a required setting is missing, the enable or backup flag is not exactly
`true`, the database name differs, or the MongoDB topology cannot be verified.

## Records and safeguards

The script creates or reuses only a Role whose values exactly match:

- `name`: `Super Admin`
- `slug`: `super-admin`
- `isSystem`: `true`
- `status`: `Active`
- `permissions`: `[]`

An existing mismatched Role is never repaired or overwritten. Any existing
Super Admin account blocks execution, including inactive accounts and legacy
Users with `role: "SuperAdmin"`. A duplicate normalized email also blocks
execution.

The new User is created with `User.create()` so the existing save hook hashes
the password. It is linked by `roleId`; the legacy `role: "SuperAdmin"` value
is used only for compatibility. Authorization remains based on the active
database User and Role. No wildcard permissions are assigned.

The current application has no normal Role-management routes or controllers.
The bootstrap itself never edits or deletes a Role. Future Role APIs must
protect system Roles from editing, deactivation, permission changes, and
deletion.

## Failure handling and reruns

The script checks MongoDB topology and transaction-capable wire version before
writing. It uses a transaction only for a replica set with `maxWireVersion` 7
or higher or a sharded deployment with `maxWireVersion` 8 or higher. A
transaction failure does not trigger a sequential retry. Sequential compensation
is used only when MongoDB positively identifies the deployment as standalone.
For a confirmed standalone deployment, it creates the Role and then the User;
if User creation fails, it may delete only the Role created by that invocation,
and only after confirming no Super Admin User references it. A pre-existing
Role is never automatically deleted.

If a standalone operation has an uncertain partial result or cleanup fails,
inspect the target database before retrying. A matching Role without a User may
be verified and reused. A successfully created Super Admin User makes reruns
abort without overwriting records.

## Concurrent execution

Only one bootstrap execution is allowed at a time. Operators must ensure that
no other person, terminal, process, or deployment is running the script
simultaneously. The script does not provide a distributed lock, so concurrent
execution is unsupported. In particular, standalone compensation assumes that
no concurrent bootstrap can assign the newly created Role between its reference
check and cleanup.

## After successful creation

Remove `SUPER_ADMIN_BOOTSTRAP_ENABLED`, the backup acknowledgment, and all
`SUPER_ADMIN_*` credentials from the environment or secrets manager. Keep the
script out of server startup and do not leave bootstrap credentials in a
committed or persistent `.env` file.
