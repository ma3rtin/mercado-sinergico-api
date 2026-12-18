import { readFileSync } from 'node:fs';
import { LocalidadService } from '../../../src/services/localidad.service';
import { LOCALIDADES } from '../../../src/config/localidades';
import { LOCALIDADES_REFERENCIA } from '../../../prisma/data/localidades-referencia';
import { prisma } from '../../../src/prisma/client';

jest.mock('../../../src/prisma/client', () => ({
  prisma: { localidad: { findMany: jest.fn().mockResolvedValue([]) } },
}));

it('ofrece únicamente localidades vigentes ordenadas por nombre', async () => {
  await new LocalidadService().getAll();
  expect(prisma.localidad.findMany).toHaveBeenCalledWith({
    where: { activa: true }, orderBy: { nombre: 'asc' },
  });
});

it('devuelve los CP de referencia y mantiene nulos los casos ambiguos', async () => {
  const localidades = [
    { id_localidad: 1, nombre: 'Morón', codigo_postal: 1708, activa: true },
    { id_localidad: 2, nombre: 'CABA', codigo_postal: null, activa: true },
  ];
  jest.mocked(prisma.localidad.findMany).mockResolvedValueOnce(localidades);
  expect(await new LocalidadService().getAll()).toEqual(localidades);
});

it('la migración, el catálogo y el seed contienen las mismas 47 entradas sin duplicados', () => {
  const sql = readFileSync('prisma/migrations/20261217000000_localidades_y_paquetes_sin_zona/migration.sql', 'utf8');
  const nombres = [...sql.matchAll(/^\('([^']+)'\)/gm)].map(match => match[1]);
  expect(new Set(LOCALIDADES).size).toBe(47);
  expect(nombres).toEqual([...LOCALIDADES]);
  expect(LOCALIDADES_REFERENCIA.map((l) => l.nombre)).toEqual([...LOCALIDADES]);
  expect(LOCALIDADES_REFERENCIA.filter((l) => l.codigo_postal !== null)).toHaveLength(37);
  expect(LOCALIDADES_REFERENCIA.filter((l) => l.codigo_postal === null)).toHaveLength(10);
  expect(LOCALIDADES).toEqual(expect.arrayContaining(['Vicente López', 'Ensenada', 'La Matanza Norte', 'La Matanza Sur']));
});
