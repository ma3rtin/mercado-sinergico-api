import http from 'node:http';
import express, { Router } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { errorHandler } from '../middlewares/errorHandler.middleware.js';
import { requestContextMiddleware } from '../middlewares/requestContext.middleware.js';
import { crearHealthRouter } from '../routes/health.route.js';
import { logger } from '../utils/logger.js';
import { obtenerBuildSha } from '../utils/buildInfo.js';

export const limiteGlobal = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.path === '/api/pagos/webhook' || req.path === '/health',
  message: { error: 'Demasiadas solicitudes. Intentá de nuevo en 15 minutos.' },
});

interface Options {
  port: number;
  routes: Router;
}

export class Server {
  private app = express();
  private httpServer?: http.Server;
  private apagando = false;

  private port: number;
  private routes: Router;

  constructor(options: Options) {
    const { port, routes } = options;
    this.port = port;
    this.routes = routes;
  }

  get instance() {
    return this.app;
  }

  public marcarApagando(): void {
    this.apagando = true;
  }

  public estaApagando(): boolean {
    return this.apagando;
  }

  public close(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.httpServer) {
        resolve();
        return;
      }

      this.httpServer.close((err) => {
        if (err) {
          reject(err);
          return;
        }
        resolve();
      });
      this.httpServer.closeIdleConnections?.();
    });
  }

  public start(): http.Server {
    if (process.env.NODE_ENV === 'production') {
      this.app.set('trust proxy', 1);
    }

    this.app.use(requestContextMiddleware);

    this.app.use(
      helmet({
        crossOriginResourcePolicy: { policy: 'cross-origin' },
      }),
    );

    // Health check fuera de rate limit y accesible incluso durante shutdown (responde 503)
    this.app.use('/health', crearHealthRouter({ estaApagando: () => this.apagando }));

    // Rechazar nuevas solicitudes de negocio durante apagado ordenado
    this.app.use((_req, res, next) => {
      if (this.apagando) {
        res.setHeader('Connection', 'close');
        res.status(503).json({
          error: 'El servidor está en proceso de apagado. Intentá nuevamente en unos instantes.',
          message: 'El servidor está en proceso de apagado. Intentá nuevamente en unos instantes.',
        });
        return;
      }
      next();
    });

    this.app.use('/api/pagos/webhook', express.raw({ type: '*/*' }));
    this.app.use(express.json({ limit: '10mb' }));
    this.app.use(express.urlencoded({ extended: true, limit: '10mb' }));

    this.app.use(
      cors({
        origin: [
          'http://localhost:4200',
          'http://127.0.0.1:4200',
          'https://www.mercadosinergico.com.ar',
          'https://mercadosinergico.com.ar',
        ],
        methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
        allowedHeaders: ['Content-Type', 'Authorization', 'Origin', 'Accept', 'X-Request-Id'],
        exposedHeaders: ['X-Request-Id', 'X-Total-Count'],
        credentials: true,
      }),
    );

    this.app.use(limiteGlobal);
    this.app.use(this.routes);
    this.app.use(errorHandler);

    this.httpServer = this.app.listen(this.port, () => {
      logger.info('servidor.iniciado', {
        port: this.port,
        sha: obtenerBuildSha(),
        env: process.env.NODE_ENV || 'development',
      });
    });

    return this.httpServer;
  }
}
