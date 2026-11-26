import { Response } from "express";

import { DeviceAuthenticatedRequest } from "../../middlewares/device-auth.middleware";
import { buildDeviceConfig } from "./device-config.service";

// Endpoint usado pelo firmware (não pelo painel): entrega o intervalo e as regras
// definidos no sistema web, sem precisar regravar a placa.
export async function getDeviceConfig(
  req: DeviceAuthenticatedRequest,
  res: Response
): Promise<void> {
  try {
    if (!req.device) {
      res.status(401).json({
        message: "Dispositivo não autenticado."
      });
      return;
    }

    const config = await buildDeviceConfig(req.device.siloId);

    if (!config) {
      res.status(404).json({
        message: "Silo do dispositivo não encontrado."
      });
      return;
    }

    res.status(200).json(config);
  } catch (error) {
    res.status(500).json({
      message: "Erro ao buscar configuração do dispositivo."
    });
  }
}
