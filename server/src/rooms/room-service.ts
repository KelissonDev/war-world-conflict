import { randomUUID } from 'node:crypto';
import { MAX_PLAYERS, MIN_PLAYERS, PLAYER_COLORS, type BotProfile, type ChatMessage, type GameAction, type GameEvent, type GameUpdate, type MemberView, type PlayerColor, type PlayerId, type RoomClosedReason, type RoomHistory, type RoomView, type SavedGame, type Speed } from '@war/shared';
import { decide } from '../ai/index.js';
import { applyAction, createGame, secureRandomInt, viewFor } from '../game-engine/index.js';
import { VersionConflict, type RoomStore } from '../persistence/room-store.js';
import { RateLimiter } from '../rate-limiter.js';
import { generateRoomCode } from './room-code.js';
import { RoomError, type Member, type Room } from './room.js';

/** Pausa antes de cada ação de um bot, para se conseguir acompanhar. */
export const BOT_DELAY_MS: Record<Speed, number> = { rapida: 120, normal: 700, lenta: 1800 };
const BOT_NAMES = ['Falcão', 'Víbora', 'Cobalto', 'Titã', 'Áquila'];
/** Perfil que joga por quem se ausentou para lá do prazo. */
const SUBSTITUTE: BotProfile = { difficulty: 'normal', personality: 'equilibrada' };
const MAX_CODE_ATTEMPTS = 5;
const BOT_RETRY_MS = 5000;
const CHAT_WINDOW_MS = 10_000;
const MAX_MESSAGES_PER_WINDOW = 5;
const REPEAT_WINDOW_MS = 30_000;

/** Uma ligação de rede (um separador do browser). `sessionId` vem do token, nunca de mensagens. */
export interface Connection {
  readonly id: string;
  readonly sessionId: string;
  isOpen(): boolean;
}

export interface Outbox {
  roomState(connectionId: string, room: RoomView): void;
  gameState(connectionId: string, update: GameUpdate): void;
  roomHistory(connectionId: string, history: RoomHistory): void;
  chatMessage(connectionId: string, message: ChatMessage): void;
  roomClosed(connectionId: string, roomId: string, reason: RoomClosedReason): void;
}

export interface RoomServiceOptions {
  readonly store: RoomStore;
  readonly outbox: Outbox;
  readonly reconnectGraceMs: number;
  readonly onError: (error: unknown) => void;
  readonly botDelayMs?: Record<Speed, number>;
}

/** Sala carregada em memória, com o que é passageiro: ligações e temporizadores. */
interface LiveRoom {
  room: Room;
  /** Ligações abertas de cada jogador. */
  readonly online: Map<PlayerId, Set<string>>;
  readonly grace: Map<PlayerId, { deadline: number; timer: NodeJS.Timeout }>;
  readonly substituted: Set<PlayerId>;
  /** Última mensagem de cada jogador, para travar repetições. */
  readonly lastMessage: Map<PlayerId, ChatMessage>;
  botTimer: NodeJS.Timeout | null;
}

/**
 * Autoridade única sobre salas e partidas. Os pedidos de cada sala são tratados um a um, e cada
 * alteração é gravada antes de ser anunciada: se a gravação falhar, nada mudou para ninguém.
 */
export class RoomService {
  private readonly live = new Map<string, LiveRoom>();
  private readonly queues = new Map<string, Promise<unknown>>();
  private readonly seats = new Map<string, { roomId: string; playerId: PlayerId }>();
  /** Por sessão, para que abrir outro separador não contorne o limite. */
  private readonly chatLimiter = new RateLimiter(MAX_MESSAGES_PER_WINDOW, CHAT_WINDOW_MS);
  private closed = false;

  constructor(private readonly options: RoomServiceOptions) {}

  // --- Entrar e sair -------------------------------------------------------------------------

  async create(connection: Connection, input: { actionId: string; nickname: string; color: PlayerColor }) {
    const host = human(connection.sessionId, input.nickname, input.color);
    return this.open(connection, `${connection.sessionId}:${input.actionId}`, (creationKey) => ({
      id: randomUUID(),
      code: generateRoomCode(),
      creationKey,
      mode: 'multiplayer',
      status: 'lobby',
      hostPlayerId: host.playerId,
      speed: 'normal',
      paused: false,
      kickedSessions: [],
      members: [host],
      game: null,
    }));
  }

  async createSolo(
    connection: Connection,
    input: { actionId: string; nickname: string; color: PlayerColor; opponents: readonly BotProfile[]; speed: Speed },
  ) {
    const host = human(connection.sessionId, input.nickname, input.color);
    const colors = PLAYER_COLORS.filter((c) => c !== input.color);
    const names = BOT_NAMES.filter((n) => !sameName(n, input.nickname));
    const bots = input.opponents.map((bot, i): Member => ({
      playerId: randomUUID(),
      sessionId: null,
      nickname: names[i] ?? `Bot ${i + 1}`,
      color: colors[i]!,
      ready: true,
      bot,
    }));
    const members = [host, ...bots];
    return this.open(connection, `${connection.sessionId}:${input.actionId}`, (creationKey) => ({
      id: randomUUID(),
      code: null,
      creationKey,
      mode: 'single',
      status: 'playing',
      hostPlayerId: host.playerId,
      speed: input.speed,
      paused: false,
      kickedSessions: [],
      members,
      game: { version: 0, state: createGame(toPlayers(members)).state },
    }));
  }

  /** Cria a sala, ou devolve a que já existir para o mesmo pedido, e senta quem a criou. */
  private async open(connection: Connection, creationKey: string, build: (key: string) => Room): Promise<{ roomId: string }> {
    for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt++) {
      const existing = await this.options.store.findIdByCreationKey(creationKey);
      if (existing) return this.resume(connection, existing);
      const room = build(creationKey);
      if (await this.options.store.create(room)) return this.resume(connection, room.id);
    }
    throw new RoomError('TRY_AGAIN', 'Não foi possível criar a sala. Tenta de novo.');
  }

  async join(connection: Connection, input: { code: string; nickname: string; color?: PlayerColor | undefined }) {
    const roomId = await this.options.store.findIdByCode(input.code);
    if (!roomId) throw notFound();
    return this.withRoom(roomId, async (live) => {
      const { room } = live;
      const existing = room.members.find((m) => m.sessionId === connection.sessionId);
      if (existing) return this.sit(live, connection, existing.playerId);
      if (room.kickedSessions.includes(connection.sessionId)) throw new RoomError('KICKED', 'Foste expulso desta sala.');
      if (room.status !== 'lobby') throw new RoomError('ALREADY_STARTED', 'A partida já começou.');
      if (room.members.length >= MAX_PLAYERS) throw new RoomError('ROOM_FULL', 'A sala está cheia.');
      assertNameFree(room, input.nickname);
      const free = PLAYER_COLORS.filter((c) => !room.members.some((m) => m.color === c));
      const color = input.color && free.includes(input.color) ? input.color : free[0]!;
      const member = human(connection.sessionId, input.nickname, color);
      await this.save(live, { ...room, members: [...room.members, member] });
      return this.sit(live, connection, member.playerId);
    });
  }

  async resume(connection: Connection, roomId: string): Promise<{ roomId: string }> {
    return this.withRoom(roomId, async (live) => {
      const member = live.room.members.find((m) => m.sessionId === connection.sessionId);
      if (!member) throw notFound();
      return this.sit(live, connection, member.playerId);
    });
  }

  async leave(connection: Connection): Promise<void> {
    await this.asMember(connection, async (live, member) => {
      if (live.room.status === 'lobby') {
        for (const id of live.online.get(member.playerId) ?? []) this.seats.delete(id);
        await this.removeFromLobby(live, member.playerId);
        return;
      }
      this.stand(live, connection.id, member.playerId);
      if (!live.online.has(member.playerId) && live.room.mode === 'multiplayer') {
        // Saiu de propósito: não faz sentido fazer os outros esperar pelo prazo.
        this.clearGrace(live, member.playerId);
        live.substituted.add(member.playerId);
      }
      this.announce(live);
    });
  }

  /** A ligação caiu. Começa a contar o prazo de reconexão. */
  async disconnect(connection: Connection): Promise<void> {
    const seat = this.seats.get(connection.id);
    if (!seat) return;
    await this.withRoom(seat.roomId, async (live) => {
      if (!this.seats.has(connection.id)) return;
      this.stand(live, connection.id, seat.playerId);
      this.announce(live);
    });
  }

  // --- Lobby ---------------------------------------------------------------------------------

  async setProfile(connection: Connection, { nickname, color }: { nickname: string; color: PlayerColor }): Promise<void> {
    await this.asMember(connection, async (live, member) => {
      assertLobby(live.room);
      const others = { ...live.room, members: live.room.members.filter((m) => m !== member) };
      assertNameFree(others, nickname);
      if (others.members.some((m) => m.color === color)) throw new RoomError('COLOR_TAKEN', 'Essa cor já foi escolhida.');
      await this.updateMember(live, member.playerId, { nickname, color });
    });
  }

  async setReady(connection: Connection, ready: boolean): Promise<void> {
    await this.asMember(connection, async (live, member) => {
      assertLobby(live.room);
      await this.updateMember(live, member.playerId, { ready });
    });
  }

  async kick(connection: Connection, playerId: PlayerId): Promise<void> {
    await this.asMember(connection, async (live, member) => {
      assertLobby(live.room);
      assertHost(live.room, member);
      const target = live.room.members.find((m) => m.playerId === playerId);
      if (!target || target === member) throw new RoomError('INVALID_TARGET', 'Não é possível expulsar esse jogador.');
      const connections = [...(live.online.get(playerId) ?? [])];
      const kickedSessions = [...live.room.kickedSessions, target.sessionId!];
      await this.removeFromLobby(live, playerId, { kickedSessions });
      for (const id of connections) {
        this.seats.delete(id);
        this.options.outbox.roomClosed(id, live.room.id, 'kicked');
      }
    });
  }

  async start(connection: Connection): Promise<void> {
    await this.asMember(connection, async (live, member) => {
      const { room } = live;
      assertHost(room, member);
      // Repetição de um pedido já atendido.
      if (room.status === 'playing') return;
      assertLobby(room);
      if (room.members.length < MIN_PLAYERS) {
        throw new RoomError('NOT_ENOUGH_PLAYERS', `São precisos pelo menos ${MIN_PLAYERS} jogadores.`);
      }
      if (room.members.some((m) => !m.ready && m !== member)) throw new RoomError('NOT_READY', 'Ainda há jogadores por confirmar.');
      const { state } = createGame(toPlayers(room.members));
      await this.save(live, { ...room, status: 'playing', game: { version: 0, state } });
      this.announce(live);
      this.sendGame(live, []);
    });
  }

  // --- Single Player -------------------------------------------------------------------------

  async setSpeed(connection: Connection, speed: Speed): Promise<void> {
    await this.updateSolo(connection, { speed });
  }

  async setPaused(connection: Connection, paused: boolean): Promise<void> {
    await this.updateSolo(connection, { paused });
  }

  private async updateSolo(connection: Connection, change: Partial<Pick<Room, 'speed' | 'paused'>>): Promise<void> {
    await this.asMember(connection, async (live) => {
      if (live.room.mode !== 'single') throw new RoomError('SOLO_ONLY', 'Só disponível em Single Player.');
      await this.save(live, { ...live.room, ...change });
      this.announce(live);
    });
  }

  listSaves(sessionId: string): Promise<SavedGame[]> {
    return this.options.store.listSaves(sessionId);
  }

  async deleteSave(sessionId: string, roomId: string): Promise<void> {
    await this.withRoom(roomId, async (live) => {
      if (!live.room.members.some((m) => m.sessionId === sessionId)) throw notFound();
      if (live.room.mode !== 'single') throw new RoomError('SOLO_ONLY', 'Só é possível apagar partidas Single Player.');
      await this.destroy(live, 'deleted');
    });
  }

  // --- Chat ----------------------------------------------------------------------------------

  /** `text` já vem limpo pelo schema. */
  async chat(connection: Connection, { messageId, text }: { messageId: string; text: string }): Promise<void> {
    await this.asMember(connection, async (live, member) => {
      if (live.room.mode === 'single') throw new RoomError('NO_CHAT', 'Não há chat em Single Player.');
      const last = live.lastMessage.get(member.playerId);
      if (last?.id === messageId) return; // Reenvio por perda da confirmação.
      const sentAt = Date.now();
      if (last && sentAt - last.sentAt < REPEAT_WINDOW_MS && last.text.toLowerCase() === text.toLowerCase()) {
        throw new RoomError('CHAT_REPEATED', 'Já enviaste essa mensagem.');
      }
      if (this.chatLimiter.isExceeded(connection.sessionId)) {
        throw new RoomError('CHAT_TOO_FAST', 'Estás a escrever depressa demais. Espera uns segundos.');
      }
      this.chatLimiter.record(connection.sessionId);
      const { playerId, nickname, color } = member;
      const message: ChatMessage = { id: messageId, playerId, nickname, color, text, sentAt };
      if (!(await this.options.store.addMessage(live.room.id, message))) return;
      live.lastMessage.set(playerId, message);
      for (const id of [...live.online.values()].flatMap((c) => [...c])) this.options.outbox.chatMessage(id, message);
    });
  }

  // --- Partida -------------------------------------------------------------------------------

  async act(
    connection: Connection,
    input: { actionId: string; expectedVersion: number; action: GameAction },
  ): Promise<{ version: number; duplicate: boolean }> {
    return this.asMember(connection, async (live, member) => {
      const { room } = live;
      if (!room.game) throw new RoomError('NOT_PLAYING', 'A partida ainda não começou.');
      if (await this.options.store.hasAction(room.id, member.playerId, input.actionId)) {
        // Reenvio por perda da confirmação: devolve o estado atual sem repetir a jogada.
        this.options.outbox.gameState(connection.id, gameUpdate(room, member.playerId, []));
        return { version: room.game.version, duplicate: true };
      }
      if (room.paused) throw new RoomError('PAUSED', 'A partida está em pausa.');
      if (input.expectedVersion !== room.game.version) {
        this.options.outbox.gameState(connection.id, gameUpdate(room, member.playerId, []));
        throw staleState();
      }
      await this.apply(live, member.playerId, input.actionId, input.action);
      return { version: live.room.game!.version, duplicate: false };
    });
  }

  private async apply(live: LiveRoom, playerId: PlayerId, actionId: string, action: GameAction): Promise<void> {
    const { room } = live;
    const game = room.game!;
    const { state, events } = applyAction(game.state, playerId, action);
    try {
      await this.options.store.commit({ roomId: room.id, expectedVersion: game.version, state, playerId, actionId, action, events });
    } catch (error) {
      if (!(error instanceof VersionConflict)) throw error;
      // Outro processo avançou a partida: vale o que está na base de dados.
      live.room = (await this.options.store.load(room.id)) ?? room;
      this.sendGame(live, []);
      throw staleState();
    }
    live.room = { ...room, status: state.victory ? 'finished' : room.status, game: { version: game.version + 1, state } };
    this.sendGame(live, events);
    if (state.victory) this.announce(live);
    this.scheduleBot(live);
  }

  /** Marca a próxima jogada automática, se for a vez de um bot e houver alguém a assistir. */
  private scheduleBot(live: LiveRoom, wait?: number): void {
    if (live.botTimer) clearTimeout(live.botTimer);
    live.botTimer = null;
    if (this.closed || !this.botToMove(live)) return;
    const delay = wait ?? (this.options.botDelayMs ?? BOT_DELAY_MS)[live.room.speed];
    live.botTimer = setTimeout(() => {
      this.background(live, async () => {
        const member = this.botToMove(live);
        if (!member) return;
        const view = viewFor(live.room.game!.state, member.playerId);
        try {
          await this.apply(live, member.playerId, randomUUID(), decide(view, member.bot ?? SUBSTITUTE, secureRandomInt));
        } catch (error) {
          // Por exemplo, base de dados momentaneamente indisponível: a partida não pode ficar parada.
          this.scheduleBot(live, BOT_RETRY_MS);
          throw error;
        }
      });
    }, delay);
  }

  private botToMove(live: LiveRoom): Member | null {
    const { status, paused, game, members } = live.room;
    if (status !== 'playing' || paused || !game || live.online.size === 0) return null;
    const member = members.find((m) => m.playerId === game.state.turn.playerId)!;
    return member.bot || live.substituted.has(member.playerId) ? member : null;
  }

  // --- Presença ------------------------------------------------------------------------------

  private async sit(live: LiveRoom, connection: Connection, playerId: PlayerId): Promise<{ roomId: string }> {
    const previous = this.seats.get(connection.id);
    if (previous && previous.roomId !== live.room.id) {
      // Uma ligação só está numa sala: sai da anterior como se tivesse caído.
      const old = this.live.get(previous.roomId);
      if (old) {
        this.stand(old, connection.id, previous.playerId);
        this.announce(old);
      }
    }
    if (!connection.isOpen()) {
      // Caiu enquanto o pedido era tratado: conta como ausente desde já.
      this.watchAbsentees(live);
      this.announce(live);
      return { roomId: live.room.id };
    }
    this.seats.set(connection.id, { roomId: live.room.id, playerId });
    const connections = live.online.get(playerId) ?? new Set();
    live.online.set(playerId, connections.add(connection.id));
    this.clearGrace(live, playerId);
    live.substituted.delete(playerId);
    this.watchAbsentees(live);
    this.announce(live);
    this.options.outbox.roomHistory(connection.id, await this.options.store.history(live.room.id));
    if (live.room.game) this.options.outbox.gameState(connection.id, gameUpdate(live.room, playerId, []));
    return { roomId: live.room.id };
  }

  private stand(live: LiveRoom, connectionId: string, playerId: PlayerId): void {
    this.seats.delete(connectionId);
    const connections = live.online.get(playerId);
    connections?.delete(connectionId);
    if (connections?.size === 0) live.online.delete(playerId);
    this.watchAbsentees(live);
  }

  /** Conta o prazo de quem está fora; também se aplica ao recarregar uma sala guardada. */
  private watchAbsentees(live: LiveRoom): void {
    const { mode, status, members } = live.room;
    // Em Single Player a partida fica simplesmente parada até o jogador voltar.
    if (mode === 'single' || status === 'finished') return;
    for (const { playerId } of members) {
      if (live.online.has(playerId) || live.grace.has(playerId) || live.substituted.has(playerId)) continue;
      const timer = setTimeout(() => this.background(live, () => this.expire(live, playerId)), this.options.reconnectGraceMs);
      live.grace.set(playerId, { deadline: Date.now() + this.options.reconnectGraceMs, timer });
    }
  }

  private async expire(live: LiveRoom, playerId: PlayerId): Promise<void> {
    if (!live.grace.has(playerId)) return; // Voltou enquanto este pedido esperava na fila.
    this.clearGrace(live, playerId);
    if (live.room.status === 'lobby') {
      await this.removeFromLobby(live, playerId);
      return;
    }
    live.substituted.add(playerId);
    this.announce(live);
  }

  private clearGrace(live: LiveRoom, playerId: PlayerId): void {
    clearTimeout(live.grace.get(playerId)?.timer);
    live.grace.delete(playerId);
  }

  /** Retira um jogador; se era o anfitrião passa a função ao seguinte, e apaga a sala se ficar vazia. */
  private async removeFromLobby(live: LiveRoom, playerId: PlayerId, change: Partial<Room> = {}): Promise<void> {
    const members = live.room.members.filter((m) => m.playerId !== playerId);
    if (members.length === 0) {
      await this.destroy(live, 'deleted');
      return;
    }
    const { hostPlayerId } = live.room;
    const heir = members.find((m) => live.online.has(m.playerId)) ?? members[0]!;
    await this.save(live, {
      ...live.room,
      ...change,
      members,
      hostPlayerId: hostPlayerId === playerId ? heir.playerId : hostPlayerId,
    });
    live.online.delete(playerId);
    this.clearGrace(live, playerId);
    this.announce(live);
  }

  // --- Envio ---------------------------------------------------------------------------------

  /** Envia o estado da sala a todos e reavalia a vez dos bots; liberta a memória se não houver ninguém. */
  private announce(live: LiveRoom): void {
    const { room } = live;
    const members = room.members.map((m): MemberView => ({
      playerId: m.playerId,
      nickname: m.nickname,
      color: m.color,
      ready: m.ready,
      bot: m.bot,
      presence: m.bot || live.online.has(m.playerId) ? 'online' : live.substituted.has(m.playerId) ? 'substituted' : 'reconnecting',
      reconnectDeadline: live.grace.get(m.playerId)?.deadline ?? null,
    }));
    const { id, code, mode, status, hostPlayerId, speed, paused } = room;
    for (const [me, connections] of live.online) {
      const view: RoomView = { id, code, mode, status, hostPlayerId, speed, paused, members, me };
      for (const connection of connections) this.options.outbox.roomState(connection, view);
    }
    this.scheduleBot(live);
    // No lobby mantém-se até expirar o prazo, para a sala vazia ser apagada.
    if (live.online.size === 0 && room.status !== 'lobby') this.unload(live);
  }

  private sendGame(live: LiveRoom, events: readonly GameEvent[]): void {
    for (const [playerId, connections] of live.online) {
      const update = gameUpdate(live.room, playerId, events);
      for (const connection of connections) this.options.outbox.gameState(connection, update);
    }
  }

  // --- Infraestrutura ------------------------------------------------------------------------

  private async save(live: LiveRoom, room: Room): Promise<void> {
    await this.options.store.save(room);
    live.room = room;
  }

  private async updateMember(live: LiveRoom, playerId: PlayerId, change: Partial<Member>): Promise<void> {
    const members = live.room.members.map((m) => (m.playerId === playerId ? { ...m, ...change } : m));
    await this.save(live, { ...live.room, members });
    this.announce(live);
  }

  private async destroy(live: LiveRoom, reason: RoomClosedReason): Promise<void> {
    await this.options.store.remove(live.room.id);
    for (const id of [...live.online.values()].flatMap((c) => [...c])) {
      this.seats.delete(id);
      this.options.outbox.roomClosed(id, live.room.id, reason);
    }
    this.unload(live);
  }

  private unload(live: LiveRoom): void {
    if (live.botTimer) clearTimeout(live.botTimer);
    live.botTimer = null;
    for (const { timer } of live.grace.values()) clearTimeout(timer);
    live.grace.clear();
    if (this.live.get(live.room.id) === live) this.live.delete(live.room.id);
  }

  private asMember<T>(connection: Connection, task: (live: LiveRoom, member: Member) => Promise<T>): Promise<T> {
    const seat = this.seats.get(connection.id);
    if (!seat) return Promise.reject(new RoomError('NOT_IN_ROOM', 'Não estás em nenhuma sala.'));
    return this.withRoom(seat.roomId, (live) => {
      const member = live.room.members.find((m) => m.playerId === seat.playerId);
      if (!member || !this.seats.has(connection.id)) throw new RoomError('NOT_IN_ROOM', 'Não estás em nenhuma sala.');
      return task(live, member);
    });
  }

  /** Carrega a sala, se preciso, e executa as tarefas dessa sala uma de cada vez. */
  private withRoom<T>(roomId: string, task: (live: LiveRoom) => Promise<T>): Promise<T> {
    return this.enqueue(roomId, async () => {
      let live = this.live.get(roomId);
      if (!live) {
        const room = await this.options.store.load(roomId);
        if (!room) throw notFound();
        live = { room, online: new Map(), grace: new Map(), substituted: new Set(), lastMessage: new Map(), botTimer: null };
        this.live.set(roomId, live);
      }
      try {
        return await task(live);
      } finally {
        if (live.online.size === 0 && live.grace.size === 0) this.unload(live);
      }
    });
  }

  /** Tarefa de um temporizador: só corre se a sala ainda for a mesma, e nunca rejeita. */
  private background(live: LiveRoom, task: () => Promise<void>): void {
    void this.enqueue(live.room.id, async () => {
      if (!this.closed && this.live.get(live.room.id) === live) await task();
    }).catch(this.options.onError);
  }

  private enqueue<T>(roomId: string, task: () => Promise<T>): Promise<T> {
    const result = (this.queues.get(roomId) ?? Promise.resolve()).then(task);
    const settled = result.then(
      () => {},
      () => {},
    );
    this.queues.set(roomId, settled);
    void settled.then(() => {
      if (this.queues.get(roomId) === settled) this.queues.delete(roomId);
    });
    return result;
  }

  /** Para os temporizadores e espera pelas gravações em curso. */
  async close(): Promise<void> {
    this.closed = true;
    for (const live of [...this.live.values()]) this.unload(live);
    await Promise.all(this.queues.values());
    for (const live of [...this.live.values()]) this.unload(live);
  }
}

function human(sessionId: string, nickname: string, color: PlayerColor): Member {
  return { playerId: randomUUID(), sessionId, nickname, color, ready: false, bot: null };
}

function toPlayers(members: readonly Member[]) {
  return members.map((m) => ({ id: m.playerId, color: m.color }));
}

function gameUpdate(room: Room, playerId: PlayerId, events: readonly GameEvent[]): GameUpdate {
  return { version: room.game!.version, view: viewFor(room.game!.state, playerId), events };
}

function sameName(a: string, b: string): boolean {
  return a.localeCompare(b, 'pt', { sensitivity: 'base' }) === 0;
}

function assertNameFree(room: Room, nickname: string): void {
  if (room.members.some((m) => sameName(m.nickname, nickname))) {
    throw new RoomError('NICKNAME_TAKEN', 'Já há alguém com esse apelido na sala.');
  }
}

function assertLobby(room: Room): void {
  if (room.status !== 'lobby') throw new RoomError('ALREADY_STARTED', 'A partida já começou.');
}

function assertHost(room: Room, member: Member): void {
  if (room.hostPlayerId !== member.playerId) throw new RoomError('HOST_ONLY', 'Só o anfitrião pode fazer isso.');
}

function staleState(): RoomError {
  return new RoomError('STALE_STATE', 'O tabuleiro mudou entretanto. Confirma a jogada.');
}

function notFound(): RoomError {
  return new RoomError('ROOM_NOT_FOUND', 'Sala não encontrada. Confirma o código.');
}
