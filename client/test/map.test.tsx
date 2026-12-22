import { CONNECTIONS, EMPTY_MAP_STATE, TERRITORY_IDS, type MapState, type TerritoryId } from '@war/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GEOMETRY, MAP_HEIGHT, MAP_WIDTH, SEA_ROUTES } from '../src/map/geometry';
import { markerTier } from '../src/map/markers';
import { scaleBar } from '../src/map/scale';
import { MAX_ZOOM, fitScale, fitToScreen, pan, pinch, zoomAt } from '../src/map/viewport';
import { WorldMap } from '../src/map/WorldMap';

const pairKey = (a: string, b: string) => [a, b].sort().join('-');

/** Pares de territórios cujos contornos partilham pelo menos um segmento. */
function touchingPairs(): Set<string> {
  const owners = new Map<string, Set<TerritoryId>>();
  for (const id of TERRITORY_IDS) {
    for (const ring of GEOMETRY[id].path.split('Z').filter(Boolean)) {
      const points = ring.slice(1).split('L');
      points.forEach((p, i) => {
        const key = [p, points[(i + 1) % points.length]!].sort().join(' ');
        owners.set(key, (owners.get(key) ?? new Set()).add(id));
      });
    }
  }
  const pairs = new Set<string>();
  for (const set of owners.values()) for (const a of set) for (const b of set) if (a < b) pairs.add(pairKey(a, b));
  return pairs;
}

describe('contornos', () => {
  it('encostam exatamente onde há ligação terrestre', () => {
    const land = CONNECTIONS.filter((c) => c.type === 'terrestre').map((c) => pairKey(c.from, c.to));
    expect([...touchingPairs()].sort()).toEqual(land.sort());
  });

  it('têm rota desenhada para cada ligação marítima, e só para essas', () => {
    const sea = CONNECTIONS.filter((c) => c.type === 'maritima').map((c) => pairKey(c.from, c.to));
    expect([...new Set(SEA_ROUTES.map((r) => pairKey(r.from, r.to)))].sort()).toEqual(sea.sort());
  });

  it('têm os marcadores dentro do mapa', () => {
    for (const { x, y } of Object.values(GEOMETRY)) {
      expect(x > 0 && x < MAP_WIDTH && y > 0 && y < MAP_HEIGHT).toBe(true);
    }
  });
});

describe('zoom e arrasto', () => {
  const size = { width: 800, height: 600 };
  const fit = fitToScreen(size);
  const mapPoint = (v: typeof fit, p: { x: number; y: number }) => ({ x: (p.x - v.x) / v.scale, y: (p.y - v.y) / v.scale });

  it('ajusta e centra o mapa inteiro', () => {
    expect(fit).toEqual({ scale: 0.5, x: 0, y: (600 - MAP_HEIGHT / 2) / 2 });
  });

  it('amplia mantendo o ponto sob o cursor', () => {
    const view = zoomAt(fit, 6, { x: 400, y: 300 }, size);
    const at = { x: 250, y: 200 };
    const next = zoomAt(view, 1.4, at, size);
    expect(next.scale).toBeCloseTo(view.scale * 1.4);
    expect(mapPoint(next, at).x).toBeCloseTo(mapPoint(view, at).x);
    expect(mapPoint(next, at).y).toBeCloseTo(mapPoint(view, at).y);
  });

  it('respeita os limites de zoom e nunca perde o mapa', () => {
    expect(zoomAt(fit, 0.01, { x: 0, y: 0 }, size)).toEqual(fit);
    expect(zoomAt(fit, 1e6, { x: 0, y: 0 }, size).scale).toBeCloseTo(fitScale(size) * MAX_ZOOM);
    const zoomed = zoomAt(fit, 4, { x: 400, y: 300 }, size);
    expect(pan(zoomed, 1e6, 1e6, size)).toMatchObject({ x: 0, y: 0 });
    expect(pan(zoomed, -1e6, -1e6, size).x).toBeCloseTo(size.width - MAP_WIDTH * zoomed.scale);
  });

  it('com dois dedos amplia e acompanha o movimento', () => {
    const view = zoomAt(fit, 4, { x: 400, y: 300 }, size);
    const before = [{ x: 300, y: 300 }, { x: 400, y: 300 }] as const;
    const after = [{ x: 270, y: 320 }, { x: 470, y: 320 }] as const;
    const next = pinch(view, before, after, size);
    expect(next.scale).toBeCloseTo(view.scale * 2);
    expect(mapPoint(next, { x: 370, y: 320 }).x).toBeCloseTo(mapPoint(view, { x: 350, y: 300 }).x);
  });
});

describe('escala e marcadores', () => {
  it.each([[0, null], [1, 1], [4, 1], [5, 5], [9, 5], [10, 10], [19, 10], [20, 20], [150, 20]])(
    '%i exércitos usam o escalão %s',
    (count, tier) => expect(markerTier(count)).toBe(tier),
  );

  it.each([0.3, 0.5, 1, 3.7, 6])('a barra de escala é redonda e cabe (%f px/unidade)', (pixelsPerUnit) => {
    const { km, pixels } = scaleBar(pixelsPerUnit, 120);
    expect(String(km)).toMatch(/^[125]0*$/);
    expect(pixels).toBeLessThanOrEqual(120);
    expect(pixels).toBeGreaterThan(120 / 2.6);
    expect(pixels / km).toBeCloseTo((pixelsPerUnit * MAP_WIDTH) / 40075, 5);
  });
});

describe('WorldMap', () => {
  const render = (territories: MapState) =>
    renderToStaticMarkup(
      <WorldMap territories={territories} players={[{ id: 'a', color: 'azul' }]} selected={null} onSelect={() => {}} />,
    );
  // A legenda tem sempre um marcador de cada escalão.
  const markers = (html: string, tier: number) => html.split(`data-tier="${tier}"`).length - 2;

  it('desenha os 42 territórios sem marcadores quando não há partida', () => {
    const html = render(EMPTY_MAP_STATE);
    expect(html.match(/data-territory=/g)).toHaveLength(42);
    expect([1, 5, 10, 20].map((t) => markers(html, t))).toEqual([0, 0, 0, 0]);
  });

  it('desenha marcadores conforme o número de exércitos', () => {
    const html = render({
      ...EMPTY_MAP_STATE,
      brasil: { ownerId: 'a', armyCount: 3 },
      china: { ownerId: 'a', armyCount: 7 },
      egito: { ownerId: 'a', armyCount: 12 },
      moscou: { ownerId: 'a', armyCount: 25 },
    });
    expect([1, 5, 10, 20].map((t) => markers(html, t))).toEqual([1, 1, 1, 1]);
    expect(html).toContain('aria-label="Moscou, 25 exércitos, azul"');
  });
});
