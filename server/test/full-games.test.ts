import { OBJECTIVES, PLAYER_COLORS, TERRITORY_IDS, gameActionSchema, neighboursOf, territoriesOf, type ContinentId, type GameAction, type GameEvent, type TerritoryId } from '@war/shared';
import { expect, it } from 'vitest';
import { applyAction, createGame, effectiveObjective, isValidSet, maxAttackDice, viewFor, type GameState, type RandomInt } from '../src/game-engine/index.js';
import { seeded } from './rules/helpers.js';

/** Territórios que interessam ao objetivo de quem joga; vazio se servir qualquer um. */
function goals(state: GameState): Set<TerritoryId> {
  const me = state.turn.playerId;
  const objective = effectiveObjective(state.objectives.get(me)!, me, state);
  if (objective.kind === 'continents') {
    return new Set([...objective.continents, ...(objective.extraContinents ? (['africa'] as const) : [])].flatMap(territoriesOf));
  }
  if (objective.kind === 'territories') return new Set();
  const target = state.players.find((p) => p.color === objective.color)!.id;
  return new Set(TERRITORY_IDS.filter((id) => state.board[id].ownerId === target));
}

/** Joga com critério mínimo (perseguir o objetivo com forças concentradas), para a partida acabar. */
function chooseAction(state: GameState, random: RandomInt): GameAction {
  const { turn, board } = state;
  const me = turn.playerId;
  const pick = <T>(items: readonly T[]): T => items[random(items.length)]!;
  const mine = TERRITORY_IDS.filter((id) => board[id].ownerId === me);
  const wanted = goals(state);

  // Passos até ao alvo mais próximo, atravessando qualquer território.
  const distance = new Map<TerritoryId, number>();
  const targets = TERRITORY_IDS.filter((id) => board[id].ownerId !== me && (wanted.size === 0 || wanted.has(id)));
  for (const id of targets.length ? targets : TERRITORY_IDS.filter((t) => board[t].ownerId !== me)) distance.set(id, 0);
  for (const [id, steps] of distance) for (const n of neighboursOf(id)) if (!distance.has(n)) distance.set(n, steps + 1);
  const closer = (from: TerritoryId) => neighboursOf(from).filter((n) => distance.get(n)! < distance.get(from)!);
  const strength = (id: TerritoryId) => board[id].armyCount - 4 * distance.get(id)!;
  const best = (ids: readonly TerritoryId[]) => ids.toSorted((x, y) => strength(y) - strength(x))[0]!;

  if (turn.phase === 'reforco' || turn.phase === 'troca_final') {
    const hand = state.hands.get(me)!;
    for (const a of hand) for (const b of hand) for (const c of hand) {
      if (isValidSet([a, b, c])) return { type: 'tradeCards', cards: [a.id, b.id, c.id] };
    }
    const { free, byContinent } = turn.reinforcements;
    const placements = (Object.entries(byContinent) as [ContinentId, number][]).map(([c, armies]) => ({
      territory: best(territoriesOf(c)),
      armies,
    }));
    // Objetivo dos 18 territórios com 2 exércitos: reforçar primeiro os que só têm um.
    const objective = effectiveObjective(state.objectives.get(me)!, me, state);
    const thin = mine.filter((id) => board[id].armyCount === 1);
    if (objective.kind === 'territories' && objective.minArmies > 1 && mine.length >= objective.count && free >= thin.length) {
      placements.push(...thin.map((territory) => ({ territory, armies: 1 })));
      if (free > thin.length) placements.push({ territory: best(mine), armies: free - thin.length });
      return { type: 'placeArmies', placements };
    }
    // De vez em quando coloca ao acaso, para as partidas variarem.
    if (free > 0) placements.push({ territory: random(6) === 0 ? pick(mine) : best(mine), armies: free });
    return placements.length ? { type: 'placeArmies', placements } : { type: 'endTurn' };
  }

  if (turn.phase === 'ataque') {
    if (turn.pendingConquest) return { type: 'occupy', armies: random(6) === 0 ? 1 : turn.pendingConquest.maxArmies };
    const options = mine.flatMap((from) =>
      neighboursOf(from)
        .filter((to) => board[to].ownerId !== me && board[from].armyCount > board[to].armyCount + 2)
        .map((to) => ({ from, to })),
    );
    const useful = options.filter(({ from, to }) => closer(from).includes(to));
    if (!options.length || random(60) === 0) return { type: 'endAttacks' };
    const { from, to } = pick(useful.length ? useful : options);
    return { type: 'attack', from, to, dice: maxAttackDice(board[from].armyCount) };
  }

  const moves = mine.flatMap((from) => {
    const to = closer(from).find((n) => board[n].ownerId === me);
    return to && board[from].armyCount > 1 ? [{ from, to, armies: board[from].armyCount - 1 }] : [];
  });
  return { type: 'moveArmies', moves };
}

/** Exércitos que entraram e saíram do tabuleiro, segundo os acontecimentos públicos. */
function armyDelta(event: GameEvent): number {
  switch (event.type) {
    case 'armiesPlaced':
      return event.placements.reduce((sum, p) => sum + p.armies, 0);
    case 'cardsTraded':
      return event.bonusTerritories.length * 2;
    case 'battle':
      return -event.losses.attacker - event.losses.defender;
    default:
      return 0;
  }
}

const MAX_ACTIONS = 5_000;

it.each(Array.from({ length: 40 }, (_, seed) => [seed, 3 + (seed % 4)]))(
  'partida completa %i com %i jogadores mantém as regras e os segredos',
  (seed, playerCount) => {
    const random = seeded(seed);
    const players = PLAYER_COLORS.slice(0, playerCount).map((color, i) => ({ id: `p${i}`, color }));
    let { state } = createGame(players, random);
    let armies = TERRITORY_IDS.length;
    const problems: string[] = [];
    const check = (ok: boolean, what: string) => ok || problems.push(what);

    let actions = 0;
    for (; !state.victory && actions < MAX_ACTIONS && !problems.length; actions++) {
      const action = gameActionSchema.parse(chooseAction(state, random));
      const step = applyAction(state, state.turn.playerId, action, random);
      state = step.state;
      armies += step.events.reduce((sum, e) => sum + armyDelta(e), 0);

      const { board, hands, piles, turn, victory } = state;
      check(TERRITORY_IDS.reduce((sum, id) => sum + board[id].armyCount, 0) === armies, 'exércitos não batem certo');
      check(TERRITORY_IDS.every((id) => board[id].armyCount >= (turn.pendingConquest?.to === id ? 0 : 1)), 'território vazio');
      const allCards = [...piles.deck, ...piles.discard, ...[...hands.values()].flat()].map((c) => c.id);
      check(allCards.length === 44 && new Set(allCards).size === 44, 'cartas perdidas ou repetidas');
      check(state.eliminatedBy.get(turn.playerId) === undefined, 'joga um eliminado');
      if (turn.phase === 'reforco') check(hands.get(turn.playerId)!.length <= 5, 'mais de 5 cartas');
      if (!victory) {
        check(!OBJECTIVES.some((o) => JSON.stringify(step.events).includes(`"${o.id}"`)), 'objetivo nos acontecimentos');
        for (const p of players) {
          const { me, ...shared } = viewFor(state, p.id);
          check(me!.objective === state.objectives.get(p.id) && me!.hand === hands.get(p.id), 'dados privados trocados');
          const json = JSON.stringify(shared);
          check(!json.includes('"objective":{') && !json.includes('"symbol"') && !json.includes('"joker"'), 'segredo na parte pública');
        }
      }
    }
    expect(problems, `semente ${seed}, ação ${actions}`).toEqual([]);
    expect(state.victory, `sem vencedor em ${MAX_ACTIONS} ações`).not.toBeNull();
  },
);
