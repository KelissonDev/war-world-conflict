import type { ContinentId, PlayerColor } from '@war/shared';

/** Paleta da identidade 1939–1945. Os mesmos valores estão em index.css, como cores do Tailwind. */
export const PALETTE = {
  oliva: '#596447',
  olivaEscuro: '#343D31',
  caqui: '#C7B58D',
  pergaminho: '#D9C9A5',
  couro: '#493A2C',
  carvao: '#252927',
  aco: '#536D85',
  tijolo: '#8C3937',
  latao: '#B69A61',
} as const;

/** Escolhidas para que continentes com fronteira terrestre tenham sempre luminosidades diferentes. */
export const CONTINENT_COLORS: Record<ContinentId, string> = {
  america_do_sul: PALETTE.olivaEscuro,
  america_do_norte: PALETTE.latao,
  europa: PALETTE.pergaminho,
  africa: PALETTE.couro,
  asia: PALETTE.oliva,
  oceania: PALETTE.tijolo,
};

/** Exércitos: cores vivas fora da paleta, para se distinguirem de qualquer continente. */
export const PLAYER_STYLES: Record<PlayerColor, { fill: string; text: string; initials: string }> = {
  branco: { fill: '#f5f5f0', text: '#1c1917', initials: 'B' },
  preto: { fill: '#1c1917', text: '#f5f5f0', initials: 'P' },
  vermelho: { fill: '#c81e1e', text: '#ffffff', initials: 'Vm' },
  azul: { fill: '#1d4ed8', text: '#ffffff', initials: 'Az' },
  amarelo: { fill: '#facc15', text: '#1c1917', initials: 'Am' },
  verde: { fill: '#15803d', text: '#ffffff', initials: 'Vd' },
};
