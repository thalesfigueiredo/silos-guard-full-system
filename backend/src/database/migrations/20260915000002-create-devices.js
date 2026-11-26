"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("devices", {
      id: {
        type: Sequelize.INTEGER,
        autoIncrement: true,
        primaryKey: true,
        allowNull: false
      },

      name: {
        type: Sequelize.STRING(150),
        allowNull: false
      },

      token_hash: {
        type: Sequelize.STRING(255),
        allowNull: false,
        unique: true
      },

      device_key: {
        type: Sequelize.STRING(64),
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
        onDelete: "RESTRICT"
      },

      status: {
        type: Sequelize.ENUM("active", "inactive"),
        allowNull: false,
        defaultValue: "active"
      },

      last_seen_at: {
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

    await queryInterface.addIndex("devices", ["silo_id"], {
      name: "devices_silo_id_idx"
    });

    await queryInterface.addIndex("devices", ["device_key"], {
      name: "devices_device_key_idx",
      unique: true
    });
  },

  async down(queryInterface) {
    await queryInterface.removeIndex(
      "devices",
      "devices_device_key_idx"
    );

    await queryInterface.removeIndex(
      "devices",
      "devices_silo_id_idx"
    );

    await queryInterface.dropTable("devices");

    await queryInterface.sequelize.query(
      'DROP TYPE IF EXISTS "enum_devices_status";'
    );
  }
};