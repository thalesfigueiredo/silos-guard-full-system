"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("user_companies", {
      id: {
        type: Sequelize.INTEGER,
        autoIncrement: true,
        primaryKey: true,
        allowNull: false
      },

      user_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: "users",
          key: "id"
        },
        onUpdate: "CASCADE",
        onDelete: "CASCADE"
      },

      company_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: "companies",
          key: "id"
        },
        onUpdate: "CASCADE",
        onDelete: "CASCADE"
      },

      profile: {
        type: Sequelize.ENUM("admin", "operator"),
        allowNull: false,
        defaultValue: "operator"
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

    await queryInterface.addConstraint("user_companies", {
      fields: ["user_id", "company_id"],
      type: "unique",
      name: "user_companies_user_id_company_id_unique"
    });

    await queryInterface.addIndex("user_companies", ["user_id"], {
      name: "user_companies_user_id_idx"
    });

    await queryInterface.addIndex("user_companies", ["company_id"], {
      name: "user_companies_company_id_idx"
    });
  },

  async down(queryInterface) {
    await queryInterface.removeIndex(
      "user_companies",
      "user_companies_company_id_idx"
    );

    await queryInterface.removeIndex(
      "user_companies",
      "user_companies_user_id_idx"
    );

    await queryInterface.removeConstraint(
      "user_companies",
      "user_companies_user_id_company_id_unique"
    );

    await queryInterface.dropTable("user_companies");

    await queryInterface.sequelize.query(
      'DROP TYPE IF EXISTS "enum_user_companies_profile";'
    );
  }
};