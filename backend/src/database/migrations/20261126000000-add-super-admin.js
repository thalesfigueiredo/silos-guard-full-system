"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    // Só acrescenta colunas com padrão "false": nenhum dado existente é alterado.
    await queryInterface.addColumn("users", "is_super_admin", {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: false
    });

    // Quando verdadeiro, o painel pede a troca de senha no próximo login
    // (usado na conta criada pelo .env e nas senhas provisórias).
    await queryInterface.addColumn("users", "must_change_password", {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: false
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn("users", "must_change_password");
    await queryInterface.removeColumn("users", "is_super_admin");
  }
};
