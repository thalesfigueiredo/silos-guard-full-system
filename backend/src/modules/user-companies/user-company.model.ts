import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model,
} from "sequelize";

import { sequelize } from "../../config/database";

export class UserCompany extends Model<
  InferAttributes<UserCompany>,
  InferCreationAttributes<UserCompany>
> {
  declare id: CreationOptional<number>;
  declare userId: number;
  declare companyId: number;
  declare profile: "admin" | "operator";
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

UserCompany.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
      allowNull: false,
    },

    userId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: "user_id",
    },

    companyId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: "company_id",
    },

    profile: {
      type: DataTypes.ENUM("admin", "operator"),
      allowNull: false,
      defaultValue: "operator",
    },

    createdAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: "created_at",
    },

    updatedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: "updated_at",
    },
  },
  {
    sequelize,
    tableName: "user_companies",
    modelName: "UserCompany",
    timestamps: true,
    underscored: true,
  }
);