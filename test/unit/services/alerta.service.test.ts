import { AlertaService } from "../../../src/services/alerta.service";

describe("AlertaService", () => {
  let errorSpy: jest.SpyInstance;
  let warnSpy: jest.SpyInstance;
  let mockFetch: jest.Mock;

  beforeEach(() => {
    errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
    mockFetch = jest.fn().mockResolvedValue({ ok: true, status: 200 });
  });

  afterEach(() => {
    errorSpy.mockRestore();
    warnSpy.mockRestore();
    jest.useRealTimers();
  });

  it("envía una alerta por webhook HTTP con payload compatible con Discord/Slack y redacta PII", async () => {
    const service = new AlertaService({
      webhookUrl: () => "https://hooks.example.com/alerts",
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    const enviada = await service.alertarReembolsoFallido({
      pedidoId: 88,
      paymentId: "998877",
      paqueteId: 12,
      motivo: "Error comunicando usuario ana@privado.com",
    });

    expect(enviada).toBe(true);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe("https://hooks.example.com/alerts");
    expect(init.method).toBe("POST");

    const body = JSON.parse(init.body);
    expect(body.evento).toBe("REEMBOLSO_FALLIDO");
    expect(body.severidad).toBe("critical");
    expect(body.content).toContain("REEMBOLSO_FALLIDO");
    expect(body.text).toBe(body.content);
    expect(body.embeds).toHaveLength(1);
    expect(body.embeds[0]).toMatchObject({
      title: "🚨 REEMBOLSO_FALLIDO",
      color: 0xe74c3c,
    });
    expect(init.body).not.toContain("ana@privado.com");
  });

  it("dispara alerta crítica ante errores repetidos del webhook dentro de la ventana de 5 minutos", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-12-13T19:00:00.000Z"));

    const service = new AlertaService({
      webhookUrl: () => "https://hooks.example.com/alerts",
      webhookErrorThreshold: 3,
      webhookWindowMs: 5 * 60 * 1000,
      cooldownMs: 5 * 60 * 1000,
      fetchFn: mockFetch as unknown as typeof fetch,
    });

    expect(await service.registrarErrorWebhook({ paymentId: 1, status: 500, motivo: "timeout" })).toBe(false);
    jest.advanceTimersByTime(60_000);
    expect(await service.registrarErrorWebhook({ paymentId: 2, status: 500, motivo: "timeout" })).toBe(false);
    jest.advanceTimersByTime(60_000);
    // 3er error en 2 minutos (< 5 min) → alerta inmediata
    expect(await service.registrarErrorWebhook({ paymentId: 3, status: 500, motivo: "timeout" })).toBe(true);

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(body.evento).toBe("WEBHOOK_ERRORES_REPETIDOS");
    expect(body.metadata.erroresEnVentana).toBe(3);

    // 4to error dentro del cooldown no vuelve a spammear
    expect(await service.registrarErrorWebhook({ paymentId: 4, status: 500, motivo: "timeout" })).toBe(false);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("no lanza error si ALERT_WEBHOOK_URL no está configurado o si el webhook externo falla", async () => {
    const sinUrl = new AlertaService({
      webhookUrl: () => undefined,
      fetchFn: mockFetch as unknown as typeof fetch,
    });
    expect(await sinUrl.alertarCaidaServicio({ motivo: "db_down" })).toBe(false);
    expect(mockFetch).not.toHaveBeenCalled();

    mockFetch.mockRejectedValueOnce(new Error("ECONNREFUSED"));
    const conFallo = new AlertaService({
      webhookUrl: () => "https://hooks.example.com/alerts",
      fetchFn: mockFetch as unknown as typeof fetch,
    });
    await expect(conFallo.alertarCaidaServicio({ motivo: "db_down" })).resolves.toBe(false);
  });
});
