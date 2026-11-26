import { Op } from "sequelize";

import { AlertRule } from "../alert-rules/alert-rule.model";
import { Silo } from "../silos/silo.model";
import { Alert } from "./alert.model";

export interface EvaluateAlertReadingDTO {
  siloId: number;
  temperature?: number | null;
  humidity?: number | null;
  luminosity?: number | null;
  level?: number | null;
  smoke?: number | null;
  measuredAt?: Date;
}

function getMetricValue(
  reading: EvaluateAlertReadingDTO,
  metric: AlertRule["metric"]
): number | null {
  const value = reading[metric];

  if (value === undefined || value === null) {
    return null;
  }

  return Number(value);
}

function evaluateCondition(
  value: number,
  condition: AlertRule["condition"],
  threshold: number
): boolean {
  switch (condition) {
    case "greater_than":
      return value > threshold;

    case "less_than":
      return value < threshold;

    case "greater_than_or_equal":
      return value >= threshold;

    case "less_than_or_equal":
      return value <= threshold;

    default:
      return false;
  }
}

function getConditionDescription(
  condition: AlertRule["condition"]
): string {
  switch (condition) {
    case "greater_than":
      return "acima de";

    case "less_than":
      return "abaixo de";

    case "greater_than_or_equal":
      return "maior ou igual a";

    case "less_than_or_equal":
      return "menor ou igual a";

    default:
      return "fora do limite";
  }
}

function getMetricDescription(
  metric: AlertRule["metric"]
): string {
  switch (metric) {
    case "temperature":
      return "temperatura";

    case "humidity":
      return "umidade";

    case "luminosity":
      return "luminosidade";

    case "level":
      return "nível";

    case "smoke":
      return "fumaça"; 

    default:
      return metric;
  }
}

export async function evaluateReadingAgainstAlertRules(
  reading: EvaluateAlertReadingDTO
) {
  const rules = await AlertRule.findAll({
    where: {
      siloId: reading.siloId,
      isActive: true
    }
  });

  const generatedAlerts: Alert[] = [];

  for (const rule of rules) {
    const value = getMetricValue(reading, rule.metric);

    if (value === null || Number.isNaN(value)) {
      continue;
    }

    const threshold = Number(rule.threshold);

    const conditionMet = evaluateCondition(
      value,
      rule.condition,
      threshold
    );

    const activeAlert = await Alert.findOne({
      where: {
        alertRuleId: rule.id,
        siloId: reading.siloId,
        status: {
          [Op.in]: ["active", "acknowledged"]
        }
      }
    });

    if (conditionMet) {
      if (activeAlert) {
        continue;
      }

      const metricDescription = getMetricDescription(rule.metric);
      const conditionDescription = getConditionDescription(
        rule.condition
      );

      const alert = await Alert.create({
        alertRuleId: rule.id,
        siloId: reading.siloId,
        metric: rule.metric,
        value,
        threshold,
        severity: rule.severity,
        status: "active",
        message: `Alerta: ${metricDescription} está ${conditionDescription} ${threshold}. Valor atual: ${value}.`,
        triggeredAt: reading.measuredAt ?? new Date(),
        acknowledgedAt: null,
        resolvedAt: null
      });

      generatedAlerts.push(alert);
    } else if (activeAlert) {
      await activeAlert.update({
        status: "resolved",
        resolvedAt: reading.measuredAt ?? new Date()
      });
    }
  }

  return generatedAlerts;
}

export async function findAllAlerts(companyId: number) {
  return Alert.findAll({
    include: [
      {
        association: "silo",
        where: {
          companyId
        },
        attributes: ["id", "name"]
      },
      {
        association: "alertRule",
        attributes: [
          "id",
          "name",
          "metric",
          "condition",
          "threshold",
          "severity"
        ]
      }
    ],
    order: [["triggeredAt", "DESC"]]
  });
}

export async function findActiveAlerts(companyId: number) {
  return Alert.findAll({
    where: {
      status: {
        [Op.in]: ["active", "acknowledged"]
      }
    },
    include: [
      {
        association: "silo",
        where: {
          companyId
        },
        attributes: ["id", "name"]
      },
      {
        association: "alertRule",
        attributes: [
          "id",
          "name",
          "metric",
          "condition",
          "threshold",
          "severity"
        ]
      }
    ],
    order: [["triggeredAt", "DESC"]]
  });
}

export async function findAlertById(
  id: number,
  companyId: number
) {
  return Alert.findOne({
    where: {
      id
    },
    include: [
      {
        association: "silo",
        where: {
          companyId
        },
        attributes: ["id", "name"]
      },
      {
        association: "alertRule",
        attributes: [
          "id",
          "name",
          "metric",
          "condition",
          "threshold",
          "severity"
        ]
      }
    ]
  });
}

export async function acknowledgeAlert(
  id: number,
  companyId: number
) {
  const alert = await findAlertById(id, companyId);

  if (!alert) {
    throw new Error("Alerta não encontrado.");
  }

  if (alert.status === "resolved") {
    throw new Error("Não é possível reconhecer um alerta resolvido.");
  }

  await alert.update({
    status: "acknowledged",
    acknowledgedAt: new Date()
  });

  return alert;
}

export async function resolveAlert(
  id: number,
  companyId: number
) {
  const alert = await findAlertById(id, companyId);

  if (!alert) {
    throw new Error("Alerta não encontrado.");
  }

  await alert.update({
    status: "resolved",
    resolvedAt: new Date()
  });

  return alert;
}

export interface OutOfRangeSummary {
  siloId: number;
  siloName: string;
  windowSeconds: number;
  outOfRangeSeconds: number;
  percentOutOfRange: number;
  episodes: number;
  activeNow: boolean;
}

// Tempo em que cada silo ficou fora da faixa nas últimas `hours` horas.
// "Fora da faixa" = com algum alerta aberto. Cada alerta é um episódio
// (início = disparo, fim = resolução, ou agora se ainda estiver aberto) e
// episódios simultâneos de regras diferentes contam uma vez só (união dos intervalos).
export async function computeOutOfRange(
  companyId: number,
  hours: number
): Promise<OutOfRangeSummary[]> {
  const now = new Date();
  const windowMs = hours * 3600 * 1000;
  const from = new Date(now.getTime() - windowMs);

  const silos = await Silo.findAll({
    where: { companyId },
    attributes: ["id", "name"],
    order: [["name", "ASC"]]
  });

  if (silos.length === 0) {
    return [];
  }

  const alerts = await Alert.findAll({
    where: {
      siloId: { [Op.in]: silos.map((silo) => silo.id) },
      triggeredAt: { [Op.lte]: now },
      [Op.or]: [{ resolvedAt: null }, { resolvedAt: { [Op.gte]: from } }]
    },
    attributes: ["siloId", "triggeredAt", "resolvedAt"]
  });

  const intervals = new Map<number, Array<[number, number]>>();
  const activeNow = new Set<number>();

  for (const alert of alerts) {
    if (alert.resolvedAt === null) {
      activeNow.add(alert.siloId);
    }

    const start = Math.max(alert.triggeredAt.getTime(), from.getTime());
    const end = Math.min((alert.resolvedAt ?? now).getTime(), now.getTime());

    if (end <= start) {
      continue;
    }

    const list = intervals.get(alert.siloId) ?? [];
    list.push([start, end]);
    intervals.set(alert.siloId, list);
  }

  return silos.map((silo) => {
    const list = (intervals.get(silo.id) ?? []).sort((a, b) => a[0] - b[0]);

    let totalMs = 0;
    let currentStart = 0;
    let currentEnd = 0;

    for (const [start, end] of list) {
      if (currentEnd === 0) {
        currentStart = start;
        currentEnd = end;
      } else if (start <= currentEnd) {
        currentEnd = Math.max(currentEnd, end);
      } else {
        totalMs += currentEnd - currentStart;
        currentStart = start;
        currentEnd = end;
      }
    }

    if (currentEnd !== 0) {
      totalMs += currentEnd - currentStart;
    }

    const outOfRangeSeconds = Math.round(totalMs / 1000);
    const windowSeconds = hours * 3600;

    return {
      siloId: silo.id,
      siloName: silo.name,
      windowSeconds,
      outOfRangeSeconds,
      percentOutOfRange:
        Math.round((outOfRangeSeconds / windowSeconds) * 1000) / 10,
      episodes: list.length,
      activeNow: activeNow.has(silo.id)
    };
  });
}
