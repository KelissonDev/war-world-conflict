import { DUEL_PLAYERS, OBJECTIVES, TERRITORIES_24_OBJECTIVE, type Board, type Objective, type Player, type PlayerId } from '@war/shared';
import { shuffle, type RandomInt } from '../random.js';
import { continentsOwnedBy, territoriesOwnedBy } from './board.js';
import { assertValidPlayers } from './setup.js';

/**
 * Retira do sorteio os objetivos de destruir cores que não estão na partida. No duelo ficam só os
 * de continentes: cada jogador começa com 21 territórios, e os restantes seriam quase imediatos.
 */
export function objectivesInPlay(players: readonly Player[]): Objective[] {
  if (players.length === DUEL_PLAYERS) return OBJECTIVES.filter((o) => o.kind === 'continents');
  const colors = new Set(players.map((p) => p.color));
  return OBJECTIVES.filter((o) => o.kind !== 'destroy' || colors.has(o.color));
}

export function dealObjectives(players: readonly Player[], random: RandomInt): Map<PlayerId, Objective> {
  assertValidPlayers(players);
  const deck = shuffle(objectivesInPlay(players), random);
  return new Map(players.map((p, i) => [p.id, deck[i]!]));
}

export interface ObjectiveContext {
  board: Board;
  players: readonly Player[];
  /** Jogador eliminado → quem o eliminou. */
  eliminatedBy: ReadonlyMap<PlayerId, PlayerId>;
}

/**
 * Um objetivo de destruição passa a "24 territórios" se o alvo for o próprio jogador
 * ou se tiver sido eliminado por outro.
 */
export function effectiveObjective(objective: Objective, playerId: PlayerId, context: ObjectiveContext): Objective {
  if (objective.kind !== 'destroy') return objective;
  const target = context.players.find((p) => p.color === objective.color);
  if (!target || target.id === playerId) return TERRITORIES_24_OBJECTIVE;
  const eliminator = context.eliminatedBy.get(target.id);
  return eliminator !== undefined && eliminator !== playerId ? TERRITORIES_24_OBJECTIVE : objective;
}

export function isObjectiveMet(objective: Objective, playerId: PlayerId, context: ObjectiveContext): boolean {
  const effective = effectiveObjective(objective, playerId, context);
  switch (effective.kind) {
    case 'continents': {
      const owned = continentsOwnedBy(context.board, playerId);
      return (
        effective.continents.every((c) => owned.includes(c)) &&
        owned.length >= effective.continents.length + effective.extraContinents
      );
    }
    case 'territories':
      return (
        territoriesOwnedBy(context.board, playerId).filter((id) => context.board[id].armyCount >= effective.minArmies)
          .length >= effective.count
      );
    case 'destroy': {
      const target = context.players.find((p) => p.color === effective.color);
      return target !== undefined && context.eliminatedBy.get(target.id) === playerId;
    }
  }
}
