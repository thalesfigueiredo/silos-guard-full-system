import { NextFunction, Response } from "express";

import { AuthenticatedRequest } from "../../middlewares/auth.middleware";

import { getDashboardSummary } from "./dashboard.service";

export async function summary(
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

    const dashboard = await getDashboardSummary(companyId);

    res.json(dashboard);
  } catch (error) {
    next(error);
  }
}