import { Op } from "sequelize";

import { Alert } from "../alerts/alert.model";
import { Device } from "../devices/device.model";
import { isDeviceOnline } from "../devices/device.service";
import { SensorReading } from "../sensor-readings/sensor-reading.model";
import { Silo } from "../silos/silo.model";

export async function getDashboardSummary(companyId: number) {
  const silos = await Silo.findAll({
    where: {
      companyId
    },
    attributes: ["id", "name", "status"]
  });

  const siloIds = silos.map((silo) => silo.id);

  if (siloIds.length === 0) {
    return {
      totals: {
        silos: 0,
        devices: 0,
        onlineDevices: 0,
        offlineDevices: 0,
        activeAlerts: 0
      },
      silos: [],
      recentReadings: []
    };
  }

  const devices = await Device.findAll({
    where: {
      siloId: {
        [Op.in]: siloIds
      }
    },
    attributes: [
      "id",
      "name",
      "siloId",
      "status",
      "lastSeenAt",
      "mqttConnected",
      "mqttStatusAt"
    ],
    include: [
      {
        model: Silo,
        as: "silo",
        attributes: ["id", "readingIntervalSeconds"]
      }
    ],
    order: [["lastSeenAt", "DESC"]]
  });

  const devicesWithOnlineStatus = devices.map((device) => {
    const json = device.toJSON() as any;
    return {
      ...json,
      online: isDeviceOnline(device, json.silo?.readingIntervalSeconds)
    };
  });

  const activeAlerts = await Alert.findAll({
    where: {
      siloId: {
        [Op.in]: siloIds
      },
      status: {
        [Op.in]: ["active", "acknowledged"]
      }
    },
    order: [["triggeredAt", "DESC"]]
  });

  const recentReadings = await SensorReading.findAll({
    where: {
      siloId: {
        [Op.in]: siloIds
      }
    },
    order: [["measuredAt", "DESC"]],
    limit: 20
  });

  const onlineDevices = devicesWithOnlineStatus.filter(
    (device) => device.online
  );

  const offlineDevices = devicesWithOnlineStatus.filter(
    (device) => !device.online
  );

  return {
    totals: {
      silos: silos.length,
      devices: devicesWithOnlineStatus.length,
      onlineDevices: onlineDevices.length,
      offlineDevices: offlineDevices.length,
      activeAlerts: activeAlerts.length
    },
    silos,
    devices: devicesWithOnlineStatus,
    activeAlerts,
    recentReadings
  };
}