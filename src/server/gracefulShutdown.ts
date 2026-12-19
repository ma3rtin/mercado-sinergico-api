import { logger } from '../utils/logger.js';
import { alertaService, AlertaService } from '../services/alerta.service.js';

export interface GracefulShutdownDeps {
  marcarApagando: () => void;
  cerrarServidorHttp: () => Promise<void>;
  detenerTareas: () => Promise<void>;
  desconectarDb: () => Promise<void>;
  alerta?: Pick<AlertaService, 'alertarCaidaServicio'>;
  timeoutMs?: number;
  salir?: (code: number) => void;
}

export function crearControladorApagado(deps: GracefulShutdownDeps) {
  let enCurso = false;
  const timeoutMs = deps.timeoutMs ?? (Number(process.env.SHUTDOWN_TIMEOUT_MS) || 25_000);
  const salir = deps.salir ?? ((code: number) => process.exit(code));

  async function apagar(signal: string, exitCodeInicial = 0): Promise<void> {
    if (enCurso) {
      logger.warn('shutdown.duplicado_ignorado', { signal });
      return;
    }
    enCurso = true;

    logger.info('shutdown.iniciado', { signal, timeoutMs });
    deps.marcarApagando();

    const forceTimer = setTimeout(() => {
      logger.error('shutdown.timeout_forzado', { signal, timeoutMs });
      salir(1);
    }, timeoutMs);
    forceTimer.unref?.();

    let exitCode = exitCodeInicial;
    try {
      await deps.cerrarServidorHttp();
      logger.info('shutdown.http_cerrado', { signal });

      await deps.detenerTareas();
      logger.info('shutdown.cron_detenido', { signal });

      await deps.desconectarDb();
      logger.info('shutdown.db_desconectada', { signal });
    } catch (error) {
      exitCode = 1;
      logger.error('shutdown.error', { signal, error });
    } finally {
      clearTimeout(forceTimer);
    }

    logger.info('shutdown.completado', { signal, exitCode });
    salir(exitCode);
  }

  function registrarManejadores(): void {
    const alerta = deps.alerta ?? alertaService;

    process.on('SIGTERM', () => {
      void apagar('SIGTERM');
    });

    process.on('SIGINT', () => {
      void apagar('SIGINT');
    });

    process.on('unhandledRejection', (reason) => {
      logger.error('process.unhandled_rejection', { error: reason });
      void alerta.alertarCaidaServicio({
        motivo: 'unhandled_rejection',
        detalle: reason instanceof Error ? reason.message : 'Promesa rechazada sin capturar',
      });
    });

    process.on('uncaughtException', (error) => {
      logger.error('process.uncaught_exception', { error });
      void alerta
        .alertarCaidaServicio({
          motivo: 'uncaught_exception',
          detalle: error.message,
        })
        .finally(() => {
          void apagar('uncaughtException', 1);
        });
    });
  }

  return { apagar, registrarManejadores };
}
