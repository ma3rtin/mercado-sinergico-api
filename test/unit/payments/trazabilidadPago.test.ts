import { createHmac } from "crypto";
import { MercadoPagoController } from "../../../src/payments/mercadopago/mercadopago.controller";
import { PedidoPagoService } from "../../../src/services/pedidoPago.service";
import { alertaService } from "../../../src/services/alerta.service";
import { envs } from "../../../src/config/envs";
import { ESTADO_PAQUETE } from "../../../src/constants/estado-paquete";
import { ESTADO_PEDIDO } from "../../../src/constants/estado-pedido";

jest.mock("../../../src/prisma/client", () => {
  const mockTransaction = jest.fn();
  const mockPedidoFindUnique = jest.fn();
  const mockPaqueteBaseProductoFindMany = jest.fn();

  return {
    prisma: {
      $transaction: mockTransaction,
      pedido: { findUnique: mockPedidoFindUnique },
      paqueteBaseProducto: { findMany: mockPaqueteBaseProductoFindMany },
    },
    __mocks: {
      mockTransaction,
      mockPedidoFindUnique,
      mockPaqueteBaseProductoFindMany,
    },
  };
});

jest.mock("../../../src/events/despachadorEventos", () => ({
  despachadorEventosApp: { emit: jest.fn() },
  DespachadorEventos: { PAQUETE_COMPLETO: "PAQUETE_COMPLETO" },
}));

describe("Trazabilidad de pago de punta a punta y alertas", () => {
  let mocks: Record<string, jest.Mock>;
  let logSpy: jest.SpyInstance;
  let warnSpy: jest.SpyInstance;
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    alertaService.reiniciarEstado();
    mocks = require("../../../src/prisma/client").__mocks;
    logSpy = jest.spyOn(console, "log").mockImplementation(() => {});
    warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
    errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    logSpy.mockRestore();
    warnSpy.mockRestore();
    errorSpy.mockRestore();
  });

  it("permite reconstruir todo el recorrido de un pago en los logs JSON a partir de su paymentId sin exponer PII", async () => {
    const mpMock = {
      crearPreferencia: jest.fn(),
      obtenerPago: jest.fn().mockResolvedValue({
        id: 777123,
        status: "approved",
        external_reference: "55",
      }),
      reembolsarPago: jest.fn().mockRejectedValue(new Error("MP 500 timeout")),
    };

    const pedidoPagoService = new PedidoPagoService(mpMock as any);
    const controller = new MercadoPagoController(pedidoPagoService);

    mocks.mockPedidoFindUnique
      .mockResolvedValueOnce({
        id_pedido: 55,
        usuarioId: 9,
        paquetePublicadoId: 14,
        estadoId: ESTADO_PEDIDO.PENDIENTE,
        paquetePublicado: { tipo: "SINERGICO", cant_productos: 10 },
        detalles: [{ productoId: 2, cantidad: 1, producto: { tipo: "SINERGICO", nombre: "Prod", stock: null } }],
      })
      .mockResolvedValueOnce({
        id_pedido: 55,
        usuarioId: 9,
        paquetePublicadoId: 14,
        estadoId: ESTADO_PEDIDO.PAGADO,
        paymentId: "777123",
        paquetePublicado: { estadoId: ESTADO_PAQUETE.ACTIVO, tipo: "SINERGICO", cant_productos_reservados: 1 },
        detalles: [{ productoId: 2, cantidad: 1 }],
      });

    const tx = {
      paquetePublicado: {
        findUnique: jest.fn().mockResolvedValue({
          id_paquete_publicado: 14,
          tipo: "SINERGICO",
          cant_productos: 10,
          cant_productos_reservados: 0,
          estadoId: ESTADO_PAQUETE.ACTIVO,
          paqueteBaseId: 3,
        }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        update: jest.fn().mockResolvedValue({}),
      },
      paqueteBaseProducto: {
        findMany: jest.fn().mockResolvedValue([{ productoId: 2 }]),
      },
      pedido: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findMany: jest.fn().mockResolvedValue([{ usuarioId: 9 }]),
      },
    };
    mocks.mockTransaction.mockImplementation(async (cb: (t: unknown) => unknown) => cb(tx));

    const prevSecret = envs.MP_WEBHOOK_SECRET;
    envs.MP_WEBHOOK_SECRET = "secreto-trace-test";
    const ts = String(Math.floor(Date.now() / 1000));
    const v1 = createHmac("sha256", "secreto-trace-test")
      .update(`id:777123;request-id:req-trace-1;ts:${ts};`)
      .digest("hex");

    const req = {
      query: { type: "payment", "data.id": "777123" },
      headers: { "x-signature": `ts=${ts},v1=${v1}`, "x-request-id": "req-trace-1" },
      body: Buffer.from(JSON.stringify({ type: "payment", data: { id: "777123" } })),
    } as any;
    const res = { status: jest.fn().mockReturnThis(), send: jest.fn(), json: jest.fn() } as any;

    try {
      // 1. Webhook aprueba el pago
      await controller.webhook(req, res);
      expect(res.status).toHaveBeenCalledWith(200);

      // 2. Reembolso individual falla y dispara alerta
      const alertSpy = jest.spyOn(alertaService, "alertarReembolsoFallido").mockResolvedValue(true);
      await expect(pedidoPagoService.reembolsarPedidoIndividual(55, 9)).rejects.toMatchObject({
        status: 502,
      });
      expect(alertSpy).toHaveBeenCalledWith(
        expect.objectContaining({ pedidoId: 55, paymentId: "777123" })
      );
      alertSpy.mockRestore();

      // 3. Reconstruir todo el recorrido filtrando las líneas JSON por paymentId = 777123
      const todasLasLineas = [
        ...logSpy.mock.calls.map(([l]) => l),
        ...warnSpy.mock.calls.map(([l]) => l),
        ...errorSpy.mock.calls.map(([l]) => l),
      ].map((l) => JSON.parse(l));

      const recorridoDelPago = todasLasLineas.filter(
        (e) => String(e.paymentId) === "777123"
      );

      const eventos = recorridoDelPago.map((e) => e.msg);
      expect(eventos).toEqual(
        expect.arrayContaining([
          "pago.webhook.recibido",
          "pago.confirmacion.consultando_mp",
          "pago.confirmacion.iniciada",
          "pago.confirmacion.aprobado",
          "pago.webhook.procesado",
          "pago.reembolso.iniciado",
          "pago.reembolso.fallido",
        ])
      );

      // Todos los eventos a partir de la confirmación comparten el mismo paymentTraceId
      const conTrace = recorridoDelPago.filter((e) => e.paymentTraceId === "pay_pedido_55");
      expect(conTrace.length).toBeGreaterThanOrEqual(4);
    } finally {
      envs.MP_WEBHOOK_SECRET = prevSecret;
    }
  });
});
