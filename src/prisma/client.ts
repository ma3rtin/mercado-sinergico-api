import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool, type PoolConfig } from 'pg';

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  pgPool?: Pool;
};

function buildPoolConfig(databaseUrl: string): PoolConfig {
  const url = new URL(databaseUrl);
  const isLocalHost =
    url.hostname === 'localhost' ||
    url.hostname === '127.0.0.1' ||
    url.hostname === '::1';
  const sslMode = url.searchParams.get('sslmode')?.toLowerCase();

  // Quitar parámetros que pg interpreta distinto o que sólo aplica Prisma/PgBouncer
  url.searchParams.delete('sslmode');
  url.searchParams.delete('pgbouncer');
  url.searchParams.delete('connection_limit');

  const poolConfig: PoolConfig = {
    connectionString: url.toString(),
    // Pool acotado para Supabase Supavisor (Transaction pooler :6543) y Northflank free tier
    max: Number(process.env.PG_POOL_MAX ?? 10),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 20_000,
  };

  if (sslMode === 'disable') {
    poolConfig.ssl = false;
  } else if (!isLocalHost || (sslMode && sslMode !== 'prefer')) {
    // Supabase exige TLS en conexiones remotas; Supavisor usa cadena gestionada
    poolConfig.ssl = { rejectUnauthorized: false };
  }

  return poolConfig;
}

let prismaInstance: PrismaClient | null = globalForPrisma.prisma ?? null;

if (!prismaInstance) {
  const databaseUrl = process.env.DATABASE_URL;
  if (databaseUrl) {
    try {
      const pool = globalForPrisma.pgPool ?? new Pool(buildPoolConfig(databaseUrl));
      if (process.env.NODE_ENV !== 'production') {
        globalForPrisma.pgPool = pool;
      }
      const adapter = new PrismaPg(pool);
      prismaInstance = new PrismaClient({ adapter });
    } catch (ex) {
      console.error('Error instantiating PrismaPg adapter:', ex);
      prismaInstance = new PrismaClient({
        adapter: new PrismaPg({ connectionString: databaseUrl }),
      });
    }
  } else {
    // Fallback para entornos de test unitarios sin DATABASE_URL (Prisma mockeado)
    prismaInstance = new PrismaClient({
      adapter: new PrismaPg({
        connectionString: 'postgresql://dummy:dummy@127.0.0.1:5432/dummy',
      }),
    });
  }
}

if (prismaInstance && process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prismaInstance;
}

export const prisma = prismaInstance as PrismaClient;
