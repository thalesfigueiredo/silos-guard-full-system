import { NextFunction, Response } from "express";

import { AuthenticatedRequest } from "../../middlewares/auth.middleware";

import {
  acknowledgeAlert,
  computeOutOfRange,
  findActiveAlerts,
  findAlertById,
  findAllAlerts,
  resolveAlert
} from "./alert.service";

export async function findAll(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (req.user?.companyId === undefined) {
      res.status(400).json({
        message: "Selecione uma empresa antes de continuar."
      });
      return;
    }

    const companyId = req.user.companyId;

    const alerts = await findAllAlerts(companyId);

    res.json(alerts);
  } catch (error) {
    next(error);
  }
}

export async function findActive(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (req.user?.companyId === undefined) {
      res.status(400).json({
        message: "Selecione uma empresa antes de continuar."
      });
      return;
    }

    const companyId = req.user.companyId;

    const alerts = await findActiveAlerts(companyId);

    res.json(alerts);
  } catch (error) {
    next(error);
  }
}

export async function findById(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (req.user?.companyId === undefined) {
      res.status(400).json({
        message: "Selecione uma empresa antes de continuar."
      });
      return;
    }

    const companyId = req.user.companyId;
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({
        message: "ID do alerta inválido."
      });
      return;
    }

    const alert = await findAlertById(id, companyId);

    if (!alert) {
      res.status(404).json({
        message: "Alerta não encontrado."
      });
      return;
    }

    res.json(alert);
  } catch (error) {
    next(error);
  }
}

export async function acknowledge(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (req.user?.companyId === undefined) {
      res.status(400).json({
        message: "Selecione uma empresa antes de continuar."
      });
      return;
    }

    const companyId = req.user.companyId;
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({
        message: "ID do alerta inválido."
      });
      return;
    }

    const alert = await acknowledgeAlert(id, companyId);

    if (!alert) {
      res.status(404).json({
        message: "Alerta não encontrado ou já resolvido."
      });
      return;
    }

    res.json({
      message: "Alerta reconhecido com sucesso.",
      alert
    });
  } catch (error) {
    next(error);
  }
}

export async function resolve(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (req.user?.companyId === undefined) {
      res.status(400).json({
        message: "Selecione uma empresa antes de continuar."
      });
      return;
    }

    const companyId = req.user.companyId;
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({
        message: "ID do alerta inválido."
      });
      return;
    }

    const alert = await resolveAlert(id, companyId);

    if (!alert) {
      res.status(404).json({
        message: "Alerta não encontrado."
      });
      return;
    }

    res.json({
      message: "Alerta resolvido com sucesso.",
      alert
    });
  } catch (error) {
    next(error);
  }
}

// GET /out-of-range?hours=24: tempo fora da faixa de cada silo da empresa.
export async function outOfRange(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (req.user?.companyId === undefined) {
      res.status(400).json({
        message: "Selecione uma empresa antes de continuar."
      });
      return;
    }

    const raw = req.query.hours;
    const hours = raw === undefined || raw === "" ? 24 : Number(raw);

    if (!Number.isInteger(hours) || hours < 1 || hours > 720) {
      res.status(400).json({
        message: "O parâmetro hours deve ser um inteiro de 1 a 720."
      });
      return;
    }

    const summary = await computeOutOfRange(req.user.companyId, hours);

    res.status(200).json(summary);
  } catch (error) {
    next(error);
  }
}
