import { TerritoryPanel } from '../map/TerritoryPanel';
import { ActionPanel } from './ActionPanel';
import { Hand } from './Hand';
import type { PanelProps } from './panel-props';

/** Zona de comando: a ordem a dar, o objetivo secreto, as cartas e o território selecionado. */
export function CommandCenter(props: PanelProps) {
  const { room, view, orders, onOrders, myTurn } = props;
  const { turn, victory } = view;
  const me = view.me!;
  const ownerId = orders.selected && view.board[orders.selected].ownerId;
  const activeName = room.members.find((m) => m.playerId === turn.playerId)!.nickname;

  return (
    <div className="space-y-6 p-4">
      <h2 className="text-3xl">Centro de Comando</h2>
      {myTurn && !room.paused ? (
        <ActionPanel {...props} />
      ) : (
        <p className="text-caqui">{victory ? 'A partida terminou.' : room.paused ? 'A partida está em pausa.' : `À espera de ${activeName}.`}</p>
      )}

      <section className="papel p-4">
        <h3 className="text-sm">O teu objetivo secreto</h3>
        <p className="mt-1 font-semibold">{me.effectiveObjective.description}</p>
        {me.objective.id !== me.effectiveObjective.id && <p className="mt-1 text-sm">Substitui: {me.objective.description}</p>}
      </section>

      <Hand {...props} />

      {orders.selected && (
        <section>
          <TerritoryPanel
            territories={view.board}
            selected={orders.selected}
            ownerName={room.members.find((m) => m.playerId === ownerId)!.nickname}
            onSelect={(id) => !turn.pendingConquest && onOrders({ ...orders, selected: id, target: null })}
          />
        </section>
      )}
    </div>
  );
}
