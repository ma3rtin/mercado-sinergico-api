import 'dotenv/config';
import { logger, obtenerContextoLog, redactarPII, redactarTextoPII } from '../utils/logger.js';
import { obtenerBuildSha } from '../utils/buildInfo.js';

export type SeveridadAlerta = 'warning' | 'critical';

export interface OpcionesAlerta {
  evento: string;
  severidad: SeveridadAlerta;
  mensaje: string;
  metadata?: Record<string, unknown>;
  claveCooldown?: string;
}

export interface OpcionesAlertaService {
  webhookUrl?: () => string | undefined;
  webhookErrorThreshold?: number;
  webhookWindowMs?: number;
  cooldownMs?: number;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

const DEFAULT_WEBHOOK_ERROR_THRESHOLD = 3;
const DEFAULT_WEBHOOK_WINDOW_MS = 5 * 60 * 1000;
const DEFAULT_COOLDOWN_MS = 5 * 60 * 1000;
const DEFAULT_TIMEOUT_MS = 5_000;

export class AlertaService {
  private readonly getWebhookUrl: () => string | undefined;
  private readonly webhookErrorThreshold: number;
  private readonly webhookWindowMs: number;
  private readonly cooldownMs: number;
  private readonly timeoutMs: number;
  private readonly fetchFn: typeof fetch;

  private readonly erroresWebhookTimestamps: number[] = [];
  private readonly ultimasAlertasPorClave = new Map<string, number>();

  constructor(opciones: OpcionesAlertaService = {}) {
    this.getWebhookUrl =
      opciones.webhookUrl ?? (() => process.env.ALERT_WEBHOOK_URL?.trim() || undefined);
    this.webhookErrorThreshold =
      opciones.webhookErrorThreshold ??
      (Number(process.env.ALERT_WEBHOOK_ERROR_THRESHOLD) || DEFAULT_WEBHOOK_ERROR_THRESHOLD);
    this.webhookWindowMs =
      opciones.webhookWindowMs ??
      (Number(process.env.ALERT_WEBHOOK_WINDOW_MS) || DEFAULT_WEBHOOK_WINDOW_MS);
    this.cooldownMs = opciones.cooldownMs ?? DEFAULT_COOLDOWN_MS;
    this.timeoutMs = opciones.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.fetchFn = opciones.fetchFn ?? fetch;
  }

  public reiniciarEstado(): void {
    this.erroresWebhookTimestamps.length = 0;
    this.ultimasAlertasPorClave.clear();
  }

  public async enviarAlerta(opciones: OpcionesAlerta): Promise<boolean> {
    const ahora = Date.now();
    if (opciones.claveCooldown) {
      const ultima = this.ultimasAlertasPorClave.get(opciones.claveCooldown);
      if (ultima !== undefined && ahora - ultima < this.cooldownMs) {
        return false;
      }
      this.ultimasAlertasPorClave.set(opciones.claveCooldown, ahora);
    }

    const contexto = obtenerContextoLog();
    const mensajeSeguro = redactarTextoPII(opciones.mensaje);
    const metadataSegura = redactarPII({
      ...(contexto ?? {}),
      ...(opciones.metadata ?? {}),
    }) as Record<string, unknown>;

    const sha = obtenerBuildSha();
    const timestamp = new Date(ahora).toISOString();

    const resumenTexto = `[${opciones.severidad.toUpperCase()}] ${opciones.evento}: ${mensajeSeguro}`;

    const logAlerta = opciones.severidad === 'critical' ? logger.error : logger.warn;
    logAlerta('alerta.emitida', {
      evento: opciones.evento,
      severidad: opciones.severidad,
      alertaMensaje: mensajeSeguro,
      sha,
      ...metadataSegura,
    });

    const webhookUrl = this.getWebhookUrl();
    if (!webhookUrl) {
      return false;
    }

    const icono = opciones.severidad === 'critical' ? '🚨' : '⚠️';
    const colorEmbed = opciones.severidad === 'critical' ? 0xe74c3c : 0xf39c12;
    const entorno = process.env.NODE_ENV || 'development';

    const camposEmbed: Array<{ name: string; value: string; inline: boolean }> = [
      { name: 'Entorno', value: entorno, inline: true },
      { name: 'Severidad', value: opciones.severidad.toUpperCase(), inline: true },
      { name: 'SHA', value: sha.slice(0, 12), inline: true },
    ];

    for (const [clave, valor] of Object.entries(metadataSegura)) {
      if (valor === undefined || valor === null || valor === '') continue;
      if (camposEmbed.length >= 12) break;
      const textoValor = (
        typeof valor === 'string' ? valor : JSON.stringify(valor)
      ).trim();
      if (!textoValor) continue;
      camposEmbed.push({
        name: clave.slice(0, 256),
        value: textoValor.slice(0, 250),
        inline: textoValor.length <= 32,
      });
    }

    const esDiscord = /discord(?:app)?\.com\/api\/webhooks\//i.test(webhookUrl);
    const payload = {
      // Compatible con Discord (embeds sin texto duplicado), Slack (text) y webhooks genéricos/n8n
      ...(esDiscord ? {} : { content: `${icono} ${resumenTexto}` }),
      text: `${icono} ${resumenTexto}`,
      embeds: [
        {
          title: `${icono} ${opciones.evento}`.slice(0, 256),
          description: mensajeSeguro.slice(0, 2000),
          color: colorEmbed,
          fields: camposEmbed,
          timestamp,
          footer: { text: 'Mercado Sinérgico API' },
        },
      ],
      evento: opciones.evento,
      severidad: opciones.severidad,
      mensaje: mensajeSeguro,
      sha,
      timestamp,
      metadata: metadataSegura,
    };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    timer.unref?.();

    try {
      const resp = await this.fetchFn(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      if (!resp.ok) {
        logger.warn('alerta.webhook_rechazado', {
          evento: opciones.evento,
          status: resp.status,
        });
        return false;
      }

      return true;
    } catch (error) {
      logger.warn('alerta.webhook_error', {
        evento: opciones.evento,
        error,
      });
      return false;
    } finally {
      clearTimeout(timer);
    }
  }

  public async registrarErrorWebhook(datos: {
    paymentId?: number | string;
    pedidoId?: number;
    status?: number;
    motivo: string;
  }): Promise<boolean> {
    const ahora = Date.now();
    this.erroresWebhookTimestamps.push(ahora);

    const limiteVentana = ahora - this.webhookWindowMs;
    while (
      this.erroresWebhookTimestamps.length > 0 &&
      this.erroresWebhookTimestamps[0] < limiteVentana
    ) {
      this.erroresWebhookTimestamps.shift();
    }

    const erroresEnVentana = this.erroresWebhookTimestamps.length;
    if (erroresEnVentana < this.webhookErrorThreshold) {
      return false;
    }

    return this.enviarAlerta({
      evento: 'WEBHOOK_ERRORES_REPETIDOS',
      severidad: 'critical',
      mensaje: `Se registraron ${erroresEnVentana} errores en el webhook de pagos en los últimos ${Math.round(this.webhookWindowMs / 60000)} min.`,
      claveCooldown: 'webhook_errores_repetidos',
      metadata: {
        erroresEnVentana,
        umbral: this.webhookErrorThreshold,
        ventanaMs: this.webhookWindowMs,
        ultimoPaymentId: datos.paymentId,
        ultimoPedidoId: datos.pedidoId,
        ultimoStatus: datos.status,
        motivo: datos.motivo,
      },
    });
  }

  public async alertarReembolsoFallido(datos: {
    pedidoId: number;
    paymentId?: string | number | null;
    paqueteId?: number;
    motivo: string;
  }): Promise<boolean> {
    return this.enviarAlerta({
      evento: 'REEMBOLSO_FALLIDO',
      severidad: 'critical',
      mensaje: `Falló el reembolso del pedido #${datos.pedidoId}${datos.paymentId ? ` (pago ${datos.paymentId})` : ''}.`,
      claveCooldown: `reembolso:${datos.pedidoId}:${datos.paymentId ?? 'sin_payment'}`,
      metadata: {
        pedidoId: datos.pedidoId,
        paymentId: datos.paymentId ?? undefined,
        paqueteId: datos.paqueteId,
        motivo: datos.motivo,
      },
    });
  }

  public async alertarCaidaServicio(datos: {
    motivo: string;
    detalle?: string;
  }): Promise<boolean> {
    return this.enviarAlerta({
      evento: 'SERVICIO_DEGRADADO',
      severidad: 'critical',
      mensaje: `Servicio degradado o caído: ${datos.motivo}`,
      claveCooldown: `caida:${datos.motivo}`,
      metadata: {
        motivo: datos.motivo,
        detalle: datos.detalle,
      },
    });
  }
}

export const alertaService = new AlertaService();
