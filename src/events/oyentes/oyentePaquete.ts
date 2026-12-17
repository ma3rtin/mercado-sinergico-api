import { despachadorEventosApp, DespachadorEventos } from '../despachadorEventos.js';
import { prisma } from '../../prisma/client.js';
import { EmailService } from '../../services/email.service.js';
import { logger } from '../../utils/logger.js';

const emailService = new EmailService();

import { ESTADO_PEDIDO } from '../../constants/estado-pedido.js';
import { ESTADO_PAQUETE } from '../../constants/estado-paquete.js';

// ─── PAQUETE_COMPLETO ─────────────────────────────────────────────────────────
// Triggered by: pago aprobado que llena la capacidad del paquete.
// Acción: cambiar estado a Completo, notificar compradores y admins.
export async function manejarPaqueteCompleto(paqueteId: number): Promise<void> {
    try {
        logger.info('evento.paquete_completo.inicio', { paqueteId });

        const paquete = await prisma.paquetePublicado.findUnique({
            where: { id_paquete_publicado: paqueteId },
            include: { paqueteBase: true },
        });
        if (!paquete) {
            logger.error('evento.paquete_completo.no_encontrado', { paqueteId });
            return;
        }

        // Marcar paquete como Completo
        await prisma.paquetePublicado.update({
            where: { id_paquete_publicado: paqueteId },
            data: { estadoId: ESTADO_PAQUETE.COMPLETO },
        });

        // Compradores con pedido Pagado o Reservado
        const pedidosActivos = await prisma.pedido.findMany({
            where: {
                paquetePublicadoId: paqueteId,
                estadoId: { in: [ESTADO_PEDIDO.PAGADO, ESTADO_PEDIDO.RESERVADO] },
            },
            include: { usuario: true },
        });
        const correosCompradores = [...new Set(pedidosActivos.map(p => p.usuario.email))];
        const pedidoIds = [
            ...new Set(
                pedidosActivos
                    .map(p => p.id_pedido)
                    .filter((pid): pid is number => typeof pid === 'number')
            ),
        ];

        if (correosCompradores.length > 0) {
            const enviado = await emailService.enviarEmail({
                para: correosCompradores,
                asunto: `¡Grupo completo! - ${paquete.paqueteBase.nombre}`,
                template: 'comprador-paquete-completo',
                context: {
                    nombrePaquete: paquete.paqueteBase.nombre,
                    esEnergico: paquete.tipo === 'ENERGICO',
                },
                ...(pedidoIds.length > 0 ? { pedidoIds } : {}),
            });
            if (enviado) {
                logger.info('evento.paquete_completo.email_enviado', {
                    paqueteId,
                    cantidadCompradores: correosCompradores.length,
                    pedidoIds,
                });
            } else {
                logger.error('evento.paquete_completo.email_fallido', {
                    paqueteId,
                    pedidoIds,
                });
            }
        }

        // Notificar admins
        const admins = await prisma.usuario.findMany({ where: { rol: { nombre: 'Administrador' } } });
        const correosAdmins = admins.map((a: { email: string }) => a.email);
        if (correosAdmins.length > 0) {
            const enviadoAdmin = await emailService.enviarEmail({
                para: correosAdmins,
                asunto: `Acción requerida: Paquete completo - ${paquete.paqueteBase.nombre}`,
                template: 'admin-paquete-completo',
                context: { nombrePaquete: paquete.paqueteBase.nombre, paqueteId },
            });
            if (enviadoAdmin) {
                logger.info('evento.paquete_completo.alerta_admin_enviada', {
                    paqueteId,
                    cantidadAdmins: correosAdmins.length,
                });
            } else {
                logger.error('evento.paquete_completo.alerta_admin_fallida', { paqueteId });
            }
        }
    } catch (error) {
        logger.error('evento.paquete_completo.error', { paqueteId, error });
    }
}

despachadorEventosApp.on(DespachadorEventos.PAQUETE_COMPLETO, manejarPaqueteCompleto);

// ─── PAQUETE_ENTREGADO ────────────────────────────────────────────────────────
// Triggered by: admin marca el paquete como Entregado.
// Acción: solo logging (los pedidos ya se actualizaron en el servicio).
despachadorEventosApp.on(DespachadorEventos.PAQUETE_ENTREGADO, async (paqueteId: number) => {
    try {
        const pedidosRecibidos = await prisma.pedido.findMany({
            where: { paquetePublicadoId: paqueteId, estadoId: ESTADO_PEDIDO.RECIBIDO },
            select: { id_pedido: true },
        });
        logger.info('evento.paquete_entregado', {
            paqueteId,
            pedidosRecibidos: pedidosRecibidos.length,
        });
    } catch (error) {
        logger.error('evento.paquete_entregado.error', { paqueteId, error });
    }
});

// ─── PAQUETE_CANCELADO ────────────────────────────────────────────────────────
// Triggered by: admin cancela o cron de fecha_fin.
// Acción: solo logging (reembolsos y notificaciones se hacen en cancelarYReembolsar).
despachadorEventosApp.on(DespachadorEventos.PAQUETE_CANCELADO, async (paqueteId: number) => {
    logger.info('evento.paquete_cancelado', { paqueteId });
});

// ─── PEDIDOS_EN_CAMINO ────────────────────────────────────────────────────────
// Triggered by: admin marca pedidos en camino.
// Acción: solo logging (emails se envían en marcarPedidosEnCamino).
despachadorEventosApp.on(DespachadorEventos.PEDIDOS_EN_CAMINO, async (payload: { paqueteId: number; pedidoIds: number[] }) => {
    logger.info('evento.pedidos_en_camino', {
        paqueteId: payload.paqueteId,
        pedidoIds: payload.pedidoIds,
    });
});
