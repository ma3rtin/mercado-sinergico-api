import express, { Router } from 'express';
import request from 'supertest';

jest.mock('canvas', () => ({
  createCanvas: () => ({
    getContext: () => ({
      fillStyle: '',
      fillRect: jest.fn(),
      font: '',
      fillText: jest.fn(),
      measureText: () => ({ width: 10 }),
    }),
    toBuffer: () => Buffer.from('fake'),
  }),
}));

jest.mock('../../../src/prisma/client', () => {
  const mockUsuarioFindUnique = jest.fn();
  return {
    prisma: {
      usuario: {
        findUnique: mockUsuarioFindUnique,
      },
    },
    __mocks: {
      mockUsuarioFindUnique,
    },
  };
});

jest.mock('../../../src/auth/jwt', () => ({
  decodificarToken: jest.fn(),
}));

jest.mock('../../../src/auth/firebase-admin', () => ({
  __esModule: true,
  auth: {
    verifyIdToken: jest.fn().mockResolvedValue({
      uid: 'firebase-uid-test',
      email: 'firebase@test.com',
      email_verified: true,
      name: 'Firebase User',
    }),
  },
  default: {
    auth: () => ({
      verifyIdToken: jest.fn().mockResolvedValue({
        uid: 'firebase-uid-test',
        email: 'firebase@test.com',
        email_verified: true,
        name: 'Firebase User',
      }),
    }),
  },
}));

import { AppRoutes, MODULOS_RUTAS } from '../../../src/routes/router';
import { errorHandler } from '../../../src/middlewares/errorHandler.middleware';
import {
  MiddlewareConValidacion,
  OPCIONES_VALIDACION_GLOBAL,
  VALIDACION_ENTRADA_METADATA,
} from '../../../src/middlewares/validateDTO.middleware';
import { decodificarToken } from '../../../src/auth/jwt';

const METODOS_ESCRITURA = new Set(['post', 'put', 'patch']);

// Único endpoint de escritura externo exento de forbidNonWhitelisted:
// webhook firmado con HMAC-SHA256 por Mercado Pago (payload de terceros).
const RUTAS_ESCRITURA_EXENTAS = new Set(['POST /api/pagos/webhook']);

interface RutaEscrituraDescubierta {
  metodo: 'post' | 'put' | 'patch';
  rutaCompleta: string;
  etiqueta: string;
  tieneValidacion: boolean;
  handles: MiddlewareConValidacion[];
}

interface ExpressLayerLike {
  name?: string;
  route?: {
    path: string | string[];
    methods: Record<string, boolean>;
    stack: Array<{ handle: MiddlewareConValidacion }>;
  };
  handle?: {
    stack?: ExpressLayerLike[];
  };
}

function unirRutas(prefijo: string, subruta: string): string {
  const base = prefijo.endsWith('/') ? prefijo.slice(0, -1) : prefijo;
  const sub = subruta.startsWith('/') ? subruta : `/${subruta}`;
  if (sub === '/') return base || '/';
  return `${base}${sub}`;
}

function recolectarRutasEscrituraDeRouter(
  router: Router,
  prefijo: string
): RutaEscrituraDescubierta[] {
  const stack = ((router as unknown as { stack?: ExpressLayerLike[] }).stack ?? []);
  const encontradas: RutaEscrituraDescubierta[] = [];

  for (const layer of stack) {
    if (layer.route) {
      const paths = Array.isArray(layer.route.path) ? layer.route.path : [layer.route.path];
      const handles = layer.route.stack.map((s) => s.handle);
      const tieneValidacion = handles.some((h) => Boolean(h?.[VALIDACION_ENTRADA_METADATA]));

      for (const method of Object.keys(layer.route.methods)) {
        if (!layer.route.methods[method] || !METODOS_ESCRITURA.has(method)) continue;
        for (const p of paths) {
          const rutaCompleta = unirRutas(prefijo, p);
          encontradas.push({
            metodo: method as 'post' | 'put' | 'patch',
            rutaCompleta,
            etiqueta: `${method.toUpperCase()} ${rutaCompleta}`,
            tieneValidacion,
            handles,
          });
        }
      }
    } else if (layer.handle?.stack) {
      // Sub-router anidado (ej. zonaRouter.use('/:id/localidades', localidadRouter))
      encontradas.push(...recolectarRutasEscrituraDeRouter(layer.handle as unknown as Router, prefijo));
    }
  }

  return encontradas;
}

function contarRutasEscrituraEnAppRoutes(): number {
  const appRouter = AppRoutes.routes;
  let total = 0;

  function recorrer(stack: ExpressLayerLike[]) {
    for (const layer of stack) {
      if (layer.route) {
        const paths = Array.isArray(layer.route.path) ? layer.route.path : [layer.route.path];
        for (const method of Object.keys(layer.route.methods)) {
          if (layer.route.methods[method] && METODOS_ESCRITURA.has(method)) {
            total += paths.length;
          }
        }
      } else if (layer.handle?.stack) {
        recorrer(layer.handle.stack);
      }
    }
  }

  recorrer((appRouter as unknown as { stack?: ExpressLayerLike[] }).stack ?? []);
  return total;
}

function reemplazarParams(ruta: string): string {
  return ruta.replace(/:[^/]+/g, '1');
}

describe('Validación global estricta en todas las rutas de escritura de la API', () => {
  const todasLasRutasEscritura = MODULOS_RUTAS.flatMap(({ prefijo, router }) =>
    recolectarRutasEscrituraDeRouter(router, prefijo)
  );
  const rutasAValidar = todasLasRutasEscritura.filter(
    (r) => !RUTAS_ESCRITURA_EXENTAS.has(r.etiqueta)
  );

  let app: express.Express;
  let prismaMocks: ReturnType<typeof require>['__mocks'];

  beforeAll(() => {
    app = express();
    app.use('/api/pagos/webhook', express.raw({ type: '*/*' }));
    app.use(express.json());
    app.use(AppRoutes.routes);
    app.use(errorHandler);
    prismaMocks = require('../../../src/prisma/client').__mocks;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    (decodificarToken as jest.Mock).mockResolvedValue({
      id: 1,
      email: 'admin@test.com',
      rol: 'Administrador',
    });
    prismaMocks.mockUsuarioFindUnique.mockResolvedValue({
      emailVerificadoEn: new Date(),
      tokenVersion: 0,
      email: 'admin@test.com',
      rol: { nombre: 'Administrador' },
    });
  });

  it('usa configuración global estricta (whitelist + forbidNonWhitelisted)', () => {
    expect(OPCIONES_VALIDACION_GLOBAL.whitelist).toBe(true);
    expect(OPCIONES_VALIDACION_GLOBAL.forbidNonWhitelisted).toBe(true);
    expect(OPCIONES_VALIDACION_GLOBAL.forbidUnknownValues).toBe(true);
  });

  it('cubre el 100% de las rutas de escritura registradas en AppRoutes.routes', () => {
    expect(todasLasRutasEscritura.length).toBeGreaterThan(20);
    expect(todasLasRutasEscritura.length).toBe(contarRutasEscrituraEnAppRoutes());

    const sinValidacion = rutasAValidar
      .filter((r) => !r.tieneValidacion)
      .map((r) => r.etiqueta);

    expect(sinValidacion).toEqual([]);
  });

  it.each(rutasAValidar.map((r) => [r.etiqueta, r] as const))(
    '%s rechaza con 400 cuando recibe una propiedad desconocida',
    async (_etiqueta, ruta) => {
      const url = reemplazarParams(ruta.rutaCompleta);
      let req = request(app)[ruta.metodo](url).set('Authorization', 'Bearer token-admin');

      if (ruta.etiqueta === 'POST /api/productos/excel/importar') {
        req = req
          .field('propiedadDesconocidaTest', 'no-permitida')
          .attach('file', Buffer.from('fake-xlsx'), {
            filename: 'productos.xlsx',
            contentType:
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          });
      } else {
        req = req.send({ propiedadDesconocidaTest: 'no-permitida' });
      }

      const res = await req;

      expect(res.status).toBe(400);
      expect(res.body.message).toBe('Datos inválidos');
      expect(res.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            property: 'propiedadDesconocidaTest',
            constraints: expect.objectContaining({
              whitelistValidation: expect.any(String),
            }),
          }),
        ])
      );
    }
  );

  it('POST /api/usuarios/registrar rechaza rolId con 400 para impedir asignación masiva de rol', async () => {
    const res = await request(app)
      .post('/api/usuarios/registrar')
      .send({
        email: 'nuevo@test.com',
        nombre: 'Nuevo Usuario',
        contraseña: 'Password123',
        telefono: '1155667788',
        fecha_nac: '1995-05-10',
        rolId: 2,
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Datos inválidos');
    expect(res.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          property: 'rolId',
          constraints: expect.objectContaining({
            whitelistValidation: expect.any(String),
          }),
        }),
      ])
    );
  });

  it('PATCH /api/usuarios/me y POST /api/productos rechazan propiedades desconocidas en multipart/form-data', async () => {
    const resUsuario = await request(app)
      .patch('/api/usuarios/me')
      .set('Authorization', 'Bearer token-admin')
      .field('nombre', 'Admin')
      .field('campoExtraMultipart', 'inyeccion')
      .attach('imagen', Buffer.from('fake-jpeg-bytes'), {
        filename: 'avatar.jpg',
        contentType: 'image/jpeg',
      });

    expect(resUsuario.status).toBe(400);
    expect(resUsuario.body.message).toBe('Datos inválidos');
    expect(resUsuario.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          property: 'campoExtraMultipart',
          constraints: expect.objectContaining({
            whitelistValidation: expect.any(String),
          }),
        }),
      ])
    );

    const resProducto = await request(app)
      .post('/api/productos')
      .set('Authorization', 'Bearer token-admin')
      .field('nombre', 'Prod Test')
      .field('descripcion', 'Desc')
      .field('precio', '100')
      .field('marca_id', '1')
      .field('categoria_id', '1')
      .field('campoExtraMultipart', 'inyeccion')
      .attach('icono', Buffer.from('fake-jpeg-bytes'), {
        filename: 'icono.jpg',
        contentType: 'image/jpeg',
      });

    expect(resProducto.status).toBe(400);
    expect(resProducto.body.message).toBe('Datos inválidos');
    expect(resProducto.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          property: 'campoExtraMultipart',
          constraints: expect.objectContaining({
            whitelistValidation: expect.any(String),
          }),
        }),
      ])
    );
  });

  it('POST /api/plantillas rechaza con 400 propiedades desconocidas dentro de características y opciones anidadas', async () => {
    const res = await request(app)
      .post('/api/plantillas')
      .set('Authorization', 'Bearer token-admin')
      .send({
        nombre: 'Remeras',
        caracteristicas: [
          {
            nombre: 'Talle',
            opciones: [{ nombre: 'L', extraInvalido: 'no' }],
          },
        ],
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Datos inválidos');
    expect(res.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          property: 'caracteristicas.0.opciones.0.extraInvalido',
          constraints: expect.objectContaining({
            whitelistValidation: expect.any(String),
          }),
        }),
      ])
    );
  });
});
