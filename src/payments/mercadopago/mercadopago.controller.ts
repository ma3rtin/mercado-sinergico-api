import { createHmac, timingSafeEqual } from 'crypto';
import { Request, Response } from 'express';
import { PedidoPagoService } from '../../services/pedidoPago.service.js';
import { envs } from '../../config/envs.js';
import { CustomError } from '../../errors/custom.error.js';
import {
  construirPaymentTraceId,
  enriquecerContextoLog,
  logger,
} from '../../utils/logger.js';
import { alertaService } from '../../services/alerta.service.js';

interface MercadoPagoWebhook {
  type?: string;
  data?: {
    id?: number | string;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

type ResultadoPago = 'success' | 'failure' | 'pending';

const MAX_WEBHOOK_AGE_SECONDS = 300;
const MAX_CLOCK_SKEW_SECONDS = 60;

export class MercadoPagoController {
  constructor(private pedidoPagoService: PedidoPagoService) {}

  private extraerParamQuery(value: unknown): string | undefined {
    const raw =
      typeof value === 'string'
        ? value.trim()
        : Array.isArray(value) && typeof value[0] === 'string'
          ? value[0].trim()
          : '';

    if (!raw) return undefined;
    const lower = raw.toLowerCase();
    if (lower === 'null' || lower === 'undefined') {
      return undefined;
    }
    return raw;
  }

  private extraerDataIdDesdeQuery(req: Request): string | undefined {
    const query = req.query as Record<string, unknown>;
    const nestedData =
      query.data && typeof query.data === 'object'
        ? (query.data as Record<string, unknown>)
        : undefined;

    return (
      this.extraerParamQuery(query['data.id']) ??
      this.extraerParamQuery(nestedData?.id) ??
      this.extraerParamQuery(query.id)
    );
  }

  private parsearBodyWebhook(rawInput: unknown): MercadoPagoWebhook {
    if (Buffer.isBuffer(rawInput)) {
      const rawText = rawInput.toString('utf-8').trim();
      return rawText ? (JSON.parse(rawText) as MercadoPagoWebhook) : {};
    }
    if (typeof rawInput === 'string') {
      const rawText = rawInput.trim();
      return rawText ? (JSON.parse(rawText) as MercadoPagoWebhook) : {};
    }
    if (rawInput && typeof rawInput === 'object') {
      return rawInput as MercadoPagoWebhook;
    }
    return {};
  }

  private parsearFirmaHeader(xSignature: string): { ts?: string; v1?: string } {
    let ts: string | undefined;
    let v1: string | undefined;

    for (const part of xSignature.split(',')) {
      const [rawKey, ...rest] = part.split('=');
      if (!rawKey || rest.length === 0) continue;
      const key = rawKey.trim().toLowerCase();
      const val = rest.join('=').trim();
      if (key === 'ts') ts = val;
      if (key === 'v1') v1 = val;
    }

    return { ts, v1 };
  }

  private validarTimestampFirma(ts: string): boolean {
    if (!/^\d+$/.test(ts)) {
      return false;
    }

    const tsNum = Number(ts);
    if (!Number.isFinite(tsNum) || tsNum <= 0) {
      return false;
    }

    // MP envía ts en segundos (Unix epoch), pero toleramos milisegundos si supera 1e12
    const tsSeconds = tsNum >= 1e12 ? Math.floor(tsNum / 1000) : tsNum;
    const nowSeconds = Math.floor(Date.now() / 1000);
    const ageSeconds = nowSeconds - tsSeconds;

    return ageSeconds <= MAX_WEBHOOK_AGE_SECONDS && tsSeconds - nowSeconds <= MAX_CLOCK_SKEW_SECONDS;
  }

  private construirMensajeFeedback(resultado: ResultadoPago | 'error', status?: string): {
    pago: ResultadoPago | 'error';
    status: string;
    mensaje: string;
  } {
    const normalizedStatus = status?.trim().toLowerCase();

    if (normalizedStatus === 'approved') {
      return {
        pago: 'success',
        status: 'approved',
        mensaje: 'Tu pago fue aprobado y tu pedido quedó confirmado.',
      };
    }

    if (
      normalizedStatus === 'pending' ||
      normalizedStatus === 'in_process' ||
      normalizedStatus === 'authorized'
    ) {
      return {
        pago: 'pending',
        status: normalizedStatus,
        mensaje: 'Tu pago está pendiente de acreditación. Te avisaremos apenas se confirme.',
      };
    }

    if (
      normalizedStatus === 'rejected' ||
      normalizedStatus === 'cancelled' ||
      normalizedStatus === 'refunded' ||
      normalizedStatus === 'charged_back'
    ) {
      return {
        pago: 'failure',
        status: normalizedStatus,
        mensaje:
          normalizedStatus === 'refunded' || normalizedStatus === 'charged_back'
            ? 'El pago fue reembolsado o revertido.'
            : 'El pago no pudo completarse o fue rechazado. Podés reintentar desde Mis pedidos.',
      };
    }

    if (resultado === 'success') {
      return {
        pago: 'success',
        status: 'approved',
        mensaje: 'Tu pago fue aprobado y tu pedido quedó confirmado.',
      };
    }

    if (resultado === 'pending') {
      return {
        pago: 'pending',
        status: 'pending',
        mensaje: 'Tu pago está pendiente de acreditación. Te avisaremos apenas se confirme.',
      };
    }

    return {
      pago: resultado,
      status: normalizedStatus || 'rejected',
      mensaje: 'El pago no pudo completarse o fue rechazado. Podés reintentar desde Mis pedidos.',
    };
  }

  private async manejarRetornoPago(
    req: Request,
    res: Response,
    resultadoDefault: ResultadoPago
  ) {
    const paymentIdRaw =
      this.extraerParamQuery(req.query.payment_id) ??
      this.extraerParamQuery(req.query.collection_id);
    const statusQuery =
      this.extraerParamQuery(req.query.status) ??
      this.extraerParamQuery(req.query.collection_status);
    const externalRef = this.extraerParamQuery(req.query.external_reference);

    const parsedPaymentId = paymentIdRaw ? Number(paymentIdRaw) : NaN;
    const validPaymentId =
      Number.isInteger(parsedPaymentId) && parsedPaymentId > 0 ? parsedPaymentId : undefined;

    const parsedExternalRef = externalRef ? Number(externalRef) : NaN;
    let pedidoId =
      Number.isInteger(parsedExternalRef) && parsedExternalRef > 0
        ? parsedExternalRef
        : undefined;

    let feedback = this.construirMensajeFeedback(resultadoDefault, statusQuery);

    if (validPaymentId || pedidoId) {
      enriquecerContextoLog({
        ...(validPaymentId ? { paymentId: validPaymentId } : {}),
        ...(pedidoId ? { pedidoId, paymentTraceId: construirPaymentTraceId(pedidoId) } : {}),
      });
    }

    logger.info('pago.retorno.recibido', {
      resultadoDefault,
      paymentId: validPaymentId,
      pedidoId,
      statusQuery,
    });

    if (validPaymentId) {
      try {
        const confirmacion = await this.pedidoPagoService.confirmarPago(validPaymentId);
        if (confirmacion) {
          pedidoId = confirmacion.pedidoId ?? pedidoId;
          feedback = this.construirMensajeFeedback(resultadoDefault, confirmacion.status);
        }
      } catch (error) {
        logger.error('pago.retorno.error', {
          resultadoDefault,
          paymentId: validPaymentId,
          pedidoId,
          error,
        });
        if (error instanceof CustomError && error.status >= 400 && error.status < 500) {
          feedback = {
            pago: 'error',
            status: statusQuery ?? 'error',
            mensaje: error.message,
          };
        }
      }
    }

    const redirectUrl = new URL('/mis-pedidos', envs.FRONTEND_URL);
    redirectUrl.searchParams.set('pago', feedback.pago);
    redirectUrl.searchParams.set('status', feedback.status);
    redirectUrl.searchParams.set('mensaje', feedback.mensaje);
    if (pedidoId) {
      redirectUrl.searchParams.set('pedidoId', String(pedidoId));
    }
    if (validPaymentId) {
      redirectUrl.searchParams.set('paymentId', String(validPaymentId));
    }

    return res.redirect(redirectUrl.toString());
  }

  async success(req: Request, res: Response) {
    return this.manejarRetornoPago(req, res, 'success');
  }

  async failure(req: Request, res: Response) {
    return this.manejarRetornoPago(req, res, 'failure');
  }

  async pending(req: Request, res: Response) {
    return this.manejarRetornoPago(req, res, 'pending');
  }

  async webhook(req: Request, res: Response) {
    const inicio = Date.now();
    let paymentIdLog: number | string | undefined;

    try {
      let body: MercadoPagoWebhook;
      try {
        body = this.parsearBodyWebhook(req.body);
      } catch {
        logger.warn('pago.webhook.payload_invalido');
        void alertaService.registrarErrorWebhook({ status: 400, motivo: 'Payload inválido' });
        return res.status(400).json({ error: 'Payload inválido' });
      }

      const queryDataId = this.extraerDataIdDesdeQuery(req);
      const bodyDataId =
        body?.data?.id !== undefined && body.data.id !== null && String(body.data.id).trim() !== ''
          ? String(body.data.id).trim()
          : undefined;

      paymentIdLog = queryDataId ?? bodyDataId;
      if (paymentIdLog) {
        enriquecerContextoLog({ paymentId: paymentIdLog });
      }

      if (queryDataId && bodyDataId && queryDataId.toLowerCase() !== bodyDataId.toLowerCase()) {
        logger.warn('pago.webhook.data_id_inconsistente', { queryDataId, bodyDataId });
        void alertaService.registrarErrorWebhook({
          paymentId: paymentIdLog,
          status: 400,
          motivo: 'data.id inconsistente entre query y body',
        });
        return res.status(400).json({ error: 'data.id inconsistente entre query y body' });
      }

      // Verificación de firma de MP (si MP_WEBHOOK_SECRET está configurado)
      const secret = envs.MP_WEBHOOK_SECRET;
      if (secret) {
        const xSignatureHeader = req.headers['x-signature'];
        const xRequestIdHeader = req.headers['x-request-id'];
        const xSignature = typeof xSignatureHeader === 'string' ? xSignatureHeader : undefined;
        const xRequestId = typeof xRequestIdHeader === 'string' ? xRequestIdHeader.trim() : undefined;

        if (!xSignature || !xRequestId) {
          logger.warn('pago.webhook.firma_ausente', { paymentId: paymentIdLog });
          void alertaService.registrarErrorWebhook({
            paymentId: paymentIdLog,
            status: 401,
            motivo: 'Firma de MP ausente',
          });
          return res.status(401).json({ error: 'Firma requerida' });
        }

        const { ts, v1 } = this.parsearFirmaHeader(xSignature);

        if (!ts || !v1 || !/^[0-9a-f]+$/i.test(v1)) {
          logger.warn('pago.webhook.firma_formato_invalido', { paymentId: paymentIdLog });
          void alertaService.registrarErrorWebhook({
            paymentId: paymentIdLog,
            status: 401,
            motivo: 'Formato de firma inválido',
          });
          return res.status(401).json({ error: 'Formato de firma inválido' });
        }

        if (!this.validarTimestampFirma(ts)) {
          logger.warn('pago.webhook.timestamp_invalido', { paymentId: paymentIdLog });
          void alertaService.registrarErrorWebhook({
            paymentId: paymentIdLog,
            status: 401,
            motivo: 'Timestamp de firma expirado o inválido',
          });
          return res.status(401).json({ error: 'Firma expirada o timestamp inválido' });
        }

        // Según docs de MP, data.id se lee desde req.query y en minúsculas si es alfanumérico
        const signatureDataId = (queryDataId ?? bodyDataId ?? '').toLowerCase();
        const manifestParts: string[] = [];
        if (signatureDataId) {
          manifestParts.push(`id:${signatureDataId}`);
        }
        manifestParts.push(`request-id:${xRequestId}`, `ts:${ts}`);
        const plantilla = `${manifestParts.join(';')};`;

        const hmac = createHmac('sha256', secret).update(plantilla).digest('hex');

        const hmacBuffer = Buffer.from(hmac, 'hex');
        const v1Buffer = Buffer.from(v1, 'hex');

        if (hmacBuffer.length !== v1Buffer.length || !timingSafeEqual(hmacBuffer, v1Buffer)) {
          logger.warn('pago.webhook.firma_invalida', { paymentId: paymentIdLog });
          void alertaService.registrarErrorWebhook({
            paymentId: paymentIdLog,
            status: 401,
            motivo: 'Firma de MP inválida',
          });
          return res.status(401).json({ error: 'Firma inválida' });
        }
      } else {
        logger.warn('pago.webhook.sin_secreto', { paymentId: paymentIdLog });
      }

      const type =
        this.extraerParamQuery(req.query.type) ??
        this.extraerParamQuery(req.query.topic) ??
        body?.type;

      const resolvedDataId = queryDataId ?? bodyDataId;

      logger.info('pago.webhook.recibido', {
        type,
        paymentId: resolvedDataId,
      });

      if (type === 'payment') {
        const paymentId = Number(resolvedDataId);
        if (!resolvedDataId || !Number.isInteger(paymentId) || paymentId <= 0) {
          logger.warn('pago.webhook.payment_id_invalido', { resolvedDataId });
          void alertaService.registrarErrorWebhook({
            paymentId: resolvedDataId,
            status: 400,
            motivo: 'paymentId inválido',
          });
          return res.status(400).json({ error: 'paymentId inválido' });
        }
        paymentIdLog = paymentId;
        enriquecerContextoLog({ paymentId });
        await this.pedidoPagoService.confirmarPago(paymentId);
      }

      logger.info('pago.webhook.procesado', {
        type,
        paymentId: paymentIdLog,
        duracionMs: Date.now() - inicio,
      });

      return res.status(200).send('OK');
    } catch (error) {
      if (error instanceof CustomError && error.status >= 400 && error.status < 500) {
        logger.warn('pago.webhook.error_negocio', {
          paymentId: paymentIdLog,
          status: error.status,
          error,
        });
        return res.status(error.status).json({ error: error.message });
      }
      logger.error('pago.webhook.error', {
        paymentId: paymentIdLog,
        duracionMs: Date.now() - inicio,
        error,
      });
      void alertaService.registrarErrorWebhook({
        paymentId: paymentIdLog,
        status: 500,
        motivo: error instanceof Error ? error.message : 'Error interno procesando webhook',
      });
      return res.status(500).json({ error: 'Webhook error' });
    }
  }
}
