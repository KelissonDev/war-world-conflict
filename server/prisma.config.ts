import { defineConfig } from 'prisma/config';

try {
  process.loadEnvFile('../.env');
} catch {
  // Sem .env: usam-se as variáveis já definidas no ambiente.
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: {
    // As migrações precisam de ligação direta; no Supabase o servidor usa a do pooler (DATABASE_URL).
    // O valor final só evita que o CLI termine em silêncio, sem fazer nada, quando falta o URL.
    url: process.env.DIRECT_URL || process.env.DATABASE_URL || 'postgresql://localhost:5432/war',
  },
});
