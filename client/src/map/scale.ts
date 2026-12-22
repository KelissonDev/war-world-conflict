import { UNITS_PER_KM_AT_EQUATOR } from './geometry';

/** Maior distância "redonda" (1, 2 ou 5 × 10ⁿ km) que cabe em `maxPixels`. */
export function scaleBar(pixelsPerUnit: number, maxPixels: number): { km: number; pixels: number } {
  const pixelsPerKm = pixelsPerUnit * UNITS_PER_KM_AT_EQUATOR;
  const limit = maxPixels / pixelsPerKm;
  const power = 10 ** Math.floor(Math.log10(limit));
  const km = [5, 2, 1].find((step) => step * power <= limit)! * power;
  return { km, pixels: km * pixelsPerKm };
}
