import type { Difficulty, Personality } from '@war/shared';

/**
 * O que cada dificuldade sabe fazer. Nenhuma recebe exércitos, dados ou informação extra.
 * Os valores foram calibrados com bots uns contra os outros: ver docs/ARCHITECTURE.md, "Bots".
 */
export interface Skill {
  /** Erro aleatório somado a cada avaliação. */
  readonly noise: number;
  /** Probabilidade de parar de atacar sem motivo, em cada decisão. */
  readonly distraction: number;
  readonly pursuesObjective: boolean;
  /** Calcula a probabilidade exata de cada ataque; senão compara apenas os exércitos. */
  readonly knowsOdds: boolean;
  readonly movesReserves: boolean;
  /** Protege continentes próprios e quebra os alheios. */
  readonly valuesContinents: boolean;
  /** Trava quem está perto de vencer e elimina jogadores fracos para ficar com as cartas. */
  readonly readsOpponents: boolean;
  /** Avalia campanhas de vários ataques e mantém a força principal onde rende mais. */
  readonly plansAhead: boolean;
}

export const SKILLS: Record<Difficulty, Skill> = {
  facil: { noise: 8, distraction: 0.3, pursuesObjective: false, knowsOdds: false, movesReserves: true, valuesContinents: false, readsOpponents: false, plansAhead: false },
  normal: { noise: 3, distraction: 0.22, pursuesObjective: true, knowsOdds: false, movesReserves: true, valuesContinents: false, readsOpponents: false, plansAhead: false },
  dificil: { noise: 1, distraction: 0.12, pursuesObjective: true, knowsOdds: true, movesReserves: true, valuesContinents: true, readsOpponents: false, plansAhead: false },
  muito_dificil: { noise: 0, distraction: 0, pursuesObjective: true, knowsOdds: true, movesReserves: true, valuesContinents: true, readsOpponents: true, plansAhead: true },
};

/** Preferências de estilo: mudam o que o bot valoriza, não a sua força. */
export interface Style {
  /** Probabilidade mínima de conquista para atacar. */
  readonly minOdds: number;
  readonly defense: number;
  readonly continents: number;
  readonly elimination: number;
}

export const STYLES: Record<Personality, Style> = {
  equilibrada: { minOdds: 0.6, defense: 1, continents: 1, elimination: 1 },
  agressiva: { minOdds: 0.5, defense: 0.5, continents: 0.8, elimination: 1.8 },
  defensiva: { minOdds: 0.7, defense: 1.8, continents: 1, elimination: 0.7 },
  expansionista: { minOdds: 0.58, defense: 0.8, continents: 1.8, elimination: 0.8 },
};
