import type { GameAction, GameEvent, Phase, PlayerId, Turn } from '@war/shared';
import { RuleViolation } from '../errors.js';
import { secureRandomInt, type RandomInt } from '../random.js';
import { isEliminated } from '../rules/board.js';
import { drawCard, hasValidSet, mustTradeAtTurnEnd, mustTradeAtTurnStart, tradeCards } from '../rules/cards.js';
import { attack, occupy } from '../rules/combat.js';
import { moveArmies } from '../rules/movement.js';
import { placeReinforcements } from '../rules/reinforcements.js';
import { checkVictory, startTurn, type GameState, type Step } from './state.js';

const PHASES: Record<GameAction['type'], readonly Phase[]> = {
  tradeCards: ['reforco', 'troca_final'],
  placeArmies: ['reforco', 'troca_final'],
  attack: ['ataque'],
  occupy: ['ataque'],
  endAttacks: ['ataque'],
  moveArmies: ['remanejamento'],
  endTurn: ['troca_final'],
};

const NO_REINFORCEMENTS = { free: 0, byContinent: {} };

function withTurn(state: GameState, turn: Partial<Turn>): GameState {
  return { ...state, turn: { ...state.turn, ...turn } };
}

/**
 * Único ponto de entrada para alterar uma partida. Não modifica `state`: devolve o estado
 * seguinte e os acontecimentos públicos, ou lança `RuleViolation` se a jogada for ilegal.
 * `playerId` tem de vir da sessão autenticada, nunca do conteúdo da mensagem.
 */
export function applyAction(
  state: GameState,
  playerId: PlayerId,
  action: GameAction,
  random: RandomInt = secureRandomInt,
): Step {
  const { turn, board } = state;
  if (state.victory) throw new RuleViolation('GAME_OVER', 'A partida já terminou.');
  if (turn.playerId !== playerId) throw new RuleViolation('NOT_YOUR_TURN', 'Não é a vez deste jogador.');
  if (!PHASES[action.type].includes(turn.phase)) {
    throw new RuleViolation('WRONG_PHASE', `A ação ${action.type} não é permitida na fase ${turn.phase}.`);
  }
  if (turn.pendingConquest && action.type !== 'occupy') {
    throw new RuleViolation('CONQUEST_PENDING', 'É preciso ocupar primeiro o território conquistado.');
  }
  const hand = state.hands.get(playerId)!;

  switch (action.type) {
    case 'tradeCards': {
      const trade = tradeCards(board, playerId, hand, action.cards, state.tradesMade);
      const { reinforcements } = turn;
      const next = withTurn(
        {
          ...state,
          board: trade.board,
          hands: new Map(state.hands).set(playerId, trade.hand),
          piles: { ...state.piles, discard: [...state.piles.discard, ...trade.discarded] },
          tradesMade: state.tradesMade + 1,
        },
        { reinforcements: { ...reinforcements, free: reinforcements.free + trade.armies } },
      );
      const { armies, bonusTerritories } = trade;
      return checkVictory({
        state: next,
        events: [{ type: 'cardsTraded', playerId, cards: action.cards, armies, bonusTerritories }],
      });
    }

    case 'placeArmies': {
      if (turn.phase === 'reforco' && mustTradeAtTurnStart(hand.length)) {
        throw new RuleViolation('MUST_TRADE', 'Com 5 cartas é obrigatório trocar antes de colocar exércitos.');
      }
      const next = withTurn(
        { ...state, board: placeReinforcements(board, playerId, turn.reinforcements, action.placements) },
        { reinforcements: NO_REINFORCEMENTS, phase: turn.phase === 'reforco' ? 'ataque' : turn.phase },
      );
      return checkVictory({
        state: next,
        events: [{ type: 'armiesPlaced', playerId, placements: action.placements }],
      });
    }

    case 'attack': {
      const { from, to, dice } = action;
      const { board: after, attackRolls, defenseRolls, losses, conquest } = attack(board, playerId, { from, to, dice }, random);
      return {
        state: withTurn({ ...state, board: after }, { pendingConquest: conquest }),
        events: [{ type: 'battle', playerId, from, to, attackRolls, defenseRolls, losses }],
      };
    }

    case 'occupy':
      return occupyConquest(state, action.armies);

    case 'endAttacks':
      return { state: withTurn(state, { phase: 'remanejamento' }), events: [] };

    case 'moveArmies': {
      const next = { ...state, board: moveArmies(board, playerId, action.moves) };
      const events: GameEvent[] = action.moves.length
        ? [{ type: 'armiesMoved', playerId, moves: action.moves }]
        : [];
      const moved = checkVictory({ state: next, events });
      if (moved.state.victory) return moved;

      const mayTradeInherited = turn.eliminatedSomeone && hasValidSet(hand);
      if (mayTradeInherited || mustTradeAtTurnEnd(hand.length, turn.earnedCard)) {
        return { ...moved, state: withTurn(moved.state, { phase: 'troca_final' }) };
      }
      return passTurn(moved, random);
    }

    case 'endTurn':
      if (turn.reinforcements.free > 0) {
        throw new RuleViolation('ARMIES_TO_PLACE', 'Faltam colocar os exércitos da troca.');
      }
      if (mustTradeAtTurnEnd(hand.length, turn.earnedCard)) {
        throw new RuleViolation('MUST_TRADE', 'Não se pode terminar a jogada com mais de 5 cartas.');
      }
      return passTurn({ state, events: [] }, random);
  }
}

function occupyConquest(state: GameState, armies: number): Step {
  const { turn } = state;
  const conquest = turn.pendingConquest;
  if (!conquest) throw new RuleViolation('NO_CONQUEST', 'Não há nenhum território por ocupar.');
  const { playerId } = turn;
  const { from, to, previousOwnerId } = conquest;

  const board = occupy(state.board, conquest, armies);
  let next = withTurn({ ...state, board }, { pendingConquest: null, earnedCard: true });
  const events: GameEvent[] = [{ type: 'territoryConquered', playerId, from, to, previousOwnerId, armies }];

  if (isEliminated(board, previousOwnerId)) {
    const taken = state.hands.get(previousOwnerId)!;
    next = withTurn(
      {
        ...next,
        eliminatedBy: new Map(state.eliminatedBy).set(previousOwnerId, playerId),
        hands: new Map(state.hands)
          .set(playerId, [...state.hands.get(playerId)!, ...taken])
          .set(previousOwnerId, []),
      },
      { eliminatedSomeone: true },
    );
    events.push({ type: 'playerEliminated', playerId: previousOwnerId, eliminatedBy: playerId, cardsTaken: taken.length });
  }
  return checkVictory({ state: next, events });
}

/** Entrega a carta conquistada e passa a vez ao próximo jogador ainda em jogo. */
function passTurn({ state, events }: Step, random: RandomInt): Step {
  const { playerId, round, earnedCard } = state.turn;
  let next = state;
  const all = [...events];
  if (earnedCard) {
    const { card, ...piles } = drawCard(state.piles, random);
    next = { ...state, piles, hands: new Map(state.hands).set(playerId, [...state.hands.get(playerId)!, card]) };
    all.push({ type: 'cardDrawn', playerId });
  }

  const { players, firstPlayerId, eliminatedBy } = state;
  const seat = (id: PlayerId) => players.findIndex((p) => p.id === id);
  // Lugar contado a partir de quem começou: ao dar a volta, começa outra rodada.
  const fromFirst = (id: PlayerId) => (seat(id) - seat(firstPlayerId) + players.length) % players.length;
  let index = seat(playerId);
  do index = (index + 1) % players.length;
  while (eliminatedBy.has(players[index]!.id));
  const nextId = players[index]!.id;

  const started = startTurn(next, nextId, fromFirst(nextId) <= fromFirst(playerId) ? round + 1 : round);
  return { state: started.state, events: [...all, ...started.events] };
}
