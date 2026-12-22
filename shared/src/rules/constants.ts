/** Números do WAR clássico (Grow). Cada valor está justificado em docs/RULEBOOK.md. */
/** Mínimo do WAR clássico, exigido nas salas entre pessoas. */
export const MIN_PLAYERS = 3;
/** Só em Single Player: duelo, variante do projeto (D13 em docs/RULEBOOK.md). */
export const DUEL_PLAYERS = 2;
export const MAX_PLAYERS = 6;

export const PLAYER_COLORS = ['branco', 'preto', 'vermelho', 'azul', 'amarelo', 'verde'] as const;
export type PlayerColor = (typeof PLAYER_COLORS)[number];

export const MIN_REINFORCEMENTS = 3;
export const TERRITORIES_PER_REINFORCEMENT = 2;

export const MAX_ATTACK_DICE = 3;
/** No WAR a defesa lança até 3 dados (no Risk são 2). */
export const MAX_DEFENSE_DICE = 3;

export const CARDS_PER_TRADE = 3;
export const MAX_CARDS_IN_HAND = 5;
/** Valor das primeiras trocas da partida; depois soma-se TRADE_INCREMENT a cada troca. */
export const TRADE_VALUES = [4, 6, 8, 10, 12, 15] as const;
export const TRADE_INCREMENT = 5;
export const OWNED_TERRITORY_CARD_BONUS = 2;
