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

jest.mock('../../../src/auth/firebase-admin', () => ({
  __esModule: true,
  default: { auth: () => ({ verifyIdToken: jest.fn() }) },
}));

const mockActualizarUsuario = jest.fn();
const mockUploadToCloudinary = jest.fn();

jest.mock('../../../src/services/usuario.service', () => ({
  UsuarioService: jest.fn().mockImplementation(() => ({
    actualizarUsuario: mockActualizarUsuario,
    obtenerUsuario: jest.fn(),
  })),
}));

jest.mock('../../../src/services/imagen.service', () => ({
  ImagenService: jest.fn().mockImplementation(() => ({
    uploadToCloudinary: mockUploadToCloudinary,
  })),
}));

import { usuarioRouter } from '../../../src/routes/modules/usuario.route';
import { errorHandler } from '../../../src/middlewares/errorHandler.middleware';
import { decodificarToken } from '../../../src/auth/jwt';

describe('Rutas de Usuario - Límite de tamaño y MIME type en PATCH /api/usuarios/me', () => {
  let app: express.Express;
  let prismaMocks: ReturnType<typeof require>['__mocks'];

  beforeAll(() => {
    app = express();
    app.use(express.json());
    app.use('/api/usuarios', usuarioRouter);
    app.use(errorHandler);
    prismaMocks = require('../../../src/prisma/client').__mocks;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    (decodificarToken as jest.Mock).mockResolvedValue({
      id: 7,
      email: 'user@test.com',
      rol: 'Usuario',
    });
    prismaMocks.mockUsuarioFindUnique.mockResolvedValue({
      emailVerificadoEn: new Date(),
      tokenVersion: 0,
      email: 'user@test.com',
      rol: { nombre: 'Usuario' },
    });
    mockUploadToCloudinary.mockResolvedValue('https://cdn.example.com/avatar.webp');
    mockActualizarUsuario.mockResolvedValue({ id: 7, nombre: 'Ana' });
  });

  it('rechaza con 415 archivos con MIME type no permitido (ej. application/pdf)', async () => {
    const res = await request(app)
      .patch('/api/usuarios/me')
      .set('Authorization', 'Bearer token-user')
      .field('nombre', 'Ana')
      .attach('imagen', Buffer.from('%PDF-1.4'), {
        filename: 'doc.pdf',
        contentType: 'application/pdf',
      });

    expect(res.status).toBe(415);
    expect(mockUploadToCloudinary).not.toHaveBeenCalled();
    expect(mockActualizarUsuario).not.toHaveBeenCalled();
  });

  it('rechaza con 413 archivos que superen 5 MB', async () => {
    const bufferGrande = Buffer.alloc(5 * 1024 * 1024 + 10, 0xff);

    const res = await request(app)
      .patch('/api/usuarios/me')
      .set('Authorization', 'Bearer token-user')
      .field('nombre', 'Ana')
      .attach('imagen', bufferGrande, {
        filename: 'grande.jpg',
        contentType: 'image/jpeg',
      });

    expect(res.status).toBe(413);
    expect(mockUploadToCloudinary).not.toHaveBeenCalled();
    expect(mockActualizarUsuario).not.toHaveBeenCalled();
  });

  it('acepta una imagen JPEG válida dentro del límite de tamaño', async () => {
    const res = await request(app)
      .patch('/api/usuarios/me')
      .set('Authorization', 'Bearer token-user')
      .field('nombre', 'Ana')
      .attach('imagen', Buffer.from('fake-jpeg-bytes'), {
        filename: 'avatar.jpg',
        contentType: 'image/jpeg',
      });

    expect(res.status).toBe(200);
    expect(mockUploadToCloudinary).toHaveBeenCalledTimes(1);
    expect(mockActualizarUsuario).toHaveBeenCalledTimes(1);
  });

  it('acepta actualización de solo imagen (sin campos de texto en multipart/form-data)', async () => {
    const res = await request(app)
      .patch('/api/usuarios/me')
      .set('Authorization', 'Bearer token-user')
      .attach('imagen', Buffer.from('fake-jpeg-bytes'), {
        filename: 'avatar.jpg',
        contentType: 'image/jpeg',
      });

    expect(res.status).toBe(200);
    expect(mockUploadToCloudinary).toHaveBeenCalledTimes(1);
    expect(mockActualizarUsuario).toHaveBeenCalledTimes(1);
  });
});
