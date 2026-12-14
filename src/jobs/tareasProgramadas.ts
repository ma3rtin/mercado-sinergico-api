import cron, { ScheduledTask } from 'node-cron';
import { prisma } from '../prisma/client.js';
import { PaquetePublicadoService } from '../services/paquetePublicado.service.js';
import { ESTADO_PAQUETE } from '../constants/estado-paquete.js';
import { ESTADOS_PEDIDO_ACTIVOS } from '../constants/estado-pedido.js';
import { logger } from '../utils/logger.js';

export const ARGENTINA_TIMEZONE = 'America/Argentina/Buenos_Aires';

const service = new PaquetePublicadoService();
let tareaActiva: ScheduledTask | null = null;
let ejecucionEnCurso: Promise<void> | null = null;

/**
 * Inicializa todas las tareas programadas de la aplicación.
 * Llamar una sola vez al arrancar el servidor.
 */
export function iniciarTareasProgramadas(): void {
  // Todos los días a las 00:05 hora Argentina revisa paquetes cuya fecha_fin venció
  tareaActiva = cron.schedule(
    '5 0 * * *',
    async () => {
      const promesa = procesarPaquetesVencidos();
      ejecucionEnCurso = promesa;
      try {
        await promesa;
      } finally {
        if (ejecucionEnCurso === promesa) {
          ejecucionEnCurso = null;
        }
      }
    },
    {
      timezone: ARGENTINA_TIMEZONE,
      noOverlap: true,
    }
  );

  logger.info('cron.iniciado', { timezone: ARGENTINA_TIMEZONE });
}

/**
 * Detiene la programación de nuevas corridas y espera a que termine
 * cualquier corrida en curso antes de salir (apagado ordenado).
 */
export async function detenerTareasProgramadas(): Promise<void> {
  if (tareaActiva) {
    tareaActiva.stop();
    tareaActiva = null;
  }

  if (ejecucionEnCurso) {
    logger.info('cron.esperando_corrida_en_curso');
    await ejecucionEnCurso;
  }
}

/**
 * Recorre todos los paquetes Activos con fecha_fin <= ahora y los procesa:
 * - Si cant_productos es null (sin cupo objetivo mínimo):
 *   - Con pedidos activos (reservados > 0) → marcarCompleto
 *   - Sin pedidos activos → cancelarYReembolsar (cierre limpio sin reembolsos falsos)
 * - Si cant_productos > 0:
 *   - Si alcanzaron o superaron la capacidad → marcarCompleto
 *   - Si no la alcanzaron → cancelarYReembolsar
 */
export async function procesarPaquetesVencidos(
  paqueteService: Pick<PaquetePublicadoService, 'marcarCompleto' | 'cancelarYReembolsar'> = service
): Promise<void> {
  logger.info('cron.paquetes_vencidos.inicio');
  const ahora = new Date();

  try {
    const paquetesVencidos = await prisma.paquetePublicado.findMany({
      where: {
        estadoId: ESTADO_PAQUETE.ACTIVO,
        fecha_fin: { lte: ahora },
      },
      select: {
        id_paquete_publicado: true,
        cant_productos: true,
        cant_productos_reservados: true,
        pedidos: {
          where: {
            estadoId: { in: ESTADOS_PEDIDO_ACTIVOS },
          },
          select: {
            id_pedido: true,
            detalles: {
              select: {
                cantidad: true,
              },
            },
          },
        },
      },
    });

    logger.info('cron.paquetes_vencidos.encontrados', { cantidad: paquetesVencidos.length });

    for (const paquete of paquetesVencidos) {
      const tienePedidosIncluidos = Array.isArray(paquete.pedidos);
      const reservadosPorPedidos = tienePedidosIncluidos
        ? paquete.pedidos.reduce(
            (total, ped) =>
              total +
              (ped.detalles || []).reduce((sum, det) => sum + Math.max(0, det.cantidad || 0), 0),
            0
          )
        : 0;

      const reservados = tienePedidosIncluidos
        ? reservadosPorPedidos
        : Math.max(0, paquete.cant_productos_reservados || 0);

      const tienePedidosActivos = tienePedidosIncluidos
        ? paquete.pedidos.length > 0
        : reservados > 0;

      const sinCupoMinimo =
        paquete.cant_productos === null ||
        paquete.cant_productos === undefined ||
        paquete.cant_productos <= 0;

      const debeCompletarse = sinCupoMinimo
        ? reservados > 0 || tienePedidosActivos
        : reservados >= paquete.cant_productos!;

      if (debeCompletarse) {
        try {
          await paqueteService.marcarCompleto(paquete.id_paquete_publicado);
          logger.info('cron.paquete_completado', { paqueteId: paquete.id_paquete_publicado });
        } catch (err) {
          logger.error('cron.paquete_completar_error', {
            paqueteId: paquete.id_paquete_publicado,
            error: err,
          });
        }
      } else {
        try {
          await paqueteService.cancelarYReembolsar(paquete.id_paquete_publicado);
          logger.info('cron.paquete_cancelado', { paqueteId: paquete.id_paquete_publicado });
        } catch (err) {
          logger.error('cron.paquete_cancelar_error', {
            paqueteId: paquete.id_paquete_publicado,
            error: err,
          });
        }
      }
    }
  } catch (err) {
    logger.error('cron.paquetes_vencidos.error', { error: err });
  }
}
