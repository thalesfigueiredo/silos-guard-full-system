"use strict";

// Remove o sensor de gás (MQ-2) e a altura útil do silo (era só do ultrassônico HC-SR04).
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.removeColumn("sensor_readings", "gas");
    await queryInterface.removeColumn("silos", "height_cm");

    // Regras de gás deixam de existir. Os alertas ligados a elas saem junto (ON DELETE CASCADE).
    await queryInterface.sequelize.query(
      "DELETE FROM alert_rules WHERE metric::text = 'gas';"
    );

    // Postgres não remove valor de ENUM: recria o tipo sem 'gas'.
    await queryInterface.sequelize.query(
      "ALTER TYPE \"enum_alert_rules_metric\" RENAME TO \"enum_alert_rules_metric_old\";"
    );
    await queryInterface.sequelize.query(
      "CREATE TYPE \"enum_alert_rules_metric\" AS ENUM ('temperature', 'humidity', 'luminosity', 'level');"
    );
    await queryInterface.sequelize.query(
      "ALTER TABLE alert_rules ALTER COLUMN metric TYPE \"enum_alert_rules_metric\" USING metric::text::\"enum_alert_rules_metric\";"
    );
    await queryInterface.sequelize.query(
      "DROP TYPE \"enum_alert_rules_metric_old\";"
    );
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.addColumn("sensor_readings", "gas", {
      type: Sequelize.DECIMAL(8, 2),
      allowNull: true
    });
    await queryInterface.addColumn("silos", "height_cm", {
      type: Sequelize.DECIMAL(8, 2),
      allowNull: true
    });
    await queryInterface.sequelize.query(
      "ALTER TYPE \"enum_alert_rules_metric\" ADD VALUE IF NOT EXISTS 'gas';"
    );
  }
};
