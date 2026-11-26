import { Request, Response } from "express";
import { AuthenticatedRequest } from "../../middlewares/auth.middleware";

import {
  loginUser,
  registerUser,
  selectCompany,
} from "./auth.service";

export async function registerController(req: Request, res: Response): Promise<Response> {
  try {
    const { name, email, password } = req.body;
    if (typeof name !== "string" || typeof email !== "string" || typeof password !== "string") {
      return res.status(400).json({ message: "Nome, e-mail e senha são obrigatórios." });
    }
    const result = await registerUser({ name, email, password });
    return res.status(201).json(result);
  } catch (error) {
    return res.status(400).json({ message: error instanceof Error ? error.message : "Erro ao cadastrar usuário." });
  }
}

export async function loginController(req: Request, res: Response): Promise<Response> {
  try {
    const { email, password } = req.body;
    if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
      return res.status(400).json({ message: "E-mail e senha são obrigatórios." });
    }
    return res.status(200).json(await loginUser({ email, password }));
  } catch (error) {
    return res.status(401).json({ message: error instanceof Error ? error.message : "Erro ao realizar login." });
  }
}

export async function selectCompanyController(req: AuthenticatedRequest, res: Response): Promise<Response> {
  try {
    const userId = req.user?.id;
    const companyId = Number(req.body.companyId);
    if (!userId) return res.status(401).json({ message: "Usuário não autenticado." });
    if (!Number.isInteger(companyId) || companyId <= 0) return res.status(400).json({ message: "ID de empresa inválido." });
    return res.status(200).json(await selectCompany(userId, companyId));
  } catch (error) {
    return res.status(401).json({ message: error instanceof Error ? error.message : "Erro ao selecionar empresa." });
  }
}
