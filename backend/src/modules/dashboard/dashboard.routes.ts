import { Router } from "express";

import { authMiddleware } from "../../middlewares/auth.middleware";

import { summary } from "./dashboard.controller";

export const dashboardRoutes = Router();

dashboardRoutes.use(authMiddleware);

dashboardRoutes.get("/summary", summary);