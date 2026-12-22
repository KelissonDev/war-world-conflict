import { TERRITORY_IDS, territoriesOf, type GameEvent } from '@war/shared';
import { describe, expect, it } from 'vitest';
import { describeEvent } from '../src/game/describe-event';
import { compareDice } from '../src/game/dice';
import { availableFor, placedIn, toPlacements, totalToPlace } from '../src/game/placement';

const [brasil] = territoriesOf('america_do_sul');
const outside = TERRITORY_IDS.find((id) => !territoriesOf('america_do_sul').includes(id))!;

describe('colocação de reforços', () => {
  const reinforcements = { free: 5, byContinent: { america_do_sul: 2 } };

  it('reserva o bónus para o seu continente', () => {
    expect(totalToPlace(reinforcements)).toBe(7);
    expect(availableFor(brasil!, {}, reinforcements)).toBe(7);
    expect(availableFor(outside, {}, reinforcements)).toBe(5);
  });

  it('liberta o que sobra quando o bónus já foi colocado', () => {
    const draft = { [brasil!]: 3 };
    expect(availableFor(outside, draft, reinforcements)).toBe(4);
    expect(placedIn({ ...draft, [outside]: 4 })).toBe(7);
    expect(availableFor(outside, { ...draft, [outside]: 4 }, reinforcements)).toBe(0);
  });

  it('não envia territórios a zero', () => {
    expect(toPlacements({ [brasil!]: 0, [outside]: 2 })).toEqual([{ territory: outside, armies: 2 }]);
  });
});

it('descreve um combate com os dados que o servidor lançou', () => {
  const event: GameEvent = {
    type: 'battle', playerId: 'a', from: 'brasil', to: 'argelia', attackRolls: [3, 6], defenseRolls: [5], losses: { attacker: 0, defender: 1 },
  };
  expect(describeEvent(event, () => 'Ana')).toContain('6-3 contra 5. Baixas: 0 do ataque, 1 da defesa.');
});

it('ordena os dados antes de comparar, e a defesa ganha os empates', () => {
  const { attack, defense } = compareDice([5, 1, 3], [3, 4]);
  expect(attack).toEqual([{ value: 5, won: true }, { value: 3, won: false }, { value: 1, won: false }]);
  expect(defense).toEqual([{ value: 4, won: false }, { value: 3, won: true }]);
});
