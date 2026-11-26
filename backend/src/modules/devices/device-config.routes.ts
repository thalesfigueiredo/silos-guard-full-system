import { Router } from "express";

import { getDeviceConfig } from "./device-config.controller";
import { deviceAuthMiddleware } from "../../middlewares/device-auth.middleware";

const deviceConfigRoutes = Router();

deviceConfigRoutes.get("/", deviceAuthMiddleware, getDeviceConfig);

export default deviceConfigRoutes;
