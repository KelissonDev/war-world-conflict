import type { TerritoryId } from '@war/shared';
import { useState } from 'react';
import { Button } from '../ui';
import type { PanelProps } from './panel-props';
import { shortName } from './describe-event';
import { availableFor, placedIn, toPlacements, totalToPlace } from './placement';

export function ActionPanel(props: PanelProps) {
  const { phase, pendingConquest, reinforcements } = props.view.turn;
  if (pendingConquest) return <p>Decide no Painel de Batalha quantos exércitos avançam.</p>;
  if (phase === 'ataque') return <Attack {...props} />;
  if (phase === 'remanejamento') return <Move {...props} />;
  if (phase === 'troca_final' && reinforcements.free === 0) {
    return (
      <section>
        <p>Podes trocar cartas antes de terminar. Não podes ficar com mais de 5.</p>
        <Button variant="primary" className="mt-2 w-full" disabled={props.sending} onClick={() => props.onAct({ type: 'endTurn' })}>
          Terminar jogada
        </Button>
      </section>
    );
  }
  return <Place {...props} />;
}

function Place({ view, room, orders, onOrders, onAct, sending }: PanelProps) {
  const { reinforcements } = view.turn;
  const { selected, placements } = orders;
  const total = totalToPlace(reinforcements);
  const left = total - placedIn(placements);
  const mine = selected && view.board[selected].ownerId === room.me ? selected : null;
  const available = mine ? availableFor(mine, placements, reinforcements) : 0;
  const add = (id: TerritoryId, n: number) => onOrders({ ...orders, placements: { ...placements, [id]: (placements[id] ?? 0) + n } });

  return (
    <section>
      <p>
        {left > 0 ? `Faltam colocar ${left} de ${total} exércitos.` : 'Todos os exércitos estão colocados.'}
        {Object.keys(reinforcements.byContinent).length > 0 && ' O bónus de cada continente fica nesse continente.'}
      </p>
      {mine ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="w-full font-semibold">{shortName(mine)}</span>
          <Button disabled={!placements[mine]} onClick={() => add(mine, -1)} aria-label="Retirar um">
            −1
          </Button>
          <Button disabled={available < 1} onClick={() => add(mine, 1)}>
            +1
          </Button>
          <Button disabled={available < 5} onClick={() => add(mine, 5)}>
            +5
          </Button>
          <Button disabled={available < 1} onClick={() => add(mine, available)}>
            Todos ({available})
          </Button>
        </div>
      ) : (
        <p className="mt-2 text-caqui">Seleciona um território teu no mapa.</p>
      )}
      <Button variant="primary" className="mt-3 w-full" disabled={left !== 0 || sending} onClick={() => onAct({ type: 'placeArmies', placements: toPlacements(placements) })}>
        Confirmar reforços
      </Button>
    </section>
  );
}

function Attack({ view, room, orders, onAct, sending }: PanelProps) {
  const { selected, target } = orders;
  const from = selected && view.board[selected].ownerId === room.me ? selected : null;
  return (
    <section>
      <p>
        {from && target
          ? 'Escolhe os dados no Painel de Batalha.'
          : from
            ? 'Escolhe um território inimigo vizinho.'
            : 'Escolhe um território teu com 2 ou mais exércitos.'}
      </p>
      <Button className="mt-3 w-full" disabled={sending} onClick={() => onAct({ type: 'endAttacks' })}>
        Terminar ataques
      </Button>
    </section>
  );
}

function Move({ view, room, orders, onOrders, onAct, sending }: PanelProps) {
  const { selected, target, moves } = orders;
  const [amount, setAmount] = useState(1);
  const from = selected && view.board[selected].ownerId === room.me ? selected : null;
  const leaving = moves.filter((m) => m.from === from).reduce((sum, m) => sum + m.armies, 0);
  // Só contam os exércitos que já lá estavam: os que chegam agora não se movem outra vez.
  const spare = from ? view.board[from].armyCount - 1 - leaving : 0;
  const armies = Math.min(amount, spare);
  return (
    <section>
      {from && target ? (
        <div>
          <p>
            De <strong>{shortName(from)}</strong> para <strong>{shortName(target)}</strong>
          </p>
          {spare > 0 ? (
            <div className="mt-2 flex items-center gap-3">
              <input type="range" min={1} max={spare} value={armies} aria-label="Exércitos a deslocar" className="flex-1 accent-latao" onChange={(e) => setAmount(Number(e.target.value))} />
              <span className="w-8 text-right">{armies}</span>
              <Button onClick={() => onOrders({ ...orders, target: null, moves: [...moves, { from, to: target, armies }] })}>Deslocar</Button>
            </div>
          ) : (
            <p className="mt-2 text-caqui">Não há exércitos disponíveis: um tem de ficar.</p>
          )}
        </div>
      ) : (
        <p>{from ? 'Escolhe um território teu vizinho.' : 'Se quiseres deslocar exércitos, escolhe a origem.'}</p>
      )}
      {moves.length > 0 && (
        <ul className="mt-3 text-sm text-caqui">
          {moves.map((m, i) => (
            <li key={i} className="flex items-center justify-between gap-2">
              {m.armies} de {shortName(m.from)} para {shortName(m.to)}
              <Button onClick={() => onOrders({ ...orders, moves: moves.filter((_, j) => j !== i) })}>Anular</Button>
            </li>
          ))}
        </ul>
      )}
      <Button variant="primary" className="mt-3 w-full" disabled={sending} onClick={() => onAct({ type: 'moveArmies', moves: [...moves] })}>
        {moves.length ? 'Confirmar e terminar jogada' : 'Terminar jogada'}
      </Button>
    </section>
  );
}
