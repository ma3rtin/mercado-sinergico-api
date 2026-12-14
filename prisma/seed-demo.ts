import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { createSeedPrisma } from './seed.js';

/**
 * Ejecuta api/script.sql (versión PostgreSQL) para poblar datos de demostración
 * completos en entornos locales o de desarrollo.
 *
 * ADVERTENCIA: script.sql ejecuta TRUNCATE ... RESTART IDENTITY CASCADE.
 * Está bloqueado en NODE_ENV=production salvo flag explícito --force.
 */
async function seedDemo() {
  if (
    process.env.NODE_ENV === 'production' &&
    !process.argv.includes('--force')
  ) {
    throw new Error(
      'seed-demo.ts está bloqueado en NODE_ENV=production. Usá `npm run seed` (prisma/seed.ts) para datos de referencia.'
    );
  }

  const sql = await readFile(new URL('../script.sql', import.meta.url), 'utf8');
  const { prisma, pool } = createSeedPrisma();

  try {
    await pool.query(sql);
    console.log('[seed:demo] script.sql (PostgreSQL) ejecutado correctamente.');
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

seedDemo().catch((err) => {
  console.error('[seed:demo] Error al ejecutar script.sql:', err);
  process.exitCode = 1;
});
