import { publishSiloConfig } from "../../integrations/mqtt/mqtt.service";
import { Company } from "../companies/company.model";
import { CreateSiloDTO, UpdateSiloDTO } from "./silo.dto";
import { Silo } from "./silo.model";

export async function createSilo(
  data: CreateSiloDTO,
  companyId: number
): Promise<Silo> {
  const company = await Company.findByPk(companyId);

  if (!company) {
    throw new Error("Empresa não encontrada.");
  }

  return Silo.create({
    name: data.name.trim(),
    description: data.description?.trim() || null,
    capacity: data.capacity,
    unit: data.unit ?? "ton",
    status: "active",
    companyId,
    readingIntervalSeconds: data.readingIntervalSeconds ?? 900,
    smokeEnabled: data.smokeEnabled ?? false
  });
}

export async function findAllSilos(
  companyId: number
): Promise<Silo[]> {
  return Silo.findAll({
    where: {
      companyId
    },
    include: [
      {
        model: Company,
        as: "company",
        attributes: ["id", "name"]
      }
    ],
    order: [["createdAt", "DESC"]]
  });
}

export async function findSiloById(
  id: number,
  companyId: number
): Promise<Silo | null> {
  return Silo.findOne({
    where: {
      id,
      companyId
    },
    include: [
      {
        model: Company,
        as: "company",
        attributes: ["id", "name"]
      }
    ]
  });
}

export async function updateSilo(
  id: number,
  companyId: number,
  data: UpdateSiloDTO
): Promise<Silo | null> {
  const silo = await Silo.findOne({
    where: {
      id,
      companyId
    }
  });

  if (!silo) {
    return null;
  }

  if (data.name !== undefined) {
    silo.name = data.name.trim();
  }

  if (data.description !== undefined) {
    silo.description = data.description?.trim() || null;
  }

  if (data.capacity !== undefined) {
    silo.capacity = data.capacity;
  }

  if (data.unit !== undefined) {
    silo.unit = data.unit;
  }

  if (data.status !== undefined) {
    silo.status = data.status;
  }

  if (data.readingIntervalSeconds !== undefined) {
    silo.readingIntervalSeconds = data.readingIntervalSeconds;
  }

  if (data.smokeEnabled !== undefined) {
    silo.smokeEnabled = data.smokeEnabled;
  }

  await silo.save();

  // Avisa a placa (MQTT) do novo intervalo, sem esperar ela consultar.
  void publishSiloConfig(silo.id);

  return findSiloById(id, companyId);
}

export async function deleteSilo(
  id: number,
  companyId: number
): Promise<boolean> {
  const silo = await Silo.findOne({
    where: {
      id,
      companyId
    }
  });

  if (!silo) {
    return false;
  }

  await silo.destroy();

  return true;
}