import { areAdjacent, type Board, type Move, type PlayerId, type TerritoryId } from '@war/shared';
import { RuleViolation } from '../errors.js';
import { addArmies, assertOwner, assertPositiveInteger } from './board.js';

/**
 * Remanejamento do fim da jogada: todos os deslocamentos são avaliados sobre a posição inicial.
 * Como só contam os exércitos que já lá estavam, nenhum exército se desloca duas vezes,
 * e fica sempre pelo menos um dos originais em cada território.
 */
export function moveArmies(board: Board, playerId: PlayerId, moves: readonly Move[]): Board {
  const leaving = new Map<TerritoryId, number>();
  let next = board;
  for (const { from, to, armies } of moves) {
    assertPositiveInteger(armies);
    assertOwner(board, playerId, from);
    assertOwner(board, playerId, to);
    if (!areAdjacent(from, to)) throw new RuleViolation('NOT_ADJACENT', `${from} e ${to} não são contíguos.`);
    const total = (leaving.get(from) ?? 0) + armies;
    if (total >= board[from].armyCount) {
      throw new RuleViolation('NOT_ENOUGH_ARMIES', `Tem de ficar pelo menos um exército em ${from}.`);
    }
    leaving.set(from, total);
    next = addArmies(addArmies(next, from, -armies), to, armies);
  }
  return next;
}
