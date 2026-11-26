import { Response, NextFunction } from "express";

import { AuthenticatedRequest } from "../../middlewares/auth.middleware";

import {
  createAlertRule,
  deleteAlertRule,
  findAlertRuleById,
  findAllAlertRules,
  updateAlertRule
} from "./alert-rule.service";

import {
  CreateAlertRuleDTO,
  UpdateAlertRuleDTO
} from "./alert-rule.dto";

const VALID_METRICS: string[] = ["temperature", "humidity", "luminosity", "level", "smoke"];

export async function create(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (req.user?.companyId === undefined) {
      res.status(400).json({
        message: "Selecione uma empresa antes de continuar."
      });
      return;
    }

    const companyId = req.user.companyId;
    const data = req.body as CreateAlertRuleDTO;

    if (
      !data.name ||
      !data.siloId ||
      !data.metric ||
      !data.condition ||
      data.threshold === undefined
    ) {
      res.status(400).json({
        message: "Informe todos os campos obrigatórios."
      });
      return;
    }

    if (!VALID_METRICS.includes(data.metric)) {
      res.status(400).json({
        message: `A métrica deve ser uma destas: ${VALID_METRICS.join(", ")}.`
      });
      return;
    }

    if (data.buzzer !== undefined && typeof data.buzzer !== "boolean") {
      res.status(400).json({
        message: "buzzer deve ser true ou false."
      });
      return;
    }

    const rule = await createAlertRule(data, companyId);

    res.status(201).json(rule);
  } catch (error) {
    next(error);
  }
}

export async function findAll(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (req.user?.companyId === undefined) {
      res.status(400).json({
        message: "Selecione uma empresa antes de continuar."
      });
      return;
    }

    const companyId = req.user.companyId;

    const rules = await findAllAlertRules(companyId);

    res.json(rules);
  } catch (error) {
    next(error);
  }
}

export async function findById(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (req.user?.companyId === undefined) {
      res.status(400).json({
        message: "Selecione uma empresa antes de continuar."
      });
      return;
    }

    const companyId = req.user.companyId;
    const id = Number(req.params.id);

    const rule = await findAlertRuleById(id, companyId);

    if (!rule) {
      res.status(404).json({
        message: "Regra de alerta não encontrada."
      });
      return;
    }

    res.json(rule);
  } catch (error) {
    next(error);
  }
}

export async function update(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (req.user?.companyId === undefined) {
      res.status(400).json({
        message: "Selecione uma empresa antes de continuar."
      });
      return;
    }

    const companyId = req.user.companyId;
    const id = Number(req.params.id);

    const data = req.body as UpdateAlertRuleDTO;

    if (data.metric !== undefined && !VALID_METRICS.includes(data.metric)) {
      res.status(400).json({
        message: `A métrica deve ser uma destas: ${VALID_METRICS.join(", ")}.`
      });
      return;
    }

    if (data.buzzer !== undefined && typeof data.buzzer !== "boolean") {
      res.status(400).json({
        message: "buzzer deve ser true ou false."
      });
      return;
    }

    const rule = await updateAlertRule(id, companyId, data);

    res.json(rule);
  } catch (error) {
    next(error);
  }
}

export async function remove(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    if (req.user?.companyId === undefined) {
      res.status(400).json({
        message: "Selecione uma empresa antes de continuar."
      });
      return;
    }

    const companyId = req.user.companyId;
    const id = Number(req.params.id);

    await deleteAlertRule(id, companyId);

    res.status(204).send();
  } catch (error) {
    next(error);
  }
}