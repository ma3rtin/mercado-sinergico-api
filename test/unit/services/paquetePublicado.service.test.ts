import * as XLSX from "xlsx";
import { PaquetePublicadoService } from "../../../src/services/paquetePublicado.service";
import { EmailService } from "../../../src/services/email.service";
import { ESTADO_PAQUETE } from "../../../src/constants/estado-paquete";
import { ESTADO_PEDIDO } from "../../../src/constants/estado-pedido";

jest.mock("../../../src/prisma/client", () => {
  const mockTransaction = jest.fn();
  const mockPaquetePublicadoFindMany = jest.fn();
  const mockPaquetePublicadoFindUnique = jest.fn();
  const mockPaquetePublicadoUpdate = jest.fn();
  const mockPaquetePublicadoCreate = jest.fn();
  const mockPaquetePublicadoCount = jest.fn();
  const mockPaquetePublicadoFindFirst = jest.fn();
  const mockTxPaquetePublicadoFindFirst = jest.fn();
  const mockLocalidadFindUnique = jest.fn();
  const mockUsuarioFindUnique = jest.fn();
  const mockPaqueteBaseFindUnique = jest.fn();
  const mockPaqueteBaseUpdate = jest.fn();
  const mockPedidoFindMany = jest.fn();

  return {
    prisma: {
      $transaction: mockTransaction.mockImplementation(async (callback) => {
        const tx = {
          paquetePublicado: {
            findMany: mockPaquetePublicadoFindMany,
            findUnique: mockPaquetePublicadoFindUnique,
            update: mockPaquetePublicadoUpdate,
            create: mockPaquetePublicadoCreate,
            count: mockPaquetePublicadoCount,
            // Mock propio, distinto del de prisma.paquetePublicado.findFirst:
            // así los tests pueden verificar que validarNombreUnico corre con
            // el cliente de la transacción y no con el cliente normal.
            findFirst: mockTxPaquetePublicadoFindFirst,
          },
          localidad: { findUnique: mockLocalidadFindUnique },
          usuario: { findUnique: mockUsuarioFindUnique },
          paqueteBase: { findUnique: mockPaqueteBaseFindUnique, update: mockPaqueteBaseUpdate },
        };
        return callback(tx);
      }),
      paquetePublicado: {
        findMany: mockPaquetePublicadoFindMany,
        findUnique: mockPaquetePublicadoFindUnique,
        update: mockPaquetePublicadoUpdate,
        create: mockPaquetePublicadoCreate,
        count: mockPaquetePublicadoCount,
        findFirst: mockPaquetePublicadoFindFirst,
      },
      localidad: { findUnique: mockLocalidadFindUnique },
      usuario: { findUnique: mockUsuarioFindUnique },
      paqueteBase: { findUnique: mockPaqueteBaseFindUnique, update: mockPaqueteBaseUpdate },
      pedido: { findMany: mockPedidoFindMany },
    },
    __mocks: {
      mockTransaction,
      mockPaquetePublicadoFindMany,
      mockPaquetePublicadoFindUnique,
      mockPaquetePublicadoUpdate,
      mockPaquetePublicadoCreate,
      mockPaquetePublicadoCount,
      mockPaquetePublicadoFindFirst,
      mockTxPaquetePublicadoFindFirst,
      mockLocalidadFindUnique,
      mockUsuarioFindUnique,
      mockPaqueteBaseFindUnique,
      mockPaqueteBaseUpdate,
      mockPedidoFindMany,
    },
  };
});

describe("PaquetePublicadoService", () => {
  let service: PaquetePublicadoService;

  beforeEach(() => {
    service = new PaquetePublicadoService();
    jest.clearAllMocks();

    const {
      mockPaquetePublicadoFindMany,
      mockPaquetePublicadoFindUnique,
      mockPaquetePublicadoUpdate,
      mockPaquetePublicadoCreate,
      mockPaquetePublicadoCount,
      mockPaquetePublicadoFindFirst,
      mockTxPaquetePublicadoFindFirst,
      mockLocalidadFindUnique,
      mockUsuarioFindUnique,
      mockPaqueteBaseFindUnique,
      mockPaqueteBaseUpdate,
      mockPedidoFindMany,
    } = require("../../../src/prisma/client").__mocks;

    mockPaquetePublicadoFindMany.mockResolvedValue([]);
    mockPaquetePublicadoFindUnique.mockResolvedValue(null);
    mockPaquetePublicadoUpdate.mockResolvedValue({});
    mockPaquetePublicadoCreate.mockResolvedValue({});
    mockPaquetePublicadoCount.mockResolvedValue(0);
    mockPaquetePublicadoFindFirst.mockResolvedValue(null);
    mockTxPaquetePublicadoFindFirst.mockResolvedValue(null);
    mockLocalidadFindUnique.mockResolvedValue(null);
    mockUsuarioFindUnique.mockResolvedValue(null);
    mockPaqueteBaseFindUnique.mockResolvedValue({ id_paquete_base: 1, nombre: "Base", archivado: false, productos: [] });
    mockPaqueteBaseUpdate.mockResolvedValue({});
    mockPedidoFindMany.mockResolvedValue([]);
  });

  describe("getAll", () => {
    it("debería retornar array vacío por defecto", async () => {
      const result = await service.getAll();
      expect(result).toEqual([]);
    });

    it("debería filtrar por archivado = false por defecto", async () => {
      const { mockPaquetePublicadoFindMany } = require("../../../src/prisma/client").__mocks;
      await service.getAll();
      expect(mockPaquetePublicadoFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            archivado: false,
          }),
        })
      );
    });

    it("debería mostrar sólo paquetes Activos en el listado público", async () => {
      const { mockPaquetePublicadoFindMany } = require("../../../src/prisma/client").__mocks;
      await service.getAll();
      expect(mockPaquetePublicadoFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            estadoId: ESTADO_PAQUETE.ACTIVO,
          }),
        })
      );
    });

    it("debería excluir los paquetes vencidos en el listado público", async () => {
      jest.useFakeTimers();
      const ahora = new Date("2026-08-28T10:00:00.000Z");
      jest.setSystemTime(ahora);

      const { mockPaquetePublicadoFindMany } = require("../../../src/prisma/client").__mocks;
      await service.getAll();

      const { where } = mockPaquetePublicadoFindMany.mock.calls[0][0];
      expect(where.fecha_fin).toEqual({ gte: ahora });

      jest.useRealTimers();
    });

    it("debería devolver los paquetes cerrados cuando se piden con incluirCerrados", async () => {
      const { mockPaquetePublicadoFindMany } = require("../../../src/prisma/client").__mocks;
      await service.getAll(
        undefined, undefined, false, undefined, undefined, undefined, undefined, undefined, true
      );

      const { where } = mockPaquetePublicadoFindMany.mock.calls[0][0];
      expect(where.estadoId).toBeUndefined();
      expect(where.fecha_fin).toBeUndefined();
      // el admin igual no quiere ver los archivados
      expect(where.archivado).toBe(false);
    });

    it("countAll debería contar igual que getAll cuando se piden los cerrados", async () => {
      const { mockPaquetePublicadoCount } = require("../../../src/prisma/client").__mocks;
      await service.countAll(false, undefined, undefined, undefined, undefined, true);

      const { where } = mockPaquetePublicadoCount.mock.calls[0][0];
      expect(where.estadoId).toBeUndefined();
      expect(where.fecha_fin).toBeUndefined();
    });

    it("includeArchived por sí solo no destapa los paquetes cerrados", async () => {
      const { mockPaquetePublicadoFindMany } = require("../../../src/prisma/client").__mocks;
      await service.getAll(undefined, undefined, true);

      const { where } = mockPaquetePublicadoFindMany.mock.calls[0][0];
      expect(where.estadoId).toBe(ESTADO_PAQUETE.ACTIVO);
      expect(where.fecha_fin).toEqual({ gte: expect.any(Date) });
    });

    it("ordena por id descendente cuando no se pide ningún orden", async () => {
      const { mockPaquetePublicadoFindMany } = require("../../../src/prisma/client").__mocks;
      await service.getAll();
      expect(mockPaquetePublicadoFindMany).toHaveBeenCalledWith(
        expect.objectContaining({ orderBy: [{ id_paquete_publicado: "desc" }] })
      );
    });

    it.each([
      ["recientes", { createdAt: "desc" }],
      ["a-z", { nombre: "asc" }],
      ["z-a", { nombre: "desc" }],
      ["mas-participantes", { cant_usuarios_registrados: "desc" }],
    ])("traduce el orden '%s' a la cláusula de prisma correcta", async (orden, esperado) => {
      const { mockPaquetePublicadoFindMany } = require("../../../src/prisma/client").__mocks;
      await service.getAll(undefined, undefined, false, undefined, undefined, undefined, undefined, orden as string);
      expect(mockPaquetePublicadoFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: [esperado, { id_paquete_publicado: "desc" }],
        })
      );
    });

    it("cae al orden por defecto si el valor es desconocido", async () => {
      const { mockPaquetePublicadoFindMany } = require("../../../src/prisma/client").__mocks;
      await service.getAll(undefined, undefined, false, undefined, undefined, undefined, undefined, "no-existe");
      expect(mockPaquetePublicadoFindMany).toHaveBeenCalledWith(
        expect.objectContaining({ orderBy: [{ id_paquete_publicado: "desc" }] })
      );
    });

    it("debería no filtrar por archivado cuando includeArchived es true", async () => {
      const { mockPaquetePublicadoFindMany } = require("../../../src/prisma/client").__mocks;
      await service.getAll(undefined, undefined, true);
      expect(mockPaquetePublicadoFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.not.objectContaining({
            archivado: false,
          }),
        })
      );
    });

    it("debería pasar skip y take a prisma para la paginación de paquetes", async () => {
      const { mockPaquetePublicadoFindMany } = require("../../../src/prisma/client").__mocks;
      await service.getAll(10, 5);
      expect(mockPaquetePublicadoFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 10,
          take: 5,
        })
      );
    });

    it("debería aplicar filtros de categorías, marcas, tipos de paquetes y estados en paquetes", async () => {
      const { mockPaquetePublicadoFindMany } = require("../../../src/prisma/client").__mocks;
      await service.getAll(0, 10, false, [1, 2], [3], ["SINERGICO"], ["por-cerrar"]);
      expect(mockPaquetePublicadoFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            paqueteBase: expect.objectContaining({
              categoria_id: { in: [1, 2] },
              marcaId: { in: [3] },
            }),
            tipo: { in: ["SINERGICO"] },
          }),
        })
      );
    });

    describe("estados especiales", () => {
      const ahora = new Date("2026-08-28T10:00:00.000Z");

      beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(ahora);
      });

      afterEach(() => {
        jest.useRealTimers();
      });

      const whereDe = async (estados: string[]) => {
        const { mockPaquetePublicadoFindMany } = require("../../../src/prisma/client").__mocks;
        await service.getAll(
          undefined, undefined, false, undefined, undefined, undefined, estados
        );
        return mockPaquetePublicadoFindMany.mock.calls[0][0].where;
      };

      // El resto de la cobertura de estados especiales (por-cerrar,
      // recien-abiertos, populares) va con el testeo de la vista Paquetes:
      // el home no usa ese filtro.
      it("sigue escondiendo los paquetes cerrados al filtrar por estado", async () => {
        const where = await whereDe(["populares"]);

        expect(where.estadoId).toBe(ESTADO_PAQUETE.ACTIVO);
        expect(where.fecha_fin).toEqual({ gte: ahora });
      });
    });
  });

  describe("countAll", () => {
    it("debería llamar a prisma.paquetePublicado.count con los filtros de paquetes correspondientes", async () => {
      const { mockPaquetePublicadoCount } = require("../../../src/prisma/client").__mocks;
      await service.countAll(false, [1, 2], [3], ["SINERGICO"], ["por-cerrar"]);
      expect(mockPaquetePublicadoCount).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            archivado: false,
            paqueteBase: expect.objectContaining({
              categoria_id: { in: [1, 2] },
              marcaId: { in: [3] },
            }),
            tipo: { in: ["SINERGICO"] },
          }),
        })
      );
    });
  });

  describe("getById", () => {
    it("debería retornar null si el paquete publicado no existe", async () => {
      const result = await service.getById(99);
      expect(result).toBeNull();
    });

    it("debería retornar el paquete publicado si existe", async () => {
      const { mockPaquetePublicadoFindUnique } = require("../../../src/prisma/client").__mocks;
      mockPaquetePublicadoFindUnique.mockResolvedValue({
        id_paquete_publicado: 1,
        nombre: "Paquete Publicado Test",
        pedidos: [],
        descuento: 0,
      });

      const result = await service.getById(1);
      expect(result).toHaveProperty("id_paquete_publicado", 1);
      expect((result as any)?.nombre).toBe("Paquete Publicado Test");
      expect((result as any)?.pedidos).toBeUndefined();
      expect((result as any)?.monto_total).toBeUndefined();
    });

    it("debería ocultar paquetes archivados a usuarios públicos y mostrarlos al administrador", async () => {
      const { mockPaquetePublicadoFindUnique } = require("../../../src/prisma/client").__mocks;
      const paqueteArchivado = {
        id_paquete_publicado: 2,
        nombre: "Archivado",
        archivado: true,
        monto_total: 2500,
        pedidos: [
          {
            estadoId: 2,
            usuarioId: 9,
            usuario: { id: 9, nombre: "Juan", email: "juan@test.com" },
            detalles: [{ cantidad: 2 }],
          },
        ],
        descuento: 0,
      };
      mockPaquetePublicadoFindUnique.mockResolvedValue(paqueteArchivado);

      expect(await service.getById(2, false)).toBeNull();

      const adminResult = await service.getById(2, true);
      expect(adminResult).toHaveProperty("id_paquete_publicado", 2);
      expect((adminResult as any).pedidos).toHaveLength(1);
      expect((adminResult as any).monto_total).toBe(2500);
    });

    it("debería ocultar pedidos y monto_total en getAll público pero incluirlos para admin", async () => {
      const { mockPaquetePublicadoFindMany } = require("../../../src/prisma/client").__mocks;
      mockPaquetePublicadoFindMany.mockResolvedValue([
        {
          id_paquete_publicado: 1,
          nombre: "Paquete 1",
          tipo: "SINERGICO",
          cant_usuarios_registrados: 0,
          cant_productos_reservados: 0,
          monto_total: 900,
          pedidos: [
            {
              estadoId: 2,
              usuarioId: 5,
              usuario: { id: 5, nombre: "Ana", email: "ana@test.com" },
              monto_total: 900,
              detalles: [{ cantidad: 2 }],
            },
          ],
        },
      ]);

      const [pub] = await service.getAll(
        undefined, undefined, false, undefined, undefined, undefined, undefined, undefined, false, false
      );
      expect(pub.cant_usuarios_registrados).toBe(1);
      expect(pub.cant_productos_reservados).toBe(2);
      expect((pub as any).pedidos).toBeUndefined();
      expect((pub as any).monto_total).toBeUndefined();

      const [adm] = await service.getAll(
        undefined, undefined, false, undefined, undefined, undefined, undefined, undefined, false, true
      );
      expect((adm as any).pedidos).toHaveLength(1);
      expect((adm as any).monto_total).toBe(900);
    });
  });

  describe("getByProductId", () => {
    it("el where exige estado ACTIVO, no archivado y fecha_fin vigente", async () => {
      const { mockPaquetePublicadoFindMany } = require("../../../src/prisma/client").__mocks;
      mockPaquetePublicadoFindMany.mockResolvedValue([]);

      await service.getByProductId(7);

      const { where } = mockPaquetePublicadoFindMany.mock.calls[0][0];
      expect(where).toEqual({
        paqueteBase: { productos: { some: { productoId: 7 } } },
        estadoId: ESTADO_PAQUETE.ACTIVO,
        archivado: false,
        fecha_fin: { gte: expect.any(Date) },
      });
    });

    it("resuelve un paquete POR_DEFINIR con el tipo de su paqueteBase", async () => {
      const { mockPaquetePublicadoFindMany } = require("../../../src/prisma/client").__mocks;
      mockPaquetePublicadoFindMany.mockResolvedValue([
        { id_paquete_publicado: 1, tipo: "POR_DEFINIR", paqueteBase: { tipo: "ENERGICO" } },
      ]);

      const resultado = await service.getByProductId(7);

      expect(resultado[0]).toEqual(
        expect.objectContaining({ id_paquete_publicado: 1, tipo: "ENERGICO" })
      );
    });

    it("mantiene el tipo propio cuando no es POR_DEFINIR", async () => {
      const { mockPaquetePublicadoFindMany } = require("../../../src/prisma/client").__mocks;
      mockPaquetePublicadoFindMany.mockResolvedValue([
        { id_paquete_publicado: 2, tipo: "SINERGICO", paqueteBase: { tipo: "ENERGICO" } },
      ]);

      const resultado = await service.getByProductId(7);

      expect(resultado[0].tipo).toBe("SINERGICO");
    });
  });

  describe("create", () => {
    it("debería lanzar un error si el paquete base está archivado", async () => {
      const { mockPaqueteBaseFindUnique } = require("../../../src/prisma/client").__mocks;
      mockPaqueteBaseFindUnique.mockResolvedValueOnce({
        id_paquete_base: 1,
        nombre: "Base",
        archivado: true,
        productos: [],
      });

      const dto = {
        nombre: "Test Publicado",
        paqueteBaseId: 1,
        cant_productos: 10,
        fecha_inicio: "2026-06-20",
        fecha_fin: "2026-07-20",
        descuento: 0,
      };

      await expect(service.create(dto)).rejects.toThrow("No se puede publicar un paquete base archivado");
    });

    const dtoValido = {
      nombre: "Test Publicado",
      paqueteBaseId: 1,
      cant_productos: 10,
      fecha_inicio: "2026-06-20",
      fecha_fin: "2026-07-20",
      descuento: 0,
    };

    it("debería rechazar con 409 si ya existe una publicación con ese nombre", async () => {
      const { mockTxPaquetePublicadoFindFirst } = require("../../../src/prisma/client").__mocks;
      mockTxPaquetePublicadoFindFirst.mockResolvedValue({ id_paquete_publicado: 99 });

      await expect(service.create(dtoValido)).rejects.toMatchObject({
        status: 409,
        message: expect.stringContaining("Test Publicado"),
      });
    });

    it("debería crear la publicación cuando el nombre es único", async () => {
      const { mockPaquetePublicadoCreate } = require("../../../src/prisma/client").__mocks;
      mockPaquetePublicadoCreate.mockResolvedValue({ id_paquete_publicado: 1, nombre: "Test Publicado" });

      const resultado = await service.create(dtoValido);

      expect(mockPaquetePublicadoCreate).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ nombre: "Test Publicado" }) })
      );
      expect((resultado as any).id_paquete_publicado).toBe(1);
    });

    it("valida el nombre único con el cliente de la transacción, no con prisma directo", async () => {
      const { mockPaquetePublicadoFindFirst, mockTxPaquetePublicadoFindFirst } =
        require("../../../src/prisma/client").__mocks;

      await service.create(dtoValido);

      expect(mockTxPaquetePublicadoFindFirst).toHaveBeenCalled();
      expect(mockPaquetePublicadoFindFirst).not.toHaveBeenCalled();
    });
  });

  describe("update", () => {
    it("debería lanzar un error si el nuevo paquete base está archivado", async () => {
      const { mockPaquetePublicadoFindUnique, mockPaqueteBaseFindUnique } = require("../../../src/prisma/client").__mocks;
      mockPaquetePublicadoFindUnique.mockResolvedValueOnce({ id_paquete_publicado: 1, paqueteBaseId: 1 });
      mockPaqueteBaseFindUnique.mockResolvedValueOnce({ id_paquete_base: 2, nombre: "Archived Base", archivado: true });

      const dto = {
        paqueteBaseId: 2,
      };

      await expect(service.update(1, dto)).rejects.toThrow("No se puede conectar un paquete base archivado");
    });

    it("debería rechazar con 409 si otra publicación ya tiene ese nombre", async () => {
      const {
        mockPaquetePublicadoFindUnique,
        mockTxPaquetePublicadoFindFirst,
      } = require("../../../src/prisma/client").__mocks;
      mockPaquetePublicadoFindUnique.mockResolvedValueOnce({
        id_paquete_publicado: 1,
        nombre: "Nombre viejo",
        paqueteBaseId: 1,
      });
      mockTxPaquetePublicadoFindFirst.mockResolvedValue({ id_paquete_publicado: 2 });

      await expect(
        service.update(1, { nombre: "Nombre repetido" } as any)
      ).rejects.toMatchObject({ status: 409 });
    });

    it("no debería contarse a sí misma como duplicado al mantener el nombre", async () => {
      const {
        mockPaquetePublicadoFindUnique,
        mockTxPaquetePublicadoFindFirst,
        mockPaquetePublicadoUpdate,
      } = require("../../../src/prisma/client").__mocks;
      mockPaquetePublicadoFindUnique.mockResolvedValueOnce({
        id_paquete_publicado: 1,
        nombre: "Mismo nombre",
        paqueteBaseId: 1,
      });
      mockPaquetePublicadoUpdate.mockResolvedValue({ id_paquete_publicado: 1, nombre: "Mismo nombre" });

      await service.update(1, { nombre: "Mismo nombre" } as any);

      expect(mockTxPaquetePublicadoFindFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            id_paquete_publicado: { not: 1 },
          }),
        })
      );
    });
  });

  describe("delete", () => {
    it("debería archivar la publicación al intentar eliminarla (soft-delete)", async () => {
      const { 
        mockPaquetePublicadoFindUnique,
        mockPaquetePublicadoUpdate,
      } = require("../../../src/prisma/client").__mocks;

      mockPaquetePublicadoFindUnique.mockResolvedValue({ id_paquete_publicado: 1, nombre: "Test", archivado: false });
      mockPaquetePublicadoUpdate.mockResolvedValue({ id_paquete_publicado: 1, nombre: "Test", archivado: true });

      const result = await service.delete(1);
      expect((result as any).archivado).toBe(true);
      expect(mockPaquetePublicadoUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id_paquete_publicado: 1 },
          data: { archivado: true },
        })
      );
    });
  });

  describe("archivar", () => {
    it("debería archivar un paquete publicado existente", async () => {
      const { 
        mockPaquetePublicadoFindUnique,
        mockPaquetePublicadoUpdate,
      } = require("../../../src/prisma/client").__mocks;

      mockPaquetePublicadoFindUnique.mockResolvedValue({ id_paquete_publicado: 1, nombre: "Test", archivado: false });
      mockPaquetePublicadoUpdate.mockResolvedValue({ id_paquete_publicado: 1, nombre: "Test", archivado: true });

      const result = await service.archivar(1, true);
      expect((result as any).archivado).toBe(true);
      expect(mockPaquetePublicadoUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id_paquete_publicado: 1 },
          data: { archivado: true },
        })
      );
    });

    it("debería lanzar un error si el paquete publicado no existe", async () => {
      const { mockPaquetePublicadoFindUnique } = require("../../../src/prisma/client").__mocks;
      mockPaquetePublicadoFindUnique.mockResolvedValue(null);

      await expect(service.archivar(99, true)).rejects.toThrow("Paquete no encontrado");
    });
  });

  describe("getPorCerrarse", () => {
    const paqueteCrudo = {
      id_paquete_publicado: 1,
      nombre: "Paquete cerca de cerrar",
      tipo: "SINERGICO",
      cant_usuarios_registrados: 0,
      cant_productos_reservados: 0,
      monto_total: 0,
      pedidos: [
        {
          estadoId: 2,
          usuario: { id: 7 },
          monto_total: 1500,
          detalles: [{ cantidad: 3 }],
        },
      ],
    };

    it("debería pedir sólo paquetes activos y no archivados", async () => {
      const { mockPaquetePublicadoFindMany } = require("../../../src/prisma/client").__mocks;
      await service.getPorCerrarse();
      expect(mockPaquetePublicadoFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ estadoId: 1, archivado: false }),
        })
      );
    });

    it("debería acotar la búsqueda a los que cierran dentro de los próximos 30 días", async () => {
      const { mockPaquetePublicadoFindMany } = require("../../../src/prisma/client").__mocks;
      const ahora = new Date("2026-03-01T12:00:00Z");
      jest.useFakeTimers().setSystemTime(ahora);

      const limiteEsperado = new Date("2026-03-01T12:00:00Z");
      limiteEsperado.setDate(limiteEsperado.getDate() + 30);

      await service.getPorCerrarse();

      // La cota inferior no es decorativa: sin el gte, un paquete ACTIVO ya
      // vencido se colaba al home y la card lo mostraba como "Finaliza en
      // Finalizado".
      expect(mockPaquetePublicadoFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ fecha_fin: { gte: ahora, lte: limiteEsperado } }),
        })
      );
      jest.useRealTimers();
    });

    it("debería ordenar por fecha de cierre ascendente", async () => {
      const { mockPaquetePublicadoFindMany } = require("../../../src/prisma/client").__mocks;
      await service.getPorCerrarse();
      expect(mockPaquetePublicadoFindMany).toHaveBeenCalledWith(
        expect.objectContaining({ orderBy: { fecha_fin: "asc" } })
      );
    });

    it("debería retornar un array vacío cuando no hay paquetes por cerrarse", async () => {
      const { mockPaquetePublicadoFindMany } = require("../../../src/prisma/client").__mocks;
      mockPaquetePublicadoFindMany.mockResolvedValue([]);

      const result = await service.getPorCerrarse();

      expect(result).toEqual([]);
    });

    it("debería devolver los paquetes con los campos computados públicos y sin pedidos ni monto_total", async () => {
      const { mockPaquetePublicadoFindMany } = require("../../../src/prisma/client").__mocks;
      mockPaquetePublicadoFindMany.mockResolvedValue([paqueteCrudo]);

      const [result] = await service.getPorCerrarse();

      expect(result).toEqual(
        expect.objectContaining({
          id_paquete_publicado: 1,
          cant_usuarios_registrados: 1,
          cant_productos_reservados: 3,
        })
      );
      expect((result as any).pedidos).toBeUndefined();
      expect((result as any).monto_total).toBeUndefined();
    });
  });

  describe("notificarCompradores", () => {
    const ahora = new Date("2026-09-13T15:00:00.000Z");
    let enviarEmailSpy: jest.SpyInstance;

    beforeEach(() => {
      jest.useFakeTimers();
      jest.setSystemTime(ahora);
      enviarEmailSpy = jest.spyOn(EmailService.prototype, "enviarEmail").mockResolvedValue(true);
    });

    afterEach(() => {
      enviarEmailSpy.mockRestore();
      jest.useRealTimers();
    });

    it("debería lanzar 404 si el paquete no existe", async () => {
      const { mockPaquetePublicadoFindUnique } = require("../../../src/prisma/client").__mocks;
      mockPaquetePublicadoFindUnique.mockResolvedValue(null);

      await expect(service.notificarCompradores(999)).rejects.toMatchObject({
        status: 404,
        message: "Paquete no encontrado",
      });
      expect(enviarEmailSpy).not.toHaveBeenCalled();
    });

    it("debería retornar notificados: 0 sin enviar email ni guardar ultimaNotificacion si no hay compradores activos", async () => {
      const {
        mockPaquetePublicadoFindUnique,
        mockPaquetePublicadoUpdate,
        mockPedidoFindMany,
      } = require("../../../src/prisma/client").__mocks;

      mockPaquetePublicadoFindUnique.mockResolvedValue({
        id_paquete_publicado: 1,
        ultimaNotificacion: null,
        paqueteBase: { nombre: "Pack Tech" },
      });
      mockPedidoFindMany.mockResolvedValue([]);

      const resultado = await service.notificarCompradores(1);

      expect(resultado).toEqual({
        mensaje: "No hay compradores activos para notificar.",
        notificados: 0,
      });
      expect(enviarEmailSpy).not.toHaveBeenCalled();
      expect(mockPaquetePublicadoUpdate).not.toHaveBeenCalled();
    });

    it("debería enviar el email deduplicando destinatarios y guardar ultimaNotificacion cuando nunca se notificó", async () => {
      const {
        mockPaquetePublicadoFindUnique,
        mockPaquetePublicadoUpdate,
        mockPedidoFindMany,
      } = require("../../../src/prisma/client").__mocks;

      mockPaquetePublicadoFindUnique.mockResolvedValue({
        id_paquete_publicado: 10,
        ultimaNotificacion: null,
        paqueteBase: { nombre: "Pack Tech" },
      });
      mockPedidoFindMany.mockResolvedValue([
        { usuario: { email: "ana@test.com" } },
        { usuario: { email: "juan@test.com" } },
        { usuario: { email: "ana@test.com" } },
      ]);

      const resultado = await service.notificarCompradores(10);

      expect(enviarEmailSpy).toHaveBeenCalledWith({
        para: ["ana@test.com", "juan@test.com"],
        asunto: "Aviso sobre tu pedido - Pack Tech",
        template: "comprador-aviso-cierre",
        context: { nombrePaquete: "Pack Tech" },
      });
      expect(mockPaquetePublicadoUpdate).toHaveBeenCalledWith({
        where: { id_paquete_publicado: 10 },
        data: { ultimaNotificacion: ahora },
      });
      expect(resultado).toEqual({
        mensaje: "Notificación enviada correctamente.",
        notificados: 2,
      });
    });

    it("debería rechazar con 429 indicando horas y minutos restantes si no pasaron 24h", async () => {
      const {
        mockPaquetePublicadoFindUnique,
        mockPaquetePublicadoUpdate,
      } = require("../../../src/prisma/client").__mocks;

      // Notificado hace 18 h 37 min → faltan 5 h 23 min
      const hace18h37m = new Date(ahora.getTime() - (18 * 60 + 37) * 60 * 1000);
      mockPaquetePublicadoFindUnique.mockResolvedValue({
        id_paquete_publicado: 10,
        ultimaNotificacion: hace18h37m,
        paqueteBase: { nombre: "Pack Tech" },
      });

      await expect(service.notificarCompradores(10)).rejects.toMatchObject({
        status: 429,
        message: "Podés volver a notificar en 5 h 23 min",
      });
      expect(enviarEmailSpy).not.toHaveBeenCalled();
      expect(mockPaquetePublicadoUpdate).not.toHaveBeenCalled();
    });

    it("debería rechazar con 429 mostrando solo minutos cuando falta menos de 1 hora", async () => {
      const { mockPaquetePublicadoFindUnique } = require("../../../src/prisma/client").__mocks;

      // Notificado hace 23 h 15 min → faltan 45 min
      const hace23h15m = new Date(ahora.getTime() - (23 * 60 + 15) * 60 * 1000);
      mockPaquetePublicadoFindUnique.mockResolvedValue({
        id_paquete_publicado: 10,
        ultimaNotificacion: hace23h15m,
        paqueteBase: { nombre: "Pack Tech" },
      });

      await expect(service.notificarCompradores(10)).rejects.toMatchObject({
        status: 429,
        message: "Podés volver a notificar en 45 min",
      });
      expect(enviarEmailSpy).not.toHaveBeenCalled();
    });

    it("debería permitir notificar nuevamente cuando ya pasaron al menos 24 horas", async () => {
      const {
        mockPaquetePublicadoFindUnique,
        mockPaquetePublicadoUpdate,
        mockPedidoFindMany,
      } = require("../../../src/prisma/client").__mocks;

      const hace24h = new Date(ahora.getTime() - 24 * 60 * 60 * 1000);
      mockPaquetePublicadoFindUnique.mockResolvedValue({
        id_paquete_publicado: 10,
        ultimaNotificacion: hace24h,
        paqueteBase: { nombre: "Pack Tech" },
      });
      mockPedidoFindMany.mockResolvedValue([{ usuario: { email: "ana@test.com" } }]);

      const resultado = await service.notificarCompradores(10);

      expect(enviarEmailSpy).toHaveBeenCalledTimes(1);
      expect(mockPaquetePublicadoUpdate).toHaveBeenCalledWith({
        where: { id_paquete_publicado: 10 },
        data: { ultimaNotificacion: ahora },
      });
      expect(resultado).toEqual({
        mensaje: "Notificación enviada correctamente.",
        notificados: 1,
      });
    });

    it("debería lanzar 503 y NO guardar ultimaNotificacion si enviarEmail falla (devuelve false)", async () => {
      const {
        mockPaquetePublicadoFindUnique,
        mockPaquetePublicadoUpdate,
        mockPedidoFindMany,
      } = require("../../../src/prisma/client").__mocks;

      mockPaquetePublicadoFindUnique.mockResolvedValue({
        id_paquete_publicado: 10,
        ultimaNotificacion: null,
        paqueteBase: { nombre: "Pack Tech" },
      });
      mockPedidoFindMany.mockResolvedValue([{ usuario: { email: "ana@test.com" } }]);
      enviarEmailSpy.mockResolvedValue(false);

      await expect(service.notificarCompradores(10)).rejects.toMatchObject({
        status: 503,
        message: "No se pudo enviar la notificación por correo. Intentá nuevamente más tarde.",
      });
      expect(mockPaquetePublicadoUpdate).not.toHaveBeenCalled();
    });
  });

  describe("privacidad PII en consultas públicas", () => {
    const paqueteConPedidos = {
      id_paquete_publicado: 1,
      nombre: "Pack Público",
      tipo: "SINERGICO",
      cant_usuarios_registrados: 0,
      cant_productos_reservados: 0,
      monto_total: 0,
      descuento: 10,
      pedidos: [
        {
          id_pedido: 101,
          estadoId: ESTADO_PEDIDO.PAGADO,
          usuarioId: 7,
          usuario: { id: 7, nombre: "Ana Secreta", email: "ana@privado.com" },
          monto_total: 1500,
          detalles: [{ cantidad: 2 }],
        },
      ],
    };

    it("getAll omite pedidos y monto_total pero conserva las métricas públicas computadas", async () => {
      const { mockPaquetePublicadoFindMany } = require("../../../src/prisma/client").__mocks;
      mockPaquetePublicadoFindMany.mockResolvedValue([paqueteConPedidos]);

      const [resultado] = await service.getAll();

      expect((resultado as any).pedidos).toBeUndefined();
      expect((resultado as any).monto_total).toBeUndefined();
      expect(resultado.cant_usuarios_registrados).toBe(1);
      expect(resultado.cant_productos_reservados).toBe(2);
    });

    it("getPorCerrarse omite pedidos de terceros", async () => {
      const { mockPaquetePublicadoFindMany } = require("../../../src/prisma/client").__mocks;
      mockPaquetePublicadoFindMany.mockResolvedValue([paqueteConPedidos]);

      const [resultado] = await service.getPorCerrarse();

      expect((resultado as any).pedidos).toBeUndefined();
      expect(resultado.cant_productos_reservados).toBe(2);
    });

    it("getById (público, incluirPedidos=false) omite pedidos y conserva métricas computadas", async () => {
      const { mockPaquetePublicadoFindUnique } = require("../../../src/prisma/client").__mocks;
      mockPaquetePublicadoFindUnique.mockResolvedValue(paqueteConPedidos);

      const resultado = await service.getById(1, false);

      expect((resultado as any).pedidos).toBeUndefined();
      expect((resultado as any).cant_usuarios_registrados).toBe(1);
      expect((resultado as any).cant_productos_reservados).toBe(2);
    });

    it("getById (admin, incluirPedidos=true) incluye pedidos mapeados para gestión", async () => {
      const { mockPaquetePublicadoFindUnique } = require("../../../src/prisma/client").__mocks;
      mockPaquetePublicadoFindUnique.mockResolvedValue(paqueteConPedidos);

      const resultado = await service.getById(1, true);

      expect((resultado as any).pedidos).toHaveLength(1);
      expect((resultado as any).pedidos[0].usuario.email).toBe("ana@privado.com");
      expect((resultado as any).pedidos[0].pedidoProductos).toEqual([{ cantidad: 2 }]);
    });

    it("getRelacionados no pide ni expone pedidos", async () => {
      const { mockPaquetePublicadoFindUnique, mockPaquetePublicadoFindMany } =
        require("../../../src/prisma/client").__mocks;
      mockPaquetePublicadoFindUnique.mockResolvedValue({
        id_paquete_publicado: 1,
        paqueteBase: { categoria_id: 2 },
      });
      mockPaquetePublicadoFindMany.mockResolvedValue([
        { id_paquete_publicado: 2, cant_usuarios_registrados: 5, cant_productos: 10 },
      ]);

      await service.getRelacionados(1);

      const includeArg = mockPaquetePublicadoFindMany.mock.calls[0][0].include;
      expect(includeArg.pedidos).toBeUndefined();
    });
  });

  describe("exportarFabrica y exportarLogistica — consistencia de estados (T-054)", () => {
    const crearDetalle = (cantidad: number) => [
      {
        productoId: 10,
        cantidad,
        producto: { nombre: "Prod A", marca: { nombre: "M1" } },
        variante: { sku: "SKU-A", opciones: [] },
      },
    ];

    const mockPaqueteReportes = {
      id_paquete_publicado: 5,
      paqueteBase: { nombre: "Pack Enérgico" },
      pedidos: [
        {
          id_pedido: 1,
          estadoId: ESTADO_PEDIDO.PAGADO,
          estado: { nombre: "Pagado" },
          usuario: {
            nombre: "Ana Pagado",
            telefono: "1155551111",
            email: "ana@test.com",
            direccion: {
              calle: "Av. Santa Fe",
              numero: 1234,
              piso: null,
              departamento: null,
              localidad: { nombre: "Palermo" },
            },
          },
          detalles: crearDetalle(2),
        },
        {
          id_pedido: 2,
          estadoId: ESTADO_PEDIDO.RESERVADO,
          estado: { nombre: "Reservado" },
          usuario: { nombre: "Juan Reservado", telefono: "222", email: "juan@test.com", direccion: null },
          detalles: crearDetalle(3),
        },
        {
          id_pedido: 3,
          estadoId: ESTADO_PEDIDO.EN_PREPARACION,
          estado: { nombre: "En preparación" },
          usuario: { nombre: "Mia Preparacion", telefono: "666", email: "mia@test.com", direccion: null },
          detalles: crearDetalle(4),
        },
        {
          id_pedido: 4,
          estadoId: ESTADO_PEDIDO.EN_CAMINO,
          estado: { nombre: "En camino" },
          usuario: { nombre: "Leo Camino", telefono: "777", email: "leo@test.com", direccion: null },
          detalles: crearDetalle(5),
        },
        {
          id_pedido: 5,
          estadoId: ESTADO_PEDIDO.RECIBIDO,
          estado: { nombre: "Recibido" },
          usuario: { nombre: "Eva Recibido", telefono: "888", email: "eva@test.com", direccion: null },
          detalles: crearDetalle(6),
        },
        {
          id_pedido: 6,
          estadoId: ESTADO_PEDIDO.CANCELADO,
          estado: { nombre: "Cancelado" },
          usuario: { nombre: "Pedro Cancelado", telefono: "333", email: "pedro@test.com", direccion: null },
          detalles: crearDetalle(99),
        },
        {
          id_pedido: 7,
          estadoId: ESTADO_PEDIDO.PENDIENTE,
          estado: { nombre: "Pendiente" },
          usuario: { nombre: "Sofi Pendiente", telefono: "444", email: "sofi@test.com", direccion: null },
          detalles: crearDetalle(50),
        },
        {
          id_pedido: 8,
          estadoId: ESTADO_PEDIDO.REEMBOLSADO,
          estado: { nombre: "Reembolsado" },
          usuario: { nombre: "Luis Reembolso", telefono: "555", email: "luis@test.com", direccion: null },
          detalles: crearDetalle(40),
        },
      ],
    };

    const CANTIDAD_ESPERADA = 2 + 3 + 4 + 5 + 6; // 20 unidades activas (sin 99 + 50 + 40)

    it("incluye un pedido por cada estado definido en ESTADO_PEDIDO", () => {
      const estadosMock = mockPaqueteReportes.pedidos.map((p) => p.estadoId).sort((a, b) => a - b);
      const estadosDefinidos = Object.values(ESTADO_PEDIDO).sort((a, b) => a - b);
      expect(estadosMock).toEqual(estadosDefinidos);
    });

    it("exportarFabrica incluye solo estados activos y excluye PENDIENTE, REEMBOLSADO y CANCELADO", async () => {
      const { mockPaquetePublicadoFindUnique } = require("../../../src/prisma/client").__mocks;
      mockPaquetePublicadoFindUnique.mockResolvedValue(mockPaqueteReportes);

      const buffer = await service.exportarFabrica(5);
      const wb = XLSX.read(buffer, { type: "buffer" });
      const rows = XLSX.utils.sheet_to_json<any[]>(wb.Sheets["Consolidado"], { header: 1 });

      const filaCantidadPedidos = rows.find((r) => r[0] === "Pedidos Aprobados");
      expect(filaCantidadPedidos?.[1]).toBe(5);

      const filaSku = rows.find((r) => r[0] === "SKU-A");
      expect(filaSku?.[4]).toBe(CANTIDAD_ESPERADA);
    });

    it("exportarLogistica excluye PENDIENTE, REEMBOLSADO y CANCELADO y etiqueta los 5 estados activos", async () => {
      const { mockPaquetePublicadoFindUnique } = require("../../../src/prisma/client").__mocks;
      mockPaquetePublicadoFindUnique.mockResolvedValue(mockPaqueteReportes);

      const buffer = await service.exportarLogistica(5);
      const wb = XLSX.read(buffer, { type: "buffer" });
      const rows = XLSX.utils.sheet_to_json<any[]>(wb.Sheets["Logistica"], { header: 1 });

      const filaCantidadPedidos = rows.find((r) => r[0] === "Pedidos Aprobados");
      expect(filaCantidadPedidos?.[1]).toBe(5);

      const compradores = rows.map((r) => r[1]);
      expect(compradores).toContain("Ana Pagado");
      expect(compradores).toContain("Juan Reservado");
      expect(compradores).toContain("Mia Preparacion");
      expect(compradores).toContain("Leo Camino");
      expect(compradores).toContain("Eva Recibido");
      expect(compradores).not.toContain("Pedro Cancelado");
      expect(compradores).not.toContain("Sofi Pendiente");
      expect(compradores).not.toContain("Luis Reembolso");

      const filaPagado = rows.find((r) => r[1] === "Ana Pagado");
      expect(filaPagado?.[4]).toBe("Av. Santa Fe 1234, Palermo");
      expect(filaPagado?.[9]).toBe("Pagado");

      expect(rows.find((r) => r[1] === "Juan Reservado")?.[9]).toBe("Reservado");
      expect(rows.find((r) => r[1] === "Mia Preparacion")?.[9]).toBe("En preparación");
      expect(rows.find((r) => r[1] === "Leo Camino")?.[9]).toBe("En camino");
      expect(rows.find((r) => r[1] === "Eva Recibido")?.[9]).toBe("Recibido");
    });

    it("exportarFabrica y exportarLogistica cuentan exactamente las mismas unidades y pedidos con un pedido en cada estado", async () => {
      const { mockPaquetePublicadoFindUnique } = require("../../../src/prisma/client").__mocks;
      mockPaquetePublicadoFindUnique.mockResolvedValue(mockPaqueteReportes);

      const bufferFabrica = await service.exportarFabrica(5);
      const wbFabrica = XLSX.read(bufferFabrica, { type: "buffer" });
      const rowsFabrica = XLSX.utils.sheet_to_json<any[]>(wbFabrica.Sheets["Consolidado"], { header: 1 });
      const headerFabricaIdx = rowsFabrica.findIndex((r) => r[0] === "SKU");
      const totalUnidadesFabrica = rowsFabrica
        .slice(headerFabricaIdx + 1)
        .filter((r) => typeof r[4] === "number")
        .reduce((acc, r) => acc + r[4], 0);
      const pedidosFabrica = rowsFabrica.find((r) => r[0] === "Pedidos Aprobados")?.[1];

      const bufferLogistica = await service.exportarLogistica(5);
      const wbLogistica = XLSX.read(bufferLogistica, { type: "buffer" });
      const rowsLogistica = XLSX.utils.sheet_to_json<any[]>(wbLogistica.Sheets["Logistica"], { header: 1 });
      const headerLogisticaIdx = rowsLogistica.findIndex((r) => r[0] === "ID Pedido");
      const totalUnidadesLogistica = rowsLogistica
        .slice(headerLogisticaIdx + 1)
        .filter((r) => typeof r[8] === "number")
        .reduce((acc, r) => acc + r[8], 0);
      const pedidosLogistica = rowsLogistica.find((r) => r[0] === "Pedidos Aprobados")?.[1];

      expect(pedidosFabrica).toBe(5);
      expect(pedidosLogistica).toBe(pedidosFabrica);
      expect(totalUnidadesFabrica).toBe(CANTIDAD_ESPERADA);
      expect(totalUnidadesLogistica).toBe(totalUnidadesFabrica);
    });
  });
});
