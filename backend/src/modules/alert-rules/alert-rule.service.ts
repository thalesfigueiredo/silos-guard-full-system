import { publishSiloConfig } from "../../integrations/mqtt/mqtt.service";
import { Silo } from "../silos/silo.model";
import { AlertRule } from "./alert-rule.model";
import {
  CreateAlertRuleDTO,
  UpdateAlertRuleDTO
} from "./alert-rule.dto";

export async function createAlertRule(
  data: CreateAlertRuleDTO,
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

  const rule = await AlertRule.create({
    name: data.name,
    siloId: data.siloId,
    metric: data.metric,
    condition: data.condition,
    threshold: data.threshold,
    severity: data.severity ?? "warning",
    isActive: data.isActive ?? true,
    // Por padrão só as regras críticas fazem o buzzer apitar.
    buzzer: data.buzzer ?? (data.severity === "critical")
  });

  // A placa usa estas regras no alarme local: avisa a nova configuração.
  void publishSiloConfig(rule.siloId);

  return rule;
}

export async function findAllAlertRules(companyId: number) {
  return AlertRule.findAll({
    include: [
      {
        model: Silo,
        as: "silo",
        where: {
          companyId
        },
        attributes: ["id", "name"]
      }
    ],
    order: [["createdAt", "DESC"]]
  });
}

export async function findAlertRuleById(
  id: number,
  companyId: number
) {
  return AlertRule.findOne({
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
        attributes: ["id", "name"]
      }
    ]
  });
}

export async function updateAlertRule(
  id: number,
  companyId: number,
  data: UpdateAlertRuleDTO
) {
  const rule = await findAlertRuleById(id, companyId);

  if (!rule) {
    throw new Error("Regra de alerta não encontrada.");
  }

  await rule.update(data);

  void publishSiloConfig(rule.siloId);

  return rule;
}

export async function deleteAlertRule(
  id: number,
  companyId: number
) {
  const rule = await findAlertRuleById(id, companyId);

  if (!rule) {
    throw new Error("Regra de alerta não encontrada.");
  }

  const siloId = rule.siloId;

  await rule.destroy();

  void publishSiloConfig(siloId);
}