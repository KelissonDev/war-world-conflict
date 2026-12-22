import { TERRITORIES, type ContinentId, type Placement, type Reinforcements, type TerritoryId } from '@war/shared';

export type Draft = Readonly<Partial<Record<TerritoryId, number>>>;

const sum = (values: Iterable<number>) => [...values].reduce((a, b) => a + b, 0);

export function totalToPlace({ free, byContinent }: Reinforcements): number {
  return free + sum(Object.values(byContinent));
}

export function placedIn(draft: Draft): number {
  return sum(Object.values(draft));
}

/** Quantos exércitos ainda cabem num território sem gastar os reservados a outros continentes. */
export function availableFor(territory: TerritoryId, draft: Draft, reinforcements: Reinforcements): number {
  const continent = TERRITORIES[territory].continentId;
  const placed = (id: ContinentId) =>
    sum((Object.entries(draft) as [TerritoryId, number][]).filter(([t]) => TERRITORIES[t].continentId === id).map(([, n]) => n));
  const reserved = (Object.entries(reinforcements.byContinent) as [ContinentId, number][])
    .filter(([id]) => id !== continent)
    .map(([id, bonus]) => Math.max(0, bonus - placed(id)));
  return totalToPlace(reinforcements) - placedIn(draft) - sum(reserved);
}

export function toPlacements(draft: Draft): Placement[] {
  return (Object.entries(draft) as [TerritoryId, number][]).filter(([, armies]) => armies > 0).map(([territory, armies]) => ({ territory, armies }));
}
