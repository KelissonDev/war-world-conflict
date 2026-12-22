import type { Objective, Card, PlayerId } from '@war/shared';
import type { GameState } from './state.js';

const FORMAT = 1;

/** Forma JSON do estado, para persistência. Contém segredos: nunca enviar a clientes. */
export interface SerializedGame extends Omit<GameState, 'objectives' | 'hands' | 'eliminatedBy'> {
  readonly format: typeof FORMAT;
  readonly objectives: [PlayerId, Objective][];
  readonly hands: [PlayerId, readonly Card[]][];
  readonly eliminatedBy: [PlayerId, PlayerId][];
}

export function serializeGame(state: GameState): SerializedGame {
  return {
    ...state,
    format: FORMAT,
    objectives: [...state.objectives],
    hands: [...state.hands],
    eliminatedBy: [...state.eliminatedBy],
  };
}

export function deserializeGame({ format, ...data }: SerializedGame): GameState {
  if (format !== FORMAT) throw new Error(`Formato de partida guardada desconhecido: ${String(format)}.`);
  return {
    ...data,
    objectives: new Map(data.objectives),
    hands: new Map(data.hands),
    eliminatedBy: new Map(data.eliminatedBy),
  };
}
