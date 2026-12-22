import type { Phase } from '@war/shared';
import type { ReactNode } from 'react';
import { PHASE_LABELS, SPEED_LABELS } from '../labels';
import { leaveRoom, perform } from '../net/store';
import { SettingsButton } from '../SettingsDialog';
import { Button, ColorDot, Select } from '../ui';
import type { PanelProps } from './panel-props';

const PHASES: readonly Phase[] = ['reforco', 'ataque', 'remanejamento'];

/** Zona do topo: de quem é a vez, em que fase, e os controlos da partida. */
export function SituationBar({ room, view, myTurn, connection }: Pick<PanelProps, 'room' | 'view' | 'myTurn'> & { connection: ReactNode }) {
  const { turn, victory } = view;
  const active = room.members.find((m) => m.playerId === (victory?.playerId ?? turn.playerId))!;
  const phases = turn.phase === 'troca_final' ? [...PHASES, turn.phase] : PHASES;
  return (
    <header className="flex flex-wrap items-center gap-x-2 gap-y-2 lg:gap-x-6 border-b border-oliva bg-oliva-escuro px-4 py-2">
      <div aria-live="polite">
        <h1 className="flex items-center gap-2 text-3xl">
          <ColorDot color={active.color} />
          {victory ? `${active.nickname} venceu` : myTurn ? 'A tua vez' : `Vez de ${active.nickname}`}
        </h1>
        <p className="text-sm text-caqui">
          Rodada {turn.round}
          {room.paused && ', em pausa'}
          {!victory && <span className="lg:hidden">, {PHASE_LABELS[turn.phase].toLowerCase()}</span>}
        </p>
      </div>
      {!victory && (
        <ol aria-label="Fases da jogada" className="hidden items-center gap-2 lg:flex">
          {phases.map((phase) => (
            <li
              key={phase}
              aria-current={phase === turn.phase ? 'step' : undefined}
              className={`border-b-4 px-2 py-1 ${phase === turn.phase ? 'border-latao font-semibold' : 'border-oliva text-caqui'}`}
            >
              {PHASE_LABELS[phase]}
            </li>
          ))}
        </ol>
      )}
      <div className="ml-auto flex flex-wrap items-center gap-2 max-lg:contents">
        {connection}
        {room.mode === 'single' && !victory && (
          <>
            <div className="w-28">
              <Select label="Velocidade dos bots" value={room.speed} options={SPEED_LABELS} onChange={(speed) => perform('solo:speed', { speed })} />
            </div>
            <Button onClick={() => perform('solo:pause', { paused: !room.paused })}>{room.paused ? 'Continuar' : 'Pausar'}</Button>
          </>
        )}
        <SettingsButton />
        <Button title={room.mode === 'multiplayer' && !victory ? 'Um bot joga por ti até voltares' : undefined} onClick={leaveRoom}>
          {room.mode === 'single' && !victory ? 'Guardar e sair' : 'Sair'}
        </Button>
      </div>
    </header>
  );
}
