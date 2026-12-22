import type { BotProfile, PlayerColor, PlayerId, RoomMode, RoomStatus, Speed } from '@war/shared';
import type { GameState } from '../game-engine/index.js';

export interface Member {
  readonly playerId: PlayerId;
  /** `null` para bots. Identifica o browser; nunca é enviado a clientes. */
  readonly sessionId: string | null;
  readonly nickname: string;
  readonly color: PlayerColor;
  readonly ready: boolean;
  readonly bot: BotProfile | null;
}

/** Tudo o que se guarda de uma sala. Imutável: cada alteração cria uma nova. */
export interface Room {
  readonly id: string;
  readonly code: string | null;
  readonly creationKey: string;
  readonly mode: RoomMode;
  readonly status: RoomStatus;
  readonly hostPlayerId: PlayerId;
  readonly speed: Speed;
  readonly paused: boolean;
  readonly kickedSessions: readonly string[];
  /** Pela ordem da mesa. */
  readonly members: readonly Member[];
  readonly game: { readonly version: number; readonly state: GameState } | null;
}

/** Pedido recusado. `code` é estável para o cliente; `message` é para mostrar. */
export class RoomError extends Error {
  override readonly name = 'RoomError';

  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
