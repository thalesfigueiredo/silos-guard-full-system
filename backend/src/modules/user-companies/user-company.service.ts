import { UserCompany } from "./user-company.model";

// Confere se o usuário é admin da empresa escolhida no formulário.
export async function isCompanyAdmin(
  userId: number,
  companyId: number
): Promise<boolean> {
  const membership = await UserCompany.findOne({
    where: { userId, companyId, profile: "admin" }
  });

  return membership !== null;
}
