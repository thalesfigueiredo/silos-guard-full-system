import { Router } from "express";

import { authMiddleware } from "../../middlewares/auth.middleware";
import { roleMiddleware } from "../../middlewares/role.middleware";

import {
  create,
  findAll,
  findById,
  remove,
  update
} from "./company.controller";

const companyRoutes = Router();

companyRoutes.use(authMiddleware);
companyRoutes.use(roleMiddleware("admin"));

companyRoutes.post("/", create);
companyRoutes.get("/", findAll);
companyRoutes.get("/:id", findById);
companyRoutes.put("/:id", update);
companyRoutes.delete("/:id", remove);

export default companyRoutes;