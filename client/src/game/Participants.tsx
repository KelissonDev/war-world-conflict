import type { GameView, RoomView } from '@war/shared';
import { DIFFICULTY_LABELS, PERSONALITY_LABELS } from '../labels';
import { PresenceNote } from '../screens/PresenceNote';
import { ColorDot } from '../ui';
import { playerRows } from './standings';

export function Participants({ room, view }: { room: RoomView; view: GameView }) {
  const active = view.victory ? null : view.turn.playerId;
  return (
    <table className="w-full text-left text-sm">
      <thead className="sticky top-0 bg-oliva-escuro text-caqui">
        <tr>
          <th className="py-1 font-normal">Jogador</th>
          <th className="px-2 py-1 text-right font-normal">Territórios</th>
          <th className="px-2 py-1 text-right font-normal">Exércitos</th>
          <th className="py-1 text-right font-normal">Cartas</th>
        </tr>
      </thead>
      <tbody className="tabular-nums">
        {playerRows(room, view).map(({ member: m, territories, armies, cards, eliminatedBy }) => (
          <tr key={m.playerId} aria-current={m.playerId === active || undefined} className={`border-t border-oliva ${m.playerId === active ? 'bg-carvao font-semibold text-latao' : ''}`}>
            <td className="py-1">
              <span className="flex items-center gap-2">
                <ColorDot color={m.color} />
                {m.nickname}
                {m.playerId === room.me && ' (tu)'}
              </span>
              {m.bot && (
                <span className="block font-normal text-caqui">
                  {DIFFICULTY_LABELS[m.bot.difficulty]}, {PERSONALITY_LABELS[m.bot.personality].toLowerCase()}
                </span>
              )}
              {!eliminatedBy && <PresenceNote member={m} />}
            </td>
            {eliminatedBy ? (
              <td colSpan={3} className="text-right text-caqui">
                Eliminado por {eliminatedBy}
              </td>
            ) : (
              [territories, armies, cards].map((n, i) => (
                <td key={i} className="px-2 text-right last:pr-0">
                  {n}
                </td>
              ))
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
