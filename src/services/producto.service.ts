import { ProductoDTO } from '../dtos/producto/producto.dto.js';
import { Prisma, Producto, TipoPaquete } from '@prisma/client';
import { prisma } from '../prisma/client.js';
import { CustomError } from '../errors/custom.error.js';
import { ProductoItemListaDTO } from '../dtos/producto/productoItemLista.dto.js';
import { ProductoDetalleRespuestaDTO } from '../dtos/producto/productoDetalleRespuesta.dto.js';
import { generarVariantesEnTransaccion } from './variante-generacion.helper.js';
import { ESTADO_PAQUETE } from '../constants/estado-paquete.js';

type PrismaOrTx = Prisma.TransactionClient | typeof prisma;

const ORDEN_PRODUCTOS: Record<string, Prisma.ProductoOrderByWithRelationInput> = {
  recientes: { createdAt: 'desc' },
  'a-z': { nombre: 'asc' },
  'z-a': { nombre: 'desc' },
  'precio-asc': { precio: 'asc' },
  'precio-desc': { precio: 'desc' },
  'mas-stock': { stock: 'desc' },
  'stock-asc': { stock: 'asc' },
  'stock-desc': { stock: 'desc' },
  'marca-asc': { marca: { nombre: 'asc' } },
  'marca-desc': { marca: { nombre: 'desc' } },
};

// El id como desempate deja la paginacion estable: sin el, dos productos con
// el mismo precio pueden repetirse o saltearse entre paginas.
const DESEMPATE: Prisma.ProductoOrderByWithRelationInput = { id_producto: 'asc' };

function construirOrderBy(orden?: string): Prisma.ProductoOrderByWithRelationInput[] {
  const criterio = orden ? ORDEN_PRODUCTOS[orden] : undefined;
  return criterio ? [criterio, DESEMPATE] : [DESEMPATE];
}

function construirOrderBySql(orden?: string): Prisma.Sql {
  switch (orden) {
    case 'recientes':
      return Prisma.sql`p."createdAt" DESC, p."id_producto" ASC`;
    case 'a-z':
      return Prisma.sql`p."nombre" ASC, p."id_producto" ASC`;
    case 'z-a':
      return Prisma.sql`p."nombre" DESC, p."id_producto" ASC`;
    case 'precio-asc':
      return Prisma.sql`p."precio" ASC, p."id_producto" ASC`;
    case 'precio-desc':
      return Prisma.sql`p."precio" DESC, p."id_producto" ASC`;
    case 'mas-stock':
    case 'stock-desc':
      return Prisma.sql`p."stock" DESC NULLS LAST, p."id_producto" ASC`;
    case 'stock-asc':
      return Prisma.sql`p."stock" ASC NULLS LAST, p."id_producto" ASC`;
    case 'marca-asc':
      return Prisma.sql`m."nombre" ASC NULLS LAST, p."id_producto" ASC`;
    case 'marca-desc':
      return Prisma.sql`m."nombre" DESC NULLS LAST, p."id_producto" ASC`;
    default:
      return Prisma.sql`p."id_producto" ASC`;
  }
}

function escaparPatronLike(valor: string): string {
  return valor.replace(/[\\%_]/g, '\\$&');
}

export class ProductoService {
  private prisma = prisma;

  // Compartido por getAll y countAll: si se desincronizan, el total de la
  // paginación deja de coincidir con lo que realmente se lista.
  private construirWhereProductos(
    name?: string,
    includeArchived = false,
    categorias?: number[],
    marcas?: number[],
    precioMin?: number,
    precioMax?: number,
    tipo?: TipoPaquete
  ): Prisma.ProductoWhereInput {
    const where: Prisma.ProductoWhereInput = {};
    if (name) {
      where.OR = [
        { nombre: { contains: escaparPatronLike(name), mode: 'insensitive' } },
        { descripcion: { contains: escaparPatronLike(name), mode: 'insensitive' } },
        { marca: { nombre: { contains: escaparPatronLike(name), mode: 'insensitive' } } },
        { categoria: { nombre: { contains: escaparPatronLike(name), mode: 'insensitive' } } },
      ];
    }
    if (!includeArchived) {
      where.archivado = false;
    }
    if (categorias && categorias.length > 0) {
      where.categoria_id = { in: categorias };
    }
    if (marcas && marcas.length > 0) {
      where.marca_id = { in: marcas };
    }
    if (precioMin !== undefined || precioMax !== undefined) {
      where.precio = {};
      if (precioMin !== undefined) {
        where.precio.gte = precioMin;
      }
      if (precioMax !== undefined) {
        where.precio.lte = precioMax;
      }
    }
    if (tipo) {
      where.tipo = tipo;
    }
    return where;
  }

  private async obtenerPaginaIdsOrdenadosPorPaquetes(params: {
    name?: string;
    skip?: number;
    take?: number;
    includeArchived: boolean;
    categorias?: number[];
    marcas?: number[];
    precioMin?: number;
    precioMax?: number;
    orden?: string;
    tipo?: TipoPaquete;
    ordenEstricto?: boolean;
  }): Promise<Array<{ id_producto: number; cantPaquetes: number }>> {
    const condiciones: Prisma.Sql[] = [Prisma.sql`TRUE`];

    if (params.name) {
      const patron = `%${escaparPatronLike(params.name)}%`;
      condiciones.push(
        Prisma.sql`(p."nombre" ILIKE ${patron} ESCAPE '\\' OR COALESCE(p."descripcion", '') ILIKE ${patron} ESCAPE '\\' OR COALESCE(m."nombre", '') ILIKE ${patron} ESCAPE '\\' OR COALESCE(c."nombre", '') ILIKE ${patron} ESCAPE '\\')`
      );
    }
    if (!params.includeArchived) {
      condiciones.push(Prisma.sql`p."archivado" = false`);
    }
    if (params.categorias && params.categorias.length > 0) {
      condiciones.push(Prisma.sql`p."categoria_id" IN (${Prisma.join(params.categorias)})`);
    }
    if (params.marcas && params.marcas.length > 0) {
      condiciones.push(Prisma.sql`p."marca_id" IN (${Prisma.join(params.marcas)})`);
    }
    if (params.precioMin !== undefined) {
      condiciones.push(Prisma.sql`p."precio" >= ${params.precioMin}`);
    }
    if (params.precioMax !== undefined) {
      condiciones.push(Prisma.sql`p."precio" <= ${params.precioMax}`);
    }
    if (params.tipo) {
      condiciones.push(Prisma.sql`p."tipo" = CAST(${params.tipo} AS "TipoPaquete")`);
    }

    const ahora = new Date();
    const orderBySecundario = construirOrderBySql(params.orden);
    const orderByFinal = params.ordenEstricto
      ? orderBySecundario
      : Prisma.sql`COUNT(pp."id_paquete_publicado") DESC, ${orderBySecundario}`;
    const limitSql = params.take !== undefined ? Prisma.sql`LIMIT ${params.take}` : Prisma.empty;
    const offsetSql = params.skip !== undefined ? Prisma.sql`OFFSET ${params.skip}` : Prisma.empty;

    return this.prisma.$queryRaw<Array<{ id_producto: number; cantPaquetes: number }>>(Prisma.sql`
      SELECT p."id_producto",
             COUNT(pp."id_paquete_publicado")::int AS "cantPaquetes"
      FROM "Producto" p
      LEFT JOIN "Marca" m
        ON m."id_marca" = p."marca_id"
      LEFT JOIN "Categoria" c
        ON c."id_categoria" = p."categoria_id"
      LEFT JOIN "PaqueteBaseProducto" pbp
        ON pbp."productoId" = p."id_producto"
      LEFT JOIN "PaquetePublicado" pp
        ON pp."paqueteBaseId" = pbp."paqueteBaseId"
       AND pp."estadoId" = ${ESTADO_PAQUETE.ACTIVO}
       AND pp."archivado" = false
       AND pp."fecha_fin" >= ${ahora}
      WHERE ${Prisma.join(condiciones, ' AND ')}
      GROUP BY p."id_producto", m."nombre"
      ORDER BY ${orderByFinal}
      ${limitSql}
      ${offsetSql}
    `);
  }

  public async getAll(
    name?: string,
    skip?: number,
    take?: number,
    includeArchived = false,
    categorias?: number[],
    marcas?: number[],
    precioMin?: number,
    precioMax?: number,
    orden?: string,
    tipo?: TipoPaquete,
    ordenEstricto = false
  ) {
    const esPaginado = skip !== undefined || take !== undefined;
    if (esPaginado && typeof this.prisma.$queryRaw === 'function') {
      const filasPagina = await this.obtenerPaginaIdsOrdenadosPorPaquetes({
        name,
        skip,
        take,
        includeArchived,
        categorias,
        marcas,
        precioMin,
        precioMax,
        orden,
        tipo,
        ordenEstricto,
      });

      if (filasPagina.length === 0) {
        return [];
      }

      const idsPagina = filasPagina.map((f) => Number(f.id_producto));
      const productosPagina = await this.prisma.producto.findMany({
        where: { id_producto: { in: idsPagina } },
        include: {
          categoria: true,
          marca: true,
          _count: {
            select: { variantes: true },
          },
        },
      });

      const productosPorId = new Map(productosPagina.map((p) => [p.id_producto, p]));
      return filasPagina
        .map((fila) => {
          const producto = productosPorId.get(Number(fila.id_producto));
          if (!producto) return null;
          return new ProductoItemListaDTO({
            ...producto,
            variantes: Array.from({ length: producto._count.variantes }),
            cantPaquetes: Number(fila.cantPaquetes ?? 0),
          });
        })
        .filter((dto): dto is ProductoItemListaDTO => dto !== null);
    }

    const where = this.construirWhereProductos(
      name, includeArchived, categorias, marcas, precioMin, precioMax, tipo
    );

    const productos = await this.prisma.producto.findMany({
      where,
      include: {
        categoria: true,
        marca: true,
        // ProductoItemListaDTO sólo lee imagen_url y plantillaId (escalares,
        // ya vienen sin include) y la cantidad de variantes: no hace falta
        // traer las relaciones completas de imagenes/plantilla/variantes.
        _count: {
          select: { variantes: true },
        },
        // Conteo de paquetes publicados ACTIVOS que contienen este producto.
        // Criterio vigente: ACTIVO, no archivado, en vigencia.
        paquetes: {
          select: {
            paqueteBase: {
              select: {
                id_paquete_base: true,
                _count: {
                  select: {
                    publicados: {
                      where: {
                        estadoId: ESTADO_PAQUETE.ACTIVO,
                        archivado: false,
                        fecha_fin: { gte: new Date() },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      orderBy: construirOrderBy(orden),
    });

    const conPaquetes = productos.map((p) => {
      const paquetesActivos = (p.paquetes ?? []).reduce(
        (acc, paq) => acc + (paq.paqueteBase?._count.publicados ?? 0),
        0,
      );
      return {
        dto: new ProductoItemListaDTO({
          ...p,
          variantes: Array.from({ length: p._count.variantes }),
          cantPaquetes: paquetesActivos,
        }),
        cantPaquetes: paquetesActivos,
      };
    });

    if (!ordenEstricto) {
      conPaquetes.sort((a, b) => b.cantPaquetes - a.cantPaquetes);
    }

    const desde = skip ?? 0;
    const hasta = skip !== undefined && take !== undefined ? skip + take : undefined;
    return conPaquetes.slice(desde, hasta).map((r) => r.dto);
  }

  public async countAll(
    name?: string,
    includeArchived = false,
    categorias?: number[],
    marcas?: number[],
    precioMin?: number,
    precioMax?: number,
    tipo?: TipoPaquete
  ): Promise<number> {
    const where = this.construirWhereProductos(
      name, includeArchived, categorias, marcas, precioMin, precioMax, tipo
    );
    return this.prisma.producto.count({ where });
  }

  public async getById(id: number) {
    const paquetesConProducto = await this.prisma.paquetePublicado.findMany({
      where: { paqueteBase: { productos: { some: { productoId: id } } } },
    });

    const producto = await this.prisma.producto.findUnique({
      where: { id_producto: id },
      include: {
        categoria: true,
        marca: true,
        imagenes: true,
        plantilla: {
          include: {
            caracteristicas: {
              include: {
                opciones: true,
              },
            },
          },
        },
        variantes: {
          include: {
            opciones: {
              include: {
                caracteristica: true,
                opcion: true,
              },
            },
          },
        },
      },
    });

    if (!producto) {
      throw new CustomError('Producto no encontrado', 404);
    }

    return new ProductoDetalleRespuestaDTO({
      producto,
      cantPaquetes: paquetesConProducto.length,
    });
  }

  /**
   * Indica si alguna ProductoVariante del producto está referenciada por un
   * PedidoDetalle (es decir, si el producto tiene historial de ventas ligado a
   * sus variantes actuales).
   */
  public async productoTieneVariantesConPedidos(
    productoId: number,
    client: PrismaOrTx = this.prisma
  ): Promise<boolean> {
    const pedidosConVariante = await client.pedidoDetalle.count({
      where: {
        variante: {
          productoId,
        },
      },
    });

    return pedidosConVariante > 0;
  }

  public async create(producto: ProductoDTO): Promise<Producto> {
    const {
      categoria_id,
      marca_id,
      imagenes,
      plantillaId,
      tipo,
      opcionesDisponibles,
      ...rest
    } = producto;

    if (plantillaId && rest.stock !== undefined && rest.stock !== null) {
      throw new CustomError(
        'Los productos con plantilla no pueden tener stock directo. El stock se maneja por variantes.',
        400
      );
    }

    if (!plantillaId && tipo === TipoPaquete.ENERGICO && (rest.stock === undefined || rest.stock === null)) {
      throw new CustomError(
        'Los productos enérgicos sin variantes deben tener stock definido.',
        400
      );
    }

    const categoria = await this.prisma.categoria.findUnique({
      where: { id_categoria: categoria_id },
    });

    if (!categoria) {
      throw new CustomError('Categoria no encontrada', 404);
    }

    return this.prisma.$transaction(
      async (tx) => {
        const productoCreado = await tx.producto.create({
          data: {
            ...rest,
            tipo: tipo || TipoPaquete.SINERGICO,
            categoria: { connect: { id_categoria: categoria_id } },
            marca: { connect: { id_marca: marca_id } },
            plantilla: plantillaId ? { connect: { id: plantillaId } } : undefined,
          },
        });

        if (imagenes && imagenes.length > 0) {
          await tx.productoImagen.createMany({
            data: imagenes.map((url) => ({
              url,
              productoId: productoCreado.id_producto,
            })),
          });
        }

        if (plantillaId && opcionesDisponibles) {
          const productoConPlantilla = await tx.producto.findUnique({
            where: { id_producto: productoCreado.id_producto },
            include: {
              plantilla: { include: { caracteristicas: { include: { opciones: true } } } },
            },
          });

          if (!productoConPlantilla?.plantilla) {
            throw new CustomError('El producto no tiene plantilla asignada', 400);
          }

          await generarVariantesEnTransaccion(tx, productoConPlantilla, opcionesDisponibles);
        }

        const productoFinal = await tx.producto.findUnique({
          where: { id_producto: productoCreado.id_producto },
          include: {
            imagenes: true,
            categoria: true,
            marca: true,
            plantilla: {
              include: {
                caracteristicas: {
                  include: {
                    opciones: true,
                  },
                },
              },
            },
            variantes: {
              include: {
                opciones: { include: { caracteristica: true, opcion: true } },
              },
            },
          },
        });

        if (!productoFinal) {
          throw new CustomError('Error al recuperar el producto recién creado', 500);
        }

        return productoFinal;
      },
      {
        timeout: 20000,
      }
    );
  }

  public async update(id: number, producto: ProductoDTO) {
    const { categoria_id, marca_id, imagenes, plantillaId, tipo, opcionesDisponibles, ...rest } =
      producto;

    if (plantillaId && rest.stock !== undefined && rest.stock !== null) {
      throw new CustomError(
        'Los productos con plantilla no pueden tener stock directo.',
        400
      );
    }

    const data: Prisma.ProductoUpdateInput = {
      ...rest,
      tipo: tipo || undefined,
      categoria: categoria_id
        ? { connect: { id_categoria: categoria_id } }
        : undefined,
      marca: marca_id ? { connect: { id_marca: marca_id } } : undefined,
      plantilla: plantillaId === null 
        ? { disconnect: true } 
        : (plantillaId ? { connect: { id: plantillaId } } : undefined),
    };

    if (imagenes) {
      data.imagenes = {
        deleteMany: {},
        create: imagenes.map((url) => ({ url })),
      };
    }

    return this.prisma.$transaction(
      async (tx) => {
        // SELECT ... FOR UPDATE: toma el lock de la fila ya dentro de la
        // transacción, así un update() concurrente sobre el mismo producto
        // espera a que esta transacción termine en vez de decidir
        // huboCambioPlantilla con un plantillaId que quedó desactualizado.
        const filas = await tx.$queryRaw<{ plantillaId: number | null }[]>`
          SELECT "plantillaId" FROM "Producto" WHERE "id_producto" = ${id} FOR UPDATE
        `;
        const productoActual = filas[0];

        if (!productoActual) {
          throw new CustomError('Producto no encontrado', 404);
        }

        // Cambio de plantilla = el payload trae plantillaId (null para quitarla) y
        // difiere del valor actual en base. plantillaId === undefined → no se tocó,
        // no se compara ni se regenera nada.
        const huboCambioPlantilla =
          plantillaId !== undefined &&
          (plantillaId ?? null) !== (productoActual.plantillaId ?? null);

        if (huboCambioPlantilla) {
          const variantesExistentes = await tx.productoVariante.count({
            where: { productoId: id },
          });

          if (variantesExistentes > 0) {
            const tienePedidos = await this.productoTieneVariantesConPedidos(id, tx);

            if (tienePedidos) {
              throw new CustomError(
                'No se puede cambiar la plantilla: el producto tiene pedidos asociados a sus variantes actuales.',
                409
              );
            }

            // Eliminar las variantes viejas (sus opciones se borran en cascada)
            // para permitir regenerarlas con la nueva plantilla.
            await tx.productoVariante.deleteMany({
              where: { productoId: id },
            });
          }
        }

        const includeRespuesta = {
          imagenes: true,
          variantes: {
            include: {
              opciones: {
                include: {
                  caracteristica: true,
                  opcion: true,
                },
              },
            },
          },
        } as const;

        const productoActualizado = await tx.producto.update({
          where: { id_producto: id },
          data,
          include: includeRespuesta,
        });

        if (!opcionesDisponibles) {
          return productoActualizado;
        }

        // Si hay que generar variantes, el update de arriba ya no las
        // refleja: se necesita un refetch después de generarlas.
        const productoConPlantilla = await tx.producto.findUnique({
          where: { id_producto: id },
          include: {
            plantilla: { include: { caracteristicas: { include: { opciones: true } } } },
          },
        });

        if (!productoConPlantilla?.plantilla) {
          throw new CustomError('El producto no tiene plantilla asignada', 400);
        }

        const variantesActuales = await tx.productoVariante.count({
          where: { productoId: id },
        });

        if (variantesActuales > 0) {
          throw new CustomError(
            'Este producto ya tiene variantes generadas. Elimínalas primero si querés regenerarlas.',
            409
          );
        }

        await generarVariantesEnTransaccion(tx, productoConPlantilla, opcionesDisponibles);

        const productoConVariantesNuevas = await tx.producto.findUnique({
          where: { id_producto: id },
          include: includeRespuesta,
        });

        if (!productoConVariantesNuevas) {
          throw new CustomError('Error al recuperar el producto actualizado', 500);
        }

        return productoConVariantesNuevas;
      },
      {
        timeout: 20000,
      }
    );
  }

  public async delete(id: number) {
    return this.archivar(id, true);
  }

  public async archivar(id: number, archivado: boolean) {
    const producto = await this.prisma.producto.findUnique({
      where: { id_producto: id },
    });
    if (!producto) {
      throw new CustomError('Producto no encontrado', 404);
    }
    return this.prisma.producto.update({
      where: { id_producto: id },
      data: { archivado },
    });
  }

  public async duplicarProducto(id: number) {
    const producto = await this.prisma.producto.findUnique({
      where: { id_producto: id },
      include: {
        imagenes: true,
        variantes: {
          include: {
            opciones: true,
          },
        },
      },
    });

    if (!producto) {
      throw new CustomError('Producto no encontrado', 404);
    }

    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const nuevoProducto = await tx.producto.create({
            data: {
              nombre: `${producto.nombre} (Copia)`,
              descripcion: producto.descripcion,
              precio: producto.precio,
              peso: producto.peso,
              altura: producto.altura,
              ancho: producto.ancho,
              profundidad: producto.profundidad,
              stock: producto.stock,
              tipo: producto.tipo,
              imagen_url: producto.imagen_url,
              plantillaId: producto.plantillaId,
              categoria_id: producto.categoria_id,
              marca_id: producto.marca_id,
            },
          });

          if (producto.imagenes.length > 0) {
            await tx.productoImagen.createMany({
              data: producto.imagenes.map((img) => ({
                url: img.url,
                productoId: nuevoProducto.id_producto,
              })),
            });
          }

          if (producto.variantes.length > 0) {
            // El id del producto nuevo alcanza para hacer único el SKU de la
            // copia, así que no hace falta consultar colisiones ni escalar sufijos.
            const variantesData = producto.variantes.map((variante) => ({
              productoId: nuevoProducto.id_producto,
              sku: variante.sku
                ? `${variante.sku}-COPIA-${nuevoProducto.id_producto}`
                : null,
              stockFisico: variante.stockFisico,
              precioExtra: variante.precioExtra,
              activo: variante.activo,
            }));

            await tx.productoVariante.createMany({ data: variantesData });

            const variantesCreadas = await tx.productoVariante.findMany({
              where: { productoId: nuevoProducto.id_producto },
              orderBy: { id: 'asc' },
            });

            const opcionesData = variantesCreadas.flatMap((nuevaVariante, i) => {
              const original = producto.variantes[i];
              return original.opciones.map((vo) => ({
                varianteId: nuevaVariante.id,
                caracteristicaId: vo.caracteristicaId,
                opcionId: vo.opcionId,
              }));
            });

            if (opcionesData.length > 0) {
              await tx.productoVarianteOpcion.createMany({ data: opcionesData });
            }
          }

          return tx.producto.findUnique({
            where: { id_producto: nuevoProducto.id_producto },
            include: {
              imagenes: true,
              variantes: {
                include: {
                  opciones: {
                    include: {
                      caracteristica: true,
                      opcion: true,
                    },
                  },
                },
              },
            },
          });
        },
        {
          timeout: 20000,
        }
      );
    } catch (error: unknown) {
      const err = error as { code?: string };
      if (err.code === 'P2002') {
        throw new CustomError(
          'No se puede duplicar: ya existe una variante con ese SKU. Cambiá el SKU de la variante original antes de volver a duplicar.',
          409
        );
      }
      throw error;
    }
  }

}
