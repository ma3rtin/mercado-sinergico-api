import { randomUUID } from 'node:crypto';
import { NextFunction, Request, Response } from 'express';
import { ejecutarConContextoLog, logger } from '../utils/logger.js';

export function requestContextMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const headerRequestId = req.headers['x-request-id'];
  const requestId =
    typeof headerRequestId === 'string' && headerRequestId.trim().length > 0
      ? headerRequestId.trim().slice(0, 128)
      : randomUUID();

  res.setHeader('X-Request-Id', requestId);
  const inicio = Date.now();
  const pathSinQuery = (req.originalUrl || req.path || '/').split('?')[0];

  ejecutarConContextoLog({ requestId }, () => {
    res.on('finish', () => {
      if (pathSinQuery === '/health' && res.statusCode < 500) {
        return;
      }

      const duracionMs = Date.now() - inicio;
      const meta = {
        method: req.method,
        path: pathSinQuery,
        status: res.statusCode,
        duracionMs,
      };

      if (res.statusCode >= 500) {
        logger.error('http.request', meta);
      } else if (res.statusCode >= 400) {
        logger.warn('http.request', meta);
      } else {
        logger.info('http.request', meta);
      }
    });

    next();
  });
}
