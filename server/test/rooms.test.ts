import { randomUUID } from 'node:crypto';
import { TERRITORY_IDS, territoriesOf, type BotProfile, type ContinentId, type GameAction, type PlayerColor } from '@war/shared';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { startLocalDatabase, type Database } from '../src/persistence/database.js';
import { RoomStore, VersionConflict } from '../src/persistence/room-store.js';
import { TestClient, startServer } from './client.js';

let database: Database;
let server: Awaited<ReturnType<typeof startServer>>;
const clients: TestClient[] = [];

const COLORS: PlayerColor[] = ['azul', 'vermelho', 'verde', 'preto', 'branco', 'amarelo'];
const EASY: BotProfile = { difficulty: 'facil', personality: 'equilibrada' };

async function connect(token?: string, ip?: string): Promise<TestClient> {
  const client = await TestClient.connect(server.url, token, ip);
  clients.push(client);
  return client;
}
async function restart(options?: Parameters<typeof startServer>[1]): Promise<void> {
  await server.app.close();
  server = await startServer(database, options);
}
/** Sala com `n` pessoas; a primeira é a anfitriã. */
async function lobby(n: number): Promise<TestClient[]> {
  const host = await connect();
  await host.ok('room:create', { actionId: randomUUID(), nickname: 'Jogador 0', color: COLORS[0]! });
  const others: TestClient[] = [];
  for (let i = 1; i < n; i++) {
    const guest = await connect();
    await guest.ok('room:join', { code: host.room!.code!, nickname: `Jogador ${i}`, color: COLORS[i]! });
    others.push(guest);
  }
  return [host, ...others];
}
async function match(n = 3): Promise<TestClient[]> {
  const players = await lobby(n);
  for (const guest of players.slice(1)) await guest.ok('room:ready', { ready: true });
  await players[0]!.ok('room:start');
  await Promise.all(players.map((p) => p.until((c) => c.game !== null, 'receber o tabuleiro')));
  return players;
}
function placeAll(client: TestClient): GameAction {
  const { board, turn } = client.game!.view;
  const own = (id: (typeof TERRITORY_IDS)[number]) => board[id].ownerId === client.room!.me;
  const { free, byContinent } = turn.reinforcements;
  const bonuses = (Object.entries(byContinent) as [ContinentId, number][]).map(([c, armies]) => ({ territory: territoriesOf(c)[0]!, armies }));
  return { type: 'placeArmies', placements: [{ territory: TERRITORY_IDS.find(own)!, armies: free }, ...bonuses] };
}
const send = (client: TestClient, action: GameAction, actionId = randomUUID(), expectedVersion = client.game!.version) =>
  client.send('game:action', { actionId, expectedVersion, action });

beforeAll(async () => {
  database = await startLocalDatabase(null);
  server = await startServer(database);
}, 30_000);
afterEach(() => clients.splice(0).forEach((c) => c.close()));
afterAll(async () => {
  await server.app.close();
  await database.close();
});

describe('salas privadas', () => {
  it('cria com código forte e aceita-o em minúsculas e com separadores', async () => {
    const [host] = await lobby(1);
    const code = host!.room!.code!;
    expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{10}$/);
    const guest = await connect();
    await guest.ok('room:join', { code: ` ${code.slice(0, 5)}-${code.slice(5)} `.toLowerCase(), nickname: 'Ana' });
    await host!.until((c) => c.room!.members.length === 2, 'ver o convidado');
    // A cor da anfitriã estava ocupada: foi dada outra.
    expect(new Set(host!.room!.members.map((m) => m.color)).size).toBe(2);
  });

  it('repetir o pedido de criação não cria outra sala', async () => {
    const client = await connect();
    const request = { actionId: randomUUID(), nickname: 'Rui', color: 'azul' } as const;
    const first = await client.ok('room:create', request);
    expect(await client.ok('room:create', request)).toEqual(first);
    expect(await client.ok('saves:list')).toHaveLength(1);
  });

  it('recusa apelidos e cores repetidos, e dados inválidos', async () => {
    const [host, guest] = await lobby(2);
    const code = host!.room!.code!;
    const other = await connect();
    expect(await other.error('room:join', { code, nickname: 'JOGADOR 0' })).toBe('NICKNAME_TAKEN');
    expect(await other.error('room:join', { code, nickname: '<script>' })).toBe('INVALID_PAYLOAD');
    expect(await guest!.error('room:profile', { nickname: 'Jogador 1', color: 'azul' })).toBe('COLOR_TAKEN');
    await guest!.ok('room:profile', { nickname: 'Novo Nome', color: 'preto' });
    await host!.until((c) => c.room!.members[1]!.nickname === 'Novo Nome', 'ver o novo nome');
  });

  it('admite no máximo 6 pessoas', async () => {
    const [host] = await lobby(6);
    const extra = await connect();
    expect(await extra.error('room:join', { code: host!.room!.code!, nickname: 'Sétimo' })).toBe('ROOM_FULL');
  });

  it('só o anfitrião expulsa, e quem é expulso não volta', async () => {
    const [host, guest, third] = await lobby(3);
    const target = guest!.room!.me;
    expect(await third!.error('room:kick', { playerId: target })).toBe('HOST_ONLY');
    expect(await host!.error('room:kick', { playerId: host!.room!.me })).toBe('INVALID_TARGET');
    await host!.ok('room:kick', { playerId: target });
    await guest!.until((c) => c.closed === 'kicked', 'ser avisado da expulsão');
    expect(await guest!.error('room:ready', { ready: true })).toBe('NOT_IN_ROOM');
    expect(await guest!.error('room:join', { code: host!.room!.code!, nickname: 'Outro' })).toBe('KICKED');
  });

  it('só começa com 3 jogadores prontos, por ordem do anfitrião', async () => {
    const [host, second] = await lobby(2);
    await second!.ok('room:ready', { ready: true });
    expect(await host!.error('room:start')).toBe('NOT_ENOUGH_PLAYERS');
    const third = await connect();
    await third.ok('room:join', { code: host!.room!.code!, nickname: 'Terceiro' });
    expect(await host!.error('room:start')).toBe('NOT_READY');
    await third.ok('room:ready', { ready: true });
    expect(await third.error('room:start')).toBe('HOST_ONLY');
    await host!.ok('room:start');
    const late = await connect();
    expect(await late.error('room:join', { code: host!.room!.code!, nickname: 'Tarde' })).toBe('ALREADY_STARTED');
  });

  it('limita tentativas de adivinhar códigos por endereço', async () => {
    const attacker = await connect(undefined, '203.0.113.9');
    const guess = { code: 'AAAAAAAAAA', nickname: 'Bruto' };
    for (let i = 0; i < 10; i++) expect(await attacker.error('room:join', guess)).toBe('ROOM_NOT_FOUND');
    expect(await attacker.error('room:join', guess)).toBe('TOO_MANY_REQUESTS');
    // Nem uma ligação nova do mesmo endereço escapa; outros endereços não são afetados.
    const again = await connect(undefined, '203.0.113.9');
    expect(await again.error('room:join', guess)).toBe('TOO_MANY_REQUESTS');
    expect(await (await connect()).error('room:join', guess)).toBe('ROOM_NOT_FOUND');
  });

  it('trava uma ligação que inunda o servidor de pedidos', async () => {
    const client = await connect();
    const results = await Promise.all(Array.from({ length: 101 }, () => client.error('room:start')));
    expect(results.filter((code) => code === 'TOO_MANY_REQUESTS')).toHaveLength(1);
  });

  it('ao sair, o anfitrião passa a função; a última saída apaga a sala', async () => {
    const [host, guest] = await lobby(2);
    const { id } = host!.room!;
    await host!.ok('room:leave');
    await guest!.until((c) => c.room!.hostPlayerId === c.room!.me, 'herdar a sala');
    await guest!.ok('room:leave');
    expect(await database.prisma.room.count({ where: { id } })).toBe(0);
  });
});

describe('partida em rede', () => {
  it('cada cliente só recebe os seus segredos, e nunca identificadores de sessão', async () => {
    const players = await match(3);
    const rows = await database.prisma.roomMember.findMany({ where: { roomId: players[0]!.room!.id } });
    for (const player of players) {
      const all = player.received.join('\n');
      expect(player.game!.view.me!.playerId).toBe(player.room!.me);
      for (const other of players.filter((p) => p !== player)) {
        // Um objetivo convertido em 24 territórios pode coincidir com o de outro jogador.
        const secret = other.game!.view.me!.objective.id;
        if (player.game!.view.me!.effectiveObjective.id !== secret) expect(all).not.toContain(`"id":"${secret}"`);
        expect(all).not.toContain(other.token);
      }
      for (const row of rows) expect(all).not.toContain(row.sessionId!);
    }
  });

  it('o servidor recusa jogadas fora da vez, desatualizadas e com dados inventados', async () => {
    const players = await match(3);
    const active = players.find((p) => p.isMyTurn)!;
    const idle = players.find((p) => !p.isMyTurn)!;
    expect(await send(idle, placeAll(active))).toMatchObject({ error: { code: 'NOT_YOUR_TURN' } });
    expect(await send(active, placeAll(active), randomUUID(), 99)).toMatchObject({ error: { code: 'STALE_STATE' } });
    const forged = { ...placeAll(active), attackRolls: [6, 6, 6] } as unknown as GameAction;
    expect(await send(active, forged)).toMatchObject({ error: { code: 'INVALID_PAYLOAD' } });
    expect(active.game!.version).toBe(0);
  });

  it('a mesma ação reenviada, mesmo em simultâneo, só é aplicada uma vez', async () => {
    const players = await match(3);
    const active = players.find((p) => p.isMyTurn)!;
    const action = placeAll(active);
    const id = randomUUID();
    const results = await Promise.all([1, 2, 3].map(() => send(active, action, id, 0)));
    expect(results.map((r) => r.ok && r.data)).toEqual([
      { version: 1, duplicate: false },
      { version: 1, duplicate: true },
      { version: 1, duplicate: true },
    ]);
    for (const p of players) await p.until((c) => c.game!.version === 1, 'receber a jogada');
    const total = TERRITORY_IDS.reduce((sum, t) => sum + active.game!.view.board[t].armyCount, 0);
    expect(total).toBe(42 + (action.type === 'placeArmies' ? action.placements.reduce((sum, p) => sum + p.armies, 0) : 0));
    expect(await database.prisma.gameAction.count({ where: { roomId: active.room!.id } })).toBe(1);
  });

  it('deteta que outro processo avançou a partida e recarrega-a', async () => {
    const players = await match(3);
    const active = players.find((p) => p.isMyTurn)!;
    const roomId = active.room!.id;
    await database.prisma.game.update({ where: { roomId }, data: { version: 5 } });
    expect(await send(active, placeAll(active))).toMatchObject({ error: { code: 'STALE_STATE' } });
    await active.until((c) => c.game!.version === 5, 'receber a versão recarregada');
    expect(await send(active, placeAll(active))).toMatchObject({ ok: true, data: { version: 6 } });

    const store = new RoomStore(database.prisma);
    const room = (await store.load(roomId))!;
    const commit = { roomId, expectedVersion: 2, state: room.game!.state, playerId: active.room!.me, actionId: randomUUID(), action: placeAll(active), events: [] };
    await expect(store.commit(commit)).rejects.toThrow(VersionConflict);
  });
});

describe('reconexão', () => {
  it('quem volta dentro do prazo recupera o lugar, o objetivo e as cartas', async () => {
    const [host, guest] = await match(3);
    const { me, id: roomId } = guest!.room!;
    const secret = guest!.game!.view.me;
    guest!.close();
    const presence = (c: TestClient) => c.room!.members.find((m) => m.playerId === me)!;
    await host!.until((c) => presence(c).presence === 'reconnecting', 'ver a queda');
    expect(presence(host!).reconnectDeadline! - Date.now()).toBeGreaterThan(50_000);

    const back = await connect(guest!.token);
    await back.ok('room:resume', { roomId });
    expect(back.room!.me).toBe(me);
    expect(back.game!.view.me).toEqual(secret);
    await host!.until((c) => presence(c).presence === 'online', 'ver o regresso');
  });

  it('ninguém entra no lugar de outro só por saber a sala', async () => {
    const [host] = await match(3);
    const stranger = await connect();
    expect(await stranger.error('room:resume', { roomId: host!.room!.id })).toBe('ROOM_NOT_FOUND');
  });

  it('a partida sobrevive ao reinício do servidor', async () => {
    const players = await match(3);
    const active = players.find((p) => p.isMyTurn)!;
    await send(active, placeAll(active));
    const { id: roomId } = active.room!;
    const before = active.game!;
    await restart();

    const back = await connect(active.token);
    expect(await back.ok('saves:list')).toMatchObject([{ roomId, mode: 'multiplayer', status: 'playing', round: 1 }]);
    await back.ok('room:resume', { roomId });
    expect(back.game!.version).toBe(before.version);
    expect(back.game!.view).toEqual(before.view);
    // Os outros ainda não voltaram: contam prazo.
    expect(back.room!.members.filter((m) => m.presence === 'reconnecting')).toHaveLength(2);
  });

  describe('com prazo curto', () => {
    beforeAll(() => restart({ graceSeconds: 0.3 }));
    afterAll(() => restart());

    it('esgotado o prazo, um bot joga pelo ausente até ele voltar', async () => {
      const players = await match(3);
      const active = players.find((p) => p.isMyTurn)!;
      const watcher = players.find((p) => p !== active)!;
      const { me, id: roomId } = active.room!;
      active.close();
      const member = (c: TestClient) => c.room!.members.find((m) => m.playerId === me)!;
      await watcher.until((c) => member(c).presence === 'substituted', 'ser substituído');
      await watcher.until((c) => c.game!.view.turn.playerId !== me, 'o bot terminar a jogada');

      const back = await connect(active.token);
      await back.ok('room:resume', { roomId });
      expect(member(back).presence).toBe('online');
    });

    it('no lobby, esgotado o prazo, o lugar fica livre e o anfitrião muda', async () => {
      const [host, guest] = await lobby(2);
      host!.close();
      await guest!.until((c) => c.room!.members.length === 1, 'libertar o lugar');
      expect(guest!.room!.hostPlayerId).toBe(guest!.room!.me);
    });
  });
});

describe('Single Player', () => {
  const solo = async (opponents: BotProfile[], client?: TestClient) => {
    const player = client ?? (await connect());
    await player.ok('solo:create', { actionId: randomUUID(), nickname: 'General', color: 'verde', opponents, speed: 'rapida' });
    return player;
  };

  it.each([2, 3, 6])('com %i participantes, os bots jogam até chegar a vez da pessoa', async (n) => {
    const player = await solo(Array.from({ length: n - 1 }, () => EASY));
    expect(player.room).toMatchObject({ code: null, mode: 'single', status: 'playing' });
    expect(player.room!.members).toHaveLength(n);
    await player.until((c) => c.isMyTurn, 'chegar a minha vez', 15_000);
    expect(player.game!.view.turn.phase).toBe('reforco');
  }, 20_000);

  it('limita os participantes a 6 e não aceita menos de 2', async () => {
    const player = await connect();
    const base = { actionId: randomUUID(), nickname: 'General', color: 'verde', speed: 'normal' } as const;
    expect(await player.error('solo:create', { ...base, opponents: [] })).toBe('INVALID_PAYLOAD');
    expect(await player.error('solo:create', { ...base, opponents: Array.from({ length: 6 }, () => EASY) })).toBe('INVALID_PAYLOAD');
  });

  it('pausa, muda de velocidade, guarda, retoma e apaga', async () => {
    await restart({ botDelayMs: { rapida: 5, normal: 40, lenta: 60_000 } });
    const player = await solo([EASY, EASY]);
    await player.ok('solo:pause', { paused: true });
    await player.ok('solo:speed', { speed: 'lenta' });
    const { id: roomId } = player.room!;
    const { version, view } = player.game!;
    if (player.isMyTurn) expect(await send(player, placeAll(player))).toMatchObject({ error: { code: 'PAUSED' } });
    player.close();
    await restart();

    const back = await connect(player.token);
    expect(await back.ok('saves:list')).toMatchObject([{ roomId, mode: 'single' }]);
    await back.ok('room:resume', { roomId });
    expect(back.room).toMatchObject({ paused: true, speed: 'lenta' });
    expect(back.game).toMatchObject({ version, view });
    await back.ok('solo:pause', { paused: false });
    await back.until((c) => c.isMyTurn, 'os bots continuarem', 15_000);

    const stranger = await connect();
    expect(await stranger.error('saves:delete', { roomId })).toBe('ROOM_NOT_FOUND');
    await back.ok('saves:delete', { roomId });
    expect(await back.ok('saves:list')).toEqual([]);
  }, 30_000);

  it('fica parada enquanto o jogador está fora', async () => {
    const player = await solo([EASY, EASY]);
    const { id: roomId } = player.room!;
    player.close();
    await new Promise((resolve) => setTimeout(resolve, 150));
    const version = async () => (await database.prisma.game.findUniqueOrThrow({ where: { roomId } })).version;
    const before = await version();
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(await version()).toBe(before);
  });
});
