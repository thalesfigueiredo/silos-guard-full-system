import bcrypt from "bcryptjs";
import jwt, { SignOptions } from "jsonwebtoken";
import { env } from "../../config/env";
import { UserCompany } from "../user-companies/user-company.model";
import { User } from "../users/user.model";
import { LoginDTO } from "./auth.dto";
import { CreateUserDTO } from "../users/user.dto";

interface LoginCompany { id: number; name: string; profile: "admin" | "operator"; }
interface LoginUser { id: number; name: string; email: string; isSuperAdmin?: boolean; mustChangePassword?: boolean; }
function publicUser(user: User): LoginUser {
  return { id: user.id, name: user.name, email: user.email, isSuperAdmin: user.isSuperAdmin, mustChangePassword: user.mustChangePassword };
}
export interface LoginResponse { user: LoginUser; companies: LoginCompany[]; token?: string; }
export interface SelectCompanyResponse { token: string; user: LoginUser & { companyId: number; profile: "admin" | "operator" }; }

function signToken(user: User, companyId?: number, profile: "admin" | "operator" = "admin", companyName?: string): string {
  const payload: Record<string, unknown> = { sub: String(user.id), tokenVersion: user.tokenVersion, profile };
  if (companyId !== undefined) payload.companyId = companyId;
  if (companyName !== undefined) payload.companyName = companyName;
  const options: SignOptions = { expiresIn: env.jwt.expiresIn as SignOptions["expiresIn"] };
  return jwt.sign(payload, env.jwt.secret, options);
}

export async function registerUser(data: Omit<CreateUserDTO, "companyId" | "profile">): Promise<LoginResponse> {
  const email = data.email.trim().toLowerCase();
  if (!data.name.trim() || !email || !data.password) throw new Error("Nome, e-mail e senha são obrigatórios.");
  if (data.password.length < 6) throw new Error("A senha deve possuir pelo menos 6 caracteres.");
  // Com o cadastro fechado, só o e-mail definido em SUPERADMIN_EMAIL pode se cadastrar.
  const isSuperAdminEmail = env.superAdmin.email !== "" && email === env.superAdmin.email;
  if (!env.registrationOpen && !isSuperAdminEmail) throw new Error("O cadastro está fechado. Peça a criação da conta ao administrador do sistema.");
  if (await User.findOne({ where: { email } })) throw new Error("Já existe um usuário com este e-mail.");
  const user = await User.create({ name: data.name.trim(), email, passwordHash: await bcrypt.hash(data.password, 12), tokenVersion: 0, isSuperAdmin: isSuperAdminEmail });
  return { user: publicUser(user), companies: [], token: signToken(user) };
}

export async function loginUser(data: LoginDTO): Promise<LoginResponse> {
  const user = await User.findOne({ where: { email: data.email.trim().toLowerCase() } });
  if (!user || !(await bcrypt.compare(data.password, user.passwordHash))) {
    throw new Error("E-mail ou senha inválidos.");
  }
  const userCompanies = await UserCompany.findAll({
    where: { userId: user.id },
    include: [{ association: "company", attributes: ["id", "name"], where: { status: "active" } }],
    order: [["createdAt", "ASC"]],
  });
  const response: LoginResponse = {
    user: publicUser(user),
    companies: userCompanies.map((uc) => {
      const company = uc.get("company") as { id: number; name: string };
      return { id: company.id, name: company.name, profile: uc.profile };
    }),
  };
  if (response.companies.length === 1) {
    const onlyCompany = response.companies[0];
    response.token = signToken(user, onlyCompany.id, onlyCompany.profile, onlyCompany.name);
  } else {
    response.token = signToken(user);
  }
  return response;
}

export async function selectCompany(userId: number, companyId: number): Promise<SelectCompanyResponse> {
  const user = await User.findByPk(userId);
  if (!user) throw new Error("Usuário não encontrado.");
  const userCompany = await UserCompany.findOne({ where: { userId, companyId }, include: [{ association: "company", where: { status: "active" }, attributes: ["id", "name"] }] });
  if (!userCompany) throw new Error("Usuário não possui acesso a esta empresa.");
  const company = userCompany.get("company") as { id: number; name: string };
  return {
    token: signToken(user, userCompany.companyId, userCompany.profile, company.name),
    user: { ...publicUser(user), companyId: userCompany.companyId, profile: userCompany.profile },
  };
}
