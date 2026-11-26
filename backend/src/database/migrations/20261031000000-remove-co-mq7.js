"use strict";

// Remove o sensor de monóxido de carbono (MQ-7): coluna das leituras, chave de habilitar
// do silo e o valor "co" dos ENUMs de métrica. Regras de CO e os alertas delas saem juntos.
const ENUMS = [
  { type: "enum_alert_rules_metric", table: "alert_rules", column: "metric" },
  { type: "enum_alerts_metric", table: "alerts", column: "metric" }
];
const COM_CO = ["temperature", "humidity", "luminosity", "level", "co", "smoke"];
const SEM_CO = ["temperature", "humidity", "luminosity", "level", "smoke"];

const lista = (valores) => valores.map((v) => `'${v}'`).join(", ");

async function recriarEnum(queryInterface, { type, table, column }, valores) {
  const sql = (q) => queryInterface.sequelize.query(q);
  await sql(`ALTER TYPE "${type}" RENAME TO "${type}_old";`);
  await sql(`CREATE TYPE "${type}" AS ENUM (${lista(valores)});`);
  await sql(
    `ALTER TABLE ${table} ALTER COLUMN ${column} TYPE "${type}" USING ${column}::text::"${type}";`
  );
  await sql(`DROP TYPE "${type}_old";`);
}

module.exports = {
  async up(queryInterface) {
    const sql = (q) => queryInterface.sequelize.query(q);

    // Alertas de regras de CO (ON DELETE CASCADE também cobriria, mas fica explícito).
    await sql("DELETE FROM alerts WHERE metric::text = 'co';");
    await sql("DELETE FROM alert_rules WHERE metric::text = 'co';");

    await queryInterface.removeColumn("sensor_readings", "co");
    await queryInterface.removeColumn("silos", "co_enabled");

    for (const e of ENUMS) {
      await recriarEnum(queryInterface, e, SEM_CO);
    }
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.addColumn("sensor_readings", "co", {
      type: Sequelize.INTEGER,
      allowNull: true
    });
    await queryInterface.addColumn("silos", "co_enabled", {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: false
    });
    for (const e of ENUMS) {
      await recriarEnum(queryInterface, e, COM_CO);
    }
  }
};
