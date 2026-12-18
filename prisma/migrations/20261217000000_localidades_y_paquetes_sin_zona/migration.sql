-- prisma-audit: allow-drop
-- Eliminación intencional: se descarta la zona histórica de cada paquete.
-- El catálogo activo deja de exigir CP obligatorio; Direccion.codigo_postal se conserva.
-- Conservar paquetes, pedidos y direcciones; retirar solamente la asignación geográfica del paquete.
ALTER TABLE "PaquetePublicado" DROP CONSTRAINT "PaquetePublicado_zonaId_fkey";
DROP INDEX "PaquetePublicado_zonaId_idx";
ALTER TABLE "PaquetePublicado" DROP COLUMN "zonaId";

-- Las localidades históricas se conservan para no reasignar domicilios por suposición.
ALTER TABLE "Localidad"
  ADD COLUMN "activa" BOOLEAN NOT NULL DEFAULT true,
  ALTER COLUMN "codigo_postal" DROP NOT NULL;

UPDATE "Localidad" SET "activa" = false;

CREATE TEMP TABLE "CatalogoLocalidad" (
  "nombre" TEXT PRIMARY KEY
);

INSERT INTO "CatalogoLocalidad" ("nombre") VALUES
('Almirante Brown'),
('Avellaneda'),
('Berazategui'),
('Berisso'),
('CABA'),
('Campana'),
('Cañuelas'),
('Del Viso'),
('Derqui'),
('Esteban Echeverría'),
('Ezeiza'),
('Florencio Varela'),
('Hurlingham'),
('Ituzaingó'),
('José C. Paz'),
('La Matanza Norte'),
('La Matanza Sur'),
('Lanús'),
('Lomas de Zamora'),
('Malvinas Argentinas'),
('Merlo'),
('Moreno'),
('Morón'),
('Nordelta'),
('Quilmes'),
('San Fernando'),
('San Isidro'),
('San Martín'),
('San Miguel'),
('Tigre'),
('Tres de Febrero'),
('Vicente López'),
('Ensenada'),
('Escobar'),
('Garín'),
('General Rodríguez'),
('Guernica'),
('Ingeniero Maschwitz'),
('La Plata Centro'),
('La Plata Norte'),
('La Plata Oeste'),
('Luján'),
('Marcos Paz'),
('Pilar'),
('San Vicente'),
('Villa Rosa'),
('Zárate');

INSERT INTO "Localidad" ("nombre", "codigo_postal", "activa")
SELECT c."nombre", NULL, false
FROM "CatalogoLocalidad" c
WHERE NOT EXISTS (
  SELECT 1 FROM "Localidad" l WHERE l."nombre" = c."nombre"
);

-- Reutilizar un ID por nombre y desactivar duplicados sin romper claves foráneas.
WITH "LocalidadVigente" AS (
  SELECT MIN(l."id_localidad") AS id
  FROM "Localidad" l
  INNER JOIN "CatalogoLocalidad" c ON c."nombre" = l."nombre"
  GROUP BY c."nombre"
)
UPDATE "Localidad" l
SET "activa" = true, "codigo_postal" = NULL
FROM "LocalidadVigente" v
WHERE l."id_localidad" = v.id;

DROP TABLE "CatalogoLocalidad";
