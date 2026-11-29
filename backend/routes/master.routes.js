import express from "express";
import {
  createMasterRecord,
  deleteMasterRecord,
  getMasterRecord,
  listMasterRecords,
  updateMasterRecord,
} from "../controllers/masters/master.controller.js";
import {
  createCustomer,
  deleteCustomer,
  getCustomer,
  listCustomers,
  getCustomerDocument,
  uploadCustomerDocument,
  updateCustomer,
} from "../controllers/masters/customer.controller.js";
import {
  createItem,
  deleteItem,
  getItem,
  listItems,
  listProductCategories,
  updateItem,
} from "../controllers/masters/item.controller.js";
import requireAuth from "../middleware/requireAuth.js";
import requirePermission from "../middleware/requirePermission.js";
import { documentUpload } from "../middleware/upload.js";

const masterRoutes = express.Router();

masterRoutes.use(requireAuth);
masterRoutes.get(
  "/product-categories",
  requirePermission("product-categories.view"),
  listProductCategories
);

masterRoutes
  .route("/customers")
  .get(requirePermission("customers.view"), listCustomers)
  .post(requirePermission("customers.create"), createCustomer);
masterRoutes
  .route("/customers/:id")
  .get(requirePermission("customers.view"), getCustomer)
  .patch(requirePermission("customers.edit"), updateCustomer)
  .delete(requirePermission("customers.delete"), deleteCustomer);
masterRoutes.post(
  "/customers/:id/documents",
  requirePermission("customers.upload-documents"),
  documentUpload.single("document"),
  uploadCustomerDocument
);
masterRoutes.get(
  "/customers/:id/documents/:documentId/content",
  requirePermission("customers.view"),
  getCustomerDocument
);

masterRoutes
  .route("/items")
  .get(requirePermission("items.view"), listItems)
  .post(requirePermission("items.create"), createItem);
masterRoutes
  .route("/items/:id")
  .get(requirePermission("items.view"), getItem)
  .patch(requirePermission("items.edit"), updateItem)
  .delete(requirePermission("items.delete"), deleteItem);

for (const resource of [
  "lead-sources",
  "suppliers",
  "warehouses",
  "expense-categories",
]) {
  masterRoutes
    .route(`/${resource}`)
    .get(requirePermission(`${resource}.view`), listMasterRecords(resource))
    .post(requirePermission(`${resource}.create`), createMasterRecord(resource));

  masterRoutes
    .route(`/${resource}/:id`)
    .get(requirePermission(`${resource}.view`), getMasterRecord(resource))
    .patch(requirePermission(`${resource}.edit`), updateMasterRecord(resource))
    .delete(requirePermission(`${resource}.delete`), deleteMasterRecord(resource));
}

export default masterRoutes;
