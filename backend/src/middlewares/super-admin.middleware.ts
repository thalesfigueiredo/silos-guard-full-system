import { NextFunction, Response } from "express";
import { User } from "../modules/users/user.model";
import { AuthenticatedRequest } from "./auth.middleware";

// Use depois de authMiddleware. A permissão vem do banco, não do token.
export async function superAdminMiddleware(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  if (!req.user) { res.status(401).json({ message: "Usuário não autenticado." }); return; }
  const user = await User.findByPk(req.user.id, { attributes: ["id", "isSuperAdmin"] });
  if (!user?.isSuperAdmin) { res.status(403).json({ message: "Apenas o superadmin pode executar esta ação." }); return; }
  next();
}
