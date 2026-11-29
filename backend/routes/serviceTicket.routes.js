import { Router } from "express";
import { createServiceTicket, deleteServiceTicket, listServiceTickets, serviceTicketOptions, updateServiceTicket, updateServiceTicketStatus } from "../controllers/serviceTicket.controller.js";
import requireAuth from "../middleware/requireAuth.js";
import requirePermission from "../middleware/requirePermission.js";

const router = Router();
router.use(requireAuth);
router.get("/options", requirePermission("service-tickets.view"), serviceTicketOptions);
router.route("/")
  .get(requirePermission("service-tickets.view"), listServiceTickets)
  .post(requirePermission("service-tickets.create"), createServiceTicket);
router.patch("/:id/status", requirePermission("service-tickets.change-status"), updateServiceTicketStatus);
router.route("/:id")
  .patch(requirePermission("service-tickets.edit"), updateServiceTicket)
  .delete(requirePermission("service-tickets.delete"), deleteServiceTicket);
export default router;
