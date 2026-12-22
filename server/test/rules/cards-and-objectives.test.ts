import { CARDS, OBJECTIVES, TERRITORY_IDS, type Card, type CardId, type PlayerId } from '@war/shared';
import { describe, expect, it } from 'vitest';
import { dealObjectives, drawCard, effectiveObjective, isObjectiveMet, isValidSet, mustTradeAtTurnEnd, mustTradeAtTurnStart, objectivesInPlay, secureRandomInt, tradeCards, tradeValue } from '../../src/game-engine/index.js';
import { PLAYERS, boardWith, continents, owning, violation } from './helpers.js';

const cards = (...ids: CardId[]): Card[] => ids.map((id) => CARDS.find((c) => c.id === id)!);
const bySymbol = (symbol: string) => CARDS.filter((c) => c.kind === 'territory' && c.symbol === symbol);
const [circles, squares, triangles] = [bySymbol('circulo'), bySymbol('quadrado'), bySymbol('triangulo')];
const jokers = cards('coringa_1', 'coringa_2');

describe('cartas', () => {
  it('aceita três iguais, três diferentes e coringas', () => {
    expect(isValidSet(circles.slice(0, 3))).toBe(true);
    expect(isValidSet([circles[0]!, squares[0]!, triangles[0]!])).toBe(true);
    expect(isValidSet([circles[0]!, circles[1]!, jokers[0]!])).toBe(true);
    expect(isValidSet([circles[0]!, squares[0]!, jokers[0]!])).toBe(true);
    expect(isValidSet([circles[0]!, ...jokers])).toBe(true);
    expect(isValidSet([circles[0]!, circles[1]!, squares[0]!])).toBe(false);
    expect(isValidSet(circles.slice(0, 2))).toBe(false);
    expect(isValidSet([circles[0]!, circles[0]!, circles[0]!])).toBe(false);
  });

  it('segue a progressão da partida', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8].map(tradeValue)).toEqual([4, 6, 8, 10, 12, 15, 20, 25, 30]);
  });

  it('troca, descarta e soma 2 em cada território próprio das cartas', () => {
    const hand = [circles[0]!, circles[1]!, circles[2]!, squares[0]!];
    const [own, foreign, alsoOwn] = circles.map((c) => c.id) as (typeof TERRITORY_IDS)[number][];
    const board = boardWith(owning([own!, alsoOwn!]));
    const result = tradeCards(board, 'a', hand, [own!, foreign!, alsoOwn!], 1);
    expect(result.armies).toBe(6);
    expect(result.hand).toEqual([squares[0]]);
    expect(result.discarded).toHaveLength(3);
    expect([own, foreign, alsoOwn].map((id) => result.board[id!].armyCount)).toEqual([3, 1, 3]);
  });

  it('rejeita cartas fora da mão, repetidas ou sem combinação', () => {
    const hand = [...circles.slice(0, 2), squares[0]!];
    const trade = (ids: CardId[]) => () => tradeCards(boardWith({}), 'a', hand, ids, 0);
    expect(trade(circles.slice(0, 3).map((c) => c.id))).toThrow(violation('INVALID_CARD_SET'));
    expect(trade(hand.map((c) => c.id))).toThrow(violation('INVALID_CARD_SET'));
    expect(trade([hand[0]!.id, hand[0]!.id, hand[1]!.id])).toThrow(violation('INVALID_CARD_SET'));
  });

  it('obriga à troca no limite da mão', () => {
    expect([4, 5].map(mustTradeAtTurnStart)).toEqual([false, true]);
    expect(mustTradeAtTurnEnd(5, false)).toBe(false);
    expect(mustTradeAtTurnEnd(5, true)).toBe(true);
  });

  it('refaz o monte com as cartas trocadas', () => {
    const drawn = drawCard({ deck: [], discard: circles.slice(0, 3) }, secureRandomInt);
    expect(drawn.deck).toHaveLength(2);
    expect(drawn.discard).toEqual([]);
    expect(circles.slice(0, 3)).toContain(drawn.card);
    expect(() => drawCard({ deck: [], discard: [] }, secureRandomInt)).toThrow(violation('NO_CARDS_LEFT'));
  });
});

describe('objetivos', () => {
  const objective = (id: string) => OBJECTIVES.find((o) => o.id === id)!;
  const context = (board = boardWith({}), eliminatedBy: [PlayerId, PlayerId][] = []) => ({
    board,
    players: PLAYERS,
    eliminatedBy: new Map(eliminatedBy),
  });

  it('exclui cores ausentes e não repete objetivos', () => {
    expect(objectivesInPlay(PLAYERS)).toHaveLength(11);
    const dealt = dealObjectives(PLAYERS, secureRandomInt);
    expect(new Set([...dealt.values()].map((o) => o.id)).size).toBe(3);
  });

  it('exige os continentes indicados e o terceiro à escolha', () => {
    const met = (id: string, ...owned: Parameters<typeof continents>) =>
      isObjectiveMet(objective(id), 'a', context(boardWith(owning(continents(...owned)))));
    expect(met('asia_africa', 'asia', 'africa')).toBe(true);
    expect(met('asia_africa', 'asia', 'europa')).toBe(false);
    expect(met('europa_oceania_mais_um', 'europa', 'oceania')).toBe(false);
    expect(met('europa_oceania_mais_um', 'europa', 'oceania', 'africa')).toBe(true);
    expect(met('europa_oceania_mais_um', 'europa', 'asia', 'africa')).toBe(false);
  });

  it('conta 24 territórios, ou 18 com dois exércitos cada', () => {
    const met = (id: string, n: number, armies: number) =>
      isObjectiveMet(objective(id), 'a', context(boardWith(owning(TERRITORY_IDS.slice(0, n), armies))));
    expect([met('territorios_24', 23, 5), met('territorios_24', 24, 1)]).toEqual([false, true]);
    expect([met('territorios_18', 17, 2), met('territorios_18', 18, 1), met('territorios_18', 18, 2)]).toEqual([false, false, true]);
  });

  it('só cumpre a destruição quem deu o golpe final', () => {
    const destroy = objective('destruir_vermelho');
    expect(isObjectiveMet(destroy, 'a', context())).toBe(false);
    expect(isObjectiveMet(destroy, 'a', context(undefined, [['b', 'a']]))).toBe(true);
    expect(isObjectiveMet(destroy, 'a', context(undefined, [['b', 'c']]))).toBe(false);
  });

  it('converte em 24 territórios se o alvo for o próprio ou já tiver caído às mãos de outro', () => {
    const effective = (id: string, ctx = context()) => effectiveObjective(objective(id), 'a', ctx).id;
    expect(effective('destruir_azul')).toBe('territorios_24');
    expect(effective('destruir_vermelho', context(undefined, [['b', 'c']]))).toBe('territorios_24');
    expect(effective('destruir_vermelho')).toBe('destruir_vermelho');
  });
});
