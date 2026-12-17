import fs from 'node:fs';
import path from 'node:path';

const origen = path.resolve(process.cwd(), 'src', 'templates');
const destino = path.resolve(process.cwd(), 'dist', 'templates');

if (!fs.existsSync(origen)) {
  console.error(`No se encontró el directorio de plantillas: ${origen}`);
  process.exit(1);
}

fs.mkdirSync(destino, { recursive: true });
fs.cpSync(origen, destino, { recursive: true, force: true });
console.log(`Plantillas copiadas a ${destino}`);
