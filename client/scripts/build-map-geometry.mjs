/**
 * Gera client/src/map/geometry.ts a partir do Natural Earth (domínio público).
 *
 *   npm run build -w @war/shared
 *   node client/scripts/build-map-geometry.mjs <ne_10m_admin_1_states_provinces.geojson>
 *
 * Fonte: https://github.com/nvkelso/natural-earth-vector/tree/master/geojson
 * O ficheiro de origem (~40 MB) não é guardado no repositório; só o resultado.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CONNECTIONS } from '@war/shared';
import { geoNaturalEarth1Raw } from 'd3-geo';
import polylabel from 'polylabel';
import { mergeArcs, feature } from 'topojson-client';
import { topology } from 'topojson-server';
import { presimplify, simplify } from 'topojson-simplify';

const WIDTH = 1600;
/** Corte do mapa a 169° O (estreito de Bering), para não partir o Extremo Oriente russo. */
const CENTRAL_MERIDIAN = 11;
const NORTH = 83.7;
const SOUTH = -56;
const MIN_TRIANGLE_AREA = 0.35;
const MIN_ISLAND_AREA = 2;

/** Países inteiros (código adm0_a3 do Natural Earth). Os divididos por províncias vêm abaixo. */
const COUNTRIES = {
  brasil: 'BRA',
  argentina: 'ARG URY PRY FLK',
  venezuela: 'COL VEN ECU GUY SUR TTO',
  peru: 'PER BOL CHL',
  mexico: 'MEX GTM BLZ SLV HND NIC CRI PAN CUB HTI DOM JAM PRI BHS',
  groenlandia: 'GRL',
  islandia: 'ISL',
  inglaterra: 'GBR IRL IMN',
  suecia: 'SWE NOR FIN ALD',
  alemanha: 'DEU DNK NLD BEL LUX CHE AUT LIE CZE',
  franca: 'ESP PRT ITA AND MCO SMR VAT MLT GIB',
  polonia: 'POL SVK HUN ROU BGR SVN HRV BIH SRB KOS MNE MKD ALB GRC',
  moscou: 'UKR BLR LTU LVA EST MDA',
  argelia: 'DZA MAR SAH TUN MRT MLI NER NGA SEN GMB GNB GIN SLE LBR CIV GHA TGO BEN BFA',
  egito: 'EGY LBY',
  congo: 'COD COG GAB GNQ CMR CAF RWA BDI AGO',
  sudao: 'SDN SDS ETH ERI DJI SOM SOL KEN UGA TCD TZA',
  madagascar: 'MDG',
  africa_do_sul: 'ZAF NAM BWA ZWE MOZ ZMB MWI LSO SWZ',
  oriente_medio: 'TUR SYR LBN ISR PSX JOR IRQ SAU YEM OMN ARE QAT KWT BHR IRN GEO ARM AZE CYP CYN WSB ESB',
  aral: 'KAZ KAB UZB TKM KGZ TJK AFG',
  mongolia: 'MNG',
  china: 'CHN TWN HKG MAC PRK KOR',
  india: 'IND PAK NPL BTN BGD LKA KAS',
  japao: 'JPN',
  vietna: 'VNM LAO KHM THA MMR SGP',
  borneu: 'BRN PHL',
  sumatra: 'TLS',
  nova_guine: 'PNG SLB',
  australia: 'AUS NZL',
};

/** Países repartidos por mais de um território (código ISO 3166-2). */
const PROVINCES = {
  venezuela: 'FR-GF',
  alasca: 'US-AK',
  vancouver: 'CA-BC CA-AB CA-SK',
  mackenzie: 'CA-YT CA-NT CA-NU',
  ottawa: 'CA-MB CA-ON',
  labrador: 'CA-QC CA-NL CA-NB CA-NS CA-PE',
  california: 'US-CA US-NV US-OR US-WA US-ID US-MT US-WY US-UT US-CO US-AZ US-NM US-ND US-SD US-NE',
  omsk: 'RU-SVE RU-CHE RU-KGN RU-TYU RU-KHM RU-YAN RU-OMS RU-TOM RU-NVS RU-ALT RU-AL RU-KEM',
  dudinka: 'RU-KYA RU-KK RU-TY',
  siberia: 'RU-SA',
  tchita: 'RU-IRK RU-BU RU-ZAB',
  vladivostok: 'RU-AMU RU-YEV RU-KHA RU-PRI RU-SAK RU-MAG RU-KAM RU-CHU',
  borneu: 'MY-12 MY-13 MY-15 ID-KI ID-KB ID-KT ID-KS ID-SN ID-SG ID-ST ID-GO ID-SA ID-SR',
  nova_guine: 'ID-PA ID-PB ID-MA ID-MU',
};
/** O que sobra de cada país repartido; `null` exclui (Havai, ultramar francês). */
const REMAINDER = { USA: 'nova_york', RUS: 'moscou', IDN: 'sumatra', MYS: 'vietna', FRA: 'franca', CAN: null };
const EXCLUDED_PROVINCES = new Set(['US-HI', 'FR-MQ', 'FR-GP', 'FR-RE', 'FR-YT']);

const invert = (table) => new Map(Object.entries(table).flatMap(([id, codes]) => codes.split(' ').map((c) => [c, id])));
const byCountry = invert(COUNTRIES);
const byProvince = invert(PROVINCES);

function territoryOf({ adm0_a3: country, iso_3166_2: province }) {
  if (EXCLUDED_PROVINCES.has(province)) return null;
  return byProvince.get(province) ?? byCountry.get(country) ?? REMAINDER[country] ?? null;
}

const RAD = Math.PI / 180;
const edge = geoNaturalEarth1Raw(Math.PI, 0)[0];
const scale = WIDTH / (2 * edge);
const top = geoNaturalEarth1Raw(0, NORTH * RAD)[1];
const project = ([lon, lat]) => {
  const [x, y] = geoNaturalEarth1Raw((lon - CENTRAL_MERIDIAN) * RAD, lat * RAD);
  return [(x + edge) * scale, (top - y) * scale];
};
const HEIGHT = Math.ceil(project([CENTRAL_MERIDIAN, SOUTH])[1]);

const ringArea = (ring) => {
  let sum = 0;
  for (let i = 1; i < ring.length; i++) sum += ring[i - 1][0] * ring[i][1] - ring[i][0] * ring[i - 1][1];
  return Math.abs(sum / 2);
};

const source = process.argv[2];
if (!source) throw new Error('Indicar o caminho do ficheiro ne_10m_admin_1_states_provinces.geojson.');

const collections = {};
for (const { properties, geometry } of JSON.parse(readFileSync(source, 'utf8')).features) {
  const id = territoryOf(properties);
  if (!id || !geometry) continue;
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  const kept = polygons.flatMap((polygon) => {
    const lons = polygon[0].map((p) => p[0]);
    const west = Math.min(...lons);
    const east = Math.max(...lons);
    if (id === 'alasca' && west > 0) return []; // Aleutas a leste do antimeridiano
    const shift = id === 'vladivostok' && east < 0 ? 360 : 0;
    if (west + shift < CENTRAL_MERIDIAN - 180 || east + shift > CENTRAL_MERIDIAN + 180) return [];
    return [polygon.map((ring) => ring.map(([lon, lat]) => project([lon + shift, lat])))];
  });
  if (kept.length) (collections[id] ??= []).push({ type: 'MultiPolygon', coordinates: kept });
}

const objects = Object.fromEntries(
  Object.entries(collections).map(([id, geometries]) => [id, { type: 'GeometryCollection', geometries }]),
);
const topo = simplify(presimplify(topology(objects, 2e5)), MIN_TRIANGLE_AREA);

const round = (n) => Math.round(n * 10) / 10;
const territories = {};
/** Pontos de costa das massas principais, para traçar as rotas marítimas. */
const coasts = {};
for (const id of Object.keys(objects).sort()) {
  const merged = feature(topo, mergeArcs(topo, topo.objects[id].geometries)).geometry.coordinates
    .map((polygon) => polygon.filter((ring) => ringArea(ring) >= MIN_ISLAND_AREA))
    .filter((polygon) => polygon.length > 0)
    .sort((a, b) => ringArea(b[0]) - ringArea(a[0]));
  const rings = merged.flat().map((ring) => {
    const points = [];
    for (const [x, y] of ring) {
      const p = `${round(x)},${round(y)}`;
      if (points.at(-1) !== p) points.push(p);
    }
    if (points[0] === points.at(-1)) points.pop();
    return points;
  }).filter((points) => points.length > 2);
  const [x, y] = polylabel(merged[0], 0.5);
  coasts[id] = merged.filter((p) => ringArea(p[0]) >= ringArea(merged[0][0]) / 10).flatMap((p) => p[0]);
  const xs = merged[0][0].map((p) => p[0]);
  territories[id] = { path: rings.map((points) => `M${points.join('L')}Z`).join(''), x: round(x), y: round(y), width: round(Math.max(...xs) - Math.min(...xs)) };
}

function closestPoints(a, b) {
  let best = { distance: Infinity, points: [] };
  for (const p of a) {
    for (const q of b) {
      const distance = Math.hypot(p[0] - q[0], p[1] - q[1]);
      if (distance < best.distance) best = { distance, points: [...p, ...q] };
    }
  }
  return best.points.map(round);
}

const routes = CONNECTIONS.filter((c) => c.type === 'maritima').flatMap(({ from, to }) => {
  if ([from, to].sort().join() !== 'alasca,vladivostok') return [{ from, to, line: closestPoints(coasts[from], coasts[to]) }];
  // Dá a volta ao mundo: um troço até cada margem do mapa.
  const west = coasts.alasca.reduce((a, b) => (b[0] < a[0] ? b : a)).map(round);
  const east = coasts.vladivostok.reduce((a, b) => (b[0] > a[0] ? b : a)).map(round);
  return [
    { from, to, line: [...west, 0, west[1]] },
    { from, to, line: [...east, WIDTH, east[1]] },
  ];
});

const output = fileURLToPath(new URL('../src/map/geometry.ts', import.meta.url));
writeFileSync(output, `// Gerado por client/scripts/build-map-geometry.mjs. Não editar à mão.
// Contornos: Natural Earth 1:10m (domínio público), projeção Natural Earth, simplificados.
import type { TerritoryId } from '@war/shared';

export const MAP_WIDTH = ${WIDTH};
export const MAP_HEIGHT = ${HEIGHT};
/** Unidades do SVG por quilómetro ao longo do equador. */
export const UNITS_PER_KM_AT_EQUATOR = ${(WIDTH / 40075.017).toFixed(6)};

/** \`x\`, \`y\`: ponto interior mais afastado do contorno, onde assenta o marcador. \`width\`: largura da maior massa. */
export const GEOMETRY: Readonly<Record<TerritoryId, { path: string; x: number; y: number; width: number }>> = {
${Object.entries(territories).map(([id, t]) => `  ${id}: { x: ${t.x}, y: ${t.y}, width: ${t.width}, path: '${t.path}' },`).join('\n')}
};

/** Rotas marítimas em linha reta, \`[x1, y1, x2, y2]\`. */
export const SEA_ROUTES: readonly { from: TerritoryId; to: TerritoryId; line: readonly [number, number, number, number] }[] = [
${routes.map((r) => `  { from: '${r.from}', to: '${r.to}', line: [${r.line.join(', ')}] },`).join('\n')}
];
`);
console.log(`${Object.keys(territories).length} territórios, ${WIDTH}x${HEIGHT}`);
