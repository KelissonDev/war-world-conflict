import { DUEL_PLAYERS, MAX_PLAYERS, TERRITORY_IDS, type Board, type Player, type PlayerId, type TerritoryId } from '@war/shared';
import { RuleViolation } from '../errors.js';
import { rollDice, shuffle, type RandomInt } from '../random.js';

export function assertValidPlayers(players: readonly Player[]): void {
  const distinct = (values: string[]) => new Set(values).size === players.length;
  if (players.length < DUEL_PLAYERS || players.length > MAX_PLAYERS) {
    throw new RuleViolation('INVALID_PLAYERS', `Uma partida tem ${DUEL_PLAYERS} a ${MAX_PLAYERS} jogadores.`);
  }
  if (!distinct(players.map((p) => p.id)) || !distinct(players.map((p) => p.color))) {
    throw new RuleViolation('INVALID_PLAYERS', 'Cada jogador precisa de identificador e cor únicos.');
  }
}

/** Cada jogador lança um dado; o maior distribui. Empates no topo relançam entre si. */
export function chooseDealer(playerIds: readonly PlayerId[], random: RandomInt): PlayerId {
  let contenders = [...playerIds];
  while (contenders.length > 1) {
    const rolls = rollDice(contenders.length, random);
    const highest = Math.max(...rolls);
    contenders = contenders.filter((_, i) => rolls[i] === highest);
  }
  const dealer = contenders[0];
  if (dealer === undefined) throw new RuleViolation('INVALID_PLAYERS', 'Não há jogadores.');
  return dealer;
}

export interface InitialDeal {
  board: Board;
  /** Quem joga a seguir ao que recebeu a última carta. */
  firstPlayerId: PlayerId;
}

/**
 * Distribui os 42 territórios um a um, a começar pelo distribuidor, com 1 exército em cada.
 * `players` está na ordem da mesa (sentido horário).
 */
export function dealTerritories(players: readonly Player[], dealerId: PlayerId, random: RandomInt): InitialDeal {
  assertValidPlayers(players);
  const dealerIndex = players.findIndex((p) => p.id === dealerId);
  if (dealerIndex < 0) throw new RuleViolation('INVALID_PLAYERS', 'O distribuidor não está na partida.');

  const receiver = (n: number) => players[(dealerIndex + n) % players.length]!.id;
  const entries = shuffle(TERRITORY_IDS, random).map(
    (id, n): [TerritoryId, Board[TerritoryId]] => [id, { ownerId: receiver(n), armyCount: 1 }],
  );
  return {
    board: Object.fromEntries(entries) as Board,
    firstPlayerId: receiver(entries.length),
  };
}
