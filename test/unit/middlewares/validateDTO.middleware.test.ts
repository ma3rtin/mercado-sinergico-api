import { validarDto } from '../../../src/middlewares/validateDTO.middleware';
import { ZonaDTO } from '../../../src/dtos/direccion/zona.dto';

describe('validarDto middleware', () => {
  let res: any;
  let next: jest.Mock;

  beforeEach(() => {
    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
    next = jest.fn();
  });

  it('elimina propiedades no declaradas en el DTO gracias a whitelist: true', async () => {
    const req: any = {
      headers: { 'content-type': 'application/json' },
      body: {
        nombre: 'Zona Norte',
        localidades: [1, 2],
        rolId: 99,
        campoMalicioso: 'inyeccion',
      },
    };

    await validarDto(ZonaDTO)(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(req.body).toEqual({
      nombre: 'Zona Norte',
      localidades: [1, 2],
    });
    expect(req.body.rolId).toBeUndefined();
    expect(req.body.campoMalicioso).toBeUndefined();
  });

  it('rechaza con 400 si faltan campos obligatorios del DTO', async () => {
    const req: any = {
      headers: { 'content-type': 'application/json' },
      body: {
        nombre: '',
      },
    };

    await validarDto(ZonaDTO)(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Datos inválidos' })
    );
  });

  it('rechaza con 400 si el content-type no es JSON ni multipart/form-data', async () => {
    const req: any = {
      headers: { 'content-type': 'text/plain' },
      body: { nombre: 'Zona' },
    };

    await validarDto(ZonaDTO)(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(400);
  });
});
