import {
  OPCIONES_VALIDACION_GLOBAL,
  VALIDACION_ENTRADA_METADATA,
  validarDto,
  validarSinBody,
} from '../../../src/middlewares/validateDTO.middleware';
import { ZonaDTO } from '../../../src/dtos/direccion/zona.dto';
import { PlantillaDTO } from '../../../src/dtos/plantilla/plantilla.dto';
import { ActualizarStockVariantesDTO } from '../../../src/dtos/variante/actualizarStockVariantes.dto';
import { CrearPedidoDTO } from '../../../src/dtos/pedido/crearPedido.dto';
import { PaqueteBaseDTO } from '../../../src/dtos/paquete/paqueteBase.dto';
import { UsuarioUpdateDTO } from '../../../src/dtos/usuario/usuarioUpdate.dto';
import { MarcarPedidosEnCaminoDTO } from '../../../src/dtos/paquete/marcarPedidosEnCamino.dto';

describe('Configuración global de validación (validarDto / validarSinBody)', () => {
  let res: any;
  let next: jest.Mock;

  beforeEach(() => {
    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
    next = jest.fn();
  });

  it('expone una configuración global inmutable con whitelist, forbidNonWhitelisted y forbidUnknownValues', () => {
    expect(Object.isFrozen(OPCIONES_VALIDACION_GLOBAL)).toBe(true);
    expect(OPCIONES_VALIDACION_GLOBAL).toEqual({
      whitelist: true,
      forbidNonWhitelisted: true,
      forbidUnknownValues: true,
    });
  });

  it('marca los middlewares con metadata de validación para introspección de rutas', () => {
    const mwDto = validarDto(ZonaDTO);
    expect(mwDto[VALIDACION_ENTRADA_METADATA]).toEqual({
      tipo: 'dto',
      dtoClass: ZonaDTO,
      permitirBodyVacio: false,
    });

    const mwSinBody = validarSinBody();
    expect(mwSinBody[VALIDACION_ENTRADA_METADATA]).toEqual({
      tipo: 'sin_body',
    });
  });

  it('rechaza con 400 cuando se envían propiedades desconocidas (forbidNonWhitelisted)', async () => {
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

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Datos inválidos',
        errors: expect.arrayContaining([
          expect.objectContaining({
            property: 'rolId',
            constraints: expect.objectContaining({
              whitelistValidation: expect.any(String),
            }),
          }),
          expect.objectContaining({
            property: 'campoMalicioso',
            constraints: expect.objectContaining({
              whitelistValidation: expect.any(String),
            }),
          }),
        ]),
      })
    );
  });

  it('reemplaza req.body con la instancia validada del DTO cuando los datos son válidos', async () => {
    const req: any = {
      headers: { 'content-type': 'application/json' },
      body: {
        nombre: 'Zona Norte',
        localidades: ['1', '2'],
      },
    };

    await validarDto(ZonaDTO)(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(req.body).toBeInstanceOf(ZonaDTO);
    expect(req.body).toEqual({
      nombre: 'Zona Norte',
      localidades: [1, 2],
    });
  });

  it('rechaza con 400 propiedades desconocidas dentro de DTOs anidados (PlantillaDTO y ActualizarStockVariantesDTO)', async () => {
    const reqPlantilla: any = {
      headers: { 'content-type': 'application/json' },
      body: {
        nombre: 'Remeras',
        caracteristicas: [
          {
            nombre: 'Talle',
            campoExtraCaracteristica: true,
            opciones: [{ nombre: 'M', campoExtraOpcion: 'hack' }],
          },
        ],
      },
    };

    await validarDto(PlantillaDTO)(reqPlantilla, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(400);
    const payloadPlantilla = res.json.mock.calls[0][0];
    expect(payloadPlantilla.message).toBe('Datos inválidos');
    expect(payloadPlantilla.errors.map((e: { property: string }) => e.property)).toEqual(
      expect.arrayContaining([
        'caracteristicas.0.campoExtraCaracteristica',
        'caracteristicas.0.opciones.0.campoExtraOpcion',
      ])
    );

    res.status.mockClear();
    res.json.mockClear();

    const reqStock: any = {
      headers: { 'content-type': 'application/json' },
      body: {
        variantes: [{ id: 1, stockFisico: 5, campoInesperado: 123 }],
      },
    };

    await validarDto(ActualizarStockVariantesDTO)(reqStock, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(400);
    const payloadStock = res.json.mock.calls[0][0];
    expect(payloadStock.errors.map((e: { property: string }) => e.property)).toContain(
      'variantes.0.campoInesperado'
    );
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

  it('rechaza con 400 si el body JSON es un array en lugar de un objeto', async () => {
    const req: any = {
      headers: { 'content-type': 'application/json' },
      body: [{ nombre: 'Zona' }],
    };

    await validarDto(ZonaDTO)(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(400);
  });

  it('permite multipart/form-data con archivo y body vacío en DTOs con campos opcionales (ej. avatar)', async () => {
    const req: any = {
      headers: { 'content-type': 'multipart/form-data; boundary=---test' },
      body: {},
      file: { buffer: Buffer.from('img') },
    };

    await validarDto(UsuarioUpdateDTO)(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(req.body).toBeInstanceOf(UsuarioUpdateDTO);
  });

  it('soporta permitirBodyVacio: true permitiendo body vacío pero rechazando propiedades desconocidas', async () => {
    const reqVacio: any = { headers: {}, body: {} };
    await validarDto(MarcarPedidosEnCaminoDTO, { permitirBodyVacio: true })(reqVacio, res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(reqVacio.body).toBeInstanceOf(MarcarPedidosEnCaminoDTO);

    next.mockClear();
    const reqInvalido: any = {
      headers: { 'content-type': 'application/json' },
      body: { pedidoIds: [1, 2], extraNoPermitido: true },
    };
    await validarDto(MarcarPedidosEnCaminoDTO, { permitirBodyVacio: true })(reqInvalido, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(400);
  });

  it('acepta varianteId: null en CrearPedidoDTO y marcaId: null en PaqueteBaseDTO', async () => {
    const reqPedido: any = {
      headers: { 'content-type': 'application/json' },
      body: { productoId: 5, varianteId: null, cantidad: 2 },
    };
    await validarDto(CrearPedidoDTO)(reqPedido, res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(reqPedido.body).toBeInstanceOf(CrearPedidoDTO);
    expect(reqPedido.body.varianteId).toBeNull();

    next.mockClear();
    const reqPaquete: any = {
      headers: { 'content-type': 'application/json' },
      body: {
        nombre: 'Combo Verano',
        descripcion: 'Desc',
        categoria_id: 1,
        marcaId: null,
        productos: '1,2',
      },
    };
    await validarDto(PaqueteBaseDTO)(reqPaquete, res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(reqPaquete.body).toBeInstanceOf(PaqueteBaseDTO);
    expect(reqPaquete.body.marcaId).toBeNull();
    expect(reqPaquete.body.productos).toEqual([1, 2]);
  });

  describe('validarSinBody()', () => {
    it('permite body undefined, null o {}', () => {
      for (const body of [undefined, null, {}]) {
        next.mockClear();
        const req: any = { headers: {}, body };
        validarSinBody()(req, res, next);
        expect(next).toHaveBeenCalledTimes(1);
      }
    });

    it('rechaza con 400 cualquier propiedad enviada en el body', () => {
      const req: any = {
        headers: { 'content-type': 'application/json' },
        body: { campoDesconocido: 'valor' },
      };

      validarSinBody()(req, res, next);

      expect(next).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Datos inválidos',
          errors: [
            expect.objectContaining({
              property: 'campoDesconocido',
              constraints: expect.objectContaining({
                whitelistValidation: expect.any(String),
              }),
            }),
          ],
        })
      );
    });
  });
});
