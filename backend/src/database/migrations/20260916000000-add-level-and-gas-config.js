"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("silos", "height_cm", {
      type: Sequelize.DECIMAL(8, 2),
      allowNull: true
    });

    await queryInterface.addColumn("silos", "reading_interval_seconds", {
      type: Sequelize.INTEGER,
      allowNull: false,
      defaultValue: 900
    });

    await queryInterface.addColumn("sensor_readings", "gas", {
      type: Sequelize.DECIMAL(8, 2),
      allowNull: true
    });

    await queryInterface.sequelize.query(
      "ALTER TYPE \"enum_alert_rules_metric\" ADD VALUE IF NOT EXISTS 'gas';"
    );
  },

  async down(queryInterface) {
    await queryInterface.removeColumn("silos", "height_cm");
    await queryInterface.removeColumn("silos", "reading_interval_seconds");
    await queryInterface.removeColumn("sensor_readings", "gas");
    // Postgres não permite remover valor de ENUM facilmente; a reversão
    // completa do enum exigiria recriar o tipo. Não é feita aqui de propósito.
  }
};
