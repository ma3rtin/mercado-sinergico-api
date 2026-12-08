import cron from "node-cron";
import {
  ARGENTINA_TIMEZONE,
  iniciarTareasProgramadas,
  procesarPaquetesVencidos,
} from "../../../src/jobs/tareasProgramadas";

jest.mock("node-cron", () => ({
  __esModule: true,
  default: {
    schedule: jest.fn(),
  },
}));

jest.mock("../../../src/prisma/client", () => {
  const mockPaqueteFindMany = jest.fn();
  return {
    prisma: {
      paquetePublicado: {
        findMany: mockPaqueteFindMany,
      },
    },
    __mocks: {
      mockPaqueteFindMany,
    },
  };
});

describe("tareasProgramadas (cron 00:05)", () => {
  let mocks: Record<string, jest.Mock>;
  let paqueteServiceMock: {
    marcarCompleto: jest.Mock;
    cancelarYReembolsar: jest.Mock;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mocks = require("../../../src/prisma/client").__mocks;
    paqueteServiceMock = {
      marcarCompleto: jest.fn().mockResolvedValue({}),
      cancelarYReembolsar: jest.fn().mockResolvedValue({}),
    };
  });

  it("programa la tarea a las 00:05 con zona horaria America/Argentina/Buenos_Aires", () => {
    iniciarTareasProgramadas();

    expect(cron.schedule).toHaveBeenCalledWith(
      "5 0 * * *",
      expect.any(Function),
      expect.objectContaining({
        timezone: ARGENTINA_TIMEZONE,
        noOverlap: true,
      })
    );
  });

  it("marca como COMPLETO un paquete vencido con cant_productos = null si tiene pedidos activos", async () => {
    mocks.mockPaqueteFindMany.mockResolvedValue([
      {
        id_paquete_publicado: 10,
        cant_productos: null,
        cant_productos_reservados: 0, // Incluso si el contador estuviera desfasado
        pedidos: [
          {
            id_pedido: 101,
            detalles: [{ cantidad: 2 }],
          },
        ],
      },
    ]);

    await procesarPaquetesVencidos(paqueteServiceMock);

    expect(paqueteServiceMock.marcarCompleto).toHaveBeenCalledWith(10);
    expect(paqueteServiceMock.cancelarYReembolsar).not.toHaveBeenCalled();
  });

  it("cancela un paquete vencido con cant_productos = null cuando no tiene ningún pedido activo", async () => {
    mocks.mockPaqueteFindMany.mockResolvedValue([
      {
        id_paquete_publicado: 11,
        cant_productos: null,
        cant_productos_reservados: 3, // Contador sucio sin pedidos reales
        pedidos: [],
      },
    ]);

    await procesarPaquetesVencidos(paqueteServiceMock);

    expect(paqueteServiceMock.cancelarYReembolsar).toHaveBeenCalledWith(11);
    expect(paqueteServiceMock.marcarCompleto).not.toHaveBeenCalled();
  });

  it("calcula los cupos reales desde pedidos activos para evitar cancelaciones incorrectas", async () => {
    mocks.mockPaqueteFindMany.mockResolvedValue([
      {
        id_paquete_publicado: 12,
        cant_productos: 5,
        cant_productos_reservados: 2, // Desfasado en BD, pero realmente hay 5 reservados
        pedidos: [
          { id_pedido: 1, detalles: [{ cantidad: 3 }] },
          { id_pedido: 2, detalles: [{ cantidad: 2 }] },
        ],
      },
    ]);

    await procesarPaquetesVencidos(paqueteServiceMock);

    expect(paqueteServiceMock.marcarCompleto).toHaveBeenCalledWith(12);
    expect(paqueteServiceMock.cancelarYReembolsar).not.toHaveBeenCalled();
  });

  it("cancela y reembolsa un paquete vencido con cant_productos definido que no alcanzó el mínimo", async () => {
    mocks.mockPaqueteFindMany.mockResolvedValue([
      {
        id_paquete_publicado: 13,
        cant_productos: 10,
        cant_productos_reservados: 4,
        pedidos: [{ id_pedido: 3, detalles: [{ cantidad: 4 }] }],
      },
    ]);

    await procesarPaquetesVencidos(paqueteServiceMock);

    expect(paqueteServiceMock.cancelarYReembolsar).toHaveBeenCalledWith(13);
    expect(paqueteServiceMock.marcarCompleto).not.toHaveBeenCalled();
  });
});
