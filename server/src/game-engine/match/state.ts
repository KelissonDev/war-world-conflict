import { CARDS, type Board, type Card, type GameEvent, type Objective, type Player, type PlayerId, type Turn, type Victory } from '@war/shared';
import { secureRandomInt, shuffle, type RandomInt } from '../random.js';
import type { CardPiles } from '../rules/cards.js';
import { dealObjectives, isObjectiveMet } from '../rules/objectives.js';
import { calculateReinforcements } from '../rules/reinforcements.js';
import { chooseDealer, dealTerritories } from '../rules/setup.js';

/** Estado completo e secreto da partida. Para enviar a clientes, usar sempre `viewFor`. */
export interface GameState {
  /** Ordem da mesa, no sentido horário. */
  readonly players: readonly Player[];
  readonly firstPlayerId: PlayerId;
  readonly board: Board;
  readonly objectives: ReadonlyMap<PlayerId, Objective>;
  readonly hands: ReadonlyMap<PlayerId, readonly Card[]>;
  readonly piles: Readonly<CardPiles>;
  readonly tradesMade: number;
  /** Jogador eliminado → quem o eliminou. */
  readonly eliminatedBy: ReadonlyMap<PlayerId, PlayerId>;
  readonly turn: Turn;
  readonly victory: Victory | null;
}

export interface Step {
  readonly state: GameState;
  readonly events: readonly GameEvent[];
}

/** Prepara a partida: distribuidor, territórios, objetivos, baralho e primeira jogada. */
export function createGame(players: readonly Player[], random: RandomInt = secureRandomInt): Step {
  const dealerId = chooseDealer(players.map((p) => p.id), random);
  const { board, firstPlayerId } = dealTerritories(players, dealerId, random);
  const base = {
    players: players.map(({ id, color }) => ({ id, color })),
    firstPlayerId,
    board,
    objectives: dealObjectives(players, random),
    hands: new Map(players.map((p) => [p.id, []])),
    piles: { deck: shuffle(CARDS, random), discard: [] },
    tradesMade: 0,
    eliminatedBy: new Map(),
    victory: null,
  };
  return startTurn(base, firstPlayerId, 1);
}

export function startTurn(state: Omit<GameState, 'turn'>, playerId: PlayerId, round: number): Step {
  const next: GameState = {
    ...state,
    turn: {
      playerId,
      round,
      phase: 'reforco',
      reinforcements: calculateReinforcements(state.board, playerId),
      pendingConquest: null,
      earnedCard: false,
      eliminatedSomeone: false,
    },
  };
  // O objetivo pode ter ficado cumprido entre jogadas, por exemplo ao converter-se em 24 territórios.
  return checkVictory({ state: next, events: [{ type: 'turnStarted', playerId, round }] });
}

/** Termina a partida se o jogador da vez cumpriu o objetivo ou ficou sozinho. */
export function checkVictory(step: Step): Step {
  const { state, events } = step;
  const { playerId } = state.turn;
  const objective = state.objectives.get(playerId)!;
  const met = isObjectiveMet(objective, playerId, state);
  if (!met && state.eliminatedBy.size < state.players.length - 1) return step;
  const victory: Victory = { playerId, objective: met ? objective : null };
  return { state: { ...state, victory }, events: [...events, { type: 'gameWon', victory }] };
}
