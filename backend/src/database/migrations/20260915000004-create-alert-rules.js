"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("alert_rules", {
      id: {
        type: Sequelize.INTEGER,
        autoIncrement: true,
        primaryKey: true,
        allowNull: false
      },

      name: {
        type: Sequelize.STRING(120),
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

      metric: {
        type: Sequelize.ENUM(
          "temperature",
          "humidity",
          "luminosity",
          "level"
        ),
        allowNull: false
      },

      condition: {
        type: Sequelize.ENUM(
          "greater_than",
          "less_than",
          "greater_than_or_equal",
          "less_than_or_equal"
        ),
        allowNull: false
      },

      threshold: {
        type: Sequelize.DECIMAL(12, 2),
        allowNull: false
      },

      severity: {
        type: Sequelize.ENUM(
          "info",
          "warning",
          "critical"
        ),
        allowNull: false,
        defaultValue: "warning"
      },

      is_active: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true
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

    await queryInterface.addIndex("alert_rules", ["silo_id"], {
      name: "alert_rules_silo_id_idx"
    });

    await queryInterface.addIndex(
      "alert_rules",
      ["silo_id", "is_active"],
      {
        name: "alert_rules_silo_active_idx"
      }
    );
  },

  async down(queryInterface) {
    await queryInterface.removeIndex(
      "alert_rules",
      "alert_rules_silo_active_idx"
    );

    await queryInterface.removeIndex(
      "alert_rules",
      "alert_rules_silo_id_idx"
    );

    await queryInterface.dropTable("alert_rules");

    await queryInterface.sequelize.query(
      'DROP TYPE IF EXISTS "enum_alert_rules_metric";'
    );

    await queryInterface.sequelize.query(
      'DROP TYPE IF EXISTS "enum_alert_rules_condition";'
    );

    await queryInterface.sequelize.query(
      'DROP TYPE IF EXISTS "enum_alert_rules_severity";'
    );
  }
};