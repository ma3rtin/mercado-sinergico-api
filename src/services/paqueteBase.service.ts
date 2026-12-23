import { PaqueteBaseDTO, TipoPaquete } from '../dtos/paquete/paqueteBase.dto.js';
import { prisma } from '../prisma/client.js';
import { CustomError } from '../errors/custom.error.js';
import { Prisma } from '@prisma/client';

const ORDEN_PAQUETES_BASE: Record<string, Prisma.PaqueteBaseOrderByWithRelationInput> = {
  recientes: { createdAt: 'desc' },
  'a-z': { nombre: 'asc' },
  'z-a': { nombre: 'desc' },
};

const DESEMPATE_PAQUETES_BASE: Prisma.PaqueteBaseOrderByWithRelationInput = {
  id_paquete_base: 'desc',
};

function construirOrderByPaquetesBase(
  orden?: string
): Prisma.PaqueteBaseOrderByWithRelationInput[] {
  const criterio = orden ? ORDEN_PAQUETES_BASE[orden] : undefined;
  return criterio ? [criterio, DESEMPATE_PAQUETES_BASE] : [DESEMPATE_PAQUETES_BASE];
}

export class PaqueteBaseService {
  private prisma = prisma;

  private construirWhere(
    includeArchived = false,
    search?: string,
    tipo?: TipoPaquete
  ): Prisma.PaqueteBaseWhereInput {
    const where: Prisma.PaqueteBaseWhereInput = {};
    if (!includeArchived) {
      where.archivado = false;
    }
    if (search) {
      where.OR = [
        { nombre: { contains: search, mode: 'insensitive' } },
        { descripcion: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (tipo) {
      where.tipo = tipo;
    }
    return where;
  }

  public async getAll(
    includeArchived = false,
    skip?: number,
    take?: number,
    search?: string,
    tipo?: TipoPaquete,
    orden?: string
  ) {
    const where = this.construirWhere(includeArchived, search, tipo);

    return this.prisma.paqueteBase.findMany({
      where,
      ...(skip !== undefined && { skip }),
      ...(take !== undefined && { take }),
      ...(orden !== undefined || skip !== undefined || take !== undefined
        ? { orderBy: construirOrderByPaquetesBase(orden) }
        : {}),
      include: {
        productos: {
          include: { producto: true },
        },
      },
    });
  }

  public async countAll(
    includeArchived = false,
    search?: string,
    tipo?: TipoPaquete
  ): Promise<number> {
    const where = this.construirWhere(includeArchived, search, tipo);
    return this.prisma.paqueteBase.count({ where });
  }

  public async getById(id: number) {
    const paquete = await this.prisma.paqueteBase.findUnique({
      where: { id_paquete_base: id },
      include: {
        productos: {
          include: { producto: true },
        },
      },
    });

    if (!paquete) {
      throw new CustomError(`Paquete con id=${id} no encontrado`, 404);
    }

    return paquete;
  }

  public async create(data: PaqueteBaseDTO) {
    return this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const categoria = await tx.categoria.findUnique({
        where: { id_categoria: data.categoria_id },
      });

      if (!categoria) {
        throw new CustomError('La categoría no existe', 400);
      }

      // Validar existencia de productos y que no estén archivados
      if (data.productos?.length) {
        const productosExistentes = await tx.producto.findMany({
          where: {
            id_producto: { in: data.productos },
          },
          select: { id_producto: true, nombre: true, archivado: true },
        });

        if (productosExistentes.length !== data.productos.length) {
          throw new CustomError(
            'Uno o más productos seleccionados no existen.',
            400
          );
        }

        const productosArchivados = productosExistentes.filter((p) => p.archivado);
        if (productosArchivados.length > 0) {
          const nombres = productosArchivados.map((p) => p.nombre).join(', ');
          throw new CustomError(
            `No se pueden agregar productos archivados a un paquete base: ${nombres}`,
            400
          );
        }
      }

      // Validar tipo de paquete base y composición de productos
      if (data.tipo === 'ENERGICO' && data.productos?.length) {
        const productosIncompatibles = await tx.producto.findMany({
          where: {
            id_producto: { in: data.productos },
            OR: [
              { tipo: { not: 'ENERGICO' } },
              { tipo: null }
            ]
          },
          select: { nombre: true }
        });

        if (productosIncompatibles.length > 0) {
          const nombres = productosIncompatibles.map(p => p.nombre).join(', ');
          throw new CustomError(
            `Un paquete de tipo ENÉRGICO solo puede contener productos de tipo ENÉRGICO. Los siguientes productos no son válidos: ${nombres}`,
            400
          );
        }
      }

      if (data.tipo === 'SINERGICO' && data.productos?.length) {
        const productosIncompatibles = await tx.producto.findMany({
          where: {
            id_producto: { in: data.productos },
            tipo: 'ENERGICO',
          },
          select: { nombre: true }
        });

        if (productosIncompatibles.length > 0) {
          const nombres = productosIncompatibles.map(p => p.nombre).join(', ');
          throw new CustomError(
            `Un paquete de tipo SINÉRGICO solo puede contener productos de tipo SINÉRGICO. Los siguientes productos no son válidos: ${nombres}`,
            400
          );
        }
      }

      const paqueteCreado = await tx.paqueteBase.create({
        data: {
          nombre: data.nombre,
          descripcion: data.descripcion,
          imagen_url: data.imagen_url,
          tipo: data.tipo || TipoPaquete.SINERGICO,
          categoria: {
            connect: { id_categoria: data.categoria_id },
          },
          ...(data.marcaId && {
            marca: {
              connect: { id_marca: data.marcaId },
            },
          }),
        },
      });

      if (data.productos?.length) {
        await tx.paqueteBaseProducto.createMany({
          data: data.productos.map((productoId) => ({
            productoId,
            paqueteBaseId: paqueteCreado.id_paquete_base,
          })),
        });
      }

      return paqueteCreado;
    });
  }

  private async validarProductosParaTipo(
    productosId: number[],
    tipo?: 'ENERGICO' | 'SINERGICO' | null
  ): Promise<void> {
    if (productosId.some((id) => !Number.isInteger(id) || id <= 0)) {
      throw new CustomError('Los productosId deben ser enteros positivos', 400);
    }

    if (new Set(productosId).size !== productosId.length) {
      throw new CustomError('La lista de productos no puede contener duplicados', 400);
    }

    if (productosId.length === 0) return;

    const productosExistentes = await this.prisma.producto.findMany({
      where: {
        id_producto: { in: productosId },
      },
      select: { id_producto: true, nombre: true, archivado: true },
    });

    if (productosExistentes.length !== productosId.length) {
      throw new CustomError(
        'Uno o más productos seleccionados no existen.',
        400
      );
    }

    const productosArchivados = productosExistentes.filter((p) => p.archivado);
    if (productosArchivados.length > 0) {
      const nombres = productosArchivados.map((p) => p.nombre).join(', ');
      throw new CustomError(
        `No se pueden agregar productos archivados a un paquete base: ${nombres}`,
        400
      );
    }

    if (tipo === 'ENERGICO') {
      const incompatibles = await this.prisma.producto.findMany({
        where: {
          id_producto: { in: productosId },
          OR: [{ tipo: { not: 'ENERGICO' } }, { tipo: null }],
        },
        select: { nombre: true },
      });

      if (incompatibles.length > 0) {
        const nombres = incompatibles.map((p) => p.nombre).join(', ');
        throw new CustomError(
          `Un paquete ENÉRGICO solo puede contener productos ENÉRGICOS. Incompatibles: ${nombres}`,
          400
        );
      }
    }

    if (tipo === 'SINERGICO') {
      const incompatibles = await this.prisma.producto.findMany({
        where: {
          id_producto: { in: productosId },
          tipo: 'ENERGICO',
        },
        select: { nombre: true },
      });

      if (incompatibles.length > 0) {
        const nombres = incompatibles.map((p) => p.nombre).join(', ');
        throw new CustomError(
          `Un paquete SINÉRGICO solo puede contener productos SINÉRGICOS. Incompatibles: ${nombres}`,
          400
        );
      }
    }
  }

  public async update(id: number, data: PaqueteBaseDTO) {
    if (data.categoria_id) {
      const categoria = await this.prisma.categoria.findUnique({
        where: { id_categoria: data.categoria_id },
      });

      if (!categoria) {
        throw new CustomError('La categoría no existe', 400);
      }
    }

    const updateData = {
      nombre: data.nombre,
      descripcion: data.descripcion,
      imagen_url: data.imagen_url,
      tipo: data.tipo,
      categoria: {
        connect: { id_categoria: data.categoria_id },
      },
      ...(data.marcaId !== undefined && {
        marca: data.marcaId
          ? { connect: { id_marca: data.marcaId } }
          : { disconnect: true },
      }),
    };

    // Si llegan productos en el payload, validar contra el tipo efectivo (del payload
    // o el guardado si no se cambia) y actualizar paquete + productos en una sola transacción.
    if (data.productos !== undefined) {
      const paqueteActual = await this.prisma.paqueteBase.findUnique({
        where: { id_paquete_base: id },
        select: { id_paquete_base: true, tipo: true },
      });

      if (!paqueteActual) {
        throw new CustomError(`Paquete con id=${id} no encontrado`, 404);
      }

      const tipoEfectivo = data.tipo ?? paqueteActual.tipo;
      await this.validarProductosParaTipo(data.productos, tipoEfectivo);

      return await this.prisma.$transaction(async (tx) => {
        const paqueteActualizado = await tx.paqueteBase.update({
          where: { id_paquete_base: id },
          data: updateData,
        });

        await tx.paqueteBaseProducto.deleteMany({
          where: { paqueteBaseId: id },
        });

        if (data.productos && data.productos.length > 0) {
          await tx.paqueteBaseProducto.createMany({
            data: data.productos.map((productoId) => ({
              paqueteBaseId: id,
              productoId,
            })),
          });
        }

        return paqueteActualizado;
      });
    }

    // Sin lista de productos en el payload: validar el nuevo tipo contra los productos ya vinculados
    if (data.tipo === 'ENERGICO') {
      const productosVinculados = await this.prisma.paqueteBaseProducto.findMany({
        where: { paqueteBaseId: id },
        select: { productoId: true },
      });
      const idsProductos = productosVinculados.map((pv) => pv.productoId);

      if (idsProductos.length > 0) {
        const productosIncompatibles = await this.prisma.producto.findMany({
          where: {
            id_producto: { in: idsProductos },
            OR: [{ tipo: { not: 'ENERGICO' } }, { tipo: null }],
          },
          select: { nombre: true },
        });

        if (productosIncompatibles.length > 0) {
          const nombres = productosIncompatibles.map((p) => p.nombre).join(', ');
          throw new CustomError(
            `No se puede cambiar el tipo a ENÉRGICO: el paquete contiene productos incompatibles de tipo SINÉRGICO: ${nombres}`,
            400
          );
        }
      }
    }

    if (data.tipo === 'SINERGICO') {
      const productosVinculados = await this.prisma.paqueteBaseProducto.findMany({
        where: { paqueteBaseId: id },
        select: { productoId: true },
      });
      const idsProductos = productosVinculados.map((pv) => pv.productoId);

      if (idsProductos.length > 0) {
        const productosIncompatibles = await this.prisma.producto.findMany({
          where: {
            id_producto: { in: idsProductos },
            tipo: 'ENERGICO',
          },
          select: { nombre: true },
        });

        if (productosIncompatibles.length > 0) {
          const nombres = productosIncompatibles.map((p) => p.nombre).join(', ');
          throw new CustomError(
            `No se puede cambiar el tipo a SINÉRGICO: el paquete contiene productos incompatibles de tipo ENÉRGICO: ${nombres}`,
            400
          );
        }
      }
    }

    try {
      return await this.prisma.paqueteBase.update({
        where: { id_paquete_base: id },
        data: updateData,
      });
    } catch {
      throw new CustomError(`Paquete con id=${id} no encontrado`, 404);
    }
  }

  public async delete(id: number) {
    return this.archivar(id, true);
  }

  public async archivar(id: number, archivado: boolean) {
    const paquete = await this.prisma.paqueteBase.findUnique({
      where: { id_paquete_base: id },
    });
    if (!paquete) {
      throw new CustomError('Paquete base no encontrado', 404);
    }
    return this.prisma.paqueteBase.update({
      where: { id_paquete_base: id },
      data: { archivado },
    });
  }

  // Endpoi
  public async agregarProductos(params: { paqueteBaseId: number; productosId: number[] }) {
    return this.sincronizarProductos(params.paqueteBaseId, params.productosId);
  }
  /**
   * Reemplaza la lista completa de productos de un paquete base.
   * Elimina todas las asociaciones existentes y crea las nuevas en una sola transacción.
   * Permite productosId vacío para dejar el paquete sin productos.
   */
   public async sincronizarProductos(paqueteBaseId: number, productosId: number[]) {
    if (productosId.some((id) => !Number.isInteger(id) || id <= 0)) {
      throw new CustomError('Los productosId deben ser enteros positivos', 400);
    }

    if (new Set(productosId).size !== productosId.length) {
      throw new CustomError('La lista de productos no puede contener duplicados', 400);
    }

    const paquete = await this.prisma.paqueteBase.findUnique({
      where: { id_paquete_base: paqueteBaseId },
    });

    if (!paquete) {
      throw new CustomError('Paquete no encontrado', 404);
    }

    await this.validarProductosParaTipo(productosId, paquete.tipo);

    await this.prisma.$transaction(async (tx) => {
      await tx.paqueteBaseProducto.deleteMany({
        where: { paqueteBaseId },
      });

      if (productosId.length > 0) {
        await tx.paqueteBaseProducto.createMany({
          data: productosId.map((productoId) => ({
            paqueteBaseId,
            productoId,
          })),
        });
      }
    });

    const paqueteActualizado = await this.prisma.paqueteBase.findUnique({
      where: { id_paquete_base: paqueteBaseId },
      include: {
        productos: {
          include: { producto: true },
        },
      },
    });

    if (!paqueteActualizado) {
      throw new CustomError('Paquete no encontrado tras sincronizar', 404);
    }

    return paqueteActualizado;
  }

  public async getProductosByPaquete(id: number) {
    const paquete = await this.prisma.paqueteBase.findUnique({
      where: { id_paquete_base: id },
      include: {
        productos: {
          include: {
            producto: {
              include: {
                categoria: true,
                marca: true,
                imagenes: true
              }
            }
          }
        }
      }
    });

    if (!paquete) {
      throw new CustomError('Paquete no encontrado', 404);
    }

    return paquete.productos.map(p => p.producto);
  }

  public async duplicar(id: number) {
    return this.prisma.$transaction(async (tx) => {
      const paqueteOriginal = await tx.paqueteBase.findUnique({
        where: { id_paquete_base: id },
        include: {
          productos: true,
        },
      });

      if (!paqueteOriginal) {
        throw new CustomError(`Paquete con id=${id} no encontrado`, 404);
      }

      const paqueteDuplicado = await tx.paqueteBase.create({
        data: {
          nombre: `${paqueteOriginal.nombre} (Copia)`,
          descripcion: paqueteOriginal.descripcion,
          imagen_url: paqueteOriginal.imagen_url,
          categoria: {
            connect: { id_categoria: paqueteOriginal.categoria_id },
          },
          ...(paqueteOriginal.marcaId && {
            marca: {
              connect: { id_marca: paqueteOriginal.marcaId },
            },
          }),
          tipo: paqueteOriginal.tipo,
        },
      });

      if (paqueteOriginal.productos.length > 0) {
        await tx.paqueteBaseProducto.createMany({
          data: paqueteOriginal.productos.map((p) => ({
            productoId: p.productoId,
            paqueteBaseId: paqueteDuplicado.id_paquete_base,
          })),
        });
      }

      return await tx.paqueteBase.findUnique({
        where: { id_paquete_base: paqueteDuplicado.id_paquete_base },
        include: {
          productos: {
            include: { producto: true },
          },
        },
      });
    });
  }
}
