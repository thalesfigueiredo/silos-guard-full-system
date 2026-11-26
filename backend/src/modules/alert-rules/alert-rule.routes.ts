import { Router } from "express";

import { authMiddleware } from "../../middlewares/auth.middleware";
import { roleMiddleware } from "../../middlewares/role.middleware";

import {
  create,
  findAll,
  findById,
  remove,
  update
} from "./alert-rule.controller";

const alertRuleRoutes = Router();

alertRuleRoutes.use(authMiddleware);
alertRuleRoutes.use(roleMiddleware("admin"));

alertRuleRoutes.post("/", create);
alertRuleRoutes.get("/", findAll);
alertRuleRoutes.get("/:id", findById);
alertRuleRoutes.put("/:id", update);
alertRuleRoutes.delete("/:id", remove);

export default alertRuleRoutes;