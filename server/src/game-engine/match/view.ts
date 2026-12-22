import type { GameView, PlayerId } from '@war/shared';
import { tradeValue } from '../rules/cards.js';
import { effectiveObjective } from '../rules/objectives.js';
import type { GameState } from './state.js';

/**
 * Projeção do estado para um destinatário. Cada campo é escolhido um a um, para que nada novo
 * em `GameState` chegue aos clientes por acidente. Quem não está na partida vê só o que é público.
 */
export function viewFor(state: GameState, viewerId: PlayerId | null): GameView {
  const objective = viewerId === null ? undefined : state.objectives.get(viewerId);
  return {
    board: state.board,
    players: state.players.map((p) => ({
      id: p.id,
      color: p.color,
      cardCount: state.hands.get(p.id)!.length,
      eliminatedBy: state.eliminatedBy.get(p.id) ?? null,
    })),
    turn: state.turn,
    nextTradeValue: tradeValue(state.tradesMade),
    deckCount: state.piles.deck.length,
    victory: state.victory,
    me:
      viewerId !== null && objective
        ? {
            playerId: viewerId,
            objective,
            effectiveObjective: effectiveObjective(objective, viewerId, state),
            hand: state.hands.get(viewerId)!,
          }
        : null,
  };
}
