import { ZonaDTO } from '../dtos/direccion/zona.dto.js';
import { CustomError } from '../errors/custom.error.js';
import { prisma } from '../prisma/client.js';

export class ZonaService {
  private prisma = prisma;
  async getAll() {
    return this.prisma.zona.findMany({
      include: { localidades: true, paquetes: true },
    });
  }

  async getById(id: number) {
    return this.prisma.zona.findUnique({
      where: { id_zona: id },
      include: { localidades: true, paquetes: true },
    });
  }

  async create(zonaDto: ZonaDTO) {
    const nombreLimpio = zonaDto.nombre.trim();
    const exists = await this.prisma.zona.findFirst({
      where: { nombre: { equals: nombreLimpio, mode: 'insensitive' } },
    });
    if (exists) throw new CustomError('La zona ya existe', 409);

    const zona = await this.prisma.zona.create({
      data: {
        nombre: nombreLimpio,
        localidades: {
          create: zonaDto.localidades.map((localidadId) => ({
            localidadId,
          })),
        },
      },
    });

    return zona;
  }

  async update(id: number, data: { nombre?: string; localidades?: number[] }) {
    // Validación: que la zona exista
    const zona = await this.prisma.zona.findUnique({ where: { id_zona: id } });
    if (!zona) throw new CustomError('Zona con id ' + id + ' no encontrada', 404);

    // Validación: si cambia nombre, que no se repita (case-insensitive en PostgreSQL)
    const nombreLimpio = data.nombre !== undefined ? data.nombre.trim() : undefined;
    if (nombreLimpio) {
      const duplicate = await this.prisma.zona.findFirst({
        where: { nombre: { equals: nombreLimpio, mode: 'insensitive' } },
      });
      if (duplicate && duplicate.id_zona !== id) {
        throw new CustomError('Ya existe otra zona con ese nombre', 409);
      }
    }

    return this.prisma.zona.update({
      where: { id_zona: id },
      data: {
        ...(nombreLimpio !== undefined && { nombre: nombreLimpio }),
        ...(Array.isArray(data.localidades) && {
          localidades: {
            deleteMany: {},
            create: data.localidades.map((localidadId) => ({
              localidadId: Number(localidadId),
            })),
          },
        }),
      },
    });
  }

  async delete(id: number) {
    // Validación: no borrar si tiene localidades asociadas
    const zona = await this.prisma.zona.findUnique({
      where: { id_zona: id },
      include: { localidades: true },
    });
    if (!zona) throw new CustomError('Zona no encontrada');
    if (zona.localidades.length > 0) {
      throw new CustomError(
        'No se puede eliminar la zona porque tiene localidades asociadas'
      );
    }

    return this.prisma.zona.delete({ where: { id_zona: id } });
  }
}
