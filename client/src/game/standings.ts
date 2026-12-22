import { TERRITORY_IDS, type GameView, type MemberView, type RoomView } from '@war/shared';

export interface Standing {
  readonly member: MemberView;
  readonly territories: number;
  readonly armies: number;
  readonly cards: number;
  /** Apelido de quem o eliminou. */
  readonly eliminatedBy: string | null;
}

/** Vencedor primeiro, depois por territórios e exércitos. */
export function standings(room: RoomView, view: GameView): Standing[] {
  return playerRows(room, view).toSorted(
    (a, b) =>
      Number(b.member.playerId === view.victory?.playerId) - Number(a.member.playerId === view.victory?.playerId) ||
      b.territories - a.territories ||
      b.armies - a.armies,
  );
}

/** Pela ordem da mesa. */
export function playerRows(room: RoomView, view: GameView): Standing[] {
  return room.members.map((member) => {
    const player = view.players.find((p) => p.id === member.playerId)!;
    const owned = TERRITORY_IDS.filter((id) => view.board[id].ownerId === member.playerId);
    return {
      member,
      territories: owned.length,
      armies: owned.reduce((sum, id) => sum + view.board[id].armyCount, 0),
      cards: player.cardCount,
      eliminatedBy: room.members.find((m) => m.playerId === player.eliminatedBy)?.nickname ?? null,
    };
  });
}
