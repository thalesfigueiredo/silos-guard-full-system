import { NextFunction, Response } from "express";

import { DeviceAuthenticatedRequest } from "../../middlewares/device-auth.middleware";

import {
  parseReadingPayload,
  registerDeviceReading
} from "./device-reading.service";

export async function createReadingFromDevice(
  req: DeviceAuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.device) {
      res.status(401).json({
        message: "Dispositivo não autenticado."
      });
      return;
    }

    const parsed = parseReadingPayload(req.body ?? {});

    if (!parsed.ok) {
      res.status(400).json({ message: parsed.message });
      return;
    }

    const reading = await registerDeviceReading(
      req.device.siloId,
      parsed.data
    );

    res.status(201).json({
      message: "Leitura registrada com sucesso.",
      reading
    });
  } catch (error) {
    next(error);
  }
}
