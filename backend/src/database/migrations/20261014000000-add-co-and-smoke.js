"use strict";

// Adiciona os sensores MQ-7 (monóxido de carbono, "co") e MQ-2 (fumaça, "smoke").
// Os dois guardam a leitura bruta do conversor analógico (0 a 4095), sem calibração em ppm.
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("sensor_readings", "co", {
      type: Sequelize.INTEGER,
      allowNull: true
    });
    await queryInterface.addColumn("sensor_readings", "smoke", {
      type: Sequelize.INTEGER,
      allowNull: true
    });

    // Tanto as regras quanto os alertas guardam a métrica em um ENUM.
    for (const tipo of ["enum_alert_rules_metric", "enum_alerts_metric"]) {
      for (const valor of ["co", "smoke"]) {
        await queryInterface.sequelize.query(
          `ALTER TYPE "${tipo}" ADD VALUE IF NOT EXISTS '${valor}';`
        );
      }
    }
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(
      "DELETE FROM alert_rules WHERE metric::text IN ('co', 'smoke');"
    );
    await queryInterface.removeColumn("sensor_readings", "co");
    await queryInterface.removeColumn("sensor_readings", "smoke");

    // Postgres não remove valor de ENUM: recria os tipos sem 'co' e 'smoke'.
    const recriar = async (tipo, tabela) => {
      await queryInterface.sequelize.query(`ALTER TYPE "${tipo}" RENAME TO "${tipo}_old";`);
      await queryInterface.sequelize.query(
        `CREATE TYPE "${tipo}" AS ENUM ('temperature', 'humidity', 'luminosity', 'level');`
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE ${tabela} ALTER COLUMN metric TYPE "${tipo}" USING metric::text::"${tipo}";`
      );
      await queryInterface.sequelize.query(`DROP TYPE "${tipo}_old";`);
    };
    await recriar("enum_alert_rules_metric", "alert_rules");
    await recriar("enum_alerts_metric", "alerts");
  }
};
