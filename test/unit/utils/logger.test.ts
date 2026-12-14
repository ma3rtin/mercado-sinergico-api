import {
  construirPaymentTraceId,
  ejecutarConContextoLog,
  enriquecerContextoLog,
  logger,
  redactarPII,
} from "../../../src/utils/logger";

describe("logger estructurado JSON y redacción de PII", () => {
  let logSpy: jest.SpyInstance;
  let warnSpy: jest.SpyInstance;
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    logSpy = jest.spyOn(console, "log").mockImplementation(() => {});
    warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
    errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    logSpy.mockRestore();
    warnSpy.mockRestore();
    errorSpy.mockRestore();
  });

  it("emite líneas JSON válidas con timestamp, level y msg", () => {
    logger.info("servidor.iniciado", { port: 3000 });

    expect(logSpy).toHaveBeenCalledTimes(1);
    const parsed = JSON.parse(logSpy.mock.calls[0][0]);
    expect(parsed).toMatchObject({
      level: "info",
      msg: "servidor.iniciado",
      port: 3000,
    });
    expect(typeof parsed.timestamp).toBe("string");
  });

  it("redacta recursivamente email, nombre, teléfono, dirección, contraseña y tokens", () => {
    logger.info("evento.con_datos", {
      email: "ana@privado.com",
      nombre: "Ana Pérez",
      telefono: "1155667788",
      direccion: {
        calle: "Av. Santa Fe",
        numero: 1234,
        piso: 3,
        departamento: "B",
      },
      password: "secreto",
      authorization: "Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig",
      pedidoId: 42,
    });

    const rawLine = logSpy.mock.calls[0][0] as string;
    expect(rawLine).not.toContain("ana@privado.com");
    expect(rawLine).not.toContain("Ana Pérez");
    expect(rawLine).not.toContain("1155667788");
    expect(rawLine).not.toContain("Av. Santa Fe");
    expect(rawLine).not.toContain("secreto");
    expect(rawLine).not.toContain("eyJhbGciOiJIUzI1NiJ9");

    const parsed = JSON.parse(rawLine);
    expect(parsed.pedidoId).toBe(42);
    expect(parsed.email).toBe("[REDACTED]");
    expect(parsed.nombre).toBe("[REDACTED]");
    expect(parsed.telefono).toBe("[REDACTED]");
    expect(parsed.direccion).toBe("[REDACTED]");
  });

  it("redacta correos y bearer tokens incrustados dentro de strings y mensajes de Error", () => {
    const err = new Error("Falló envío a comprador@gmail.com con Bearer abc123token");
    logger.error("operacion.fallida", {
      detalle: "Contacto: juan.perez@test.com teléfono: +54 11 5555-4444",
      error: err,
    });

    const rawLine = errorSpy.mock.calls[0][0] as string;
    expect(rawLine).not.toContain("comprador@gmail.com");
    expect(rawLine).not.toContain("juan.perez@test.com");
    expect(rawLine).not.toContain("abc123token");
    expect(rawLine).not.toContain("5555-4444");

    const parsed = JSON.parse(rawLine);
    expect(parsed.error.message).toContain("[REDACTED_EMAIL]");
    expect(parsed.error.message).toContain("Bearer [REDACTED]");
  });

  it("conserva el stack trace del Error, redactado", () => {
    const err = new Error("Falló envío a comprador@gmail.com");
    logger.error("operacion.fallida", { error: err });

    const parsed = JSON.parse(errorSpy.mock.calls[0][0] as string);
    expect(parsed.error.stack).toContain("logger.test");
    expect(parsed.error.stack).toContain("[REDACTED_EMAIL]");
    expect(parsed.error.stack).not.toContain("comprador@gmail.com");
  });

  it("propaga requestId, pedidoId, paymentId y paymentTraceId por AsyncLocalStorage", () => {
    ejecutarConContextoLog({ requestId: "req-99" }, () => {
      enriquecerContextoLog({
        pedidoId: 77,
        paymentId: 555111,
        paymentTraceId: construirPaymentTraceId(77),
      });
      logger.warn("pago.estado", { mpStatus: "pending" });
    });

    const parsed = JSON.parse(warnSpy.mock.calls[0][0]);
    expect(parsed).toMatchObject({
      level: "warn",
      msg: "pago.estado",
      requestId: "req-99",
      pedidoId: 77,
      paymentId: 555111,
      paymentTraceId: "pay_pedido_77",
      mpStatus: "pending",
    });
  });

  it("soporta referencias circulares sin lanzar excepciones", () => {
    const obj: Record<string, unknown> = { pedidoId: 1 };
    obj.self = obj;

    expect(() => redactarPII(obj)).not.toThrow();
    const res = redactarPII(obj) as Record<string, unknown>;
    expect(res.self).toBe("[Circular]");
  });
});
