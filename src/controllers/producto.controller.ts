import { Request, Response } from 'express';
import { ProductoService } from '../services/producto.service.js';
import { ProductoDTO } from '../dtos/producto/producto.dto.js';
import { ImagenService } from '../services/imagen.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { parseEnteroPositivo, parsePrecio } from '../utils/numeros.js';
import { CustomError } from '../errors/custom.error.js';
import { esAdminRequest } from '../utils/auth.js';

export class ProductoController {
  constructor(
    private productoService: ProductoService,
    private imagenService: ImagenService
  ) {}

  // ProductoDTO ya parsea y valida este campo vía @Transform +
  // @IsOpcionesDisponibles cuando la request pasa por validarDto(), así que
  // en producción esto ya llega como objeto. Se mantiene como red de
  // seguridad para cuando el controller se invoca sin pasar por ese
  // middleware (p. ej. tests unitarios que llaman al método directamente).
  private parseOpcionesDisponibles(value: unknown): Record<string, number[]> | undefined {
    if (typeof value !== 'string') {
      return value as Record<string, number[]> | undefined;
    }

    try {
      return JSON.parse(value) as Record<string, number[]>;
    } catch {
      throw new CustomError('El campo "opcionesDisponibles" no es un JSON válido', 400);
    }
  }

  public getProductos = asyncHandler(async (req: Request, res: Response) => {
    const name = req.query.name as string | undefined;
    const esAdmin = esAdminRequest(req);
    if (!esAdmin && req.query.includeArchived === 'true') {
      return res.status(403).json({ message: 'Acceso denegado' });
    }
    const includeArchived = esAdmin && req.query.includeArchived === 'true';

    const pageVal = req.query.page;
    const limitVal = req.query.limit;

    const pageParseado = pageVal !== undefined ? parseEnteroPositivo(pageVal) : undefined;
    if (pageVal !== undefined && pageParseado === null) {
      return res.status(400).json({ message: 'El parámetro "page" debe ser un número entero mayor o igual a 1' });
    }
    const page = pageParseado ?? undefined;

    const limitParseado = limitVal !== undefined ? parseEnteroPositivo(limitVal) : undefined;
    if (limitVal !== undefined && (limitParseado === null || (limitParseado ?? 0) > 100)) {
      return res.status(400).json({ message: 'El parámetro "limit" debe ser un número entero entre 1 y 100' });
    }
    const limit = limitParseado ?? undefined;

    // Filtros opcionales
    const categorias = req.query.categorias
      ? (req.query.categorias as string).split(',').map(parseEnteroPositivo).filter((n): n is number => n !== null)
      : undefined;
    const marcas = req.query.marcas
      ? (req.query.marcas as string).split(',').map(parseEnteroPositivo).filter((n): n is number => n !== null)
      : undefined;
    const zonas = req.query.zonas
      ? (req.query.zonas as string).split(',').map(parseEnteroPositivo).filter((n): n is number => n !== null)
      : undefined;
    const precioMin = req.query.precioMin !== undefined ? parsePrecio(req.query.precioMin) ?? undefined : undefined;
    const precioMax = req.query.precioMax !== undefined ? parsePrecio(req.query.precioMax) ?? undefined : undefined;
    // Un orden desconocido cae al default en vez de responder 400: es un
    // parametro cosmetico y una URL vieja no deberia romper el catalogo.
    const orden = req.query.orden ? (req.query.orden as string) : undefined;

    const skip = page && limit ? (page - 1) * limit : undefined;
    const take = limit;

    const productos = await this.productoService.getAll(
      name,
      skip,
      take,
      includeArchived,
      categorias,
      marcas,
      precioMin,
      precioMax,
      zonas,
      orden
    );

    if (page !== undefined && limit !== undefined) {
      const total = await this.productoService.countAll(
        name,
        includeArchived,
        categorias,
        marcas,
        precioMin,
        precioMax,
        zonas
      );
      res.setHeader('X-Total-Count', total);
      res.setHeader('Access-Control-Expose-Headers', 'X-Total-Count');
    }

    res.status(200).json(productos);
  });

  public getProductoById = asyncHandler(async (req: Request, res: Response) => {
    const id = parseEnteroPositivo(req.params.id);
    if (id === null) {
      return res.status(400).json({ message: 'El id debe ser un número entero mayor o igual a 1' });
    }

    const resultado = await this.productoService.getById(id);
    res.status(200).json(resultado);
  });

  public createProducto = asyncHandler(async (req: Request, res: Response) => {
    const body = req.body;
    const campos = req.files as { [fieldname: string]: Express.Multer.File[] };

    const totalArchivos = (campos?.icono?.length ?? 0) + (campos?.imagenes?.length ?? 0);
    const totalBytes = [...(campos?.icono ?? []), ...(campos?.imagenes ?? [])]
      .reduce((sum, f) => sum + f.buffer.length, 0);
    const memBefore = process.memoryUsage();
    console.log(
      `[createProducto] Archivos recibidos: ${totalArchivos} ` +
      `(icono: ${campos?.icono?.length ?? 0}, imagenes: ${campos?.imagenes?.length ?? 0}), ` +
      `tamaño total: ${(totalBytes / 1024).toFixed(1)} KB, ` +
      `heap: ${(memBefore.heapUsed / 1024 / 1024).toFixed(1)} MB / ${(memBefore.heapTotal / 1024 / 1024).toFixed(1)} MB, ` +
      `rss: ${(memBefore.rss / 1024 / 1024).toFixed(1)} MB`
    );

    const producto: ProductoDTO = {
      nombre: body.nombre,
      descripcion: body.descripcion,
      precio: Number(body.precio),
      marca_id: Number(body.marca_id),
      categoria_id: Number(body.categoria_id),
      peso: body.peso ? Number(body.peso) : undefined,
      altura: body.altura ? Number(body.altura) : undefined,
      ancho: body.ancho ? Number(body.ancho) : undefined,
      profundidad: body.profundidad ? Number(body.profundidad) : undefined,
      stock: body.stock ? Number(body.stock) : undefined,
      plantillaId: body.plantillaId ? Number(body.plantillaId) : undefined,
      tipo: body.tipo || 'SINERGICO',
      opcionesDisponibles: this.parseOpcionesDisponibles(body.opcionesDisponibles),
    };

    if (!campos?.icono?.[0]) {
      return res
        .status(400)
        .json({ message: 'La imagen principal es obligatoria' });
    }

    const todosLosArchivos = [
      campos.icono[0],
      ...(campos?.imagenes || []),
    ];

    const urls = await this.imagenService.subirArchivosEnLotes(todosLosArchivos);
    const memAfter = process.memoryUsage();
    console.log(
      `[createProducto] Imagenes subidas: ${urls.length} URLs, ` +
      `heap: ${(memAfter.heapUsed / 1024 / 1024).toFixed(1)} MB / ${(memAfter.heapTotal / 1024 / 1024).toFixed(1)} MB, ` +
      `rss: ${(memAfter.rss / 1024 / 1024).toFixed(1)} MB`
    );

    const [urlPrincipal, ...urlsAdicionales] = urls;
    producto.imagen_url = urlPrincipal;
    if (campos?.imagenes?.length) {
      producto.imagenes = urlsAdicionales;
    }

    console.log('[createProducto] Guardando producto en base de datos...');
    const dbStart = Date.now();
    const newProducto = await this.productoService.create(producto);
    console.log(
      `[createProducto] Producto creado con ID: ${newProducto.id_producto} en ${Date.now() - dbStart}ms`
    );
    res.status(201).json(newProducto);
  });

  public updateProducto = asyncHandler(async (req: Request, res: Response) => {
    const id = parseInt(req.params.id, 10);
    const producto: ProductoDTO = req.body;
    const files = req.files as { [fieldname: string]: Express.Multer.File[] };

    producto.opcionesDisponibles = this.parseOpcionesDisponibles(producto.opcionesDisponibles);

    if (files?.icono?.[0]) {
      producto.imagen_url = await this.imagenService.uploadToCloudinary(
        files.icono[0].buffer
      );
    }

    if (files?.imagenes?.length) {
      producto.imagenes = await this.imagenService.subirArchivosEnLotes(files.imagenes);
    }

    const updatedProducto = await this.productoService.update(id, producto);
    res.status(200).json(updatedProducto);
  });

  public deleteProducto = asyncHandler(async (req: Request, res: Response) => {
    const id: number = parseInt(req.params.id, 10);
    const deleted = await this.productoService.delete(id);

    res
      .status(200)
      .json({ message: 'Product deleted successfully', deleted });
  });

  public duplicateProducto = asyncHandler(
    async (req: Request, res: Response) => {
      const id: number = parseInt(req.params.id, 10);

      await this.productoService.duplicarProducto(id);

      res.status(200).json({ message: 'Product duplicated successfully' });
    }
  );

  public getProductosFiltrados = asyncHandler(
    async (req: Request, res: Response) => {
      const search = String(req.query.search || '').trim();
      const offset = Number(req.query.offset || 0);
      const limit = Number(req.query.limit || 10);
      const esAdmin = esAdminRequest(req);
      if (!esAdmin && req.query.includeArchived === 'true') {
        return res.status(403).json({ message: 'Acceso denegado' });
      }
      const includeArchived = esAdmin && req.query.includeArchived === 'true';

      const productos = await this.productoService.getAll(
        search.length > 0 ? search : undefined,
        offset,
        limit,
        includeArchived
      );

      res.json(productos);
    }
  );

  public archivarProducto = asyncHandler(async (req: Request, res: Response) => {
    const id = parseInt(req.params.id, 10);
    const { archivado } = req.body;

    if (typeof archivado !== 'boolean') {
      throw new CustomError('El campo "archivado" debe ser un booleano', 400);
    }

    const updated = await this.productoService.archivar(id, archivado);
    res.status(200).json(updated);
  });
}