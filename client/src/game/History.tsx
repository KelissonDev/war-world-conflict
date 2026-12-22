import type { RoomView } from '@war/shared';
import type { AppState } from '../net/store';
import { describeEvent } from './describe-event';

/** Histórico comum a todos os jogadores, com o mais recente primeiro. */
export function History({ room, log }: { room: RoomView; log: AppState['log'] }) {
  const name = (id: string) => room.members.find((m) => m.playerId === id)!.nickname;
  return (
    <ol role="log" aria-label="Relatório de guerra" className="space-y-1 text-sm">
      {log.toReversed().map(({ id, event }) => (
        <li key={id} className={event.type === 'turnStarted' ? 'border-t border-oliva pt-1 text-caqui' : ''}>
          {describeEvent(event, name)}
        </li>
      ))}
      {log.length === 0 && <li className="text-caqui">Ainda não aconteceu nada.</li>}
    </ol>
  );
}
