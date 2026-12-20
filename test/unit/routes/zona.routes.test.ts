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

const mockCreateZona = jest.fn();
const mockUpdateZona = jest.fn();

jest.mock('../../../src/services/zona.service', () => ({
  ZonaService: jest.fn().mockImplementation(() => ({
    getAll: jest.fn().mockResolvedValue([]),
    getById: jest.fn().mockResolvedValue(null),
    create: mockCreateZona,
    update: mockUpdateZona,
    delete: jest.fn(),
  })),
}));

import { zonaRouter } from '../../../src/routes/modules/zona.route';
import { decodificarToken } from '../../../src/auth/jwt';
import { ZonaDTO } from '../../../src/dtos/direccion/zona.dto';

describe('Rutas de Zonas - Validación estricta en POST y PUT /api/zonas', () => {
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
    mockCreateZona.mockResolvedValue({ id_zona: 2, nombre: 'Zona Sur' });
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

  it('PUT /:id rechaza con 400 si se envían propiedades desconocidas (forbidNonWhitelisted)', async () => {
    const res = await request(app)
      .put('/api/zonas/1')
      .set('Authorization', 'Bearer token-admin')
      .send({
        nombre: 'Zona Centro',
        localidades: [1, 2],
        campoNoPermitido: 'hack',
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Datos inválidos');
    expect(res.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          property: 'campoNoPermitido',
          constraints: expect.objectContaining({
            whitelistValidation: expect.any(String),
          }),
        }),
      ])
    );
    expect(mockUpdateZona).not.toHaveBeenCalled();
  });

  it('POST / rechaza con 400 si se envían propiedades desconocidas', async () => {
    const res = await request(app)
      .post('/api/zonas')
      .set('Authorization', 'Bearer token-admin')
      .send({
        nombre: 'Zona Sur',
        localidades: [3],
        extraDesconocido: true,
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Datos inválidos');
    expect(mockCreateZona).not.toHaveBeenCalled();
  });

  it('PUT /:id pasa la instancia validada de ZonaDTO al service cuando el payload es válido', async () => {
    const res = await request(app)
      .put('/api/zonas/1')
      .set('Authorization', 'Bearer token-admin')
      .send({
        nombre: 'Zona Centro',
        localidades: ['1', '2'],
      });

    expect(res.status).toBe(200);
    expect(mockUpdateZona).toHaveBeenCalledTimes(1);
    const [idRecibido, dtoRecibido] = mockUpdateZona.mock.calls[0];
    expect(idRecibido).toBe(1);
    expect(dtoRecibido).toBeInstanceOf(ZonaDTO);
    expect(dtoRecibido).toEqual({
      nombre: 'Zona Centro',
      localidades: [1, 2],
    });
  });
});
