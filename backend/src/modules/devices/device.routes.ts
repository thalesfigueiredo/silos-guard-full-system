import { Router } from "express";

import { authMiddleware } from "../../middlewares/auth.middleware";
import { roleMiddleware } from "../../middlewares/role.middleware";

import {
  brokerInfo,
  create,
  findAll,
  findById,
  remove,
  update
} from "./device.controller";

const deviceRoutes = Router();

deviceRoutes.use(authMiddleware);

// Leitura: qualquer usuário autenticado da empresa (admin ou operador).
deviceRoutes.get("/", findAll);
deviceRoutes.get("/broker-info", brokerInfo);
deviceRoutes.get("/:id", findById);

// Cadastro/edição/remoção: somente admin.
deviceRoutes.use(roleMiddleware("admin"));
deviceRoutes.post("/", create);
deviceRoutes.put("/:id", update);
deviceRoutes.delete("/:id", remove);

export default deviceRoutes;