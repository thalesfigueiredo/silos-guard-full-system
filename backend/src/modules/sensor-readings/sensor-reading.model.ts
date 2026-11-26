import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model
} from "sequelize";

import { sequelize } from "../../config/database";
import { Silo } from "../silos/silo.model";

export class SensorReading extends Model<
  InferAttributes<SensorReading>,
  InferCreationAttributes<SensorReading>
> {
  declare id: CreationOptional<number>;
  declare siloId: number;
  declare temperature: number | null;
  declare humidity: number | null;
  declare luminosity: number | null;
  declare level: number | null;
  declare smoke: number | null;
  declare measuredAt: Date;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

SensorReading.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
      allowNull: false
    },

    siloId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: "silo_id"
    },

    temperature: {
      type: DataTypes.DECIMAL(8, 2),
      allowNull: true,
      // O PostgreSQL devolve DECIMAL como texto; o painel espera número.
      get(this: any) {
        const v = this.getDataValue("temperature");
        return v === null || v === undefined ? null : Number(v);
      }
    },

    humidity: {
      type: DataTypes.DECIMAL(8, 2),
      allowNull: true,
      // O PostgreSQL devolve DECIMAL como texto; o painel espera número.
      get(this: any) {
        const v = this.getDataValue("humidity");
        return v === null || v === undefined ? null : Number(v);
      }
    },

    luminosity: {
      type: DataTypes.INTEGER,
      allowNull: true
    },

    level: {
      type: DataTypes.DECIMAL(8, 2),
      allowNull: true,
      // O PostgreSQL devolve DECIMAL como texto; o painel espera número.
      get(this: any) {
        const v = this.getDataValue("level");
        return v === null || v === undefined ? null : Number(v);
      }
    },

    smoke: {
      type: DataTypes.INTEGER,
      allowNull: true
    },

    measuredAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: "measured_at"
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
    tableName: "sensor_readings",
    modelName: "SensorReading",
    timestamps: true,
    underscored: true
  }
);