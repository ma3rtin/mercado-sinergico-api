import cron from 'node-cron';
import { prisma } from '../prisma/client.js';
import { PaquetePublicadoService } from '../services/paquetePublicado.service.js';
import { ESTADO_PAQUETE } from '../constants/estado-paquete.js';
import { ESTADO_PEDIDO } from '../constants/estado-pedido.js';

export const ARGENTINA_TIMEZONE = 'America/Argentina/Buenos_Aires';

const service = new PaquetePublicadoService();

/**
 * Inicializa todas las tareas programadas de la aplicación.
 * Llamar una sola vez al arrancar el servidor.
 */
export function iniciarTareasProgramadas(): void {
  // Todos los días a las 00:05 hora Argentina revisa paquetes cuya fecha_fin venció
  cron.schedule(
    '5 0 * * *',
    async () => {
      await procesarPaquetesVencidos();
    },
    {
      timezone: ARGENTINA_TIMEZONE,
      noOverlap: true,
    }
  );

  console.log(`[Cron] Tareas programadas iniciadas (${ARGENTINA_TIMEZONE}).`);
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
  console.log('[Cron] Verificando paquetes con fecha_fin vencida...');
  const ahora = new Date();
  const estadosActivosPedido: number[] = [
    ESTADO_PEDIDO.PAGADO,
    ESTADO_PEDIDO.RESERVADO,
    ESTADO_PEDIDO.EN_PREPARACION,
    ESTADO_PEDIDO.EN_CAMINO,
    ESTADO_PEDIDO.RECIBIDO,
  ];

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
            estadoId: { in: estadosActivosPedido },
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

    console.log(`[Cron] ${paquetesVencidos.length} paquete/s vencido/s a procesar.`);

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
          console.log(`[Cron] Paquete ${paquete.id_paquete_publicado} → Completo.`);
        } catch (err) {
          console.error(`[Cron] Error al marcar completo paquete ${paquete.id_paquete_publicado}:`, err);
        }
      } else {
        try {
          await paqueteService.cancelarYReembolsar(paquete.id_paquete_publicado);
          console.log(`[Cron] Paquete ${paquete.id_paquete_publicado} → Cancelado.`);
        } catch (err) {
          console.error(`[Cron] Error al cancelar paquete ${paquete.id_paquete_publicado}:`, err);
        }
      }
    }
  } catch (err) {
    console.error('[Cron] Error al consultar paquetes vencidos:', err);
  }
}
