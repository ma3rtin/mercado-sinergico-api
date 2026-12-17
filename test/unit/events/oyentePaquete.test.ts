const mockSendMail = jest.fn();

jest.mock("nodemailer", () => ({
  __esModule: true,
  default: {
    createTransport: jest.fn(() => ({
      sendMail: mockSendMail,
    })),
  },
}));

jest.mock("../../../src/prisma/client", () => {
  const mockPaqueteFindUnique = jest.fn();
  const mockPaqueteUpdate = jest.fn();
  const mockPedidoFindMany = jest.fn();
  const mockUsuarioFindMany = jest.fn();

  return {
    prisma: {
      paquetePublicado: {
        findUnique: mockPaqueteFindUnique,
        update: mockPaqueteUpdate,
      },
      pedido: {
        findMany: mockPedidoFindMany,
      },
      usuario: {
        findMany: mockUsuarioFindMany,
      },
    },
    __mocks: {
      mockPaqueteFindUnique,
      mockPaqueteUpdate,
      mockPedidoFindMany,
      mockUsuarioFindMany,
    },
  };
});

import { manejarPaqueteCompleto } from "../../../src/events/oyentes/oyentePaquete";
import { envs } from "../../../src/config/envs";

describe("oyentePaquete — manejarPaqueteCompleto (3 compradores, BCC y fallos)", () => {
  let mocks: Record<string, jest.Mock>;

  const tresPedidos = [
    { id_pedido: 201, usuario: { email: "b1@test.com" } },
    { id_pedido: 202, usuario: { email: "b2@test.com" } },
    { id_pedido: 203, usuario: { email: "b3@test.com" } },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    mockSendMail.mockResolvedValue({ messageId: "ok" });
    mocks = require("../../../src/prisma/client").__mocks;
    mocks.mockPaqueteFindUnique.mockResolvedValue({
      id_paquete_publicado: 77,
      tipo: "SINERGICO",
      paqueteBase: { nombre: "Pack Evento" },
    });
    mocks.mockPaqueteUpdate.mockResolvedValue({});
    mocks.mockPedidoFindMany.mockResolvedValue(tresPedidos);
    mocks.mockUsuarioFindMany.mockResolvedValue([]);
  });

  it("con 3 compradores envía 1 correo con los 3 en bcc y MAILER_EMAIL en to", async () => {
    const consoleLogSpy = jest.spyOn(console, "log").mockImplementation(() => {});

    await manejarPaqueteCompleto(77);

    expect(mockSendMail).toHaveBeenCalledTimes(1);
    const payload = mockSendMail.mock.calls[0][0];
    expect(payload.to).toBe(envs.MAILER_EMAIL);
    expect(payload.cc).toBeUndefined();
    expect(payload.bcc).toEqual(["b1@test.com", "b2@test.com", "b3@test.com"]);
    consoleLogSpy.mockRestore();
  });

  it("registra los IDs de pedido y no loguea envío exitoso cuando falla el envío", async () => {
    const consoleLogSpy = jest.spyOn(console, "log").mockImplementation(() => {});
    const consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    mockSendMail.mockRejectedValueOnce(new Error("SMTP error"));

    await manejarPaqueteCompleto(77);

    expect(consoleErrorSpy).toHaveBeenCalledWith(
      expect.stringContaining("[201,202,203]")
    );
    expect(consoleLogSpy).not.toHaveBeenCalledWith(
      expect.stringContaining("evento.paquete_completo.email_enviado")
    );
    consoleLogSpy.mockRestore();
    consoleErrorSpy.mockRestore();
  });
});
