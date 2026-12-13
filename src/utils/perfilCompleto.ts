import { prisma } from '../prisma/client.js';
import { CustomError } from '../errors/custom.error.js';

export const CODIGO_PERFIL_INCOMPLETO = 'PERFIL_INCOMPLETO';

export const MENSAJE_PERFIL_INCOMPLETO =
  'Para poder sumarte a un paquete y realizar pedidos, primero debés completar los campos obligatorios en tu perfil (teléfono, fecha de nacimiento y dirección de entrega).';

export interface UsuarioConDireccionMinima {
  telefono?: string | null;
  fecha_nac?: Date | string | null;
  direccion?: {
    localidadId?: number | null;
    calle?: string | null;
    numero?: number | null;
  } | null;
}

export function esPerfilCompleto(
  usuario: UsuarioConDireccionMinima | null | undefined
): boolean {
  if (!usuario) return false;

  const tieneTelefono =
    typeof usuario.telefono === 'string' && usuario.telefono.trim().length >= 8;

  const tieneFechaNac =
    usuario.fecha_nac instanceof Date
      ? !Number.isNaN(usuario.fecha_nac.getTime())
      : typeof usuario.fecha_nac === 'string' &&
        usuario.fecha_nac.trim().length > 0 &&
        !Number.isNaN(new Date(usuario.fecha_nac).getTime());

  const tieneDireccion =
    Boolean(usuario.direccion) &&
    typeof usuario.direccion?.localidadId === 'number' &&
    usuario.direccion.localidadId > 0 &&
    typeof usuario.direccion?.calle === 'string' &&
    usuario.direccion.calle.trim().length > 0 &&
    typeof usuario.direccion?.numero === 'number' &&
    usuario.direccion.numero > 0;

  return tieneTelefono && tieneFechaNac && tieneDireccion;
}

export async function verificarPerfilCompleto(usuarioId: number): Promise<boolean> {
  const usuario = await prisma.usuario.findUnique({
    where: { id: usuarioId },
    select: {
      telefono: true,
      fecha_nac: true,
      direccion: {
        select: {
          localidadId: true,
          calle: true,
          numero: true,
        },
      },
    },
  });

  return esPerfilCompleto(usuario);
}

export function lanzarErrorPerfilIncompleto(): never {
  throw new CustomError(
    MENSAJE_PERFIL_INCOMPLETO,
    422,
    undefined,
    CODIGO_PERFIL_INCOMPLETO
  );
}

export async function asegurarPerfilCompleto(usuarioId: number): Promise<void> {
  const completo = await verificarPerfilCompleto(usuarioId);
  if (!completo) {
    lanzarErrorPerfilIncompleto();
  }
}
