import 'dotenv/config';
import bcrypt from 'bcrypt';
import { TipoPaquete } from '@prisma/client';
import { ESTADO_PAQUETE } from '../src/constants/estado-paquete.js';
import { createSeedPrisma, seedReferencia } from './seed.js';

/**
 * Seed de datos de demostración/prueba inicial para entornos locales o de desarrollo.
 * NO debe ejecutarse en producción (usa credenciales de ejemplo).
 */
async function seedDemo() {
  if (
    process.env.NODE_ENV === 'production' &&
    !process.argv.includes('--force')
  ) {
    throw new Error(
      'seed-demo.ts está bloqueado en NODE_ENV=production. Usá prisma/seed.ts para datos de referencia.'
    );
  }

  const { prisma, pool } = createSeedPrisma();

  try {
    await seedReferencia(prisma);

    const passwordAdmin = await bcrypt.hash('Admin123', 10);
    const passwordUser = await bcrypt.hash('Clave123', 10);

    const palermo = await prisma.localidad.findFirst({
      where: { nombre: 'Palermo' },
    });
    const moron = await prisma.localidad.findFirst({
      where: { nombre: 'Morón' },
    });

    const ahora = new Date();

    // 1. Usuarios de demostración (idempotentes por email)
    const admin = await prisma.usuario.upsert({
      where: { email: 'admin@admin.com' },
      update: {},
      create: {
        email: 'admin@admin.com',
        nombre: 'Administrador',
        contraseña: passwordAdmin,
        telefono: '1122334455',
        fecha_nac: new Date('1990-01-01'),
        emailVerificadoEn: ahora,
        rolId: 1,
        localidadId: palermo?.id_localidad ?? null,
      },
    });

    const comprador = await prisma.usuario.upsert({
      where: { email: 'prueba@prueba.com' },
      update: {},
      create: {
        email: 'prueba@prueba.com',
        nombre: 'Juan Pérez',
        contraseña: passwordUser,
        telefono: '1199887766',
        fecha_nac: new Date('1995-05-15'),
        emailVerificadoEn: ahora,
        rolId: 2,
        localidadId: moron?.id_localidad ?? null,
      },
    });

    if (palermo) {
      await prisma.direccion.upsert({
        where: { usuarioId: admin.id },
        update: {},
        create: {
          usuarioId: admin.id,
          localidadId: palermo.id_localidad,
          codigo_postal: 1425,
          calle: 'Av. Santa Fe',
          numero: 1234,
          piso: 5,
          departamento: 'A',
        },
      });
    }

    if (moron) {
      await prisma.direccion.upsert({
        where: { usuarioId: comprador.id },
        update: {},
        create: {
          usuarioId: comprador.id,
          localidadId: moron.id_localidad,
          codigo_postal: 1708,
          calle: 'Av. Rivadavia',
          numero: 9876,
        },
      });
    }

    // 2. Catálogo demo básico (sólo si todavía no existen productos)
    const productosExistentes = await prisma.producto.count();
    if (productosExistentes === 0) {
      const catTecnologia = await prisma.categoria.findUniqueOrThrow({
        where: { nombre: 'Tecnología' },
      });
      const marcaApple = await prisma.marca.findUniqueOrThrow({
        where: { nombre: 'Apple' },
      });
      const marcaSamsung = await prisma.marca.findUniqueOrThrow({
        where: { nombre: 'Samsung' },
      });
      const zonaCaba = await prisma.zona.findUniqueOrThrow({
        where: { nombre: 'CABA' },
      });

      const plantillaCelular = await prisma.plantilla.create({
        data: {
          nombre: 'Plantilla Celular',
          caracteristicas: {
            create: [
              {
                nombre: 'Color',
                opciones: {
                  create: [{ nombre: 'Negro' }, { nombre: 'Blanco' }],
                },
              },
              {
                nombre: 'Almacenamiento',
                opciones: {
                  create: [{ nombre: '128 GB' }, { nombre: '256 GB' }],
                },
              },
            ],
          },
        },
        include: {
          caracteristicas: { include: { opciones: true } },
        },
      });

      const caracColor = plantillaCelular.caracteristicas[0];
      const caracAlm = plantillaCelular.caracteristicas[1];

      const iphone = await prisma.producto.create({
        data: {
          nombre: 'iPhone 14',
          descripcion: 'Smartphone de ejemplo (Sinérgico) con 128/256 GB.',
          precio: 1200,
          marca_id: marcaApple.id_marca,
          categoria_id: catTecnologia.id_categoria,
          plantillaId: plantillaCelular.id,
          tipo: TipoPaquete.SINERGICO,
          variantes: {
            create: [
              {
                sku: 'IPH14-NEG-128',
                stockFisico: null,
                precioExtra: 0,
                activo: true,
                opciones: {
                  create: [
                    {
                      caracteristicaId: caracColor.id,
                      opcionId: caracColor.opciones[0].id,
                    },
                    {
                      caracteristicaId: caracAlm.id,
                      opcionId: caracAlm.opciones[0].id,
                    },
                  ],
                },
              },
            ],
          },
        },
        include: { variantes: true },
      });

      const galaxy = await prisma.producto.create({
        data: {
          nombre: 'Samsung Galaxy S23',
          descripcion: 'Smartphone de ejemplo (Energético) con stock controlado.',
          precio: 1100,
          marca_id: marcaSamsung.id_marca,
          categoria_id: catTecnologia.id_categoria,
          plantillaId: plantillaCelular.id,
          tipo: TipoPaquete.ENERGICO,
          variantes: {
            create: [
              {
                sku: 'S23-NEG-256',
                stockFisico: 15,
                precioExtra: 50,
                activo: true,
                opciones: {
                  create: [
                    {
                      caracteristicaId: caracColor.id,
                      opcionId: caracColor.opciones[0].id,
                    },
                    {
                      caracteristicaId: caracAlm.id,
                      opcionId: caracAlm.opciones[1].id,
                    },
                  ],
                },
              },
            ],
          },
        },
        include: { variantes: true },
      });

      const paqueteBaseSinergico = await prisma.paqueteBase.create({
        data: {
          nombre: 'Pack iPhone Experience',
          descripcion: 'Paquete demo sinérgico.',
          categoria_id: catTecnologia.id_categoria,
          marcaId: marcaApple.id_marca,
          tipo: TipoPaquete.SINERGICO,
          productos: { create: [{ productoId: iphone.id_producto }] },
        },
      });

      const paqueteBaseEnergico = await prisma.paqueteBase.create({
        data: {
          nombre: 'Pack Galaxy Performance',
          descripcion: 'Paquete demo energético con stock físico.',
          categoria_id: catTecnologia.id_categoria,
          marcaId: marcaSamsung.id_marca,
          tipo: TipoPaquete.ENERGICO,
          productos: { create: [{ productoId: galaxy.id_producto }] },
        },
      });

      const enCincoDias = new Date(ahora.getTime() + 5 * 24 * 60 * 60 * 1000);

      await prisma.paquetePublicado.create({
        data: {
          nombre: 'iPhone CABA Activo (Demo)',
          paqueteBaseId: paqueteBaseSinergico.id_paquete_base,
          estadoId: ESTADO_PAQUETE.ACTIVO,
          zonaId: zonaCaba.id_zona,
          fecha_inicio: ahora,
          fecha_fin: enCincoDias,
          cant_productos: 50,
          monto_total: 1200,
          tipo: TipoPaquete.SINERGICO,
          descuento: 10,
          variantesDisponibles: {
            create: iphone.variantes.map((v) => ({
              varianteId: v.id,
              activo: true,
            })),
          },
        },
      });

      await prisma.paquetePublicado.create({
        data: {
          nombre: 'Galaxy CABA Activo (Demo)',
          paqueteBaseId: paqueteBaseEnergico.id_paquete_base,
          estadoId: ESTADO_PAQUETE.ACTIVO,
          zonaId: zonaCaba.id_zona,
          fecha_inicio: ahora,
          fecha_fin: enCincoDias,
          cant_productos: 15,
          monto_total: 1100,
          tipo: TipoPaquete.ENERGICO,
          descuento: 15,
          variantesDisponibles: {
            create: galaxy.variantes.map((v) => ({
              varianteId: v.id,
              activo: true,
            })),
          },
        },
      });
    }

    console.log('[seed:demo] Datos de demostración cargados correctamente.');
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

seedDemo().catch((err) => {
  console.error('[seed:demo] Error al cargar datos de demostración:', err);
  process.exitCode = 1;
});
