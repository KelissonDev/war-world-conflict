import { TERRITORY_IDS, type TerritoryId } from '../map/queries.js';
import type { PlayerColor } from './constants.js';

export type PlayerId = string;

export interface Player {
  readonly id: PlayerId;
  readonly color: PlayerColor;
}

export interface TerritoryState {
  /** `null` enquanto não houver partida. */
  readonly ownerId: PlayerId | null;
  readonly armyCount: number;
}
export type MapState = Readonly<Record<TerritoryId, TerritoryState>>;

/** Tabuleiro de uma partida: todos os territórios têm dono. */
export type Board = Readonly<Record<TerritoryId, TerritoryState & { readonly ownerId: PlayerId }>>;

/** Mapa antes da distribuição: sem donos nem exércitos. */
export const EMPTY_MAP_STATE: MapState = Object.fromEntries(
  TERRITORY_IDS.map((id) => [id, { ownerId: null, armyCount: 0 }]),
) as Record<TerritoryId, TerritoryState>;

export const CARD_SYMBOLS = ['circulo', 'quadrado', 'triangulo'] as const;
export type CardSymbol = (typeof CARD_SYMBOLS)[number];

export type Card =
  | { readonly id: TerritoryId; readonly kind: 'territory'; readonly symbol: CardSymbol }
  | { readonly id: JokerId; readonly kind: 'joker' };
export type JokerId = 'coringa_1' | 'coringa_2';
export type CardId = TerritoryId | JokerId;

/**
 * 42 cartas de território + 2 coringas. A distribuição dos símbolos (14 de cada, alternados
 * pela ordem de TERRITORY_IDS) é decisão do projeto: ver D8 em docs/RULEBOOK.md.
 */
export const CARDS: readonly Card[] = [
  ...TERRITORY_IDS.map((id, i): Card => ({ id, kind: 'territory', symbol: CARD_SYMBOLS[i % 3]! })),
  { id: 'coringa_1', kind: 'joker' },
  { id: 'coringa_2', kind: 'joker' },
];
