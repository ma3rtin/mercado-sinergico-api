const mockSendMail = jest.fn();

jest.mock("nodemailer", () => ({
  __esModule: true,
  default: {
    createTransport: jest.fn(() => ({
      sendMail: mockSendMail,
    })),
  },
}));

import { EmailService } from "../../../src/services/email.service";
import { envs } from "../../../src/config/envs";

describe("EmailService", () => {
  let service: EmailService;

  beforeEach(() => {
    jest.clearAllMocks();
    mockSendMail.mockResolvedValue({ messageId: "test-id" });
    service = new EmailService();
  });

  it("debería enviar en 'to' y sin 'bcc' cuando hay un único destinatario (string)", async () => {
    const ok = await service.enviarEmail({
      para: "comprador@test.com",
      asunto: "Prueba individual",
      cuerpoHtml: "<p>Hola</p>",
    });

    expect(ok).toBe(true);
    expect(mockSendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        from: envs.MAILER_EMAIL,
        to: "comprador@test.com",
        subject: "Prueba individual",
        html: "<p>Hola</p>",
      })
    );
    expect(mockSendMail.mock.calls[0][0].bcc).toBeUndefined();
  });

  it("debería enviar en 'to' y sin 'bcc' cuando recibe un array con un único destinatario", async () => {
    const ok = await service.enviarEmail({
      para: ["unico@test.com"],
      asunto: "Prueba array de 1",
      cuerpoHtml: "<p>Hola</p>",
    });

    expect(ok).toBe(true);
    expect(mockSendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "unico@test.com",
      })
    );
    expect(mockSendMail.mock.calls[0][0].bcc).toBeUndefined();
  });

  it("debería enviar en 'bcc' (deduplicado) y usar MAILER_EMAIL en 'to' cuando hay múltiples destinatarios", async () => {
    const ok = await service.enviarEmail({
      para: ["ana@test.com", "juan@test.com", "ana@test.com", " maria@test.com "],
      asunto: "Aviso grupal",
      cuerpoHtml: "<p>Hola grupo</p>",
    });

    expect(ok).toBe(true);
    const payload = mockSendMail.mock.calls[0][0];
    expect(payload.to).toBe(envs.MAILER_EMAIL);
    expect(payload.cc).toBeUndefined();
    expect(payload.bcc).toEqual(["ana@test.com", "juan@test.com", "maria@test.com"]);
  });

  it("debería partir la copia oculta en tandas que respeten el límite del proveedor", async () => {
    const para = Array.from({ length: 120 }, (_, i) => `comprador${i}@test.com`);

    const ok = await service.enviarEmail({ para, asunto: "Aviso grande", cuerpoHtml: "<p>Hola</p>" });

    expect(ok).toBe(true);
    const tandas = mockSendMail.mock.calls.map(([payload]) => payload);
    expect(tandas.map((t) => t.bcc.length)).toEqual([49, 49, 22]);
    expect(tandas.every((t) => t.to === envs.MAILER_EMAIL && t.cc === undefined)).toBe(true);
    expect(new Set(tandas.flatMap((t) => t.bcc)).size).toBe(120);
  });

  it("debería seguir con las demás tandas y retornar false si falla una", async () => {
    const consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    mockSendMail
      .mockResolvedValueOnce({ messageId: "1" })
      .mockRejectedValueOnce(new Error("SMTP caído"))
      .mockResolvedValueOnce({ messageId: "3" });
    const para = Array.from({ length: 120 }, (_, i) => `comprador${i}@test.com`);

    const ok = await service.enviarEmail({ para, asunto: "Aviso grande", cuerpoHtml: "<p>Hola</p>" });

    expect(ok).toBe(false);
    expect(mockSendMail).toHaveBeenCalledTimes(3);
    consoleErrorSpy.mockRestore();
  });

  it("debería registrar log estructurado JSON sin exponer emails al enviar con éxito", async () => {
    const consoleLogSpy = jest.spyOn(console, "log").mockImplementation(() => {});

    const ok = await service.enviarEmail({
      para: ["ana@privado.com", "juan@privado.com"],
      asunto: "Aviso grupal",
      cuerpoHtml: "<p>Hola</p>",
      pedidoIds: [11, 12],
    });

    expect(ok).toBe(true);
    const linea = consoleLogSpy.mock.calls[0][0] as string;
    expect(linea).not.toContain("ana@privado.com");
    expect(linea).not.toContain("juan@privado.com");
    const parsed = JSON.parse(linea);
    expect(parsed).toMatchObject({
      level: "info",
      msg: "email.enviado",
      cantidadDestinatarios: 2,
      pedidoIds: [11, 12],
    });
    consoleLogSpy.mockRestore();
  });

  it("debería retornar false y registrar los pedidoIds en JSON sin PII si el transporter falla (error SMTP)", async () => {
    const consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    mockSendMail.mockRejectedValue(new Error("SMTP connection refused"));

    const ok = await service.enviarEmail({
      para: ["ana@test.com", "juan@test.com", "maria@test.com"],
      asunto: "Fallo SMTP",
      cuerpoHtml: "<p>Hola</p>",
      pedidoIds: [101, 102, 103],
    });

    expect(ok).toBe(false);
    const logs = consoleErrorSpy.mock.calls.map(([line]) => JSON.parse(line));
    expect(logs.some((l) => l.msg === "email.fallido" && JSON.stringify(l.pedidoIds) === "[101,102,103]")).toBe(true);
    for (const [line] of consoleErrorSpy.mock.calls) {
      expect(line).not.toContain("ana@test.com");
      expect(line).not.toContain("juan@test.com");
      expect(line).not.toContain("maria@test.com");
    }
    consoleErrorSpy.mockRestore();
  });

  it("debería retornar false y no llamar sendMail si no hay destinatarios válidos", async () => {
    const consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => {});

    const ok = await service.enviarEmail({
      para: ["", "   "],
      asunto: "Sin destinatarios",
      cuerpoHtml: "<p>Hola</p>",
    });

    expect(ok).toBe(false);
    expect(mockSendMail).not.toHaveBeenCalled();
    consoleErrorSpy.mockRestore();
  });

  it("debería retornar false y no llamar sendMail si faltan template y cuerpoHtml", async () => {
    const consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => {});

    const ok = await service.enviarEmail({
      para: "ana@test.com",
      asunto: "Sin cuerpo",
    });

    expect(ok).toBe(false);
    expect(mockSendMail).not.toHaveBeenCalled();
    consoleErrorSpy.mockRestore();
  });
});
