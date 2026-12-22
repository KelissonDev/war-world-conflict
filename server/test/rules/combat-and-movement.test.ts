import { describe, expect, it } from 'vitest';
import { attack, compareDice, defenseDice, maxAttackDice, moveArmies, occupy } from '../../src/game-engine/index.js';
import { boardWith, dice, violation } from './helpers.js';

describe('dados', () => {
  // Os três primeiros casos são os exemplos do manual.
  it.each([
    [[5, 4, 1], [6, 3, 1], { attacker: 2, defender: 1 }],
    [[3, 2], [6], { attacker: 1, defender: 0 }],
    [[5, 3, 2], [4, 2, 1], { attacker: 0, defender: 3 }],
    [[1, 6, 3], [2, 5, 4], { attacker: 2, defender: 1 }],
    [[6], [6, 1, 1], { attacker: 1, defender: 0 }],
  ])('ataque %j contra defesa %j', (a, d, losses) => {
    expect(compareDice(a, d)).toEqual(losses);
  });

  it('limita os dados pelos exércitos', () => {
    expect([1, 2, 3, 4, 9].map(maxAttackDice)).toEqual([0, 1, 2, 3, 3]);
    expect([1, 2, 3, 9].map(defenseDice)).toEqual([1, 2, 3, 3]);
  });
});

describe('ataque', () => {
  it('desconta as baixas e mantém o dono se restar defesa', () => {
    const board = boardWith({ brasil: ['a', 4], argelia: ['b', 3] });
    const result = attack(board, 'a', { from: 'brasil', to: 'argelia', dice: 3 }, dice(5, 4, 1, 6, 3, 1));
    expect(result.board.brasil).toEqual({ ownerId: 'a', armyCount: 2 });
    expect(result.board.argelia).toEqual({ ownerId: 'b', armyCount: 2 });
    expect(result.conquest).toBeNull();
  });

  it('conquista e ocupa com 1 até ao número de atacantes', () => {
    const board = boardWith({ alasca: ['a', 6], vladivostok: ['b', 1] });
    const { board: after, conquest } = attack(board, 'a', { from: 'alasca', to: 'vladivostok', dice: 2 }, dice(6, 1, 2));
    expect(conquest).toEqual({ from: 'alasca', to: 'vladivostok', previousOwnerId: 'b', maxArmies: 2 });
    expect(() => occupy(after, conquest!, 3)).toThrow(violation('NOT_ENOUGH_ARMIES'));
    expect(() => occupy(after, conquest!, 0)).toThrow(violation('INVALID_AMOUNT'));

    const occupied = occupy(after, conquest!, 2);
    expect(occupied.vladivostok).toEqual({ ownerId: 'a', armyCount: 2 });
    expect(occupied.alasca.armyCount).toBe(4);
    expect(() => occupy(occupied, conquest!, 1)).toThrow(violation('NO_CONQUEST'));
  });

  it('rejeita ataques ilegais', () => {
    const board = boardWith({ brasil: ['a', 3], peru: ['a', 1] });
    const go = (from: 'brasil' | 'peru' | 'mexico', to: 'peru' | 'china' | 'argentina', n: number) => () =>
      attack(board, 'a', { from, to, dice: n }, dice());
    expect(go('mexico', 'china', 1)).toThrow(violation('NOT_OWNER'));
    expect(go('brasil', 'peru', 1)).toThrow(violation('OWN_TERRITORY'));
    expect(go('brasil', 'china', 1)).toThrow(violation('NOT_ADJACENT'));
    expect(go('brasil', 'argentina', 3)).toThrow(violation('NOT_ENOUGH_ARMIES'));
    expect(go('peru', 'argentina', 1)).toThrow(violation('NOT_ENOUGH_ARMIES'));
    expect(go('brasil', 'argentina', 0)).toThrow(violation('INVALID_AMOUNT'));
  });
});

describe('remanejamento', () => {
  const board = boardWith({ brasil: ['a', 4], venezuela: ['a', 2], mexico: ['a', 1] });

  it('permite vários deslocamentos entre territórios contíguos', () => {
    const next = moveArmies(board, 'a', [
      { from: 'brasil', to: 'venezuela', armies: 3 },
      { from: 'venezuela', to: 'mexico', armies: 1 },
    ]);
    expect([next.brasil.armyCount, next.venezuela.armyCount, next.mexico.armyCount]).toEqual([1, 4, 2]);
  });

  it('não deixa o mesmo exército mover-se duas vezes (exemplo do manual)', () => {
    expect(() =>
      moveArmies(board, 'a', [
        { from: 'brasil', to: 'venezuela', armies: 3 },
        { from: 'venezuela', to: 'mexico', armies: 2 },
      ]),
    ).toThrow(violation('NOT_ENOUGH_ARMIES'));
  });

  it('exige posse, contiguidade e um exército de ocupação', () => {
    const move = (from: 'brasil', to: 'venezuela' | 'mexico' | 'peru', armies: number) => () =>
      moveArmies(board, 'a', [{ from, to, armies }]);
    expect(move('brasil', 'peru', 1)).toThrow(violation('NOT_OWNER'));
    expect(move('brasil', 'mexico', 1)).toThrow(violation('NOT_ADJACENT'));
    expect(move('brasil', 'venezuela', 4)).toThrow(violation('NOT_ENOUGH_ARMIES'));
  });
});
