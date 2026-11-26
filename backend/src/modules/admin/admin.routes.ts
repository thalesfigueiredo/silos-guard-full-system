import { Response, Router } from "express";
import { AuthenticatedRequest, authMiddleware } from "../../middlewares/auth.middleware";
import { superAdminMiddleware } from "../../middlewares/super-admin.middleware";
import { listCompanies, listUsers, resetUserPassword, setCompanyStatus, setSuperAdmin } from "./admin.service";

const adminRoutes = Router();

adminRoutes.use(authMiddleware, superAdminMiddleware);

function fail(res: Response, error: unknown, fallback: string): Response {
  return res.status(400).json({ message: error instanceof Error ? error.message : fallback });
}

adminRoutes.get("/companies", async (_req, res) => {
  try { return res.json(await listCompanies()); } catch (e) { return fail(res, e, "Erro ao listar empresas."); }
});

adminRoutes.patch("/companies/:id/status", async (req, res) => {
  try {
    const company = await setCompanyStatus(Number(req.params.id), String(req.body?.status));
    return res.json({ id: company.id, status: company.status });
  } catch (e) { return fail(res, e, "Erro ao alterar a empresa."); }
});

adminRoutes.get("/users", async (_req, res) => {
  try { return res.json(await listUsers()); } catch (e) { return fail(res, e, "Erro ao listar usuários."); }
});

adminRoutes.post("/users/:id/reset-password", async (req, res) => {
  try {
    const temporaryPassword = await resetUserPassword(Number(req.params.id));
    return res.json({ temporaryPassword, message: "Senha provisória gerada. Ela aparece só desta vez." });
  } catch (e) { return fail(res, e, "Erro ao redefinir a senha."); }
});

adminRoutes.patch("/users/:id/super-admin", async (req: AuthenticatedRequest, res) => {
  try {
    if (typeof req.body?.isSuperAdmin !== "boolean") return res.status(400).json({ message: "Informe isSuperAdmin (true ou false)." });
    await setSuperAdmin(Number(req.params.id), req.body.isSuperAdmin, req.user!.id);
    return res.json({ ok: true });
  } catch (e) { return fail(res, e, "Erro ao alterar o superadmin."); }
});

export default adminRoutes;
