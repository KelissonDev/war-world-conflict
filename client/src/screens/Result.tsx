import type { GameView, RoomView } from '@war/shared';
import { standings } from '../game/standings';
import { leaveRoom } from '../net/store';
import { Button, ColorDot, Screen } from '../ui';

export function Result({ room, view, onShowBoard }: { room: RoomView; view: GameView; onShowBoard: () => void }) {
  const { playerId, objective } = view.victory!;
  const won = playerId === room.me;
  const winner = room.members.find((m) => m.playerId === playerId)!;
  return (
    <Screen title={won ? 'Vitória' : 'Derrota'}>
      <section className="papel p-5">
        <p className="flex items-center gap-2 text-xl font-semibold">
          <ColorDot color={winner.color} />
          {won ? 'Venceste a partida' : `${winner.nickname} venceu a partida`} na rodada {view.turn.round}.
        </p>
        <p className="mt-3">{objective ? `Objetivo cumprido: ${objective.description}` : 'Foi o último jogador em jogo.'}</p>
        {!won && <p className="mt-2">O teu objetivo era: {view.me!.effectiveObjective.description}</p>}
      </section>
      <section>
        <h2 className="text-3xl">Resultado</h2>
        <table className="mt-3 w-full text-left">
          <thead className="text-sm text-caqui">
            <tr className="border-b border-oliva">
              <th className="py-2 font-normal">Jogador</th>
              <th className="py-2 text-right font-normal">Territórios</th>
              <th className="py-2 text-right font-normal">Exércitos</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {standings(room, view).map(({ member, territories, armies, eliminatedBy }) => (
              <tr key={member.playerId} className="border-b border-oliva">
                <td className="py-2">
                  <span className="flex items-center gap-2">
                    <ColorDot color={member.color} />
                    {member.nickname}
                    {member.playerId === room.me && ' (tu)'}
                  </span>
                  {eliminatedBy && <span className="text-sm text-caqui">Eliminado por {eliminatedBy}</span>}
                </td>
                <td className="py-2 text-right">{territories}</td>
                <td className="py-2 text-right">{armies}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <div className="flex flex-wrap gap-3">
        <Button variant="primary" onClick={leaveRoom}>
          Voltar ao início
        </Button>
        <Button onClick={onShowBoard}>Ver o tabuleiro</Button>
      </div>
    </Screen>
  );
}
