import { expect } from 'vitest';
import { TERRITORY_IDS, territoriesOf, type Board, type ContinentId, type Player, type TerritoryId } from '@war/shared';
import type { RandomInt } from '../../src/game-engine/index.js';

export const PLAYERS: Player[] = [
  { id: 'a', color: 'azul' },
  { id: 'b', color: 'vermelho' },
  { id: 'c', color: 'verde' },
];

/** Tabuleiro todo de `b` com 1 exército, exceto o que for indicado. */
export function boardWith(overrides: Partial<Record<TerritoryId, [owner: string, armies: number]>>): Board {
  return Object.fromEntries(
    TERRITORY_IDS.map((id) => {
      const [ownerId, armyCount] = overrides[id] ?? ['b', 1];
      return [id, { ownerId, armyCount }];
    }),
  ) as Board;
}

export function owning(ids: readonly TerritoryId[], armies = 1, owner = 'a') {
  return Object.fromEntries(ids.map((id) => [id, [owner, armies]])) as Partial<Record<TerritoryId, [string, number]>>;
}

export const continents = (...ids: ContinentId[]) => ids.flatMap(territoriesOf);

/** Faz sair, por ordem, as faces de dado indicadas. */
export function dice(...faces: number[]): RandomInt {
  const queue = [...faces];
  return () => {
    const face = queue.shift();
    if (face === undefined) throw new Error('Foram lançados mais dados do que o previsto.');
    return face - 1;
  };
}

export const violation = (code: string) => expect.objectContaining({ name: 'RuleViolation', code });

/** Gerador reprodutível (mulberry32), para que uma falha possa ser repetida pela semente. */
export function seeded(seed: number): RandomInt {
  return (max) => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 2 ** 32) * max);
  };
}
