import { WORLD_MAP } from './world-map.js';

export type ContinentId = (typeof WORLD_MAP.continents)[number]['id'];
export type TerritoryId = (typeof WORLD_MAP.territories)[number]['id'];
export type ConnectionType = 'terrestre' | 'maritima';

export interface Continent {
  readonly id: ContinentId;
  readonly name: string;
  /** Exércitos extra por possuir o continente inteiro no início da jogada. */
  readonly reinforcementBonus: number;
}
export interface Territory {
  readonly id: TerritoryId;
  readonly name: string;
  readonly continentId: ContinentId;
}
export interface Connection {
  readonly from: TerritoryId;
  readonly to: TerritoryId;
  readonly type: ConnectionType;
}

const index = <T extends { readonly id: string }>(items: readonly T[]) =>
  Object.fromEntries(items.map((item) => [item.id, item])) as Record<T['id'], T>;

export const CONTINENT_IDS: readonly ContinentId[] = WORLD_MAP.continents.map((c) => c.id);
export const TERRITORY_IDS: readonly TerritoryId[] = WORLD_MAP.territories.map((t) => t.id);
export const CONTINENTS: Readonly<Record<ContinentId, Continent>> = index<Continent>(WORLD_MAP.continents);
export const TERRITORIES: Readonly<Record<TerritoryId, Territory>> = index<Territory>(WORLD_MAP.territories);
export const CONNECTIONS: readonly Connection[] = WORLD_MAP.connections;

const neighbours = new Map<TerritoryId, Map<TerritoryId, ConnectionType>>(
  TERRITORY_IDS.map((id) => [id, new Map()]),
);
for (const { from, to, type } of CONNECTIONS) {
  neighbours.get(from)!.set(to, type);
  neighbours.get(to)!.set(from, type);
}

export function territoriesOf(continent: ContinentId): TerritoryId[] {
  return TERRITORY_IDS.filter((id) => TERRITORIES[id].continentId === continent);
}

export function neighboursOf(id: TerritoryId): TerritoryId[] {
  return [...neighbours.get(id)!.keys()];
}

export function connectionBetween(a: TerritoryId, b: TerritoryId): ConnectionType | null {
  return neighbours.get(a)!.get(b) ?? null;
}

export function areAdjacent(a: TerritoryId, b: TerritoryId): boolean {
  return connectionBetween(a, b) !== null;
}
