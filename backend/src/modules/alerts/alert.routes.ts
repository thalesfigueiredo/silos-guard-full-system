import { Router } from "express";

import { authMiddleware } from "../../middlewares/auth.middleware";
import { roleMiddleware } from "../../middlewares/role.middleware";

import {
  acknowledge,
  findActive,
  findAll,
  findById,
  outOfRange,
  resolve
} from "./alert.controller";

export const alertRoutes = Router();

alertRoutes.use(authMiddleware);

alertRoutes.get("/", findAll);
alertRoutes.get("/active", findActive);
// Precisa vir antes de "/:id", senão "out-of-range" seria lido como um id.
alertRoutes.get("/out-of-range", outOfRange);
alertRoutes.get("/:id", findById);

alertRoutes.patch(
  "/:id/acknowledge",
  roleMiddleware("admin", "operator"),
  acknowledge
);

alertRoutes.patch(
  "/:id/resolve",
  roleMiddleware("admin", "operator"),
  resolve
);