import { observable } from './observable';

export type Motion = 'completa' | 'reduzida' | 'desligada';
export type TextSize = 'normal' | 'grande' | 'muito_grande';

export interface Settings {
  readonly motion: Motion;
  readonly textSize: TextSize;
  readonly highContrast: boolean;
  /** Mostrar as iniciais da cor junto de cada exército. */
  readonly initials: boolean;
  readonly muted: boolean;
  /** Volumes de 0 a 1. */
  readonly master: number;
  readonly effects: number;
  readonly ambience: number;
}

/** Fator aplicado ao texto do mapa, que é desenhado em píxeis. Igual ao de index.css. */
export const TEXT_SCALE: Record<TextSize, number> = { normal: 1, grande: 1.15, muito_grande: 1.3 };

const KEY = 'war.settings';

function defaults(): Settings {
  const reduce = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const contrast = globalThis.matchMedia?.('(prefers-contrast: more)').matches ?? false;
  return {
    motion: reduce ? 'reduzida' : 'completa',
    textSize: 'normal',
    highContrast: contrast,
    initials: false,
    muted: false,
    master: 0.7,
    effects: 0.7,
    ambience: 0,
  };
}

/** Junta o que foi guardado aos valores por omissão, ignorando o que não tiver o tipo esperado. */
export function parseSettings(stored: string | null, base: Settings): Settings {
  try {
    const saved: unknown = JSON.parse(stored ?? '{}');
    if (typeof saved !== 'object' || saved === null) return base;
    const allowed: Partial<Record<keyof Settings, readonly unknown[]>> = {
      motion: ['completa', 'reduzida', 'desligada'],
      textSize: Object.keys(TEXT_SCALE),
    };
    const valid = Object.entries(saved).filter(([key, value]) => {
      if (!(key in base) || typeof value !== typeof base[key as keyof Settings]) return false;
      if (typeof value === 'number') return value >= 0 && value <= 1;
      return allowed[key as keyof Settings]?.includes(value) ?? true;
    });
    return { ...base, ...Object.fromEntries(valid) };
  } catch {
    return base;
  }
}

export const settings = observable<Settings>(parseSettings(globalThis.localStorage?.getItem(KEY) ?? null, defaults()));
export const useSettings = settings.use;

/** Aplica ao documento e guarda a cada alteração. */
export function startSettings(): void {
  const apply = () => {
    const { motion, textSize, highContrast } = settings.get();
    Object.assign(document.documentElement.dataset, { motion, text: textSize, contrast: highContrast ? 'alto' : 'normal' });
  };
  apply();
  settings.subscribe(() => {
    apply();
    localStorage.setItem(KEY, JSON.stringify(settings.get()));
  });
}
