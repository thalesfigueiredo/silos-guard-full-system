import { NextFunction, Response } from "express";

import { AuthenticatedRequest } from "../../middlewares/auth.middleware";

import {
  createSensorReading,
  findReadingHistory,
  findReadingsBySilo,
  findLatestReadingBySilo,
  findRecentReadings
} from "./sensor-reading.service";

function parseOptionalNumber(
  value: unknown
): number | null | undefined {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  const parsed = Number(value);

  if (!Number.isFinite(parsed)) {
    return undefined;
  }

  return parsed;
}

export async function create(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({
        message: "Usuário não autenticado."
      });
      return;
    }

    if (req.user.companyId === undefined) {
      res.status(400).json({
        message: "Selecione uma empresa antes de continuar."
      });
      return;
    }

    const siloId = Number(req.body.siloId);

    if (!Number.isInteger(siloId) || siloId <= 0) {
      res.status(400).json({
        message: "siloId deve ser um número inteiro válido."
      });
      return;
    }

    const temperature = parseOptionalNumber(req.body.temperature);
    const humidity = parseOptionalNumber(req.body.humidity);
    const luminosity = parseOptionalNumber(req.body.luminosity);
    const level = parseOptionalNumber(req.body.level);
    const smoke = parseOptionalNumber(req.body.smoke);

    if (
      temperature === undefined ||
      humidity === undefined ||
      luminosity === undefined ||
      level === undefined ||
      smoke === undefined
    ) {
      res.status(400).json({
        message: "Os valores dos sensores devem ser numéricos."
      });
      return;
    }

    if (
      humidity !== null &&
      (humidity < 0 || humidity > 100)
    ) {
      res.status(400).json({
        message: "A umidade deve estar entre 0 e 100."
      });
      return;
    }

    if (
      level !== null &&
      (level < 0 || level > 100)
    ) {
      res.status(400).json({
        message: "O nível deve estar entre 0 e 100."
      });
      return;
    }

    const measuredAt = req.body.measuredAt
      ? new Date(req.body.measuredAt)
      : undefined;

    if (measuredAt && Number.isNaN(measuredAt.getTime())) {
      res.status(400).json({
        message: "A data da leitura é inválida."
      });
      return;
    }

    const reading = await createSensorReading(
      {
        siloId,
        temperature,
        humidity,
        luminosity,
        level,
        smoke,
        measuredAt
      },
      req.user.companyId
    );

    res.status(201).json({
      message: "Leitura registrada com sucesso.",
      reading
    });
  } catch (error) {
    next(error);
  }
}

export async function findAll(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({
        message: "Usuário não autenticado."
      });
      return;
    }

    if (req.user.companyId === undefined) {
      res.status(400).json({
        message: "Selecione uma empresa antes de continuar."
      });
      return;
    }

    const siloId = Number(req.params.siloId);

    if (!Number.isInteger(siloId) || siloId <= 0) {
      res.status(400).json({
        message: "ID do silo inválido."
      });
      return;
    }

    const startDate = req.query.startDate
      ? new Date(String(req.query.startDate))
      : undefined;

    const endDate = req.query.endDate
      ? new Date(String(req.query.endDate))
      : undefined;

    if (
      (startDate && Number.isNaN(startDate.getTime())) ||
      (endDate && Number.isNaN(endDate.getTime()))
    ) {
      res.status(400).json({
        message: "Período de consulta inválido."
      });
      return;
    }

    if (startDate && endDate && startDate > endDate) {
      res.status(400).json({
        message: "A data inicial não pode ser posterior à data final."
      });
      return;
    }

    const readings = await findReadingsBySilo(
      siloId,
      req.user.companyId,
      startDate,
      endDate
    );

    if (!readings) {
      res.status(404).json({
        message: "Silo não encontrado."
      });
      return;
    }

    res.status(200).json(readings);
  } catch (error) {
    next(error);
  }
}

export async function latest(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({
        message: "Usuário não autenticado."
      });
      return;
    }

    if (req.user.companyId === undefined) {
      res.status(400).json({
        message: "Selecione uma empresa antes de continuar."
      });
      return;
    }

    const siloId = Number(req.params.siloId);

    if (!Number.isInteger(siloId) || siloId <= 0) {
      res.status(400).json({
        message: "ID do silo inválido."
      });
      return;
    }

    const reading = await findLatestReadingBySilo(
      siloId,
      req.user.companyId
    );

    if (!reading) {
      res.status(404).json({
        message: "Silo não encontrado ou sem leituras."
      });
      return;
    }

    res.status(200).json(reading);
  } catch (error) {
    next(error);
  }
}

// Lê um parâmetro inteiro da query com padrão e limites. Retorna null se inválido.
function parseIntParam(
  value: unknown,
  defaultValue: number,
  min: number,
  max: number
): number | null {
  if (value === undefined || value === "") {
    return defaultValue;
  }

  const parsed = Number(value);

  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    return null;
  }

  return parsed;
}

// GET /silo/:siloId/history?hours=24&points=240
export async function history(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({
        message: "Usuário não autenticado."
      });
      return;
    }

    if (req.user.companyId === undefined) {
      res.status(400).json({
        message: "Selecione uma empresa antes de continuar."
      });
      return;
    }

    const siloId = Number(req.params.siloId);

    if (!Number.isInteger(siloId) || siloId <= 0) {
      res.status(400).json({
        message: "ID do silo inválido."
      });
      return;
    }

    const hours = parseIntParam(req.query.hours, 24, 1, 720);
    const points = parseIntParam(req.query.points, 240, 30, 600);

    if (hours === null || points === null) {
      res.status(400).json({
        message:
          "Parâmetros inválidos: hours deve ser de 1 a 720 e points de 30 a 600."
      });
      return;
    }

    const result = await findReadingHistory(
      siloId,
      req.user.companyId,
      hours,
      points
    );

    if (!result) {
      res.status(404).json({
        message: "Silo não encontrado."
      });
      return;
    }

    res.status(200).json({
      siloId,
      hours,
      from: result.from,
      to: result.to,
      bucketSeconds: result.bucketSeconds,
      points: result.points
    });
  } catch (error) {
    next(error);
  }
}

// GET /silo/:siloId/recent?limit=15
export async function recent(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({
        message: "Usuário não autenticado."
      });
      return;
    }

    if (req.user.companyId === undefined) {
      res.status(400).json({
        message: "Selecione uma empresa antes de continuar."
      });
      return;
    }

    const siloId = Number(req.params.siloId);

    if (!Number.isInteger(siloId) || siloId <= 0) {
      res.status(400).json({
        message: "ID do silo inválido."
      });
      return;
    }

    const limit = parseIntParam(req.query.limit, 15, 1, 200);

    if (limit === null) {
      res.status(400).json({
        message: "O parâmetro limit deve ser um inteiro de 1 a 200."
      });
      return;
    }

    const readings = await findRecentReadings(
      siloId,
      req.user.companyId,
      limit
    );

    if (!readings) {
      res.status(404).json({
        message: "Silo não encontrado."
      });
      return;
    }

    res.status(200).json(readings);
  } catch (error) {
    next(error);
  }
}
