import { NextFunction, Response } from "express";

import { authenticateDevice } from "../modules/devices/device-auth.service";
import { AuthenticatedRequest } from "./auth.middleware";

export interface DeviceAuthenticatedRequest extends AuthenticatedRequest {
  device?: {
    id: number;
    siloId: number;
  };
}

export async function deviceAuthMiddleware(
  req: DeviceAuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authorization = req.get("authorization");

    if (!authorization) {
      res.status(401).json({
        message: "Header Authorization não informado."
      });
      return;
    }

    const prefix = "DeviceKey ";

    if (!authorization.startsWith(prefix)) {
      res.status(401).json({
        message:
          "Formato inválido. Utilize: DeviceKey DEVICE_KEY:TOKEN"
      });
      return;
    }

    const credentials = authorization
      .slice(prefix.length)
      .trim();

    const separatorIndex = credentials.indexOf(":");

    if (separatorIndex === -1) {
      res.status(401).json({
        message:
          "Formato inválido. Utilize: DeviceKey DEVICE_KEY:TOKEN"
      });
      return;
    }

    const deviceKey = credentials
      .slice(0, separatorIndex)
      .trim();

    const token = credentials
      .slice(separatorIndex + 1)
      .trim();

    if (!deviceKey || !token) {
      res.status(401).json({
        message: "DeviceKey ou token não informado."
      });
      return;
    }

    const result = await authenticateDevice(deviceKey, token);

    if (!result.ok) {
      res.status(401).json({
        message: result.message
      });
      return;
    }

    const device = result.device;

    device.lastSeenAt = new Date();
    await device.save();

    req.device = {
      id: device.id,
      siloId: device.siloId
    };

    next();
  } catch (error) {
    next(error);
  }
}