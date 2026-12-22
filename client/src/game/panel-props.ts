import type { GameAction, GameView, Move, RoomView, TerritoryId } from '@war/shared';
import type { Draft } from './placement';

/** Ordem em preparação. Só existe no ecrã: nada muda na partida até o servidor a aceitar. */
export interface Orders {
  readonly selected: TerritoryId | null;
  readonly target: TerritoryId | null;
  readonly placements: Draft;
  readonly moves: readonly Move[];
}

export interface PanelProps {
  room: RoomView;
  view: GameView;
  orders: Orders;
  onOrders: (orders: Orders) => void;
  onAct: (action: GameAction) => void;
  myTurn: boolean;
  sending: boolean;
}
