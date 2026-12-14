import 'dotenv/config';
import { v2 as cloudinary } from 'cloudinary';
import env from 'env-var';

export const envs = {
  PORT: env.get('PORT').required().asPortNumber(),
  JWT_SECRET_KEY: env.get('JWT_SECRET_KEY').required().asString(),
  FIREBASE_PROJECT_ID: env.get('FIREBASE_PROJECT_ID').required().asString(),
  FIREBASE_PRIVATE_KEY: env.get('FIREBASE_PRIVATE_KEY').required().asString(),
  FIREBASE_CLIENT_EMAIL: env.get('FIREBASE_CLIENT_EMAIL').required().asString(),
  FRONTEND_URL: env.get('FRONTEND_URL').required().asString(),
  API_URL: env.get('API_URL').required().asString(),
  MP_SUCCESS_URL: env.get('MP_SUCCESS_URL').required().asString(),
  MP_FAILURE_URL: env.get('MP_FAILURE_URL').required().asString(),
  MP_PENDING_URL: env.get('MP_PENDING_URL').required().asString(),
  MP_WEBHOOK_URL: env.get('MP_WEBHOOK_URL').required().asString(),
  MP_WEBHOOK_SECRET: env.get('MP_WEBHOOK_SECRET').asString() ?? undefined,
  MERCADOPAGO_ACCESS_TOKEN: env
    .get('MERCADOPAGO_ACCESS_TOKEN')
    .required()
    .asString(),
  MAILER_SERVICE: env.get('MAILER_SERVICE').required().asString(),
  MAILER_EMAIL: env.get('MAILER_EMAIL').required().asString(),
  MAILER_SECRET_KEY: env.get('MAILER_SECRET_KEY').required().asString(),
  EMAIL_VERIFICATION_TTL_MINUTES: env
    .get('EMAIL_VERIFICATION_TTL_MINUTES')
    .default('1440')
    .asIntPositive(),
  ALERT_WEBHOOK_URL: env.get('ALERT_WEBHOOK_URL').asString() ?? undefined,
  ALERT_WEBHOOK_ERROR_THRESHOLD: env
    .get('ALERT_WEBHOOK_ERROR_THRESHOLD')
    .default('3')
    .asIntPositive(),
  ALERT_WEBHOOK_WINDOW_MS: env
    .get('ALERT_WEBHOOK_WINDOW_MS')
    .default('300000')
    .asIntPositive(),
  SHUTDOWN_TIMEOUT_MS: env
    .get('SHUTDOWN_TIMEOUT_MS')
    .default('25000')
    .asIntPositive(),
  GIT_SHA: env.get('GIT_SHA').asString() ?? undefined,
};

if (process.env['NODE_ENV'] === 'production' && !envs.MP_WEBHOOK_SECRET) {
  throw new Error('MP_WEBHOOK_SECRET es obligatorio en producción');
}

cloudinary.config({
  cloud_name: env.get('CLOUDINARY_CLOUD_NAME').required().asString(),
  api_key: env.get('CLOUDINARY_API_KEY').required().asString(),
  api_secret: env.get('CLOUDINARY_API_SECRET').required().asString(),
});
