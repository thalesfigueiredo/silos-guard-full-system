import { Response, NextFunction } from "express";

import {
  AuthenticatedRequest
} from "./auth.middleware";

type UserProfile = "admin" | "operator";

export function roleMiddleware(
  ...allowedProfiles: UserProfile[]
) {
  return (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): void => {
    if (!req.user) {
      res.status(401).json({
        message: "Usuário não autenticado."
      });

      return;
    }

    if (!allowedProfiles.includes(req.user.profile)) {
      res.status(403).json({
        message: "Você não possui permissão para executar esta ação."
      });

      return;
    }

    next();
  };
}