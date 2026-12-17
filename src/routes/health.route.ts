import { Router, Request, Response } from 'express';
import { obtenerBuildSha } from '../utils/buildInfo.js';
import { logger } from '../utils/logger.js';
import { alertaService, AlertaService } from '../services/alerta.service.js';

const HEALTH_DB_TIMEOUT_MS = 3_000;
// /health es público y no pasa por el rate limiter: sin este cache, una ráfaga
// de llamadas haría un SELECT 1 por request y podría agotar el pool de conexiones.
const HEALTH_DB_CACHE_MS = 5_000;

export interface HealthRouterDeps {
  verificarDb?: () => Promise<void>;
  estaApagando?: () => boolean;
  alerta?: Pick<AlertaService, 'alertarCaidaServicio'>;
  dbTimeoutMs?: number;
  dbCacheMs?: number;
}

async function verificarDbDefault(): Promise<void> {
  const { prisma } = await import('../prisma/client.js');
  await prisma.$queryRaw`SELECT 1`;
}

async function ejecutarConTimeout(promesa: Promise<void>, timeoutMs: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      promesa,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('DB health check timeout')), timeoutMs);
        timer.unref?.();
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function crearHealthRouter(deps: HealthRouterDeps = {}): Router {
  const router = Router();
  const verificarDb = deps.verificarDb ?? verificarDbDefault;
  const estaApagando = deps.estaApagando ?? (() => false);
  const alerta = deps.alerta ?? alertaService;
  const dbTimeoutMs = deps.dbTimeoutMs ?? HEALTH_DB_TIMEOUT_MS;
  const dbCacheMs = deps.dbCacheMs ?? HEALTH_DB_CACHE_MS;

  // Se comparte la verificación en curso o reciente (exitosa o fallida) entre requests.
  let verificacionReciente: { promesa: Promise<void>; inicio: number } | null = null;
  const verificarDbCompartido = (): Promise<void> => {
    const ahora = Date.now();
    if (verificacionReciente && ahora - verificacionReciente.inicio < dbCacheMs) {
      return verificacionReciente.promesa;
    }
    const promesa = ejecutarConTimeout(verificarDb(), dbTimeoutMs);
    verificacionReciente = { promesa, inicio: ahora };
    return promesa;
  };

  router.get('/', async (_req: Request, res: Response) => {
    const sha = obtenerBuildSha();
    const uptimeSeconds = Math.floor(process.uptime());
    const timestamp = new Date().toISOString();

    if (estaApagando()) {
      return res.status(503).json({
        status: 'shutting_down',
        db: 'skipped',
        sha,
        uptimeSeconds,
        timestamp,
      });
    }

    try {
      await verificarDbCompartido();
      return res.status(200).json({
        status: 'ok',
        db: 'ok',
        sha,
        uptimeSeconds,
        timestamp,
      });
    } catch (error) {
      logger.error('health.db_error', { sha, error });
      void alerta.alertarCaidaServicio({
        motivo: 'health_db_unreachable',
        detalle: error instanceof Error ? error.message : 'Error consultando la base de datos',
      });

      return res.status(503).json({
        status: 'degraded',
        db: 'error',
        sha,
        uptimeSeconds,
        timestamp,
      });
    }
  });

  return router;
}
