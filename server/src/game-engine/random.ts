import { randomInt } from 'node:crypto';

/** Devolve um inteiro uniforme em [0, maxExclusive). Injetado para as regras serem testáveis. */
export type RandomInt = (maxExclusive: number) => number;

export const secureRandomInt: RandomInt = (maxExclusive) => randomInt(maxExclusive);

export function rollDice(count: number, random: RandomInt): number[] {
  return Array.from({ length: count }, () => random(6) + 1);
}

/** Fisher–Yates, sem alterar a lista original. */
export function shuffle<T>(items: readonly T[], random: RandomInt): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = random(i + 1);
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}
