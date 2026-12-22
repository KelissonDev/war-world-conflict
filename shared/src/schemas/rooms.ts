import { z } from 'zod';
import { sanitizeChat } from '../chat.js';
import { CHAT_MAX_LENGTH, DIFFICULTIES, PERSONALITIES, ROOM_CODE_LENGTH, SPEEDS, normalizeRoomCode, type Speed } from '../options.js';
import { DUEL_PLAYERS, MAX_PLAYERS, PLAYER_COLORS, type PlayerColor } from '../rules/constants.js';
import type { GameEvent, GameView } from '../rules/game-view.js';
import type { PlayerId } from '../rules/types.js';
import { gameActionSchema } from './commands.js';

const nickname = z
  .string()
  .trim()
  .regex(/^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._'-]*$/u, 'O apelido só pode ter letras, números, espaços e . _ \' -')
  .min(2)
  .max(20);
const color = z.enum(PLAYER_COLORS);
const botProfile = z.strictObject({ difficulty: z.enum(DIFFICULTIES), personality: z.enum(PERSONALITIES) });
export type BotProfile = z.infer<typeof botProfile>;
/** Gerado pelo cliente e repetido nos reenvios, para que nada seja executado duas vezes. */
const actionId = z.uuid();
const roomId = z.uuid();

export const roomSchemas = {
  create: z.strictObject({ actionId, nickname, color }),
  join: z.strictObject({
    code: z.string().max(40).transform(normalizeRoomCode).pipe(z.string().length(ROOM_CODE_LENGTH)),
    nickname,
    color: color.optional(),
  }),
  createSolo: z.strictObject({
    actionId,
    nickname,
    color,
    opponents: z.array(botProfile).min(DUEL_PLAYERS - 1).max(MAX_PLAYERS - 1),
    speed: z.enum(SPEEDS),
  }),
  resume: z.strictObject({ roomId }),
  profile: z.strictObject({ nickname, color }),
  ready: z.strictObject({ ready: z.boolean() }),
  kick: z.strictObject({ playerId: z.uuid() }),
  speed: z.strictObject({ speed: z.enum(SPEEDS) }),
  pause: z.strictObject({ paused: z.boolean() }),
  chat: z.strictObject({
    /** Gerado pelo cliente: uma mensagem reenviada não aparece duas vezes. */
    messageId: z.uuid(),
    // O limite largo antes de limpar evita processar textos enormes.
    text: z.string().max(CHAT_MAX_LENGTH * 4).transform(sanitizeChat).pipe(z.string().min(1, 'A mensagem está vazia.').max(CHAT_MAX_LENGTH)),
  }),
  action: z.strictObject({
    actionId,
    /** Versão que o jogador tinha à frente; evita agir sobre um tabuleiro desatualizado. */
    expectedVersion: z.int().nonnegative(),
    action: gameActionSchema,
  }),
};

export type RoomMode = 'multiplayer' | 'single';
export type RoomStatus = 'lobby' | 'playing' | 'finished';
/** `substituted`: ausente para lá do prazo, com um bot a jogar no seu lugar até voltar. */
export type Presence = 'online' | 'reconnecting' | 'substituted';

export interface MemberView {
  readonly playerId: PlayerId;
  readonly nickname: string;
  readonly color: PlayerColor;
  readonly ready: boolean;
  /** `null` para pessoas. */
  readonly bot: BotProfile | null;
  readonly presence: Presence;
  /** Fim do prazo de reconexão (epoch em ms). */
  readonly reconnectDeadline: number | null;
}

export interface RoomView {
  readonly id: string;
  /** `null` em Single Player. */
  readonly code: string | null;
  readonly mode: RoomMode;
  readonly status: RoomStatus;
  readonly hostPlayerId: PlayerId;
  readonly speed: Speed;
  readonly paused: boolean;
  readonly members: readonly MemberView[];
  readonly me: PlayerId;
}

export interface GameUpdate {
  readonly version: number;
  readonly view: GameView;
  /** Acontecimentos desde a versão anterior; vazio ao entrar ou retomar. */
  readonly events: readonly GameEvent[];
}

/** O autor vai por extenso porque pode já não estar na sala. */
export interface ChatMessage {
  readonly id: string;
  readonly playerId: PlayerId;
  readonly nickname: string;
  readonly color: PlayerColor;
  readonly text: string;
  /** Epoch em ms. */
  readonly sentAt: number;
}

/** Passado recente, enviado ao entrar ou voltar. Do mais antigo para o mais recente. */
export interface RoomHistory {
  readonly actions: readonly { readonly version: number; readonly events: readonly GameEvent[] }[];
  readonly chat: readonly ChatMessage[];
}

export interface SavedGame {
  readonly roomId: string;
  readonly mode: RoomMode;
  readonly status: RoomStatus;
  readonly round: number | null;
  readonly players: readonly { nickname: string; color: PlayerColor; isBot: boolean }[];
  /** Epoch em ms. */
  readonly updatedAt: number;
}

export type RoomClosedReason = 'kicked' | 'deleted';

export type Result<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } };
export type Ack<T> = (result: Result<T>) => void;
