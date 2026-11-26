"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("silos", {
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

      description: {
        type: Sequelize.TEXT,
        allowNull: true
      },

      capacity: {
        type: Sequelize.DECIMAL(12, 2),
        allowNull: false
      },

      unit: {
        type: Sequelize.ENUM("kg", "ton"),
        allowNull: false,
        defaultValue: "ton"
      },

      status: {
        type: Sequelize.ENUM("active", "inactive"),
        allowNull: false,
        defaultValue: "active"
      },

      company_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: "companies",
          key: "id"
        },
        onUpdate: "CASCADE",
        onDelete: "RESTRICT"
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

    await queryInterface.addIndex("silos", ["company_id"], {
      name: "silos_company_id_idx"
    });
  },

  async down(queryInterface) {
    await queryInterface.removeIndex("silos", "silos_company_id_idx");
    await queryInterface.dropTable("silos");

    await queryInterface.sequelize.query(
      'DROP TYPE IF EXISTS "enum_silos_unit";'
    );

    await queryInterface.sequelize.query(
      'DROP TYPE IF EXISTS "enum_silos_status";'
    );
  }
};