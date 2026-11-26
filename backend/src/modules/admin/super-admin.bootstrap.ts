import bcrypt from "bcryptjs";
import { env } from "../../config/env";
import { User } from "../users/user.model";

// Roda ao iniciar o backend. Não apaga nem altera dados existentes além de marcar
// a conta indicada em SUPERADMIN_EMAIL como superadmin.
export async function ensureSuperAdmin(): Promise<void> {
  const { email, password } = env.superAdmin;
  if (!email) return;

  const user = await User.findOne({ where: { email } });

  if (user) {
    if (!user.isSuperAdmin) {
      await user.update({ isSuperAdmin: true });
      console.log(`[ADMIN] ${email} marcado como superadmin.`);
    }
    return;
  }

  if (!password) {
    console.warn(`[ADMIN] SUPERADMIN_EMAIL (${email}) ainda não tem conta: ela vira superadmin ao se cadastrar.`);
    return;
  }

  if (password.length < 6) {
    console.warn("[ADMIN] SUPERADMIN_PASSWORD deve ter pelo menos 6 caracteres; conta não criada.");
    return;
  }

  await User.create({
    name: "Superadmin",
    email,
    passwordHash: await bcrypt.hash(password, 12),
    tokenVersion: 0,
    isSuperAdmin: true,
    mustChangePassword: true
  });
  console.log(`[ADMIN] Conta de superadmin criada para ${email}; a senha deve ser trocada no primeiro login.`);
}
