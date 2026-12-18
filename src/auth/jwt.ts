import { envs } from '../config/envs.js';
import jwt from 'jsonwebtoken';

/** Usuario autenticado del request (`req.user`). Se arma con datos de la base, no del token. */
export interface DatosEncriptados {
    id: number;
    email: string;
    rol: string;
}

/**
 * Lo que viaja firmado en el token. `rol` va sólo para que el front arme su UI:
 * la autorización del back lo vuelve a leer de la base en cada request.
 */
export interface PayloadToken extends DatosEncriptados {
    tokenVersion: number;
}

const DURACION_SESION = '7d';

export async function crearToken(payload: PayloadToken): Promise<string> {
  const secretKey = envs.JWT_SECRET_KEY;
  return jwt.sign(payload, secretKey, { expiresIn: DURACION_SESION, algorithm: 'HS256' });
}

/** Los tokens emitidos antes de existir `tokenVersion` no lo traen. */
export async function decodificarToken(token: string): Promise<Omit<PayloadToken, 'tokenVersion'> & { tokenVersion?: number }> {
  const secretKey = envs.JWT_SECRET_KEY;
  return jwt.verify(token, secretKey, { algorithms: ['HS256'] }) as PayloadToken;
}
