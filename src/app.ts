import 'reflect-metadata';
import { AppRoutes } from './routes/router.js';
import { Server } from './server/server.js';
import { crearControladorApagado } from './server/gracefulShutdown.js';
import { prisma } from './prisma/client.js';

import './events/oyentes/oyentePaquete.js';
import {
  detenerTareasProgramadas,
  iniciarTareasProgramadas,
} from './jobs/tareasProgramadas.js';

(async () => {
  main();
})();

function main() {
  const server = new Server({
    port: Number(process.env.PORT) || 3000,
    routes: AppRoutes.routes,
  });

  server.start();
  iniciarTareasProgramadas();

  const controladorApagado = crearControladorApagado({
    marcarApagando: () => server.marcarApagando(),
    cerrarServidorHttp: () => server.close(),
    detenerTareas: () => detenerTareasProgramadas(),
    desconectarDb: () => prisma.$disconnect(),
  });
  controladorApagado.registrarManejadores();
}
