import { Request, Response } from "express";

import { AuthenticatedRequest } from "../../middlewares/auth.middleware";
import { User } from "./user.model";

// Nunca devolver o hash da senha nas respostas da API.
function withoutHash(user: User): Record<string, unknown> {
  const { passwordHash: _hash, ...safe } = user.toJSON() as unknown as Record<string, unknown>;
  return safe;
}
import { isCompanyAdmin } from "../user-companies/user-company.service";

import {
  changeOwnPassword,
  createUser,
  deleteUser,
  findAllUsers,
  findUserById,
  updateUser,
} from "./user.service";

export async function createUserController(
  req: AuthenticatedRequest,
  res: Response
): Promise<Response> {
  try {
    if (!req.user) {
      return res.status(401).json({
        message: "Usuário não autenticado.",
      });
    }

    if (req.user.companyId === undefined) {
      return res.status(400).json({
        message: "Selecione uma empresa antes de continuar.",
      });
    }

    const { name, email, password, profile, companyId } = req.body;

    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string" ||
      !name.trim() ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        message: "Nome, e-mail e senha são obrigatórios.",
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        message: "A senha deve possuir pelo menos 6 caracteres.",
      });
    }

    if (
      profile !== undefined &&
      profile !== "admin" &&
      profile !== "operator"
    ) {
      return res.status(400).json({
        message: "Perfil de usuário inválido.",
      });
    }

    // Usa a empresa da sessão, ou a escolhida pelo admin (se ele for admin dela também).
    let targetCompanyId = req.user.companyId;

    if (companyId !== undefined && Number(companyId) !== targetCompanyId) {
      const numericCompanyId = Number(companyId);

      if (!Number.isInteger(numericCompanyId) || numericCompanyId <= 0) {
        return res.status(400).json({ message: "companyId inválido." });
      }

      if (!(await isCompanyAdmin(req.user.id, numericCompanyId))) {
        return res.status(403).json({
          message: "Você não é administrador da empresa informada.",
        });
      }

      targetCompanyId = numericCompanyId;
    }

    const user = await createUser({
      name,
      email,
      password,
      profile,
      companyId: targetCompanyId,
    });

    return res.status(201).json(withoutHash(user));
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Erro ao criar usuário.";

    return res.status(400).json({
      message,
    });
  }
}

export async function findAllUsersController(
  req: AuthenticatedRequest,
  res: Response
): Promise<Response> {
  try {
    if (!req.user) {
      return res.status(401).json({
        message: "Usuário não autenticado.",
      });
    }

    if (req.user.companyId === undefined) {
      return res.status(400).json({
        message: "Selecione uma empresa antes de continuar.",
      });
    }

    const users = await findAllUsers(req.user.companyId);

    return res.status(200).json(users);
  } catch {
    return res.status(500).json({
      message: "Erro ao buscar usuários.",
    });
  }
}

export async function findUserByIdController(
  req: AuthenticatedRequest,
  res: Response
): Promise<Response> {
  try {
    if (!req.user) {
      return res.status(401).json({
        message: "Usuário não autenticado.",
      });
    }

    if (req.user.companyId === undefined) {
      return res.status(400).json({
        message: "Selecione uma empresa antes de continuar.",
      });
    }

    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        message: "ID de usuário inválido.",
      });
    }

    const user = await findUserById(id, req.user.companyId);

    if (!user) {
      return res.status(404).json({
        message: "Usuário não encontrado.",
      });
    }

    return res.status(200).json(user);
  } catch {
    return res.status(500).json({
      message: "Erro ao buscar usuário.",
    });
  }
}

export async function updateUserController(
  req: AuthenticatedRequest,
  res: Response
): Promise<Response> {
  try {
    if (!req.user) {
      return res.status(401).json({
        message: "Usuário não autenticado.",
      });
    }

    if (req.user.companyId === undefined) {
      return res.status(400).json({
        message: "Selecione uma empresa antes de continuar.",
      });
    }

    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        message: "ID de usuário inválido.",
      });
    }

    const { name, email, password, profile } = req.body;

    if (
      profile !== undefined &&
      profile !== "admin" &&
      profile !== "operator"
    ) {
      return res.status(400).json({
        message: "Perfil de usuário inválido.",
      });
    }

    const user = await updateUser(id, req.user.companyId, {
      name,
      email,
      password,
      profile,
    });

    if (!user) {
      return res.status(404).json({
        message: "Usuário não encontrado.",
      });
    }

    return res.status(200).json(user);
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Erro ao atualizar usuário.";

    return res.status(400).json({
      message,
    });
  }
}

export async function deleteUserController(
  req: AuthenticatedRequest,
  res: Response
): Promise<Response> {
  try {
    if (!req.user) {
      return res.status(401).json({
        message: "Usuário não autenticado.",
      });
    }

    if (req.user.companyId === undefined) {
      return res.status(400).json({
        message: "Selecione uma empresa antes de continuar.",
      });
    }

    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        message: "ID de usuário inválido.",
      });
    }

    const deleted = await deleteUser(id, req.user.companyId);

    if (!deleted) {
      return res.status(404).json({
        message: "Usuário não encontrado.",
      });
    }

    return res.status(204).send();
  } catch {
    return res.status(500).json({
      message: "Erro ao excluir usuário.",
    });
  }
}

export async function bootstrapUserController(req: Request, res: Response): Promise<Response> {
  try {
    // Só vale para o banco vazio: depois do primeiro usuário, a rota é recusada.
    if ((await User.count()) > 0) return res.status(403).json({ message: "Já existem usuários cadastrados. Use o painel para criar novos." });
    const { name, email, password } = req.body;
    if (typeof name !== "string" || typeof email !== "string" || typeof password !== "string" || !name.trim() || !email.trim() || password.length < 6) {
      return res.status(400).json({ message: "Nome, e-mail e senha válidos são obrigatórios. A senha deve possuir pelo menos 6 caracteres." });
    }
    const user = await createUser({ name, email, password, profile: "admin" });
    return res.status(201).json({ user: withoutHash(user), message: "Usuário inicial criado. Faça login para criar sua primeira empresa." });
  } catch (error) {
    return res.status(400).json({ message: error instanceof Error ? error.message : "Erro ao criar usuário inicial." });
  }
}

// Qualquer perfil troca a própria senha; as outras rotas daqui exigem admin.
export async function changeOwnPasswordController(req: AuthenticatedRequest, res: Response): Promise<Response> {
  try {
    if (!req.user) {
      return res.status(401).json({ message: "Usuário não autenticado." });
    }

    const { currentPassword, newPassword } = req.body;

    if (typeof currentPassword !== "string" || typeof newPassword !== "string" || !currentPassword || !newPassword) {
      return res.status(400).json({ message: "Informe a senha atual e a nova senha." });
    }

    await changeOwnPassword(req.user.id, currentPassword, newPassword);

    return res.status(200).json({
      message: "Senha atualizada com sucesso. Faça login novamente."
    });
  } catch (error) {
    return res.status(400).json({
      message: error instanceof Error ? error.message : "Erro ao atualizar senha."
    });
  }
}


// Dados básicos do usuário logado (o painel usa para restaurar a sessão ao recarregar a página).
export async function meController(req: AuthenticatedRequest, res: Response): Promise<Response> {
  if (!req.user) {
    return res.status(401).json({ message: "Usuário não autenticado." });
  }

  const user = await User.findByPk(req.user.id, { attributes: ["id", "name", "email", "isSuperAdmin", "mustChangePassword"] });

  if (!user) {
    return res.status(401).json({ message: "Usuário não encontrado." });
  }

  return res.json({ id: user.id, name: user.name, email: user.email, isSuperAdmin: user.isSuperAdmin, mustChangePassword: user.mustChangePassword });
}
