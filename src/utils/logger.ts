import { AsyncLocalStorage } from 'node:async_hooks';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogContext {
  requestId?: string;
  paymentTraceId?: string;
  pedidoId?: number;
  paymentId?: number | string;
}

const logContextStorage = new AsyncLocalStorage<LogContext>();

const CLAVES_SENSIBLES = new Set([
  'email',
  'correo',
  'correos',
  'mail',
  'para',
  'to',
  'cc',
  'bcc',
  'nombre',
  'apellido',
  'fullname',
  'firstname',
  'lastname',
  'telefono',
  'celular',
  'phone',
  'direccion',
  'address',
  'calle',
  'piso',
  'departamento',
  'dpto',
  'codigo_postal',
  'codigopostal',
  'cp',
  'observaciones',
  'password',
  'contrasena',
  'token',
  'authorization',
  'cookie',
  'x-signature',
  'secret',
  'apikey',
  'private_key',
  'payer',
  'usuario',
  'comprador',
]);

const REGEX_EMAIL = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const REGEX_TELEFONO_ETIQUETADO =
  /\b(tel[eé]fono|celular|phone|tel)\s*[:=]\s*\+?[\d\s\-()]{6,20}/gi;
const REGEX_BEARER = /\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi;

function normalizarClave(clave: string): string {
  return clave
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function esClaveSensible(clave: string): boolean {
  const normalizada = normalizarClave(clave);
  if (CLAVES_SENSIBLES.has(normalizada)) return true;

  return (
    normalizada.includes('email') ||
    normalizada.includes('correo') ||
    normalizada.includes('password') ||
    normalizada.includes('contrasena') ||
    normalizada.includes('telefono') ||
    normalizada.includes('direccion') ||
    normalizada.includes('secret') ||
    normalizada.endsWith('token')
  );
}

export function redactarTextoPII(texto: string): string {
  return texto
    .replace(REGEX_EMAIL, '[REDACTED_EMAIL]')
    .replace(REGEX_TELEFONO_ETIQUETADO, '$1: [REDACTED]')
    .replace(REGEX_BEARER, 'Bearer [REDACTED]');
}

function serializarError(error: Error, visitados: WeakSet<object>): Record<string, unknown> {
  const base: Record<string, unknown> = {
    name: error.name,
    message: redactarTextoPII(error.message || ''),
  };

  // La primera línea del stack repite el mensaje: se redacta igual que él.
  if (error.stack) base.stack = redactarTextoPII(error.stack);

  const errRecord = error as unknown as Record<string, unknown>;
  if (typeof errRecord.status === 'number') base.status = errRecord.status;
  if (typeof errRecord.code === 'string' || typeof errRecord.code === 'number') {
    base.code = errRecord.code;
  }
  if (errRecord.cause instanceof Error && !visitados.has(errRecord.cause)) {
    visitados.add(errRecord.cause);
    base.cause = serializarError(errRecord.cause, visitados);
  }

  return base;
}

export function redactarPII(valor: unknown, visitados = new WeakSet<object>()): unknown {
  if (valor === null || valor === undefined) return valor;

  if (typeof valor === 'string') {
    return redactarTextoPII(valor);
  }

  if (typeof valor === 'number' || typeof valor === 'boolean') {
    return valor;
  }

  if (valor instanceof Date) {
    return Number.isNaN(valor.getTime()) ? null : valor.toISOString();
  }

  if (valor instanceof Error) {
    if (visitados.has(valor)) return '[Circular]';
    visitados.add(valor);
    return serializarError(valor, visitados);
  }

  if (Array.isArray(valor)) {
    if (visitados.has(valor)) return '[Circular]';
    visitados.add(valor);
    return valor.map((item) => redactarPII(item, visitados));
  }

  if (typeof valor === 'object') {
    if (visitados.has(valor as object)) return '[Circular]';
    visitados.add(valor as object);

    const resultado: Record<string, unknown> = {};
    for (const [clave, val] of Object.entries(valor as Record<string, unknown>)) {
      if (val === undefined) continue;
      if (esClaveSensible(clave)) {
        resultado[clave] = '[REDACTED]';
      } else {
        resultado[clave] = redactarPII(val, visitados);
      }
    }
    return resultado;
  }

  return String(valor);
}

export function construirPaymentTraceId(pedidoId: number): string {
  return `pay_pedido_${pedidoId}`;
}

export function ejecutarConContextoLog<T>(contexto: LogContext, fn: () => T): T {
  const actual = logContextStorage.getStore();
  return logContextStorage.run({ ...actual, ...contexto }, fn);
}

export function enriquecerContextoLog(contexto: Partial<LogContext>): void {
  const actual = logContextStorage.getStore();
  if (!actual) return;
  Object.assign(actual, contexto);
}

export function obtenerContextoLog(): LogContext | undefined {
  return logContextStorage.getStore();
}

function emitir(level: LogLevel, msg: string, meta?: Record<string, unknown>): void {
  const contexto = logContextStorage.getStore();
  const payloadBase: Record<string, unknown> = {
    timestamp: new Date().toISOString(),
    level,
    msg: redactarTextoPII(msg),
    ...(contexto ?? {}),
    ...(meta ?? {}),
  };

  const sanitizado = redactarPII(payloadBase);
  const linea = JSON.stringify(sanitizado);

  if (level === 'error') {
    console.error(linea);
  } else if (level === 'warn') {
    console.warn(linea);
  } else {
    console.log(linea);
  }
}

export const logger = {
  debug(msg: string, meta?: Record<string, unknown>): void {
    emitir('debug', msg, meta);
  },
  info(msg: string, meta?: Record<string, unknown>): void {
    emitir('info', msg, meta);
  },
  warn(msg: string, meta?: Record<string, unknown>): void {
    emitir('warn', msg, meta);
  },
  error(msg: string, meta?: Record<string, unknown>): void {
    emitir('error', msg, meta);
  },
};
