import { createHash, randomBytes } from 'node:crypto';
import { roomSchemas, type Ack, type ClientToServerEvents, type ServerToClientEvents } from '@war/shared';
import type { FastifyBaseLogger } from 'fastify';
import type { Server, Socket } from 'socket.io';
import { z } from 'zod';
import { RuleViolation } from './game-engine/index.js';
import { RateLimiter } from './rate-limiter.js';
import type { Connection, Outbox, RoomService } from './rooms/room-service.js';
import { RoomError } from './rooms/room.js';

export type GameServer = Server<ClientToServerEvents, ServerToClientEvents>;
type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents>;

const TOKEN_BYTES = 32;
const TOKEN_FORMAT = /^[A-Za-z0-9_-]{43}$/;
const MINUTE_MS = 60_000;
/** Com 50 bits por código, 10 falhas por minuto tornam a adivinhação inviável. */
const MAX_FAILED_JOINS_PER_MINUTE = 10;
const MAX_NEW_ROOMS_PER_MINUTE = 20;
const MAX_EVENTS_PER_10_SECONDS = 100;

export function createOutbox(io: GameServer): Outbox {
  return {
    roomState: (id, room) => void io.to(id).emit('room:state', room),
    gameState: (id, update) => void io.to(id).emit('game:state', update),
    roomHistory: (id, history) => void io.to(id).emit('room:history', history),
    chatMessage: (id, message) => void io.to(id).emit('chat:message', message),
    roomClosed: (id, roomId, reason) => void io.to(id).emit('room:closed', { roomId, reason }),
  };
}

interface SocketOptions {
  io: GameServer;
  rooms: RoomService;
  log: FastifyBaseLogger;
  trustProxy: boolean;
  reconnectGraceSeconds: number;
  maxEventsPer10Seconds?: number | undefined;
}

export function registerSocketHandlers({ io, rooms, log, trustProxy, reconnectGraceSeconds, maxEventsPer10Seconds = MAX_EVENTS_PER_10_SECONDS }: SocketOptions): void {
  const failedJoins = new RateLimiter(MAX_FAILED_JOINS_PER_MINUTE, MINUTE_MS);
  const newRooms = new RateLimiter(MAX_NEW_ROOMS_PER_MINUTE, MINUTE_MS);

  io.on('connection', (socket) => {
    const offered: unknown = socket.handshake.auth.token;
    const token =
      typeof offered === 'string' && TOKEN_FORMAT.test(offered) ? offered : randomBytes(TOKEN_BYTES).toString('base64url');
    const connection: Connection = {
      id: socket.id,
      // Guarda-se só o resumo: quem ler a base de dados não consegue fazer-se passar pelo jogador.
      sessionId: createHash('sha256').update(token).digest('hex'),
      isOpen: () => socket.connected,
    };
    const ip = clientIp(socket, trustProxy);
    const events = new RateLimiter(maxEventsPer10Seconds, 10_000);

    /** Valida, executa e confirma um pedido; nenhum erro interno chega ao cliente. */
    async function handle<S extends z.ZodType, T>(schema: S, payload: unknown, ack: unknown, task: (input: z.output<S>) => Promise<T>) {
      if (typeof ack !== 'function') return;
      const reply = ack as Ack<T>;
      try {
        if (events.isExceeded(connection.id)) throw tooMany();
        events.record(connection.id);
        const parsed = schema.safeParse(payload);
        if (!parsed.success) throw new RoomError('INVALID_PAYLOAD', parsed.error.issues[0]?.message ?? 'Pedido inválido.');
        reply({ ok: true, data: await task(parsed.data) });
      } catch (error) {
        if (error instanceof RoomError || error instanceof RuleViolation) {
          reply({ ok: false, error: { code: error.code, message: error.message } });
          return;
        }
        log.error({ err: error, socketId: socket.id }, 'erro a tratar um pedido');
        reply({ ok: false, error: { code: 'INTERNAL', message: 'Erro no servidor. Tenta de novo.' } });
      }
    }
    const nothing = z.undefined();
    const done = (task: Promise<void>): Promise<null> => task.then(() => null);
    const limitedCreation = <T>(create: () => Promise<T>): Promise<T> => {
      if (newRooms.isExceeded(ip)) throw tooMany();
      newRooms.record(ip);
      return create();
    };

    socket.on('system:ping', (ack) => {
      // O tipo não protege em runtime: um cliente pode emitir sem callback.
      if (typeof ack === 'function') ack(Date.now());
    });

    socket.on('room:create', (payload, ack) =>
      handle(roomSchemas.create, payload, ack, (input) => limitedCreation(() => rooms.create(connection, input))),
    );
    socket.on('solo:create', (payload, ack) =>
      handle(roomSchemas.createSolo, payload, ack, (input) => limitedCreation(() => rooms.createSolo(connection, input))),
    );
    socket.on('room:join', (payload, ack) =>
      handle(roomSchemas.join, payload, ack, async (input) => {
        if (failedJoins.isExceeded(ip)) throw tooMany();
        try {
          return await rooms.join(connection, input);
        } catch (error) {
          if (error instanceof RoomError && error.code === 'ROOM_NOT_FOUND') failedJoins.record(ip);
          throw error;
        }
      }),
    );
    socket.on('room:resume', (payload, ack) =>
      handle(roomSchemas.resume, payload, ack, ({ roomId }) => rooms.resume(connection, roomId)),
    );
    socket.on('room:leave', (ack) => handle(nothing, undefined, ack, () => done(rooms.leave(connection))));
    socket.on('room:profile', (payload, ack) =>
      handle(roomSchemas.profile, payload, ack, (input) => done(rooms.setProfile(connection, input))),
    );
    socket.on('room:ready', (payload, ack) =>
      handle(roomSchemas.ready, payload, ack, ({ ready }) => done(rooms.setReady(connection, ready))),
    );
    socket.on('room:kick', (payload, ack) =>
      handle(roomSchemas.kick, payload, ack, ({ playerId }) => done(rooms.kick(connection, playerId))),
    );
    socket.on('room:start', (ack) => handle(nothing, undefined, ack, () => done(rooms.start(connection))));
    socket.on('solo:speed', (payload, ack) =>
      handle(roomSchemas.speed, payload, ack, ({ speed }) => done(rooms.setSpeed(connection, speed))),
    );
    socket.on('solo:pause', (payload, ack) =>
      handle(roomSchemas.pause, payload, ack, ({ paused }) => done(rooms.setPaused(connection, paused))),
    );
    socket.on('game:action', (payload, ack) =>
      handle(roomSchemas.action, payload, ack, (input) => rooms.act(connection, input)),
    );
    socket.on('chat:send', (payload, ack) =>
      handle(roomSchemas.chat, payload, ack, (input) => done(rooms.chat(connection, input))),
    );
    socket.on('saves:list', (ack) => handle(nothing, undefined, ack, () => rooms.listSaves(connection.sessionId)));
    socket.on('saves:delete', (payload, ack) =>
      handle(roomSchemas.resume, payload, ack, ({ roomId }) => done(rooms.deleteSave(connection.sessionId, roomId))),
    );

    socket.on('disconnect', () => {
      rooms.disconnect(connection).catch((error: unknown) => log.error(error));
    });

    socket.emit('session:ready', { token, reconnectGraceSeconds });
  });
}

function clientIp(socket: GameSocket, trustProxy: boolean): string {
  const forwarded = socket.handshake.headers['x-forwarded-for'];
  // O último endereço é o que o nosso proxy acrescentou; os anteriores podem ser forjados.
  if (trustProxy && typeof forwarded === 'string') return forwarded.split(',').at(-1)!.trim();
  return socket.handshake.address;
}

function tooMany(): RoomError {
  return new RoomError('TOO_MANY_REQUESTS', 'Demasiadas tentativas. Espera um pouco.');
}
