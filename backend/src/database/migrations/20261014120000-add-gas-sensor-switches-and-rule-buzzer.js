"use strict";

// Habilita ou desabilita os sensores MQ-7 (CO) e MQ-2 (fumaça) por silo e
// permite escolher, por regra, se o buzzer apita quando ela dispara.
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("silos", "co_enabled", {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: false
    });
    await queryInterface.addColumn("silos", "smoke_enabled", {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: false
    });
    await queryInterface.addColumn("alert_rules", "buzzer", {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: false
    });
    // Comportamento anterior: só as regras críticas faziam o buzzer apitar.
    await queryInterface.sequelize.query(
      "UPDATE alert_rules SET buzzer = TRUE WHERE severity = 'critical'"
    );
    // Silos que já tinham regras de CO ou fumaça continuam com o sensor ligado.
    await queryInterface.sequelize.query(
      "UPDATE silos SET co_enabled = TRUE WHERE id IN (SELECT silo_id FROM alert_rules WHERE metric = 'co')"
    );
    await queryInterface.sequelize.query(
      "UPDATE silos SET smoke_enabled = TRUE WHERE id IN (SELECT silo_id FROM alert_rules WHERE metric = 'smoke')"
    );
  },

  async down(queryInterface) {
    await queryInterface.removeColumn("alert_rules", "buzzer");
    await queryInterface.removeColumn("silos", "smoke_enabled");
    await queryInterface.removeColumn("silos", "co_enabled");
  }
};
