import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';

import * as schema from './schema';

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error(
    'DATABASE_URL não está definida. Preencha o campo DATABASE_URL no arquivo .env (connection string do Neon).',
  );
}

// Neon funciona com o driver postgres padrão; prepare: false é recomendado
// para o pooler do Neon (pgbouncer em modo transaction).
const client = postgres(connectionString, { prepare: false });

export const db = drizzle(client, { schema });
export { schema };
