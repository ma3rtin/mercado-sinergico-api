import { Router } from 'express';
import { usuarioRouter } from './modules/usuario.route.js';
import productoRouter from './modules/producto.route.js';
import { paqueteBaseRouter } from './modules/paqueteBase.route.js';
import { zonaRouter } from './modules/zona.route.js';
import { localidadRouter } from './modules/localidad.route.js';
import { paquetePublicadoRouter } from './modules/paquetePublicado.route.js';
import { plantillaRouter } from './modules/plantilla.route.js';
import marcaRouter from './modules/marca.route.js';
import categoriaRouter from './modules/categorias.route.js';
import pedidoRouter from './modules/pedido.route.js';
import { mercadoPagoRouter } from '../payments/mercadopago/mercadopago.routes.js';
import productoExcelRouter from './producto-excel.routes.js';

export interface ModuloRuta {
  prefijo: string;
  router: Router;
}

export const MODULOS_RUTAS: ReadonlyArray<ModuloRuta> = [
  { prefijo: '/api/usuarios', router: usuarioRouter },
  { prefijo: '/api/productos/excel', router: productoExcelRouter }, // ⚠️ debe ir ANTES de /api/productos
  { prefijo: '/api/productos', router: productoRouter },
  { prefijo: '/api/paquetes-base', router: paqueteBaseRouter },
  { prefijo: '/api/paquetes-publicados', router: paquetePublicadoRouter },
  { prefijo: '/api/zonas', router: zonaRouter },
  { prefijo: '/api/localidades', router: localidadRouter },
  { prefijo: '/api/plantillas', router: plantillaRouter },
  { prefijo: '/api/marcas', router: marcaRouter },
  { prefijo: '/api/categorias', router: categoriaRouter },
  { prefijo: '/api/pedidos', router: pedidoRouter },
  { prefijo: '/api/pagos', router: mercadoPagoRouter },
];

export class AppRoutes {
  static get routes(): Router {
    const router = Router();

    for (const { prefijo, router: subRouter } of MODULOS_RUTAS) {
      router.use(prefijo, subRouter);
    }

    return router;
  }
}
