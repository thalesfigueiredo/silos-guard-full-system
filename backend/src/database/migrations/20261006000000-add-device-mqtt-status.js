"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    // Presença do dispositivo informada pelo broker MQTT (conexão + last will).
    await queryInterface.addColumn("devices", "mqtt_connected", {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: false
    });

    // Quando o último status (online/offline) chegou. NULL = nunca usou MQTT
    // (nesse caso o "online" continua sendo calculado pelo último contato).
    await queryInterface.addColumn("devices", "mqtt_status_at", {
      type: Sequelize.DATE,
      allowNull: true
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn("devices", "mqtt_connected");
    await queryInterface.removeColumn("devices", "mqtt_status_at");
  }
};
