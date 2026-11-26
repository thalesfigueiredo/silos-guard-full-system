import crypto from "crypto";
import bcrypt from "bcryptjs";

import { Device } from "./device.model";

export type DeviceAuthResult =
  | { ok: true; device: Device }
  | { ok: false; message: string };

// Comparar o token com bcrypt custa ~100-300 ms. Como o dispositivo se
// autentica a cada mensagem, guardamos em memória o resultado de uma
// verificação já feita. A chave inclui o hash salvo: se o token for
// regenerado, o cache deixa de valer sozinho. O dispositivo é sempre
// buscado no banco, então desativar um dispositivo vale na hora.
const CACHE_TTL_MS = 5 * 60 * 1000;
const CACHE_MAX_ENTRIES = 500;
const verifiedTokens = new Map<string, { digest: string; expiresAt: number }>();

function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function pruneCache(): void {
  const now = Date.now();
  for (const [key, entry] of verifiedTokens) {
    if (entry.expiresAt <= now) {
      verifiedTokens.delete(key);
    }
  }
}

export async function authenticateDevice(
  deviceKey: string,
  token: string
): Promise<DeviceAuthResult> {
  if (!deviceKey || !token) {
    return { ok: false, message: "DeviceKey ou token não informado." };
  }

  const device = await Device.findOne({
    where: { deviceKey, status: "active" }
  });

  if (!device) {
    return { ok: false, message: "Dispositivo não encontrado ou inativo." };
  }

  const cacheKey = `${device.id}:${device.tokenHash}`;
  const digest = sha256(token);
  const cached = verifiedTokens.get(cacheKey);

  if (
    cached &&
    cached.expiresAt > Date.now() &&
    crypto.timingSafeEqual(Buffer.from(cached.digest), Buffer.from(digest))
  ) {
    return { ok: true, device };
  }

  const validToken = await bcrypt.compare(token, device.tokenHash);

  if (!validToken) {
    return { ok: false, message: "Token do dispositivo inválido." };
  }

  if (verifiedTokens.size >= CACHE_MAX_ENTRIES) {
    pruneCache();
  }

  verifiedTokens.set(cacheKey, {
    digest,
    expiresAt: Date.now() + CACHE_TTL_MS
  });

  return { ok: true, device };
}
