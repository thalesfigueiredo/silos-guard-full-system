import { Router } from "express";

import { authMiddleware } from "../../middlewares/auth.middleware";
import { roleMiddleware } from "../../middlewares/role.middleware";

import {
  create,
  findAll,
  findById,
  remove,
  update
} from "./silo.controller";

const siloRoutes = Router();

siloRoutes.use(authMiddleware);

// Leitura: qualquer usuário autenticado da empresa (admin ou operador).
siloRoutes.get("/", findAll);
siloRoutes.get("/:id", findById);

// Cadastro/edição/remoção: somente admin.
siloRoutes.use(roleMiddleware("admin"));
siloRoutes.post("/", create);
siloRoutes.put("/:id", update);
siloRoutes.delete("/:id", remove);

export default siloRoutes;