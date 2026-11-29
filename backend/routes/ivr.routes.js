import { Router } from "express";
import requireAuth from "../middleware/requireAuth.js";
import requirePermission from "../middleware/requirePermission.js";
import { getConfiguration, saveConfiguration, settingsStatus, saveProviderSettings, getMappingSettings, saveMappingSettings } from "../controllers/ivr.controller.js";

const router = Router();
router.use(requireAuth);
router.get("/configuration", requirePermission("ivr-settings.view"), getConfiguration);
router.put("/configuration", requirePermission("ivr-settings.edit"), saveConfiguration);
router.get("/settings/status", requirePermission("ivr-settings.view"), settingsStatus);
router.put("/settings/provider", requirePermission("ivr-settings.edit"), saveProviderSettings);
router.get("/mapping", requirePermission("ivr-settings.view"), getMappingSettings);
router.put("/mapping", requirePermission("ivr-settings.edit"), saveMappingSettings);
export default router;
