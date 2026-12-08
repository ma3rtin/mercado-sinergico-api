export const ESTADO_PEDIDO = {
  PENDIENTE: 1,
  PAGADO: 2,
  REEMBOLSADO: 3,
  EN_PREPARACION: 4,
  EN_CAMINO: 5,
  RECIBIDO: 6,
  RESERVADO: 7,
  CANCELADO: 8,
} as const;

export type EstadoPedido = typeof ESTADO_PEDIDO[keyof typeof ESTADO_PEDIDO];

// Pedidos "involucrados" / activos (excluye Pendiente, Reembolsado y Cancelado)
export const ESTADOS_PEDIDO_ACTIVOS: number[] = [
  ESTADO_PEDIDO.PAGADO,
  ESTADO_PEDIDO.RESERVADO,
  ESTADO_PEDIDO.EN_PREPARACION,
  ESTADO_PEDIDO.EN_CAMINO,
  ESTADO_PEDIDO.RECIBIDO,
];
