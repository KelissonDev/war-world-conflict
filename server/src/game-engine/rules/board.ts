import { CONTINENT_IDS, TERRITORY_IDS, territoriesOf, type Board, type ContinentId, type PlayerId, type TerritoryId } from '@war/shared';
import { RuleViolation } from '../errors.js';

export function territoriesOwnedBy(board: Board, playerId: PlayerId): TerritoryId[] {
  return TERRITORY_IDS.filter((id) => board[id].ownerId === playerId);
}

export function continentsOwnedBy(board: Board, playerId: PlayerId): ContinentId[] {
  return CONTINENT_IDS.filter((c) => territoriesOf(c).every((id) => board[id].ownerId === playerId));
}

export function isEliminated(board: Board, playerId: PlayerId): boolean {
  return territoriesOwnedBy(board, playerId).length === 0;
}

export function assertOwner(board: Board, playerId: PlayerId, territory: TerritoryId): void {
  if (board[territory].ownerId !== playerId) {
    throw new RuleViolation('NOT_OWNER', `O território ${territory} não pertence ao jogador.`);
  }
}

export function assertPositiveInteger(value: number): void {
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new RuleViolation('INVALID_AMOUNT', 'A quantidade de exércitos tem de ser um inteiro positivo.');
  }
}

export function addArmies(board: Board, territory: TerritoryId, delta: number): Board {
  const current = board[territory];
  return { ...board, [territory]: { ...current, armyCount: current.armyCount + delta } };
}
