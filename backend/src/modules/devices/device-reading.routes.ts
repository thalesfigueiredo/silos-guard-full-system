import { Router } from "express";

import {
  createReadingFromDevice
} from "./device-reading.controller";

import {
  deviceAuthMiddleware
} from "../../middlewares/device-auth.middleware";

const deviceReadingRoutes = Router();

deviceReadingRoutes.post(
  "/",
  deviceAuthMiddleware,
  createReadingFromDevice
);

export default deviceReadingRoutes;