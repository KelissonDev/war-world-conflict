import type { ContinentId, TerritoryId } from '../map/queries.js';
import type { Objective } from './objectives.js';
import type { Board, Card, CardId, Player, PlayerId } from './types.js';

/**
 * - `reforco`: trocar cartas e colocar exércitos
 * - `ataque`: atacar e ocupar territórios conquistados
 * - `remanejamento`: deslocar exércitos
 * - `troca_final`: só depois de eliminar alguém ou com cartas a mais
 */
export type Phase = 'reforco' | 'ataque' | 'remanejamento' | 'troca_final';

export interface Reinforcements {
  /** Colocáveis em qualquer território próprio. */
  readonly free: number;
  /** Só colocáveis dentro do respetivo continente. */
  readonly byContinent: Readonly<Partial<Record<ContinentId, number>>>;
}

/** Conquista por concluir: o destino está com 0 exércitos até ser ocupado. */
export interface PendingConquest {
  readonly from: TerritoryId;
  readonly to: TerritoryId;
  readonly previousOwnerId: PlayerId;
  /** Exércitos que participaram no último ataque. */
  readonly maxArmies: number;
}

export interface Turn {
  readonly playerId: PlayerId;
  readonly round: number;
  readonly phase: Phase;
  readonly reinforcements: Reinforcements;
  readonly pendingConquest: PendingConquest | null;
  /** Conquistou pelo menos um território: recebe uma carta no fim. */
  readonly earnedCard: boolean;
  /** Eliminou alguém nesta jogada: pode trocar as cartas herdadas no fim. */
  readonly eliminatedSomeone: boolean;
}

export interface Victory {
  readonly playerId: PlayerId;
  /** `null` se venceu por ser o último jogador em jogo. */
  readonly objective: Objective | null;
}

/** Acontecimentos públicos: nenhum contém objetivos por revelar nem cartas de mãos. */
export type GameEvent =
  | { type: 'turnStarted'; playerId: PlayerId; round: number }
  | { type: 'armiesPlaced'; playerId: PlayerId; placements: { territory: TerritoryId; armies: number }[] }
  | { type: 'cardsTraded'; playerId: PlayerId; cards: CardId[]; armies: number; bonusTerritories: TerritoryId[] }
  | { type: 'battle'; playerId: PlayerId; from: TerritoryId; to: TerritoryId; attackRolls: number[]; defenseRolls: number[]; losses: { attacker: number; defender: number } }
  | { type: 'territoryConquered'; playerId: PlayerId; from: TerritoryId; to: TerritoryId; previousOwnerId: PlayerId; armies: number }
  | { type: 'playerEliminated'; playerId: PlayerId; eliminatedBy: PlayerId; cardsTaken: number }
  | { type: 'armiesMoved'; playerId: PlayerId; moves: { from: TerritoryId; to: TerritoryId; armies: number }[] }
  | { type: 'cardDrawn'; playerId: PlayerId }
  | { type: 'gameWon'; victory: Victory };

export interface PublicPlayer extends Player {
  readonly cardCount: number;
  readonly eliminatedBy: PlayerId | null;
}

/** O que um cliente pode receber. O estado completo nunca sai do servidor. */
export interface GameView {
  readonly board: Board;
  readonly players: readonly PublicPlayer[];
  readonly turn: Turn;
  readonly nextTradeValue: number;
  readonly deckCount: number;
  readonly victory: Victory | null;
  /** Só do próprio destinatário; `null` para espectadores. */
  readonly me: {
    readonly playerId: PlayerId;
    readonly objective: Objective;
    /** Difere de `objective` quando um alvo a destruir foi convertido em 24 territórios. */
    readonly effectiveObjective: Objective;
    readonly hand: readonly Card[];
  } | null;
}
