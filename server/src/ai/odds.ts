import { MAX_ATTACK_DICE, MAX_DEFENSE_DICE } from '@war/shared';
import { compareDice } from '../game-engine/index.js';

/** `ROUND[a][d][k]`: probabilidade de a defesa perder k exércitos quando se lançam a contra d dados. */
const ROUND = Array.from({ length: MAX_ATTACK_DICE + 1 }, (_, a) =>
  Array.from({ length: MAX_DEFENSE_DICE + 1 }, (_, d) => (a && d ? roundOdds(a, d) : [])),
);

function roundOdds(a: number, d: number): number[] {
  const counts = Array.from({ length: Math.min(a, d) + 1 }, () => 0);
  const total = 6 ** (a + d);
  for (let n = 0; n < total; n++) {
    const faces = Array.from({ length: a + d }, (_, i) => Math.floor(n / 6 ** i) % 6);
    counts[compareDice(faces.slice(0, a), faces.slice(a)).defender]!++;
  }
  return counts.map((c) => c / total);
}

const MAX_TABLE = 40;
const table = new Map<number, number>();

function exact(attackers: number, defenders: number): number {
  if (defenders <= 0) return 1;
  if (attackers <= 0) return 0;
  const key = attackers * (MAX_TABLE + 1) + defenders;
  const known = table.get(key);
  if (known !== undefined) return known;
  const a = Math.min(MAX_ATTACK_DICE, attackers);
  const d = Math.min(MAX_DEFENSE_DICE, defenders);
  const pairs = Math.min(a, d);
  const p = ROUND[a]![d]!.reduce((sum, odds, lost) => sum + odds * exact(attackers - (pairs - lost), defenders - lost), 0);
  table.set(key, p);
  return p;
}

/**
 * Probabilidade de conquistar atacando até ao fim. `attackers` não conta o exército de ocupação.
 * Exata até 40 exércitos; acima disso reduz os dois lados na mesma proporção.
 */
export function conquestOdds(attackers: number, defenders: number): number {
  const ratio = Math.max(1, Math.max(attackers, defenders) / MAX_TABLE);
  return exact(Math.floor(attackers / ratio), Math.ceil(defenders / ratio));
}
