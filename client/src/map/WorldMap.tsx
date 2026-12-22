import { TERRITORIES, TERRITORY_IDS, areAdjacent, type MapState, type Player, type PlayerColor, type TerritoryId } from '@war/shared';
import { TEXT_SCALE, useSettings } from '../settings';
import { COLOR_LABELS } from '../labels';
import { ArmyMarker } from './ArmyMarker';
import { GEOMETRY, SEA_ROUTES } from './geometry';
import { Compass, MapControls, MapLegend, ScaleBar } from './MapOverlays';
import { CONTINENT_COLORS, PALETTE } from './theme';
import { useViewport } from './useViewport';

interface Props {
  territories: MapState;
  players: readonly Player[];
  selected: TerritoryId | null;
  /** Segundo território de uma ordem: alvo de ataque ou destino. */
  target?: TerritoryId | null;
  /** Combate em destaque; `key` muda a cada combate para repetir a animação. */
  battle?: { from: TerritoryId; to: TerritoryId; key: number } | null;
  onSelect: (id: TerritoryId | null) => void;
}

const LABEL_FONT_PX = 11;
const LABEL_CHAR_PX = 6;

function territoryLabel(id: TerritoryId, state: MapState, color: PlayerColor | undefined): string {
  const { armyCount } = state[id];
  return !color ? TERRITORIES[id].name : `${TERRITORIES[id].name}, ${armyCount} ${armyCount === 1 ? 'exército' : 'exércitos'}, ${COLOR_LABELS[color].toLowerCase()}`;
}

export function WorldMap({ territories, players, selected, target = null, battle = null, onSelect }: Props) {
  const { ref, handlers, view, zoom, zoomIn, zoomOut, reset, focus } = useViewport();
  const { textSize, initials } = useSettings();
  const textScale = TEXT_SCALE[textSize];
  const labelFont = LABEL_FONT_PX * textScale;
  const colors = new Map(players.map((p) => [p.id, p.color]));
  const colorOf = (id: TerritoryId) => {
    const { ownerId } = territories[id];
    return ownerId === null ? undefined : colors.get(ownerId);
  };
  // Marcadores e nomes têm tamanho de ecrã; encolhem um pouco com o mapa afastado.
  const markerScale = Math.min(1.3, Math.max(0.65, view.scale)) * textScale;
  const onScreen = (id: TerritoryId) => ({
    x: view.x + GEOMETRY[id].x * view.scale,
    y: view.y + GEOMETRY[id].y * view.scale,
  });

  return (
    <div className="relative h-full w-full overflow-hidden bg-aco">
      <svg
        ref={ref}
        role="group"
        aria-label="Mapa-múndi. Setas para deslocar, + e − para ampliar, 0 para centralizar."
        className="h-full w-full cursor-grab touch-none select-none active:cursor-grabbing"
        {...handlers}
      >
        <rect width="100%" height="100%" fill="transparent" onClick={() => onSelect(null)} />
        <g transform={`translate(${view.x} ${view.y}) scale(${view.scale})`}>
          {SEA_ROUTES.map(({ from, to, line: [x1, y1, x2, y2] }) => (
            <line
              key={`${from}-${to}-${x2}`}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={selected === from || selected === to ? PALETTE.latao : PALETTE.pergaminho}
              strokeWidth={1.5}
              strokeDasharray="5 4"
              vectorEffect="non-scaling-stroke"
              pointerEvents="none"
            />
          ))}
          {TERRITORY_IDS.map((id) => {
            const isNeighbour = selected !== null && areAdjacent(selected, id);
            const dimmed = selected !== null && selected !== id && !isNeighbour;
            return (
              <path
                key={id}
                d={GEOMETRY[id].path}
                fillRule="evenodd"
                fill={CONTINENT_COLORS[TERRITORIES[id].continentId]}
                fillOpacity={dimmed ? 0.5 : 1}
                stroke={PALETTE.carvao}
                strokeWidth={1.1}
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
                role="button"
                tabIndex={0}
                aria-label={territoryLabel(id, territories, colorOf(id))}
                aria-pressed={selected === id}
                data-territory={id}
                className="cursor-pointer outline-none transition-[fill-opacity] hover:brightness-110 focus-visible:brightness-125"
                onClick={() => onSelect(id)}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' && event.key !== ' ') return;
                  event.preventDefault();
                  onSelect(id);
                }}
              />
            );
          })}
          <g fill="none" strokeLinejoin="round" pointerEvents="none">
            {[selected, target].map((id, i) => id && (
              <g key={i}>
                {/* Contorno escuro por baixo, para se ver sobre qualquer continente. */}
                <path d={GEOMETRY[id].path} stroke={PALETTE.carvao} strokeWidth={6} vectorEffect="non-scaling-stroke" />
                <path d={GEOMETRY[id].path} stroke={i === 0 ? PALETTE.pergaminho : PALETTE.tijolo} strokeWidth={2.5} vectorEffect="non-scaling-stroke" />
              </g>
            ))}
          </g>
          {battle && <BattleMark key={battle.key} from={battle.from} to={battle.to} />}
        </g>

        <g pointerEvents="none">
          {TERRITORY_IDS.map((id) => {
            const { armyCount } = territories[id];
            const color = colorOf(id);
            const { x, y } = onScreen(id);
            const lines = TERRITORIES[id].name.split('/');
            const longest = Math.max(...lines.map((line) => line.length));
            // Nomes com muitas linhas precisam de mais espaço.
            const needed = longest * LABEL_CHAR_PX * textScale * Math.max(1, lines.length / 2);
            const showName = id === selected || GEOMETRY[id].width * view.scale > needed;
            const top = color ? 22 * markerScale : -((lines.length - 1) * labelFont) / 2;
            return (
              <g key={id} transform={`translate(${x} ${y})`}>
                {showName && (
                  <text
                    fontSize={labelFont}
                    fontWeight={600}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={PALETTE.carvao}
                    stroke={PALETTE.pergaminho}
                    strokeOpacity={0.9}
                    strokeWidth={3}
                    strokeLinejoin="round"
                    paintOrder="stroke"
                  >
                    {lines.map((line, i) => (
                      <tspan key={line} x={0} y={top + i * labelFont}>
                        {line}
                      </tspan>
                    ))}
                  </text>
                )}
                {color && (
                  <g transform={`scale(${markerScale})`}>
                    {/* A chave repete a animação quando os exércitos ou o dono mudam. */}
                    <g key={`${color}${armyCount}`} className="anim-pop">
                      <ArmyMarker armyCount={armyCount} color={color} showInitials={initials} />
                    </g>
                  </g>
                )}
              </g>
            );
          })}
        </g>
      </svg>

      <MapControls
        zoom={zoom}
        onZoomIn={zoomIn}
        onZoomOut={zoomOut}
        onReset={reset}
        onFocus={selected ? () => focus(GEOMETRY[selected]) : null}
      />
      <Compass />
      <ScaleBar pixelsPerUnit={view.scale} />
      <MapLegend />
    </div>
  );
}

/** Linha de ataque e clarão no território atacado. */
function BattleMark({ from, to }: { from: TerritoryId; to: TerritoryId }) {
  // Pelo mar segue a rota desenhada, que entre o Alasca e Vladivostok dá a volta ao mapa.
  const route = SEA_ROUTES.filter((r) => (r.from === from && r.to === to) || (r.from === to && r.to === from)).map((r) => r.line);
  const lines = route.length ? route : [[GEOMETRY[from].x, GEOMETRY[from].y, GEOMETRY[to].x, GEOMETRY[to].y] as const];
  return (
    <g pointerEvents="none">
      <path d={GEOMETRY[to].path} fill={PALETTE.tijolo} className="anim-flash" />
      {lines.map(([x1, y1, x2, y2]) => (
        <line
          key={`${x1}-${x2}`}
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          stroke={PALETTE.tijolo}
          strokeWidth={4}
          strokeDasharray="10 6"
          vectorEffect="non-scaling-stroke"
          className="anim-march"
        />
      ))}
    </g>
  );
}
