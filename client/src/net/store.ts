import type { ChatMessage, ClientToServerEvents, GameEvent, GameUpdate, Result, RoomView, ServerToClientEvents } from '@war/shared';
import { io, type Socket } from 'socket.io-client';
import { play, soundFor } from '../audio';
import { observable } from '../observable';

const SERVER_URL: string = import.meta.env.VITE_SERVER_URL ?? 'http://localhost:3001';
/** Identidade do browser: partilhada entre separadores e mantida ao fechar. */
const TOKEN_KEY = 'war.token';
/** Sala aberta neste separador: sobrevive a recarregar a página. */
const ROOM_KEY = 'war.room';
const PING_INTERVAL_MS = 5000;
const ACK_TIMEOUT_MS = 5000;
const MAX_ATTEMPTS = 4;
const LOG_SIZE = 300;
const CHAT_SIZE = 200;

export interface LogEntry {
  /** Versão e posição: a mesma entrada tem o mesmo `id` no histórico e em direto. */
  readonly id: string;
  readonly event: GameEvent;
}
export interface LiveBattle {
  readonly version: number;
  readonly event: Extract<GameEvent, { type: 'battle' }>;
}

export interface AppState {
  readonly status: 'connecting' | 'connected' | 'offline';
  readonly latencyMs: number | null;
  readonly room: RoomView | null;
  readonly game: GameUpdate | null;
  /** Do mais antigo para o mais recente, igual para todos na sala. */
  readonly log: readonly LogEntry[];
  /** Último combate visto em direto; não inclui os do histórico. */
  readonly battle: LiveBattle | null;
  readonly chat: readonly ChatMessage[];
  readonly notice: string | null;
}

const EMPTY = { room: null, game: null, log: [], battle: null, chat: [] } as const;
const store = observable<AppState>({ status: 'connecting', latencyMs: null, notice: null, ...EMPTY });
export const useAppState = store.use;
const update = store.set;

const toEntries = (version: number, events: readonly GameEvent[]): LogEntry[] =>
  events.map((event, i) => ({ id: `${version}-${i}`, event }));

const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io(SERVER_URL, {
  auth: (send) => send({ token: localStorage.getItem(TOKEN_KEY) ?? undefined }),
});

/** Conclui quando esta ligação volta a estar associada à sala. */
let seated: Promise<void> = Promise.resolve();

function leaveLocally(notice: string | null = null): void {
  sessionStorage.removeItem(ROOM_KEY);
  update({ ...EMPTY, notice });
}

socket.on('session:ready', ({ token }) => {
  localStorage.setItem(TOKEN_KEY, token);
  update({ status: 'connected', latencyMs: null });
  ping();
  const roomId = sessionStorage.getItem(ROOM_KEY);
  if (!roomId) return;
  seated = request('room:resume', { roomId }).then((result) => {
    if (!result.ok && result.error.code === 'ROOM_NOT_FOUND') leaveLocally('A sala já não existe.');
  });
});
socket.on('disconnect', () => update({ status: 'offline', latencyMs: null }));
socket.on('connect_error', () => update({ status: 'offline', latencyMs: null }));
socket.on('room:state', (room) => {
  sessionStorage.setItem(ROOM_KEY, room.id);
  update(store.get().room?.id === room.id ? { room } : { ...EMPTY, room });
});
socket.on('room:history', ({ actions, chat }) => {
  update({ chat, log: actions.flatMap(({ version, events }) => toEntries(version, events)) });
});
socket.on('game:state', (game) => {
  const { room, log } = store.get();
  const { version, events } = game;
  const battle = events.find((e) => e.type === 'battle');
  update({
    game,
    log: [...log, ...toEntries(version, events)].slice(-LOG_SIZE),
    ...(battle && { battle: { version, event: battle } }),
  });
  const sound = room && soundFor(events, room.me);
  if (sound) play(sound);
});
socket.on('chat:message', (message) => {
  const { room, chat } = store.get();
  update({ chat: [...chat, message].slice(-CHAT_SIZE) });
  if (message.playerId !== room?.me) play('mensagem');
});
socket.on('room:closed', ({ roomId, reason }) => {
  if (store.get().room?.id === roomId) leaveLocally(reason === 'kicked' ? 'O anfitrião retirou-te da sala.' : null);
});

// O browser pode congelar a página com a ligação aberta; assim os outros sabem logo que a pessoa saiu.
addEventListener('pagehide', () => socket.disconnect());
addEventListener('pageshow', (event) => {
  if (event.persisted) socket.connect();
});

function ping(): void {
  if (!socket.connected) return;
  const start = performance.now();
  socket.emit('system:ping', () => {
    if (socket.connected) update({ latencyMs: Math.round(performance.now() - start) });
  });
}
setInterval(ping, PING_INTERVAL_MS);

type Event = Exclude<keyof ClientToServerEvents, 'system:ping'>;
type Args<E extends Event> = Parameters<ClientToServerEvents[E]> extends [infer P, unknown] ? [P] : [];
type Data<E extends Event> = Parameters<ClientToServerEvents[E]> extends [...unknown[], (result: Result<infer T>) => void] ? T : never;

function connected(): Promise<void> {
  if (store.get().status === 'connected') return Promise.resolve();
  return new Promise((resolve) => socket.once('session:ready', () => resolve()));
}

/**
 * Envia um pedido e espera pela confirmação. Se ela se perder, reenvia o mesmo conteúdo: os pedidos
 * que criam ou jogam levam um `actionId`, pelo que o servidor nunca os executa duas vezes.
 */
export async function request<E extends Event>(event: E, ...args: Args<E>): Promise<Result<Data<E>>> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    await connected();
    if (event !== 'room:resume') await seated;
    try {
      const channel = (socket as unknown as Socket).timeout(ACK_TIMEOUT_MS);
      return (await channel.emitWithAck(event, ...(args as unknown[]))) as Result<Data<E>>;
    } catch {
      // Sem confirmação a tempo: tenta de novo.
    }
  }
  return { ok: false, error: { code: 'NO_ANSWER', message: 'O servidor não respondeu. Tenta de novo.' } };
}

/** Envia e mostra o erro, se houver. Devolve `true` se correu bem. */
export async function perform<E extends Event>(event: E, ...args: Args<E>): Promise<boolean> {
  update({ notice: null });
  const result = await request(event, ...args);
  if (!result.ok) update({ notice: result.error.message });
  return result.ok;
}

export async function leaveRoom(): Promise<void> {
  await request('room:leave');
  leaveLocally();
}

export function dismissNotice(): void {
  update({ notice: null });
}
