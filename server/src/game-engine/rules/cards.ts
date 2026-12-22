import { CARDS_PER_TRADE, MAX_CARDS_IN_HAND, OWNED_TERRITORY_CARD_BONUS, TRADE_INCREMENT, TRADE_VALUES, type Board, type Card, type CardId, type PlayerId, type TerritoryId } from '@war/shared';
import { RuleViolation } from '../errors.js';
import { shuffle, type RandomInt } from '../random.js';
import { addArmies } from './board.js';

/** Três símbolos iguais ou três diferentes; o coringa vale por qualquer símbolo. */
export function isValidSet(cards: readonly Card[]): boolean {
  if (cards.length !== CARDS_PER_TRADE || new Set(cards.map((c) => c.id)).size !== CARDS_PER_TRADE) return false;
  const symbols = cards.flatMap((c) => (c.kind === 'territory' ? [c.symbol] : []));
  const distinct = new Set(symbols).size;
  return distinct <= 1 || distinct === symbols.length;
}

/** Valor da próxima troca. A contagem é da partida inteira, não de cada jogador. */
export function tradeValue(tradesAlreadyMade: number): number {
  const last = TRADE_VALUES.length - 1;
  return TRADE_VALUES[tradesAlreadyMade] ?? TRADE_VALUES[last]! + (tradesAlreadyMade - last) * TRADE_INCREMENT;
}

/** Início da jogada: com 5 ou mais cartas a troca é obrigatória. */
export function mustTradeAtTurnStart(handSize: number): boolean {
  return handSize >= MAX_CARDS_IN_HAND;
}

/** Fim da jogada: ninguém guarda mais de 5 cartas, já a contar com a que vai receber. */
export function mustTradeAtTurnEnd(handSize: number, earnedCard: boolean): boolean {
  return handSize + (earnedCard ? 1 : 0) > MAX_CARDS_IN_HAND;
}

export interface TradeResult {
  hand: Card[];
  discarded: Card[];
  /** Exércitos a colocar livremente. */
  armies: number;
  /** Tabuleiro já com os +2 em cada território próprio que constava nas cartas. */
  board: Board;
  bonusTerritories: TerritoryId[];
}

export function tradeCards(
  board: Board,
  playerId: PlayerId,
  hand: readonly Card[],
  cardIds: readonly CardId[],
  tradesAlreadyMade: number,
): TradeResult {
  const chosen = hand.filter((c) => cardIds.includes(c.id));
  if (cardIds.length !== CARDS_PER_TRADE || !isValidSet(chosen)) {
    throw new RuleViolation('INVALID_CARD_SET', 'São precisas 3 cartas da mão com símbolos todos iguais ou todos diferentes.');
  }
  const bonusTerritories = chosen.flatMap((c) =>
    c.kind === 'territory' && board[c.id].ownerId === playerId ? [c.id] : [],
  );
  return {
    hand: hand.filter((c) => !chosen.includes(c)),
    discarded: chosen,
    armies: tradeValue(tradesAlreadyMade),
    board: bonusTerritories.reduce((b, id) => addArmies(b, id, OWNED_TERRITORY_CARD_BONUS), board),
    bonusTerritories,
  };
}

export interface CardPiles {
  deck: Card[];
  discard: Card[];
}

/** Tira a carta do topo; esgotado o monte, baralha as cartas trocadas e forma um novo. */
export function drawCard(piles: Readonly<CardPiles>, random: RandomInt): CardPiles & { card: Card } {
  const recycled = piles.deck.length === 0;
  const [card, ...deck] = recycled ? shuffle(piles.discard, random) : piles.deck;
  if (!card) throw new RuleViolation('NO_CARDS_LEFT', 'Não há cartas no monte nem trocadas.');
  return { card, deck, discard: recycled ? [] : [...piles.discard] };
}

export function hasValidSet(hand: readonly Card[]): boolean {
  return hand.some((a, i) => hand.some((b, j) => j > i && hand.some((c, k) => k > j && isValidSet([a, b, c]))));
}
