export interface LocalidadReferencia {
  nombre: string;
  codigo_postal: number | null;
}

export const ZONAS_REFERENCIA = [
  'CABA',
  'Zona Norte',
  'Zona Oeste',
  'Zona Sur',
  'Zona Gran La Plata',
] as const;

// Catálogo comercial vigente (47 localidades) con 37 CP de referencia documentados
// y 10 casos ambiguos en null. Ver docs/codigos-postales-localidades.md.
export const LOCALIDADES_REFERENCIA: readonly LocalidadReferencia[] = [
  { nombre: 'Almirante Brown', codigo_postal: null },
  { nombre: 'Avellaneda', codigo_postal: 1870 },
  { nombre: 'Berazategui', codigo_postal: 1884 },
  { nombre: 'Berisso', codigo_postal: 1923 },
  { nombre: 'CABA', codigo_postal: null },
  { nombre: 'Campana', codigo_postal: 2804 },
  { nombre: 'Cañuelas', codigo_postal: 1814 },
  { nombre: 'Del Viso', codigo_postal: 1669 },
  { nombre: 'Derqui', codigo_postal: 1635 },
  { nombre: 'Esteban Echeverría', codigo_postal: null },
  { nombre: 'Ezeiza', codigo_postal: 1804 },
  { nombre: 'Florencio Varela', codigo_postal: 1888 },
  { nombre: 'Hurlingham', codigo_postal: 1686 },
  { nombre: 'Ituzaingó', codigo_postal: 1714 },
  { nombre: 'José C. Paz', codigo_postal: 1665 },
  { nombre: 'La Matanza Norte', codigo_postal: null },
  { nombre: 'La Matanza Sur', codigo_postal: null },
  { nombre: 'Lanús', codigo_postal: 1824 },
  { nombre: 'Lomas de Zamora', codigo_postal: 1832 },
  { nombre: 'Malvinas Argentinas', codigo_postal: null },
  { nombre: 'Merlo', codigo_postal: 1722 },
  { nombre: 'Moreno', codigo_postal: 1744 },
  { nombre: 'Morón', codigo_postal: 1708 },
  { nombre: 'Nordelta', codigo_postal: 1670 },
  { nombre: 'Quilmes', codigo_postal: 1878 },
  { nombre: 'San Fernando', codigo_postal: 1646 },
  { nombre: 'San Isidro', codigo_postal: 1642 },
  { nombre: 'San Martín', codigo_postal: 1650 },
  { nombre: 'San Miguel', codigo_postal: 1663 },
  { nombre: 'Tigre', codigo_postal: 1648 },
  { nombre: 'Tres de Febrero', codigo_postal: null },
  { nombre: 'Vicente López', codigo_postal: 1638 },
  { nombre: 'Ensenada', codigo_postal: 1925 },
  { nombre: 'Escobar', codigo_postal: 1625 },
  { nombre: 'Garín', codigo_postal: 1619 },
  { nombre: 'General Rodríguez', codigo_postal: 1748 },
  { nombre: 'Guernica', codigo_postal: 1862 },
  { nombre: 'Ingeniero Maschwitz', codigo_postal: 1623 },
  { nombre: 'La Plata Centro', codigo_postal: null },
  { nombre: 'La Plata Norte', codigo_postal: null },
  { nombre: 'La Plata Oeste', codigo_postal: null },
  { nombre: 'Luján', codigo_postal: 6700 },
  { nombre: 'Marcos Paz', codigo_postal: 1727 },
  { nombre: 'Pilar', codigo_postal: 1629 },
  { nombre: 'San Vicente', codigo_postal: 1865 },
  { nombre: 'Villa Rosa', codigo_postal: 1631 },
  { nombre: 'Zárate', codigo_postal: 2800 },
] as const;
