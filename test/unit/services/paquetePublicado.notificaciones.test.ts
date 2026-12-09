const mockSendMail = jest.fn();

jest.mock("nodemailer", () => ({
  __esModule: true,
  default: {
    createTransport: jest.fn(() => ({
      sendMail: mockSendMail,
    })),
  },
}));

const mockCancelarPaqueteYReembolsar = jest.fn().mockResolvedValue({});
jest.mock("../../../src/services/pedidoPago.service", () => ({
  PedidoPagoService: jest.fn().mockImplementation(() => ({
    cancelarPaqueteYReembolsar: mockCancelarPaqueteYReembolsar,
  })),
}));

jest.mock("../../../src/events/despachadorEventos", () => ({
  despachadorEventosApp: {
    emit: jest.fn(),
    on: jest.fn(),
  },
  DespachadorEventos: {
    PAQUETE_COMPLETO: "PAQUETE_COMPLETO",
    PAQUETE_ENTREGADO: "PAQUETE_ENTREGADO",
    PAQUETE_CANCELADO: "PAQUETE_CANCELADO",
    PEDIDOS_EN_CAMINO: "PEDIDOS_EN_CAMINO",
  },
}));

jest.mock("../../../src/prisma/client", () => {
  const mockPaqueteFindUnique = jest.fn();
  const mockPaqueteUpdate = jest.fn();
  const mockPedidoFindMany = jest.fn();
  const mockPedidoUpdateMany = jest.fn();
  const mockUsuarioFindMany = jest.fn();
  const mockTransaction = jest.fn(async (cb: (tx: any) => any) =>
    cb({
      paquetePublicado: { update: mockPaqueteUpdate },
      pedido: { updateMany: mockPedidoUpdateMany },
    })
  );

  return {
    prisma: {
      paquetePublicado: {
        findUnique: mockPaqueteFindUnique,
        update: mockPaqueteUpdate,
      },
      pedido: {
        findMany: mockPedidoFindMany,
        updateMany: mockPedidoUpdateMany,
      },
      usuario: {
        findMany: mockUsuarioFindMany,
      },
      $transaction: mockTransaction,
    },
    __mocks: {
      mockPaqueteFindUnique,
      mockPaqueteUpdate,
      mockPedidoFindMany,
      mockPedidoUpdateMany,
      mockUsuarioFindMany,
      mockTransaction,
    },
  };
});

import { PaquetePublicadoService } from "../../../src/services/paquetePublicado.service";
import { ESTADO_PAQUETE } from "../../../src/constants/estado-paquete";
import { envs } from "../../../src/config/envs";

describe("PaquetePublicadoService — notificaciones a 3 compradores (BCC y trazabilidad de fallos)", () => {
  let service: PaquetePublicadoService;
  let mocks: Record<string, jest.Mock>;

  const tresPedidos = [
    { id_pedido: 101, usuario: { email: "c1@test.com" } },
    { id_pedido: 102, usuario: { email: "c2@test.com" } },
    { id_pedido: 103, usuario: { email: "c3@test.com" } },
  ];

  const correosEsperados = ["c1@test.com", "c2@test.com", "c3@test.com"];

  beforeEach(() => {
    jest.clearAllMocks();
    mockSendMail.mockResolvedValue({ messageId: "ok" });
    mocks = require("../../../src/prisma/client").__mocks;
    mocks.mockPaqueteUpdate.mockResolvedValue({});
    mocks.mockPedidoUpdateMany.mockResolvedValue({ count: 3 });
    mocks.mockUsuarioFindMany.mockResolvedValue([]);
    service = new PaquetePublicadoService();
  });

  function verificarEnvioBccUnico(callIndex = 0) {
    const payload = mockSendMail.mock.calls[callIndex][0];
    expect(payload.to).toBe(envs.MAILER_EMAIL);
    expect(payload.cc).toBeUndefined();
    expect(payload.bcc).toEqual(correosEsperados);
  }

  describe("marcarCompleto", () => {
    beforeEach(() => {
      mocks.mockPaqueteFindUnique.mockResolvedValue({
        id_paquete_publicado: 10,
        estadoId: ESTADO_PAQUETE.ACTIVO,
        tipo: "SINERGICO",
        paqueteBase: { nombre: "Pack Audio" },
      });
      mocks.mockPedidoFindMany.mockResolvedValue(tresPedidos);
    });

    it("con 3 compradores envía 1 correo con los 3 en bcc y sin exponer direcciones en to/cc", async () => {
      await service.marcarCompleto(10);

      expect(mockSendMail).toHaveBeenCalledTimes(1);
      verificarEnvioBccUnico(0);
    });

    it("registra los IDs de pedido cuando falla el envío", async () => {
      const consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
      mockSendMail.mockRejectedValueOnce(new Error("SMTP down"));

      await service.marcarCompleto(10);

      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining("101, 102, 103")
      );
      consoleErrorSpy.mockRestore();
    });
  });

  describe("confirmarCompraFabricante", () => {
    beforeEach(() => {
      mocks.mockPaqueteFindUnique.mockResolvedValue({
        id_paquete_publicado: 20,
        estadoId: ESTADO_PAQUETE.COMPLETO,
        tipo: "SINERGICO",
        nombre: "Pack Hogar",
        paqueteBase: { nombre: "Pack Hogar Base" },
      });
      mocks.mockPedidoFindMany.mockResolvedValue(tresPedidos);
    });

    it("con 3 compradores envía 1 correo con los 3 en bcc y sin destinatarios visibles múltiples", async () => {
      const res = await service.confirmarCompraFabricante(20);

      expect(res.notificados).toBe(3);
      expect(mockSendMail).toHaveBeenCalledTimes(1);
      verificarEnvioBccUnico(0);
    });

    it("registra los IDs de pedido cuando falla el envío", async () => {
      const consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
      mockSendMail.mockRejectedValueOnce(new Error("SMTP down"));

      await service.confirmarCompraFabricante(20);

      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining("101, 102, 103")
      );
      consoleErrorSpy.mockRestore();
    });
  });

  describe("marcarPedidosEnCamino", () => {
    beforeEach(() => {
      mocks.mockPaqueteFindUnique.mockResolvedValue({
        id_paquete_publicado: 30,
        estadoId: ESTADO_PAQUETE.CONFIRMADO,
        tipo: "ENERGICO",
        nombre: "Pack Enérgico",
        paqueteBase: { nombre: "Pack Enérgico Base" },
      });
      mocks.mockPedidoFindMany.mockResolvedValue(tresPedidos);
    });

    it("con 3 compradores envía 1 correo con los 3 en bcc y sin cc", async () => {
      const res = await service.marcarPedidosEnCamino(30, [101, 102, 103]);

      expect(res.notificados).toBe(3);
      expect(mockSendMail).toHaveBeenCalledTimes(1);
      verificarEnvioBccUnico(0);
    });

    it("registra los IDs de pedido cuando falla el envío", async () => {
      const consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
      mockSendMail.mockRejectedValueOnce(new Error("SMTP down"));

      await service.marcarPedidosEnCamino(30, [101, 102, 103]);

      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining("101, 102, 103")
      );
      consoleErrorSpy.mockRestore();
    });
  });

  describe("cancelarYReembolsar", () => {
    beforeEach(() => {
      mocks.mockPaqueteFindUnique
        .mockResolvedValueOnce({
          id_paquete_publicado: 40,
          estadoId: ESTADO_PAQUETE.ACTIVO,
          tipo: "SINERGICO",
          nombre: "Pack Cancelado",
          paqueteBase: { nombre: "Pack Cancelado Base" },
        })
        .mockResolvedValueOnce({
          id_paquete_publicado: 40,
          estadoId: ESTADO_PAQUETE.CANCELADO,
          tipo: "SINERGICO",
          nombre: "Pack Cancelado",
          paqueteBase: { nombre: "Pack Cancelado Base" },
        });
      mocks.mockPedidoFindMany.mockResolvedValue(tresPedidos);
    });

    it("con 3 compradores envía 1 correo con los 3 en bcc y sin destinatarios visibles múltiples", async () => {
      await service.cancelarYReembolsar(40);

      expect(mockCancelarPaqueteYReembolsar).toHaveBeenCalledWith(40);
      expect(mockSendMail).toHaveBeenCalledTimes(1);
      verificarEnvioBccUnico(0);
    });

    it("registra los IDs de pedido cuando falla el envío", async () => {
      const consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
      mockSendMail.mockRejectedValueOnce(new Error("SMTP down"));

      await service.cancelarYReembolsar(40);

      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining("101, 102, 103")
      );
      consoleErrorSpy.mockRestore();
    });
  });

  describe("notificarCompradores", () => {
    beforeEach(() => {
      mocks.mockPaqueteFindUnique.mockResolvedValue({
        id_paquete_publicado: 50,
        ultimaNotificacion: null,
        paqueteBase: { nombre: "Pack Manual" },
      });
      mocks.mockPedidoFindMany.mockResolvedValue(tresPedidos);
    });

    it("con 3 compradores envía 1 correo con los 3 en bcc y sin destinatarios visibles múltiples", async () => {
      const res = await service.notificarCompradores(50);

      expect(res.notificados).toBe(3);
      expect(mockSendMail).toHaveBeenCalledTimes(1);
      verificarEnvioBccUnico(0);
    });

    it("registra los IDs de pedido y lanza 503 sin bloquear cooldown cuando falla el envío", async () => {
      const consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
      mockSendMail.mockRejectedValueOnce(new Error("SMTP down"));

      await expect(service.notificarCompradores(50)).rejects.toMatchObject({ status: 503 });
      expect(mocks.mockPaqueteUpdate).not.toHaveBeenCalled();
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining("101, 102, 103")
      );
      consoleErrorSpy.mockRestore();
    });
  });
});
