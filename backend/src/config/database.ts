import { Sequelize } from "sequelize";
import { env } from "./env";

export const sequelize = new Sequelize(
  env.database.name,
  env.database.user,
  env.database.password,
  {
    host: env.database.host,
    port: env.database.port,
    dialect: "postgres",

    logging: env.nodeEnv === "development" ? console.log : false,

    define: {
      underscored: true,
      timestamps: true
    },

    dialectOptions: {
      application_name: "silos-guard-backend"
    },

    pool: {
      max: 10,
      min: 0,
      acquire: 30000,
      idle: 10000
    }
  }
);

export async function connectDatabase(): Promise<void> {
  await sequelize.authenticate();

  console.log("PostgreSQL conectado com sucesso.");
}