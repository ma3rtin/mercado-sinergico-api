import { plainToInstance } from 'class-transformer';
import { validate, ValidationError, ValidatorOptions } from 'class-validator';
import { NextFunction, Request, RequestHandler, Response } from 'express';

export const OPCIONES_VALIDACION_GLOBAL: Readonly<ValidatorOptions> = Object.freeze({
  whitelist: true,
  forbidNonWhitelisted: true,
  forbidUnknownValues: true,
});

export const VALIDACION_ENTRADA_METADATA = Symbol('validacionEntradaMetadata');

export type ValidacionEntradaMetadata =
  | {
      tipo: 'dto';
      dtoClass: new () => object;
      permitirBodyVacio: boolean;
    }
  | {
      tipo: 'sin_body';
    };

export type MiddlewareConValidacion = RequestHandler & {
  [VALIDACION_ENTRADA_METADATA]?: ValidacionEntradaMetadata;
};

export interface OpcionesValidarDto {
  permitirBodyVacio?: boolean;
}

function esObjetoPlano(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function tieneArchivosSubidos(req: Request): boolean {
  if (req.file) return true;
  if (!req.files) return false;
  if (Array.isArray(req.files)) return req.files.length > 0;
  return Object.values(req.files).some((arr) => Array.isArray(arr) && arr.length > 0);
}

function aplanarErroresValidacion(
  errors: ValidationError[],
  prefijo = ''
): Array<{ property: string; constraints: Record<string, string> | undefined }> {
  const resultado: Array<{ property: string; constraints: Record<string, string> | undefined }> = [];

  for (const error of errors) {
    const ruta = prefijo ? `${prefijo}.${error.property}` : error.property;
    if (error.constraints && Object.keys(error.constraints).length > 0) {
      resultado.push({
        property: ruta,
        constraints: error.constraints,
      });
    }
    if (error.children && error.children.length > 0) {
      resultado.push(...aplanarErroresValidacion(error.children, ruta));
    }
  }

  return resultado;
}

export function validarDto<T extends object>(
  dtoClass: new () => T,
  opciones: OpcionesValidarDto = {}
): MiddlewareConValidacion {
  const { permitirBodyVacio = false } = opciones;

  const middleware: MiddlewareConValidacion = async (
    req: Request,
    res: Response,
    next: NextFunction
  ) => {
    const bodyEsUndefinedONull = req.body === undefined || req.body === null;
    const bodyEsObjetoVacio = esObjetoPlano(req.body) && Object.keys(req.body).length === 0;

    if (permitirBodyVacio && (bodyEsUndefinedONull || bodyEsObjetoVacio)) {
      req.body = plainToInstance(dtoClass, {});
      return next();
    }

    const contentType = req.headers['content-type'] || '';
    if (
      !contentType.includes('application/json') &&
      !contentType.includes('multipart/form-data')
    ) {
      return res.status(400).json({
        message: 'El body debe enviarse en formato JSON o multipart/form-data',
      });
    }

    const hayArchivos = tieneArchivosSubidos(req);

    if (bodyEsUndefinedONull || bodyEsObjetoVacio) {
      if (hayArchivos && contentType.includes('multipart/form-data')) {
        const dto = plainToInstance(dtoClass, {});
        const errors = await validate(dto, OPCIONES_VALIDACION_GLOBAL);
        if (errors.length > 0) {
          return res.status(400).json({
            message: 'Datos inválidos',
            errors: aplanarErroresValidacion(errors),
          });
        }
        req.body = dto;
        return next();
      }

      return res.status(400).json({
        message: 'El body no puede estar vacío',
      });
    }

    if (!esObjetoPlano(req.body)) {
      return res.status(400).json({
        message: 'Datos inválidos',
        errors: [
          {
            property: 'body',
            constraints: {
              isObject: 'El body debe ser un objeto JSON válido',
            },
          },
        ],
      });
    }

    const dto = plainToInstance(dtoClass, req.body);

    const errors = await validate(dto, OPCIONES_VALIDACION_GLOBAL);
    if (errors.length > 0) {
      return res.status(400).json({
        message: 'Datos inválidos',
        errors: aplanarErroresValidacion(errors),
      });
    }

    req.body = dto;
    return next();
  };

  middleware[VALIDACION_ENTRADA_METADATA] = {
    tipo: 'dto',
    dtoClass,
    permitirBodyVacio,
  };

  return middleware;
}

export function validarSinBody(): MiddlewareConValidacion {
  const middleware: MiddlewareConValidacion = (
    req: Request,
    res: Response,
    next: NextFunction
  ) => {
    if (req.body === undefined || req.body === null) {
      return next();
    }

    if (!esObjetoPlano(req.body)) {
      return res.status(400).json({
        message: 'Datos inválidos',
        errors: [
          {
            property: 'body',
            constraints: {
              whitelistValidation: 'Esta ruta no acepta propiedades en el body',
            },
          },
        ],
      });
    }

    const clavesDesconocidas = Object.keys(req.body);
    if (clavesDesconocidas.length > 0) {
      return res.status(400).json({
        message: 'Datos inválidos',
        errors: clavesDesconocidas.map((property) => ({
          property,
          constraints: {
            whitelistValidation: `property ${property} should not exist`,
          },
        })),
      });
    }

    return next();
  };

  middleware[VALIDACION_ENTRADA_METADATA] = {
    tipo: 'sin_body',
  };

  return middleware;
}
