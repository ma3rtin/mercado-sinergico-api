import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { ESTADO_PAQUETE } from '../src/constants/estado-paquete.js';
import { ESTADO_PEDIDO } from '../src/constants/estado-pedido.js';
import {
  LOCALIDADES_REFERENCIA,
  ZONAS_REFERENCIA,
} from './data/localidades-referencia.js';

const ROLES_REFERENCIA = [
  { id: 1, nombre: 'Administrador' },
  { id: 2, nombre: 'Usuario' },
] as const;

const ESTADOS_PAQUETE_REFERENCIA = [
  { id_estado: ESTADO_PAQUETE.ACTIVO, nombre: 'Activo' },
  { id_estado: ESTADO_PAQUETE.COMPLETO, nombre: 'Completo' },
  { id_estado: ESTADO_PAQUETE.CONFIRMADO, nombre: 'Confirmado' },
  { id_estado: ESTADO_PAQUETE.ENTREGADO, nombre: 'Entregado' },
  { id_estado: ESTADO_PAQUETE.CANCELADO, nombre: 'Cancelado' },
] as const;

const ESTADOS_PEDIDO_REFERENCIA = [
  { id_estado: ESTADO_PEDIDO.PENDIENTE, nombre: 'Pendiente' },
  { id_estado: ESTADO_PEDIDO.PAGADO, nombre: 'Pagado' },
  { id_estado: ESTADO_PEDIDO.REEMBOLSADO, nombre: 'Reembolsado' },
  { id_estado: ESTADO_PEDIDO.EN_PREPARACION, nombre: 'En preparación' },
  { id_estado: ESTADO_PEDIDO.EN_CAMINO, nombre: 'En camino' },
  { id_estado: ESTADO_PEDIDO.RECIBIDO, nombre: 'Recibido' },
  { id_estado: ESTADO_PEDIDO.RESERVADO, nombre: 'Reservado' },
  { id_estado: ESTADO_PEDIDO.CANCELADO, nombre: 'Cancelado' },
] as const;

const CATEGORIAS_REFERENCIA = [
  'Automotor',
  'Electrodomésticos',
  'Televisores',
  'Tecnología',
  'Hogar y Decoración',
  'Deportes y Fitness',
  'Alimentos y Bebidas',
] as const;

const MARCAS_REFERENCIA = [
  'Apple',
  'Samsung',
  'Sony',
  'LG',
  'Philips',
  'Otras',
] as const;

export function createSeedPrisma(): { prisma: PrismaClient; pool: Pool } {
  const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('Se requiere DIRECT_URL o DATABASE_URL para ejecutar el seed');
  }

  const url = new URL(connectionString);
  const isLocal =
    url.hostname === 'localhost' ||
    url.hostname === '127.0.0.1' ||
    url.hostname === '::1';
  const sslMode = url.searchParams.get('sslmode')?.toLowerCase();
  url.searchParams.delete('sslmode');
  url.searchParams.delete('pgbouncer');
  url.searchParams.delete('connection_limit');

  const pool = new Pool({
    connectionString: url.toString(),
    max: 5,
    ssl:
      sslMode === 'disable'
        ? false
        : !isLocal || (sslMode && sslMode !== 'prefer')
          ? { rejectUnauthorized: false }
          : undefined,
  });

  const adapter = new PrismaPg(pool);
  return { prisma: new PrismaClient({ adapter }), pool };
}

export async function seedReferencia(prisma: PrismaClient): Promise<void> {
  // 1. Roles (IDs fijos 1=Administrador, 2=Usuario)
  for (const rol of ROLES_REFERENCIA) {
    await prisma.rol.upsert({
      where: { id: rol.id },
      update: { nombre: rol.nombre },
      create: { id: rol.id, nombre: rol.nombre },
    });
  }

  // 2. Estados de paquete publicado (alineados con ESTADO_PAQUETE)
  for (const estado of ESTADOS_PAQUETE_REFERENCIA) {
    await prisma.estadoPaquetePublicado.upsert({
      where: { id_estado: estado.id_estado },
      update: { nombre: estado.nombre },
      create: { id_estado: estado.id_estado, nombre: estado.nombre },
    });
  }

  // 3. Estados de pedido (alineados con ESTADO_PEDIDO)
  for (const estado of ESTADOS_PEDIDO_REFERENCIA) {
    await prisma.estadoPedido.upsert({
      where: { id_estado: estado.id_estado },
      update: { nombre: estado.nombre },
      create: { id_estado: estado.id_estado, nombre: estado.nombre },
    });
  }

  // Sincronizar secuencias SERIAL de tablas insertadas con ID explícito
  await prisma.$executeRawUnsafe(
    `SELECT setval(pg_get_serial_sequence('"Rol"', 'id'), COALESCE((SELECT MAX("id") FROM "Rol"), 1), true)`
  );
  await prisma.$executeRawUnsafe(
    `SELECT setval(pg_get_serial_sequence('"EstadoPaquetePublicado"', 'id_estado'), COALESCE((SELECT MAX("id_estado") FROM "EstadoPaquetePublicado"), 1), true)`
  );
  await prisma.$executeRawUnsafe(
    `SELECT setval(pg_get_serial_sequence('"EstadoPedido"', 'id_estado'), COALESCE((SELECT MAX("id_estado") FROM "EstadoPedido"), 1), true)`
  );

  // 4. Categorías y marcas base
  for (const nombre of CATEGORIAS_REFERENCIA) {
    await prisma.categoria.upsert({
      where: { nombre },
      update: {},
      create: { nombre },
    });
  }

  for (const nombre of MARCAS_REFERENCIA) {
    await prisma.marca.upsert({
      where: { nombre },
      update: {},
      create: { nombre },
    });
  }

  // 5. Zonas
  for (const nombre of ZONAS_REFERENCIA) {
    await prisma.zona.upsert({
      where: { nombre },
      update: {},
      create: { nombre },
    });
  }

  // 6. Localidades vigentes (47 entradas; idempotente sin pisar CP ya cargados ni históricos)
  const localidadesExistentes = await prisma.localidad.findMany({
    select: { id_localidad: true, nombre: true, codigo_postal: true, activa: true },
    orderBy: { id_localidad: 'asc' },
  });

  const activasPorNombre = new Map<
    string,
    { id_localidad: number; codigo_postal: number | null }
  >();
  const primeraPorNombre = new Map<
    string,
    { id_localidad: number; codigo_postal: number | null }
  >();

  for (const l of localidadesExistentes) {
    if (!primeraPorNombre.has(l.nombre)) {
      primeraPorNombre.set(l.nombre, {
        id_localidad: l.id_localidad,
        codigo_postal: l.codigo_postal,
      });
    }
    if (l.activa && !activasPorNombre.has(l.nombre)) {
      activasPorNombre.set(l.nombre, {
        id_localidad: l.id_localidad,
        codigo_postal: l.codigo_postal,
      });
    }
  }

  const localidadesFaltantes: {
    nombre: string;
    codigo_postal: number | null;
    activa: boolean;
  }[] = [];

  for (const ref of LOCALIDADES_REFERENCIA) {
    const activa = activasPorNombre.get(ref.nombre);
    if (activa) {
      if (activa.codigo_postal === null && ref.codigo_postal !== null) {
        await prisma.localidad.update({
          where: { id_localidad: activa.id_localidad },
          data: { codigo_postal: ref.codigo_postal },
        });
      }
      continue;
    }

    const existente = primeraPorNombre.get(ref.nombre);
    if (existente) {
      await prisma.localidad.update({
        where: { id_localidad: existente.id_localidad },
        data: {
          activa: true,
          ...(existente.codigo_postal === null && ref.codigo_postal !== null
            ? { codigo_postal: ref.codigo_postal }
            : {}),
        },
      });
    } else {
      localidadesFaltantes.push({
        nombre: ref.nombre,
        codigo_postal: ref.codigo_postal,
        activa: true,
      });
    }
  }

  if (localidadesFaltantes.length > 0) {
    await prisma.localidad.createMany({ data: localidadesFaltantes });
  }

  console.log(
    `[seed] Datos de referencia sincronizados: ${ROLES_REFERENCIA.length} roles, ` +
      `${ESTADOS_PAQUETE_REFERENCIA.length} estados de paquete, ` +
      `${ESTADOS_PEDIDO_REFERENCIA.length} estados de pedido, ` +
      `${ZONAS_REFERENCIA.length} zonas, ${LOCALIDADES_REFERENCIA.length} localidades vigentes.`
  );
}

const isDirectRun =
  process.argv[1]?.endsWith('seed.ts') || process.argv[1]?.endsWith('seed.js');

if (isDirectRun) {
  const { prisma, pool } = createSeedPrisma();
  seedReferencia(prisma)
    .catch((err) => {
      console.error('[seed] Error al poblar datos de referencia:', err);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
      await pool.end();
    });
}
