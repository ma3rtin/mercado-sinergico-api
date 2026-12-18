import express from 'express';
import request from 'supertest';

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

const mockUpdateZona = jest.fn();

jest.mock('../../../src/services/zona.service', () => ({
  ZonaService: jest.fn().mockImplementation(() => ({
    getAll: jest.fn().mockResolvedValue([]),
    getById: jest.fn().mockResolvedValue(null),
    create: jest.fn(),
    update: mockUpdateZona,
    delete: jest.fn(),
  })),
}));

import { zonaRouter } from '../../../src/routes/modules/zona.route';
import { decodificarToken } from '../../../src/auth/jwt';

describe('Rutas de Zonas - Validación en PUT /api/zonas/:id', () => {
  let app: express.Express;
  let prismaMocks: ReturnType<typeof require>['__mocks'];

  beforeAll(() => {
    app = express();
    app.use(express.json());
    app.use('/api/zonas', zonaRouter);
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
    mockUpdateZona.mockResolvedValue({ id_zona: 1, nombre: 'Zona Centro' });
  });

  it('PUT /:id rechaza con 400 si el body es inválido según ZonaDTO', async () => {
    const res = await request(app)
      .put('/api/zonas/1')
      .set('Authorization', 'Bearer token-admin')
      .send({ nombre: '' });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Datos inválidos');
    expect(mockUpdateZona).not.toHaveBeenCalled();
  });

  it('PUT /:id aplica whitelist: true y llama al service con los datos validados', async () => {
    const res = await request(app)
      .put('/api/zonas/1')
      .set('Authorization', 'Bearer token-admin')
      .send({
        nombre: 'Zona Centro',
        localidades: [1, 2],
        campoNoPermitido: 'hack',
      });

    expect(res.status).toBe(200);
    expect(mockUpdateZona).toHaveBeenCalledWith(1, {
      nombre: 'Zona Centro',
      localidades: [1, 2],
    });
  });
});
