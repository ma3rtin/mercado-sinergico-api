import { createHmac } from "crypto";
import { MercadoPagoController } from "../../../src/payments/mercadopago/mercadopago.controller";
import { envs } from "../../../src/config/envs";
import { CustomError } from "../../../src/errors/custom.error";

function firmarWebhook(secret: string, dataId: string, requestId: string, ts: number) {
  const manifest = dataId
    ? `id:${dataId.toLowerCase()};request-id:${requestId};ts:${ts};`
    : `request-id:${requestId};ts:${ts};`;
  const v1 = createHmac("sha256", secret).update(manifest).digest("hex");
  return `ts=${ts},v1=${v1}`;
}

describe("MercadoPagoController", () => {
  const secretOriginal = envs.MP_WEBHOOK_SECRET;
  const frontendOriginal = envs.FRONTEND_URL;

  let pedidoPagoService: {
    confirmarPago: jest.Mock;
  };
  let controller: MercadoPagoController;
  let res: any;

  beforeEach(() => {
    jest.clearAllMocks();
    envs.MP_WEBHOOK_SECRET = "super-secret-mp-key";
    envs.FRONTEND_URL = "https://www.mercadosinergico.com.ar/";

    pedidoPagoService = {
      confirmarPago: jest.fn().mockResolvedValue({ pedidoId: 42, status: "approved" }),
    };

    controller = new MercadoPagoController(pedidoPagoService as any);

    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
      send: jest.fn().mockReturnThis(),
      redirect: jest.fn().mockReturnThis(),
    };
  });

  afterAll(() => {
    envs.MP_WEBHOOK_SECRET = secretOriginal;
    envs.FRONTEND_URL = frontendOriginal;
  });

  describe("webhook", () => {
    it("lee data.id desde req.query, valida firma + ts reciente y confirma el pago", async () => {
      const ts = Math.floor(Date.now() / 1000);
      const requestId = "req-123";
      const signature = firmarWebhook(envs.MP_WEBHOOK_SECRET!, "987654", requestId, ts);

      const req: any = {
        query: { "data.id": "987654", type: "payment" },
        headers: {
          "x-signature": signature,
          "x-request-id": requestId,
        },
        body: Buffer.from(JSON.stringify({ type: "payment" }), "utf-8"),
      };

      await controller.webhook(req, res);

      expect(pedidoPagoService.confirmarPago).toHaveBeenCalledWith(987654);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.send).toHaveBeenCalledWith("OK");
    });

    it("acepta body vacío si data.id y type vienen en req.query", async () => {
      const ts = Math.floor(Date.now() / 1000);
      const requestId = "req-empty-body";
      const signature = firmarWebhook(envs.MP_WEBHOOK_SECRET!, "555", requestId, ts);

      const req: any = {
        query: { "data.id": "555", type: "payment" },
        headers: {
          "x-signature": signature,
          "x-request-id": requestId,
        },
        body: Buffer.from("", "utf-8"),
      };

      await controller.webhook(req, res);

      expect(pedidoPagoService.confirmarPago).toHaveBeenCalledWith(555);
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it("rechaza con 401 cuando ts supera la antigüedad máxima permitida (300s)", async () => {
      const tsExpirado = Math.floor(Date.now() / 1000) - 301;
      const requestId = "req-old";
      const signature = firmarWebhook(envs.MP_WEBHOOK_SECRET!, "987654", requestId, tsExpirado);

      const req: any = {
        query: { "data.id": "987654", type: "payment" },
        headers: {
          "x-signature": signature,
          "x-request-id": requestId,
        },
        body: Buffer.from(JSON.stringify({ type: "payment", data: { id: "987654" } }), "utf-8"),
      };

      await controller.webhook(req, res);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({ error: "Firma expirada o timestamp inválido" });
      expect(pedidoPagoService.confirmarPago).not.toHaveBeenCalled();
    });

    it("rechaza con 401 cuando ts está demasiado en el futuro", async () => {
      const tsFuturo = Math.floor(Date.now() / 1000) + 120;
      const requestId = "req-future";
      const signature = firmarWebhook(envs.MP_WEBHOOK_SECRET!, "987654", requestId, tsFuturo);

      const req: any = {
        query: { "data.id": "987654", type: "payment" },
        headers: {
          "x-signature": signature,
          "x-request-id": requestId,
        },
        body: Buffer.from(JSON.stringify({ type: "payment", data: { id: "987654" } }), "utf-8"),
      };

      await controller.webhook(req, res);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(pedidoPagoService.confirmarPago).not.toHaveBeenCalled();
    });

    it("rechaza con 400 cuando data.id en req.query no coincide con body.data.id", async () => {
      const ts = Math.floor(Date.now() / 1000);
      const requestId = "req-mismatch";
      const signature = firmarWebhook(envs.MP_WEBHOOK_SECRET!, "111", requestId, ts);

      const req: any = {
        query: { "data.id": "111", type: "payment" },
        headers: {
          "x-signature": signature,
          "x-request-id": requestId,
        },
        body: Buffer.from(JSON.stringify({ type: "payment", data: { id: "222" } }), "utf-8"),
      };

      await controller.webhook(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({ error: "data.id inconsistente entre query y body" });
      expect(pedidoPagoService.confirmarPago).not.toHaveBeenCalled();
    });

    it("rechaza con 401 si la firma HMAC no coincide", async () => {
      const ts = Math.floor(Date.now() / 1000);
      const signature = firmarWebhook("otro-secreto", "987654", "req-bad", ts);

      const req: any = {
        query: { "data.id": "987654", type: "payment" },
        headers: {
          "x-signature": signature,
          "x-request-id": "req-bad",
        },
        body: Buffer.from(JSON.stringify({ type: "payment", data: { id: "987654" } }), "utf-8"),
      };

      await controller.webhook(req, res);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({ error: "Firma inválida" });
      expect(pedidoPagoService.confirmarPago).not.toHaveBeenCalled();
    });
  });

  describe("redirects de retorno post-pago", () => {
    it("/success verifica el pago en MP y redirige con feedback completo", async () => {
      const req: any = {
        query: {
          payment_id: "777888",
          status: "approved",
          external_reference: "42",
        },
      };

      await controller.success(req, res);

      expect(pedidoPagoService.confirmarPago).toHaveBeenCalledWith(777888);
      expect(res.redirect).toHaveBeenCalledTimes(1);

      const redirectedUrl = new URL(res.redirect.mock.calls[0][0]);
      expect(redirectedUrl.origin + redirectedUrl.pathname).toBe(
        "https://www.mercadosinergico.com.ar/mis-pedidos"
      );
      expect(redirectedUrl.searchParams.get("pago")).toBe("success");
      expect(redirectedUrl.searchParams.get("status")).toBe("approved");
      expect(redirectedUrl.searchParams.get("pedidoId")).toBe("42");
      expect(redirectedUrl.searchParams.get("paymentId")).toBe("777888");
      expect(redirectedUrl.searchParams.get("mensaje")).toContain("aprobado");
    });

    it("/success refleja el estado real si MP indica que el pago está pending", async () => {
      pedidoPagoService.confirmarPago.mockResolvedValue({ pedidoId: 42, status: "in_process" });

      const req: any = {
        query: {
          payment_id: "777888",
          status: "approved",
          external_reference: "42",
        },
      };

      await controller.success(req, res);

      const redirectedUrl = new URL(res.redirect.mock.calls[0][0]);
      expect(redirectedUrl.searchParams.get("pago")).toBe("pending");
      expect(redirectedUrl.searchParams.get("status")).toBe("in_process");
      expect(redirectedUrl.searchParams.get("mensaje")).toContain("pendiente");
    });

    it("/success informa error de negocio si confirmarPago falla con 4xx sin romper el redirect", async () => {
      pedidoPagoService.confirmarPago.mockRejectedValue(
        new CustomError("No hay suficientes cupos disponibles en el paquete.", 409)
      );

      const req: any = {
        query: {
          payment_id: "777888",
          status: "approved",
          external_reference: "42",
        },
      };

      await controller.success(req, res);

      const redirectedUrl = new URL(res.redirect.mock.calls[0][0]);
      expect(redirectedUrl.searchParams.get("pago")).toBe("error");
      expect(redirectedUrl.searchParams.get("mensaje")).toBe(
        "No hay suficientes cupos disponibles en el paquete."
      );
    });

    it("/failure sanitiza valores 'null' de MP y redirige con mensaje de rechazo", async () => {
      const req: any = {
        query: {
          payment_id: "null",
          status: "null",
          external_reference: "42",
        },
      };

      await controller.failure(req, res);

      expect(pedidoPagoService.confirmarPago).not.toHaveBeenCalled();
      const redirectedUrl = new URL(res.redirect.mock.calls[0][0]);
      expect(redirectedUrl.searchParams.get("pago")).toBe("failure");
      expect(redirectedUrl.searchParams.get("status")).toBe("rejected");
      expect(redirectedUrl.searchParams.get("pedidoId")).toBe("42");
      expect(redirectedUrl.searchParams.get("paymentId")).toBeNull();
      expect(redirectedUrl.searchParams.get("mensaje")).toContain("rechazado");
    });

    it("/pending redirige con estado pending y mensaje informativo", async () => {
      pedidoPagoService.confirmarPago.mockResolvedValue({ pedidoId: 15, status: "pending" });

      const req: any = {
        query: {
          collection_id: "12345",
          collection_status: "pending",
          external_reference: "15",
        },
      };

      await controller.pending(req, res);

      expect(pedidoPagoService.confirmarPago).toHaveBeenCalledWith(12345);
      const redirectedUrl = new URL(res.redirect.mock.calls[0][0]);
      expect(redirectedUrl.searchParams.get("pago")).toBe("pending");
      expect(redirectedUrl.searchParams.get("status")).toBe("pending");
      expect(redirectedUrl.searchParams.get("pedidoId")).toBe("15");
      expect(redirectedUrl.searchParams.get("paymentId")).toBe("12345");
    });
  });
});
