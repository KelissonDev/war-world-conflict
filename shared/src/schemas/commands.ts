import { z } from 'zod';
import { TERRITORY_IDS } from '../map/queries.js';
import { CARDS_PER_TRADE, MAX_ATTACK_DICE } from '../rules/constants.js';

/**
 * Forma das intenções do jogador. Validam apenas a estrutura; a legalidade é decidida pelo
 * motor de regras no servidor, e a identidade do jogador vem da sessão, nunca da mensagem.
 */
const territoryId = z.enum(TERRITORY_IDS);
const armies = z.int().positive();

export const placementSchema = z.strictObject({ territory: territoryId, armies });
export const placementsSchema = z.array(placementSchema).min(1);

export const attackSchema = z.strictObject({
  from: territoryId,
  to: territoryId,
  dice: z.int().min(1).max(MAX_ATTACK_DICE),
});

export const moveSchema = z.strictObject({ from: territoryId, to: territoryId, armies });
export const movesSchema = z.array(moveSchema);

export const cardTradeSchema = z
  .array(z.enum([...TERRITORY_IDS, 'coringa_1', 'coringa_2'] as const))
  .length(CARDS_PER_TRADE);

export type Placement = z.infer<typeof placementSchema>;
export type AttackCommand = z.infer<typeof attackSchema>;
export type Move = z.infer<typeof moveSchema>;
export type CardTrade = z.infer<typeof cardTradeSchema>;

/** Ações de uma partida. Os dados são sempre lançados no servidor, por isso não há campo para eles. */
export const gameActionSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('tradeCards'), cards: cardTradeSchema }),
  z.strictObject({ type: z.literal('placeArmies'), placements: placementsSchema }),
  z.strictObject({ type: z.literal('attack'), ...attackSchema.shape }),
  z.strictObject({ type: z.literal('occupy'), armies }),
  z.strictObject({ type: z.literal('endAttacks') }),
  /** Lista vazia: não deslocar nada. Conclui o remanejamento. */
  z.strictObject({ type: z.literal('moveArmies'), moves: movesSchema }),
  /** Só na fase `troca_final`; nas restantes jogadas a vez passa sozinha. */
  z.strictObject({ type: z.literal('endTurn') }),
]);
export type GameAction = z.infer<typeof gameActionSchema>;
