import { Alert } from "../../modules/alerts/alert.model";
import { AlertRule } from "../../modules/alert-rules/alert-rule.model";
import { Company } from "../../modules/companies/company.model";
import { Device } from "../../modules/devices/device.model";
import { SensorReading } from "../../modules/sensor-readings/sensor-reading.model";
import { Silo } from "../../modules/silos/silo.model";
import { UserCompany } from "../../modules/user-companies/user-company.model";
import { User } from "../../modules/users/user.model";

// Company

Company.hasMany(Silo, {
  foreignKey: "companyId",
  as: "silos",
});

Company.belongsToMany(User, {
  through: UserCompany,
  foreignKey: "companyId",
  otherKey: "userId",
  as: "users",
});

// User

User.belongsToMany(Company, {
  through: UserCompany,
  foreignKey: "userId",
  otherKey: "companyId",
  as: "companies",
});

// UserCompany

UserCompany.belongsTo(User, {
  foreignKey: "userId",
  as: "user",
});

UserCompany.belongsTo(Company, {
  foreignKey: "companyId",
  as: "company",
});

User.hasMany(UserCompany, {
  foreignKey: "userId",
  as: "userCompanies",
});

Company.hasMany(UserCompany, {
  foreignKey: "companyId",
  as: "userCompanies",
});

// Silo

Silo.belongsTo(Company, {
  foreignKey: "companyId",
  as: "company",
});

Silo.hasMany(Device, {
  foreignKey: "siloId",
  as: "devices",
});

Silo.hasMany(SensorReading, {
  foreignKey: "siloId",
  as: "sensorReadings",
});

Silo.hasMany(AlertRule, {
  foreignKey: "siloId",
  as: "alertRules",
});

Silo.hasMany(Alert, {
  foreignKey: "siloId",
  as: "alerts",
});

// Device

Device.belongsTo(Silo, {
  foreignKey: "siloId",
  as: "silo",
});

// Sensor readings

SensorReading.belongsTo(Silo, {
  foreignKey: "siloId",
  as: "silo",
});

// AlertRule

AlertRule.belongsTo(Silo, {
  foreignKey: "siloId",
  as: "silo",
});

AlertRule.hasMany(Alert, {
  foreignKey: "alertRuleId",
  as: "alerts",
});

// Alert

Alert.belongsTo(AlertRule, {
  foreignKey: "alertRuleId",
  as: "alertRule",
});

Alert.belongsTo(Silo, {
  foreignKey: "siloId",
  as: "silo",
});

export {
  Alert,
  AlertRule,
  Company,
  Device,
  SensorReading,
  Silo,
  User,
  UserCompany,
};