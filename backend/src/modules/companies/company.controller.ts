import { Response } from "express";
import jwt, { SignOptions } from "jsonwebtoken";
import { env } from "../../config/env";
import { AuthenticatedRequest } from "../../middlewares/auth.middleware";
import { createCompany, deleteCompany, findAllCompanies, findCompanyById, updateCompany } from "./company.service";

export async function create(req: AuthenticatedRequest,res: Response): Promise<Response> {
 try { if(!req.user)return res.status(401).json({message:"Usuário não autenticado."}); const company=await createCompany(req.body,req.user.id); const token=jwt.sign({sub:String(req.user.id),companyId:company.id,companyName:company.name,profile:"admin",tokenVersion:req.user.tokenVersion},env.jwt.secret,{expiresIn:env.jwt.expiresIn as SignOptions["expiresIn"]}); return res.status(201).json({company,token}); }
 catch(error){return res.status(400).json({message:error instanceof Error?error.message:"Erro ao criar empresa."});}
}
export async function findAll(req:AuthenticatedRequest,res:Response):Promise<Response>{if(!req.user)return res.status(401).json({message:"Usuário não autenticado."});return res.status(200).json(await findAllCompanies(req.user.id));}
export async function findById(req:AuthenticatedRequest,res:Response):Promise<Response>{if(!req.user)return res.status(401).json({message:"Usuário não autenticado."});const id=Number(req.params.id);const c=await findCompanyById(id,req.user.id);if(!c)return res.status(404).json({message:"Empresa não encontrada."});return res.status(200).json(c);}
export async function update(req:AuthenticatedRequest,res:Response):Promise<Response>{if(!req.user)return res.status(401).json({message:"Usuário não autenticado."});const c=await updateCompany(Number(req.params.id),req.user.id,req.body);if(!c)return res.status(404).json({message:"Empresa não encontrada."});return res.status(200).json(c);}
export async function remove(req:AuthenticatedRequest,res:Response):Promise<Response>{if(!req.user)return res.status(401).json({message:"Usuário não autenticado."});const ok=await deleteCompany(Number(req.params.id),req.user.id);if(!ok)return res.status(404).json({message:"Empresa não encontrada."});return res.status(204).send();}
