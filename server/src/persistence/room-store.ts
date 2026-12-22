import type { BotProfile, ChatMessage, GameAction, GameEvent, PlayerColor, PlayerId, RoomHistory, RoomMode, SavedGame, Speed } from '@war/shared';
import { deserializeGame, serializeGame, type GameState, type SerializedGame } from '../game-engine/index.js';
import { Prisma, type PrismaClient } from '../generated/prisma/client.js';
import type { Room } from '../rooms/room.js';

const MODE = { multiplayer: 'MULTIPLAYER', single: 'SINGLE' } as const;
const STATUS = { lobby: 'LOBBY', playing: 'PLAYING', finished: 'FINISHED' } as const;
const MAX_SAVES = 50;
const HISTORY_ACTIONS = 200;
const HISTORY_MESSAGES = 100;

/** Outro processo alterou a partida: a cópia em memória deixou de ser fiável. */
export class VersionConflict extends Error {
  override readonly name = 'VersionConflict';
}

export interface CommittedAction {
  readonly roomId: string;
  readonly expectedVersion: number;
  readonly state: GameState;
  readonly playerId: PlayerId;
  readonly actionId: string;
  readonly action: GameAction;
  readonly events: readonly GameEvent[];
}

function json(value: unknown): Prisma.InputJsonValue {
  return value as Prisma.InputJsonValue;
}

function memberRows(room: Room) {
  return room.members.map((m, seat) => ({
    playerId: m.playerId,
    kind: m.bot ? ('BOT' as const) : ('HUMAN' as const),
    sessionId: m.sessionId,
    seat,
    nickname: m.nickname,
    color: m.color,
    ready: m.ready,
    difficulty: m.bot?.difficulty ?? null,
    personality: m.bot?.personality ?? null,
  }));
}

function roomRow(room: Room) {
  return {
    status: STATUS[room.status],
    hostPlayerId: room.hostPlayerId,
    speed: room.speed,
    paused: room.paused,
    kickedSessions: [...room.kickedSessions],
  };
}

export class RoomStore {
  constructor(private readonly prisma: PrismaClient) {}

  async ping(): Promise<void> {
    await this.prisma.$queryRaw`SELECT 1`;
  }

  /** Devolve `false` se o código ou a chave de criação já existirem. */
  async create(room: Room): Promise<boolean> {
    try {
      await this.prisma.room.create({
        data: {
          id: room.id,
          code: room.code,
          creationKey: room.creationKey,
          mode: MODE[room.mode],
          ...roomRow(room),
          members: { create: memberRows(room) },
          ...(room.game && {
            game: { create: { version: room.game.version, state: json(serializeGame(room.game.state)) } },
          }),
        },
      });
      return true;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return false;
      throw error;
    }
  }

  /** Grava a sala e os membros; cria a partida se acabou de começar. O tabuleiro só muda por `commit`. */
  async save(room: Room): Promise<void> {
    const { game } = room;
    await this.prisma.$transaction(async (tx) => {
      await tx.room.update({ where: { id: room.id }, data: roomRow(room) });
      await tx.roomMember.deleteMany({ where: { roomId: room.id } });
      await tx.roomMember.createMany({ data: memberRows(room).map((m) => ({ ...m, roomId: room.id })) });
      if (game?.version === 0) {
        const state = json(serializeGame(game.state));
        await tx.game.upsert({ where: { roomId: room.id }, create: { roomId: room.id, version: 0, state }, update: {} });
      }
    });
  }

  /** Grava, numa só transação, o novo estado e a ação que o produziu. */
  async commit({ roomId, expectedVersion, state, playerId, actionId, action, events }: CommittedAction): Promise<void> {
    const version = expectedVersion + 1;
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.game.updateMany({
        where: { roomId, version: expectedVersion },
        data: { version, state: json(serializeGame(state)) },
      });
      if (count !== 1) throw new VersionConflict(`A partida ${roomId} já não está na versão ${expectedVersion}.`);
      await tx.gameAction.create({ data: { roomId, version, playerId, actionId, action: json(action), events: json(events) } });
      await tx.room.update({
        where: { id: roomId },
        data: { updatedAt: new Date(), ...(state.victory && { status: 'FINISHED' as const }) },
      });
    });
  }

  async hasAction(roomId: string, playerId: PlayerId, actionId: string): Promise<boolean> {
    return (await this.prisma.gameAction.count({ where: { roomId, playerId, actionId } })) > 0;
  }

  /** Devolve `false` se a mensagem já estava gravada. */
  async addMessage(roomId: string, { sentAt, ...message }: ChatMessage): Promise<boolean> {
    const { count } = await this.prisma.chatMessage.createMany({
      data: [{ ...message, roomId, createdAt: new Date(sentAt) }],
      skipDuplicates: true,
    });
    return count === 1;
  }

  async history(roomId: string): Promise<RoomHistory> {
    const actions = await this.prisma.gameAction.findMany({
      where: { roomId },
      orderBy: { version: 'desc' },
      take: HISTORY_ACTIONS,
      select: { version: true, events: true },
    });
    const chat = await this.prisma.chatMessage.findMany({ where: { roomId }, orderBy: { createdAt: 'desc' }, take: HISTORY_MESSAGES });
    return {
      actions: actions.reverse().map(({ version, events }) => ({ version, events: events as unknown as GameEvent[] })),
      chat: chat.reverse().map(({ id, playerId, nickname, color, text, createdAt }) => ({
        id,
        playerId,
        nickname,
        color: color as PlayerColor,
        text,
        sentAt: createdAt.getTime(),
      })),
    };
  }

  async load(id: string): Promise<Room | null> {
    const row = await this.prisma.room.findUnique({
      where: { id },
      include: { members: { orderBy: { seat: 'asc' } }, game: true },
    });
    if (!row) return null;
    return {
      id: row.id,
      code: row.code,
      creationKey: row.creationKey,
      mode: row.mode.toLowerCase() as RoomMode,
      status: row.status.toLowerCase() as Room['status'],
      hostPlayerId: row.hostPlayerId,
      speed: row.speed as Speed,
      paused: row.paused,
      kickedSessions: row.kickedSessions,
      members: row.members.map((m) => ({
        playerId: m.playerId,
        sessionId: m.sessionId,
        nickname: m.nickname,
        color: m.color as PlayerColor,
        ready: m.ready,
        bot: m.kind === 'BOT' ? ({ difficulty: m.difficulty, personality: m.personality } as BotProfile) : null,
      })),
      game: row.game && {
        version: row.game.version,
        state: deserializeGame(row.game.state as unknown as SerializedGame),
      },
    };
  }

  async findIdByCode(code: string): Promise<string | null> {
    return (await this.prisma.room.findUnique({ where: { code }, select: { id: true } }))?.id ?? null;
  }

  async findIdByCreationKey(creationKey: string): Promise<string | null> {
    return (await this.prisma.room.findUnique({ where: { creationKey }, select: { id: true } }))?.id ?? null;
  }

  /** Salas e partidas por acabar de uma sessão, da mais recente para a mais antiga. */
  async listSaves(sessionId: string): Promise<SavedGame[]> {
    const rows = await this.prisma.room.findMany({
      where: { status: { not: 'FINISHED' }, members: { some: { sessionId } } },
      include: { members: { orderBy: { seat: 'asc' } }, game: { select: { state: true } } },
      orderBy: { updatedAt: 'desc' },
      take: MAX_SAVES,
    });
    return rows.map((row) => ({
      roomId: row.id,
      mode: row.mode.toLowerCase() as RoomMode,
      status: row.status.toLowerCase() as SavedGame['status'],
      round: row.game ? (row.game.state as unknown as SerializedGame).turn.round : null,
      players: row.members.map((m) => ({ nickname: m.nickname, color: m.color as PlayerColor, isBot: m.kind === 'BOT' })),
      updatedAt: row.updatedAt.getTime(),
    }));
  }

  async remove(id: string): Promise<void> {
    await this.prisma.room.deleteMany({ where: { id } });
  }

  /** Lobbies que ficaram para trás, por exemplo por o servidor ter sido encerrado. */
  async removeStaleLobbies(before: Date): Promise<number> {
    return (await this.prisma.room.deleteMany({ where: { status: 'LOBBY', updatedAt: { lt: before } } })).count;
  }
}
