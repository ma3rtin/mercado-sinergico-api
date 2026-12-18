import { Request, Response, NextFunction } from 'express';
import { DatosEncriptados, decodificarToken } from '../auth/jwt.js';
import { prisma } from '../prisma/client.js';
import { logger } from '../utils/logger.js';

declare global {
  namespace Express {
    interface Request {
      user?: DatosEncriptados;
    }
  }
}

type Sesion =
  | { estado: 'valida'; usuario: DatosEncriptados }
  | { estado: 'revocada' }
  | { estado: 'email_no_verificado' };

/**
 * Valida el token contra la base: el rol y el email salen de la base para que
 * un cambio de rol aplique en el siguiente request, y un token cuya versión no
 * coincide con la del usuario (o cuyo usuario ya no existe) queda revocado.
 * Si el token es inválido o vencido, `decodificarToken` lanza.
 */
async function leerSesion(token: string): Promise<Sesion> {
  const payload = await decodificarToken(token);

  const usuario = await prisma.usuario.findUnique({
    where: { id: payload.id },
    select: {
      email: true,
      emailVerificadoEn: true,
      tokenVersion: true,
      rol: { select: { nombre: true } },
    },
  });

  // Un token emitido antes de existir tokenVersion vale como versión 0.
  if (!usuario || (payload.tokenVersion ?? 0) !== usuario.tokenVersion) {
    return { estado: 'revocada' };
  }

  if (!usuario.emailVerificadoEn) {
    return { estado: 'email_no_verificado' };
  }

  return {
    estado: 'valida',
    usuario: { id: payload.id, email: usuario.email, rol: usuario.rol.nombre },
  };
}

export async function authMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ message: 'Token no proporcionado' });
      return;
    }

    const token = authHeader.split(' ')[1];
    const sesion = await leerSesion(token);

    if (sesion.estado === 'revocada') {
      logger.warn('auth.sesion_revocada');
      res.status(401).json({ message: 'Token inválido o expirado' });
      return;
    }

    if (sesion.estado === 'email_no_verificado') {
      res.status(403).json({
        message: 'Confirmá tu correo electrónico antes de continuar',
        code: 'EMAIL_NO_VERIFICADO',
      });
      return;
    }

    req.user = sesion.usuario;

    next();
  } catch (error: unknown) {
    logger.warn('auth.token_invalido', { error });

    res.status(401).json({ message: 'Token inválido o expirado' });
    return;
  }
}

export function rolMiddleware(rolesPermitidos: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const user = req.user;

    if (!user) {
      res.status(401).json({ message: 'Usuario no autenticado' });
      return;
    }

    if (!rolesPermitidos.includes(user.rol)) {
      res.status(403).json({ message: 'Acceso denegado' });
      return;
    }

    next();
  };
}

/**
 * Autenticación opcional para endpoints públicos con comportamiento extendido
 * para administradores: si hay un Bearer token válido y verificado, adjunta
 * `req.user`; ante ausencia o invalidez del token continúa sin autenticar.
 */
export async function optionalAuthMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction
) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      next();
      return;
    }

    const token = authHeader.split(' ')[1];
    const sesion = await leerSesion(token);

    if (sesion.estado === 'valida') {
      req.user = sesion.usuario;
    }
  } catch {
    // Token inválido o expirado en ruta pública: continuar como anónimo.
  }

  next();
}
