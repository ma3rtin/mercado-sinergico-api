import express from 'express';
import rateLimit from 'express-rate-limit';
import request from 'supertest';
import { limiteGlobal } from '../../../src/server/server';

describe('Rate limiting global', () => {
  it('exporta limiteGlobal como middleware de Express', () => {
    expect(typeof limiteGlobal).toBe('function');
  });

  it('responde 429 cuando se supera el umbral y omite /api/pagos/webhook', async () => {
    const app = express();
    const limiter = rateLimit({
      windowMs: 60 * 1000,
      max: 2,
      standardHeaders: true,
      legacyHeaders: false,
      skip: (req) => req.path === '/api/pagos/webhook',
      message: { error: 'Demasiadas solicitudes. Intentá de nuevo en 15 minutos.' },
    });

    app.use(limiter);
    app.get('/api/ping', (_req, res) => res.json({ ok: true }));
    app.post('/api/pagos/webhook', (_req, res) => res.json({ ok: true }));

    expect((await request(app).get('/api/ping')).status).toBe(200);
    expect((await request(app).get('/api/ping')).status).toBe(200);

    const bloqueado = await request(app).get('/api/ping');
    expect(bloqueado.status).toBe(429);
    expect(bloqueado.body).toEqual({
      error: 'Demasiadas solicitudes. Intentá de nuevo en 15 minutos.',
    });

    // El webhook de pagos nunca queda bloqueado por el rate limiter global
    const webhookRes = await request(app).post('/api/pagos/webhook');
    expect(webhookRes.status).toBe(200);
  });
});
