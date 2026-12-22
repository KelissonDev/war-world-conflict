import { randomUUID } from 'node:crypto';
import { sanitizeChat, type PlayerColor } from '@war/shared';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { decide } from '../src/ai/index.js';
import { startLocalDatabase, type Database } from '../src/persistence/database.js';
import { TestClient, startServer } from './client.js';
import { seeded } from './rules/helpers.js';

let database: Database;
let server: Awaited<ReturnType<typeof startServer>>;
const clients: TestClient[] = [];
const COLORS: PlayerColor[] = ['azul', 'vermelho', 'verde'];

async function connect(token?: string): Promise<TestClient> {
  const client = await TestClient.connect(server.url, token);
  clients.push(client);
  return client;
}
async function lobby(n = 3): Promise<TestClient[]> {
  const host = await connect();
  await host.ok('room:create', { actionId: randomUUID(), nickname: 'Jogador 0', color: COLORS[0]! });
  const players = [host];
  for (let i = 1; i < n; i++) {
    const guest = await connect();
    await guest.ok('room:join', { code: host.room!.code!, nickname: `Jogador ${i}`, color: COLORS[i]! });
    await guest.ok('room:ready', { ready: true });
    players.push(guest);
  }
  return players;
}
const say = (client: TestClient, text: string, messageId = randomUUID()) => client.error('chat:send', { messageId, text });

beforeAll(async () => {
  database = await startLocalDatabase(null);
  server = await startServer(database, { maxEventsPer10Seconds: 10_000 });
}, 30_000);
afterEach(() => clients.splice(0).forEach((c) => c.close()));
afterAll(async () => {
  await server.app.close();
  await database.close();
});

describe('partida completa entre três clientes', () => {
  it('todos veem o mesmo do princípio à vitória, e quem volta recupera o histórico', async () => {
    const players = await lobby();
    await players[0]!.ok('room:start');
    await Promise.all(players.map((p) => p.until((c) => c.game !== null, 'começar')));
    const random = seeded(7);

    // Cada cliente decide só com o que recebeu pela rede, como uma pessoa.
    for (let i = 0; i < 4000 && !players[0]!.game!.view.victory; i++) {
      const active = players.find((p) => p.isMyTurn)!;
      const { version, view } = active.game!;
      const action = decide(view, { difficulty: 'muito_dificil', personality: 'agressiva' }, random);
      await active.ok('game:action', { actionId: randomUUID(), expectedVersion: version, action });
      await Promise.all(players.map((p) => p.until((c) => c.game!.version === version + 1, 'receber a jogada')));
      if (i % 25 === 0) for (const p of players) expect(p.game!.view.board).toEqual(active.game!.view.board);
    }

    const [first] = players;
    const victory = first!.game!.view.victory!;
    expect(victory).not.toBeNull();
    for (const p of players) {
      expect(p.game!.view.victory).toEqual(victory);
      await p.until((c) => c.room!.status === 'finished', 'terminar');
      expect([...p.events]).toEqual([...first!.events]);
    }

    const back = await connect(first!.token);
    await back.ok('room:resume', { roomId: first!.room!.id });
    // O histórico abrange as últimas 200 ações; as que não geram acontecimentos não contam aqui.
    const recent = [...first!.events].filter(([version]) => version > first!.game!.version - 200);
    expect([...back.events].filter(([, events]) => events.length)).toEqual(recent);
    expect(recent.at(-1)![1].at(-1)).toEqual({ type: 'gameWon', victory });
  }, 60_000);
});

describe('chat', () => {
  it('chega a todos na sala, a mais ninguém, e a quem entra depois', async () => {
    const [host, guest] = await lobby(2);
    const [outsider] = await lobby(1);
    expect(await say(host!, '  Olá,\n  aliados!  ')).toBeNull();
    for (const c of [host!, guest!]) await c.until(() => c.chat.length === 1, 'receber a mensagem');
    expect(guest!.chat[0]).toMatchObject({ text: 'Olá, aliados!', nickname: 'Jogador 0', color: 'azul', playerId: host!.room!.me });

    const late = await connect();
    await late.ok('room:join', { code: host!.room!.code!, nickname: 'Atrasado' });
    expect(late.chat).toEqual(guest!.chat);
    expect(outsider!.received.join()).not.toContain('aliados');
    expect(await say(await connect(), 'intruso')).toBe('NOT_IN_ROOM');
  });

  it('a mesma mensagem reenviada só aparece uma vez', async () => {
    const [host] = await lobby(1);
    const id = randomUUID();
    expect(await Promise.all([say(host!, 'Avançar', id), say(host!, 'Avançar', id)])).toEqual([null, null]);
    expect(await database.prisma.chatMessage.count({ where: { id } })).toBe(1);
    expect(host!.chat).toHaveLength(1);
  });

  it('trava rajadas e repetições, também com outro separador', async () => {
    const [host] = await lobby(1);
    expect(await say(host!, 'ataquem!')).toBeNull();
    expect(await say(host!, 'ATAQUEM!')).toBe('CHAT_REPEATED');
    for (let i = 2; i <= 5; i++) expect(await say(host!, `mensagem ${i}`)).toBeNull();
    expect(await say(host!, 'mais uma')).toBe('CHAT_TOO_FAST');
    const tab = await connect(host!.token);
    await tab.ok('room:resume', { roomId: host!.room!.id });
    expect(await say(tab, 'outro separador')).toBe('CHAT_TOO_FAST');
  });

  it('recusa mensagens vazias ou enormes e não existe em Single Player', async () => {
    const [host] = await lobby(1);
    expect(await say(host!, ' \u200B\u202E ')).toBe('INVALID_PAYLOAD');
    expect(await say(host!, 'a'.repeat(301))).toBe('INVALID_PAYLOAD');
    const solo = await connect();
    const opponents = [{ difficulty: 'facil', personality: 'equilibrada' }] as const;
    await solo.ok('solo:create', { actionId: randomUUID(), nickname: 'Eu', color: 'azul', opponents: [...opponents], speed: 'lenta' });
    expect(await say(solo, 'está aí alguém?')).toBe('NO_CHAT');
  });

  it.each([
    ['controlo e invisíveis', 'a\u0000b\u200Bc\u202Ed', 'abcd'],
    ['acentos empilhados', `x${'\u0301'.repeat(20)}`, 'x\u0301\u0301'],
    ['acentos e emojis normais', 'Ação às 5! 👨‍👩‍👧', 'Ação às 5! 👨‍👩‍👧'],
    ['HTML fica como texto', '<img src=x onerror=alert(1)>', '<img src=x onerror=alert(1)>'],
  ])('limpa %s', (_, input, expected) => expect(sanitizeChat(input)).toBe(expected));
});
