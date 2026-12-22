export interface DieResult {
  readonly value: number;
  /** Ganhou a comparação com o dado adversário; falso também para dados sem par. */
  readonly won: boolean;
}

/** Ordena os dados e compara-os aos pares, do maior para o menor. A defesa ganha os empates. */
export function compareDice(attackRolls: readonly number[], defenseRolls: readonly number[]): { attack: DieResult[]; defense: DieResult[] } {
  const attack = attackRolls.toSorted((a, b) => b - a);
  const defense = defenseRolls.toSorted((a, b) => b - a);
  return {
    attack: attack.map((value, i) => ({ value, won: i < defense.length && value > defense[i]! })),
    defense: defense.map((value, i) => ({ value, won: i < attack.length && value >= attack[i]! })),
  };
}
