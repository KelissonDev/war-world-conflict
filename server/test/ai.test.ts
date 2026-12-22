import { DIFFICULTIES, OBJECTIVES, PERSONALITIES, PLAYER_COLORS, gameActionSchema, type BotProfile, type Difficulty } from '@war/shared';
import { describe, expect, it } from 'vitest';
import { decide } from '../src/ai/index.js';
import { conquestOdds } from '../src/ai/odds.js';
import { applyAction, createGame, deserializeGame, serializeGame, viewFor } from '../src/game-engine/index.js';
import { seeded } from './rules/helpers.js';

const MAX_ACTIONS = 6000;

/** Joga uma partida só com bots; devolve o índice do vencedor, ou null se não acabar. */
function play(profiles: BotProfile[], seed: number): { winner: number | null; actions: number } {
  const random = seeded(seed);
  const players = profiles.map((_, i) => ({ id: `p${i}`, color: PLAYER_COLORS[i]! }));
  let { state } = createGame(players, random);
  let actions = 0;
  for (; !state.victory && actions < MAX_ACTIONS; actions++) {
    const { playerId } = state.turn;
    const profile = profiles[players.findIndex((p) => p.id === playerId)]!;
    const action = gameActionSchema.parse(decide(viewFor(state, playerId), profile, random));
    state = applyAction(state, playerId, action, random).state;
  }
  return { winner: state.victory ? players.findIndex((p) => p.id === state.victory!.playerId) : null, actions };
}

describe('probabilidades de conquista', () => {
  it('coincidem com os valores conhecidos', () => {
    expect(conquestOdds(1, 1)).toBeCloseTo(15 / 36, 10);
    expect(conquestOdds(0, 3)).toBe(0);
    // Dois dados contra um: 125/216 por lançamento; se perder, resta um contra um.
    expect(conquestOdds(2, 1)).toBeCloseTo(125 / 216 + (91 / 216) * (15 / 36), 10);
  });

  it('crescem com o ataque e aceitam exércitos enormes', () => {
    expect(conquestOdds(10, 5)).toBeGreaterThan(conquestOdds(7, 5));
    expect(conquestOdds(5000, 100)).toBeGreaterThan(0.99);
    expect(conquestOdds(100, 5000)).toBeLessThan(0.01);
  });
});

describe('bots', () => {
  it.each(DIFFICULTIES.flatMap((difficulty) => PERSONALITIES.map((personality) => ({ difficulty, personality }))))(
    '$difficulty / $personality só faz jogadas legais',
    (profile) => {
      for (const players of [2, 4, 6]) play(Array.from({ length: players }, () => profile), players);
    },
  );

  it('decidem só com a sua vista: mudar os segredos dos outros não altera a decisão', () => {
    const players = PLAYER_COLORS.slice(0, 4).map((color, i) => ({ id: `p${i}`, color }));
    const { state } = createGame(players, seeded(7));
    const { playerId } = state.turn;
    const other = players.find((p) => p.id !== playerId)!;
    const altered = { ...state, objectives: new Map(state.objectives).set(other.id, OBJECTIVES[0]!), piles: { ...state.piles, deck: state.piles.deck.toReversed() } };
    const profile = { difficulty: 'muito_dificil', personality: 'equilibrada' } as const;
    expect(decide(viewFor(altered, playerId), profile, seeded(1))).toEqual(decide(viewFor(state, playerId), profile, seeded(1)));
  });

  it.each<[Difficulty, Difficulty]>([
    ['normal', 'facil'],
    ['dificil', 'normal'],
    ['muito_dificil', 'dificil'],
  ])('%s vence mais vezes do que %s (quatro à mesa)', (stronger, weaker) => {
    const games = 60;
    let wins = 0;
    let finished = 0;
    for (let seed = 0; seed < games; seed++) {
      // Lugares alternados, dois de cada, para a posição na mesa não pesar.
      const profiles = Array.from({ length: 4 }, (_, i): BotProfile => ({
        difficulty: (i + seed) % 2 ? stronger : weaker,
        personality: 'equilibrada',
      }));
      const { winner } = play(profiles, seed);
      if (winner === null) continue;
      finished++;
      if (profiles[winner]!.difficulty === stronger) wins++;
    }
    expect(finished).toBeGreaterThan(games * 0.9);
    expect(wins / finished).toBeGreaterThan(0.55);
  }, 60_000);
});

it('o estado sobrevive à serialização e continua igual', () => {
  const { state } = createGame(PLAYER_COLORS.slice(0, 5).map((color, i) => ({ id: `p${i}`, color })), seeded(3));
  expect(deserializeGame(JSON.parse(JSON.stringify(serializeGame(state))))).toEqual(state);
});
