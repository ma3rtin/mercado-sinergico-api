import { PaqueteController } from "../../../src/controllers/paqueteBase.controller"; 
import { PaqueteBaseService } from "../../../src/services/paqueteBase.service"; 
import { ImagenService } from "../../../src/services/imagen.service";

describe("PaqueteController", () => {
  let service: PaqueteBaseService;
  let controller: PaqueteController;
  let imagenService: ImagenService;
  let req: any;
  let res: any;
  let next: jest.Mock;

  beforeEach(() => {
    service = {
      create: jest.fn().mockResolvedValue({ id_paquete_base: 1, nombre: "Test" }),
      getAll: jest.fn().mockResolvedValue([{ id_paquete_base: 1, nombre: "Test" }]),
      countAll: jest.fn().mockResolvedValue(15),
      getById: jest.fn().mockResolvedValue({ id_paquete_base: 1, nombre: "Test" }),
      update: jest.fn().mockResolvedValue({ id_paquete_base: 1, nombre: "Test Updated" }),
      delete: jest.fn().mockResolvedValue({ id_paquete_base: 1, nombre: "Test" }),
      sincronizarProductos: jest.fn().mockResolvedValue({ id_paquete_base: 1, nombre: "Test" }),
    } as any;
    
    imagenService = {
      uploadToCloudinary: jest.fn().mockResolvedValue("http://cloudinary.com/image.jpg")
    } as any;
    
    controller = new PaqueteController(service, imagenService);
    
    req = { 
      body: {
        nombre: "Test",
        descripcion: "Desc",
        categoria_id: 1,
        marcaId: 1,
        productos: [1, 2, 3],
      },
      file: {
        buffer: Buffer.from("fake-image-data")
      }
    };
    
    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
      setHeader: jest.fn(),
    };

    next = jest.fn();
  });

  it("rechaza con 403 si un usuario no administrador pide includeArchived=true en getAll", async () => {
    req.query = { includeArchived: "true" };
    req.user = { id: 2, rol: "Usuario" };

    await controller.getAll(req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(service.getAll).not.toHaveBeenCalled();
  });

  it("permite includeArchived=true en getAll para Administrador", async () => {
    req.query = { includeArchived: "true" };
    req.user = { id: 1, rol: "Administrador" };

    await controller.getAll(req, res, next);

    expect(service.getAll).toHaveBeenCalledWith(true);
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it("pagina con page/limit, aplica search/tipo/orden y envía header X-Total-Count", async () => {
    req.query = { page: "2", limit: "12", search: "Verano", tipo: "ENERGICO", orden: "a-z" };
    req.user = { id: 1, rol: "Administrador" };

    controller.getAll(req, res, next);
    await new Promise((resolve) => setImmediate(resolve));

    expect(service.getAll).toHaveBeenCalledWith(false, 12, 12, "Verano", "ENERGICO", "a-z");
    expect((service as any).countAll).toHaveBeenCalledWith(false, "Verano", "ENERGICO");
    expect(res.setHeader).toHaveBeenCalledWith("X-Total-Count", 15);
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it("rechaza con 400 si page o limit son inválidos en getAll", async () => {
    req.query = { page: "0", limit: "12" };
    await controller.getAll(req, res, next);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(service.getAll).not.toHaveBeenCalled();

    res.status.mockClear();
    req.query = { page: "1", limit: "200" };
    await controller.getAll(req, res, next);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(service.getAll).not.toHaveBeenCalled();
  });

  it.skip("deberia crear un paquete y devolver estado 201 con el paquete creado", async () => {
    await controller.create(req, res, next);
    
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ id_paquete: 1 }));

  });
});
