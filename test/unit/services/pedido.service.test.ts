import { PedidoService } from "../../../src/services/pedido.service";
import { ESTADO_PAQUETE } from "../../../src/constants/estado-paquete";
import { ESTADO_PEDIDO } from "../../../src/constants/estado-pedido";
import { CODIGO_PERFIL_INCOMPLETO } from "../../../src/utils/perfilCompleto";

jest.mock("../../../src/prisma/client", () => {
  const mockUsuarioFindUnique = jest.fn();
  const mockPaquetePublicadoFindUnique = jest.fn();
  const mockPedidoFindFirst = jest.fn();
  const mockPedidoFindMany = jest.fn();
  const mockPedidoCreate = jest.fn();
  const mockPedidoDetalleFindFirst = jest.fn();
  const mockPedidoDetalleCreate = jest.fn();
  const mockPedidoDetalleUpdate = jest.fn();
  const mockPedidoDetalleAggregate = jest.fn();
  const mockPedidoUpdate = jest.fn();
  const mockPedidoDelete = jest.fn();

  return {
    prisma: {
      usuario: { findUnique: mockUsuarioFindUnique },
      paquetePublicado: { findUnique: mockPaquetePublicadoFindUnique },
      pedido: {
        findFirst: mockPedidoFindFirst,
        findMany: mockPedidoFindMany,
        create: mockPedidoCreate,
        update: mockPedidoUpdate,
        delete: mockPedidoDelete,
      },
      pedidoDetalle: {
        findFirst: mockPedidoDetalleFindFirst,
        create: mockPedidoDetalleCreate,
        update: mockPedidoDetalleUpdate,
        aggregate: mockPedidoDetalleAggregate,
      },
    },
    __mocks: {
      mockUsuarioFindUnique,
      mockPaquetePublicadoFindUnique,
      mockPedidoFindFirst,
      mockPedidoFindMany,
      mockPedidoCreate,
      mockPedidoDetalleFindFirst,
      mockPedidoDetalleCreate,
      mockPedidoDetalleUpdate,
      mockPedidoDetalleAggregate,
      mockPedidoUpdate,
      mockPedidoDelete,
    },
  };
});

const PERFIL_COMPLETO_MOCK = {
  telefono: "1155551234",
  fecha_nac: new Date("1995-05-10"),
  direccion: {
    localidadId: 1,
    calle: "Av. Siempre Viva",
    numero: 742,
  },
};

describe("PedidoService", () => {
  let service: PedidoService;
  let mocks: Record<string, jest.Mock>;

  beforeEach(() => {
    service = new PedidoService();
    jest.clearAllMocks();
    mocks = require("../../../src/prisma/client").__mocks;
    mocks.mockUsuarioFindUnique.mockResolvedValue(PERFIL_COMPLETO_MOCK);
  });

  it("usa el producto solicitado del dto aunque el paquete tenga multiples productos", async () => {
    mocks.mockPaquetePublicadoFindUnique.mockResolvedValue({
      descuento: 10,
      tipo: "ENERGICO",
      estado: { id_estado: ESTADO_PAQUETE.ACTIVO, nombre: "Activo" },
      cant_productos: null,
      cant_productos_reservados: 0,
      paqueteBase: {
        productos: [
          {
            productoId: 1,
            producto: {
              id_producto: 1,
              precio: 50,
              stock: 1,
              tipo: "ENERGICO",
              plantillaId: null,
              variantes: [],
            },
          },
          {
            productoId: 2,
            producto: {
              id_producto: 2,
              precio: 200,
              stock: 10,
              tipo: "ENERGICO",
              plantillaId: null,
              variantes: [],
            },
          },
        ],
      },
    });
    mocks.mockPedidoFindFirst.mockResolvedValue(null);
    mocks.mockPedidoCreate.mockResolvedValue({ id_pedido: 123 });

    const pedidoId = await service.crearPedido(10, 20, {
      productoId: 2,
      cantidad: 2,
    });

    expect(pedidoId).toBe(123);
    expect(mocks.mockPedidoCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          monto_total: 360,
          detalles: {
            create: expect.objectContaining({
              productoId: 2,
              cantidad: 2,
              precio_unitario: 180,
              subtotal: 360,
            }),
          },
        }),
      })
    );
  });

  it("permite comprar paquetes sin cupo limite cuando hay stock fisico", async () => {
    mocks.mockPaquetePublicadoFindUnique.mockResolvedValue({
      descuento: 0,
      tipo: "ENERGICO",
      estado: { id_estado: ESTADO_PAQUETE.ACTIVO, nombre: "Activo" },
      cant_productos: null,
      cant_productos_reservados: 0,
      paqueteBase: {
        productos: [
          {
            productoId: 5,
            producto: {
              id_producto: 5,
              precio: 100,
              stock: 3,
              tipo: "ENERGICO",
              plantillaId: null,
              variantes: [],
            },
          },
        ],
      },
    });
    mocks.mockPedidoFindFirst.mockResolvedValue(null);
    mocks.mockPedidoCreate.mockResolvedValue({ id_pedido: 456 });

    await expect(
      service.crearPedido(10, 20, {
        productoId: 5,
        cantidad: 3,
      })
    ).resolves.toBe(456);
  });

  describe("bajarseDePaquete", () => {
    it("permite abandonar un pedido pendiente y consulta solo pedidos pendientes", async () => {
      mocks.mockPedidoFindFirst.mockResolvedValue({
        id_pedido: 42,
        usuarioId: 10,
        estadoId: ESTADO_PEDIDO.PENDIENTE,
      });
      mocks.mockPedidoDelete.mockResolvedValue({ id_pedido: 42 });

      await expect(service.bajarseDePaquete(10, 20)).resolves.toEqual({ ok: true });
      // Verifica que el query filtra por estadoId=PENDIENTE (no solo por usuarioId+paqueteId)
      expect(mocks.mockPedidoFindFirst).toHaveBeenCalledWith({
        where: { usuarioId: 10, paquetePublicadoId: 20, estadoId: ESTADO_PEDIDO.PENDIENTE },
      });
      expect(mocks.mockPedidoDelete).toHaveBeenCalledWith({ where: { id_pedido: 42 } });
    });

    it("regresión: no confunde un pedido reembolsado anterior con el pedido pendiente actual", async () => {
      // El query filtra estadoId=PENDIENTE, así que si el único pedido encontrado es el
      // reembolsado (id más bajo), findFirst devuelve null → 404 (no un 400 falso).
      mocks.mockPedidoFindFirst.mockResolvedValue(null);

      await expect(service.bajarseDePaquete(10, 20)).rejects.toThrow(
        "No hay un pedido pendiente en este paquete"
      );
      expect(mocks.mockPedidoFindFirst).toHaveBeenCalledWith({
        where: { usuarioId: 10, paquetePublicadoId: 20, estadoId: ESTADO_PEDIDO.PENDIENTE },
      });
      expect(mocks.mockPedidoDelete).not.toHaveBeenCalled();
    });

    it("lanza 404 si no existe pedido pendiente para el usuario en ese paquete", async () => {
      mocks.mockPedidoFindFirst.mockResolvedValue(null);

      await expect(service.bajarseDePaquete(10, 20)).rejects.toThrow(
        "No hay un pedido pendiente en este paquete"
      );
      expect(mocks.mockPedidoDelete).not.toHaveBeenCalled();
    });
  });

  describe("obtenerPedidosUsuario / obtenerPedidoPorId - no exponer pedidos de terceros", () => {
    // Paquete compartido: el pedido propio (usuario 1) más dos pedidos de terceros
    // (usuarios 2 y 3). El de estadoId=PENDIENTE (3) no cuenta como "involucrado"
    // para los agregados, así que sirve también para probar que el filtro de
    // estadosActivos sigue funcionando igual que antes del cambio.
    const construirPaqueteConTerceros = () => ({
      id_paquete_publicado: 20,
      cant_usuarios_registrados: 10,
      cant_productos_reservados: 50,
      monto_total: 999,
      pedidos: [
        {
          id_pedido: 100,
          usuarioId: 1,
          usuario: { id: 1 },
          estadoId: ESTADO_PEDIDO.PAGADO,
          monto_total: 500,
          detalles: [{ cantidad: 2 }],
        },
        {
          id_pedido: 101,
          usuarioId: 2,
          usuario: { id: 2 },
          estadoId: ESTADO_PEDIDO.PAGADO,
          monto_total: 300,
          detalles: [{ cantidad: 1 }],
        },
        {
          id_pedido: 102,
          usuarioId: 3,
          usuario: { id: 3 },
          estadoId: ESTADO_PEDIDO.PENDIENTE,
          monto_total: 999,
          detalles: [{ cantidad: 5 }],
        },
      ],
    });

    it("obtenerPedidosUsuario calcula agregados con los pedidos de terceros pero no los devuelve", async () => {
      mocks.mockPedidoFindMany.mockResolvedValue([
        {
          id_pedido: 100,
          usuarioId: 1,
          paquetePublicado: construirPaqueteConTerceros(),
        },
      ]);

      const [pedido] = await service.obtenerPedidosUsuario(1);

      expect(mocks.mockPedidoFindMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { usuarioId: 1 } })
      );

      // Agregados calculados usando los pedidos de terceros (solo los PAGADO: usuarios 1 y 2)
      expect(pedido.paquetePublicado!.cant_usuarios_registrados).toBe(2);
      expect(pedido.paquetePublicado!.cant_productos_reservados).toBe(3);
      expect(pedido.paquetePublicado!.monto_total).toBe(800);

      // El array crudo de pedidos de terceros no debe llegar a la respuesta
      expect(pedido.paquetePublicado!.pedidos).toBeUndefined();
      expect(JSON.stringify(pedido)).not.toContain("usuarioId\":2");
      expect(JSON.stringify(pedido)).not.toContain("usuarioId\":3");
    });

    it("obtenerPedidoPorId calcula agregados con los pedidos de terceros pero no los devuelve", async () => {
      mocks.mockPedidoFindFirst.mockResolvedValue({
        id_pedido: 100,
        usuarioId: 1,
        paquetePublicado: construirPaqueteConTerceros(),
      });

      const pedido = await service.obtenerPedidoPorId(1, 100);

      expect(mocks.mockPedidoFindFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id_pedido: 100, usuarioId: 1 } })
      );

      expect(pedido.paquetePublicado!.cant_usuarios_registrados).toBe(2);
      expect(pedido.paquetePublicado!.cant_productos_reservados).toBe(3);
      expect(pedido.paquetePublicado!.monto_total).toBe(800);

      expect(pedido.paquetePublicado!.pedidos).toBeUndefined();
      expect(JSON.stringify(pedido)).not.toContain("usuarioId\":2");
      expect(JSON.stringify(pedido)).not.toContain("usuarioId\":3");
    });

    it("obtenerPedidoPorId respeta ownership: filtra por id_pedido + usuarioId y lanza 404 si no matchea (pedido ajeno o inexistente)", async () => {
      mocks.mockPedidoFindFirst.mockResolvedValue(null);

      await expect(service.obtenerPedidoPorId(1, 999)).rejects.toThrow(
        "Pedido no encontrado"
      );
      expect(mocks.mockPedidoFindFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id_pedido: 999, usuarioId: 1 } })
      );
    });
  });

  describe("validación de perfil completo en crearPedido", () => {
    it.each([
      ["sin dirección", { ...PERFIL_COMPLETO_MOCK, direccion: null }],
      ["sin teléfono válido", { ...PERFIL_COMPLETO_MOCK, telefono: "123" }],
      ["sin fecha de nacimiento", { ...PERFIL_COMPLETO_MOCK, fecha_nac: null }],
    ])("rechaza crearPedido con 422 PERFIL_INCOMPLETO cuando el usuario está %s", async (_caso, perfil) => {
      mocks.mockUsuarioFindUnique.mockResolvedValue(perfil);

      await expect(
        service.crearPedido(10, 20, { productoId: 2, cantidad: 1 })
      ).rejects.toMatchObject({
        status: 422,
        code: CODIGO_PERFIL_INCOMPLETO,
      });

      expect(mocks.mockPaquetePublicadoFindUnique).not.toHaveBeenCalled();
      expect(mocks.mockPedidoCreate).not.toHaveBeenCalled();
    });
  });
});
