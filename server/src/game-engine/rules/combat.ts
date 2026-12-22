import { MAX_ATTACK_DICE, MAX_DEFENSE_DICE, areAdjacent, type AttackCommand, type Board, type PendingConquest, type PlayerId } from '@war/shared';
import { RuleViolation } from '../errors.js';
import { rollDice, type RandomInt } from '../random.js';
import { addArmies, assertOwner, assertPositiveInteger } from './board.js';

/** O exército de ocupação não ataca. */
export function maxAttackDice(armies: number): number {
  return Math.max(0, Math.min(MAX_ATTACK_DICE, armies - 1));
}

/** O exército de ocupação defende. */
export function defenseDice(armies: number): number {
  return Math.min(MAX_DEFENSE_DICE, armies);
}

export interface Losses {
  attacker: number;
  defender: number;
}

/** Compara os dados por ordem decrescente, par a par; o empate é da defesa. */
export function compareDice(attack: readonly number[], defense: readonly number[]): Losses {
  const a = attack.toSorted((x, y) => y - x);
  const d = defense.toSorted((x, y) => y - x);
  const pairs = Math.min(a.length, d.length);
  let defender = 0;
  for (let i = 0; i < pairs; i++) if (a[i]! > d[i]!) defender++;
  return { attacker: pairs - defender, defender };
}

export interface AttackResult {
  board: Board;
  attackRolls: number[];
  defenseRolls: number[];
  losses: Losses;
  conquest: PendingConquest | null;
}

export function attack(board: Board, playerId: PlayerId, command: AttackCommand, random: RandomInt): AttackResult {
  const { from, to, dice } = command;
  assertOwner(board, playerId, from);
  if (board[to].ownerId === playerId) throw new RuleViolation('OWN_TERRITORY', 'Não se ataca um território próprio.');
  if (!areAdjacent(from, to)) throw new RuleViolation('NOT_ADJACENT', `${from} e ${to} não têm fronteira.`);
  if (board[to].armyCount < 1) throw new RuleViolation('CONQUEST_PENDING', 'Há uma conquista por ocupar.');
  assertPositiveInteger(dice);
  if (dice > maxAttackDice(board[from].armyCount)) {
    throw new RuleViolation('NOT_ENOUGH_ARMIES', `${from} não pode atacar com ${dice} exércitos.`);
  }

  const attackRolls = rollDice(dice, random);
  const defenseRolls = rollDice(defenseDice(board[to].armyCount), random);
  const losses = compareDice(attackRolls, defenseRolls);
  const next = addArmies(addArmies(board, from, -losses.attacker), to, -losses.defender);
  return {
    board: next,
    attackRolls,
    defenseRolls,
    losses,
    conquest:
      next[to].armyCount === 0 ? { from, to, previousOwnerId: board[to].ownerId, maxArmies: dice } : null,
  };
}

/** Conclui a conquista, deslocando de 1 até ao número de exércitos do último ataque. */
export function occupy(board: Board, conquest: PendingConquest, armies: number): Board {
  const { from, to, maxArmies } = conquest;
  if (board[to].armyCount !== 0) throw new RuleViolation('NO_CONQUEST', `${to} não está por ocupar.`);
  assertPositiveInteger(armies);
  if (armies > maxArmies || armies >= board[from].armyCount) {
    throw new RuleViolation('NOT_ENOUGH_ARMIES', `Só podem avançar até ${maxArmies} exércitos.`);
  }
  return { ...addArmies(board, from, -armies), [to]: { ownerId: board[from].ownerId, armyCount: armies } };
}
