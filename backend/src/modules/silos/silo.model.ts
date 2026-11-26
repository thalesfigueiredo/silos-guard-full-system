import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model
} from "sequelize";

import { sequelize } from "../../config/database";

export class Silo extends Model<
  InferAttributes<Silo>,
  InferCreationAttributes<Silo>
> {
  declare id: CreationOptional<number>;
  declare name: string;
  declare description: string | null;
  declare capacity: number;
  declare unit: "kg" | "ton";
  declare status: "active" | "inactive";
  declare companyId: number;
  declare readingIntervalSeconds: CreationOptional<number>;
  declare smokeEnabled: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

Silo.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
      allowNull: false
    },

    name: {
      type: DataTypes.STRING(150),
      allowNull: false
    },

    description: {
      type: DataTypes.TEXT,
      allowNull: true
    },

    capacity: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      get(this: any) {
        const v = this.getDataValue("capacity");
        return v === null || v === undefined ? v : Number(v);
      }
    },

    unit: {
      type: DataTypes.ENUM("kg", "ton"),
      allowNull: false,
      defaultValue: "ton"
    },

    status: {
      type: DataTypes.ENUM("active", "inactive"),
      allowNull: false,
      defaultValue: "active"
    },

    companyId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: "company_id"
    },

    readingIntervalSeconds: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 900,
      field: "reading_interval_seconds"
    },

    smokeEnabled: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      field: "smoke_enabled"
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
    tableName: "silos",
    modelName: "Silo",
    timestamps: true,
    underscored: true
  }
);