import cors from "cors";
import express from "express";

import authRoutes from "./modules/auth/auth.routes";
import companyRoutes from "./modules/companies/company.routes";
import siloRoutes from "./modules/silos/silo.routes";
import userRoutes from "./modules/users/user.routes";
import sensorReadingRoutes from "./modules/sensor-readings/sensor-reading.routes";
import deviceRoutes from "./modules/devices/device.routes";
import deviceReadingRoutes from "./modules/devices/device-reading.routes";
import deviceConfigRoutes from "./modules/devices/device-config.routes";
import alertRuleRoutes from "./modules/alert-rules/alert-rule.routes";
import { alertRoutes } from "./modules/alerts/alert.routes";
import { dashboardRoutes } from "./modules/dashboard/dashboard.routes";
import adminRoutes from "./modules/admin/admin.routes";

export const app = express();

app.use(
  cors({
    origin: true,
    credentials: true
  })
);

app.use(express.json());

app.get("/health", (_req, res) => {
  return res.status(200).json({
    status: "ok",
    service: "silos-guard-backend"
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/companies", companyRoutes);
app.use("/api/users", userRoutes);
app.use("/api/silos", siloRoutes);
app.use("/api/sensor-readings", sensorReadingRoutes);
app.use("/api/devices", deviceRoutes);
app.use("/api/device-readings", deviceReadingRoutes);
app.use("/api/device-config", deviceConfigRoutes);
app.use("/api/alert-rules", alertRuleRoutes);
app.use("/api/alerts", alertRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/admin", adminRoutes);