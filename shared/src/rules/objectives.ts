import type { ContinentId } from '../map/queries.js';
import type { PlayerColor } from './constants.js';

export type Objective =
  | {
      id: string;
      kind: 'continents';
      continents: readonly ContinentId[];
      /** Continentes adicionais à escolha do jogador. */
      extraContinents: number;
      description: string;
    }
  | { id: string; kind: 'territories'; count: number; minArmies: number; description: string }
  | { id: string; kind: 'destroy'; color: PlayerColor; description: string };

export const TERRITORIES_24_OBJECTIVE = {
  id: 'territorios_24',
  kind: 'territories',
  count: 24,
  minArmies: 1,
  description: 'Conquistar 24 territórios à sua escolha.',
} as const satisfies Objective;

/** Os 14 objetivos secretos do WAR clássico. */
export const OBJECTIVES: readonly Objective[] = [
  { id: 'europa_oceania_mais_um', kind: 'continents', continents: ['europa', 'oceania'], extraContinents: 1, description: 'Conquistar na totalidade a Europa, a Oceania e mais um terceiro continente.' },
  { id: 'asia_america_do_sul', kind: 'continents', continents: ['asia', 'america_do_sul'], extraContinents: 0, description: 'Conquistar na totalidade a Ásia e a América do Sul.' },
  { id: 'europa_america_do_sul_mais_um', kind: 'continents', continents: ['europa', 'america_do_sul'], extraContinents: 1, description: 'Conquistar na totalidade a Europa, a América do Sul e mais um terceiro continente.' },
  { id: 'territorios_18', kind: 'territories', count: 18, minArmies: 2, description: 'Conquistar 18 territórios e ocupar cada um deles com pelo menos dois exércitos.' },
  { id: 'asia_africa', kind: 'continents', continents: ['asia', 'africa'], extraContinents: 0, description: 'Conquistar na totalidade a Ásia e a África.' },
  { id: 'america_do_norte_africa', kind: 'continents', continents: ['america_do_norte', 'africa'], extraContinents: 0, description: 'Conquistar na totalidade a América do Norte e a África.' },
  TERRITORIES_24_OBJECTIVE,
  { id: 'america_do_norte_oceania', kind: 'continents', continents: ['america_do_norte', 'oceania'], extraContinents: 0, description: 'Conquistar na totalidade a América do Norte e a Oceania.' },
  { id: 'destruir_azul', kind: 'destroy', color: 'azul', description: 'Destruir totalmente os exércitos azuis.' },
  { id: 'destruir_amarelo', kind: 'destroy', color: 'amarelo', description: 'Destruir totalmente os exércitos amarelos.' },
  { id: 'destruir_vermelho', kind: 'destroy', color: 'vermelho', description: 'Destruir totalmente os exércitos vermelhos.' },
  { id: 'destruir_preto', kind: 'destroy', color: 'preto', description: 'Destruir totalmente os exércitos pretos.' },
  { id: 'destruir_branco', kind: 'destroy', color: 'branco', description: 'Destruir totalmente os exércitos brancos.' },
  { id: 'destruir_verde', kind: 'destroy', color: 'verde', description: 'Destruir totalmente os exércitos verdes.' },
];
