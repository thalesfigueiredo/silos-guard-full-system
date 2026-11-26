import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model
} from "sequelize";

import { sequelize } from "../../config/database";

export class Device extends Model<
  InferAttributes<Device>,
  InferCreationAttributes<Device>
> {
  declare id: CreationOptional<number>;
  declare name: string;
  declare tokenHash: string;
  declare deviceKey: string;
  declare siloId: number;
  declare status: "active" | "inactive";
  declare lastSeenAt: Date | null;
  declare mqttConnected: CreationOptional<boolean>;
  declare mqttStatusAt: Date | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

Device.init(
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

    tokenHash: {
      type: DataTypes.STRING(255),
      allowNull: false,
      unique: true,
      field: "token_hash"
    },

    deviceKey: {
      type: DataTypes.STRING(64),
      allowNull: false,
      unique: true,
      field: "device_key"
    },

    siloId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: "silo_id"
    },

    status: {
      type: DataTypes.ENUM("active", "inactive"),
      allowNull: false,
      defaultValue: "active"
    },

    lastSeenAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: "last_seen_at"
    },

    mqttConnected: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      field: "mqtt_connected"
    },

    mqttStatusAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: "mqtt_status_at"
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
    tableName: "devices",
    modelName: "Device",
    timestamps: true,
    underscored: true
  }
);