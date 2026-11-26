import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model
} from "sequelize";

import { sequelize } from "../../config/database";

export type AlertMetric =
  | "temperature"
  | "humidity"
  | "luminosity"
  | "level"
  | "smoke";

export type AlertCondition =
  | "greater_than"
  | "less_than"
  | "greater_than_or_equal"
  | "less_than_or_equal";

export type AlertSeverity =
  | "info"
  | "warning"
  | "critical";

export class AlertRule extends Model<
  InferAttributes<AlertRule>,
  InferCreationAttributes<AlertRule>
> {
  declare id: CreationOptional<number>;
  declare name: string;
  declare siloId: number;
  declare metric: AlertMetric;
  declare condition: AlertCondition;
  declare threshold: number;
  declare severity: AlertSeverity;
  declare isActive: boolean;
  declare buzzer: boolean;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

AlertRule.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true
    },

    name: {
      type: DataTypes.STRING(120),
      allowNull: false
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

    condition: {
      type: DataTypes.ENUM(
        "greater_than",
        "less_than",
        "greater_than_or_equal",
        "less_than_or_equal"
      ),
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
      allowNull: false,
      defaultValue: "warning"
    },

    isActive: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
      field: "is_active"
    },

    buzzer: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false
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
    tableName: "alert_rules",
    modelName: "AlertRule",
    timestamps: true,
    underscored: true
  }
);