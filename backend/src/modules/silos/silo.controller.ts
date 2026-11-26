import { env } from "../../config/env";
import { Response } from "express";

import { AuthenticatedRequest } from "../../middlewares/auth.middleware";
import { isCompanyAdmin } from "../user-companies/user-company.service";

import {
  createSilo,
  deleteSilo,
  findAllSilos,
  findSiloById,
  updateSilo
} from "./silo.service";

export async function create(
  request: AuthenticatedRequest,
  response: Response
): Promise<Response> {
  try {
    if (!request.user) {
      return response.status(401).json({
        message: "Usuário não autenticado."
      });
    }

    if (request.user.companyId === undefined) {
      return response.status(400).json({
        message: "Selecione uma empresa antes de continuar."
      });
    }

    const {
      name,
      description,
      capacity,
      unit,
      readingIntervalSeconds,
      smokeEnabled,
      companyId
    } = request.body;

    // Usa a empresa da sessão, ou a escolhida pelo admin (se ele for admin dela também).
    let targetCompanyId = request.user.companyId;

    if (companyId !== undefined && Number(companyId) !== targetCompanyId) {
      const numericCompanyId = Number(companyId);

      if (!Number.isInteger(numericCompanyId) || numericCompanyId <= 0) {
        return response.status(400).json({
          message: "companyId inválido."
        });
      }

      if (!(await isCompanyAdmin(request.user.id, numericCompanyId))) {
        return response.status(403).json({
          message: "Você não é administrador da empresa informada."
        });
      }

      targetCompanyId = numericCompanyId;
    }

    if (!name || capacity === undefined) {
      return response.status(400).json({
        message: "Nome e capacidade são obrigatórios."
      });
    }

    const numericCapacity = Number(capacity);

    if (!Number.isFinite(numericCapacity) || numericCapacity <= 0) {
      return response.status(400).json({
        message: "A capacidade deve ser um número maior que zero."
      });
    }

    if (unit !== undefined && !["kg", "ton"].includes(unit)) {
      return response.status(400).json({
        message: "A unidade deve ser kg ou ton."
      });
    }

    if (
      readingIntervalSeconds !== undefined &&
      (!Number.isInteger(Number(readingIntervalSeconds)) ||
        Number(readingIntervalSeconds) < env.readingInterval.minSeconds)
    ) {
      return response.status(400).json({
        message:
          `O intervalo de leitura (readingIntervalSeconds) deve ser um inteiro de pelo menos ${env.readingInterval.minSeconds} segundos.`
      });
    }

    const silo = await createSilo(
      {
        name,
        description,
        capacity: numericCapacity,
        unit,
        readingIntervalSeconds:
          readingIntervalSeconds !== undefined
            ? Number(readingIntervalSeconds)
            : undefined,
        smokeEnabled: smokeEnabled === true
      },
      targetCompanyId
    );

    return response.status(201).json(silo);
  } catch (error) {
    console.error("Erro ao criar silo:", error);

    return response.status(500).json({
      message: "Erro ao criar silo."
    });
  }
}

export async function findAll(
  request: AuthenticatedRequest,
  response: Response
): Promise<Response> {
  try {
    if (!request.user) {
      return response.status(401).json({
        message: "Usuário não autenticado."
      });
    }

    if (request.user.companyId === undefined) {
      return response.status(400).json({
        message: "Selecione uma empresa antes de continuar."
      });
    }

    const silos = await findAllSilos(request.user.companyId);

    return response.status(200).json(silos);
  } catch (error) {
    console.error("Erro ao listar silos:", error);

    return response.status(500).json({
      message: "Erro ao listar silos."
    });
  }
}

export async function findById(
  request: AuthenticatedRequest,
  response: Response
): Promise<Response> {
  try {
    if (!request.user) {
      return response.status(401).json({
        message: "Usuário não autenticado."
      });
    }

    if (request.user.companyId === undefined) {
      return response.status(400).json({
        message: "Selecione uma empresa antes de continuar."
      });
    }

    const id = Number(request.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return response.status(400).json({
        message: "ID do silo inválido."
      });
    }

    const silo = await findSiloById(
      id,
      request.user.companyId
    );

    if (!silo) {
      return response.status(404).json({
        message: "Silo não encontrado."
      });
    }

    return response.status(200).json(silo);
  } catch (error) {
    console.error("Erro ao buscar silo:", error);

    return response.status(500).json({
      message: "Erro ao buscar silo."
    });
  }
}

export async function update(
  request: AuthenticatedRequest,
  response: Response
): Promise<Response> {
  try {
    if (!request.user) {
      return response.status(401).json({
        message: "Usuário não autenticado."
      });
    }

    if (request.user.companyId === undefined) {
      return response.status(400).json({
        message: "Selecione uma empresa antes de continuar."
      });
    }

    const id = Number(request.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return response.status(400).json({
        message: "ID do silo inválido."
      });
    }

    if (
      request.body.capacity !== undefined &&
      (!Number.isFinite(Number(request.body.capacity)) ||
        Number(request.body.capacity) <= 0)
    ) {
      return response.status(400).json({
        message: "A capacidade deve ser um número maior que zero."
      });
    }

    if (
      request.body.unit !== undefined &&
      !["kg", "ton"].includes(request.body.unit)
    ) {
      return response.status(400).json({
        message: "A unidade deve ser kg ou ton."
      });
    }

    if (
      request.body.status !== undefined &&
      !["active", "inactive"].includes(request.body.status)
    ) {
      return response.status(400).json({
        message: "O status deve ser active ou inactive."
      });
    }

    if (
      request.body.readingIntervalSeconds !== undefined &&
      (!Number.isInteger(Number(request.body.readingIntervalSeconds)) ||
        Number(request.body.readingIntervalSeconds) < env.readingInterval.minSeconds)
    ) {
      return response.status(400).json({
        message:
          `O intervalo de leitura (readingIntervalSeconds) deve ser um inteiro de pelo menos ${env.readingInterval.minSeconds} segundos.`
      });
    }

    for (const campo of ["smokeEnabled"]) {
      if (
        request.body[campo] !== undefined &&
        typeof request.body[campo] !== "boolean"
      ) {
        return response.status(400).json({
          message: `${campo} deve ser true ou false.`
        });
      }
    }

    const silo = await updateSilo(
      id,
      request.user.companyId,
      {
        ...request.body,
        ...(request.body.capacity !== undefined && {
          capacity: Number(request.body.capacity)
        }),
        ...(request.body.readingIntervalSeconds !== undefined && {
          readingIntervalSeconds: Number(
            request.body.readingIntervalSeconds
          )
        })
      }
    );

    if (!silo) {
      return response.status(404).json({
        message: "Silo não encontrado."
      });
    }

    return response.status(200).json(silo);
  } catch (error) {
    console.error("Erro ao atualizar silo:", error);

    return response.status(500).json({
      message: "Erro ao atualizar silo."
    });
  }
}

export async function remove(
  request: AuthenticatedRequest,
  response: Response
): Promise<Response> {
  try {
    if (!request.user) {
      return response.status(401).json({
        message: "Usuário não autenticado."
      });
    }

    if (request.user.companyId === undefined) {
      return response.status(400).json({
        message: "Selecione uma empresa antes de continuar."
      });
    }

    const id = Number(request.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return response.status(400).json({
        message: "ID do silo inválido."
      });
    }

    const deleted = await deleteSilo(
      id,
      request.user.companyId
    );

    if (!deleted) {
      return response.status(404).json({
        message: "Silo não encontrado."
      });
    }

    return response.status(204).send();
  } catch (error) {
    console.error("Erro ao excluir silo:", error);

    return response.status(500).json({
      message: "Erro ao excluir silo."
    });
  }
}