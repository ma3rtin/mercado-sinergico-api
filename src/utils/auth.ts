import { Request } from 'express';

export function esAdminRequest(req: Request): boolean {
  return req.user?.rol === 'Administrador';
}
