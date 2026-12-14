import { CustomError } from '../errors/custom.error.js';
import { NextFunction, Request, Response } from 'express';
import { MulterError } from 'multer';
import { logger } from '../utils/logger.js';

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  const pathSinQuery = (req.originalUrl || req.url || req.path || '').split('?')[0];

  if (err instanceof CustomError) {
    if (err.status >= 500) {
      logger.error('http.custom_error_500', {
        method: req.method,
        path: pathSinQuery,
        status: err.status,
        error: err,
      });
    } else {
      logger.warn('http.custom_error', {
        method: req.method,
        path: pathSinQuery,
        status: err.status,
        code: err.code,
      });
    }
    return res.status(err.status).json({ error: err.message, message: err.message, code: err.code });
  }

  if (err instanceof MulterError) {
    const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    logger.warn('http.multer_error', {
      method: req.method,
      path: pathSinQuery,
      status,
      code: err.code,
    });
    return res.status(status).json({ error: err.message, message: err.message });
  }

  logger.error('http.unexpected_error', {
    method: req.method,
    path: pathSinQuery,
    error: err,
  });
  return res.status(500).json({ error: 'Internal Server Error', message: 'Internal Server Error' });
}
