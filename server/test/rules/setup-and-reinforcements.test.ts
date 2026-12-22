import { PLAYER_COLORS, TERRITORY_IDS, type Player } from '@war/shared';
import { describe, expect, it } from 'vitest';
import { calculateReinforcements, chooseDealer, dealTerritories, placeReinforcements, secureRandomInt, shuffle, territoriesOwnedBy } from '../../src/game-engine/index.js';
import { boardWith, continents, dice, owning, violation } from './helpers.js';

const table = (n: number): Player[] => PLAYER_COLORS.slice(0, n).map((color, i) => ({ id: `p${i}`, color }));

describe('preparação', () => {
  // 42 cartas a partir de p1: quem recebe a última e, portanto, quem começa.
  it.each([
    [2, 'p1', [21, 21]],
    [3, 'p1', [14, 14, 14]],
    [4, 'p3', [10, 11, 11, 10]],
    [5, 'p3', [8, 9, 9, 8, 8]],
    [6, 'p1', [7, 7, 7, 7, 7, 7]],
  ])('com %i jogadores começa %s', (n, first, counts) => {
    const players = table(n);
    const { board, firstPlayerId } = dealTerritories(players, 'p1', secureRandomInt);
    expect(firstPlayerId).toBe(first);
    expect(players.map((p) => territoriesOwnedBy(board, p.id).length)).toEqual(counts);
    expect(TERRITORY_IDS.every((id) => board[id].armyCount === 1)).toBe(true);
  });

  it('rejeita mesas inválidas', () => {
    expect(() => dealTerritories(table(1), 'p0', secureRandomInt)).toThrow(violation('INVALID_PLAYERS'));
    const sameColor = table(3).map((p) => ({ ...p, color: 'azul' as const }));
    expect(() => dealTerritories(sameColor, 'p0', secureRandomInt)).toThrow(violation('INVALID_PLAYERS'));
  });

  it('desempata o distribuidor só entre os empatados', () => {
    expect(chooseDealer(['a', 'b', 'c'], dice(6, 2, 6, 1, 4))).toBe('c');
  });

  it('baralha sem perder elementos nem alterar o original', () => {
    const original = [...TERRITORY_IDS];
    expect(shuffle(original, secureRandomInt).toSorted()).toEqual(original.toSorted());
    expect(original).toEqual([...TERRITORY_IDS]);
  });
});

describe('reforços', () => {
  const some = (n: number) => {
    // Alterna continentes para não completar nenhum.
    const picks = TERRITORY_IDS.filter((id) => !['brasil', 'mexico', 'islandia', 'argelia', 'aral', 'borneu'].includes(id));
    return boardWith(owning(picks.slice(0, n)));
  };
  it.each([[1, 3], [5, 3], [7, 3], [8, 4], [11, 5], [19, 9]])('%i territórios dão %i exércitos', (n, armies) => {
    expect(calculateReinforcements(some(n), 'a')).toEqual({ free: armies, byContinent: {} });
  });

  it('não dá nada a quem foi eliminado', () => {
    expect(calculateReinforcements(boardWith({}), 'a')).toEqual({ free: 0, byContinent: {} });
  });

  it('obriga a colocar o bónus dentro do continente', () => {
    const board = boardWith(owning([...continents('america_do_sul'), 'argelia']));
    const available = calculateReinforcements(board, 'a');
    expect(available).toEqual({ free: 3, byContinent: { america_do_sul: 2 } });

    const next = placeReinforcements(board, 'a', available, [
      { territory: 'argelia', armies: 3 },
      { territory: 'brasil', armies: 2 },
    ]);
    expect([next.argelia.armyCount, next.brasil.armyCount, board.brasil.armyCount]).toEqual([4, 3, 1]);

    const place = (...p: Parameters<typeof placeReinforcements>[3]) => () => placeReinforcements(board, 'a', available, p);
    expect(place({ territory: 'argelia', armies: 5 })).toThrow(violation('WRONG_PLACEMENT'));
    expect(place({ territory: 'brasil', armies: 4 })).toThrow(violation('WRONG_PLACEMENT'));
    expect(place({ territory: 'mexico', armies: 5 })).toThrow(violation('NOT_OWNER'));
    expect(place({ territory: 'brasil', armies: 6 }, { territory: 'brasil', armies: -1 })).toThrow(violation('INVALID_AMOUNT'));
  });

});
