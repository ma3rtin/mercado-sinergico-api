import { Request, Response, NextFunction } from 'express';
import { DatosEncriptados, decodificarToken } from '../auth/jwt.js';
import { prisma } from '../prisma/client.js';

declare global {
  namespace Express {
    interface Request {
      user?: DatosEncriptados;
    }
  }
}

export async function authMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const authHeader = req.headers.authorization;
    //console.log('🔎 Header recibido:', authHeader);

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ message: 'Token no proporcionado' });
      return;
    }

    const token = authHeader.split(' ')[1];
    //console.log('🧩 Token a verificar:', token);
    const user = await decodificarToken(token);
    //console.log('✅ Token decodificado:', user);

    const usuarioActual = await prisma.usuario.findUnique({
      where: { id: user.id },
      select: { emailVerificadoEn: true },
    });

    if (!usuarioActual?.emailVerificadoEn) {
      res.status(403).json({
        message: 'Confirmá tu correo electrónico antes de continuar',
        code: 'EMAIL_NO_VERIFICADO',
      });
      return;
    }

    req.user = user;

    next();
  } catch (error: unknown) {
    const err = error as Error;
    console.error('❌ Error al verificar token:', err.message);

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
    const user = await decodificarToken(token);

    const usuarioActual = await prisma.usuario.findUnique({
      where: { id: user.id },
      select: { emailVerificadoEn: true },
    });

    if (usuarioActual?.emailVerificadoEn) {
      req.user = user;
    }
  } catch {
    // Token inválido o expirado en ruta pública: continuar como anónimo.
  }

  next();
}
