import cors from '@fastify/cors';
import type { ClientToServerEvents, HealthResponse, ServerToClientEvents, Speed } from '@war/shared';
import Fastify from 'fastify';
import { Server } from 'socket.io';
import type { Config } from './config.js';
import type { Database } from './persistence/database.js';
import { RoomStore } from './persistence/room-store.js';
import { RoomService } from './rooms/room-service.js';
import { createOutbox, registerSocketHandlers } from './sockets.js';

const MAX_MESSAGE_BYTES = 32 * 1024;
const STALE_LOBBY_MS = 24 * 60 * 60 * 1000;

interface AppOptions {
  config: Pick<Config, 'CLIENT_ORIGIN' | 'LOG_LEVEL' | 'RECONNECT_GRACE_SECONDS' | 'TRUST_PROXY'>;
  database: Database;
  /** Só para testes: acelera os bots. */
  botDelayMs?: Record<Speed, number>;
  /** Só para testes, que jogam mais depressa do que uma pessoa. */
  maxEventsPer10Seconds?: number | undefined;
}

/** Quem chama é dono da base de dados e fecha-a depois da aplicação. */
export async function buildApp({ config, database, botDelayMs, maxEventsPer10Seconds }: AppOptions) {
  const app = Fastify({ logger: { level: config.LOG_LEVEL } });
  await app.register(cors, { origin: config.CLIENT_ORIGIN });
  const store = new RoomStore(database.prisma);

  app.get('/health', async (request, reply): Promise<HealthResponse | { status: 'error' }> => {
    try {
      await store.ping();
    } catch (error) {
      request.log.error(error, 'base de dados indisponível');
      reply.code(503);
      return { status: 'error' };
    }
    return { status: 'ok', uptimeSeconds: process.uptime(), timestamp: new Date().toISOString(), database: 'ok' };
  });

  const io = new Server<ClientToServerEvents, ServerToClientEvents>(app.server, {
    cors: { origin: config.CLIENT_ORIGIN },
    maxHttpBufferSize: MAX_MESSAGE_BYTES,
  });
  const rooms = new RoomService({
    store,
    outbox: createOutbox(io),
    reconnectGraceMs: config.RECONNECT_GRACE_SECONDS * 1000,
    onError: (error) => app.log.error(error),
    ...(botDelayMs && { botDelayMs }),
  });
  registerSocketHandlers({
    io,
    rooms,
    log: app.log,
    trustProxy: config.TRUST_PROXY,
    reconnectGraceSeconds: config.RECONNECT_GRACE_SECONDS,
    maxEventsPer10Seconds,
  });

  app.addHook('onReady', async () => {
    const removed = await store.removeStaleLobbies(new Date(Date.now() - STALE_LOBBY_MS));
    if (removed) app.log.info(`${removed} salas abandonadas apagadas`);
  });
  // Sem isto, os WebSockets abertos impediriam o servidor HTTP de fechar.
  app.addHook('preClose', async () => {
    await io.close();
    await rooms.close();
  });
  return app;
}
