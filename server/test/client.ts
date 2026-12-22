import type { AddressInfo } from 'node:net';
import type { ChatMessage, ClientToServerEvents, GameEvent, GameUpdate, Result, RoomClosedReason, RoomView, ServerToClientEvents, Speed } from '@war/shared';
import { io, type Socket } from 'socket.io-client';
import { buildApp } from '../src/app.js';
import type { Database } from '../src/persistence/database.js';

export const CLIENT_ORIGIN = 'http://localhost:5173';
const FAST: Record<Speed, number> = { rapida: 1, normal: 1, lenta: 1 };

export async function startServer(database: Database, { graceSeconds = 60, botDelayMs = FAST, maxEventsPer10Seconds }: { graceSeconds?: number; botDelayMs?: Record<Speed, number>; maxEventsPer10Seconds?: number } = {}) {
  const app = await buildApp({
    config: { CLIENT_ORIGIN: [CLIENT_ORIGIN], LOG_LEVEL: 'silent', RECONNECT_GRACE_SECONDS: graceSeconds, TRUST_PROXY: true },
    database,
    botDelayMs,
    maxEventsPer10Seconds,
  });
  await app.listen({ host: '127.0.0.1', port: 0 });
  const url = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
  return { app, url };
}

type Events = keyof ClientToServerEvents;
type AckOf<E extends Events> = Parameters<ClientToServerEvents[E]> extends [...unknown[], (result: Result<infer T>) => void] ? T : never;
type PayloadOf<E extends Events> = Parameters<ClientToServerEvents[E]> extends [infer P, unknown] ? [P] : [];

let nextIp = 1;

/** Cliente Socket.IO real, que guarda o último estado recebido como faria um browser. */
export class TestClient {
  room: RoomView | null = null;
  game: GameUpdate | null = null;
  closed: RoomClosedReason | null = null;
  chat: ChatMessage[] = [];
  /** Acontecimentos por versão, juntando o histórico recebido ao entrar com os que chegam em direto. */
  readonly events = new Map<number, readonly GameEvent[]>();
  /** Tudo o que o servidor enviou, para procurar fugas de informação. */
  readonly received: string[] = [];
  private waiters: (() => void)[] = [];

  private constructor(
    readonly socket: Socket<ServerToClientEvents, ClientToServerEvents>,
    public token: string,
  ) {}

  static async connect(url: string, token?: string, ip = `10.0.0.${nextIp++}`): Promise<TestClient> {
    const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io(url, {
      transports: ['websocket'],
      reconnection: false,
      auth: { token },
      extraHeaders: { 'x-forwarded-for': ip },
    });
    const client = new TestClient(socket, '');
    socket.onAny((event, payload) => {
      client.received.push(JSON.stringify([event, payload]));
      if (event === 'room:state') client.room = payload;
      if (event === 'game:state') {
        client.game = payload;
        if (payload.events.length) client.events.set(payload.version, payload.events);
      }
      if (event === 'room:history') {
        client.chat = payload.chat;
        for (const { version, events } of payload.actions) client.events.set(version, events);
      }
      if (event === 'chat:message') client.chat.push(payload);
      if (event === 'room:closed') client.closed = payload.reason;
      client.waiters.forEach((check) => check());
    });
    client.token = await new Promise((resolve) => socket.once('session:ready', (s) => resolve(s.token)));
    return client;
  }

  async send<E extends Events>(event: E, ...payload: PayloadOf<E>): Promise<Result<AckOf<E>>> {
    return (this.socket as unknown as Socket).timeout(5000).emitWithAck(event as string, ...(payload as unknown[]));
  }

  /** Como `send`, mas exige sucesso. */
  async ok<E extends Events>(event: E, ...payload: PayloadOf<E>): Promise<AckOf<E>> {
    const result = await this.send(event, ...payload);
    if (!result.ok) throw new Error(`${event}: ${result.error.code}`);
    return result.data;
  }

  /** Código do erro devolvido, ou `null` se o pedido foi aceite. */
  async error<E extends Events>(event: E, ...payload: PayloadOf<E>): Promise<string | null> {
    const result = await this.send(event, ...payload);
    return result.ok ? null : result.error.code;
  }

  async until(condition: (client: this) => boolean, what: string, timeoutMs = 5000): Promise<void> {
    if (condition(this)) return;
    await new Promise<void>((resolve, reject) => {
      const check = () => {
        if (!condition(this)) return;
        clearTimeout(timer);
        this.waiters = this.waiters.filter((w) => w !== check);
        resolve();
      };
      const timer = setTimeout(() => reject(new Error(`Não aconteceu a tempo: ${what}`)), timeoutMs);
      this.waiters.push(check);
    });
  }

  get isMyTurn(): boolean {
    return this.game?.view.turn.playerId === this.room?.me;
  }

  close(): void {
    this.socket.disconnect();
  }
}
