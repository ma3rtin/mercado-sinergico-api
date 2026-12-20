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

const mockGetAll = jest.fn();
const mockCountAll = jest.fn();
const mockGetById = jest.fn();
const mockGetPorCerrarse = jest.fn();
const mockGetRelacionados = jest.fn();

jest.mock('../../../src/services/paquetePublicado.service', () => ({
  PaquetePublicadoService: jest.fn().mockImplementation(() => ({
    getAll: mockGetAll,
    countAll: mockCountAll,
    getById: mockGetById,
    getPorCerrarse: mockGetPorCerrarse,
    getRelacionados: mockGetRelacionados,
  })),
}));

import { paquetePublicadoRouter } from '../../../src/routes/modules/paquetePublicado.route';
import { errorHandler } from '../../../src/middlewares/errorHandler.middleware';
import { decodificarToken } from '../../../src/auth/jwt';

describe('Rutas de Paquetes Publicados - Separación Público/Admin y Filtros', () => {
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
    mockGetAll.mockResolvedValue([{ id_paquete_publicado: 1, nombre: 'Pub 1' }]);
    mockCountAll.mockResolvedValue(1);
    mockGetById.mockResolvedValue({ id_paquete_publicado: 1, nombre: 'Pub 1' });
  });

  it('GET / sin token llama a getAll con esAdmin = false', async () => {
    const res = await request(app).get('/api/paquetes-publicados');

    expect(res.status).toBe(200);
    expect(mockGetAll).toHaveBeenCalledWith(
      undefined,
      undefined,
      false,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      false,
      false
    );
  });

  it('GET / con token Usuario llama a getAll con esAdmin = false', async () => {
    (decodificarToken as jest.Mock).mockResolvedValueOnce({
      id: 10,
      email: 'user@test.com',
      rol: 'Usuario',
    });
    prismaMocks.mockUsuarioFindUnique.mockResolvedValueOnce({ emailVerificadoEn: new Date(), tokenVersion: 0, email: 'user@test.com', rol: { nombre: 'Usuario' } });

    const res = await request(app)
      .get('/api/paquetes-publicados')
      .set('Authorization', 'Bearer token-user');

    expect(res.status).toBe(200);
    expect(mockGetAll.mock.calls[0][9]).toBe(false);
  });

  it('GET / con token Administrador llama a getAll con esAdmin = true', async () => {
    (decodificarToken as jest.Mock).mockResolvedValueOnce({
      id: 1,
      email: 'admin@test.com',
      rol: 'Administrador',
    });
    prismaMocks.mockUsuarioFindUnique.mockResolvedValueOnce({ emailVerificadoEn: new Date(), tokenVersion: 0, email: 'admin@test.com', rol: { nombre: 'Administrador' } });

    const res = await request(app)
      .get('/api/paquetes-publicados?includeArchived=true&incluirCerrados=true')
      .set('Authorization', 'Bearer token-admin');

    expect(res.status).toBe(200);
    expect(mockGetAll.mock.calls[0][2]).toBe(true);
    expect(mockGetAll.mock.calls[0][8]).toBe(true);
    expect(mockGetAll.mock.calls[0][9]).toBe(true);
  });

  it('GET / rechaza con 403 si un usuario no admin pide includeArchived=true', async () => {
    const res = await request(app).get('/api/paquetes-publicados?includeArchived=true');

    expect(res.status).toBe(403);
    expect(mockGetAll).not.toHaveBeenCalled();
  });

  it('GET / rechaza con 403 si un usuario con rol Usuario pide incluirCerrados=true', async () => {
    (decodificarToken as jest.Mock).mockResolvedValueOnce({
      id: 10,
      email: 'user@test.com',
      rol: 'Usuario',
    });
    prismaMocks.mockUsuarioFindUnique.mockResolvedValueOnce({ emailVerificadoEn: new Date(), tokenVersion: 0, email: 'user@test.com', rol: { nombre: 'Usuario' } });

    const res = await request(app)
      .get('/api/paquetes-publicados?incluirCerrados=true')
      .set('Authorization', 'Bearer token-user');

    expect(res.status).toBe(403);
    expect(mockGetAll).not.toHaveBeenCalled();
  });

  it('GET /:id pasa esAdmin = false para público y esAdmin = true para Administrador', async () => {
    await request(app).get('/api/paquetes-publicados/5');
    expect(mockGetById).toHaveBeenCalledWith(5, false);

    mockGetById.mockClear();
    (decodificarToken as jest.Mock).mockResolvedValueOnce({
      id: 1,
      email: 'admin@test.com',
      rol: 'Administrador',
    });
    prismaMocks.mockUsuarioFindUnique.mockResolvedValueOnce({ emailVerificadoEn: new Date(), tokenVersion: 0, email: 'admin@test.com', rol: { nombre: 'Administrador' } });

    await request(app)
      .get('/api/paquetes-publicados/5')
      .set('Authorization', 'Bearer token-admin');
    expect(mockGetById).toHaveBeenCalledWith(5, true);
  });

  it('GET /admin y GET /admin/:id rechazan sin token (401) o rol Usuario (403) y permiten Administrador (200)', async () => {
    const unauth = await request(app).get('/api/paquetes-publicados/admin');
    expect(unauth.status).toBe(401);

    (decodificarToken as jest.Mock).mockResolvedValueOnce({
      id: 10,
      email: 'user@test.com',
      rol: 'Usuario',
    });
    prismaMocks.mockUsuarioFindUnique.mockResolvedValueOnce({ emailVerificadoEn: new Date(), tokenVersion: 0, email: 'user@test.com', rol: { nombre: 'Usuario' } });
    const forbidden = await request(app)
      .get('/api/paquetes-publicados/admin/5')
      .set('Authorization', 'Bearer token-user');
    expect(forbidden.status).toBe(403);

    (decodificarToken as jest.Mock).mockResolvedValueOnce({
      id: 1,
      email: 'admin@test.com',
      rol: 'Administrador',
    });
    prismaMocks.mockUsuarioFindUnique.mockResolvedValueOnce({ emailVerificadoEn: new Date(), tokenVersion: 0, email: 'admin@test.com', rol: { nombre: 'Administrador' } });
    const ok = await request(app)
      .get('/api/paquetes-publicados/admin/5')
      .set('Authorization', 'Bearer token-admin');
    expect(ok.status).toBe(200);
    expect(mockGetById).toHaveBeenCalledWith(5, true);
  });

  it('GET /admin pasa search y estadoNombre a getAll y countAll con paginación', async () => {
    (decodificarToken as jest.Mock).mockResolvedValueOnce({
      id: 1,
      email: 'admin@test.com',
      rol: 'Administrador',
    });
    prismaMocks.mockUsuarioFindUnique.mockResolvedValueOnce({
      emailVerificadoEn: new Date(),
      tokenVersion: 0,
      email: 'admin@test.com',
      rol: { nombre: 'Administrador' },
    });

    const res = await request(app)
      .get('/api/paquetes-publicados/admin?page=2&limit=10&search=Combo&estado=Activo&incluirCerrados=true')
      .set('Authorization', 'Bearer token-admin');

    expect(res.status).toBe(200);
    expect(res.headers['x-total-count']).toBe('1');
    expect(mockGetAll).toHaveBeenCalledWith(
      10,
      10,
      false,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      true,
      true,
      'Combo',
      'Activo'
    );
    expect(mockCountAll).toHaveBeenCalledWith(
      false,
      undefined,
      undefined,
      undefined,
      undefined,
      true,
      'Combo',
      'Activo'
    );
  });

  it('GET / público pasa search pero ignora filtro admin estadoNombre', async () => {
    const res = await request(app).get('/api/paquetes-publicados?page=1&limit=6&search=Mate&estado=Cancelado');

    expect(res.status).toBe(200);
    expect(mockGetAll).toHaveBeenCalledWith(
      0,
      6,
      false,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      false,
      false,
      'Mate',
      undefined
    );
  });
});
