import { prisma } from '../prisma/client.js';
import { CustomError } from '../errors/custom.error.js';
import { MercadoPagoService } from '../payments/mercadopago/mercadopago.service.js';
import { despachadorEventosApp, DespachadorEventos } from '../events/despachadorEventos.js';

import { ESTADO_PEDIDO } from '../constants/estado-pedido.js';
import { ESTADO_PAQUETE } from '../constants/estado-paquete.js';
import {
  construirPaymentTraceId,
  enriquecerContextoLog,
  logger,
} from '../utils/logger.js';
import { alertaService } from './alerta.service.js';
import {
  lanzarErrorPerfilIncompleto,
  verificarPerfilCompleto,
} from '../utils/perfilCompleto.js';

export class PedidoPagoService {
  private prisma = prisma;

  constructor(private readonly mercadoPagoService: MercadoPagoService) { }

  private calcularCuposRestantes(cantProductos: number | null, cantReservados: number) {
    return cantProductos === null ? null : cantProductos - cantReservados;
  }

  private calcularDisponibilidadReal(
    tipoPaquete: string,
    cuposRestantes: number | null,
    stockFisico: number | null,
    productoNombre: string
  ) {
    if (tipoPaquete === 'SINERGICO') {
      return cuposRestantes;
    }

    if (stockFisico === null) {
      throw new CustomError(`Producto ENÉRGICO (${productoNombre}) sin stock físico definido.`, 500);
    }

    return cuposRestantes === null ? stockFisico : Math.min(cuposRestantes, stockFisico);
  }

  private validarDisponibilidad(
    disponibilidadReal: number | null,
    cantidad: number,
    productoNombre: string
  ) {
    if (disponibilidadReal !== null && disponibilidadReal < cantidad) {
      throw new CustomError(
        `No hay suficiente disponibilidad para ${productoNombre}. Disponibilidad real: ${disponibilidadReal}, Solicitado: ${cantidad}.`,
        409
      );
    }
  }

  public async iniciarPago(pedidoId: number, usuarioId: number) {
    const [pedido, perfilCompleto] = await Promise.all([
      this.prisma.pedido.findUnique({
        where: { id_pedido: pedidoId },
        include: {
          detalles: {
            include: {
              producto: {
                select: {
                  nombre: true,
                  tipo: true, // Necesario para validar ENERGICO/SINERGICO
                  stock: true,
                },
              },
              variante: {
                select: {
                  stockFisico: true,
                  activo: true, // Necesario para validar variantes activas
                  opciones: {
                    include: {
                      opcion: {
                        select: {
                          nombre: true,
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          paquetePublicado: {
            select: {
              tipo: true,
              estadoId: true, // Necesario para validar paquete activo
              cant_productos: true,
              cant_productos_reservados: true,
              paqueteBaseId: true,
            },
          },
        },
      }),
      verificarPerfilCompleto(usuarioId),
    ]);

    if (!pedido) {
      throw new CustomError('Pedido no encontrado', 404);
    }

    if (pedido.usuarioId !== usuarioId) {
      throw new CustomError('No autorizado', 403);
    }

    if (!perfilCompleto) {
      lanzarErrorPerfilIncompleto();
    }

    if (pedido.estadoId !== ESTADO_PEDIDO.PENDIENTE) {
      throw new CustomError('El pedido no puede pagarse en su estado actual', 400);
    }

    if (pedido.paquetePublicado.tipo === 'ENERGICO') {
      throw new CustomError(
        'Los paquetes ENÉRGICOS se confirman como reserva con pago contra entrega, sin Mercado Pago.',
        400
      );
    }

    // A. El paquete sigue abierto
    if (pedido.paquetePublicado.estadoId !== ESTADO_PAQUETE.ACTIVO) { // Redundante con la línea de arriba, pero explícito
      throw new CustomError('El paquete ya no está activo para pagos', 400);
    }

    // Validar que todos los productos del pedido sigan perteneciendo al paquete base
    const productosBase = await this.prisma.paqueteBaseProducto.findMany({
      where: { paqueteBaseId: pedido.paquetePublicado.paqueteBaseId },
      select: { productoId: true },
    });
    const productosBaseIds = new Set(productosBase.map((p) => p.productoId));

    for (const detalle of pedido.detalles) {
      if (!productosBaseIds.has(detalle.productoId)) {
        throw new CustomError(
          'El pedido contiene productos que ya no están disponibles en este paquete. Actualizá tu pedido antes de pagar.',
          400
        );
      }
    }

    // Validar cupo global del paquete: total del pedido contra reservas confirmadas
    const totalProductosSolicitados = pedido.detalles.reduce(
      (sum: number, d: { cantidad: number }) => sum + d.cantidad,
      0
    );
    const cuposRestantesPaquete = this.calcularCuposRestantes(
      pedido.paquetePublicado.cant_productos,
      pedido.paquetePublicado.cant_productos_reservados || 0
    );
    if (cuposRestantesPaquete !== null && totalProductosSolicitados > cuposRestantesPaquete) {
      throw new CustomError(
        'Ya no hay cupo suficiente para completar este pedido. Actualizá tu pedido antes de pagar.',
        400
      );
    }

    // Validar disponibilidad por producto/variante
    for (const detalle of pedido.detalles) {
      const productoNombre = detalle.producto.nombre;
      let stockFisicoVariante: number | null = null;

      // D. La cantidad solicitada es válida
      if (detalle.cantidad <= 0) {
        throw new CustomError(`Cantidad solicitada inválida para ${productoNombre}.`, 400);
      }

      // E. La variante pertenece al producto correcto y está activa
      if (detalle.varianteId && detalle.variante) {
        if (!detalle.variante.activo) {
          throw new CustomError(`La variante ${productoNombre} no está activa.`, 400);
        }
        stockFisicoVariante = detalle.variante.stockFisico;
      } else {
        stockFisicoVariante = detalle.producto.stock;
      }
    }

    const paymentTraceId = construirPaymentTraceId(pedidoId);
    enriquecerContextoLog({ pedidoId, paymentTraceId });
    logger.info('pago.preferencia.iniciada', {
      pedidoId,
      paymentTraceId,
      montoTotal: pedido.monto_total,
    });

    const preference = await this.mercadoPagoService.crearPreferencia({
      pedidoId,
      titulo: `Pedido #${pedidoId}`,
      precioTotal: pedido.monto_total,
    });

    logger.info('pago.preferencia.creada', {
      pedidoId,
      paymentTraceId,
      preferenceId: preference?.preferenceId,
    });

    return preference;
  }

  public async confirmarPago(paymentId: number) {
    enriquecerContextoLog({ paymentId });
    logger.info('pago.confirmacion.consultando_mp', { paymentId });

    const pago = await this.mercadoPagoService.obtenerPago(paymentId);
    const pedidoId = Number(pago.external_reference);

    if (!Number.isInteger(pedidoId) || pedidoId <= 0) {
      logger.warn('pago.confirmacion.external_reference_invalido', {
        paymentId,
        mpStatus: pago.status,
      });
      return;
    }

    const paymentTraceId = construirPaymentTraceId(pedidoId);
    enriquecerContextoLog({ pedidoId, paymentTraceId, paymentId });

    const pedido = await this.prisma.pedido.findUnique({
      where: { id_pedido: pedidoId },
      include: {
        paquetePublicado: {
          select: {
            tipo: true,
            cant_productos: true, // Para validación de cupos
          },
        },
        detalles: {
          include: {
            producto: {
              select: {
                tipo: true,
                nombre: true,
                stock: true, // Para productos sin variantes
              },
            },
          },
        },
      },
    });

    if (!pedido) {
      throw new CustomError('Pedido no encontrado', 404);
    }

    logger.info('pago.confirmacion.iniciada', {
      paymentId,
      pedidoId,
      paymentTraceId,
      paqueteId: pedido.paquetePublicadoId,
      mpStatus: pago.status,
      estadoPedidoActual: pedido.estadoId,
    });

    if (pago.status === 'approved') {
      // Guard de idempotencia: MP puede enviar el mismo webhook más de una vezs.
      // Si el pedido ya fue procesado (no está Pendiente), ignorar silenciosamente.
      if (pedido.estadoId !== ESTADO_PEDIDO.PENDIENTE) {
        logger.info('pago.confirmacion.idempotente', {
          paymentId,
          pedidoId,
          paymentTraceId,
          estadoPedidoActual: pedido.estadoId,
        });
        return { pedidoId, status: pago.status };
      }

      const totalProductosSolicitados = pedido.detalles.reduce(
        (sum: number, d: { cantidad: number }) => sum + d.cantidad,
        0
      );

      let emitirEvento = false;

      await this.prisma.$transaction(async (tx) => {
        // Re-fetch paquetePublicado dentro de la transacción para asegurar los datos más recientes
        const paqueteActualizado = await tx.paquetePublicado.findUnique({
          where: { id_paquete_publicado: pedido.paquetePublicadoId },
          select: {
            id_paquete_publicado: true,
            tipo: true,
            cant_productos: true,
            cant_productos_reservados: true,
            estadoId: true,
            paqueteBaseId: true,
          },
        });

        if (!paqueteActualizado) {
          throw new CustomError('Paquete no encontrado durante la confirmación de pago', 404);
        }

        // A. El paquete sigue abierto (doble check)
        if (paqueteActualizado.estadoId !== ESTADO_PAQUETE.ACTIVO) {
          throw new CustomError('El paquete ya no está activo para pagos. El pedido será reembolsado si el pago se procesa.', 400);
        }

        // Validar que todos los productos del pedido sigan perteneciendo al paquete base (defensa de carrera)
        const productosBase = await tx.paqueteBaseProducto.findMany({
          where: { paqueteBaseId: paqueteActualizado.paqueteBaseId },
          select: { productoId: true },
        });
        const productosBaseIds = new Set(productosBase.map((p) => p.productoId));

        for (const detalle of pedido.detalles) {
          if (!productosBaseIds.has(detalle.productoId)) {
            throw new CustomError(
              'El pedido contiene productos que ya no están disponibles en este paquete. Actualizá tu pedido antes de pagar.',
              400
            );
          }
        }

        const cuposDisponibles = this.calcularCuposRestantes(
          paqueteActualizado.cant_productos,
          paqueteActualizado.cant_productos_reservados || 0
        );
        if (cuposDisponibles !== null && totalProductosSolicitados > cuposDisponibles) {
          throw new CustomError(
            `No hay suficientes cupos disponibles en el paquete. Solicitados: ${totalProductosSolicitados}, Disponibles: ${cuposDisponibles}.`,
            409
          );
        }

        const pedidoClaim = await tx.pedido.updateMany({
          where: {
            id_pedido: pedidoId,
            estadoId: ESTADO_PEDIDO.PENDIENTE,
          },
          data: {
            estadoId: ESTADO_PEDIDO.PAGADO,
            paymentId: pago.id?.toString(),
          },
        });

        if (pedidoClaim.count === 0) {
          return;
        }

        const wherePaquete =
          paqueteActualizado.cant_productos === null
            ? { id_paquete_publicado: pedido.paquetePublicadoId }
            : {
                id_paquete_publicado: pedido.paquetePublicadoId,
                cant_productos_reservados: {
                  lte: paqueteActualizado.cant_productos - totalProductosSolicitados,
                },
              };

        // Intento atómico de reservar cupos del paquete
        const updatedPaqueteCount = await tx.paquetePublicado.updateMany({
          where: wherePaquete,
          data: {
            cant_productos_reservados: { increment: totalProductosSolicitados },
          },
        });

        if (updatedPaqueteCount.count === 0) {
          // Esto significa que otra transacción ya tomó los últimos cupos
          throw new CustomError('No hay suficientes cupos disponibles en el paquete. Intenta de nuevo.', 409);
        }

        // C. La variante tiene stock físico suficiente (optimistic locking)
        if (paqueteActualizado.tipo === 'ENERGICO') {
          for (const detalle of pedido.detalles) {
            const productoNombre = detalle.producto.nombre;
            let targetId: number;
            let targetModel: 'producto' | 'variante';

            // D. La cantidad solicitada es válida
            if (detalle.cantidad <= 0) {
              throw new CustomError(`Cantidad solicitada inválida para ${productoNombre}.`, 400);
            }

            if (detalle.varianteId) {
              // Re-fetch variante dentro de la transacción para asegurar los datos más recientes
              const varianteActualizada = await tx.productoVariante.findUnique({
                where: { id: detalle.varianteId },
                select: { id: true, stockFisico: true, activo: true },
              });
              if (!varianteActualizada || !varianteActualizada.activo) {
                throw new CustomError(`La variante ${productoNombre} no existe o no está activa.`, 400);
              }
              if (varianteActualizada.stockFisico === null || varianteActualizada.stockFisico < detalle.cantidad) {
                throw new CustomError(`Stock insuficiente para la variante ${productoNombre}. Stock actual: ${varianteActualizada.stockFisico || 0}, Solicitado: ${detalle.cantidad}.`, 409);
              }
              targetId = detalle.varianteId;
              targetModel = 'variante';
            } else {
              // Re-fetch producto dentro de la transacción para asegurar los datos más recientes
              const productoActualizado = await tx.producto.findUnique({
                where: { id_producto: detalle.productoId },
                select: { id_producto: true, stock: true, tipo: true },
              });
              if (!productoActualizado || productoActualizado.stock === null || productoActualizado.stock < detalle.cantidad) {
                throw new CustomError(`Stock insuficiente para el producto ${productoNombre}. Stock actual: ${productoActualizado?.stock || 0}, Solicitado: ${detalle.cantidad}.`, 409);
              }
              targetId = detalle.productoId;
              targetModel = 'producto';
            }

            // Intento atómico de decrementar stock físico
            let updatedStockCount;
            if (targetModel === 'variante') {
              updatedStockCount = await tx.productoVariante.updateMany({
                where: { id: targetId, stockFisico: { gte: detalle.cantidad } },
                data: { stockFisico: { decrement: detalle.cantidad } },
              });
            } else { // targetModel === 'producto'
              updatedStockCount = await tx.producto.updateMany({
                where: { id_producto: targetId, stock: { gte: detalle.cantidad } },
                data: { stock: { decrement: detalle.cantidad } },
              });
            }

            if (updatedStockCount.count === 0) {
              throw new CustomError(`Stock insuficiente para ${productoNombre}. Intenta de nuevo.`, 409);
            }
          }
        }

        // Recalcular cant_usuarios_registrados con el conteo real post-pago.
        // Se usa SET (no increment) para que sea siempre consistente.
        const estadosActivosParaUsuarios = [
          ESTADO_PEDIDO.PAGADO,
          ESTADO_PEDIDO.RESERVADO,
          ESTADO_PEDIDO.EN_PREPARACION,
          ESTADO_PEDIDO.EN_CAMINO,
          ESTADO_PEDIDO.RECIBIDO,
        ];
        const usuariosActivos = await tx.pedido.findMany({
          where: {
            paquetePublicadoId: pedido.paquetePublicadoId,
            estadoId: { in: estadosActivosParaUsuarios },
          },
          select: { usuarioId: true },
          distinct: ['usuarioId'],
        });
        await tx.paquetePublicado.update({
          where: { id_paquete_publicado: pedido.paquetePublicadoId },
          data: {
            cant_usuarios_registrados: usuariosActivos.length,
          },
        });

        // Verificar si el paquete alcanzó su capacidad → transición automática a Completo
        if (
          paqueteActualizado &&
          paqueteActualizado.estadoId === ESTADO_PAQUETE.ACTIVO &&
          paqueteActualizado.cant_productos !== null &&
          paqueteActualizado.cant_productos_reservados + totalProductosSolicitados >= paqueteActualizado.cant_productos
        ) {
          emitirEvento = true;
        }
      });

      if (emitirEvento) {
        despachadorEventosApp.emit(DespachadorEventos.PAQUETE_COMPLETO, pedido.paquetePublicadoId);
      }

      logger.info('pago.confirmacion.aprobado', {
        paymentId,
        pedidoId,
        paymentTraceId,
        paqueteId: pedido.paquetePublicadoId,
        paqueteCompleto: emitirEvento,
      });
    }

    if (
      pago.status === 'rejected' ||
      pago.status === 'cancelled' ||
      pago.status === 'pending' ||
      pago.status === 'in_process'
    ) {
      // Solo mantenemos Pendiente si el pedido seguía Pendiente; nunca sobrescribimos un pedido ya pagado/cancelado/reembolsado.
      if (pedido.estadoId === ESTADO_PEDIDO.PENDIENTE && typeof this.prisma.pedido.updateMany === 'function') {
        await this.prisma.pedido.updateMany({
          where: { id_pedido: pedidoId, estadoId: ESTADO_PEDIDO.PENDIENTE },
          data: { estadoId: ESTADO_PEDIDO.PENDIENTE },
        });
      }

      logger.info('pago.confirmacion.no_aprobado', {
        paymentId,
        pedidoId,
        paymentTraceId,
        mpStatus: pago.status,
      });
    }

    return { pedidoId, status: pago.status };
  }

  public async confirmarReservaEnergica(pedidoId: number, usuarioId: number) {
    const [pedido, perfilCompleto] = await Promise.all([
      this.prisma.pedido.findUnique({
        where: { id_pedido: pedidoId },
        include: {
          detalles: {
            include: {
              producto: {
                select: {
                  id_producto: true,
                  nombre: true,
                  tipo: true,
                  stock: true,
                },
              },
              variante: {
                select: {
                  id: true,
                  stockFisico: true,
                  activo: true,
                },
              },
            },
          },
          paquetePublicado: {
            select: {
              id_paquete_publicado: true,
              tipo: true,
              estadoId: true,
              cant_productos: true,
              cant_productos_reservados: true,
              paqueteBaseId: true,
            },
          },
        },
      }),
      verificarPerfilCompleto(usuarioId),
    ]);

    if (!pedido) {
      throw new CustomError('Pedido no encontrado', 404);
    }

    if (pedido.usuarioId !== usuarioId) {
      throw new CustomError('No autorizado', 403);
    }

    if (!perfilCompleto) {
      lanzarErrorPerfilIncompleto();
    }

    if (pedido.estadoId !== ESTADO_PEDIDO.PENDIENTE) {
      throw new CustomError('El pedido no puede confirmarse en su estado actual', 400);
    }

    if (pedido.paquetePublicado.tipo !== 'ENERGICO') {
      throw new CustomError('Solo los paquetes ENÉRGICOS pueden confirmarse como reserva sin pago anticipado.', 400);
    }

    if (pedido.paquetePublicado.estadoId !== ESTADO_PAQUETE.ACTIVO) {
      throw new CustomError('El paquete ya no está activo para reservas', 400);
    }

    if (!pedido.detalles || pedido.detalles.length === 0) {
      throw new CustomError('El pedido no contiene productos', 400);
    }

    // Validar productos sigan en el paquete base
    const productosBase = await this.prisma.paqueteBaseProducto.findMany({
      where: { paqueteBaseId: pedido.paquetePublicado.paqueteBaseId },
      select: { productoId: true },
    });
    const productosBaseIds = new Set(productosBase.map((p) => p.productoId));

    for (const detalle of pedido.detalles) {
      if (!productosBaseIds.has(detalle.productoId)) {
        throw new CustomError(
          'El pedido contiene productos que ya no están disponibles en este paquete. Actualizá tu pedido antes de confirmar.',
          400
        );
      }
    }

    const totalProductosSolicitados = pedido.detalles.reduce(
      (sum: number, d) => sum + d.cantidad,
      0
    );

    let emitirEvento = false;

    await this.prisma.$transaction(async (tx) => {
      const paqueteActualizado = await tx.paquetePublicado.findUnique({
        where: { id_paquete_publicado: pedido.paquetePublicadoId },
        select: {
          id_paquete_publicado: true,
          tipo: true,
          cant_productos: true,
          cant_productos_reservados: true,
          estadoId: true,
          paqueteBaseId: true,
        },
      });

      if (!paqueteActualizado) {
        throw new CustomError('Paquete no encontrado durante la confirmación de la reserva', 404);
      }

      if (paqueteActualizado.estadoId !== ESTADO_PAQUETE.ACTIVO) {
        throw new CustomError('El paquete ya no está activo para confirmar reservas', 400);
      }

      const cuposDisponibles = this.calcularCuposRestantes(
        paqueteActualizado.cant_productos,
        paqueteActualizado.cant_productos_reservados || 0
      );
      if (cuposDisponibles !== null && totalProductosSolicitados > cuposDisponibles) {
        throw new CustomError(
          `No hay suficientes cupos disponibles en el paquete. Solicitados: ${totalProductosSolicitados}, Disponibles: ${cuposDisponibles}.`,
          409
        );
      }

      const pedidoClaim = await tx.pedido.updateMany({
        where: {
          id_pedido: pedidoId,
          estadoId: ESTADO_PEDIDO.PENDIENTE,
        },
        data: {
          estadoId: ESTADO_PEDIDO.RESERVADO,
        },
      });

      if (pedidoClaim.count === 0) {
        throw new CustomError('El pedido ya fue procesado o no se encuentra pendiente.', 409);
      }

      const wherePaquete =
        paqueteActualizado.cant_productos === null
          ? { id_paquete_publicado: pedido.paquetePublicadoId }
          : {
              id_paquete_publicado: pedido.paquetePublicadoId,
              cant_productos_reservados: {
                lte: paqueteActualizado.cant_productos - totalProductosSolicitados,
              },
            };

      const updatedPaqueteCount = await tx.paquetePublicado.updateMany({
        where: wherePaquete,
        data: {
          cant_productos_reservados: { increment: totalProductosSolicitados },
        },
      });

      if (updatedPaqueteCount.count === 0) {
        throw new CustomError('No hay suficientes cupos disponibles en el paquete. Intentá de nuevo.', 409);
      }

      for (const detalle of pedido.detalles) {
        const productoNombre = detalle.producto.nombre;

        if (detalle.cantidad <= 0) {
          throw new CustomError(`Cantidad solicitada inválida para ${productoNombre}.`, 400);
        }

        if (detalle.varianteId) {
          const varianteActualizada = await tx.productoVariante.findUnique({
            where: { id: detalle.varianteId },
            select: { id: true, stockFisico: true, activo: true },
          });

          if (!varianteActualizada || !varianteActualizada.activo) {
            throw new CustomError(`La variante ${productoNombre} no existe o no está activa.`, 400);
          }
          if (varianteActualizada.stockFisico === null || varianteActualizada.stockFisico < detalle.cantidad) {
            throw new CustomError(
              `Stock insuficiente para la variante ${productoNombre}. Stock actual: ${varianteActualizada.stockFisico || 0}, Solicitado: ${detalle.cantidad}.`,
              409
            );
          }

          const updatedStockCount = await tx.productoVariante.updateMany({
            where: { id: detalle.varianteId, stockFisico: { gte: detalle.cantidad }, activo: true },
            data: { stockFisico: { decrement: detalle.cantidad } },
          });

          if (updatedStockCount.count === 0) {
            throw new CustomError(`Stock insuficiente para ${productoNombre}. Intentá de nuevo.`, 409);
          }
        } else {
          const productoActualizado = await tx.producto.findUnique({
            where: { id_producto: detalle.productoId },
            select: { id_producto: true, stock: true, tipo: true },
          });

          if (!productoActualizado || productoActualizado.stock === null || productoActualizado.stock < detalle.cantidad) {
            throw new CustomError(
              `Stock insuficiente para el producto ${productoNombre}. Stock actual: ${productoActualizado?.stock || 0}, Solicitado: ${detalle.cantidad}.`,
              409
            );
          }

          const updatedStockCount = await tx.producto.updateMany({
            where: { id_producto: detalle.productoId, stock: { gte: detalle.cantidad } },
            data: { stock: { decrement: detalle.cantidad } },
          });

          if (updatedStockCount.count === 0) {
            throw new CustomError(`Stock insuficiente para ${productoNombre}. Intentá de nuevo.`, 409);
          }
        }
      }

      const estadosActivosParaUsuarios = [
        ESTADO_PEDIDO.PAGADO,
        ESTADO_PEDIDO.RESERVADO,
        ESTADO_PEDIDO.EN_PREPARACION,
        ESTADO_PEDIDO.EN_CAMINO,
        ESTADO_PEDIDO.RECIBIDO,
      ];
      const usuariosActivos = await tx.pedido.findMany({
        where: {
          paquetePublicadoId: pedido.paquetePublicadoId,
          estadoId: { in: estadosActivosParaUsuarios },
        },
        select: { usuarioId: true },
        distinct: ['usuarioId'],
      });

      await tx.paquetePublicado.update({
        where: { id_paquete_publicado: pedido.paquetePublicadoId },
        data: {
          cant_usuarios_registrados: usuariosActivos.length,
        },
      });

      if (
        paqueteActualizado.estadoId === ESTADO_PAQUETE.ACTIVO &&
        paqueteActualizado.cant_productos !== null &&
        paqueteActualizado.cant_productos_reservados + totalProductosSolicitados >= paqueteActualizado.cant_productos
      ) {
        emitirEvento = true;
      }
    });

    const paymentTraceId = construirPaymentTraceId(pedidoId);
    enriquecerContextoLog({ pedidoId, paymentTraceId });

    if (emitirEvento) {
      despachadorEventosApp.emit(DespachadorEventos.PAQUETE_COMPLETO, pedido.paquetePublicadoId);
    }

    logger.info('reserva.confirmada', {
      pedidoId,
      paymentTraceId,
      paqueteId: pedido.paquetePublicadoId,
      paqueteCompleto: emitirEvento,
    });

    return {
      ok: true,
      pedidoId,
      estado: 'RESERVADO',
      mensaje: 'Reserva confirmada. Pagás al recibirla.',
    };
  }

  /**
   * Reembolsa todos los pedidos de un paquete y lo marca como Cancelado.
   * - Para paquetes SINÉRGICOS: reembolsa vía MP a los pedidos Pagados y los pasa a Reembolsado.
   * - Para paquetes ENÉRGICOS: NO llama a MP; restaura el stock físico una única vez y pasa pedidos a Cancelado.
   */
  public async cancelarPaqueteYReembolsar(paqueteId: number) {
    const paquete = await this.prisma.paquetePublicado.findUnique({
      where: { id_paquete_publicado: paqueteId },
      include: {
        pedidos: {
          where: {
            estadoId: {
              in: [
                ESTADO_PEDIDO.PAGADO,
                ESTADO_PEDIDO.PENDIENTE,
                ESTADO_PEDIDO.RESERVADO,
                ESTADO_PEDIDO.EN_PREPARACION,
                ESTADO_PEDIDO.EN_CAMINO,
              ],
            },
          },
          include: {
            detalles: true,
          },
        },
      },
    });

    if (!paquete) throw new CustomError('Paquete no encontrado', 404);

    if (paquete.estadoId === ESTADO_PAQUETE.CANCELADO) {
      return { message: 'El paquete ya se encuentra cancelado', paqueteId };
    }

    if (paquete.estadoId === ESTADO_PAQUETE.ENTREGADO) {
      throw new CustomError('No se puede cancelar un paquete ya entregado', 400);
    }

    if (paquete.tipo === 'SINERGICO') {
      const estadosReembolsables: number[] = [
        ESTADO_PEDIDO.PAGADO,
        ESTADO_PEDIDO.EN_PREPARACION,
        ESTADO_PEDIDO.EN_CAMINO,
      ];

      const pedidosConPago = paquete.pedidos.filter((p) =>
        estadosReembolsables.includes(p.estadoId)
      );
      const pedidosSinPago = paquete.pedidos.filter(
        (p) => !estadosReembolsables.includes(p.estadoId)
      );

      const pedidosReembolsados: typeof pedidosConPago = [];
      const erroresReembolso: Array<{ pedidoId: number; motivo: string }> = [];

      for (const pedido of pedidosConPago) {
        const paymentTraceId = construirPaymentTraceId(pedido.id_pedido);

        if (!pedido.paymentId) {
          const motivo = 'Pedido pagado sin paymentId asociado';
          logger.error('pago.reembolso.fallido', {
            paqueteId,
            pedidoId: pedido.id_pedido,
            paymentTraceId,
            motivo,
          });
          await alertaService.alertarReembolsoFallido({
            pedidoId: pedido.id_pedido,
            paymentId: null,
            paqueteId,
            motivo,
          });
          erroresReembolso.push({ pedidoId: pedido.id_pedido, motivo });
          continue;
        }

        try {
          logger.info('pago.reembolso.iniciado', {
            paqueteId,
            pedidoId: pedido.id_pedido,
            paymentId: pedido.paymentId,
            paymentTraceId,
          });
          const refundResult = await this.mercadoPagoService.reembolsarPago(Number(pedido.paymentId));
          const refundStatus =
            refundResult && typeof refundResult === 'object' && 'status' in refundResult
              ? String((refundResult as { status?: unknown }).status ?? '').toLowerCase()
              : '';

          if (refundStatus === 'rejected' || refundStatus === 'cancelled') {
            throw new Error(`Mercado Pago devolvió estado de reembolso "${refundStatus}"`);
          }

          logger.info('pago.reembolso.completado', {
            paqueteId,
            pedidoId: pedido.id_pedido,
            paymentId: pedido.paymentId,
            paymentTraceId,
            refundStatus: refundStatus || 'approved',
          });
          pedidosReembolsados.push(pedido);
        } catch (error) {
          const motivo = error instanceof Error ? error.message : 'Error desconocido en Mercado Pago';
          logger.error('pago.reembolso.fallido', {
            paqueteId,
            pedidoId: pedido.id_pedido,
            paymentId: pedido.paymentId,
            paymentTraceId,
            error,
          });
          await alertaService.alertarReembolsoFallido({
            pedidoId: pedido.id_pedido,
            paymentId: pedido.paymentId,
            paqueteId,
            motivo,
          });
          erroresReembolso.push({
            pedidoId: pedido.id_pedido,
            motivo,
          });
        }
      }

      if (erroresReembolso.length > 0) {
        // Persistir únicamente los pedidos cuyo reembolso en MP sí se concretó para evitar doble reembolso al reintentar,
        // sin marcar como REEMBOLSADO los fallidos ni cerrar el paquete como CANCELADO.
        if (pedidosReembolsados.length > 0) {
          await this.prisma.$transaction(async (tx) => {
            for (const pedido of pedidosReembolsados) {
              await tx.pedido.update({
                where: { id_pedido: pedido.id_pedido },
                data: { estadoId: ESTADO_PEDIDO.REEMBOLSADO },
              });
            }

            const productosReembolsados = pedidosReembolsados.reduce(
              (acc, ped) =>
                acc +
                ped.detalles.reduce((sum: number, d: { cantidad: number }) => sum + d.cantidad, 0),
              0
            );
            const nuevasReservas = Math.max(
              0,
              (paquete.cant_productos_reservados || 0) - productosReembolsados
            );

            await tx.paquetePublicado.update({
              where: { id_paquete_publicado: paqueteId },
              data: { cant_productos_reservados: nuevasReservas },
            });
          });
        }

        throw new CustomError(
          `No se pudieron reembolsar ${erroresReembolso.length} pedido(s) en Mercado Pago (pedidos: ${erroresReembolso.map((e) => e.pedidoId).join(', ')})`,
          502
        );
      }

      await this.prisma.$transaction(async (tx) => {
        await tx.paquetePublicado.update({
          where: { id_paquete_publicado: paqueteId },
          data: {
            estadoId: ESTADO_PAQUETE.CANCELADO,
            cant_productos_reservados: 0,
          },
        });

        for (const pedido of pedidosReembolsados) {
          await tx.pedido.update({
            where: { id_pedido: pedido.id_pedido },
            data: { estadoId: ESTADO_PEDIDO.REEMBOLSADO },
          });
        }

        for (const pedido of pedidosSinPago) {
          await tx.pedido.update({
            where: { id_pedido: pedido.id_pedido },
            data: { estadoId: ESTADO_PEDIDO.CANCELADO },
          });
        }
      });

      return { message: 'Paquete cancelado y dinero reembolsado', paqueteId };
    }

    // PAQUETE ENÉRGICO: NO llamar a Mercado Pago; restaurar stock y cancelar pedidos
    await this.prisma.$transaction(async (tx) => {
      await tx.paquetePublicado.update({
        where: { id_paquete_publicado: paqueteId },
        data: {
          estadoId: ESTADO_PAQUETE.CANCELADO,
          cant_productos_reservados: 0,
        },
      });

      const estadosConStockComprometido: number[] = [
        ESTADO_PEDIDO.RESERVADO,
        ESTADO_PEDIDO.EN_PREPARACION,
        ESTADO_PEDIDO.EN_CAMINO,
        ESTADO_PEDIDO.PAGADO,
      ];

      for (const pedido of paquete.pedidos) {
        if (estadosConStockComprometido.includes(pedido.estadoId)) {
          for (const detalle of pedido.detalles) {
            if (detalle.varianteId) {
              await tx.productoVariante.update({
                where: { id: detalle.varianteId },
                data: { stockFisico: { increment: detalle.cantidad } },
              });
            } else {
              await tx.producto.update({
                where: { id_producto: detalle.productoId },
                data: { stock: { increment: detalle.cantidad } },
              });
            }
          }
        }

        await tx.pedido.update({
          where: { id_pedido: pedido.id_pedido },
          data: { estadoId: ESTADO_PEDIDO.CANCELADO },
        });
      }
    });

    return { message: 'Paquete cancelado y stock de reservas restaurado', paqueteId };
  }

  /**
   * Reembolsa o cancela un pedido individual mientras el paquete está Activo.
   * - Para paquetes SINÉRGICOS: reembolsa vía MP si estaba Pagado y pasa a Reembolsado.
   * - Para paquetes ENÉRGICOS: si estaba Reservado, cancela la reserva, devuelve stock y cupos sin MP.
   */
  public async reembolsarPedidoIndividual(pedidoId: number, usuarioId: number) {
    const pedido = await this.prisma.pedido.findUnique({
      where: { id_pedido: pedidoId },
      include: {
        paquetePublicado: {
          select: {
            estadoId: true,
            tipo: true,
            cant_productos_reservados: true,
          },
        },
        detalles: true,
      },
    });

    if (!pedido) throw new CustomError('Pedido no encontrado', 404);
    if (pedido.usuarioId !== usuarioId) throw new CustomError('No autorizado', 403);

    if (pedido.paquetePublicado.estadoId !== ESTADO_PAQUETE.ACTIVO) {
      throw new CustomError('No se puede cancelar o solicitar reembolso: el paquete ya no está activo', 400);
    }

    if (pedido.paquetePublicado.tipo === 'ENERGICO') {
      if (pedido.estadoId !== ESTADO_PEDIDO.RESERVADO) {
        throw new CustomError('Solo se pueden cancelar pedidos en estado Reservado', 400);
      }

      await this.prisma.$transaction(async (tx) => {
        const claim = await tx.pedido.updateMany({
          where: { id_pedido: pedidoId, estadoId: ESTADO_PEDIDO.RESERVADO },
          data: { estadoId: ESTADO_PEDIDO.CANCELADO },
        });

        if (claim.count === 0) {
          throw new CustomError('El pedido ya no se encuentra en estado Reservado', 409);
        }

        let totalProductosPedido = 0;
        for (const detalle of pedido.detalles) {
          totalProductosPedido += detalle.cantidad;
          if (detalle.varianteId) {
            await tx.productoVariante.update({
              where: { id: detalle.varianteId },
              data: { stockFisico: { increment: detalle.cantidad } },
            });
          } else {
            await tx.producto.update({
              where: { id_producto: detalle.productoId },
              data: { stock: { increment: detalle.cantidad } },
            });
          }
        }

        const nuevasReservas = Math.max(
          0,
          (pedido.paquetePublicado.cant_productos_reservados || 0) - totalProductosPedido
        );
        await tx.paquetePublicado.update({
          where: { id_paquete_publicado: pedido.paquetePublicadoId },
          data: { cant_productos_reservados: nuevasReservas },
        });

        const estadosActivosParaUsuarios = [
          ESTADO_PEDIDO.PAGADO,
          ESTADO_PEDIDO.RESERVADO,
          ESTADO_PEDIDO.EN_PREPARACION,
          ESTADO_PEDIDO.EN_CAMINO,
          ESTADO_PEDIDO.RECIBIDO,
        ];
        const usuariosActivos = await tx.pedido.findMany({
          where: {
            paquetePublicadoId: pedido.paquetePublicadoId,
            estadoId: { in: estadosActivosParaUsuarios },
          },
          select: { usuarioId: true },
          distinct: ['usuarioId'],
        });
        await tx.paquetePublicado.update({
          where: { id_paquete_publicado: pedido.paquetePublicadoId },
          data: {
            cant_usuarios_registrados: usuariosActivos.length,
          },
        });
      });

      logger.info('reserva.cancelada', {
        pedidoId,
        paymentTraceId: construirPaymentTraceId(pedidoId),
        paqueteId: pedido.paquetePublicadoId,
      });

      return { message: 'Reserva cancelada correctamente y stock liberado', pedidoId };
    }

    // FLUJO SINÉRGICO
    if (pedido.estadoId !== ESTADO_PEDIDO.PAGADO) {
      throw new CustomError('Solo se pueden reembolsar pedidos en estado Pagado', 400);
    }

    if (!pedido.paymentId) {
      throw new CustomError('El pedido no tiene un pago de Mercado Pago asociado para reembolsar', 400);
    }

    const paymentTraceId = construirPaymentTraceId(pedidoId);
    enriquecerContextoLog({ pedidoId, paymentTraceId, paymentId: pedido.paymentId });

    try {
      logger.info('pago.reembolso.iniciado', {
        pedidoId,
        paymentId: pedido.paymentId,
        paymentTraceId,
        paqueteId: pedido.paquetePublicadoId,
      });
      const refundResult = await this.mercadoPagoService.reembolsarPago(Number(pedido.paymentId));
      const refundStatus =
        refundResult && typeof refundResult === 'object' && 'status' in refundResult
          ? String((refundResult as { status?: unknown }).status ?? '').toLowerCase()
          : '';

      if (refundStatus === 'rejected' || refundStatus === 'cancelled') {
        throw new Error(`Mercado Pago devolvió estado de reembolso "${refundStatus}"`);
      }

      logger.info('pago.reembolso.completado', {
        pedidoId,
        paymentId: pedido.paymentId,
        paymentTraceId,
        paqueteId: pedido.paquetePublicadoId,
        refundStatus: refundStatus || 'approved',
      });
    } catch (error) {
      const motivo = error instanceof Error ? error.message : 'Error desconocido en Mercado Pago';
      logger.error('pago.reembolso.fallido', {
        pedidoId,
        paymentId: pedido.paymentId,
        paymentTraceId,
        paqueteId: pedido.paquetePublicadoId,
        error,
      });
      await alertaService.alertarReembolsoFallido({
        pedidoId,
        paymentId: pedido.paymentId,
        paqueteId: pedido.paquetePublicadoId,
        motivo,
      });
      throw new CustomError('Error al procesar el reembolso con Mercado Pago', 502);
    }

    await this.prisma.$transaction(async (tx) => {
      const claim = await tx.pedido.updateMany({
        where: { id_pedido: pedidoId, estadoId: ESTADO_PEDIDO.PAGADO },
        data: { estadoId: ESTADO_PEDIDO.REEMBOLSADO },
      });
      if (claim.count === 0) {
        throw new CustomError('El pedido ya no está en estado Pagado', 409);
      }

      const totalProductosPedido = pedido.detalles.reduce(
        (sum: number, d: { cantidad: number }) => sum + d.cantidad,
        0
      );

      const nuevasReservas = Math.max(
        0,
        (pedido.paquetePublicado.cant_productos_reservados || 0) - totalProductosPedido
      );
      await tx.paquetePublicado.update({
        where: { id_paquete_publicado: pedido.paquetePublicadoId },
        data: { cant_productos_reservados: nuevasReservas },
      });

      const estadosActivosParaUsuarios = [
        ESTADO_PEDIDO.PAGADO,
        ESTADO_PEDIDO.RESERVADO,
        ESTADO_PEDIDO.EN_PREPARACION,
        ESTADO_PEDIDO.EN_CAMINO,
        ESTADO_PEDIDO.RECIBIDO,
      ];
      const usuariosActivos = await tx.pedido.findMany({
        where: {
          paquetePublicadoId: pedido.paquetePublicadoId,
          estadoId: { in: estadosActivosParaUsuarios },
        },
        select: { usuarioId: true },
        distinct: ['usuarioId'],
      });
      await tx.paquetePublicado.update({
        where: { id_paquete_publicado: pedido.paquetePublicadoId },
        data: {
          cant_usuarios_registrados: usuariosActivos.length,
        },
      });
    });

    return { message: 'Reembolso procesado correctamente', pedidoId };
  }
}
