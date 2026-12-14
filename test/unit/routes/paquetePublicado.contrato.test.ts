import express from 'express';
import request from 'supertest';

// A diferencia de paquetePublicado.routes.test.ts, acá el servicio es el real. Prisma ignora el select en el mock y devuelve los
// pedidos completos, así que lo que se prueba es lo que sale por la respuesta.

jest.mock('../../../src/prisma/client', () => {
  const mockPaqueteFindMany = jest.fn();
  const mockPaqueteFindUnique = jest.fn();
  const mockLocalidadFindUnique = jest.fn();
  const mockUsuarioFindUnique = jest.fn();
  return {
    prisma: {
      paquetePublicado: { findMany: mockPaqueteFindMany, findUnique: mockPaqueteFindUnique },
      localidad: { findUnique: mockLocalidadFindUnique },
      usuario: { findUnique: mockUsuarioFindUnique },
    },
    __mocks: { mockPaqueteFindMany, mockPaqueteFindUnique, mockLocalidadFindUnique, mockUsuarioFindUnique },
  };
});

jest.mock('../../../src/auth/jwt', () => ({
  decodificarToken: jest.fn(),
}));

import { paquetePublicadoRouter } from '../../../src/routes/modules/paquetePublicado.route';
import { errorHandler } from '../../../src/middlewares/errorHandler.middleware';
import { decodificarToken } from '../../../src/auth/jwt';

const CLAVES_PRIVADAS = ['email', 'pedidos', 'paymentId', 'usuarioId', 'monto_total'];

function clavesPresentes(valor: unknown, encontradas = new Set<string>()): Set<string> {
  if (Array.isArray(valor)) {
    valor.forEach((v) => clavesPresentes(v, encontradas));
  } else if (valor && typeof valor === 'object') {
    for (const [clave, v] of Object.entries(valor)) {
      encontradas.add(clave);
      clavesPresentes(v, encontradas);
    }
  }
  return encontradas;
}

function filaConCompradores() {
  return {
    id_paquete_publicado: 5,
    nombre: 'Paquete de prueba',
    archivado: false,
    zonaId: 1,
    estadoId: 1,
    tipo: 'POR_DEFINIR',
    cant_productos: 10,
    cant_usuarios_registrados: 1,
    cant_productos_reservados: 2,
    monto_total: 1500,
    descuento: 0,
    fecha_fin: new Date(Date.now() + 86_400_000).toISOString(),
    paqueteBase: { tipo: 'TIPO_A', categoria_id: 1, marca: { nombre: 'Marca' }, categoria: { nombre: 'Cat' }, productos: [] },
    zona: { id_zona: 1, nombre: 'Zona 1' },
    estado: { id_estado: 1, nombre: 'Activo' },
    pedidos: [
      {
        id_pedido: 77,
        estadoId: 2,
        usuarioId: 9,
        paymentId: 'mp-123',
        monto_total: 1500,
        usuario: { id: 9, nombre: 'Juan', email: 'juan@test.com' },
        detalles: [{ cantidad: 2 }],
      },
    ],
  };
}

describe('Contrato público de paquetes publicados', () => {
  let app: express.Express;
  let prismaMocks: ReturnType<typeof require>['__mocks'];

  beforeAll(() => {
    app = express();
    app.use(express.json());
    app.use('/api/paquetes-publicados', paquetePublicadoRouter);
    app.use(errorHandler);
    prismaMocks = require('../../../src/prisma/client').__mocks;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    prismaMocks.mockPaqueteFindMany.mockImplementation(async () => [filaConCompradores()]);
    prismaMocks.mockPaqueteFindUnique.mockImplementation(async () => filaConCompradores());
    prismaMocks.mockLocalidadFindUnique.mockResolvedValue({ zonas: [{ id: 1, localidadId: 3, zonaId: 1 }] });
  });

  it.each([
    ['listado', '/api/paquetes-publicados'],
    ['detalle', '/api/paquetes-publicados/5'],
    ['por cerrarse', '/api/paquetes-publicados/por-cerrarse'],
    ['relacionados', '/api/paquetes-publicados/relacionados/5'],
    ['por producto', '/api/paquetes-publicados/producto/42'],
    ['por zona', '/api/paquetes-publicados/zona?localidadId=3'],
  ])('sin token, %s no expone datos de compradores', async (_nombre, ruta) => {
    const res = await request(app).get(ruta);

    expect(res.status).toBe(200);
    const presentes = clavesPresentes(res.body);
    expect(CLAVES_PRIVADAS.filter((c) => presentes.has(c))).toEqual([]);
  });

  it('sin token, el listado conserva los contadores públicos', async () => {
    const res = await request(app).get('/api/paquetes-publicados');

    expect(res.body[0].cant_productos_reservados).toBe(2);
    expect(res.body[0].cant_usuarios_registrados).toBe(1);
  });

  it('con rol Administrador, el detalle admin sí devuelve a los compradores', async () => {
    (decodificarToken as jest.Mock).mockResolvedValueOnce({ id: 1, email: 'admin@test.com', rol: 'Administrador' });
    prismaMocks.mockUsuarioFindUnique.mockResolvedValueOnce({ emailVerificadoEn: new Date(), tokenVersion: 0, email: 'admin@test.com', rol: { nombre: 'Administrador' } });

    const res = await request(app)
      .get('/api/paquetes-publicados/admin/5')
      .set('Authorization', 'Bearer token-admin');

    expect(res.status).toBe(200);
    expect(res.body.pedidos[0].usuario.email).toBe('juan@test.com');
    expect(res.body.monto_total).toBe(1500);
  });
});
