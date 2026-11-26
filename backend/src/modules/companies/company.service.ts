import { Company } from "./company.model";
import { UserCompany } from "../user-companies/user-company.model";
import { CreateCompanyDTO, UpdateCompanyDTO } from "./company.dto";

export async function createCompany(data: CreateCompanyDTO, userId: number): Promise<Company> {
  const company = await Company.create({ name: data.name.trim(), document: data.document ?? null, email: data.email ?? null, phone: data.phone ?? null, status: "active" });
  await UserCompany.create({ userId, companyId: company.id, profile: "admin" });
  return company;
}
export async function findAllCompanies(userId: number): Promise<Company[]> {
  return Company.findAll({ include: [{ model: UserCompany, as: "userCompanies", required: true, where: { userId }, attributes: [] }], order: [["createdAt","DESC"]] });
}
export async function findCompanyById(id:number,userId:number):Promise<Company|null>{
 return Company.findOne({where:{id},include:[{model:UserCompany,as:"userCompanies",required:true,where:{userId},attributes:[]}]});
}
export async function updateCompany(id:number,userId:number,data:UpdateCompanyDTO):Promise<Company|null>{const c=await findCompanyById(id,userId);if(!c)return null;await c.update(data);return c;}
export async function deleteCompany(id:number,userId:number):Promise<boolean>{const c=await findCompanyById(id,userId);if(!c)return false;await c.destroy();return true;}
