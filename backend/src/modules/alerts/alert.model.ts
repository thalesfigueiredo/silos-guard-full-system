import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model
} from "sequelize";

import { sequelize } from "../../config/database";

import {
  AlertMetric,
  AlertSeverity
} from "../alert-rules/alert-rule.model";

export type AlertStatus =
  | "active"
  | "acknowledged"
  | "resolved";

export class Alert extends Model<
  InferAttributes<Alert>,
  InferCreationAttributes<Alert>
> {
  declare id: CreationOptional<number>;
  declare alertRuleId: number;
  declare siloId: number;
  declare metric: AlertMetric;
  declare value: number;
  declare threshold: number;
  declare severity: AlertSeverity;
  declare status: AlertStatus;
  declare message: string;
  declare triggeredAt: Date;
  declare acknowledgedAt: Date | null;
  declare resolvedAt: Date | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

Alert.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true
    },

    alertRuleId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: "alert_rule_id"
    },

    siloId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: "silo_id"
    },

    metric: {
      type: DataTypes.ENUM(
        "temperature",
        "humidity",
        "luminosity",
        "level",
        "smoke"
      ),
      allowNull: false
    },

    value: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false
    },

    threshold: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false
    },

    severity: {
      type: DataTypes.ENUM(
        "info",
        "warning",
        "critical"
      ),
      allowNull: false
    },

    status: {
      type: DataTypes.ENUM(
        "active",
        "acknowledged",
        "resolved"
      ),
      allowNull: false,
      defaultValue: "active"
    },

    message: {
      type: DataTypes.STRING(255),
      allowNull: false
    },

    triggeredAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: "triggered_at"
    },

    acknowledgedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: "acknowledged_at"
    },

    resolvedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: "resolved_at"
    },

    createdAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: "created_at"
    },

    updatedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: "updated_at"
    }
  },
  {
    sequelize,
    tableName: "alerts",
    modelName: "Alert",
    timestamps: true,
    underscored: true
  }
);