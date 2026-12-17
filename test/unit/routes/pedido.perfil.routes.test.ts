import express from "express";
import request from "supertest";

jest.mock("../../../src/middlewares/auth.middleware", () => ({
  authMiddleware: (req: any, _res: any, next: any) => {
    req.user = { id: 42, email: "comprador@test.com", rol: "Usuario" };
    next();
  },
}));

jest.mock("../../../src/prisma/client", () => {
  const mockUsuarioFindUnique = jest.fn();
  const mockPedidoFindUnique = jest.fn();
  const mockPaquetePublicadoFindUnique = jest.fn();

  return {
    prisma: {
      usuario: { findUnique: mockUsuarioFindUnique },
      pedido: { findUnique: mockPedidoFindUnique },
      paquetePublicado: { findUnique: mockPaquetePublicadoFindUnique },
    },
    __mocks: {
      mockUsuarioFindUnique,
      mockPedidoFindUnique,
      mockPaquetePublicadoFindUnique,
    },
  };
});

import pedidoRouter from "../../../src/routes/modules/pedido.route";
import { errorHandler } from "../../../src/middlewares/errorHandler.middleware";
import { CODIGO_PERFIL_INCOMPLETO } from "../../../src/utils/perfilCompleto";
import { ESTADO_PAQUETE } from "../../../src/constants/estado-paquete";
import { ESTADO_PEDIDO } from "../../../src/constants/estado-pedido";

describe("Rutas /api/pedidos — bloqueo HTTP 422 con código PERFIL_INCOMPLETO", () => {
  const app = express();
  app.use(express.json());
  app.use("/api/pedidos", pedidoRouter);
  app.use(errorHandler);

  let mocks: Record<string, jest.Mock>;

  beforeEach(() => {
    jest.clearAllMocks();
    mocks = require("../../../src/prisma/client").__mocks;
    mocks.mockUsuarioFindUnique.mockResolvedValue({
      telefono: "",
      fecha_nac: null,
      direccion: null,
    });
  });

  it("POST /api/pedidos/:paqueteId devuelve 422 con code PERFIL_INCOMPLETO en llamada directa", async () => {
    const res = await request(app)
      .post("/api/pedidos/10")
      .send({ productoId: 1, cantidad: 1 });

    expect(res.status).toBe(422);
    expect(res.body.code).toBe(CODIGO_PERFIL_INCOMPLETO);
    expect(res.body.message).toContain("perfil");
  });

  it("POST /api/pedidos/:pedidoId/checkout devuelve 422 con code PERFIL_INCOMPLETO en llamada directa", async () => {
    mocks.mockPedidoFindUnique.mockResolvedValue({
      id_pedido: 7,
      usuarioId: 42,
      estadoId: ESTADO_PEDIDO.PENDIENTE,
      monto_total: 1000,
      detalles: [],
      paquetePublicado: {
        tipo: "SINERGICO",
        estadoId: ESTADO_PAQUETE.ACTIVO,
        cant_productos: 10,
        cant_productos_reservados: 0,
        paqueteBaseId: 1,
      },
    });

    const res = await request(app).post("/api/pedidos/7/checkout").send({});

    expect(res.status).toBe(422);
    expect(res.body.code).toBe(CODIGO_PERFIL_INCOMPLETO);
  });

  it("POST /api/pedidos/:pedidoId/confirmar-reserva devuelve 422 con code PERFIL_INCOMPLETO en llamada directa", async () => {
    mocks.mockPedidoFindUnique.mockResolvedValue({
      id_pedido: 8,
      usuarioId: 42,
      paquetePublicadoId: 10,
      estadoId: ESTADO_PEDIDO.PENDIENTE,
      detalles: [],
      paquetePublicado: {
        id_paquete_publicado: 10,
        tipo: "ENERGICO",
        estadoId: ESTADO_PAQUETE.ACTIVO,
        cant_productos: 10,
        cant_productos_reservados: 0,
        paqueteBaseId: 1,
      },
    });

    const res = await request(app).post("/api/pedidos/8/confirmar-reserva").send({});

    expect(res.status).toBe(422);
    expect(res.body.code).toBe(CODIGO_PERFIL_INCOMPLETO);
  });
});
