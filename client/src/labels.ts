import type { Difficulty, Personality, Phase, PlayerColor, Speed } from '@war/shared';

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  facil: 'Fácil',
  normal: 'Normal',
  dificil: 'Difícil',
  muito_dificil: 'Muito Difícil',
};
export const PERSONALITY_LABELS: Record<Personality, string> = {
  equilibrada: 'Equilibrada',
  agressiva: 'Agressiva',
  defensiva: 'Defensiva',
  expansionista: 'Expansionista',
};
export const SPEED_LABELS: Record<Speed, string> = { rapida: 'Rápida', normal: 'Normal', lenta: 'Lenta' };
export const COLOR_LABELS: Record<PlayerColor, string> = {
  branco: 'Branco',
  preto: 'Preto',
  vermelho: 'Vermelho',
  azul: 'Azul',
  amarelo: 'Amarelo',
  verde: 'Verde',
};
export const PHASE_LABELS: Record<Phase, string> = {
  reforco: 'Reforços',
  ataque: 'Ataques',
  remanejamento: 'Remanejamento',
  troca_final: 'Troca final de cartas',
};
