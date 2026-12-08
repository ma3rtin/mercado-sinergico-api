import { PaquetePublicadoController } from "../../../src/controllers/paquetePublicado.controller";
import { PaquetePublicadoService } from "../../../src/services/paquetePublicado.service";

// asyncHandler no devuelve la promesa del handler, así que hay que dejar
// correr la microtask antes de asertar sobre res/next.
const flush = () => new Promise((resolve) => setImmediate(resolve));

describe("PaquetePublicadoController", () => {
  let service: PaquetePublicadoService;
  let controller: PaquetePublicadoController;
  let req: any;
  let res: any;
  let next: jest.Mock;

  beforeEach(() => {
    service = {
      getPorCerrarse: jest.fn().mockResolvedValue([]),
    } as any;

    controller = new PaquetePublicadoController(service);

    req = {};
    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
    next = jest.fn();
  });

  describe("getPorCerrarse", () => {
    it("debería responder 200 con los paquetes encontrados", async () => {
      const paquetes = [{ id_paquete_publicado: 1 }, { id_paquete_publicado: 2 }];
      (service.getPorCerrarse as jest.Mock).mockResolvedValue(paquetes);

      controller.getPorCerrarse(req, res, next);
      await flush();

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(paquetes);
      expect(next).not.toHaveBeenCalled();
    });

    it("debería responder 200 con un array vacío cuando no hay paquetes por cerrarse", async () => {
      (service.getPorCerrarse as jest.Mock).mockResolvedValue([]);

      controller.getPorCerrarse(req, res, next);
      await flush();

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith([]);
      // "sin resultados" no es un error: el front tiene que poder distinguir
      // una lista vacía de una falla real para mostrar su estado vacío.
      expect(next).not.toHaveBeenCalled();
    });

    it("debería delegar en next() si el servicio falla", async () => {
      const error = new Error("se cayó la base");
      (service.getPorCerrarse as jest.Mock).mockRejectedValue(error);

      controller.getPorCerrarse(req, res, next);
      await flush();

      expect(next).toHaveBeenCalledWith(error);
      expect(res.json).not.toHaveBeenCalled();
    });
  });

  describe("getByProductId", () => {
    it.each(["abc", "1.5"])(
      "responde 400 con un id inválido (%s) sin llegar al service",
      async (id) => {
        req.params = { id };
        (service as any).getByProductId = jest.fn();

        await controller.getByProductId(req, res, next);

        expect(res.status).toHaveBeenCalledWith(400);
        expect((service as any).getByProductId).not.toHaveBeenCalled();
      }
    );

    it("responde 200 con los paquetes del producto para un id válido", async () => {
      req.params = { id: "5" };
      (service as any).getByProductId = jest.fn().mockResolvedValue([{ id_paquete_publicado: 1 }]);

      await controller.getByProductId(req, res, next);

      expect((service as any).getByProductId).toHaveBeenCalledWith(5);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith([{ id_paquete_publicado: 1 }]);
    });
  });

  describe("getAll — control de flags de admin", () => {
    beforeEach(() => {
      (service as any).getAll = jest.fn().mockResolvedValue([]);
      (service as any).countAll = jest.fn().mockResolvedValue(0);
      res.setHeader = jest.fn();
    });

    it("rechaza con 403 si un usuario no-admin solicita includeArchived o incluirCerrados", async () => {
      req = {
        query: { includeArchived: "true", incluirCerrados: "true" },
        user: { id: 2, email: "comprador@test.com", rol: "Usuario" },
      };

      controller.getAll(req, res, next);
      await flush();

      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith({ message: "Acceso denegado" });
      expect((service as any).getAll).not.toHaveBeenCalled();
    });

    it("pasa esAdmin = false para consultas públicas sin flags restringidos", async () => {
      req = { query: {} };

      controller.getAll(req, res, next);
      await flush();

      expect((service as any).getAll).toHaveBeenCalledWith(
        undefined,
        undefined,
        false,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        false,
        false
      );
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it("habilita includeArchived, incluirCerrados y esAdmin = true cuando el usuario es Administrador", async () => {
      req = {
        query: { includeArchived: "true", incluirCerrados: "true" },
        user: { id: 1, email: "admin@test.com", rol: "Administrador" },
      };

      controller.getAll(req, res, next);
      await flush();

      expect((service as any).getAll).toHaveBeenCalledWith(
        undefined,
        undefined,
        true,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        true,
        true
      );
    });
  });

  describe("getById — privacidad de pedidos según rol", () => {
    beforeEach(() => {
      (service as any).getById = jest.fn().mockResolvedValue({ id_paquete_publicado: 10 });
    });

    it("pasa incluirPedidos = false cuando el request es anónimo", async () => {
      req = { params: { id: "10" } };

      controller.getById(req, res, next);
      await flush();

      expect((service as any).getById).toHaveBeenCalledWith(10, false);
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it("pasa incluirPedidos = false cuando el request es de un Usuario común", async () => {
      req = { params: { id: "10" }, user: { id: 2, rol: "Usuario" } };

      controller.getById(req, res, next);
      await flush();

      expect((service as any).getById).toHaveBeenCalledWith(10, false);
    });

    it("pasa incluirPedidos = true cuando el request es de un Administrador", async () => {
      req = { params: { id: "10" }, user: { id: 1, rol: "Administrador" } };

      controller.getById(req, res, next);
      await flush();

      expect((service as any).getById).toHaveBeenCalledWith(10, true);
    });
  });
});
