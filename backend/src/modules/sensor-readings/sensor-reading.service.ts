import { Op, QueryTypes } from "sequelize";

import { sequelize } from "../../config/database";

import { Company } from "../companies/company.model";
import { Silo } from "../silos/silo.model";

import { CreateSensorReadingDTO } from "./sensor-reading.dto";
import { SensorReading } from "./sensor-reading.model";

export async function createSensorReading(
  data: CreateSensorReadingDTO,
  companyId: number
): Promise<SensorReading> {
  const silo = await Silo.findOne({
    where: {
      id: data.siloId,
      companyId
    }
  });

  if (!silo) {
    throw new Error("Silo não encontrado.");
  }

  return SensorReading.create({
    siloId: data.siloId,
    temperature: data.temperature ?? null,
    humidity: data.humidity ?? null,
    luminosity: data.luminosity ?? null,
    level: data.level ?? null,
    smoke: data.smoke ?? null,
    measuredAt: data.measuredAt ?? new Date()
  });
}

export async function findAllSensorReadings(
  siloId: number,
  companyId: number
): Promise<SensorReading[]> {
  return SensorReading.findAll({
    include: [
      {
        model: Silo,
        as: "silo",
        where: {
          id: siloId,
          companyId
        },
        include: [
          {
            model: Company,
            as: "company",
            attributes: ["id", "name"]
          }
        ]
      }
    ],
    order: [["measuredAt", "DESC"]]
  });
}

export async function findLatestSensorReading(
  siloId: number,
  companyId: number
): Promise<SensorReading | null> {
  return SensorReading.findOne({
    include: [
      {
        model: Silo,
        as: "silo",
        where: {
          id: siloId,
          companyId
        }
      }
    ],
    order: [["measuredAt", "DESC"]]
  });
}

export async function findReadingsBySilo(
  siloId: number,
  companyId: number,
  startDate?: Date,
  endDate?: Date
): Promise<SensorReading[] | null> {
  const silo = await Silo.findOne({
    where: {
      id: siloId,
      companyId
    }
  });

  if (!silo) {
    return null;
  }

  const where: {
    siloId: number;
    measuredAt?: {
      [Op.gte]?: Date;
      [Op.lte]?: Date;
    };
  } = {
    siloId
  };

  if (startDate || endDate) {
    where.measuredAt = {};

    if (startDate) {
      where.measuredAt[Op.gte] = startDate;
    }

    if (endDate) {
      where.measuredAt[Op.lte] = endDate;
    }
  }

  return SensorReading.findAll({
    where,
    order: [["measuredAt", "ASC"]]
  });
}

export async function findLatestReadingBySilo(
  siloId: number,
  companyId: number
): Promise<SensorReading | null> {
  const silo = await Silo.findOne({
    where: {
      id: siloId,
      companyId
    }
  });

  if (!silo) {
    return null;
  }

  return SensorReading.findOne({
    where: {
      siloId
    },
    order: [["measuredAt", "DESC"]]
  });
}

export interface ReadingHistoryPoint {
  t: Date;
  temperature: number | null;
  humidity: number | null;
  luminosity: number | null;
  level: number | null;
  smoke: number | null;
  samples: number;
}

export interface ReadingHistory {
  from: Date;
  to: Date;
  bucketSeconds: number;
  points: ReadingHistoryPoint[];
}

// Tamanhos de faixa "redondos", para o gráfico ter pontos em horários certinhos.
const BUCKET_STEPS_SECONDS = [10, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200];

export function chooseBucketSeconds(
  rangeSeconds: number,
  maxPoints: number
): number {
  const ideal = rangeSeconds / maxPoints;

  return (
    BUCKET_STEPS_SECONDS.find((step) => step >= ideal) ??
    BUCKET_STEPS_SECONDS[BUCKET_STEPS_SECONDS.length - 1]
  );
}

// Histórico para gráficos: média das leituras em cada faixa de tempo, no
// máximo ~maxPoints pontos, independentemente de quantas leituras existam.
export async function findReadingHistory(
  siloId: number,
  companyId: number,
  hours: number,
  maxPoints: number
): Promise<ReadingHistory | null> {
  const silo = await Silo.findOne({
    where: {
      id: siloId,
      companyId
    }
  });

  if (!silo) {
    return null;
  }

  const to = new Date();
  const from = new Date(to.getTime() - hours * 3600 * 1000);
  const bucketSeconds = chooseBucketSeconds(hours * 3600, maxPoints);

  const rows = await sequelize.query<{
    bucket: Date;
    temperature: number | null;
    humidity: number | null;
    luminosity: number | null;
    level: number | null;
    smoke: number | null;
    samples: number;
  }>(
    `SELECT
       to_timestamp(floor(extract(epoch from measured_at) / :bucket) * :bucket) AS bucket,
       AVG(temperature)::float AS temperature,
       AVG(humidity)::float AS humidity,
       AVG(luminosity)::float AS luminosity,
       AVG(level)::float AS level,
       AVG(smoke)::float AS smoke,
       COUNT(*)::int AS samples
     FROM sensor_readings
     WHERE silo_id = :siloId
       AND measured_at >= :from
       AND measured_at <= :to
     GROUP BY bucket
     ORDER BY bucket ASC`,
    {
      replacements: { siloId, from, to, bucket: bucketSeconds },
      type: QueryTypes.SELECT
    }
  );

  return {
    from,
    to,
    bucketSeconds,
    points: rows.map((row) => ({
      t: new Date(row.bucket),
      temperature: row.temperature,
      humidity: row.humidity,
      luminosity: row.luminosity,
      level: row.level,
      smoke: row.smoke,
      samples: row.samples
    }))
  };
}

// Últimas leituras, da mais nova para a mais antiga.
export async function findRecentReadings(
  siloId: number,
  companyId: number,
  limit: number
): Promise<SensorReading[] | null> {
  const silo = await Silo.findOne({
    where: {
      id: siloId,
      companyId
    }
  });

  if (!silo) {
    return null;
  }

  return SensorReading.findAll({
    where: {
      siloId
    },
    order: [["measuredAt", "DESC"]],
    limit
  });
}
