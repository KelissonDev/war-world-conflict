import type { PlayerColor } from '@war/shared';
import { MARKER_RADIUS, markerTier, type MarkerTier } from './markers';
import { PLAYER_STYLES } from './theme';

/** Silhuetas numa caixa de 24×14 com a base em y = 0. */
const SILHOUETTES: Record<MarkerTier, string> = {
  1: 'M-2.6,-11a2.6,2.6 0 1,1 5.2,0a2.6,2.6 0 1,1 -5.2,0ZM-4.5,0L-3.5,-7.6H3.5L4.5,0Z',
  5: 'M-8,-6L6,-13L7.4,-10.4L-1,-5.6L4,0H-9Z',
  10: 'M-6,-6V-11H4V-9.6H12V-7.8H4V-6H9L11,-3L9,0H-9L-11,-3L-9,-6Z',
  20: 'M-11,0V-14H-7V-11H-3.5V-14H3.5V-11H7V-14H11V0Z',
};

interface Props {
  armyCount: number;
  color: PlayerColor;
  /** Junta as iniciais da cor, para quem não as distingue. */
  showInitials?: boolean;
}

/** Marcador militar centrado na origem; tamanho e silhueta crescem com o escalão. */
export function ArmyMarker({ armyCount, color, showInitials = false }: Props) {
  const tier = markerTier(armyCount);
  if (tier === null) return null;
  const r = MARKER_RADIUS[tier];
  const { fill, text, initials } = PLAYER_STYLES[color];
  return (
    <g data-tier={tier} stroke={text} fill={fill}>
      <path d={SILHOUETTES[tier]} transform={`translate(0 ${-r * 0.75}) scale(${r / 11})`} strokeWidth={0.8} />
      <circle r={r} strokeWidth={1.2} />
      <text
        fill={text}
        stroke="none"
        fontSize={r * (armyCount > 99 ? 0.8 : 1.1)}
        fontWeight={700}
        textAnchor="middle"
        dominantBaseline="central"
      >
        {armyCount}
      </text>
      {showInitials && (
        <g transform={`translate(${r + 5} ${-r * 0.3})`}>
          <rect x={-7} y={-6} width={14} height={12} rx={2} strokeWidth={0.8} />
          <text fill={text} stroke="none" fontSize={9} fontWeight={700} textAnchor="middle" dominantBaseline="central">
            {initials}
          </text>
        </g>
      )}
    </g>
  );
}
