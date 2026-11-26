import { Response } from "express";

import { AuthenticatedRequest } from "../../middlewares/auth.middleware";
import { getBrokerInfo } from "./broker-info.service";
import {
  createDevice,
  deleteDevice,
  findAllDevices,
  findDeviceById,
  isDeviceOnline,
  updateDevice
} from "./device.service";

function withOnlineStatus(device: any) {
  const json = device.toJSON ? device.toJSON() : device;
  return {
    ...json,
    online: isDeviceOnline(device, json.silo?.readingIntervalSeconds)
  };
}

export async function create(
  req: AuthenticatedRequest,
  res: Response
): Promise<Response> {
  try {
    if (!req.user) {
      return res.status(401).json({
        message: "Usuário não autenticado."
      });
    }

    if (req.user.companyId === undefined) {
      return res.status(400).json({
        message: "Selecione uma empresa antes de continuar."
      });
    }

    const siloId = Number(req.body.siloId);

    if (!req.body.name || !Number.isInteger(siloId) || siloId <= 0) {
      return res.status(400).json({
        message: "Nome e siloId são obrigatórios."
      });
    }

    const result = await createDevice(
      {
        name: req.body.name,
        siloId
      },
      req.user.companyId
    );

    const device = result.device.toJSON() as Record<string, unknown>;

    delete device.tokenHash;

    return res.status(201).json({
      device,
      token: result.token,
      warning:
        "Guarde este token. Ele não será exibido novamente."
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Erro ao cadastrar dispositivo.";

    return res.status(400).json({ message });
  }
}

export async function findAll(
  req: AuthenticatedRequest,
  res: Response
): Promise<Response> {
  try {
    if (!req.user) {
      return res.status(401).json({
        message: "Usuário não autenticado."
      });
    }

    if (req.user.companyId === undefined) {
      return res.status(400).json({
        message: "Selecione uma empresa antes de continuar."
      });
    }

    const devices = await findAllDevices(req.user.companyId);

    return res.status(200).json(devices.map(withOnlineStatus));
  } catch {
    return res.status(500).json({
      message: "Erro ao listar dispositivos."
    });
  }
}

export async function findById(
  req: AuthenticatedRequest,
  res: Response
): Promise<Response> {
  try {
    if (!req.user) {
      return res.status(401).json({
        message: "Usuário não autenticado."
      });
    }

    if (req.user.companyId === undefined) {
      return res.status(400).json({
        message: "Selecione uma empresa antes de continuar."
      });
    }

    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        message: "ID do dispositivo inválido."
      });
    }

    const device = await findDeviceById(id, req.user.companyId);

    if (!device) {
      return res.status(404).json({
        message: "Dispositivo não encontrado."
      });
    }

    return res.status(200).json(withOnlineStatus(device));
  } catch {
    return res.status(500).json({
      message: "Erro ao buscar dispositivo."
    });
  }
}

export async function update(
  req: AuthenticatedRequest,
  res: Response
): Promise<Response> {
  try {
    if (!req.user) {
      return res.status(401).json({
        message: "Usuário não autenticado."
      });
    }

    if (req.user.companyId === undefined) {
      return res.status(400).json({
        message: "Selecione uma empresa antes de continuar."
      });
    }

    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        message: "ID do dispositivo inválido."
      });
    }

    const device = await updateDevice(
      id,
      req.user.companyId,
      {
        name: req.body.name,
        status: req.body.status
      }
    );

    if (!device) {
      return res.status(404).json({
        message: "Dispositivo não encontrado."
      });
    }

    return res.status(200).json(device);
  } catch {
    return res.status(400).json({
      message: "Erro ao atualizar dispositivo."
    });
  }
}

export async function remove(
  req: AuthenticatedRequest,
  res: Response
): Promise<Response> {
  try {
    if (!req.user) {
      return res.status(401).json({
        message: "Usuário não autenticado."
      });
    }

    if (req.user.companyId === undefined) {
      return res.status(400).json({
        message: "Selecione uma empresa antes de continuar."
      });
    }

    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        message: "ID do dispositivo inválido."
      });
    }

    const deleted = await deleteDevice(id, req.user.companyId);

    if (!deleted) {
      return res.status(404).json({
        message: "Dispositivo não encontrado."
      });
    }

    return res.status(200).json({
      message: "Dispositivo removido com sucesso."
    });
  } catch {
    return res.status(500).json({
      message: "Erro ao remover dispositivo."
    });
  }
}

// Dados do broker para o firmware (IP do computador, porta, prefixo).
export function brokerInfo(
  _req: AuthenticatedRequest,
  res: Response
): Response {
  return res.json(getBrokerInfo());
}
