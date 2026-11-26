import dotenv from "dotenv";

dotenv.config();

function requiredEnv(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(`Variável de ambiente obrigatória não encontrada: ${name}`);
  }

  return value;
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",

  port: Number(process.env.PORT ?? 3000),

  database: {
    host: requiredEnv("DB_HOST"),
    port: Number(requiredEnv("DB_PORT")),
    name: requiredEnv("DB_NAME"),
    user: requiredEnv("DB_USER"),
    password: requiredEnv("DB_PASSWORD"),
    timezone: process.env.DB_TIMEZONE ?? "UTC"
  },

  readingInterval: {
    // Menor intervalo de leitura (s) aceito no cadastro do silo. Ajustável no .env.
    minSeconds: Math.max(1, Number(process.env.READING_INTERVAL_MIN_SECONDS) || 2)
  },

  jwt: {
    secret: requiredEnv("JWT_SECRET"),
    expiresIn: process.env.JWT_EXPIRES_IN ?? "1d"
  },

  // Conta de superadmin do sistema. SUPERADMIN_EMAIL marca (ou cria, se houver
  // SUPERADMIN_PASSWORD) a conta no início do backend.
  superAdmin: {
    email: (process.env.SUPERADMIN_EMAIL ?? "").trim().toLowerCase(),
    password: process.env.SUPERADMIN_PASSWORD ?? ""
  },

  // REGISTRATION_OPEN=false fecha o cadastro aberto na tela de login.
  registrationOpen: (process.env.REGISTRATION_OPEN ?? "true").trim().toLowerCase() !== "false",

  mqtt: {
    // URL do broker (ex.: mqtt://localhost:1883). Vazio = MQTT desativado.
    url: process.env.MQTT_URL ?? "",
    username: process.env.MQTT_USERNAME ?? "",
    password: process.env.MQTT_PASSWORD ?? "",
    clientId: process.env.MQTT_CLIENT_ID ?? "silosguard-backend",
    topicPrefix: process.env.MQTT_TOPIC_PREFIX ?? "silosguard"
  }
};