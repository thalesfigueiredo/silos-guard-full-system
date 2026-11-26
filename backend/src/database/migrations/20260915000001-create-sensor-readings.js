"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("sensor_readings", {
      id: {
        type: Sequelize.INTEGER,
        autoIncrement: true,
        primaryKey: true,
        allowNull: false
      },

      silo_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: "silos",
          key: "id"
        },
        onUpdate: "CASCADE",
        onDelete: "CASCADE"
      },

      temperature: {
        type: Sequelize.DECIMAL(8, 2),
        allowNull: true
      },

      humidity: {
        type: Sequelize.DECIMAL(8, 2),
        allowNull: true
      },

      luminosity: {
        type: Sequelize.INTEGER,
        allowNull: true
      },

      level: {
        type: Sequelize.DECIMAL(8, 2),
        allowNull: true
      },

      measured_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal("CURRENT_TIMESTAMP")
      },

      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal("CURRENT_TIMESTAMP")
      },

      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal("CURRENT_TIMESTAMP")
      }
    });

    await queryInterface.addIndex(
      "sensor_readings",
      ["silo_id", "measured_at"],
      {
        name: "sensor_readings_silo_measured_at_idx"
      }
    );
  },

  async down(queryInterface) {
    await queryInterface.removeIndex(
      "sensor_readings",
      "sensor_readings_silo_measured_at_idx"
    );

    await queryInterface.dropTable("sensor_readings");
  }
};