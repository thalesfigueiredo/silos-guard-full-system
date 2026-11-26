"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("alerts", {
      id: {
        type: Sequelize.INTEGER,
        autoIncrement: true,
        primaryKey: true,
        allowNull: false
      },

      alert_rule_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: "alert_rules",
          key: "id"
        },
        onUpdate: "CASCADE",
        onDelete: "CASCADE"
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

      value: {
        type: Sequelize.DECIMAL(12, 2),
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
        allowNull: false
      },

      status: {
        type: Sequelize.ENUM(
          "active",
          "acknowledged",
          "resolved"
        ),
        allowNull: false,
        defaultValue: "active"
      },

      message: {
        type: Sequelize.STRING(255),
        allowNull: false
      },

      triggered_at: {
        type: Sequelize.DATE,
        allowNull: false
      },

      acknowledged_at: {
        type: Sequelize.DATE,
        allowNull: true
      },

      resolved_at: {
        type: Sequelize.DATE,
        allowNull: true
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

    await queryInterface.addIndex("alerts", ["silo_id"], {
      name: "alerts_silo_id_idx"
    });

    await queryInterface.addIndex("alerts", ["status"], {
      name: "alerts_status_idx"
    });

    await queryInterface.addIndex(
      "alerts",
      ["alert_rule_id", "status"],
      {
        name: "alerts_rule_status_idx"
      }
    );
  },

  async down(queryInterface) {
    await queryInterface.removeIndex(
      "alerts",
      "alerts_rule_status_idx"
    );

    await queryInterface.removeIndex(
      "alerts",
      "alerts_status_idx"
    );

    await queryInterface.removeIndex(
      "alerts",
      "alerts_silo_id_idx"
    );

    await queryInterface.dropTable("alerts");

    await queryInterface.sequelize.query(
      'DROP TYPE IF EXISTS "enum_alerts_metric";'
    );

    await queryInterface.sequelize.query(
      'DROP TYPE IF EXISTS "enum_alerts_severity";'
    );

    await queryInterface.sequelize.query(
      'DROP TYPE IF EXISTS "enum_alerts_status";'
    );
  }
};