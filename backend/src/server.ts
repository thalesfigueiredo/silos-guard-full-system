import "./database/models";

import { app } from "./app";
import { connectDatabase } from "./config/database";
import { env } from "./config/env";
import { startMqtt } from "./integrations/mqtt/mqtt.service";
import { ensureSuperAdmin } from "./modules/admin/super-admin.bootstrap";

async function bootstrap(): Promise<void> {
  try {
    await connectDatabase();

    try {
      await ensureSuperAdmin();
    } catch (error) {
      console.error("[ADMIN] Não foi possível preparar o superadmin (a migration foi aplicada?):", error);
    }

    app.listen(env.port, () => {
      console.log(
        `Silos Guard API executando na porta ${env.port}`
      );
    });

    startMqtt();
  } catch (error) {
    console.error("Erro ao iniciar o backend:", error);
    process.exit(1);
  }
}

bootstrap();