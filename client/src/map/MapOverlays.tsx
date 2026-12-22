import { CONTINENT_IDS, CONTINENTS } from '@war/shared';
import { ArmyMarker } from './ArmyMarker';
import { MARKER_LABELS, MARKER_TIERS } from './markers';
import { scaleBar } from './scale';
import { CONTINENT_COLORS, PALETTE } from './theme';
import { MAX_ZOOM } from './viewport';

const PANEL = 'bg-carvao/85 text-pergaminho';
const SCALE_BAR_MAX_PX = 120;

interface ControlsProps {
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onReset: () => void;
  onFocus: (() => void) | null;
}

export function MapControls({ zoom, onZoomIn, onZoomOut, onReset, onFocus }: ControlsProps) {
  const button = 'h-10 min-w-10 px-3 hover:bg-oliva-escuro disabled:opacity-40 disabled:hover:bg-transparent';
  return (
    <div className={`absolute top-3 left-3 flex items-stretch lg:flex-col overflow-hidden text-sm ${PANEL}`}>
      <button type="button" className={button} onClick={onZoomIn} disabled={zoom > MAX_ZOOM * 0.999} aria-label="Ampliar">
        +
      </button>
      <button type="button" className={button} onClick={onZoomOut} disabled={zoom < 1.001} aria-label="Reduzir">
        −
      </button>
      <button type="button" className={button} onClick={onReset}>
        Centralizar
      </button>
      {onFocus && (
        <button type="button" className={button} onClick={onFocus}>
          Ver território
        </button>
      )}
    </div>
  );
}

export function Compass() {
  return (
    <svg
      viewBox="-32 -38 64 72"
      role="img"
      aria-label="Bússola: o norte fica para cima"
      className="pointer-events-none absolute top-3 right-3 h-20 w-18 max-lg:hidden"
    >
      <circle r="20" fill={PALETTE.carvao} fillOpacity=".85" stroke={PALETTE.latao} />
      <path d="M0,-19L4,0H-4Z" fill={PALETTE.tijolo} stroke={PALETTE.pergaminho} strokeWidth=".6" />
      <path d="M0,19L4,0H-4Z" fill={PALETTE.pergaminho} />
      <path d="M-14,0L0,-2.5L14,0L0,2.5Z" fill={PALETTE.latao} />
      <g fill={PALETTE.pergaminho} stroke={PALETTE.carvao} strokeWidth="2" paintOrder="stroke" fontSize="10" fontWeight="700" textAnchor="middle" dominantBaseline="central">
        <text y="-29">N</text>
        <text y="28">S</text>
        <text x="27">E</text>
        <text x="-27">O</text>
      </g>
    </svg>
  );
}

export function ScaleBar({ pixelsPerUnit }: { pixelsPerUnit: number }) {
  const { km, pixels } = scaleBar(pixelsPerUnit, SCALE_BAR_MAX_PX);
  return (
    <div className="pointer-events-none absolute right-3 bottom-3 text-xs text-pergaminho">
      <p className="text-right [text-shadow:0_0_3px_var(--color-carvao)]">{km.toLocaleString('pt')} km no equador</p>
      <div className="mt-1 ml-auto h-1.5 border-x-2 border-b-2 border-pergaminho" style={{ width: pixels }} />
    </div>
  );
}

export function MapLegend() {
  return (
    <details open={false} className={`absolute bottom-3 left-3 max-h-[60%] overflow-auto px-3 py-2 text-xs ${PANEL}`}>
      <summary className="cursor-pointer text-sm font-semibold">Legenda</summary>
      <ul className="mt-2 space-y-1">
        {CONTINENT_IDS.map((id) => (
          <li key={id} className="flex items-center gap-2">
            <span aria-hidden="true" className="size-3 border border-caqui" style={{ background: CONTINENT_COLORS[id] }} />
            {CONTINENTS[id].name}
            <span className="ml-auto pl-4 text-caqui">+{CONTINENTS[id].reinforcementBonus}</span>
          </li>
        ))}
        <li className="flex items-center gap-2 pt-1">
          <span aria-hidden="true" className="w-6 border-t-2 border-dashed border-pergaminho" />
          Ligação marítima
        </li>
      </ul>
      <ul className="mt-2 border-t border-oliva pt-1">
        {MARKER_TIERS.map((tier) => (
          <li key={tier} className="flex items-center gap-2">
            <svg viewBox="-18 -36 36 54" className="h-10 w-7" aria-hidden="true">
              <ArmyMarker armyCount={tier} color="branco" />
            </svg>
            {MARKER_LABELS[tier]}
          </li>
        ))}
      </ul>
    </details>
  );
}
