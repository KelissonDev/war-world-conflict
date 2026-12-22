import { mkdir, readFile, readdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

export interface Database {
  readonly prisma: PrismaClient;
  close(): Promise<void>;
}

/** PostgreSQL externo (por exemplo, Supabase). As migrações aplicam-se com `npm run db:deploy`. */
export function connectDatabase(connectionString: string): Database {
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  return { prisma, close: () => prisma.$disconnect() };
}

export const DEFAULT_LOCAL_DB_DIR = path.join(homedir(), '.war-world-conflict', 'postgres');
const MIGRATIONS_DIR = fileURLToPath(new URL('../../prisma/migrations', import.meta.url));

/**
 * PostgreSQL embutido (PGlite), para desenvolver e jogar sem instalar nada. Usa o mesmo driver,
 * esquema e migrações que o externo. `directory` nulo cria uma base em memória, para testes.
 * Só admite um processo de cada vez: não serve para produção.
 */
export async function startLocalDatabase(directory: string | null): Promise<Database> {
  const { PGlite } = await import('@electric-sql/pglite');
  const { PGLiteSocketServer } = await import('@electric-sql/pglite-socket');
  if (directory) await mkdir(directory, { recursive: true });
  const db = directory ? await PGlite.create(directory) : await PGlite.create();

  await db.exec('CREATE TABLE IF NOT EXISTS "_local_migrations" (name text PRIMARY KEY)');
  const applied = await db.query<{ name: string }>('SELECT name FROM "_local_migrations"');
  const done = new Set(applied.rows.map((r) => r.name));
  const entries = await readdir(MIGRATIONS_DIR, { withFileTypes: true });
  for (const name of entries.filter((e) => e.isDirectory()).map((e) => e.name).sort()) {
    if (done.has(name)) continue;
    const sql = await readFile(path.join(MIGRATIONS_DIR, name, 'migration.sql'), 'utf8');
    await db.transaction(async (tx) => {
      await tx.exec(sql);
      await tx.query('INSERT INTO "_local_migrations" (name) VALUES ($1)', [name]);
    });
  }

  const server = new PGLiteSocketServer({ db, port: 0, host: '127.0.0.1' });
  await server.start();
  const prisma = new PrismaClient({
    // O PGlite tem uma única sessão: mais ligações ficariam à espera umas das outras.
    adapter: new PrismaPg({ connectionString: `postgresql://postgres@${server.getServerConn()}/postgres`, max: 1 }),
  });
  return {
    prisma,
    close: async () => {
      await prisma.$disconnect();
      await server.stop();
      await db.close();
    },
  };
}
