import { areAdjacent, type GameAction, type GameUpdate, type MapState, type RoomView, type TerritoryId } from '@war/shared';
import { useEffect, useState, type ReactNode } from 'react';
import { BattlePanel } from '../game/BattlePanel';
import { Chat } from '../game/Chat';
import { CommandCenter } from '../game/CommandCenter';
import { History } from '../game/History';
import type { Orders, PanelProps } from '../game/panel-props';
import { Participants } from '../game/Participants';
import { availableFor } from '../game/placement';
import { SituationBar } from '../game/SituationBar';
import { GEOMETRY, MAP_WIDTH } from '../map/geometry';
import { WorldMap } from '../map/WorldMap';
import { perform, type AppState } from '../net/store';
import { Result } from './Result';

const NO_ORDERS: Orders = { selected: null, target: null, placements: {}, moves: [] };
/** Tempo que o combate de outro jogador fica à vista. */
const BATTLE_VISIBLE_MS = 5000;

type Zone = 'comando' | 'jogadores' | 'relatorio' | 'chat';

interface Props extends Pick<AppState, 'log' | 'chat' | 'battle'> {
  room: RoomView;
  game: GameUpdate;
  connection: ReactNode;
}

export function Game({ room, game, log, chat, battle, connection }: Props) {
  const { view, version } = game;
  const { board, turn } = view;
  const [orders, setOrders] = useState(NO_ORDERS);
  const [sending, setSending] = useState(false);
  const [zone, setZone] = useState<Zone>('comando');
  const [reviewing, setReviewing] = useState(false);
  const myTurn = turn.playerId === room.me && !view.victory;
  const isMine = (id: TerritoryId) => board[id].ownerId === room.me;

  // Ao mudar de fase ou de jogador, os rascunhos deixam de fazer sentido.
  useEffect(() => setOrders(NO_ORDERS), [turn.phase, turn.playerId, turn.round]);
  useEffect(() => {
    if (turn.pendingConquest) setOrders({ ...NO_ORDERS, selected: turn.pendingConquest.from, target: turn.pendingConquest.to });
  }, [turn.pendingConquest]);

  const act = async (action: GameAction) => {
    setSending(true);
    const accepted = await perform('game:action', { actionId: crypto.randomUUID(), expectedVersion: version, action });
    setSending(false);
    if (accepted && action.type !== 'attack' && action.type !== 'tradeCards') setOrders(NO_ORDERS);
  };

  const select = (id: TerritoryId | null) => {
    if (turn.pendingConquest && myTurn) return;
    const { selected } = orders;
    if (!id) return setOrders({ ...orders, selected: null, target: null });
    if (myTurn && (turn.phase === 'reforco' || turn.phase === 'troca_final') && selected === id && isMine(id)) {
      // Segundo toque no mesmo território: coloca mais um exército.
      if (availableFor(id, orders.placements, turn.reinforcements) > 0) {
        setOrders({ ...orders, placements: { ...orders.placements, [id]: (orders.placements[id] ?? 0) + 1 } });
      }
      return;
    }
    const canTarget = myTurn && selected && isMine(selected) && areAdjacent(selected, id);
    if (canTarget && ((turn.phase === 'ataque' && !isMine(id)) || (turn.phase === 'remanejamento' && isMine(id)))) {
      return setOrders({ ...orders, target: id });
    }
    setOrders({ ...orders, selected: id, target: null });
  };

  // O combate de outros desaparece ao fim de um tempo; o nosso fica enquanto o alvo estiver escolhido.
  const [recent, setRecent] = useState(battle);
  useEffect(() => {
    setRecent(battle);
    if (!battle) return;
    const timer = setTimeout(() => setRecent(null), BATTLE_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [battle]);
  const { selected, target } = orders;
  const planned = myTurn && turn.phase === 'ataque' && selected && target ? { from: selected, to: target } : null;
  const front = planned ?? (recent && !myTurn ? { from: recent.event.from, to: recent.event.to } : null);
  const lastHere = battle && front && battle.event.from === front.from && battle.event.to === front.to ? battle : null;

  if (view.victory && !reviewing) return <Result room={room} view={view} onShowBoard={() => setReviewing(true)} />;

  const panel: PanelProps = { room, view, orders, onOrders: setOrders, onAct: act, myTurn, sending };
  const zones: [Zone, string][] = [
    ['comando', 'Comando'],
    ['jogadores', 'Jogadores'],
    ['relatorio', 'Relatório'],
  ];
  if (room.mode === 'multiplayer') zones.push(['chat', 'Chat']);
  // Em ecrãs pequenos vê-se uma zona de cada vez; a partir de lg estão todas à vista.
  const shown = (id: Zone) => (zone === id ? '' : 'max-lg:hidden');

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SituationBar room={room} view={view} myTurn={myTurn} connection={connection} />
      <div className="flex min-h-0 flex-1 flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-[minmax(0,1fr)_14rem]">
        <main className="relative flex flex-col max-lg:shrink-0 lg:min-h-0">
          <div className={`lg:min-h-0 lg:flex-1 ${front ? 'max-lg:h-[30dvh]' : 'max-lg:h-[42dvh]'}`}>
            <WorldMap
              territories={withOrders(board, orders)}
              players={view.players}
              selected={selected}
              target={target}
              battle={recent && { from: recent.event.from, to: recent.event.to, key: recent.version }}
              onSelect={select}
            />
          </div>
          {front && (
            // No lado oposto ao do combate, para não o tapar.
            <div className={`lg:absolute lg:bottom-3 ${GEOMETRY[front.from].x + GEOMETRY[front.to].x < MAP_WIDTH ? 'lg:right-3' : 'lg:left-3'}`}>
              <BattlePanel {...panel} {...front} battle={lastHere} />
            </div>
          )}
        </main>

        <nav aria-label="Zonas" className="flex border-y border-oliva lg:hidden">
          {zones.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={zone === id}
              onClick={() => setZone(id)}
              className={`min-h-11 flex-1 text-sm ${zone === id ? 'bg-latao font-semibold text-carvao' : 'bg-oliva-escuro'}`}
            >
              {label}
            </button>
          ))}
        </nav>

        <aside aria-label="Centro de Comando" className={`min-h-0 flex-1 overflow-y-auto border-oliva bg-oliva-escuro lg:row-span-2 lg:border-l ${shown('comando')}`}>
          <CommandCenter {...panel} />
        </aside>

        <div className={`min-h-0 flex-1 bg-oliva-escuro lg:grid lg:auto-cols-fr lg:grid-flow-col lg:border-t lg:border-oliva ${zone === 'comando' ? 'max-lg:hidden' : ''}`}>
          <ZoneSection title="Jogadores" className={shown('jogadores')}>
            <Participants room={room} view={view} />
          </ZoneSection>
          <ZoneSection title="Relatório de guerra" className={shown('relatorio')}>
            <History room={room} log={log} />
          </ZoneSection>
          {room.mode === 'multiplayer' && (
            <ZoneSection title="Chat" className={shown('chat')} fill>
              <Chat messages={chat} me={room.me} />
            </ZoneSection>
          )}
        </div>
      </div>
    </div>
  );
}

/** `fill`: o conteúdo trata do próprio deslocamento. */
function ZoneSection({ title, className, fill = false, children }: { title: string; className: string; fill?: boolean; children: ReactNode }) {
  return (
    <section className={`flex h-full min-h-0 flex-col border-oliva px-4 py-2 lg:not-first:border-l ${className}`}>
      <h2 className="text-xl">{title}</h2>
      {fill ? children : <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>}
    </section>
  );
}

/** O tabuleiro com os reforços e deslocamentos ainda por confirmar. */
function withOrders(board: GameUpdate['view']['board'], { placements, moves }: Orders): MapState {
  const change: Partial<Record<TerritoryId, number>> = { ...placements };
  for (const { from, to, armies } of moves) {
    change[from] = (change[from] ?? 0) - armies;
    change[to] = (change[to] ?? 0) + armies;
  }
  return Object.fromEntries(
    Object.entries(board).map(([id, t]) => [id, { ...t, armyCount: t.armyCount + (change[id as TerritoryId] ?? 0) }]),
  ) as unknown as MapState;
}
