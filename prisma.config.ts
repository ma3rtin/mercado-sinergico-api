import 'dotenv/config';
import { defineConfig } from 'prisma/config';

const configuredUrl = process.env.DIRECT_URL || process.env.DATABASE_URL;
const isOfflineCommand =
  process.argv.some((arg) => ['generate', 'validate', 'format'].includes(arg)) ||
  process.argv.includes('--from-empty');

if (!configuredUrl && !isOfflineCommand) {
  throw new Error(
    'Falta configurar DIRECT_URL o DATABASE_URL en las variables de entorno.'
  );
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url: configuredUrl || 'postgresql://dummy:dummy@127.0.0.1:5432/dummy',
  },
});
