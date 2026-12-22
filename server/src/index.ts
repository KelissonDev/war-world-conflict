import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { DEFAULT_LOCAL_DB_DIR, connectDatabase, startLocalDatabase } from './persistence/database.js';

const config = loadConfig(process.env);
const localDirectory = config.LOCAL_DB_DIR ?? DEFAULT_LOCAL_DB_DIR;
const database = config.DATABASE_URL ? connectDatabase(config.DATABASE_URL) : await startLocalDatabase(localDirectory);
const app = await buildApp({ config, database });
app.log.info(config.DATABASE_URL ? 'PostgreSQL externo (DATABASE_URL)' : `PostgreSQL embutido em ${localDirectory}`);

async function shutdown(): Promise<void> {
  await app.close();
  await database.close();
}
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    shutdown().then(
      () => process.exit(0),
      (error: unknown) => {
        app.log.error(error);
        process.exit(1);
      },
    );
  });
}

await app.listen({ host: config.HOST, port: config.PORT });
