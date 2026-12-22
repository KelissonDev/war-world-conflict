import { describe, expect, it } from 'vitest';
import { CARDS, CONNECTIONS, CONTINENTS, CONTINENT_IDS, EMPTY_MAP_STATE, OBJECTIVES, TERRITORY_IDS, WORLD_MAP, areAdjacent, attackSchema, connectionBetween, gameActionSchema, neighboursOf, territoriesOf, validateWorldMap } from '@war/shared';

describe('dados do mapa', () => {
  it('são válidos: 6 continentes, 42 territórios, IDs únicos e mapa todo ligado', () => {
    expect(validateWorldMap(WORLD_MAP)).toEqual([]);
  });

  it('têm os territórios e bónus da edição de referência', () => {
    expect(CONTINENT_IDS.map((c) => [c, territoriesOf(c).length, CONTINENTS[c].reinforcementBonus])).toEqual([
      ['america_do_sul', 4, 2],
      ['america_do_norte', 9, 5],
      ['europa', 7, 5],
      ['africa', 6, 3],
      ['asia', 12, 7],
      ['oceania', 4, 2],
    ]);
  });

  it('têm 57 ligações terrestres e 22 marítimas, simétricas', () => {
    expect(CONNECTIONS.filter((c) => c.type === 'terrestre')).toHaveLength(57);
    expect(CONNECTIONS.filter((c) => c.type === 'maritima')).toHaveLength(22);
    for (const a of TERRITORY_IDS) for (const b of neighboursOf(a)) expect(neighboursOf(b)).toContain(a);
    expect(connectionBetween('alasca', 'vladivostok')).toBe('maritima');
    expect(connectionBetween('vladivostok', 'alasca')).toBe('maritima');
    expect(areAdjacent('brasil', 'africa_do_sul')).toBe(false);
  });

  it('começam sem donos nem exércitos', () => {
    expect(Object.keys(EMPTY_MAP_STATE)).toHaveLength(42);
    expect(Object.values(EMPTY_MAP_STATE).every((t) => t.ownerId === null && t.armyCount === 0)).toBe(true);
  });
});

describe('validador do mapa', () => {
  const clone = () => structuredClone(WORLD_MAP) as unknown as {
    continents: { id: string; reinforcementBonus: number }[];
    territories: { id: string; continentId: string }[];
    connections: { from: string; to: string; type: string }[];
  };
  const problemsAfter = (corrupt: (map: ReturnType<typeof clone>) => void) => {
    const map = clone();
    corrupt(map);
    return validateWorldMap(map).join('\n');
  };

  it.each<[string, (map: ReturnType<typeof clone>) => void, RegExp]>([
    ['ID repetido', (m) => (m.territories[1]!.id = 'brasil'), /ID repetido: brasil/],
    ['território em falta', (m) => m.territories.pop(), /41 territórios/],
    ['continente em falta', (m) => m.continents.pop(), /5 continentes/],
    ['continente inexistente', (m) => (m.territories[0]!.continentId = 'antartida'), /inexistente antartida/],
    ['bónus inválido', (m) => (m.continents[0]!.reinforcementBonus = 0), /reinforcementBonus/],
    ['ligação a território inexistente', (m) => (m.connections[0]!.to = 'cuba'), /refere um território inexistente/],
    ['ligação a si próprio', (m) => m.connections.push({ from: 'china', to: 'china', type: 'terrestre' }), /ligado a si próprio/],
    ['ligação repetida ao contrário', (m) => m.connections.push({ from: 'vladivostok', to: 'alasca', type: 'maritima' }), /Ligação repetida/],
    ['tipo de ligação inválido', (m) => (m.connections[0]!.type = 'aerea'), /connections\.0\.type/],
    ['território isolado', (m) => (m.connections = m.connections.filter((c) => c.from !== 'madagascar' && c.to !== 'madagascar')), /madagascar é inalcançável/],
  ])('deteta %s', (_, corrupt, expected) => {
    expect(problemsAfter(corrupt)).toMatch(expected);
  });
});

describe('cartas, objetivos e schemas', () => {
  it('tem 44 cartas, 14 de cada símbolo e 2 coringas, e 14 objetivos', () => {
    const count = (s: string) => CARDS.filter((c) => c.kind === 'territory' && c.symbol === s).length;
    expect(['circulo', 'quadrado', 'triangulo'].map(count)).toEqual([14, 14, 14]);
    expect(CARDS).toHaveLength(44);
    expect(new Set(OBJECTIVES.map((o) => o.id)).size).toBe(14);
  });

  it('rejeita ataques malformados', () => {
    const valid = { from: 'brasil', to: 'argelia', dice: 3 };
    expect(attackSchema.safeParse(valid).success).toBe(true);
    for (const bad of [{ dice: 4 }, { dice: 0 }, { dice: 1.5 }, { to: 'atlantida' }, { playerId: 'outro' }]) {
      expect(attackSchema.safeParse({ ...valid, ...bad }).success).toBe(false);
    }
  });

  it('não deixa o cliente indicar o resultado dos dados', () => {
    const action = { type: 'attack', from: 'brasil', to: 'argelia', dice: 3 };
    expect(gameActionSchema.safeParse(action).success).toBe(true);
    expect(gameActionSchema.safeParse({ ...action, attackRolls: [6, 6, 6] }).success).toBe(false);
  });
});
