export const MARKER_TIERS = [1, 5, 10, 20] as const;
export type MarkerTier = (typeof MARKER_TIERS)[number];

export const MARKER_LABELS: Record<MarkerTier, string> = {
  1: '1 a 4 exércitos',
  5: '5 a 9 exércitos',
  10: '10 a 19 exércitos',
  20: '20 ou mais exércitos',
};

/** Raio em píxeis. */
export const MARKER_RADIUS: Record<MarkerTier, number> = { 1: 8, 5: 10, 10: 12.5, 20: 15.5 };

/** Escalão do marcador; `null` se não houver exércitos. */
export function markerTier(armyCount: number): MarkerTier | null {
  return MARKER_TIERS.findLast((tier) => armyCount >= tier) ?? null;
}
