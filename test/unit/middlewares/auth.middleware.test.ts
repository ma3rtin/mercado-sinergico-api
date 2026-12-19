import { authMiddleware, optionalAuthMiddleware, rolMiddleware } from '../../../src/middlewares/auth.middleware';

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

function usuarioEnBase(overrides: Record<string, unknown> = {}) {
  return {
    email: 'usuario@test.com',
    emailVerificadoEn: new Date(),
    tokenVersion: 0,
    rol: { nombre: 'Usuario' },
    ...overrides,
  };
}

describe('authMiddleware', () => {
  let req: any;
  let res: any;
  let next: jest.Mock;
  let statusMock: jest.Mock;
  let jsonMock: jest.Mock;
  let mocks: ReturnType<typeof require>['__mocks'];
  const { decodificarToken } = require('../../../src/auth/jwt');

  beforeEach(() => {
    jest.clearAllMocks();
    jsonMock = jest.fn();
    statusMock = jest.fn(() => ({ json: jsonMock }));
    res = { status: statusMock } as any;
    next = jest.fn();
    mocks = require('../../../src/prisma/client').__mocks;
  });

  it('debería responder 401 si falta el header Authorization', async () => {
    req = { headers: {} };

    await authMiddleware(req, res, next);

    expect(statusMock).toHaveBeenCalledWith(401);
    expect(jsonMock).toHaveBeenCalledWith({ message: 'Token no proporcionado' });
    expect(next).not.toHaveBeenCalled();
  });

  it('debería responder 401 si el token es inválido', async () => {
    req = { headers: { authorization: 'Bearer token-invalido' } };
    decodificarToken.mockRejectedValueOnce(new Error('JWT malformed'));

    await authMiddleware(req, res, next);

    expect(statusMock).toHaveBeenCalledWith(401);
    expect(jsonMock).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringContaining('inválido') }));
    expect(next).not.toHaveBeenCalled();
  });

  it('debería rechazar con 403 y EMAIL_NO_VERIFICADO si el usuario no tiene email verificado', async () => {
    req = { headers: { authorization: 'Bearer token-valido' } };
    decodificarToken.mockResolvedValueOnce({ id: 5, email: 'pendiente@test.com', rol: 'Usuario', tokenVersion: 0 });
    mocks.mockUsuarioFindUnique.mockResolvedValueOnce(usuarioEnBase({ emailVerificadoEn: null }));

    await authMiddleware(req, res, next);

    expect(statusMock).toHaveBeenCalledWith(403);
    expect(jsonMock).toHaveBeenCalledWith({
      message: 'Confirmá tu correo electrónico antes de continuar',
      code: 'EMAIL_NO_VERIFICADO',
    });
    expect(next).not.toHaveBeenCalled();
  });

  it('adjunta req.user con email y rol leídos de la base, no del token', async () => {
    req = { headers: { authorization: 'Bearer token-valido' } };
    decodificarToken.mockResolvedValueOnce({ id: 5, email: 'viejo@test.com', rol: 'Administrador', tokenVersion: 0 });
    mocks.mockUsuarioFindUnique.mockResolvedValueOnce(
      usuarioEnBase({ email: 'nuevo@test.com', rol: { nombre: 'Usuario' } })
    );

    await authMiddleware(req, res, next);

    expect(req.user).toEqual({ id: 5, email: 'nuevo@test.com', rol: 'Usuario' });
    expect(next).toHaveBeenCalledTimes(1);
    expect(statusMock).not.toHaveBeenCalled();
  });

  it('un admin degradado en la base pierde el acceso admin en el siguiente request', async () => {
    req = { headers: { authorization: 'Bearer token-de-admin' } };
    decodificarToken.mockResolvedValueOnce({ id: 5, email: 'ex-admin@test.com', rol: 'Administrador', tokenVersion: 0 });
    mocks.mockUsuarioFindUnique.mockResolvedValueOnce(usuarioEnBase({ rol: { nombre: 'Usuario' } }));

    await authMiddleware(req, res, next);
    rolMiddleware(['Administrador'])(req, res, next);

    expect(statusMock).toHaveBeenCalledWith(403);
    expect(jsonMock).toHaveBeenCalledWith({ message: 'Acceso denegado' });
    // next sólo lo llamó authMiddleware, no rolMiddleware
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('un usuario ascendido a admin en la base obtiene el acceso sin volver a loguearse', async () => {
    req = { headers: { authorization: 'Bearer token-de-usuario' } };
    decodificarToken.mockResolvedValueOnce({ id: 5, email: 'nuevo-admin@test.com', rol: 'Usuario', tokenVersion: 0 });
    mocks.mockUsuarioFindUnique.mockResolvedValueOnce(usuarioEnBase({ rol: { nombre: 'Administrador' } }));

    await authMiddleware(req, res, next);
    rolMiddleware(['Administrador'])(req, res, next);

    expect(statusMock).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledTimes(2);
  });

  it('responde 401 si la versión del token es anterior a la de la base (sesión revocada)', async () => {
    req = { headers: { authorization: 'Bearer token-revocado' } };
    decodificarToken.mockResolvedValueOnce({ id: 5, email: 'usuario@test.com', rol: 'Usuario', tokenVersion: 2 });
    mocks.mockUsuarioFindUnique.mockResolvedValueOnce(usuarioEnBase({ tokenVersion: 3 }));

    await authMiddleware(req, res, next);

    expect(statusMock).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
    expect(req.user).toBeUndefined();
  });

  it('acepta un token emitido con la versión vigente', async () => {
    req = { headers: { authorization: 'Bearer token-vigente' } };
    decodificarToken.mockResolvedValueOnce({ id: 5, email: 'usuario@test.com', rol: 'Usuario', tokenVersion: 3 });
    mocks.mockUsuarioFindUnique.mockResolvedValueOnce(usuarioEnBase({ tokenVersion: 3 }));

    await authMiddleware(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(statusMock).not.toHaveBeenCalled();
  });

  it('acepta un token previo a tokenVersion mientras la versión en base siga en 0', async () => {
    req = { headers: { authorization: 'Bearer token-legacy' } };
    decodificarToken.mockResolvedValueOnce({ id: 5, email: 'usuario@test.com', rol: 'Usuario' });
    mocks.mockUsuarioFindUnique.mockResolvedValueOnce(usuarioEnBase({ tokenVersion: 0 }));

    await authMiddleware(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
  });

  it('rechaza un token previo a tokenVersion si la versión en base ya se incrementó', async () => {
    req = { headers: { authorization: 'Bearer token-legacy' } };
    decodificarToken.mockResolvedValueOnce({ id: 5, email: 'usuario@test.com', rol: 'Usuario' });
    mocks.mockUsuarioFindUnique.mockResolvedValueOnce(usuarioEnBase({ tokenVersion: 1 }));

    await authMiddleware(req, res, next);

    expect(statusMock).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('responde 401 si el usuario del token ya no existe', async () => {
    req = { headers: { authorization: 'Bearer token-huerfano' } };
    decodificarToken.mockResolvedValueOnce({ id: 99, email: 'borrado@test.com', rol: 'Usuario', tokenVersion: 0 });
    mocks.mockUsuarioFindUnique.mockResolvedValueOnce(null);

    await authMiddleware(req, res, next);

    expect(statusMock).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });
});

describe('optionalAuthMiddleware', () => {
  let req: any;
  let res: any;
  let next: jest.Mock;
  let mocks: ReturnType<typeof require>['__mocks'];
  const { decodificarToken } = require('../../../src/auth/jwt');

  beforeEach(() => {
    jest.clearAllMocks();
    res = { status: jest.fn().mockReturnThis() } as any;
    next = jest.fn();
    mocks = require('../../../src/prisma/client').__mocks;
  });

  it('continúa sin req.user cuando no hay header Authorization', async () => {
    req = { headers: {} };

    await optionalAuthMiddleware(req, res, next);

    expect(req.user).toBeUndefined();
    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
  });

  it('continúa sin req.user cuando el token es inválido', async () => {
    req = { headers: { authorization: 'Bearer invalido' } };
    decodificarToken.mockRejectedValueOnce(new Error('invalid'));

    await optionalAuthMiddleware(req, res, next);

    expect(req.user).toBeUndefined();
    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
  });

  it('no adjunta req.user si el email no está verificado', async () => {
    req = { headers: { authorization: 'Bearer token-valido' } };
    decodificarToken.mockResolvedValueOnce({ id: 5, email: 'a@b.com', rol: 'Administrador', tokenVersion: 0 });
    mocks.mockUsuarioFindUnique.mockResolvedValueOnce(
      usuarioEnBase({ emailVerificadoEn: null, rol: { nombre: 'Administrador' } })
    );

    await optionalAuthMiddleware(req, res, next);

    expect(req.user).toBeUndefined();
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('continúa como anónimo si la sesión fue revocada', async () => {
    req = { headers: { authorization: 'Bearer token-revocado' } };
    decodificarToken.mockResolvedValueOnce({ id: 1, email: 'admin@test.com', rol: 'Administrador', tokenVersion: 0 });
    mocks.mockUsuarioFindUnique.mockResolvedValueOnce(
      usuarioEnBase({ tokenVersion: 1, rol: { nombre: 'Administrador' } })
    );

    await optionalAuthMiddleware(req, res, next);

    expect(req.user).toBeUndefined();
    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
  });

  it('adjunta req.user con el rol de la base si el token es válido y el email está verificado', async () => {
    req = { headers: { authorization: 'Bearer token-valido' } };
    decodificarToken.mockResolvedValueOnce({ id: 1, email: 'admin@test.com', rol: 'Administrador', tokenVersion: 0 });
    mocks.mockUsuarioFindUnique.mockResolvedValueOnce(
      usuarioEnBase({ email: 'admin@test.com', rol: { nombre: 'Usuario' } })
    );

    await optionalAuthMiddleware(req, res, next);

    expect(req.user).toEqual({ id: 1, email: 'admin@test.com', rol: 'Usuario' });
    expect(next).toHaveBeenCalledTimes(1);
  });
});
