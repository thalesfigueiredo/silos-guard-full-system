import { Router } from "express";

import { authMiddleware } from "../../middlewares/auth.middleware";
import { roleMiddleware } from "../../middlewares/role.middleware";

import {
  create,
  findAll,
  history,
  latest,
  recent
} from "./sensor-reading.controller";

const sensorReadingRoutes = Router();

sensorReadingRoutes.use(authMiddleware);

// Cadastro manual de leitura: somente admin.
sensorReadingRoutes.post(
  "/",
  roleMiddleware("admin"),
  create
);

// Consulta das leituras de um silo.
sensorReadingRoutes.get(
  "/silo/:siloId",
  findAll
);

// Consulta da última leitura de um silo.
sensorReadingRoutes.get(
  "/silo/:siloId/latest",
  latest
);

// Histórico em faixas de tempo (para os gráficos): ?hours=24&points=240
sensorReadingRoutes.get(
  "/silo/:siloId/history",
  history
);

// Últimas leituras, da mais nova para a mais antiga: ?limit=15
sensorReadingRoutes.get(
  "/silo/:siloId/recent",
  recent
);

export default sensorReadingRoutes; 