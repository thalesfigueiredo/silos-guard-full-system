import bcrypt from "bcryptjs";
import crypto from "crypto";
import { QueryTypes } from "sequelize";
import { sequelize } from "../../config/database";
import { Company } from "../companies/company.model";
import { UserCompany } from "../user-companies/user-company.model";
import { User } from "../users/user.model";

export async function listCompanies() {
  return sequelize.query(
    `SELECT c.id, c.name, c.status, c.created_at AS "createdAt",
            (SELECT COUNT(*) FROM user_companies uc WHERE uc.company_id = c.id)::int AS "userCount",
            (SELECT COUNT(*) FROM silos s WHERE s.company_id = c.id)::int AS "siloCount",
            owner.name AS "ownerName", owner.email AS "ownerEmail"
       FROM companies c
       LEFT JOIN LATERAL (
         SELECT u.name, u.email FROM user_companies uc JOIN users u ON u.id = uc.user_id
          WHERE uc.company_id = c.id AND uc.profile = 'admin'
          ORDER BY uc.created_at ASC, u.id ASC LIMIT 1
       ) owner ON true
      ORDER BY c.name`,
    { type: QueryTypes.SELECT }
  );
}

export async function setCompanyStatus(id: number, status: string) {
  if (status !== "active" && status !== "inactive") throw new Error("Status inválido.");
  const company = await Company.findByPk(id);
  if (!company) throw new Error("Empresa não encontrada.");
  await company.update({ status });
  return company;
}

export async function listUsers() {
  const users = await User.findAll({
    attributes: ["id", "name", "email", "isSuperAdmin", "mustChangePassword", "createdAt"],
    include: [{ model: UserCompany, as: "userCompanies", include: [{ association: "company", attributes: ["id", "name"] }] }],
    order: [["name", "ASC"]]
  });
  return users.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    isSuperAdmin: u.isSuperAdmin,
    mustChangePassword: u.mustChangePassword,
    createdAt: u.createdAt,
    companies: ((u.get("userCompanies") as UserCompany[]) ?? []).map((uc) => {
      const c = uc.get("company") as { id: number; name: string } | undefined;
      return { id: uc.companyId, name: c?.name ?? "", profile: uc.profile };
    })
  }));
}

const ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function temporaryPassword(length = 10): string {
  let out = "";
  for (let i = 0; i < length; i++) out += ALPHABET[crypto.randomInt(ALPHABET.length)];
  return out;
}

// Gera uma senha provisória (mostrada uma única vez), derruba as sessões da pessoa
// e exige a troca no próximo login.
export async function resetUserPassword(id: number): Promise<string> {
  const user = await User.findByPk(id);
  if (!user) throw new Error("Usuário não encontrado.");
  const temp = temporaryPassword();
  await user.update({
    passwordHash: await bcrypt.hash(temp, 12),
    tokenVersion: user.tokenVersion + 1,
    mustChangePassword: true
  });
  return temp;
}

export async function setSuperAdmin(id: number, value: boolean, actingUserId: number): Promise<void> {
  const user = await User.findByPk(id);
  if (!user) throw new Error("Usuário não encontrado.");
  if (!value) {
    const others = await User.count({ where: { isSuperAdmin: true } });
    if (user.isSuperAdmin && others <= 1) throw new Error("O sistema precisa ter pelo menos um superadmin.");
    if (user.id === actingUserId && others <= 1) throw new Error("O sistema precisa ter pelo menos um superadmin.");
  }
  await user.update({ isSuperAdmin: value });
}
