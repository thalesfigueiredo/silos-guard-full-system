import { env } from "../../config/env";
import { Router } from "express";
import { authMiddleware } from "../../middlewares/auth.middleware";

import {
  loginController,
  registerController,
  selectCompanyController,
} from "./auth.controller";

const authRoutes = Router();

authRoutes.get("/config", (_req, res) => res.json({ registrationOpen: env.registrationOpen }));
authRoutes.post("/register", registerController);
authRoutes.post("/login", loginController);
authRoutes.post("/select-company", authMiddleware, selectCompanyController);

export default authRoutes;