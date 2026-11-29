import requirePermission from "./requirePermission.js";

const requireAdmin = requirePermission("roles.manage-permissions");

export default requireAdmin;
