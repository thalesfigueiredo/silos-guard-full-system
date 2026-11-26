import bcrypt from "bcryptjs";
import { Company } from "../companies/company.model";
import { UserCompany } from "../user-companies/user-company.model";
import { User } from "./user.model";
import { CreateUserDTO, UpdateUserDTO } from "./user.dto";

export async function createUser(data: CreateUserDTO): Promise<User> {
  if (data.companyId !== undefined && !(await Company.findByPk(data.companyId))) throw new Error("Empresa não encontrada.");
  const email = data.email.trim().toLowerCase();
  if (await User.findOne({ where: { email } })) throw new Error("Já existe um usuário com este e-mail.");
  const user = await User.create({ name: data.name.trim(), email, passwordHash: await bcrypt.hash(data.password, 12), tokenVersion: 0 });
  if (data.companyId !== undefined) await UserCompany.create({ userId: user.id, companyId: data.companyId, profile: data.profile ?? "operator" });
  return user;
}
export async function findAllUsers(companyId: number): Promise<User[]> {
  return User.findAll({ attributes: { exclude: ["passwordHash"] }, include: [{ model: UserCompany, as: "userCompanies", required: true, where: { companyId }, attributes: ["id","companyId","profile"], include: [{ model: Company, as: "company", attributes: ["id","name"] }] }], order: [["createdAt","DESC"]] });
}
export async function findUserById(id: number, companyId: number): Promise<User | null> {
  return User.findOne({ where: { id }, attributes: { exclude: ["passwordHash"] }, include: [{ model: UserCompany, as: "userCompanies", required: true, where: { companyId }, attributes: ["id","companyId","profile"], include: [{ model: Company, as: "company", attributes: ["id","name"] }] }] });
}
export async function updateUser(id:number, companyId:number,data:UpdateUserDTO):Promise<User|null>{
 const user=await User.findOne({where:{id},include:[{model:UserCompany,as:"userCompanies",required:true,where:{companyId}}]}); if(!user)return null;
 if(data.email){const email=data.email.trim().toLowerCase();const other=await User.findOne({where:{email}});if(other&&other.id!==id)throw new Error("Já existe um usuário com este e-mail.");user.email=email;}
 if(data.name!==undefined)user.name=data.name.trim(); if(data.password){user.passwordHash=await bcrypt.hash(data.password,12);user.tokenVersion+=1;} await user.save();
 const uc=await UserCompany.findOne({where:{userId:id,companyId}});if(uc&&data.profile!==undefined){uc.profile=data.profile;await uc.save();} return findUserById(id,companyId);
}
export async function deleteUser(id:number,companyId:number):Promise<boolean>{const user=await User.findOne({where:{id},include:[{model:UserCompany,as:"userCompanies",required:true,where:{companyId}}]});if(!user)return false;await UserCompany.destroy({where:{userId:id,companyId}});if(await UserCompany.count({where:{userId:id}})===0)await user.destroy();return true;}

export async function changeOwnPassword(userId: number, currentPassword: string, newPassword: string): Promise<void> {
  const user = await User.findByPk(userId);
  if (!user) throw new Error("Usuário não encontrado.");
  const matches = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!matches) throw new Error("Senha atual incorreta.");
  if (!newPassword || newPassword.length < 6) throw new Error("A nova senha deve ter pelo menos 6 caracteres.");
  user.passwordHash = await bcrypt.hash(newPassword, 12);
  user.mustChangePassword = false;
  user.tokenVersion += 1;
  await user.save();
}
