import { CARDS, OBJECTIVES, PLAYER_COLORS, TERRITORY_IDS, areAdjacent, type Board, type Card, type CardId, type GameAction, type Objective, type PlayerId, type Turn } from '@war/shared';
import { describe, expect, it } from 'vitest';
import { applyAction, createGame, viewFor, type GameState } from '../src/game-engine/index.js';
import { PLAYERS, boardWith, continents, dice, owning, violation } from './rules/helpers.js';

const objective = (id: string): Objective => OBJECTIVES.find((o) => o.id === id)!;
const cards = (...ids: CardId[]): Card[] => ids.map((id) => CARDS.find((c) => c.id === id)!);
const CIRCLES = CARDS.filter((c) => c.kind === 'territory' && c.symbol === 'circulo');

interface Setup {
  board: Board;
  turn?: Partial<Turn>;
  hands?: Partial<Record<PlayerId, Card[]>>;
  objectives?: Partial<Record<PlayerId, Objective>>;
  eliminatedBy?: [PlayerId, PlayerId][];
  tradesMade?: number;
}

/** Partida a meio, na vez de `a`. Por omissão ninguém está perto de vencer. */
function game({ board, turn, hands = {}, objectives = {}, eliminatedBy = [], tradesMade = 0 }: Setup): GameState {
  const inHands = new Set(Object.values(hands).flatMap((h) => h!.map((c) => c.id)));
  return {
    players: PLAYERS,
    firstPlayerId: 'a',
    board,
    objectives: new Map(PLAYERS.map((p) => [p.id, objectives[p.id] ?? objective('asia_africa')])),
    hands: new Map(PLAYERS.map((p) => [p.id, hands[p.id] ?? []])),
    piles: { deck: CARDS.filter((c) => !inHands.has(c.id)), discard: [] },
    tradesMade,
    eliminatedBy: new Map(eliminatedBy),
    victory: null,
    turn: {
      playerId: 'a',
      round: 1,
      phase: 'ataque',
      reinforcements: { free: 0, byContinent: {} },
      pendingConquest: null,
      earnedCard: false,
      eliminatedSomeone: false,
      ...turn,
    },
  };
}
const run = (state: GameState, ...actions: GameAction[]) =>
  actions.reduce((s, action) => applyAction(s, 'a', action).state, state);
const attempt = (state: GameState, action: GameAction, player = 'a') => () => applyAction(state, player, action);

const someBoard = boardWith({ brasil: ['a', 5], peru: ['a', 2], japao: ['c', 1] });
const NO_MOVES: GameAction = { type: 'moveArmies', moves: [] };

describe('preparação da partida', () => {
  it.each([3, 4, 5, 6])('distribui com justiça entre %i jogadores', (n) => {
    const players = PLAYER_COLORS.slice(0, n).map((color, i) => ({ id: `p${i}`, color }));
    const { state } = createGame(players);
    const counts = players.map((p) => TERRITORY_IDS.filter((id) => state.board[id].ownerId === p.id).length);
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
    expect(new Set([...state.objectives.values()].map((o) => o.id)).size).toBe(n);
    expect(state.piles.deck).toHaveLength(44);
    expect(state.turn).toMatchObject({ playerId: state.firstPlayerId, round: 1, phase: 'reforco' });
  });

  it('não favorece ninguém: cada território calha a todos com igual frequência', () => {
    const games = 1500;
    const brasil = new Map<PlayerId, number>();
    for (let i = 0; i < games; i++) {
      const owner = createGame(PLAYERS).state.board.brasil.ownerId;
      brasil.set(owner, (brasil.get(owner) ?? 0) + 1);
    }
    // Esperado 500 ± 18; a margem de 110 são seis desvios-padrão.
    for (const p of PLAYERS) expect(Math.abs(brasil.get(p.id)! - games / 3)).toBeLessThan(110);
  });
});

describe('fases do turno', () => {
  it('percorre reforço, ataque, remanejamento e passa a vez', () => {
    let state = game({ board: someBoard, turn: { phase: 'reforco', reinforcements: { free: 3, byContinent: {} } } });
    state = run(state, { type: 'placeArmies', placements: [{ territory: 'brasil', armies: 3 }] });
    expect([state.turn.phase, state.board.brasil.armyCount]).toEqual(['ataque', 8]);
    state = run(state, { type: 'endAttacks' });
    expect(state.turn.phase).toBe('remanejamento');
    state = run(state, { type: 'moveArmies', moves: [{ from: 'brasil', to: 'peru', armies: 4 }] });
    expect(state.turn).toMatchObject({ playerId: 'b', phase: 'reforco', round: 1, reinforcements: { free: 19 } });
    expect(state.hands.get('a')).toEqual([]);
  });

  it('rejeita ações fora da vez, fora da fase ou depois do fim', () => {
    const state = game({ board: someBoard });
    const attack: GameAction = { type: 'attack', from: 'brasil', to: 'argentina', dice: 3 };
    expect(attempt(state, attack, 'b')).toThrow(violation('NOT_YOUR_TURN'));
    expect(attempt(state, attack, 'intruso')).toThrow(violation('NOT_YOUR_TURN'));
    expect(attempt(state, NO_MOVES)).toThrow(violation('WRONG_PHASE'));
    expect(attempt(state, { type: 'placeArmies', placements: [{ territory: 'brasil', armies: 1 }] })).toThrow(violation('WRONG_PHASE'));
    expect(attempt(game({ board: someBoard, turn: { phase: 'reforco' } }), attack)).toThrow(violation('WRONG_PHASE'));
    expect(attempt({ ...state, victory: { playerId: 'b', objective: null } }, attack)).toThrow(violation('GAME_OVER'));
  });

  it('salta eliminados e conta a rodada ao dar a volta', () => {
    const board = boardWith(owning(['brasil'], 3));
    const state = game({
      board,
      eliminatedBy: [['c', 'b']],
      objectives: { b: objective('destruir_azul') },
      turn: { phase: 'remanejamento' },
    });
    const next = applyAction(state, 'a', NO_MOVES).state;
    expect(next.turn).toMatchObject({ playerId: 'b', round: 1 });
    const back = applyAction({ ...next, turn: { ...next.turn, phase: 'remanejamento' } }, 'b', NO_MOVES).state;
    expect(back.turn).toMatchObject({ playerId: 'a', round: 2 });
  });
});

describe('ataques', () => {
  const state = game({ board: someBoard });
  it.each<[string, Extract<GameAction, { type: 'attack' }>, string]>([
    ['território sem fronteira', { type: 'attack', from: 'brasil', to: 'china', dice: 1 }, 'NOT_ADJACENT'],
    ['território próprio', { type: 'attack', from: 'brasil', to: 'peru', dice: 1 }, 'OWN_TERRITORY'],
    ['origem de outro jogador', { type: 'attack', from: 'argentina', to: 'peru', dice: 1 }, 'NOT_OWNER'],
    ['dados a mais para os exércitos', { type: 'attack', from: 'peru', to: 'argentina', dice: 2 }, 'NOT_ENOUGH_ARMIES'],
    ['zero dados', { type: 'attack', from: 'brasil', to: 'argentina', dice: 0 }, 'INVALID_AMOUNT'],
  ])('rejeita: %s', (_, action, code) => {
    expect(attempt(state, action)).toThrow(violation(code));
  });

  it('rejeita todos os pares sem fronteira', () => {
    for (const from of TERRITORY_IDS) {
      const board = boardWith(owning([from], 9));
      for (const to of TERRITORY_IDS) {
        if (from === to || areAdjacent(from, to)) continue;
        expect(attempt(game({ board }), { type: 'attack', from, to, dice: 3 })).toThrow(violation('NOT_ADJACENT'));
      }
    }
  });

  it('por omissão lança dados válidos no servidor', () => {
    const { events } = applyAction(state, 'a', { type: 'attack', from: 'brasil', to: 'argentina', dice: 3 });
    const battle = events[0]!;
    if (battle.type !== 'battle') throw new Error('Esperava uma batalha.');
    expect([battle.attackRolls.length, battle.defenseRolls.length]).toEqual([3, 1]);
    expect([...battle.attackRolls, ...battle.defenseRolls].every((n) => n >= 1 && n <= 6)).toBe(true);
  });

  it('obriga a ocupar o conquistado antes de continuar e não altera o estado anterior', () => {
    const won = applyAction(state, 'a', { type: 'attack', from: 'brasil', to: 'argentina', dice: 3 }, dice(6, 5, 4, 1)).state;
    expect(won.turn.pendingConquest).toMatchObject({ to: 'argentina', maxArmies: 3 });
    expect(attempt(won, { type: 'endAttacks' })).toThrow(violation('CONQUEST_PENDING'));
    expect(attempt(won, { type: 'occupy', armies: 4 })).toThrow(violation('NOT_ENOUGH_ARMIES'));
    const after = run(won, { type: 'occupy', armies: 3 });
    expect(after.board.argentina).toEqual({ ownerId: 'a', armyCount: 3 });
    expect(after.turn).toMatchObject({ earnedCard: true, pendingConquest: null });
    expect(attempt(after, { type: 'occupy', armies: 1 })).toThrow(violation('NO_CONQUEST'));
    expect(state.board.argentina).toEqual({ ownerId: 'b', armyCount: 1 });
  });
});

describe('cartas na partida', () => {
  it('dá uma só carta a quem conquistou', () => {
    const state = game({ board: someBoard, turn: { phase: 'remanejamento', earnedCard: true } });
    const { state: after, events } = applyAction(state, 'a', NO_MOVES);
    expect(after.hands.get('a')).toHaveLength(1);
    expect(after.piles.deck).toHaveLength(43);
    expect(events).toContainEqual({ type: 'cardDrawn', playerId: 'a' });
  });

  it('com 5 cartas obriga à troca, que soma aos reforços', () => {
    const state = game({
      board: someBoard,
      hands: { a: CIRCLES.slice(0, 5) },
      tradesMade: 1,
      turn: { phase: 'reforco', reinforcements: { free: 3, byContinent: {} } },
    });
    expect(attempt(state, { type: 'placeArmies', placements: [{ territory: 'brasil', armies: 3 }] })).toThrow(violation('MUST_TRADE'));
    const traded = run(state, { type: 'tradeCards', cards: CIRCLES.slice(0, 3).map((c) => c.id) });
    expect(traded.turn.reinforcements.free).toBe(9);
    expect([traded.tradesMade, traded.piles.discard.length, traded.hands.get('a')!.length]).toEqual([2, 3, 2]);
  });
});

describe('eliminação', () => {
  const board = boardWith({ vladivostok: ['a', 9], brasil: ['a', 2], japao: ['c', 1] });
  const eliminateC = (setup: Omit<Setup, 'board'>) =>
    run(
      applyAction(game({ board, ...setup }), 'a', { type: 'attack', from: 'vladivostok', to: 'japao', dice: 3 }, dice(6, 6, 6, 1)).state,
      { type: 'occupy', armies: 1 },
    );

  it('entrega as cartas do eliminado e permite trocá-las no fim da jogada', () => {
    const state = eliminateC({ hands: { a: CIRCLES.slice(0, 1), c: CIRCLES.slice(1, 4) } });
    expect(state.eliminatedBy.get('c')).toBe('a');
    expect([state.hands.get('a')!.length, state.hands.get('c')!.length]).toEqual([4, 0]);

    const final = run(state, { type: 'endAttacks' }, NO_MOVES);
    expect(final.turn).toMatchObject({ playerId: 'a', phase: 'troca_final' });
    // Mão de 4 + 1 a receber = 5: a troca é opcional.
    expect(run(final, { type: 'endTurn' }).turn.playerId).toBe('b');

    const traded = run(final, { type: 'tradeCards', cards: CIRCLES.slice(0, 3).map((c) => c.id) });
    expect(attempt(traded, { type: 'endTurn' })).toThrow(violation('ARMIES_TO_PLACE'));
    const done = run(traded, { type: 'placeArmies', placements: [{ territory: 'brasil', armies: 4 }] }, { type: 'endTurn' });
    expect(done.board.brasil.armyCount).toBeGreaterThanOrEqual(6);
    expect(done.hands.get('a')).toHaveLength(2);
  });

  it('não deixa terminar com mais de 5 cartas', () => {
    const state = eliminateC({ hands: { a: CIRCLES.slice(0, 2), c: CIRCLES.slice(2, 5) } });
    const final = run(state, { type: 'endAttacks' }, NO_MOVES);
    expect(attempt(final, { type: 'endTurn' })).toThrow(violation('MUST_TRADE'));
  });

  it('dá a vitória a quem tinha esse objetivo', () => {
    const state = eliminateC({ objectives: { a: objective('destruir_verde') } });
    expect(state.victory).toEqual({ playerId: 'a', objective: objective('destruir_verde') });
  });

  it('converte o objetivo de quem perdeu o alvo para outro', () => {
    const state = eliminateC({ objectives: { b: objective('destruir_verde') } });
    expect(viewFor(state, 'b').me).toMatchObject({
      objective: { id: 'destruir_verde' },
      effectiveObjective: { id: 'territorios_24' },
    });
    // `b` já tem mais de 24 territórios: vence ao começar a sua jogada.
    const next = run(state, { type: 'endAttacks' }, NO_MOVES);
    expect(next.victory).toMatchObject({ playerId: 'b' });
  });
});

describe('vitória', () => {
  it('ocorre assim que a conquista completa o objetivo', () => {
    const owned = continents('asia', 'africa').filter((id) => id !== 'japao');
    const state = game({ board: boardWith(owning(owned, 4)) });
    const won = run(
      applyAction(state, 'a', { type: 'attack', from: 'china', to: 'japao', dice: 3 }, dice(6, 6, 6, 1)).state,
      { type: 'occupy', armies: 1 },
    );
    expect(won.victory?.playerId).toBe('a');
  });

  it('pode ocorrer ao colocar exércitos (18 territórios com 2)', () => {
    const ids = TERRITORY_IDS.slice(0, 18);
    const board = boardWith({ ...owning(ids, 2), brasil: ['a', 1] });
    const state = game({
      board,
      objectives: { a: objective('territorios_18') },
      turn: { phase: 'reforco', reinforcements: { free: 1, byContinent: {} } },
    });
    expect(run(state, { type: 'placeArmies', placements: [{ territory: 'brasil', armies: 1 }] }).victory?.playerId).toBe('a');
  });
});

describe('segredo', () => {
  const state = game({
    board: someBoard,
    hands: { a: cards('brasil', 'china'), b: cards('coringa_1') },
    objectives: { a: objective('asia_africa'), b: objective('destruir_azul'), c: objective('territorios_18') },
  });

  it('cada jogador vê o seu objetivo e as suas cartas, e só a contagem dos outros', () => {
    const view = viewFor(state, 'a');
    expect(view.me).toMatchObject({ objective: { id: 'asia_africa' }, hand: [{ id: 'brasil' }, { id: 'china' }] });
    expect(view.players.map((p) => p.cardCount)).toEqual([2, 1, 0]);
    const json = JSON.stringify(view);
    for (const secret of ['destruir_azul', 'territorios_18', 'coringa_1']) expect(json).not.toContain(secret);
  });

  it('espectadores e desconhecidos não veem nada secreto', () => {
    for (const viewer of [null, 'intruso']) {
      const view = viewFor(state, viewer);
      expect(view.me).toBeNull();
      expect(JSON.stringify(view)).not.toMatch(/asia_africa|destruir_|territorios_|coringa_/);
    }
  });
});
