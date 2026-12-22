import { readFileSync } from 'node:fs';
import { CONNECTIONS, TERRITORIES, type GameEvent } from '@war/shared';
import { describe, expect, it } from 'vitest';
import { soundFor } from '../src/audio';
import { CONTINENT_COLORS, PALETTE } from '../src/map/theme';
import { parseRoute } from '../src/navigation';
import { parseSettings, type Settings } from '../src/settings';

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].toSorted((x, y) => y - x);
  return (light! + 0.05) / (dark! + 0.05);
}

describe('identidade visual', () => {
  const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');

  it('usa exatamente as nove cores da paleta', () => {
    const theme = css.slice(css.indexOf('@theme'), css.indexOf(':root'));
    const inCss = [...theme.matchAll(/#[0-9a-f]{6}/g)].map(([c]) => c.toUpperCase()).sort();
    expect(inCss).toEqual(['#596447', '#343D31', '#C7B58D', '#D9C9A5', '#493A2C', '#252927', '#536D85', '#8C3937', '#B69A61'].sort());
    expect(Object.values(PALETTE).toSorted()).toEqual(inCss);
  });

  const { pergaminho, caqui, latao, carvao, olivaEscuro, tijolo, couro } = PALETTE;
  it.each([
    ['texto', pergaminho, carvao],
    ['texto em painéis', pergaminho, olivaEscuro],
    ['texto secundário', caqui, carvao],
    ['texto secundário em painéis', caqui, olivaEscuro],
    ['destaque', latao, carvao],
    ['botão principal', carvao, latao],
    ['botão de ataque e erros', pergaminho, tijolo],
    ['papel', couro, pergaminho],
  ])('%s cumpre o contraste AA', (_, a, b) => expect(contrast(a, b)).toBeGreaterThanOrEqual(4.5));

  it('continentes ligados nunca têm a mesma cor', () => {
    for (const { from, to } of CONNECTIONS) {
      const [a, b] = [TERRITORIES[from].continentId, TERRITORIES[to].continentId];
      if (a !== b) expect(CONTINENT_COLORS[a]).not.toBe(CONTINENT_COLORS[b]);
    }
  });
});

describe('configurações guardadas', () => {
  const base: Settings = { motion: 'completa', textSize: 'normal', highContrast: false, initials: false, muted: false, master: 0.7, effects: 0.7, ambience: 0 };

  it('aplica o que é válido e ignora o resto', () => {
    const stored = JSON.stringify({ motion: 'desligada', textSize: 'enorme', master: 5, effects: 0.2, muted: 'sim', outra: 1 });
    expect(parseSettings(stored, base)).toEqual({ ...base, motion: 'desligada', effects: 0.2 });
  });

  it.each([null, 'lixo', 'null', '3'])('sobrevive a %s', (stored) => expect(parseSettings(stored, base)).toEqual(base));
});

it('escolhe o som mais importante', () => {
  const battle: GameEvent = { type: 'battle', playerId: 'a', from: 'brasil', to: 'argelia', attackRolls: [6], defenseRolls: [1], losses: { attacker: 0, defender: 1 } };
  const won: GameEvent = { type: 'gameWon', victory: { playerId: 'a', objective: null } };
  expect(soundFor([battle], 'a')).toBe('combate');
  expect(soundFor([battle, won], 'a')).toBe('vitoria');
  expect(soundFor([battle, won], 'b')).toBe('derrota');
  expect(soundFor([{ type: 'turnStarted', playerId: 'b', round: 1 }], 'a')).toBeNull();
  expect(soundFor([], 'a')).toBeNull();
});

it('reconhece convites e ecrãs no endereço', () => {
  expect(parseRoute('#sala=ABC')).toEqual({ screen: 'entrar', code: 'ABC' });
  expect(parseRoute('#/solo')).toEqual({ screen: 'solo' });
  expect(parseRoute('#desconhecido')).toEqual({ screen: 'inicio' });
});
