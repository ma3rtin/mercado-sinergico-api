import nodemailer from 'nodemailer';
import { envs } from '../config/envs.js';
import fs from 'fs';
import path from 'path';
import handlebars from 'handlebars';
import { logger } from '../utils/logger.js';

interface EnviarEmailOptions {
  para: string | string[];
  asunto: string;
  template?: string; // Name of the hbs file without extension
  context?: Record<string, unknown>; // Variables to pass to the template
  cuerpoHtml?: string; // Fallback HTML
  adjuntos?: nodemailer.SendMailOptions['attachments'];
  pedidoIds?: number[]; // IDs de pedido asociados para trazabilidad ante fallos
}

// Resend acepta hasta 50 destinatarios por mensaje contando el `to`.
export const MAX_BCC_POR_ENVIO = 49;

export function resolverRutaTemplateEmail(template: string): string {
  const enDist = path.join(process.cwd(), 'dist', 'templates', 'emails', `${template}.hbs`);
  if (fs.existsSync(enDist)) {
    return enDist;
  }
  return path.join(process.cwd(), 'src', 'templates', 'emails', `${template}.hbs`);
}

export class EmailService {
  // Los defaults de nodemailer llegan a minutos, y las acciones del admin
  // esperan el envío después de haber cambiado el estado del paquete.
  private transporter = nodemailer.createTransport({
    service: envs.MAILER_SERVICE === 'gmail' ? 'gmail' : undefined,
    host: envs.MAILER_SERVICE === 'resend' ? 'smtp.resend.com' : undefined,
    port: envs.MAILER_SERVICE === 'resend' ? 465 : undefined,
    secure: envs.MAILER_SERVICE === 'resend',
    auth: {
      user: envs.MAILER_SERVICE === 'resend' ? 'resend' : envs.MAILER_EMAIL,
      pass: envs.MAILER_SECRET_KEY,
    },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });

  constructor() {}

  async enviarEmail(opciones: EnviarEmailOptions): Promise<boolean> {
    const { para, asunto, template, context, cuerpoHtml, adjuntos = [], pedidoIds } = opciones;
    const inicio = Date.now();
    const templateLog = template ?? 'html_inline';
    const pedidoIdsLog = pedidoIds && pedidoIds.length > 0 ? pedidoIds : undefined;

    let htmlToSend = cuerpoHtml || '';

    try {
      if (template) {
        const templatePath = resolverRutaTemplateEmail(template);
        const templateFile = fs.readFileSync(templatePath, 'utf8');
        const compiledTemplate = handlebars.compile(templateFile);
        htmlToSend = compiledTemplate(context || {});
      } else if (!cuerpoHtml) {
        throw new Error('Se debe proveer \'template\' o \'cuerpoHtml\'');
      }

      const destinatarios = (Array.isArray(para) ? para : [para])
        .map((correo) => correo.trim())
        .filter((correo) => correo.length > 0);
      const destinatariosUnicos = [...new Set(destinatarios)];

      if (destinatariosUnicos.length === 0) {
        throw new Error('Se debe proveer al menos un destinatario válido');
      }

      const base = {
        from: envs.MAILER_EMAIL,
        subject: asunto,
        html: htmlToSend,
        attachments: adjuntos,
      };

      if (destinatariosUnicos.length === 1) {
        const info = await this.transporter.sendMail({ ...base, to: destinatariosUnicos[0] });
        logger.info('email.enviado', {
          template: templateLog,
          proveedor: envs.MAILER_SERVICE,
          cantidadDestinatarios: 1,
          tandas: 1,
          pedidoIds: pedidoIdsLog,
          messageId: info?.messageId,
          duracionMs: Date.now() - inicio,
        });
        return true;
      }

      // Una tanda que falla no corta las demás: mejor que le llegue a la
      // mayoría que a nadie. El false avisa que hay que revisar el log.
      let tandasFallidas = 0;
      const totalTandas = Math.ceil(destinatariosUnicos.length / MAX_BCC_POR_ENVIO);
      for (let i = 0; i < destinatariosUnicos.length; i += MAX_BCC_POR_ENVIO) {
        const bcc = destinatariosUnicos.slice(i, i + MAX_BCC_POR_ENVIO);
        const numeroTanda = i / MAX_BCC_POR_ENVIO + 1;
        try {
          await this.transporter.sendMail({ ...base, to: envs.MAILER_EMAIL, bcc });
        } catch (error) {
          tandasFallidas++;
          logger.error('email.tanda_fallida', {
            template: templateLog,
            proveedor: envs.MAILER_SERVICE,
            tanda: numeroTanda,
            totalTandas,
            cantidadDestinatarios: bcc.length,
            pedidoIds: pedidoIdsLog,
            error,
          });
        }
      }

      const duracionMs = Date.now() - inicio;
      if (tandasFallidas === 0) {
        logger.info('email.enviado', {
          template: templateLog,
          proveedor: envs.MAILER_SERVICE,
          cantidadDestinatarios: destinatariosUnicos.length,
          tandas: totalTandas,
          pedidoIds: pedidoIdsLog,
          duracionMs,
        });
        return true;
      }

      logger.error('email.fallido', {
        template: templateLog,
        proveedor: envs.MAILER_SERVICE,
        cantidadDestinatarios: destinatariosUnicos.length,
        tandasFallidas,
        totalTandas,
        pedidoIds: pedidoIdsLog,
        duracionMs,
      });
      return false;
    } catch (error) {
      logger.error('email.fallido', {
        template: templateLog,
        proveedor: envs.MAILER_SERVICE,
        pedidoIds: pedidoIdsLog,
        duracionMs: Date.now() - inicio,
        error,
      });
      return false;
    }
  }
}
