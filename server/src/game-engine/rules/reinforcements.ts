import { CONTINENTS, MIN_REINFORCEMENTS, TERRITORIES, TERRITORIES_PER_REINFORCEMENT, type Board, type ContinentId, type Placement, type PlayerId, type Reinforcements } from '@war/shared';
import { RuleViolation } from '../errors.js';
import { addArmies, assertOwner, assertPositiveInteger, continentsOwnedBy, territoriesOwnedBy } from './board.js';

export function calculateReinforcements(board: Board, playerId: PlayerId): Reinforcements {
  const owned = territoriesOwnedBy(board, playerId).length;
  if (owned === 0) return { free: 0, byContinent: {} };
  return {
    free: Math.max(MIN_REINFORCEMENTS, Math.floor(owned / TERRITORIES_PER_REINFORCEMENT)),
    byContinent: Object.fromEntries(continentsOwnedBy(board, playerId).map((c) => [c, CONTINENTS[c].reinforcementBonus])),
  };
}

/**
 * Coloca todos os reforços de uma vez. Os exércitos de troca de cartas somam-se a `free`.
 * É obrigatório colocar tudo, e cada bónus continental fica no próprio continente.
 */
export function placeReinforcements(
  board: Board,
  playerId: PlayerId,
  available: Reinforcements,
  placements: readonly Placement[],
): Board {
  const placedIn = new Map<ContinentId, number>();
  let placed = 0;
  let next = board;
  for (const { territory, armies } of placements) {
    assertPositiveInteger(armies);
    assertOwner(board, playerId, territory);
    const continent = TERRITORIES[territory].continentId;
    placedIn.set(continent, (placedIn.get(continent) ?? 0) + armies);
    placed += armies;
    next = addArmies(next, territory, armies);
  }

  const bonuses = Object.entries(available.byContinent) as [ContinentId, number][];
  const total = bonuses.reduce((sum, [, bonus]) => sum + bonus, available.free);
  if (placed !== total) {
    throw new RuleViolation('WRONG_PLACEMENT', `É preciso colocar exatamente ${total} exércitos; foram colocados ${placed}.`);
  }
  for (const [continent, bonus] of bonuses) {
    if ((placedIn.get(continent) ?? 0) < bonus) {
      throw new RuleViolation('WRONG_PLACEMENT', `Os ${bonus} exércitos de ${CONTINENTS[continent].name} têm de ficar nesse continente.`);
    }
  }
  return next;
}
