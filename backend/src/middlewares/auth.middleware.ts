import { NextFunction, Request, Response } from "express";
import jwt, { JwtPayload } from "jsonwebtoken";
import { env } from "../config/env";
import { User } from "../modules/users/user.model";

interface AuthTokenPayload extends JwtPayload {
  sub: string;
  companyId?: number;
  profile: "admin" | "operator";
  tokenVersion: number;
}
export interface AuthenticatedRequest extends Request {
  user?: { id: number; companyId?: number; profile: "admin" | "operator"; tokenVersion: number };
}
export async function authMiddleware(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const authorization = req.headers.authorization;
    if (!authorization) { res.status(401).json({ message: "Token de autenticação não informado." }); return; }
    const [scheme, token] = authorization.split(" ");
    if (scheme !== "Bearer" || !token) { res.status(401).json({ message: "Formato do token inválido." }); return; }
    const decoded = jwt.verify(token, env.jwt.secret) as AuthTokenPayload;
    const userId = Number(decoded.sub);
    if (!Number.isInteger(userId) || !decoded.profile || !["admin", "operator"].includes(decoded.profile)) {
      res.status(401).json({ message: "Token inválido." }); return;
    }
    const user = await User.findByPk(userId);
    if (!user) { res.status(401).json({ message: "Usuário não encontrado." }); return; }
    if (user.tokenVersion !== decoded.tokenVersion) { res.status(401).json({ message: "Token expirado ou invalidado." }); return; }
    req.user = { id: user.id, companyId: decoded.companyId, profile: decoded.profile, tokenVersion: user.tokenVersion };
    next();
  } catch { res.status(401).json({ message: "Token inválido ou expirado." }); }
}
