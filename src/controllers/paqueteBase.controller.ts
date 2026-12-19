import { Request, Response } from 'express';
import { PaqueteBaseService } from '../services/paqueteBase.service.js';
import { PaqueteBaseDTO, TipoPaquete } from '../dtos/paquete/paqueteBase.dto.js';
import { SincronizarProductosDTO } from '../dtos/paquete/sincronizarProductos.dto.js';
import { ArchivarDTO } from '../dtos/common/archivar.dto.js';
import { ImagenService } from '../services/imagen.service.js';
import { CustomError } from '../errors/custom.error.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { esAdminRequest } from '../utils/auth.js';

export class PaqueteController {
  constructor(
    private paqueteService: PaqueteBaseService,
    private imagenService: ImagenService
  ) { }

  public getAll = asyncHandler(async (req: Request, res: Response) => {
    const esAdmin = esAdminRequest(req);
    if (!esAdmin && req.query.includeArchived === 'true') {
      return res.status(403).json({ message: 'Acceso denegado' });
    }
    const includeArchived = esAdmin && req.query.includeArchived === 'true';
    const paquetes = await this.paqueteService.getAll(includeArchived);
    if (!paquetes) throw new CustomError('Paquetes no encontrados', 404);

    res.status(200).json(paquetes);
  });

  public getById = asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!id) throw new CustomError('Id de paquete no proporcionado', 400);

    const paquete = await this.paqueteService.getById(Number(id));
    if (!paquete) throw new CustomError('Paquete no encontrado', 404);

    res.status(200).json(paquete);
  });

  public create = asyncHandler(async (req: Request, res: Response) => {
    const body = req.body as PaqueteBaseDTO;

    if (!body) {
      throw new CustomError(
        'Datos de formulario no recibidos o body vacío.',
        400
      );
    }

    const productosArray = Array.isArray(body.productos)
      ? body.productos.map((n) => Number(n)).filter((n) => !Number.isNaN(n))
      : [];

    if (productosArray.length === 0) {
      throw new CustomError(
        'El paquete debe contener al menos un producto.',
        400
      );
    }

    const paqueteDto: PaqueteBaseDTO = {
      ...body,
      categoria_id: Number(body.categoria_id),
      marcaId: body.marcaId !== undefined && body.marcaId !== null ? Number(body.marcaId) : body.marcaId,
      productos: productosArray,
      imagen_url: '',
      tipo: body.tipo === TipoPaquete.ENERGICO ? TipoPaquete.ENERGICO : TipoPaquete.SINERGICO,
    };

    if (req.file) {
      const url = await this.imagenService.uploadToCloudinary(req.file.buffer);
      paqueteDto.imagen_url = url;
    } else {
      throw new CustomError('La imagen es obligatoria', 400);
    }

    const paquete = await this.paqueteService.create(paqueteDto);

    if (!paquete) throw new CustomError('Error al crear paquete', 400);

    res.status(201).json(paquete);
  });

  public update = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;

    if (!id) throw new CustomError('Id de paquete no proporcionado', 400);

    const paqueteDto = req.body as PaqueteBaseDTO;
    const paquete = await this.paqueteService.update(Number(id), paqueteDto);

    res.status(200).json(paquete);
  });

  public delete = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;

    if (!id) throw new CustomError('Id de paquete no proporcionado', 400);

    const paquete = await this.paqueteService.delete(Number(id));

    res.status(200).json(paquete);
  });

  public archivar = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;
    const idNum = Number(id);
    if (!id || isNaN(idNum)) throw new CustomError('Id de paquete no proporcionado o inválido', 400);

    const { archivado } = req.body as ArchivarDTO;
    if (typeof archivado !== 'boolean') {
      throw new CustomError('El campo "archivado" debe ser un booleano', 400);
    }

    const result = await this.paqueteService.archivar(idNum, archivado);
    res.status(200).json(result);
  });

  public sincronizarProductos = asyncHandler(async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (isNaN(id)) throw new CustomError('ID de paquete inválido', 400);

    const { productosId = [] } = req.body as SincronizarProductosDTO;

    const paquete = await this.paqueteService.sincronizarProductos(id, productosId);
    res.status(200).json(paquete);
  });

  public getProductosByPaquete = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;

    if (!id) throw new CustomError('Id de paquete no proporcionado', 400);

    const productos = await this.paqueteService.getProductosByPaquete(Number(id));

    res.status(200).json(productos);
  });

  public duplicar = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;

    if (!id) throw new CustomError('Id de paquete no proporcionado', 400);

    const paqueteDuplicado = await this.paqueteService.duplicar(Number(id));

    res.status(201).json(paqueteDuplicado);
  });
}
