import crypto from "crypto";
import bcrypt from "bcryptjs";
import { Op } from "sequelize";

import { Silo } from "../silos/silo.model";
import { Device } from "./device.model";
import { CreateDeviceDTO, UpdateDeviceDTO } from "./device.dto";
import { clearDeviceTopics } from "../../integrations/mqtt/mqtt.service";

// "Online" exige contato recente (leitura ou consulta de config); o status "active" é só
// um liga/desliga do admin. A tolerância é 3x o intervalo do silo, com mínimo de 2 minutos.
const MIN_ONLINE_THRESHOLD_SECONDS = 120;

export function isDeviceOnline(
  device: {
    lastSeenAt: Date | null;
    mqttConnected?: boolean;
    mqttStatusAt?: Date | null;
  },
  readingIntervalSeconds?: number
): boolean {
  const thresholdSeconds = Math.max(
    (readingIntervalSeconds ?? 300) * 3,
    MIN_ONLINE_THRESHOLD_SECONDS
  );
  const { lastSeenAt } = device;
  const recentlySeen =
    lastSeenAt !== null &&
    (Date.now() - lastSeenAt.getTime()) / 1000 <= thresholdSeconds;

  // Com MQTT, o last will avisa a queda em segundos, mas esse aviso pode se perder e
  // deixar o status "online" preso. Por isso também exige contato recente.
  if (device.mqttStatusAt) {
    return device.mqttConnected === true && recentlySeen;
  }

  return recentlySeen;
}

export async function createDevice(
  data: CreateDeviceDTO,
  companyId: number
) {
  const silo = await Silo.findOne({
    where: {
      id: data.siloId,
      companyId
    }
  });

  if (!silo) {
    throw new Error("Silo não encontrado para esta empresa.");
  }

  const deviceKey = crypto.randomBytes(16).toString("hex");
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = await bcrypt.hash(token, 12);

  const device = await Device.create({
    name: data.name,
    deviceKey,
    tokenHash,
    siloId: data.siloId,
    status: "active",
    lastSeenAt: null
  });

  return {
    device,
    token
  };
}

export async function findAllDevices(companyId: number) {
  return Device.findAll({
    include: [
      {
        model: Silo,
        as: "silo",
        where: {
          companyId
        },
        attributes: ["id", "name", "readingIntervalSeconds"]
      }
    ],
    order: [["createdAt", "DESC"]]
  });
}

export async function findDeviceById(
  id: number,
  companyId: number
) {
  return Device.findOne({
    where: {
      id
    },
    include: [
      {
        model: Silo,
        as: "silo",
        where: {
          companyId
        },
        attributes: ["id", "name", "readingIntervalSeconds"]
      }
    ]
  });
}

export async function updateDevice(
  id: number,
  companyId: number,
  data: UpdateDeviceDTO
) {
  const device = await findDeviceById(id, companyId);

  if (!device) {
    throw new Error("Dispositivo não encontrado.");
  }

  await device.update(data);

  return device;
}

export async function deleteDevice(
  id: number,
  companyId: number
) {
  const device = await findDeviceById(id, companyId);

  if (!device) {
    throw new Error("Dispositivo não encontrado.");
  }

  const deviceKey = device.deviceKey;

  await device.destroy();

  // Limpa as mensagens retidas do dispositivo no broker.
  clearDeviceTopics(deviceKey);

  return true;
}