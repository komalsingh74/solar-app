import { Router } from "express";
import { createInvoice, deleteInvoice, invoiceOptions, listInvoices, sendInvoice, updateInvoice } from "../controllers/invoice.controller.js";
import requireAuth from "../middleware/requireAuth.js";
import requirePermission from "../middleware/requirePermission.js";

const router = Router();
router.use(requireAuth);
router.get("/options", requirePermission("invoices.view"), invoiceOptions);
router.route("/")
  .get(requirePermission("invoices.view"), listInvoices)
  .post(requirePermission("invoices.create"), createInvoice);
router.post("/:id/send", requirePermission("invoices.send"), sendInvoice);
router.route("/:id")
  .patch(requirePermission("invoices.edit"), updateInvoice)
  .delete(requirePermission("invoices.delete"), deleteInvoice);
export default router;
