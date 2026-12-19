import { Router } from 'express';
import { PaquetePublicadoService } from '../../services/paquetePublicado.service.js';
import { PaquetePublicadoController } from '../../controllers/paquetePublicado.controller.js';

import { authMiddleware, optionalAuthMiddleware, rolMiddleware } from '../../middlewares/auth.middleware.js';
import { validarDto, validarSinBody } from '../../middlewares/validateDTO.middleware.js';
import { PaquetePublicadoDTO } from '../../dtos/paquete/paquetePublicado.dto.js';
import { PaquetePublicadoUpdateDTO } from '../../dtos/paquete/paquetePublicadoUpdate.dto.js';
import { MarcarPedidosEnCaminoDTO } from '../../dtos/paquete/marcarPedidosEnCamino.dto.js';
import { ArchivarDTO } from '../../dtos/common/archivar.dto.js';
import { procesarSubidaImagen } from '../../middlewares/uploadFiles.middleware.js';

export const paquetePublicadoRouter = Router();

const service = new PaquetePublicadoService();
const controller = new PaquetePublicadoController(service);

const soloAdmin = [authMiddleware, rolMiddleware(['Administrador'])];

// ─── Rutas de consulta administrativas (solo Admin) ────────────────────────────
paquetePublicadoRouter.get('/admin', ...soloAdmin, controller.getAllAdmin.bind(controller));
paquetePublicadoRouter.get('/admin/:id', ...soloAdmin, controller.getByIdAdmin.bind(controller));

// ─── Rutas de consulta (públicas, con auth opcional para admin) ────────────────
paquetePublicadoRouter.get('/', optionalAuthMiddleware, controller.getAll.bind(controller));
paquetePublicadoRouter.get('/por-cerrarse', controller.getPorCerrarse.bind(controller));
paquetePublicadoRouter.get('/relacionados/:id', controller.getRelacionados.bind(controller));
paquetePublicadoRouter.get('/producto/:id', controller.getByProductId.bind(controller));
paquetePublicadoRouter.get('/:id', optionalAuthMiddleware, controller.getById.bind(controller));

// ─── Rutas de mutación (solo Admin) ───────────────────────────────────────────
paquetePublicadoRouter.post('/', ...soloAdmin, procesarSubidaImagen('imagen'), validarDto(PaquetePublicadoDTO), controller.create.bind(controller));
paquetePublicadoRouter.put('/:id', ...soloAdmin, procesarSubidaImagen('imagen'), validarDto(PaquetePublicadoUpdateDTO), controller.update.bind(controller));
paquetePublicadoRouter.delete('/:id', ...soloAdmin, controller.delete.bind(controller));
paquetePublicadoRouter.patch('/:id/archivar', ...soloAdmin, validarDto(ArchivarDTO), controller.archivar.bind(controller));

// ─── Rutas de gestión (admin) ─────────────────────────────────────────────────
paquetePublicadoRouter.post('/:id/duplicar',         ...soloAdmin, validarSinBody(), controller.duplicar.bind(controller));
paquetePublicadoRouter.post('/:id/descartar',        ...soloAdmin, validarSinBody(), controller.descartar.bind(controller));
paquetePublicadoRouter.post('/:id/completar',        ...soloAdmin, validarSinBody(), controller.completar.bind(controller));
paquetePublicadoRouter.post('/:id/confirmar',        ...soloAdmin, validarSinBody(), controller.confirmarCompraFabricante.bind(controller));
paquetePublicadoRouter.post('/:id/entregar',         ...soloAdmin, validarSinBody(), controller.marcarEntregado.bind(controller));
paquetePublicadoRouter.post('/:id/marcar-en-camino', ...soloAdmin, validarDto(MarcarPedidosEnCaminoDTO, { permitirBodyVacio: true }), controller.marcarPedidosEnCamino.bind(controller));
paquetePublicadoRouter.post('/:id/cancelar',         ...soloAdmin, validarSinBody(), controller.cancelar.bind(controller));
paquetePublicadoRouter.post('/:id/notificar',        ...soloAdmin, validarSinBody(), controller.notificar.bind(controller));

paquetePublicadoRouter.get('/:id/exportar-fabrica',   ...soloAdmin, controller.exportarFabrica.bind(controller));
paquetePublicadoRouter.get('/:id/exportar-logistica', ...soloAdmin, controller.exportarLogistica.bind(controller));
