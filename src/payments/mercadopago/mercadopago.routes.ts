import { Router } from 'express';
import { MercadoPagoController } from './mercadopago.controller.js';
import { PedidoPagoService } from '../../services/pedidoPago.service.js';
import { MercadoPagoService } from './mercadopago.service.js';

export const mercadoPagoRouter = Router();

const mercadoPagoService = new MercadoPagoService();
const pedidoService = new PedidoPagoService(mercadoPagoService);
const mercadoPagoController = new MercadoPagoController(pedidoService);

mercadoPagoRouter.post(
  '/webhook',
  mercadoPagoController.webhook.bind(mercadoPagoController)
);

mercadoPagoRouter.get(
  '/success',
  mercadoPagoController.success.bind(mercadoPagoController)
);

mercadoPagoRouter.get(
  '/failure',
  mercadoPagoController.failure.bind(mercadoPagoController)
);

mercadoPagoRouter.get(
  '/pending',
  mercadoPagoController.pending.bind(mercadoPagoController)
);
