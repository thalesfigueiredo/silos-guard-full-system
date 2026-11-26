"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("companies", {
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

      document: {
        type: Sequelize.STRING(30),
        allowNull: true,
        unique: true
      },

      email: {
        type: Sequelize.STRING(150),
        allowNull: true
      },

      phone: {
        type: Sequelize.STRING(30),
        allowNull: true
      },

      status: {
        type: Sequelize.ENUM("active", "inactive"),
        allowNull: false,
        defaultValue: "active"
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
  },

  async down(queryInterface) {
    await queryInterface.dropTable("companies");

    await queryInterface.sequelize.query(
      'DROP TYPE IF EXISTS "enum_companies_status";'
    );
  }
};